// Ableton Live drum-rack (.adg) export.
//
// An .adg is a single gzipped UTF-8 XML preset. We start from a Live 11
// "blank drum rack" shell (verified — opens fine in Live 12), then for
// each pad we clone a per-pad branch template, mutate the small handful
// of fields that actually matter (note assignment, sample paths, volume,
// pan, tune, color, choke group, one-shot mode), and append it into
// <BranchPresets>.
//
// Output: a JSZip blob with
//   <KitName>/<KitName>.adg
//   <KitName>/Samples/Imported/<sanitized>.wav   (one per pad sample)
//
// Notes:
//   - MIDI 36 (C2) anchors pad 1 → pads 1..92 fit (36..127). Pads 93+ are
//     silently skipped with a warning; the user's "1A" answer.
//   - Samples are re-encoded to 16-bit / 44.1 kHz PCM for max Live
//     compatibility.
//   - Gzip uses the native CompressionStream API (supported in Chrome
//     80+, Safari 16.4+, Firefox 113+).

import JSZip from "jszip";
import { sanitizeName } from "./sanitize";
import { audioBufferToWav } from "./wav";
import {
  ABLETON_BLANK_DRUM_RACK_XML,
  ABLETON_BRANCH_TEMPLATE_XML,
} from "./ableton_templates";
import type { PadSettings } from "./types";

// Pad 1 = note 36 (C2, the MPC convention). At 16 pads per bank this
// covers banks A–E in full (pads 1..80 → notes 36..115) plus the first
// 12 of bank F (pads 81..92 → notes 116..127). Pads 93..128 won't fit
// in MIDI 0..127 and are skipped.
export const ABLETON_NOTE_ANCHOR = 36;
export const ABLETON_MAX_PADS = 128 - ABLETON_NOTE_ANCHOR; // 92

// Live's 70-color palette in display order (col-major top-to-bottom).
// Extracted from danhemerlein/ableton-colors (the community-extracted
// truth table). Index = Live's ColorIndex stored on DocumentColorIndex.
const ABLETON_PALETTE: ReadonlyArray<readonly [number, number, number]> = [
  [255, 153, 170], [255, 64, 64], [218, 101, 94], [194, 150, 139], [172, 50, 53],
  [255, 160, 62], [244, 113, 30], [255, 161, 119], [180, 131, 91], [168, 83, 53],
  [204, 153, 51], [151, 111, 76], [211, 173, 119], [155, 133, 107], [114, 80, 66],
  [247, 235, 131], [255, 236, 71], [238, 255, 170], [189, 183, 107], [213, 188, 38],
  [192, 251, 45], [140, 253, 126], [213, 230, 157], [164, 191, 32], [140, 150, 50],
  [45, 254, 84], [70, 203, 24], [188, 203, 122], [122, 171, 85], [85, 153, 51],
  [54, 255, 154], [36, 188, 168], [154, 191, 141], [137, 193, 186], [18, 156, 139],
  [85, 255, 238], [34, 238, 255], [208, 247, 228], [158, 178, 195], [34, 101, 127],
  [136, 204, 255], [36, 160, 237], [209, 240, 246], [136, 163, 194], [34, 51, 153],
  [85, 136, 221], [14, 129, 185], [187, 197, 226], [131, 152, 202], [51, 85, 153],
  [153, 170, 255], [147, 112, 219], [204, 187, 227], [171, 146, 179], [89, 70, 178],
  [221, 119, 221], [168, 125, 194], [168, 153, 230], [190, 156, 193], [154, 78, 174],
  [221, 85, 153], [255, 72, 208], [229, 218, 225], [187, 119, 150], [207, 45, 113],
  [255, 255, 255], [208, 208, 208], [169, 168, 169], [123, 124, 125], [60, 59, 60],
];

