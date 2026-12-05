import JSZip from "jszip";
import { buildXpm, type InstrumentEntry } from "./xpm";
import { parseXpm, type ParsedKit } from "./xpmParser";
import { decodeAudio } from "./audio";
import { audioBufferToWav } from "./wav";
import { sanitizeName } from "./sanitize";
import {
  makeId,
  nextGroupColor,
  sampleSourceToPadSample,
} from "./groups";
import {
  DEFAULT_PAD_SETTINGS,
  PADS_PER_BANK,
  TOTAL_PADS,
  type Group,
  type PadState,
  type SampleSource,
} from "./types";

// ---------- Save ----------

export async function exportKitZip(
  kitName: string,
  pads: (PadState | null)[],
  groups: Group[],
): Promise<Blob> {
  if (pads.length !== TOTAL_PADS) {
    throw new Error(`pads must have exactly ${TOTAL_PADS} entries`);
  }

  const zip = new JSZip();
  const folder = zip.folder(kitName)!;

  // Assigned sample WAVs sit at the root of the kit folder; the .xpm
  // references them by bare basename. Dedup is case-insensitive so the kit
  // unpacks safely on macOS/Windows (which use case-insensitive filesystems).
  const writtenSampleNames = new Set<string>();
  const instruments: (InstrumentEntry | null)[] = pads.map((pad, i) => {
    if (!pad || !pad.sample) return null;
    const key = pad.sample.name.toLowerCase();
    if (!writtenSampleNames.has(key)) {
      folder.file(`${pad.sample.name}.wav`, pad.sample.bytes);
      writtenSampleNames.add(key);
    }
    return {
      number: i + 1,
      sampleName: pad.sample.name,
      sampleFrames: pad.sample.sampleFrames,
      settings: pad.settings,
    };
  });

  // Only pad-assigned samples go into the export — the MPC hardware reads
  // the .xpm and the WAVs it references, nothing else. Pool samples that
  // aren't on a pad live in the workspace auto-save (IDB), not in the kit
  // zip, so exports stay lean for the SD card.
  folder.file(`${kitName}.xpm`, buildXpm({ programName: kitName, instruments }));
  folder.file("kit.json", JSON.stringify(buildKitJson(pads, groups), null, 2));

  return zip.generateAsync({ type: "blob" });
}

// ---------- Load ----------

export interface LoadedKit {
  programName: string;
  pads: (PadState | null)[]; // length 128
  groups: Group[];
  missingSamples: string[];
  warnings: string[]; // non-fatal issues (e.g. malformed kit.json sidecar)
  format: "mpc" | "chopboy";
}

export async function loadKit(
  files: File[],
  ctx: BaseAudioContext,
): Promise<LoadedKit> {
  if (files.length === 0) throw new Error("No files provided");

  const zipFile = files.find((f) => /\.zip$/i.test(f.name));
  if (zipFile) return loadKitFromZip(zipFile, ctx);

  const xpmFile = files.find((f) => /\.xpm$/i.test(f.name));
  if (!xpmFile) throw new Error("Couldn't find a .xpm or .zip in the selection");

  const xpmText = await xpmFile.text();
  const parsed = parseXpm(xpmText);

  const sampleFiles = new Map<string, File>();
  for (const f of files) {
    if (/\.(wav|aif|aiff)$/i.test(f.name)) {
      const base = f.name.replace(/\.[^.]+$/, "").toLowerCase();
      sampleFiles.set(base, f);
    }
  }

  return assemble(parsed, sampleFiles, (f) => f.arrayBuffer(), null, ctx);
}

