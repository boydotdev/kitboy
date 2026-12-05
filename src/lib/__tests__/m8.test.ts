import { describe, it, expect, vi, beforeAll } from "vitest";
import JSZip from "jszip";
import {
  buildM8BatchZip,
  buildM8KitWav,
  estimateM8KitSize,
  getGroupExportSlices,
  sanitizeM8Filename,
  M8_MAX_SLICES,
  type M8Slice,
} from "../m8";
import type { Group, PadState, SampleSource } from "../types";

// Minimal AudioBuffer stub — only the fields buildM8KitWav reads.
function fakeBuffer(
  frames: number,
  channels: 1 | 2 = 1,
  sampleRate = 44100,
  fill = 0,
): AudioBuffer {
  const chans = Array.from(
    { length: channels },
    () => new Float32Array(frames).fill(fill),
  );
  return {
    length: frames,
    numberOfChannels: channels,
    sampleRate,
    duration: frames / sampleRate,
    getChannelData: (i: number) => chans[i],
  } as unknown as AudioBuffer;
}

function readAscii(view: DataView, offset: number, len: number): string {
  let s = "";
  for (let i = 0; i < len; i++) s += String.fromCharCode(view.getUint8(offset + i));
  return s;
}

function findChunk(bytes: Uint8Array, id: string): { offset: number; size: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 12; // skip "RIFF"+size+"WAVE"
  while (p < bytes.length - 8) {
    const chunkId = readAscii(view, p, 4);
    const size = view.getUint32(p + 4, true);
    if (chunkId === id) return { offset: p, size };
    p += 8 + size + (size & 1);
  }
  return null;
}

describe("m8: buildM8KitWav", () => {
  it("writes a 16-bit mono PCM file with one cue per slice", () => {
    const slices: M8Slice[] = [
      { name: "kick", buffer: fakeBuffer(100) },
      { name: "snare", buffer: fakeBuffer(50) },
      { name: "hat", buffer: fakeBuffer(25) },
    ];
    const { bytes, sliceCount, sampleRate, totalFrames } = buildM8KitWav(slices, "16-mono");
    expect(sliceCount).toBe(3);
    expect(sampleRate).toBe(44100);
    expect(totalFrames).toBe(175);

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(readAscii(view, 0, 4)).toBe("RIFF");
    expect(readAscii(view, 8, 4)).toBe("WAVE");

    const fmt = findChunk(bytes, "fmt ");
    expect(fmt).not.toBeNull();
    // format code = 1 (PCM), 1 channel, 44100 Hz, 16-bit
    expect(view.getUint16(fmt!.offset + 8, true)).toBe(1);
    expect(view.getUint16(fmt!.offset + 10, true)).toBe(1);
    expect(view.getUint32(fmt!.offset + 12, true)).toBe(44100);
    expect(view.getUint16(fmt!.offset + 22, true)).toBe(16);

    const data = findChunk(bytes, "data");
    expect(data).not.toBeNull();
    expect(data!.size).toBe(175 * 2); // 175 frames × 2 bytes

    const cue = findChunk(bytes, "cue ");
    expect(cue).not.toBeNull();
    const numPoints = view.getUint32(cue!.offset + 8, true);
    expect(numPoints).toBe(3);
    // Per-point offsets at the start of each slice, in sample frames.
    const offsets = [0, 100, 150];
    for (let i = 0; i < 3; i++) {
      const base = cue!.offset + 12 + i * 24;
      expect(view.getUint32(base, true)).toBe(i + 1);          // dwName
      expect(readAscii(view, base + 8, 4)).toBe("data");        // fccChunk
      expect(view.getUint32(base + 20, true)).toBe(offsets[i]); // dwSampleOffset
    }
  });

  it("writes a 24-bit stereo PCM file", () => {
    const slices: M8Slice[] = [{ name: "loop", buffer: fakeBuffer(10, 2) }];
    const { bytes } = buildM8KitWav(slices, "24-stereo");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const fmt = findChunk(bytes, "fmt ")!;
    expect(view.getUint16(fmt.offset + 8, true)).toBe(1); // PCM
    expect(view.getUint16(fmt.offset + 10, true)).toBe(2); // channels
    expect(view.getUint16(fmt.offset + 22, true)).toBe(24); // bits
    const data = findChunk(bytes, "data")!;
    expect(data.size).toBe(10 * 2 * 3); // 10 frames × 2 ch × 3 bytes
  });

  it("rejects an empty slice list", () => {
    expect(() => buildM8KitWav([], "16-mono")).toThrow(/Nothing to export/);
  });

  it("rejects more than the M8 slice cap", () => {
    const tooMany = Array.from({ length: M8_MAX_SLICES + 1 }, (_, i) => ({
      name: `s${i}`,
      buffer: fakeBuffer(1),
    }));
    expect(() => buildM8KitWav(tooMany, "16-mono")).toThrow(/Too many slices/);
  });

  it("rejects mixed sample rates", () => {
    const slices: M8Slice[] = [
      { name: "a", buffer: fakeBuffer(10, 1, 44100) },
      { name: "b", buffer: fakeBuffer(10, 1, 48000) },
    ];
    expect(() => buildM8KitWav(slices, "16-mono")).toThrow(/Sample rate mismatch/);
  });
});

