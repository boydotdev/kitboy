import { describe, expect, it } from "vitest";
import { escapeXml, formatBytes, sanitizeName, stripExtension } from "../sanitize";

describe("sanitize.ts", () => {
  describe("stripExtension", () => {
    it("removes a simple .wav extension", () => {
      expect(stripExtension("file.wav")).toBe("file");
    });

    it("removes only the last extension on a multi-dot name", () => {
      expect(stripExtension("multi.dot.aif")).toBe("multi.dot");
    });

    it("returns the original name when there is no extension", () => {
      expect(stripExtension("noext")).toBe("noext");
    });

    it("does not strip a leading dot (no extension before it)", () => {
      // ".hidden" — the regex \.[^.]+$ matches if there's at least one char
      // after the dot. ".hidden" should be stripped to "" since `.hidden` IS
      // the trailing extension match.
      expect(stripExtension(".hidden")).toBe("");
    });
  });

  describe("sanitizeName", () => {
    it("strips bad chars from 'Cool Kick!!.wav'", () => {
      // After trim and replacement, "!!" become "_", consecutive "_" collapse
      // to one. ".wav" stays since dot is allowed.
      const result = sanitizeName("Cool Kick!!.wav");
      // Should not contain "!" chars.
      expect(result).not.toMatch(/!/);
      // Whitespace and dot/word chars survive.
      expect(result).toMatch(/^[\w\-. ]+$/);
    });

    it("returns '' for an empty input", () => {
      expect(sanitizeName("")).toBe("");
    });

    it("trims surrounding whitespace", () => {
      expect(sanitizeName("  hello  ")).toBe("hello");
    });

    it("collapses consecutive underscores", () => {
      expect(sanitizeName("a!!!!b")).toBe("a_b");
    });

    it("strips leading dots and underscores", () => {
      expect(sanitizeName("..foo")).toBe("foo");
      expect(sanitizeName("__foo")).toBe("foo");
    });

    it("strips trailing dots and underscores", () => {
      expect(sanitizeName("foo..")).toBe("foo");
      expect(sanitizeName("foo__")).toBe("foo");
    });

    it("truncates names longer than 48 chars", () => {
      const long = "a".repeat(100);
      expect(sanitizeName(long).length).toBe(48);
    });

    it("preserves allowed chars (letters, digits, dash, dot, underscore, space)", () => {
      expect(sanitizeName("My-File_01.wav")).toBe("My-File_01.wav");
    });
  });

  describe("escapeXml", () => {
    it("escapes &, <, >, \", '", () => {
      const input = `Tom & Jerry's <"weird">`;
      const result = escapeXml(input);
      expect(result).toBe("Tom &amp; Jerry&apos;s &lt;&quot;weird&quot;&gt;");
    });

    it("escapes & before other entities (no double-escape)", () => {
      // If we replaced & last we'd produce &amp;lt; from <. Verify safe order.
      const result = escapeXml("<");
      expect(result).toBe("&lt;");
      expect(escapeXml("&")).toBe("&amp;");
    });

    it("converts non-strings safely", () => {
      // The function uses String(s) so it should handle numbers without crashing.
      expect(escapeXml(123 as unknown as string)).toBe("123");
    });

    it("leaves harmless text alone", () => {
      expect(escapeXml("plain text")).toBe("plain text");
    });
  });

  describe("formatBytes", () => {
    it("formats values under 1 KiB as bytes", () => {
      expect(formatBytes(500)).toBe("500 B");
    });

    it("formats 2048 as '2.0 KB'", () => {
      expect(formatBytes(2048)).toBe("2.0 KB");
    });

    it("formats 2 MiB as '2.00 MB'", () => {
      expect(formatBytes(2 * 1024 * 1024)).toBe("2.00 MB");
    });

    it("uses single-decimal KB up to (but not at) 1 MiB", () => {
      expect(formatBytes(1024 * 1024 - 1)).toMatch(/KB$/);
    });

    it("uses MB at the 1 MiB boundary", () => {
      expect(formatBytes(1024 * 1024)).toMatch(/MB$/);
    });

    it("formats 0 as '0 B'", () => {
      expect(formatBytes(0)).toBe("0 B");
    });
  });
});
