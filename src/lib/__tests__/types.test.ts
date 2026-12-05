import { describe, expect, it } from "vitest";
import {
  BANK_LABELS,
  DEFAULT_PAD_SETTINGS,
  NUM_BANKS,
  PADS_PER_BANK,
  TOTAL_PADS,
} from "../types";

describe("types.ts constants", () => {
  it("NUM_BANKS = 8", () => {
    expect(NUM_BANKS).toBe(8);
  });

  it("PADS_PER_BANK = 16", () => {
    expect(PADS_PER_BANK).toBe(16);
  });

  it("TOTAL_PADS = 128 and = NUM_BANKS * PADS_PER_BANK", () => {
    expect(TOTAL_PADS).toBe(128);
    expect(TOTAL_PADS).toBe(NUM_BANKS * PADS_PER_BANK);
  });

  it("BANK_LABELS has 8 entries A..H", () => {
    expect(BANK_LABELS.length).toBe(NUM_BANKS);
    expect([...BANK_LABELS]).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
  });

  describe("DEFAULT_PAD_SETTINGS", () => {
    it("has oneShot=true", () => {
      expect(DEFAULT_PAD_SETTINGS.oneShot).toBe(true);
    });

    it("has zero tuning", () => {
      expect(DEFAULT_PAD_SETTINGS.tuneCoarse).toBe(0);
      expect(DEFAULT_PAD_SETTINGS.tuneFine).toBe(0);
    });

    it("has volume around -3 dB (0.707946)", () => {
      expect(DEFAULT_PAD_SETTINGS.volume).toBeCloseTo(0.707946, 6);
    });

    it("has center pan (0.5)", () => {
      expect(DEFAULT_PAD_SETTINGS.pan).toBe(0.5);
    });

    it("has color=0 (NO_COLOR)", () => {
      expect(DEFAULT_PAD_SETTINGS.color).toBe(0);
    });
  });
});