async function loadKitFromZip(
  zipFile: File,
  ctx: BaseAudioContext,
): Promise<LoadedKit> {
  const zip = await JSZip.loadAsync(zipFile);

  let xpmEntry: JSZip.JSZipObject | null = null;
  let kitJsonEntry: JSZip.JSZipObject | null = null;
  let chopboyManifestEntry: JSZip.JSZipObject | null = null;
  const sampleEntries = new Map<string, JSZip.JSZipObject>();
  const chopboySampleEntries = new Map<string, JSZip.JSZipObject>();
  const poolEntries = new Map<string, JSZip.JSZipObject>();

  zip.forEach((path, entry) => {
    if (entry.dir) return;
    const lower = path.toLowerCase();
    if (lower.endsWith(".xpm") && !xpmEntry) xpmEntry = entry;
    else if (lower.endsWith("kit.json")) kitJsonEntry = entry;
    else if (lower === "chopboy-session.json" && !chopboyManifestEntry) {
      chopboyManifestEntry = entry;
    } else if (/\.(wav|aif|aiff)$/i.test(lower)) {
      const base = path.split("/").pop()!.replace(/\.[^.]+$/, "").toLowerCase();
      if (!path.includes("/")) chopboySampleEntries.set(lower, entry);
      if (lower.includes("/pool/") || lower.startsWith("pool/")) {
        poolEntries.set(base, entry);
      } else {
        sampleEntries.set(base, entry);
      }
    }
  });

  // MPC is the primary Kitboy format. A ZIP containing both formats keeps
  // the established .xpm behavior; Chop Boy is the explicit fallback for
  // its rendered chop packs.
  if (!xpmEntry) {
    if (chopboyManifestEntry) {
      return loadChopboyPack(
        chopboyManifestEntry as JSZip.JSZipObject,
        chopboySampleEntries,
        zipFile.name,
        ctx,
      );
    }
    throw new Error("No .xpm or chopboy-session.json file inside the zip");
  }
  const xpmText = await (xpmEntry as JSZip.JSZipObject).async("text");
  const parsed = parseXpm(xpmText);

  let kitJson: KitJson | null = null;
  let kitJsonError: string | null = null;
  if (kitJsonEntry) {
    try {
      const text = await (kitJsonEntry as JSZip.JSZipObject).async("text");
      kitJson = JSON.parse(text) as KitJson;
    } catch (err) {
      kitJsonError = err instanceof Error ? err.message : String(err);
    }
  }

  // Combined lookup: assigned samples take precedence, pool samples are also
  // available so a kit.json pool reference can find them.
  const combined = new Map<string, JSZip.JSZipObject>();
  poolEntries.forEach((v, k) => combined.set(k, v));
  sampleEntries.forEach((v, k) => combined.set(k, v));

  const result = await assemble(
    parsed,
    combined,
    (e) => e.async("arraybuffer"),
    kitJson,
    ctx,
  );
  if (kitJsonError) {
    result.warnings.push(`Couldn't parse kit.json (groups lost): ${kitJsonError}`);
  }
  return result;
}

interface ChopboyManifest {
  app: "chopboy";
  version: 1 | 2;
  source: string;
  chops: Array<{ file: string }>;
}

function parseChopboyManifest(value: unknown): ChopboyManifest {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid Chop Boy pack: the manifest must be an object");
  }
  const manifest = value as Record<string, unknown>;
  if (manifest.app !== "chopboy") {
    throw new Error('Invalid Chop Boy pack: expected app "chopboy"');
  }
  if (manifest.version !== 1 && manifest.version !== 2) {
    throw new Error("Invalid Chop Boy pack: only manifest versions 1 and 2 are supported");
  }
  if (typeof manifest.source !== "string" || !manifest.source.trim()) {
    throw new Error("Invalid Chop Boy pack: source must be a non-empty string");
  }
  if (
    !Array.isArray(manifest.chops) ||
    manifest.chops.length === 0 ||
    manifest.chops.length > PADS_PER_BANK
  ) {
    throw new Error(`Invalid Chop Boy pack: chops must contain 1–${PADS_PER_BANK} items`);
  }

  const seen = new Set<string>();
  const chops = manifest.chops.map((value, index) => {
    if (!value || typeof value !== "object") {
      throw new Error(`Invalid Chop Boy pack: chop ${index + 1} must be an object`);
    }
    const file = (value as Record<string, unknown>).file;
    // Chop Boy emits flat, self-contained packs. Keeping this contract flat
    // also prevents a forged manifest from resolving traversal-like paths.
    if (typeof file !== "string" || !/^[^/\\]+\.wav$/i.test(file)) {
      throw new Error(`Invalid Chop Boy pack: chop ${index + 1} needs a flat .wav filename`);
    }
    const key = file.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`Invalid Chop Boy pack: duplicate chop file "${file}"`);
    }
    seen.add(key);
    return { file };
  });

  return {
    app: "chopboy",
    version: manifest.version,
    source: manifest.source.trim(),
    chops,
  };
}

