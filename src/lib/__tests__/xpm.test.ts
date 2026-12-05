import { describe, expect, it } from "vitest";
import { buildXpm, type InstrumentEntry } from "../xpm";
import { parseXpm } from "../xpmParser";
import { DEFAULT_PAD_SETTINGS, TOTAL_PADS, type PadSettings } from "../types";

function emptyInstruments(): (InstrumentEntry | null)[] {
  return new Array(TOTAL_PADS).fill(null);
}

function makeInst(
  padIndex: number,
  sampleName: string,
  sampleFrames: number,
  settings: Partial<PadSettings> = {},
): InstrumentEntry {
  return {
    number: padIndex + 1,
    sampleName,
    sampleFrames,
    settings: { ...DEFAULT_PAD_SETTINGS, ...settings },
  };
}

// Decode the HTML entity-escaped JSON blob inside <ProgramPads-v2.10>
// (firmware 2.11+ form) back into JS.
function decodeProgramPadsJson(xml: string): unknown {
  const m = /<ProgramPads-v2\.10>([\s\S]*?)<\/ProgramPads-v2\.10>/.exec(xml);
  if (!m) throw new Error("no <ProgramPads-v2.10> in XML");
  const decoded = m[1]
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
  return JSON.parse(decoded);
}

describe("buildXpm", () => {
  it("throws if instruments length is not TOTAL_PADS", () => {
    expect(() => buildXpm({ programName: "x", instruments: [] })).toThrow();
  });

  it("builds a kit with 1 instrument on pad 0 (bank A pad 1)", () => {
    const insts = emptyInstruments();
    insts[0] = makeInst(0, "Kick", 12345);
    const xml = buildXpm({ programName: "MyKit", instruments: insts });

    expect(xml).toContain("<ProgramName>MyKit</ProgramName>");
    expect(xml).toContain('<Instrument number="1">');
    expect(xml).toContain("<SampleName>Kick</SampleName>");
    expect(xml).toContain("<SliceEnd>12345</SliceEnd>");
  });

  it("emits instruments across multiple banks", () => {
    const insts = emptyInstruments();
    insts[0] = makeInst(0, "A1", 100);   // bank A pad 1
    insts[16] = makeInst(16, "B1", 200); // bank B pad 1
    insts[127] = makeInst(127, "H16", 300); // bank H pad 16
    const xml = buildXpm({ programName: "Multi", instruments: insts });

    expect(xml).toContain('<Instrument number="1">');
    expect(xml).toContain('<Instrument number="17">');
    expect(xml).toContain('<Instrument number="128">');
    expect(xml).toContain("<SampleName>A1</SampleName>");
    expect(xml).toContain("<SampleName>B1</SampleName>");
    expect(xml).toContain("<SampleName>H16</SampleName>");
  });

  it("skips null pads — they produce no <Instrument number=N> entry", () => {
    const insts = emptyInstruments();
    insts[5] = makeInst(5, "Snare", 1000);
    const xml = buildXpm({ programName: "k", instruments: insts });

    // The only instrument should be number 6 (1-indexed).
    expect(xml).toContain('<Instrument number="6">');
    expect(xml).not.toContain('<Instrument number="1">');
    expect(xml).not.toContain('<Instrument number="2">');
    expect(xml).not.toContain('<Instrument number="128">');
  });

  it("escapes special chars in program name and sample name", () => {
    const insts = emptyInstruments();
    insts[0] = makeInst(0, "Cool & <Loud>", 1);
    const xml = buildXpm({ programName: `Name "X" & 'Y'`, instruments: insts });
    expect(xml).toContain("&amp;");
    expect(xml).toContain("&quot;");
    expect(xml).toContain("&apos;");
    expect(xml).toContain("&lt;Loud&gt;");
  });

  describe("empty (inactive) layers", () => {
    it("uses Active=True and empty SampleName for layers 2..4 in a loaded instrument", () => {
      const insts = emptyInstruments();
      insts[0] = makeInst(0, "Snare", 999);
      const xml = buildXpm({ programName: "k", instruments: insts });

      // The instrument has 4 layers — layer 1 has the sample, 2..4 are empty.
      // The empty layers should still be Active=True with empty SampleName and
      // SliceLoopCrossFadeLength=-1.
      const layerRegex = /<Layer number="(\d+)">[\s\S]*?<\/Layer>/g;
      const matches = [...xml.matchAll(layerRegex)];
      expect(matches).toHaveLength(4);
      for (const m of matches) {
        const body = m[0];
        expect(body).toContain("<Active>True</Active>");
        const isFirst = m[1] === "1";
        if (isFirst) {
          expect(body).toContain("<SampleName>Snare</SampleName>");
          expect(body).toContain("<SliceEnd>999</SliceEnd>");
          expect(body).toContain("<SliceLoopCrossFadeLength>0</SliceLoopCrossFadeLength>");
        } else {
          expect(body).toContain("<SampleName></SampleName>");
          expect(body).toContain("<SliceLoopCrossFadeLength>-1</SliceLoopCrossFadeLength>");
        }
      }
    });
  });

  describe("ProgramPads JSON blob", () => {
    it("is valid JSON when HTML-decoded and has 128 value entries", () => {
      const insts = emptyInstruments();
      const xml = buildXpm({ programName: "k", instruments: insts });
      const obj = decodeProgramPadsJson(xml) as {
        "ProgramPads-v2.10": { pads: Record<string, number> };
      };
      const pads = obj["ProgramPads-v2.10"].pads;
      for (let i = 0; i < 128; i++) {
        expect(pads[`value${i}`]).toBe(0);
      }
    });

    it("stores pad colors at their slot; null pads have color 0", () => {
      const insts = emptyInstruments();
      insts[3] = makeInst(3, "X", 10, { color: 0xff8800 });
      const xml = buildXpm({ programName: "k", instruments: insts });
      const obj = decodeProgramPadsJson(xml) as {
        "ProgramPads-v2.10": { pads: Record<string, number> };
      };
      expect(obj["ProgramPads-v2.10"].pads.value3).toBe(0xff8800);
      expect(obj["ProgramPads-v2.10"].pads.value0).toBe(0);
      expect(obj["ProgramPads-v2.10"].pads.value127).toBe(0);
    });
  });

  it("parses as XML successfully (well-formed)", () => {
    const insts = emptyInstruments();
    insts[0] = makeInst(0, "Kick", 100);
    const xml = buildXpm({ programName: "k", instruments: insts });
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
  });
});