// Nearest palette entry by squared RGB distance. Currently unused while the
// color mutation is disabled (see comment above); exported so we can flip
// it back on once a known-good baseline loads in Live.
export function nearestAbletonColor(rgb: number): number {
  if (rgb === 0) return 11; // default Live drum-rack orange when "no color"
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < ABLETON_PALETTE.length; i++) {
    const [pr, pg, pb] = ABLETON_PALETTE[i];
    const dr = pr - r;
    const dg = pg - g;
    const db = pb - b;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

export interface AbletonExportOptions {
  kitName: string;
  // When true, every pad in the same MPC group gets a unique Ableton choke
  // group. When false, choke group is set to 0 (no choking).
  chokePerGroup: boolean;
}

export interface AbletonExportResult {
  blob: Blob;
  filename: string;
  padCount: number;
  skippedCount: number; // pads that didn't fit in MIDI 36..127
  totalBytes: number;
}

export interface AbletonPadInput {
  padIndex: number; // 0..127
  sampleName: string; // sanitized basename, no extension
  buffer: AudioBuffer;
  settings: PadSettings;
  groupId: string | null;
}

export interface AbletonProgress {
  phase: "start" | "pad" | "serialize" | "gzip" | "zip" | "done";
  // For phase==="pad": current pad number (1-based) + total.
  current?: number;
  total?: number;
  message?: string;
}

const LOG = "[ableton] ";

export async function buildAbletonDrumRackZip(
  pads: ReadonlyArray<AbletonPadInput>,
  groups: ReadonlyArray<{ id: string }>,
  opts: AbletonExportOptions,
  onProgress?: (p: AbletonProgress) => void,
): Promise<AbletonExportResult> {
  console.log(LOG + "buildAbletonDrumRackZip start", {
    padCount: pads.length,
    groupCount: groups.length,
    chokePerGroup: opts.chokePerGroup,
  });
  console.time(LOG + "total");
  onProgress?.({ phase: "start", message: `Preparing ${pads.length} pads…` });

  if (pads.length === 0) {
    throw new Error("No pads to export.");
  }

  // Map MPC group id → integer choke group (1..N). Live's ChokeGroup is an
  // int; 0 means "no choking".
  const chokeGroupForGroupId = new Map<string, number>();
  if (opts.chokePerGroup) {
    let n = 1;
    for (const g of groups) {
      chokeGroupForGroupId.set(g.id, n++);
    }
  }

  // Parse the shell once. The templates are embedded via a heredoc that
  // leaves a leading newline before the <?xml ?> declaration; XML's strict
  // rule is "absolutely nothing before the declaration", so DOMParser
  // rejects it. Trim first.
  console.time(LOG + "parse-shell");
  const parser = new DOMParser();
  const shellDoc = parser.parseFromString(
    ABLETON_BLANK_DRUM_RACK_XML.trim(),
    "application/xml",
  );
  const shellErr = shellDoc.getElementsByTagName("parsererror")[0];
  if (shellErr) {
    console.error(LOG + "shell parse error", shellErr.textContent);
    throw new Error(
      `Failed to parse Ableton blank-rack template: ${shellErr.textContent ?? "unknown"}`,
    );
  }
  // Keep the danikavu template's Live 11 schema declaration intact. Live
  // 12.4 loads it correctly when we use the danikavu pad-numbering
  // convention (Id == ReceivingNote, decremented per branch). Forcing the
  // Live 12 schema number on the root broke the placement formula in
  // testing — Live's drum-rack widget read the schema as 12 and applied
  // its native arrangement logic instead of the legacy one the rest of
  // the template assumes.
  const branchPresets = shellDoc.getElementsByTagName("BranchPresets")[0];
  if (!branchPresets) {
    throw new Error("Template missing <BranchPresets>.");
  }
  console.timeEnd(LOG + "parse-shell");

  const cleanKitName = sanitizeName(opts.kitName) || "Kit";
  const zip = new JSZip();
  const folder = zip.folder(cleanKitName)!;
  const samplesFolder = folder.folder("Samples")!.folder("Imported")!;
  const writtenSampleNames = new Set<string>();

  let placed = 0;
  let skipped = 0;
  const samplePathPrefix = `Samples/Imported`;
  const fitCount = pads.filter((p) => p.padIndex < ABLETON_MAX_PADS).length;
  let processed = 0;

  for (const pad of pads) {
    if (pad.padIndex >= ABLETON_MAX_PADS) {
      skipped++;
      continue;
    }
    processed++;
    // Live 12.4 places drum-rack pads at MIDI = 128 - <ReceivingNote we
    // wrote>. So to put pad at the MPC-anchored MIDI note (36 + padIndex),
    // we write the "complement" value (= 128 - desired = 92 - padIndex)
    // as both the DrumBranchPreset Id and the ReceivingNote. This is the
    // pattern the danikavu reference tool uses; confirmed via empirical
    // testing against Live 12.4 (Iso11 in our debug suite).
    const targetMidi = ABLETON_NOTE_ANCHOR + pad.padIndex;
    const padValue = 128 - targetMidi; // 92 for pad 0, 1 for pad 91
    console.log(
      LOG +
        `pad ${processed}/${fitCount} — idx=${pad.padIndex} targetMidi=${targetMidi} ` +
        `padValue=${padValue} name=${pad.sampleName} ` +
        `bufFrames=${pad.buffer.length} bufRate=${pad.buffer.sampleRate} bufCh=${pad.buffer.numberOfChannels}`,
    );
    onProgress?.({
      phase: "pad",
      current: processed,
      total: fitCount,
      message: `Rendering pad ${processed}/${fitCount}…`,
    });

    // Yield to the event loop so React can paint the status update and the
    // tab stays responsive. Without this the whole loop runs in one
    // micro-task and the UI freezes for the duration.
    if (processed > 1 && processed % 4 === 1) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }

    // Re-encode the buffer to 16-bit / 44.1 kHz PCM via OfflineAudioContext.
    // Live's drum rack reads paths, so each WAV must already be on disk
    // (here: in the zip) before we write the .adg pointing at it.
    console.time(LOG + `pad-${processed}-resample`);
    let resampled: AudioBuffer;
    try {
      resampled = await resampleTo44k(pad.buffer);
    } catch (err) {
      console.error(LOG + `resample failed for pad ${pad.padIndex}`, err);
      throw new Error(
        `Resample failed for pad ${pad.padIndex + 1} (${pad.sampleName}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
    console.timeEnd(LOG + `pad-${processed}-resample`);
    const wavBytes = audioBufferToWav(resampled);
    const wavFileName = `${pad.sampleName}.wav`;
    // Dedupe collisions case-insensitively (FAT/exFAT SD cards on Push 2,
    // macOS/Windows filesystems).
    let finalName = wavFileName;
    let n = 2;
    while (writtenSampleNames.has(finalName.toLowerCase())) {
      finalName = `${pad.sampleName}-${n++}.wav`;
    }
    writtenSampleNames.add(finalName.toLowerCase());
    samplesFolder.file(finalName, wavBytes as unknown as Uint8Array);

    const relPath = `${samplePathPrefix}/${finalName}`;
    const frameCount = resampled.length;

    // Clone the per-pad template, mutate, append. Same trim-leading-ws
    // dance as the shell.
    const branchDoc = parser.parseFromString(
      ABLETON_BRANCH_TEMPLATE_XML.trim(),
      "application/xml",
    );
    const branchErr = branchDoc.getElementsByTagName("parsererror")[0];
    if (branchErr) {
      console.error(LOG + "branch parse error", branchErr.textContent);
      throw new Error(
        `Failed to parse Ableton branch template: ${branchErr.textContent ?? "unknown"}`,
      );
    }
    const branch = branchDoc.getElementsByTagName("DrumBranchPreset")[0];
    if (!branch) {
      throw new Error("Branch template missing <DrumBranchPreset>.");
    }

    // ----- Top-level branch attrs -----
    // Per danikavu's pattern, Id matches the ReceivingNote (== padValue).
    // This is the form Live 12.4 actually reads for placement.
    branch.setAttribute("Id", String(padValue));

    // ----- Per-pad display name (DrumBranchPreset/Name) -----
    // The branch's <Name> is the first <Name> tag in the document. This is
    // what Live shows on the drum-rack pad cell.
    setFirst(branchDoc, "Name", pad.sampleName, "Value");

    // ----- Multi-sample-part settings -----
    const multiPart = branchDoc.getElementsByTagName("MultiSamplePart")[0];
    if (multiPart) {
      // The MultiSamplePart has its OWN <Name> that the inner Simpler reads
      // — this drives the "Sample is Offline" lookup. The template ships
      // with "56_Percussion_SP_76"; if we don't overwrite, Live tries to
      // resolve that placeholder name and shows missing-sample warnings.
      setChildAttr(multiPart, "Name", pad.sampleName);
      // Volume: 0..1 linear, direct.
      setChildValueWithin(multiPart, "Volume", clampUnit(pad.settings.volume));
      // Panorama: 0..1 (0.5=center) → -1..1.
      setChildValueWithin(multiPart, "Panorama", pad.settings.pan * 2 - 1);
      // Detune (cents): clamp to ±50 per Live's allowed range.
      const cents = Math.max(-50, Math.min(50, Math.round(pad.settings.tuneFine)));
      setChildValueWithin(multiPart, "Detune", cents);
      // Sample end + loop ends are frame-count - 1.
      const endFrame = Math.max(0, frameCount - 1);
      setChildValueWithin(multiPart, "SampleEnd", endFrame);
    }

    // Loop end mirrors. Set the SustainLoop and ReleaseLoop End values.
    setLoopEnd(branchDoc, "SustainLoop", frameCount - 1);
    setLoopEnd(branchDoc, "ReleaseLoop", frameCount - 1);

    // ----- Coarse transposition -----
    const transposeKey = branchDoc.getElementsByTagName("TransposeKey")[0];
    if (transposeKey) {
      const manual = childByTagName(transposeKey, "Manual");
      if (manual) {
        const semis = Math.max(-48, Math.min(48, Math.round(pad.settings.tuneCoarse)));
        manual.setAttribute("Value", String(semis));
      }
    }

    // PlaybackMode override is intentionally OMITTED — the template
    // already ships with the right defaults for drum playback (PlaybackMode
    // 1 = OneShot in the Player block). Touching every <PlaybackMode> in
    // the document is risky because some of them gate envelope behavior
    // that Live validates on load. Drum samples sound right with defaults.

    // ----- Sample reference paths -----
    // We mirror the danikavu Python tool's mutations and additionally set
    // RelativePathType=1 (RelativeToDocument) so Live finds samples right
    // next to the .adg. The template ships with RelativePathType=6
    // (UserLibrary), which only works if the user manually copies the
    // Samples/ folder into their Ableton User Library — most users
    // unzip-and-drag, so type 1 is the resilient choice.
    const sampleRefs = branchDoc.getElementsByTagName("SampleRef");
    for (let i = 0; i < sampleRefs.length; i++) {
      const sr = sampleRefs[i];
      const fileRefs = sr.getElementsByTagName("FileRef");
      for (let j = 0; j < fileRefs.length; j++) {
        const fr = fileRefs[j];
        setChildAttr(fr, "Path", relPath);
        setChildAttr(fr, "RelativePath", relPath);
        setChildAttr(fr, "RelativePathType", "1");
        setChildAttr(fr, "OriginalFileSize", String(wavBytes.length));
      }
      const defaultDur = childByTagName(sr, "DefaultDuration");
      if (defaultDur) defaultDur.setAttribute("Value", String(frameCount));
    }
    // Also patch the branch-level SourceContext OriginalFileRef path that
    // sits outside SampleRef (the Python tool sets this via index [5] in
    // its flat findall). It's a UI/discovery hint, not the playback path.
    const branchSrcContexts = branch.getElementsByTagName("SourceContext");
    for (let i = 0; i < branchSrcContexts.length; i++) {
      // Walk only direct children — we don't want to recurse into the
      // SampleRef's SourceContext, which we already handled.
      if (branchSrcContexts[i].parentElement === branch) {
        const ofRef = branchSrcContexts[i].getElementsByTagName("FileRef")[0];
        if (ofRef) {
          setChildAttr(ofRef, "Path", relPath);
        }
      }
    }

    // BrowserContentPath is Live's "where did this come from in the browser"
    // hint that drives the missing-sample resolution dialog and the
    // sample-offline check. The template ships pointing at the original
    // 56_Percussion_SP_76 file, so every pad we don't rewrite shows
    // "Sample is Offline" in Live. Rewrite all instances per-pad.
    const browserPath = `userfolder:${samplePathPrefix}:${finalName}`;
    const browserNodes = branchDoc.getElementsByTagName("BrowserContentPath");
    for (let i = 0; i < browserNodes.length; i++) {
      browserNodes[i].setAttribute("Value", browserPath);
    }

    // (BrowserContentPath is now patched in the SampleRef block above.)

    // Color override is intentionally OMITTED in this conservative pass —
    // the template defaults to AutoColored=true with DocumentColorIndex
    // 11 (Live's stock orange). Toggling AutoColored to false has been
    // seen to make Live's parser reject the file in some versions.
    // TODO: re-enable color mapping once a known-good baseline loads in
    // Live and we can isolate the breaking change.

    // ----- ZoneSettings -----
    const zone = branchDoc.getElementsByTagName("ZoneSettings")[0];
    if (zone) {
      const recv = childByTagName(zone, "ReceivingNote");
      if (recv) recv.setAttribute("Value", String(padValue));
      const chokeEl = childByTagName(zone, "ChokeGroup");
      if (chokeEl) {
        const choke = pad.groupId
          ? chokeGroupForGroupId.get(pad.groupId) ?? 0
          : 0;
        chokeEl.setAttribute("Value", String(choke));
      }
    }

    // Append the mutated branch into the shell.
    branchPresets.appendChild(shellDoc.importNode(branch, true));
    placed++;
  }

  if (placed === 0) {
    throw new Error("No pads fit in MIDI 36..127 — nothing to export.");
  }

  console.log(LOG + `loop done — placed=${placed} skipped=${skipped}`);

  // Serialize back to a string and gzip.
  console.time(LOG + "serialize");
  onProgress?.({ phase: "serialize", message: "Serializing preset XML…" });
  await new Promise<void>((r) => setTimeout(r, 0));
  const serializer = new XMLSerializer();
  let xmlBody = serializer.serializeToString(shellDoc);
  // Chrome's XMLSerializer emits a leading <?xml ?> declaration; Firefox/
  // Safari don't always. Strip any existing declaration and prepend our
  // own canonical one so the output is consistent — Live's parser refuses
  // a document with two declarations.
  xmlBody = xmlBody.replace(/^<\?xml[^?]*\?>\s*/, "");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${xmlBody}`;
  console.timeEnd(LOG + "serialize");
  console.log(LOG + `XML body size = ${xml.length} chars`);

  console.time(LOG + "gzip");
  onProgress?.({ phase: "gzip", message: "Compressing .adg…" });
  await new Promise<void>((r) => setTimeout(r, 0));
  let adgBytes: Uint8Array;
  try {
    adgBytes = await gzip(xml);
  } catch (err) {
    console.error(LOG + "gzip failed", err);
    throw new Error(
      `Gzip failed: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  console.timeEnd(LOG + "gzip");
  console.log(LOG + `gzipped size = ${adgBytes.length} bytes`);

  folder.file(`${cleanKitName}.adg`, adgBytes as unknown as Uint8Array);
  // Also ship the raw XML in the zip so we can inspect what was actually
  // generated without manually gunzipping the .adg. Live ignores extra
  // files in the folder, so this is harmless.
  folder.file(`${cleanKitName}.preset.xml`, xml);

  console.time(LOG + "zip-generate");
  onProgress?.({ phase: "zip", message: "Building zip…" });
  await new Promise<void>((r) => setTimeout(r, 0));
  const blob = await zip.generateAsync({ type: "blob" });
  console.timeEnd(LOG + "zip-generate");
  console.timeEnd(LOG + "total");
  console.log(LOG + `done — blob ${blob.size} bytes`);
  onProgress?.({ phase: "done" });

  return {
    blob,
    filename: `${cleanKitName}.zip`,
    padCount: placed,
    skippedCount: skipped,
    totalBytes: blob.size,
  };
}

// ---------- helpers ----------

async function resampleTo44k(buffer: AudioBuffer): Promise<AudioBuffer> {
  if (buffer.sampleRate === 44100) {
    console.log(LOG + "  resample skipped — already 44.1k");
    return buffer;
  }
  if (typeof OfflineAudioContext === "undefined") {
    throw new Error("OfflineAudioContext not available in this environment.");
  }
  const targetFrames = Math.max(1, Math.round(buffer.duration * 44100));
  console.log(
    LOG +
      `  resample ${buffer.sampleRate}Hz×${buffer.length} → 44100Hz×${targetFrames}`,
  );
  const oac = new OfflineAudioContext(buffer.numberOfChannels, targetFrames, 44100);
  const src = oac.createBufferSource();
  src.buffer = buffer;
  src.connect(oac.destination);
  src.start();
  return await oac.startRendering();
}

async function gzip(s: string): Promise<Uint8Array> {
  if (typeof CompressionStream === "undefined") {
    throw new Error("CompressionStream not available in this browser.");
  }
  const input = new TextEncoder().encode(s);
  console.log(LOG + `  gzip input ${input.length} bytes`);
  // Cast to BlobPart: TS types haven't caught up to the streaming overloads
  // in some lib versions, but this is valid at runtime in evergreen browsers.
  const stream = new Blob([input as unknown as BlobPart])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

function setFirst(doc: Document, tag: string, value: string, attr = "Value"): void {
  const el = doc.getElementsByTagName(tag)[0];
  if (el) el.setAttribute(attr, value);
}


// Set @Value on the first direct child with the given tag inside `parent`.
function setChildAttr(parent: Element, tag: string, value: string): void {
  const el = childByTagName(parent, tag);
  if (el) el.setAttribute("Value", value);
}

function setChildValueWithin(
  parent: Element,
  childTag: string,
  value: string | number,
): void {
  const direct = childByTagName(parent, childTag);
  if (direct) direct.setAttribute("Value", String(value));
}

function setLoopEnd(doc: Document, loopTag: string, value: number): void {
  const loops = doc.getElementsByTagName(loopTag);
  for (let i = 0; i < loops.length; i++) {
    const end = childByTagName(loops[i], "End");
    if (end) end.setAttribute("Value", String(value));
  }
}

function childByTagName(parent: Element, tag: string): Element | null {
  for (let i = 0; i < parent.children.length; i++) {
    if (parent.children[i].tagName === tag) return parent.children[i];
  }
  // Fall back to deep search if not direct child.
  const all = parent.getElementsByTagName(tag);
  return all.length > 0 ? all[0] : null;
}

function clampUnit(v: number): number {
  if (v > 1) return 1;
  if (v < 0) return 0;
  return v;
}
