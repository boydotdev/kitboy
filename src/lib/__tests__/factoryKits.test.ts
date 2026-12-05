import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FACTORY_KITS,
  factoryKitById,
  loadFactoryKit,
} from "../factoryKits";

const fakeBuffer = {
  length: 256,
  numberOfChannels: 1,
  sampleRate: 48_000,
  duration: 256 / 48_000,
  getChannelData: () => new Float32Array(256),
} as unknown as AudioBuffer;

afterEach(() => vi.unstubAllGlobals());

describe("factory kits", () => {
  it("ships three anonymous 16-pad banks with generic asset names", () => {
    expect(FACTORY_KITS.map((kit) => kit.name)).toEqual([
      "Citrus Static",
      "Velvet Circuit",
      "Midnight Relay",
    ]);
    for (const kit of FACTORY_KITS) {
      expect(kit.pads).toHaveLength(16);
      expect(new Set(kit.pads.map((entry) => entry.asset)).size).toBe(16);
      for (const entry of kit.pads) {
        expect(entry.asset).toMatch(/^(KICK|SNARE|HAT|TOM|PERC|SHAKER|RIM|FILL)_\d+$/);
        expect(entry.asset.startsWith(`${entry.group}_`)).toBe(true);
      }
    }
  });

  it("loads a factory bank into pads A01–A16 and keeps the rest empty", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const context = {
      decodeAudioData: vi.fn(async () => fakeBuffer),
    } as unknown as BaseAudioContext;

    const loaded = await loadFactoryKit(factoryKitById("citrus-static")!, context);

    expect(loaded.name).toBe("Citrus Static");
    expect(loaded.pads.slice(0, 16).every((entry) => entry?.sample)).toBe(true);
    expect(loaded.pads.slice(16).every((entry) => entry === null)).toBe(true);
    expect(loaded.pads[0]?.sample?.name).toBe("KICK_1");
    expect(loaded.pads[1]?.sample?.name).toBe("SNARE_1");
    expect(loaded.groups.find((group) => group.name === "KICK")?.samplePool).toHaveLength(5);
    expect(fetchMock).toHaveBeenCalledWith("/factory-kits/citrus-static/KICK_1.wav");
    expect(fetchMock).toHaveBeenCalledTimes(16);
  });
});
