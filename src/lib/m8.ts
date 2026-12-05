// Build a single M8-tracker-ready WAV from a group of samples. Each input
// buffer is concatenated end-to-end and a RIFF `cue ` chunk is written with
// one point at the start of each segment. The M8 reads those cue points as
// numbered slices, so the user can audition each sample by changing the
// SLICE value on a single sample track.
//
// Output is always 44.1 kHz PCM — the M8's native rate. Source AudioBuffers
// are decoded at the parent AudioContext rate (typically 48 kHz on macOS),
// so we resample with OfflineAudioContext before muxing.

import JSZip from "jszip";
import type { Group, PadState } from "./types";

export type M8Format = "24-stereo" | "16-mono";

export type M8Scope = "all" | "assigned";

export interface M8ExportOptions {
  name: string;
  scope: M8Scope;
  format: M8Format;
}

export interface M8Slice {
  name: string;
  buffer: AudioBuffer;
}

export interface M8ExportResult {
  bytes: Uint8Array;
  sliceCount: number;
  sampleRate: number;
  totalFrames: number;
}

export const M8_SAMPLE_RATE = 44100;
// M8 firmware hard-limit: a sample file can carry at most 128 cue-point
// slices. Past that the SLICE param wraps and the user can't reach the rest.
export const M8_MAX_SLICES = 128;

