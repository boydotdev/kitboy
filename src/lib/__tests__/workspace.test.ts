import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { buildWorkspaceZip } from "../workspace";
import type { Group, PadState, SampleSource } from "../types";

const fakeBuffer = {
  length: 100,
  numberOfChannels: 1,
  sampleRate: 44100,
  duration: 100 / 44100,
  getChannelData: () => new Float32Array(100),
} as unknown as AudioBuffer;

function src(id: string, name: string, bytes: Uint8Array): SampleSource {
  return { id, name, bytes, buffer: fakeBuffer, sampleFrames: 100 };
}

function pad(sourceId: string | null, name: string, bytes: Uint8Array, groupId: string | null = null): PadState {
  return {
    sample: {
      originalName: name,
      name,
      bytes,
      buffer: fakeBuffer,
      sampleFrames: 100,
      sourceId: sourceId ?? undefined,
    },
    settings: { oneShot: true, tuneCoarse: 0, tuneFine: 0, volume: 1, pan: 0.5, color: 0 },
    groupId,
  };
}

describe("workspace export", () => {
  it("dedupes pool samples and pad-only samples by stable key", async () => {
    const bytesA = new Uint8Array([1, 2, 3]);
    const bytesB = new Uint8Array([9, 9, 9]);
    const sharedSrc = src("smp-1", "kick", bytesA);

    const groups: Group[] = [
      { id: "g1", name: "Drums", color: 0xff0000, samplePool: [sharedSrc] },
    ];
    // Pad 0 references the same pool sample (by sourceId) — should dedupe to 1 entry.
    // Pad 1 is a "pad-only" sample with no sourceId.
    const pads: (PadState | null)[] = new Array(128).fill(null);
    pads[0] = pad("smp-1", "kick", bytesA, "g1");
    pads[1] = pad(null, "snare", bytesB);

    const result = await buildWorkspaceZip({
      kitName: "My Kit",
      currentBank: 0,
      promoteEnabled: false,
      pads,
      groups,
    });

    expect(result.sampleCount).toBe(2);

    const zip = await JSZip.loadAsync(result.blob);
    const wavFiles = Object.keys(zip.files).filter((n) => n.endsWith(".wav"));
    expect(wavFiles).toHaveLength(2);
    expect(wavFiles.some((n) => n.includes("kick"))).toBe(true);
    expect(wavFiles.some((n) => n.includes("snare"))).toBe(true);

    const jsonText = await zip.file("workspace.json")!.async("string");
    const json = JSON.parse(jsonText);
    expect(json.version).toBe(1);
    expect(json.kitName).toBe("My Kit");
    expect(json.sequencer).toEqual({ bpm: 96, tracks: [] });
    expect(json.samples).toHaveLength(2);
    expect(json.pads[0].sample.sampleId).toBe("smp-1");
    expect(json.groups[0].samplePool[0].id).toBe("smp-1");
  });

  it("exports active sequencer tracks compactly", async () => {
    const pads: (PadState | null)[] = new Array(128).fill(null);
    const sequencer = Array.from({ length: 128 }, () => new Array(16).fill(false));
    sequencer[0][0] = true;
    sequencer[0][4] = true;
    const result = await buildWorkspaceZip({
      kitName: "Beat",
      currentBank: 0,
      promoteEnabled: false,
      pads,
      groups: [],
      sequencer,
      sequencerBpm: 118,
    });
    const zip = await JSZip.loadAsync(result.blob);
    const json = JSON.parse(await zip.file("workspace.json")!.async("string"));
    expect(json.sequencer).toEqual({
      bpm: 118,
      tracks: [{ padIndex: 0, steps: [0, 4] }],
    });
  });

  it("suffixes filename collisions across distinct samples", async () => {
    const bytesA = new Uint8Array([1]);
    const bytesB = new Uint8Array([2]);
    const pads: (PadState | null)[] = new Array(128).fill(null);
    // Two pads with the same display name but different sourceIds → two
    // distinct samples; the second one gets -2 suffix on disk.
    pads[0] = pad("smp-a", "kick", bytesA);
    pads[1] = pad("smp-b", "kick", bytesB);

    const result = await buildWorkspaceZip({
      kitName: "K",
      currentBank: 0,
      promoteEnabled: false,
      pads,
      groups: [],
    });
    expect(result.sampleCount).toBe(2);
    const zip = await JSZip.loadAsync(result.blob);
    const wavFiles = Object.keys(zip.files).filter((n) => n.endsWith(".wav")).sort();
    expect(wavFiles).toEqual(["samples/kick-2.wav", "samples/kick.wav"]);
  });
});