describe("m8: getGroupExportSlices", () => {
  const buf = fakeBuffer(10);
  const sources: SampleSource[] = [
    { id: "s1", name: "kick", buffer: buf, bytes: new Uint8Array(0), sampleFrames: 10 },
    { id: "s2", name: "snare", buffer: buf, bytes: new Uint8Array(0), sampleFrames: 10 },
    { id: "s3", name: "hat", buffer: buf, bytes: new Uint8Array(0), sampleFrames: 10 },
  ];
  const group: Group = { id: "g1", name: "Drums", color: 0, samplePool: sources };

  function padWithSource(s: SampleSource): PadState {
    return {
      sample: {
        originalName: s.name,
        name: s.name,
        bytes: s.bytes,
        buffer: s.buffer,
        sampleFrames: s.sampleFrames,
        sourceId: s.id,
      },
      settings: {
        oneShot: true,
        tuneCoarse: 0,
        tuneFine: 0,
        volume: 1,
        pan: 0.5,
        color: 0,
      },
      groupId: "g1",
    };
  }

  it("returns the full pool when scope is 'all'", () => {
    const pads = new Array<PadState | null>(16).fill(null);
    const slices = getGroupExportSlices(group, pads, "all");
    expect(slices.map((s) => s.name)).toEqual(["kick", "snare", "hat"]);
  });

  it("returns only assigned samples in pad order, deduped by sourceId", () => {
    const pads = new Array<PadState | null>(16).fill(null);
    pads[1] = padWithSource(sources[1]); // snare first
    pads[3] = padWithSource(sources[0]); // kick second
    pads[5] = padWithSource(sources[1]); // duplicate snare — skipped
    const slices = getGroupExportSlices(group, pads, "assigned");
    expect(slices.map((s) => s.name)).toEqual(["snare", "kick"]);
  });
});

describe("m8: sanitizeM8Filename", () => {
  it("uppercases and strips non A–Z/0–9/dash", () => {
    expect(sanitizeM8Filename("My Kit 01!")).toBe("MY-KIT-01");
  });
  it("collapses runs and trims dashes", () => {
    expect(sanitizeM8Filename("---hello..world---")).toBe("HELLO-WORLD");
  });
  it("falls back to KIT for empty input", () => {
    expect(sanitizeM8Filename("___")).toBe("KIT");
    expect(sanitizeM8Filename("")).toBe("KIT");
  });
  it("truncates to 32 chars", () => {
    const long = "a".repeat(64);
    expect(sanitizeM8Filename(long).length).toBe(32);
  });
});

describe("m8: estimateM8KitSize", () => {
  it("uses 6 bytes/frame for 24-stereo", () => {
    const slices: M8Slice[] = [{ name: "x", buffer: fakeBuffer(44100) }];
    // ~44100 frames × 6 bytes + small header/cue overhead
    const est = estimateM8KitSize(slices, "24-stereo");
    expect(est).toBeGreaterThan(44100 * 6);
    expect(est).toBeLessThan(44100 * 6 + 200);
  });
  it("uses 2 bytes/frame for 16-mono", () => {
    const slices: M8Slice[] = [{ name: "x", buffer: fakeBuffer(44100) }];
    const est = estimateM8KitSize(slices, "16-mono");
    expect(est).toBeGreaterThan(44100 * 2);
    expect(est).toBeLessThan(44100 * 2 + 200);
  });
});