async function loadChopboyPack(
  manifestEntry: JSZip.JSZipObject,
  sampleEntries: Map<string, JSZip.JSZipObject>,
  zipName: string,
  ctx: BaseAudioContext,
): Promise<LoadedKit> {
  let manifestValue: unknown;
  try {
    manifestValue = JSON.parse(await manifestEntry.async("text"));
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`Invalid Chop Boy pack: couldn't parse chopboy-session.json (${reason})`);
  }
  const manifest = parseChopboyManifest(manifestValue);
  const fallbackName = zipName.replace(/(?:-chop-pack)?\.zip$/i, "");
  const programName = (
    sanitizeName(manifest.source.replace(/\.[^.]+$/, "")) ||
    sanitizeName(fallbackName) ||
    "Chopboy-Kit"
  ).slice(0, 32);

  const pads: (PadState | null)[] = new Array(TOTAL_PADS).fill(null);
  const groupId = makeId("grp");
  const groupColor = nextGroupColor([]);
  const group: Group = {
    id: groupId,
    name: `${programName} chops`,
    color: groupColor,
    samplePool: [],
  };
  const missingSamples: string[] = [];

  // Decode in manifest order so pad placement is deterministic even when ZIP
  // entry order differs. Sequential work also bounds peak memory for packs of
  // longer rendered chops.
  for (const [index, chop] of manifest.chops.entries()) {
    const fileBase = chop.file.replace(/\.wav$/i, "");
    const entry = sampleEntries.get(chop.file.toLowerCase());
    if (!entry) {
      missingSamples.push(chop.file);
      continue;
    }
    try {
      const buffer = await decodeAudio(await entry.async("arraybuffer"), ctx);
      const source: SampleSource = {
        id: makeId("smp"),
        name: sanitizeName(fileBase) || `chop-${index + 1}`,
        bytes: audioBufferToWav(buffer),
        buffer,
        sampleFrames: buffer.length,
      };
      group.samplePool.push(source);
      pads[index] = {
        sample: sampleSourceToPadSample(source),
        settings: { ...DEFAULT_PAD_SETTINGS, color: groupColor },
        groupId,
      };
    } catch {
      missingSamples.push(chop.file);
    }
  }

  return {
    programName,
    pads,
    groups: [group],
    missingSamples,
    warnings: [],
    format: "chopboy",
  };
}

async function assemble<T>(
  parsed: ParsedKit,
  sampleSource: Map<string, T>,
  readSample: (handle: T) => Promise<ArrayBuffer>,
  kitJson: KitJson | null,
  ctx: BaseAudioContext,
): Promise<LoadedKit> {
  const pads: (PadState | null)[] = new Array(TOTAL_PADS).fill(null);
  const missing: string[] = [];

  // Cache decoded samples so we don't re-decode the same WAV multiple times
  // (multiple pads or pool entries may reference the same name).
  const decodedCache = new Map<string, SampleSource>();

  const loadByName = async (name: string): Promise<SampleSource | null> => {
    const key = name.toLowerCase();
    if (decodedCache.has(key)) return decodedCache.get(key)!;
    const handle = sampleSource.get(key);
    if (!handle) return null;
    try {
      const arrayBuf = await readSample(handle);
      const buffer = await decodeAudio(arrayBuf, ctx);
      const bytes = audioBufferToWav(buffer);
      const source: SampleSource = {
        id: makeId("smp"),
        name,
        bytes,
        buffer,
        sampleFrames: buffer.length,
      };
      decodedCache.set(key, source);
      return source;
    } catch {
      return null;
    }
  };

  // First pass: load pad-assigned samples.
  await Promise.all(
    parsed.pads.map(async (p) => {
      if (!p) return;
      const source = await loadByName(p.sampleName);
      if (!source) {
        missing.push(p.sampleName);
        return;
      }
      pads[p.index] = {
        sample: {
          originalName: source.name,
          name: source.name,
          bytes: source.bytes,
          buffer: source.buffer,
          sampleFrames: source.sampleFrames,
        },
        settings: p.settings,
        groupId: null,
      };
    }),
  );

  // Second pass: rebuild groups from kit.json (if any).
  const groups: Group[] = [];
  if (kitJson?.groups) {
    for (const g of kitJson.groups) {
      const pool: SampleSource[] = [];
      for (const poolEntry of g.samplePool ?? []) {
        const source = await loadByName(poolEntry.name);
        // Exports don't ship pool WAVs (only pad-assigned samples), so a
        // missing pool entry on reload is expected — silently drop it
        // rather than warning the user as if it were a broken pad reference.
        if (!source) continue;
        // Reuse the persisted id (if present) so the pad↔pool linkage survives.
        pool.push(poolEntry.id ? { ...source, id: poolEntry.id } : source);
      }
      groups.push({
        id: g.id ?? makeId("grp"),
        name: g.name ?? "Group",
        color: typeof g.color === "number" ? g.color : 0,
        samplePool: pool,
      });
    }

    // Apply pad → group assignments from the sidecar.
    if (kitJson.padGroups) {
      for (const [padIdxStr, groupId] of Object.entries(kitJson.padGroups)) {
        const padIdx = parseInt(padIdxStr, 10);
        if (!Number.isFinite(padIdx) || padIdx < 0 || padIdx >= TOTAL_PADS) continue;
        if (!groups.some((g) => g.id === groupId)) continue;
        const pad = pads[padIdx];
        if (pad) {
          pad.groupId = groupId;
        } else {
          // Pad has no sample but had a group assignment — preserve it as a
          // sample-less PadState (matches "structure first" workflow).
          pads[padIdx] = {
            sample: null,
            settings: { ...DEFAULT_PAD_SETTINGS_LOCAL },
            groupId,
          };
        }
      }
    }

    // Link pads back to their pool source via stable id so shuffle's
    // "avoid current" check works after reload.
    if (kitJson.padSamples) {
      for (const [padIdxStr, sourceId] of Object.entries(kitJson.padSamples)) {
        const padIdx = parseInt(padIdxStr, 10);
        if (!Number.isFinite(padIdx) || padIdx < 0 || padIdx >= TOTAL_PADS) continue;
        const pad = pads[padIdx];
        if (!pad?.sample) continue;
        pad.sample.sourceId = sourceId;
      }
    }
  }

  return {
    programName: parsed.programName,
    pads,
    groups,
    missingSamples: missing,
    warnings: [],
    format: "mpc",
  };
}