describe("parseXpm", () => {
  it("returns a 128-length pads array", () => {
    const insts = emptyInstruments();
    const xml = buildXpm({ programName: "empty", instruments: insts });
    const parsed = parseXpm(xml);
    expect(parsed.pads).toHaveLength(128);
    expect(parsed.programName).toBe("empty");
  });

  it("extracts pad index from <Instrument number='N'> with N being 1-indexed", () => {
    const insts = emptyInstruments();
    insts[16] = makeInst(16, "B1", 50); // bank B pad 1 → number="17"
    const xml = buildXpm({ programName: "k", instruments: insts });
    const parsed = parseXpm(xml);

    // 0-indexed pad 16 should be filled.
    expect(parsed.pads[16]).not.toBeNull();
    expect(parsed.pads[16]?.index).toBe(16);
    expect(parsed.pads[16]?.sampleName).toBe("B1");
    // 0-indexed pad 17 (the next slot) should be empty.
    expect(parsed.pads[17]).toBeNull();
  });

  it("throws on invalid XML", () => {
    expect(() => parseXpm("<not-xml")).toThrow();
  });

  it("throws when there is no <Program> element", () => {
    expect(() => parseXpm("<Root></Root>")).toThrow();
  });
});

describe("build/parse round-trip", () => {
  it("settings (oneShot, tuneCoarse, tuneFine, volume, pan, color) all survive", () => {
    const insts = emptyInstruments();
    const custom: PadSettings = {
      oneShot: false,
      tuneCoarse: 5,
      tuneFine: -33,
      volume: 0.42,
      pan: 0.25,
      color: 0x33cccc,
    };
    insts[7] = { number: 8, sampleName: "Hat", sampleFrames: 4096, settings: custom };
    const xml = buildXpm({ programName: "Round", instruments: insts });
    const parsed = parseXpm(xml);

    const pad = parsed.pads[7];
    expect(pad).not.toBeNull();
    expect(pad?.sampleName).toBe("Hat");
    expect(pad?.settings.oneShot).toBe(false);
    expect(pad?.settings.tuneCoarse).toBe(5);
    expect(pad?.settings.tuneFine).toBe(-33);
    expect(pad?.settings.volume).toBeCloseTo(0.42, 5);
    expect(pad?.settings.pan).toBeCloseTo(0.25, 5);
    expect(pad?.settings.color).toBe(0x33cccc);
  });

  it("preserves program name across round-trip", () => {
    const insts = emptyInstruments();
    insts[0] = makeInst(0, "x", 1);
    const xml = buildXpm({ programName: "Cool & Wild", instruments: insts });
    const parsed = parseXpm(xml);
    expect(parsed.programName).toBe("Cool & Wild");
  });

  it("round-trips multiple instruments across banks", () => {
    const insts = emptyInstruments();
    insts[0] = makeInst(0, "A1", 100, { color: 0xee2208 });
    insts[16] = makeInst(16, "B1", 200, { color: 0x3377ee });
    insts[127] = makeInst(127, "H16", 300, { color: 0xeeee00 });
    const xml = buildXpm({ programName: "Multi", instruments: insts });
    const parsed = parseXpm(xml);

    expect(parsed.pads[0]?.sampleName).toBe("A1");
    expect(parsed.pads[0]?.settings.color).toBe(0xee2208);
    expect(parsed.pads[16]?.sampleName).toBe("B1");
    expect(parsed.pads[16]?.settings.color).toBe(0x3377ee);
    expect(parsed.pads[127]?.sampleName).toBe("H16");
    expect(parsed.pads[127]?.settings.color).toBe(0xeeee00);

    // Make sure no spurious pads exist.
    const filled = parsed.pads.filter((p) => p !== null);
    expect(filled).toHaveLength(3);
  });
});
