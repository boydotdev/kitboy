import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { loadKit } from "../kit";
import { DEFAULT_PAD_SETTINGS, TOTAL_PADS } from "../types";
import { buildXpm } from "../xpm";

interface ManifestInput {
  app?: string;
  version?: number;
  source?: string;
  chops?: unknown[];
}

function audioBuffer(): AudioBuffer {
  const channel = new Float32Array([0, 0.25, -0.25, 0]);
  return {
    duration: channel.length / 44_100,
    length: channel.length,
    numberOfChannels: 1,
    sampleRate: 44_100,
    getChannelData: () => channel,
  } as unknown as AudioBuffer;
}

function audioContext(): BaseAudioContext {
  return {
    decodeAudioData: async () => audioBuffer(),
  } as unknown as BaseAudioContext;
}

function trackingAudioContext(decodedFirstBytes: number[]): BaseAudioContext {
  return {
    decodeAudioData: async (bytes: ArrayBuffer) => {
      decodedFirstBytes.push(new Uint8Array(bytes)[0] ?? -1);
      return audioBuffer();
    },
  } as unknown as BaseAudioContext;
}

async function chopboyPack(
  manifest: ManifestInput | string,
  files: string[] = [],
): Promise<File> {
  const zip = new JSZip();
  // Insert files independently of manifest order. The importer must follow
  // the manifest because that order is Chop Boy's pad order.
  for (const [index, file] of files.entries()) {
    zip.file(file, new Uint8Array([index + 1, 2, 3]));
  }
  zip.file(
    "chopboy-session.json",
    typeof manifest === "string" ? manifest : JSON.stringify(manifest),
  );
  const bytes = await zip.generateAsync({ type: "uint8array" });
  return new File([bytes.slice().buffer], "dusty-break-chop-pack.zip", {
    type: "application/zip",
  });
}