// Import lazily because importing the const directly causes a circular import.
const DEFAULT_PAD_SETTINGS_LOCAL = {
  oneShot: true,
  tuneCoarse: 0,
  tuneFine: 0,
  volume: 0.707946,
  pan: 0.5,
  color: 0,
};

// ---------- kit.json schema ----------

interface KitJson {
  version: 1;
  groups: KitJsonGroup[];
  // Map of "absolute pad index" (0..127) → group id
  padGroups: Record<string, string>;
  // Map of pad index → pool sourceId. Lets shuffle's "avoid current" check
  // survive save/load by re-linking the pad to the pool entry it came from.
  padSamples?: Record<string, string>;
}

interface KitJsonGroup {
  id: string;
  name: string;
  color: number;
  samplePool: KitJsonPoolEntry[];
}

interface KitJsonPoolEntry {
  // Stable id, written so pad↔pool linkage survives save/load. Optional for
  // backward compat with older kit.json files where pool entries had no id.
  id?: string;
  name: string;
}

function buildKitJson(pads: (PadState | null)[], groups: Group[]): KitJson {
  const padGroups: Record<string, string> = {};
  const padSamples: Record<string, string> = {};
  pads.forEach((p, i) => {
    if (!p?.sample) return;
    if (p.groupId) padGroups[String(i)] = p.groupId;
    if (p.sample.sourceId) padSamples[String(i)] = p.sample.sourceId;
  });
  return {
    version: 1,
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      color: g.color,
      samplePool: g.samplePool.map((s) => ({ id: s.id, name: s.name })),
    })),
    padGroups,
    padSamples,
  };
}

// ---------- Helpers ----------

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Decode a single audio file into a SampleSource. Used when the user drops
// a file onto a pad, the inspector, or a group pool.
export async function fileToSampleSource(
  file: File,
  ctx: BaseAudioContext,
): Promise<SampleSource> {
  const arrayBuf = await file.arrayBuffer();
  const buffer = await decodeAudio(arrayBuf, ctx);
  const bytes = audioBufferToWav(buffer);
  const baseName =
    sanitizeName(file.name.replace(/\.[^.]+$/, "")) ||
    sanitizeName(file.name) ||
    "sample";
  return {
    id: makeId("smp"),
    name: baseName,
    bytes,
    buffer,
    sampleFrames: buffer.length,
  };
}
