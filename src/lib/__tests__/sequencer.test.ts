import { describe, expect, it } from "vitest";
import {
  bankHasSequence,
  clampSequencerBpm,
  clearSequencerBank,
  createEmptySequencerPattern,
  normalizeSequencerPattern,
  sequencerStepSeconds,
  toggleSequencerStep,
} from "../sequencer";

describe("step sequencer state", () => {
  it("toggles one immutable pad step and clears only the selected bank", () => {
    const empty = createEmptySequencerPattern();
    const active = toggleSequencerStep(empty, 17, 4);
    expect(empty[17][4]).toBe(false);
    expect(active[17][4]).toBe(true);
    expect(bankHasSequence(active, 1)).toBe(true);
    expect(bankHasSequence(active, 0)).toBe(false);
    const cleared = clearSequencerBank(active, 1);
    expect(bankHasSequence(cleared, 1)).toBe(false);
  });

  it("normalizes partial saved patterns and clamps musical timing", () => {
    const restored = normalizeSequencerPattern([[true, false, true], "bad"]);
    expect(restored).toHaveLength(128);
    expect(restored[0]).toHaveLength(16);
    expect(restored[0].slice(0, 4)).toEqual([true, false, true, false]);
    expect(restored[1].some(Boolean)).toBe(false);
    expect(clampSequencerBpm(12)).toBe(40);
    expect(clampSequencerBpm(999)).toBe(240);
    expect(sequencerStepSeconds(120)).toBe(0.125);
  });
});
