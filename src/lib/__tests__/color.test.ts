import { describe, expect, it } from "vitest";
import {
  COLOR_PRESETS,
  NO_COLOR,
  colorToHex,
  hexToColor,
} from "../color";

describe("color.ts", () => {
  describe("NO_COLOR", () => {
    it("is 0", () => {
      expect(NO_COLOR).toBe(0);
    });
  });

  describe("colorToHex", () => {
    it("returns '#000000' for 0 (NO_COLOR)", () => {
      expect(colorToHex(0)).toBe("#000000");
    });

    it("returns uppercase '#FF8800' for 0xff8800", () => {
      expect(colorToHex(0xff8800)).toBe("#FF8800");
    });

    it("zero-pads short values to 6 hex digits", () => {
      // 0xff (255) needs to become "0000FF" — but since 0 maps to NO_COLOR
      // already, use a low non-zero color that triggers padding.
      expect(colorToHex(0x0000ff)).toBe("#0000FF");
      expect(colorToHex(0x00ff00)).toBe("#00FF00");
    });

    it("masks values beyond 24 bits", () => {
      expect(colorToHex(0x1ff8800)).toBe("#FF8800");
    });
  });

  describe("hexToColor", () => {
    it("returns 0xff8800 for '#ff8800'", () => {
      expect(hexToColor("#ff8800")).toBe(0xff8800);
    });

    it("accepts uppercase hex", () => {
      expect(hexToColor("#FF8800")).toBe(0xff8800);
    });

    it("accepts hex without leading #", () => {
      expect(hexToColor("ff8800")).toBe(0xff8800);
    });

    it("trims surrounding whitespace", () => {
      expect(hexToColor("   #ff8800   ")).toBe(0xff8800);
    });

    it("returns 0 (NO_COLOR) for garbage", () => {
      expect(hexToColor("garbage")).toBe(NO_COLOR);
    });

    it("returns 0 (NO_COLOR) for an empty string", () => {
      expect(hexToColor("")).toBe(NO_COLOR);
    });

    it("returns 0 (NO_COLOR) for short hex (3-digit)", () => {
      // The current implementation only accepts 6-digit hex.
      expect(hexToColor("#fff")).toBe(NO_COLOR);
    });
  });

  describe("hex round-trip preservation", () => {
    it("round-trips every COLOR_PRESET value through hex → int → hex", () => {
      for (const preset of COLOR_PRESETS) {
        const asHex = colorToHex(preset.value);
        const backToInt = hexToColor(asHex);
        expect(backToInt).toBe(preset.value);
      }
    });

    it("round-trips int → hex → int for assorted values", () => {
      const values = [0x010203, 0xabcdef, 0xffffff, 0x123456];
      for (const v of values) {
        expect(hexToColor(colorToHex(v))).toBe(v);
      }
    });
  });

  describe("COLOR_PRESETS", () => {
    it("provides a non-empty palette of named 24-bit colors", () => {
      expect(COLOR_PRESETS.length).toBeGreaterThanOrEqual(8);
      for (const preset of COLOR_PRESETS) {
        expect(typeof preset.name).toBe("string");
        expect(preset.name.length).toBeGreaterThan(0);
        expect(typeof preset.value).toBe("number");
        expect(preset.value).toBeGreaterThan(0);
        expect(preset.value).toBeLessThanOrEqual(0xffffff);
      }
    });

    it("has no duplicate values across presets", () => {
      const values = new Set(COLOR_PRESETS.map((p) => p.value));
      expect(values.size).toBe(COLOR_PRESETS.length);
    });
  });
});
