import { describe, expect, it } from "vitest";
import {
  isPadTrivial,
  makeId,
  nextGroupColor,
  pickShuffleSample,
  repairPadColors,
  sampleSourceToPadSample,
} from "../groups";
import { DEFAULT_PAD_SETTINGS } from "../types";
import type { Group, PadState, SampleSource } from "../types";

// Minimal SampleSource builder — the consumers under test only inspect id,
// name, bytes, buffer, sampleFrames so we can pass placeholders for buffer.
function makeSource(id: string, overrides: Partial<SampleSource> = {}): SampleSource {
  return {
    id,
    name: overrides.name ?? `sample-${id}`,
    bytes: overrides.bytes ?? new Uint8Array([1, 2, 3]),
    buffer: (overrides.buffer ?? ({} as AudioBuffer)) as AudioBuffer,
    sampleFrames: overrides.sampleFrames ?? 100,
  };
}

function makeGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: overrides.id ?? "g1",
    name: overrides.name ?? "Group",
    color: overrides.color ?? 0,
    samplePool: overrides.samplePool ?? [],
  };
}

describe("groups.ts", () => {
  describe("makeId", () => {
    it("returns a string starting with the prefix and a dash", () => {
      const id = makeId("test");
      expect(typeof id).toBe("string");
      expect(id.startsWith("test-")).toBe(true);
    });

    it("returns 'id-' prefix by default", () => {
      const id = makeId();
      expect(id.startsWith("id-")).toBe(true);
    });

    it("returns a different id on each call", () => {
      const a = makeId("x");
      const b = makeId("x");
      expect(a).not.toBe(b);
    });
  });

  describe("nextGroupColor", () => {
    it("returns the first color (0xee2208) for an empty group list", () => {
      expect(nextGroupColor([])).toBe(0xee2208);
    });

    it("returns a color not already used", () => {
      const existing: Group[] = [makeGroup({ color: 0xee2208 })];
      const chosen = nextGroupColor(existing);
      expect(chosen).not.toBe(0xee2208);
    });

    it("cycles through all 8 unused colors before repeating", () => {
      const used = new Set<number>();
      const groups: Group[] = [];
      for (let i = 0; i < 8; i++) {
        const c = nextGroupColor(groups);
        expect(used.has(c)).toBe(false);
        used.add(c);
        groups.push(makeGroup({ id: `g${i}`, color: c }));
      }
      expect(used.size).toBe(8);
    });

    it("after exhausting palette, repeats from start (index modulo 8)", () => {
      const groups: Group[] = [];
      // Use up every color in the palette.
      const colors = [0xee2208, 0x33cccc, 0xeeee00, 0x9933cc,
                      0x33cc33, 0xee7700, 0x3377ee, 0xee33aa];
      for (let i = 0; i < 8; i++) {
        groups.push(makeGroup({ id: `g${i}`, color: colors[i] }));
      }
      // All used — should fall back to GROUP_COLORS[8 % 8] = GROUP_COLORS[0].
      expect(nextGroupColor(groups)).toBe(0xee2208);
    });
  });

  describe("pickShuffleSample", () => {
    it("returns null when the pool is empty", () => {
      const g = makeGroup({ samplePool: [] });
      expect(pickShuffleSample(g, undefined)).toBeNull();
    });

    it("returns the only sample when the pool has one", () => {
      const s = makeSource("only");
      const g = makeGroup({ samplePool: [s] });
      expect(pickShuffleSample(g, undefined)).toBe(s);
    });

    it("returns the only sample even when its id IS the currentSourceId", () => {
      const s = makeSource("only");
      const g = makeGroup({ samplePool: [s] });
      expect(pickShuffleSample(g, "only")).toBe(s);
    });

    it("prefers NOT to return the current sample on a multi-sample pool", () => {
      const a = makeSource("a");
      const b = makeSource("b");
      const g = makeGroup({ samplePool: [a, b] });
      // Repeat many times — should always pick the non-current one.
      for (let i = 0; i < 50; i++) {
        const pick = pickShuffleSample(g, "a");
        expect(pick).toBe(b);
      }
    });

    it("returns one of the pool entries when currentSourceId is unknown", () => {
      const a = makeSource("a");
      const b = makeSource("b");
      const c = makeSource("c");
      const g = makeGroup({ samplePool: [a, b, c] });
      const seen = new Set<string>();
      for (let i = 0; i < 100; i++) {
        const pick = pickShuffleSample(g, undefined);
        expect(pick).not.toBeNull();
        seen.add(pick!.id);
      }
      // We should have eventually seen multiple samples (probabilistic but
      // extremely likely with 100 iterations on a 3-sample pool).
      expect(seen.size).toBeGreaterThan(1);
    });

    it("prefers unclaimed samples over already-used ones", () => {
      const a = makeSource("a");
      const b = makeSource("b");
      const c = makeSource("c");
      const g = makeGroup({ samplePool: [a, b, c] });
      // a is current, b is claimed → c is the only "unclaimed and not current"
      const claimed = new Set(["b"]);
      for (let i = 0; i < 30; i++) {
        expect(pickShuffleSample(g, "a", claimed)).toBe(c);
      }
    });

    it("falls back to any non-current when all samples are claimed", () => {
      const a = makeSource("a");
      const b = makeSource("b");
      const c = makeSource("c");
      const g = makeGroup({ samplePool: [a, b, c] });
      // every pool entry is claimed somewhere; a is current
      const claimed = new Set(["a", "b", "c"]);
      const seen = new Set<string>();
      for (let i = 0; i < 50; i++) {
        const pick = pickShuffleSample(g, "a", claimed);
        expect(pick).not.toBeNull();
        seen.add(pick!.id);
      }
      // Should NEVER pick "a" (the current) but can pick b or c.
      expect(seen.has("a")).toBe(false);
      expect(seen.size).toBeGreaterThan(0);
    });

    it("returns the only sample if it's both current and claimed (single-pool degenerate case)", () => {
      const s = makeSource("only");
      const g = makeGroup({ samplePool: [s] });
      expect(pickShuffleSample(g, "only", new Set(["only"]))).toBe(s);
    });
  });

  describe("sampleSourceToPadSample", () => {
    it("copies fields and sets sourceId from the source id", () => {
      const src = makeSource("src-1", { name: "kick", sampleFrames: 4242 });
      const pad = sampleSourceToPadSample(src);
      expect(pad.originalName).toBe("kick");
      expect(pad.name).toBe("kick");
      expect(pad.bytes).toBe(src.bytes); // reference share is documented
      expect(pad.buffer).toBe(src.buffer);
      expect(pad.sampleFrames).toBe(4242);
      expect(pad.sourceId).toBe("src-1");
    });
  });

  describe("isPadTrivial", () => {
    it("returns true for null", () => {
      expect(isPadTrivial(null)).toBe(true);
    });

    it("returns true for a default-settings empty pad", () => {
      const pad: PadState = {
        sample: null,
        settings: { ...DEFAULT_PAD_SETTINGS },
        groupId: null,
      };
      expect(isPadTrivial(pad)).toBe(true);
    });

    it("returns false when the pad has a sample", () => {
      const pad: PadState = {
        sample: {
          originalName: "x",
          name: "x",
          bytes: new Uint8Array(),
          buffer: {} as AudioBuffer,
          sampleFrames: 1,
        },
        settings: { ...DEFAULT_PAD_SETTINGS },
        groupId: null,
      };
      expect(isPadTrivial(pad)).toBe(false);
    });

    it("returns false when settings.color is non-zero", () => {
      const pad: PadState = {
        sample: null,
        settings: { ...DEFAULT_PAD_SETTINGS, color: 0xff0000 },
        groupId: null,
      };
      expect(isPadTrivial(pad)).toBe(false);
    });

    it("returns false when groupId is set", () => {
      const pad: PadState = {
        sample: null,
        settings: { ...DEFAULT_PAD_SETTINGS },
        groupId: "g1",
      };
      expect(isPadTrivial(pad)).toBe(false);
    });

    it("returns false when tuneCoarse is non-zero", () => {
      const pad: PadState = {
        sample: null,
        settings: { ...DEFAULT_PAD_SETTINGS, tuneCoarse: 3 },
        groupId: null,
      };
      expect(isPadTrivial(pad)).toBe(false);
    });

    it("returns false when tuneFine is non-zero", () => {
      const pad: PadState = {
        sample: null,
        settings: { ...DEFAULT_PAD_SETTINGS, tuneFine: -10 },
        groupId: null,
      };
      expect(isPadTrivial(pad)).toBe(false);
    });
  });

  describe("repairPadColors", () => {
    const kicks = makeGroup({ id: "kicks", color: 0xff0000 });
    const padInGroupNoColor: PadState = {
      sample: null,
      settings: { ...DEFAULT_PAD_SETTINGS },
      groupId: "kicks",
    };
    const padInGroupWithColor: PadState = {
      sample: null,
      settings: { ...DEFAULT_PAD_SETTINGS, color: 0x123456 },
      groupId: "kicks",
    };

    it("fills color on pads in a group whose color is missing", () => {
      const repaired = repairPadColors([padInGroupNoColor], [kicks]);
      expect(repaired).not.toBe([padInGroupNoColor]); // new array
      expect(repaired[0]?.settings.color).toBe(0xff0000);
    });

    it("leaves pads with explicit colors untouched", () => {
      const repaired = repairPadColors([padInGroupWithColor], [kicks]);
      expect(repaired[0]?.settings.color).toBe(0x123456);
    });

    it("returns the same array reference when nothing changes", () => {
      const input = [padInGroupWithColor, null];
      const result = repairPadColors(input, [kicks]);
      expect(result).toBe(input);
    });

    it("ignores pads not in a group", () => {
      const lonely: PadState = {
        sample: null,
        settings: { ...DEFAULT_PAD_SETTINGS },
        groupId: null,
      };
      const result = repairPadColors([lonely], [kicks]);
      expect(result[0]?.settings.color).toBe(0);
    });

    it("ignores pads whose group has color 0", () => {
      const colorlessGroup = makeGroup({ id: "x", color: 0 });
      const result = repairPadColors(
        [{ ...padInGroupNoColor, groupId: "x" }],
        [colorlessGroup],
      );
      expect(result[0]?.settings.color).toBe(0);
    });

    it("ignores pads whose group can't be found", () => {
      const result = repairPadColors([padInGroupNoColor], []);
      expect(result[0]?.settings.color).toBe(0);
    });
  });
});