// Resolve the ordered list of slices from a group given the export scope.
//   - "all": every entry in the group's sample pool, in pool order.
//   - "assigned": unique samples currently on pads in this group, walked in
//     pad-index order so slice #N maps intuitively to the N-th pad.
export function getGroupExportSlices(
  group: Group,
  pads: (PadState | null)[],
  scope: M8Scope,
): M8Slice[] {
  if (scope === "all") {
    return group.samplePool.map((s) => ({ name: s.name, buffer: s.buffer }));
  }
  const seen = new Set<string>();
  const slices: M8Slice[] = [];
  for (const pad of pads) {
    if (!pad || pad.groupId !== group.id || !pad.sample) continue;
    const key = pad.sample.sourceId
      ? `src:${pad.sample.sourceId}`
      : `name:${pad.sample.name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    slices.push({ name: pad.sample.name, buffer: pad.sample.buffer });
  }
  return slices;
}

// Render each buffer through an OfflineAudioContext at 44.1 kHz. Buffers
// already at the target rate are returned untouched.
export async function resampleSlicesToM8(slices: M8Slice[]): Promise<M8Slice[]> {
  const out: M8Slice[] = [];
  for (const s of slices) {
    if (s.buffer.sampleRate === M8_SAMPLE_RATE) {
      out.push(s);
      continue;
    }
    const targetFrames = Math.max(
      1,
      Math.round(s.buffer.duration * M8_SAMPLE_RATE),
    );
    const oac = new OfflineAudioContext(
      s.buffer.numberOfChannels,
      targetFrames,
      M8_SAMPLE_RATE,
    );
    const src = oac.createBufferSource();
    src.buffer = s.buffer;
    src.connect(oac.destination);
    src.start();
    const rendered = await oac.startRendering();
    out.push({ name: s.name, buffer: rendered });
  }
  return out;
}

export function buildM8KitWav(
  slices: M8Slice[],
  format: M8Format,
): M8ExportResult {
  if (slices.length === 0) {
    throw new Error("Nothing to export — no slices.");
  }
  if (slices.length > M8_MAX_SLICES) {
    throw new Error(
      `Too many slices for an M8 kit: ${slices.length} (max ${M8_MAX_SLICES}).`,
    );
  }

  const sampleRate = slices[0].buffer.sampleRate;
  for (const s of slices) {
    if (s.buffer.sampleRate !== sampleRate) {
      throw new Error(
        `Sample rate mismatch: expected ${sampleRate}, got ${s.buffer.sampleRate} for "${s.name}".`,
      );
    }
  }

  const stereo = format === "24-stereo";
  const numChannels = stereo ? 2 : 1;
  const bitsPerSample = stereo ? 24 : 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;

  const cueOffsets: number[] = [];
  let totalFrames = 0;
  for (const s of slices) {
    cueOffsets.push(totalFrames);
    totalFrames += s.buffer.length;
  }
  const dataSize = totalFrames * blockAlign;
  // Both 16-bit and 24-bit PCM live happily in a 16-byte fmt chunk.
  const fmtChunkSize = 16;
  const fmtChunkTotal = 8 + fmtChunkSize;
  // 24-bit data is always an even multiple of frames, but the per-channel
  // sample size (3 bytes) is odd — if dataSize ends up odd-byte-aligned,
  // we'd need a pad byte. With stereo 24-bit the block is 6 bytes, with
  // mono 16-bit it's 2 bytes — both even — so dataSize is always even here.
  const dataChunkTotal = 8 + dataSize;
  const cueChunkSize = 4 + 24 * slices.length;
  const cueChunkTotal = 8 + cueChunkSize;

  const riffPayload = 4 /* "WAVE" */ + fmtChunkTotal + dataChunkTotal + cueChunkTotal;
  const fileSize = 8 + riffPayload;

  const out = new ArrayBuffer(fileSize);
  const view = new DataView(out);
  let p = 0;

  writeString(view, p, "RIFF"); p += 4;
  view.setUint32(p, riffPayload, true); p += 4;
  writeString(view, p, "WAVE"); p += 4;

  writeString(view, p, "fmt "); p += 4;
  view.setUint32(p, fmtChunkSize, true); p += 4;
  view.setUint16(p, 1, true); p += 2; // WAVE_FORMAT_PCM
  view.setUint16(p, numChannels, true); p += 2;
  view.setUint32(p, sampleRate, true); p += 4;
  view.setUint32(p, byteRate, true); p += 4;
  view.setUint16(p, blockAlign, true); p += 2;
  view.setUint16(p, bitsPerSample, true); p += 2;

  writeString(view, p, "data"); p += 4;
  view.setUint32(p, dataSize, true); p += 4;

  for (const s of slices) {
    const buf = s.buffer;
    const ch0 = buf.getChannelData(0);
    const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
    if (stereo) {
      // 24-bit stereo PCM, signed little-endian, three bytes per channel-sample.
      // Mono sources are duplicated to both channels.
      for (let i = 0; i < buf.length; i++) {
        p = writeInt24(view, p, ch0[i]);
        p = writeInt24(view, p, ch1[i]);
      }
    } else {
      // 16-bit mono PCM. Stereo sources are summed and halved so the mix
      // isn't just the left channel.
      const isStereoSrc = buf.numberOfChannels > 1;
      for (let i = 0; i < buf.length; i++) {
        const mono = isStereoSrc ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
        const s16 = clampUnit(mono);
        view.setInt16(p, s16 < 0 ? s16 * 0x8000 : s16 * 0x7fff, true);
        p += 2;
      }
    }
  }

  writeString(view, p, "cue "); p += 4;
  view.setUint32(p, cueChunkSize, true); p += 4;
  view.setUint32(p, slices.length, true); p += 4;
  for (let i = 0; i < slices.length; i++) {
    const off = cueOffsets[i];
    view.setUint32(p, i + 1, true); p += 4;       // dwName (1-based id)
    view.setUint32(p, off, true); p += 4;         // dwPosition
    writeString(view, p, "data"); p += 4;         // fccChunk
    view.setUint32(p, 0, true); p += 4;           // dwChunkStart
    view.setUint32(p, 0, true); p += 4;           // dwBlockStart
    view.setUint32(p, off, true); p += 4;         // dwSampleOffset
  }

  return {
    bytes: new Uint8Array(out),
    sliceCount: slices.length,
    sampleRate,
    totalFrames,
  };
}

// Approximate file size in bytes after 44.1 kHz resampling. Cheaper than
// building the whole thing just to show "approx X MB" in the modal.
export function estimateM8KitSize(slices: M8Slice[], format: M8Format): number {
  if (slices.length === 0) return 0;
  const bytesPerFrame = format === "24-stereo" ? 6 : 2;
  const totalFrames = slices.reduce(
    (n, s) => n + Math.round(s.buffer.duration * M8_SAMPLE_RATE),
    0,
  );
  const dataSize = totalFrames * bytesPerFrame;
  const cueSize = 8 + 4 + 24 * slices.length;
  const fmtSize = 8 + 16;
  return 12 /* RIFF/WAVE */ + fmtSize + 8 + dataSize + cueSize;
}

// M8 displays filenames in uppercase and truncates anything past its label
// budget. Constrain to a portable subset (A–Z, 0–9, dash) so the file shows
// up clean on the device.
export function sanitizeM8Filename(name: string): string {
  const cleaned = name
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return cleaned || "KIT";
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}

function writeInt24(view: DataView, offset: number, x: number): number {
  const v = clampUnit(x);
  const s24 = Math.round(v < 0 ? v * 0x800000 : v * 0x7fffff);
  const u = s24 < 0 ? s24 + 0x1000000 : s24;
  view.setUint8(offset, u & 0xff);
  view.setUint8(offset + 1, (u >>> 8) & 0xff);
  view.setUint8(offset + 2, (u >>> 16) & 0xff);
  return offset + 3;
}

function clampUnit(v: number): number {
  if (v > 1) return 1;
  if (v < -1) return -1;
  return v;
}

// ----------------------------------------------------------------------
// Multi-group batch export — one .WAV per selected group, all in one zip.
// ----------------------------------------------------------------------

export interface M8BatchExportOptions {
  groupIds: string[];
  scope: M8Scope;
  format: M8Format;
  prefix: string; // e.g. "MyKit_", may be ""
}

export interface M8BatchEntry {
  groupId: string;
  groupName: string;
  filename: string; // including the .WAV extension
  sliceCount: number;
  byteLength: number;
  // Slice samples are 1:1 with the original pool/pad order so the user can
  // map a SLICE index back to a sample by reading this array.
  sliceNames: string[];
}

export interface M8BatchExportResult {
  blob: Blob;
  totalBytes: number;
  perGroup: M8BatchEntry[];
}

// Run the full M8 render for each selected group and pack the results into
// a single zip. Sequential (not Promise.all) so peak memory is bounded to
// one group's resampled PCM at a time — important for kits with hundreds
// of pool samples.
export async function buildM8BatchZip(
  groups: Group[],
  pads: (PadState | null)[],
  opts: M8BatchExportOptions,
): Promise<M8BatchExportResult> {
  const selected = groups.filter((g) => opts.groupIds.includes(g.id));
  if (selected.length === 0) {
    throw new Error("No groups selected for M8 export.");
  }

  const zip = new JSZip();
  const taken = new Set<string>(); // de-collide filenames across groups
  const perGroup: M8BatchEntry[] = [];
  let totalBytes = 0;

  for (const group of selected) {
    const slices = getGroupExportSlices(group, pads, opts.scope);
    if (slices.length === 0) continue;
    if (slices.length > M8_MAX_SLICES) {
      throw new Error(
        `Group "${group.name}" has ${slices.length} slices — M8 caps at ${M8_MAX_SLICES}.`,
      );
    }
    const resampled = await resampleSlicesToM8(slices);
    const built = buildM8KitWav(resampled, opts.format);

    // Filename: <prefix><group-name>.WAV with collision suffixing.
    const base = sanitizeM8Filename(opts.prefix + group.name);
    let candidate = `${base}.WAV`;
    let n = 2;
    while (taken.has(candidate.toLowerCase())) {
      candidate = `${base}-${n++}.WAV`;
    }
    taken.add(candidate.toLowerCase());

    zip.file(candidate, built.bytes as unknown as Uint8Array);
    totalBytes += built.bytes.length;
    perGroup.push({
      groupId: group.id,
      groupName: group.name,
      filename: candidate,
      sliceCount: built.sliceCount,
      byteLength: built.bytes.length,
      sliceNames: slices.map((s) => s.name),
    });
  }

  if (perGroup.length === 0) {
    throw new Error("Nothing to export — every selected group is empty.");
  }

  const blob = await zip.generateAsync({ type: "blob" });
  return { blob, totalBytes, perGroup };
}