describe("Chop Boy pack import", () => {
  it("loads rendered chops in manifest order into bank A and one sample group", async () => {
    const file = await chopboyPack(
      {
        app: "chopboy",
        version: 2,
        source: "Dusty Break.wav",
        chops: [
          { file: "dusty-chop-02.wav", pitchSemitones: 7, stretch: 0.5 },
          { file: "dusty-chop-01.wav", pitchSemitones: -12, stretch: 2 },
        ],
      },
      ["dusty-chop-01.wav", "dusty-chop-02.wav"],
    );

    const loaded = await loadKit([file], audioContext());

    expect(loaded.format).toBe("chopboy");
    expect(loaded.programName).toBe("Dusty Break");
    expect(loaded.pads).toHaveLength(TOTAL_PADS);
    expect(loaded.pads[0]?.sample?.name).toBe("dusty-chop-02");
    expect(loaded.pads[1]?.sample?.name).toBe("dusty-chop-01");
    expect(loaded.pads.slice(2).every((pad) => pad === null)).toBe(true);
    expect(loaded.groups).toHaveLength(1);
    expect(loaded.groups[0].samplePool.map((sample) => sample.name)).toEqual([
      "dusty-chop-02",
      "dusty-chop-01",
    ]);
    expect(loaded.pads[0]?.sample?.sourceId).toBe(loaded.groups[0].samplePool[0].id);
    expect(loaded.pads[0]?.groupId).toBe(loaded.groups[0].id);
    expect(loaded.pads[0]?.settings).toEqual({
      ...DEFAULT_PAD_SETTINGS,
      color: loaded.groups[0].color,
    });
    // Chop Boy already rendered its pitch/stretch into each WAV. Importing
    // must not apply those manifest values a second time as Kitboy tuning.
    expect(loaded.pads[0]?.settings.tuneCoarse).toBe(0);
    expect(loaded.missingSamples).toEqual([]);
  });

  it.each([1, 2])("accepts Chop Boy manifest version %s", async (version) => {
    const file = await chopboyPack(
      {
        app: "chopboy",
        version,
        source: "break.wav",
        chops: [{ file: "break-chop-01.wav" }],
      },
      ["break-chop-01.wav"],
    );

    await expect(loadKit([file], audioContext())).resolves.toMatchObject({
      format: "chopboy",
      programName: "break",
      missingSamples: [],
    });
  });

  it("keeps a missing manifest WAV visible without shifting later pads", async () => {
    const file = await chopboyPack(
      {
        app: "chopboy",
        version: 2,
        source: "break.wav",
        chops: [
          { file: "missing.wav" },
          { file: "present.wav" },
        ],
      },
      ["present.wav"],
    );

    const loaded = await loadKit([file], audioContext());
    expect(loaded.pads[0]).toBeNull();
    expect(loaded.pads[1]?.sample?.name).toBe("present");
    expect(loaded.missingSamples).toEqual(["missing.wav"]);
  });

  it("resolves exact root WAV filenames instead of MPC-style basename matches", async () => {
    const manifest = {
      app: "chopboy",
      version: 2,
      source: "break.wav",
      chops: [{ file: "kick.wav" }],
    };
    const collision = await chopboyPack(manifest, ["kick.aif", "kick.wav"]);
    const decodedFirstBytes: number[] = [];

    const loaded = await loadKit([collision], trackingAudioContext(decodedFirstBytes));
    expect(decodedFirstBytes).toEqual([2]);
    expect(loaded.pads[0]?.sample?.name).toBe("kick");

    const wrongExtensionOnly = await chopboyPack(manifest, ["kick.aif"]);
    const missing = await loadKit([wrongExtensionOnly], trackingAudioContext(decodedFirstBytes));
    expect(missing.pads[0]).toBeNull();
    expect(missing.missingSamples).toEqual(["kick.wav"]);
    expect(decodedFirstBytes).toEqual([2]);
  });

  it.each([
    ["wrong app", { app: "other", version: 2, source: "x", chops: [{ file: "x.wav" }] }],
    ["wrong version", { app: "chopboy", version: 3, source: "x", chops: [{ file: "x.wav" }] }],
    ["empty source", { app: "chopboy", version: 2, source: " ", chops: [{ file: "x.wav" }] }],
    ["empty chops", { app: "chopboy", version: 2, source: "x", chops: [] }],
    [
      "too many chops",
      {
        app: "chopboy",
        version: 2,
        source: "x",
        chops: Array.from({ length: 17 }, (_, index) => ({ file: `${index}.wav` })),
      },
    ],
    [
      "duplicate files",
      {
        app: "chopboy",
        version: 2,
        source: "x",
        chops: [{ file: "same.wav" }, { file: "SAME.WAV" }],
      },
    ],
    [
      "nested path",
      {
        app: "chopboy",
        version: 2,
        source: "x",
        chops: [{ file: "../outside.wav" }],
      },
    ],
  ])("rejects a malformed manifest: %s", async (_label, manifest) => {
    const file = await chopboyPack(manifest as ManifestInput);
    await expect(loadKit([file], audioContext())).rejects.toThrow("Invalid Chop Boy pack");
  });

  it("reports invalid manifest JSON clearly", async () => {
    const file = await chopboyPack("{not json");
    await expect(loadKit([file], audioContext())).rejects.toThrow(
      "Invalid Chop Boy pack: couldn't parse chopboy-session.json",
    );
  });

  it("keeps MPC import precedence when a ZIP contains both formats", async () => {
    const zip = new JSZip();
    zip.file("Kit.xpm", buildXpm({
      programName: "MPC First",
      instruments: new Array(TOTAL_PADS).fill(null),
    }));
    zip.file("chopboy-session.json", "{intentionally invalid");
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const file = new File([bytes.slice().buffer], "mixed.zip", { type: "application/zip" });

    await expect(loadKit([file], audioContext())).resolves.toMatchObject({
      format: "mpc",
      programName: "MPC First",
    });
  });
});
