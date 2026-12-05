import { describe, expect, it } from "vitest";
import { isAiff } from "../aiff";

// Helper: build the first 12 bytes of an AIFF file from FORM-id + size + form-type.
function makeHeader(formId: string, formType: string, sizeBE = 0): Uint8Array {
  const buf = new Uint8Array(12);
  for (let i = 0; i < 4; i++) buf[i] = formId.charCodeAt(i);
  buf[4] = (sizeBE >>> 24) & 0xff;
  buf[5] = (sizeBE >>> 16) & 0xff;
  buf[6] = (sizeBE >>> 8) & 0xff;
  buf[7] = sizeBE & 0xff;
  for (let i = 0; i < 4; i++) buf[8 + i] = formType.charCodeAt(i);
  return buf;
}

describe("aiff.ts", () => {
  describe("isAiff", () => {
    it("returns true for FORM + AIFF header", () => {
      expect(isAiff(makeHeader("FORM", "AIFF"))).toBe(true);
    });

    it("returns true for FORM + AIFC header (compressed variant)", () => {
      expect(isAiff(makeHeader("FORM", "AIFC"))).toBe(true);
    });

    it("returns false when too short (< 12 bytes)", () => {
      expect(isAiff(new Uint8Array(0))).toBe(false);
      expect(isAiff(new Uint8Array(11))).toBe(false);
    });

    it("returns false for a WAV-like RIFF/WAVE header", () => {
      expect(isAiff(makeHeader("RIFF", "WAVE"))).toBe(false);
    });

    it("returns false for FORM with an unexpected form-type", () => {
      expect(isAiff(makeHeader("FORM", "ABCD"))).toBe(false);
    });

    it("returns false for empty/zero bytes", () => {
      expect(isAiff(new Uint8Array(12))).toBe(false);
    });
  });
});