describe("m8: buildM8BatchZip", () => {
  // Stub OfflineAudioContext so resampling no-ops (buffers are already at
  // 44.1k in these tests anyway, but the code path needs it defined).
  beforeAll(() => {
    if (typeof OfflineAudioContext === "undefined") {
      // jsdom doesn't ship OAC; only used when sample rate != 44100. Our
      // fakeBuffer is 44100 so this branch isn't hit.
      (globalThis as { OfflineAudioContext?: unknown }).OfflineAudioContext = class {} as never;
    }
  });

  it("packs one WAV per selected group with prefix", async () => {
    const groups: Group[] = [
      {
        id: "g1",
        name: "Kicks",
        color: 0,
        samplePool: [
          { id: "s1", name: "kick-a", bytes: new Uint8Array(0), buffer: fakeBuffer(100), sampleFrames: 100 },
          { id: "s2", name: "kick-b", bytes: new Uint8Array(0), buffer: fakeBuffer(80), sampleFrames: 80 },
        ],
      },
      {
        id: "g2",
        name: "Snares",
        color: 0,
        samplePool: [
          { id: "s3", name: "snare", bytes: new Uint8Array(0), buffer: fakeBuffer(60), sampleFrames: 60 },
        ],
      },
    ];
    const pads = new Array<PadState | null>(128).fill(null);

    const result = await buildM8BatchZip(groups, pads, {
      groupIds: ["g1", "g2"],
      scope: "all",
      format: "16-mono",
      prefix: "KIT_",
    });

    expect(result.perGroup).toHaveLength(2);
    const zip = await JSZip.loadAsync(result.blob);
    const wavs = Object.keys(zip.files).filter((n) => n.endsWith(".WAV")).sort();
    // sanitizeM8Filename allows only [A-Z0-9-]; the underscore in "KIT_"
    // is rewritten to a dash, which matches what the M8 prefers anyway.
    expect(wavs).toEqual(["KIT-KICKS.WAV", "KIT-SNARES.WAV"]);
    expect(result.perGroup[0].sliceCount).toBe(2);
    expect(result.perGroup[1].sliceCount).toBe(1);
  });

  it("suffixes filename collisions across groups", async () => {
    const groups: Group[] = [
      {
        id: "g1",
        name: "hats!",
        color: 0,
        samplePool: [{ id: "s1", name: "h", bytes: new Uint8Array(0), buffer: fakeBuffer(10), sampleFrames: 10 }],
      },
      {
        id: "g2",
        name: "HATS",
        color: 0,
        samplePool: [{ id: "s2", name: "h", bytes: new Uint8Array(0), buffer: fakeBuffer(10), sampleFrames: 10 }],
      },
    ];
    const result = await buildM8BatchZip(groups, new Array(128).fill(null), {
      groupIds: ["g1", "g2"],
      scope: "all",
      format: "16-mono",
      prefix: "",
    });
    const names = result.perGroup.map((g) => g.filename).sort();
    expect(names).toEqual(["HATS-2.WAV", "HATS.WAV"]);
  });

  it("throws when a selected group exceeds the slice cap", async () => {
    const bigPool = Array.from({ length: 200 }, (_, i) => ({
      id: `s${i}`,
      name: `n${i}`,
      bytes: new Uint8Array(0),
      buffer: fakeBuffer(10),
      sampleFrames: 10,
    }));
    const groups: Group[] = [{ id: "g1", name: "Big", color: 0, samplePool: bigPool }];
    await expect(
      buildM8BatchZip(groups, new Array(128).fill(null), {
        groupIds: ["g1"],
        scope: "all",
        format: "16-mono",
        prefix: "",
      }),
    ).rejects.toThrow(/caps at 128/);
  });

  it("ignores vi import (workaround to silence unused warning)", () => {
    expect(vi).toBeDefined();
  });
});
