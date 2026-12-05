// Parse an MPC .xpm drum program back into our pad model.
//
// DOMParser handles the XML. The <ProgramPads> body is itself a JSON blob —
// we read pad colors out of it but skip the rest. Sample assignments come
// from each <Instrument>'s first layer.

import { DEFAULT_PAD_SETTINGS, type PadSettings, TOTAL_PADS } from "./types";

export interface ParsedKit {
  programName: string;
  // Length 128, one entry per pad slot (banks A..H × 16). Null = empty.
  pads: (ParsedPad | null)[];
}

export interface ParsedPad {
  // Absolute pad index 0..127 (bank A pad 1 = 0, bank B pad 1 = 16, etc.).
  index: number;
  sampleName: string;
  settings: PadSettings;
}

export function parseXpm(xmlText: string): ParsedKit {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  const parseError = doc.querySelector("parsererror");
  if (parseError) throw new Error("Invalid XML in .xpm");

  const program = doc.querySelector("Program");
  if (!program) throw new Error(".xpm has no <Program> element");

  const programName =
    program.querySelector("ProgramName")?.textContent?.trim() || "Kit";

  // Older kits use <ProgramPads>; firmware 2.11+ uses <ProgramPads-v2.10>.
  // Accept either so we can load both shapes. The dot in the tag name makes
  // it an invalid CSS selector, so we use getElementsByTagName which takes
  // a raw tag string.
  const programPadsEl =
    program.getElementsByTagName("ProgramPads-v2.10")[0] ??
    program.querySelector("ProgramPads");
  const colors = parseProgramPadsColors(programPadsEl?.textContent ?? "");

  const pads: (ParsedPad | null)[] = new Array(TOTAL_PADS).fill(null);

  const instruments = program.querySelectorAll(":scope > Instruments > Instrument");
  instruments.forEach((inst) => {
    const numAttr = inst.getAttribute("number");
    if (!numAttr) return;
    const padIdx = parseInt(numAttr, 10) - 1;
    if (padIdx < 0 || padIdx >= TOTAL_PADS) return;

    const firstLayer = inst.querySelector(":scope > Layers > Layer");
    const sampleName =
      firstLayer?.querySelector("SampleName")?.textContent?.trim() || "";
    if (!sampleName) return;

    // Prefer the legacy ProgramPads color; fall back to the per-instrument
    // <PadColor> block (firmware 3.x's newer color channel).
    let color = colors[padIdx] ?? 0;
    if (color === 0) {
      const padColorEl = inst.querySelector(":scope > PadColor");
      if (padColorEl) {
        const r = parseInt(padColorEl.querySelector("Red")?.textContent ?? "0", 10);
        const g = parseInt(padColorEl.querySelector("Green")?.textContent ?? "0", 10);
        const b = parseInt(padColorEl.querySelector("Blue")?.textContent ?? "0", 10);
        if (r || g || b) color = ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
      }
    }

    pads[padIdx] = {
      index: padIdx,
      sampleName,
      settings: {
        oneShot: readBool(inst, "OneShot", DEFAULT_PAD_SETTINGS.oneShot),
        tuneCoarse: readInt(inst, "TuneCoarse", DEFAULT_PAD_SETTINGS.tuneCoarse),
        tuneFine: readInt(inst, "TuneFine", DEFAULT_PAD_SETTINGS.tuneFine),
        volume: readFloat(inst, "Volume", DEFAULT_PAD_SETTINGS.volume),
        pan: readFloat(inst, "Pan", DEFAULT_PAD_SETTINGS.pan),
        color,
      },
    };
  });

  return { programName, pads };
}

function parseProgramPadsColors(jsonText: string): number[] {
  const colors = new Array<number>(TOTAL_PADS).fill(0);
  try {
    const obj = JSON.parse(jsonText);
    // Root key matches the tag — either legacy "ProgramPads" or the modern
    // "ProgramPads-v2.10". Try both.
    const root = obj?.["ProgramPads-v2.10"] ?? obj?.ProgramPads;
    const padsObj = root?.pads;
    if (!padsObj || typeof padsObj !== "object") return colors;
    for (let i = 0; i < TOTAL_PADS; i++) {
      const v = padsObj[`value${i}`];
      if (typeof v === "number" && Number.isFinite(v)) colors[i] = v;
    }
  } catch {
    // ignore — not every kit has a parseable JSON blob
  }
  return colors;
}

function readBool(el: Element, tag: string, fallback: boolean): boolean {
  const v = directChildText(el, tag);
  if (v == null) return fallback;
  return v.trim() === "True";
}

function readInt(el: Element, tag: string, fallback: number): number {
  const v = directChildText(el, tag);
  if (v == null) return fallback;
  const n = parseInt(v.trim(), 10);
  return Number.isFinite(n) ? n : fallback;
}

function readFloat(el: Element, tag: string, fallback: number): number {
  const v = directChildText(el, tag);
  if (v == null) return fallback;
  const n = parseFloat(v.trim());
  return Number.isFinite(n) ? n : fallback;
}

function directChildText(el: Element, tag: string): string | null {
  for (const child of Array.from(el.children)) {
    if (child.tagName === tag) return child.textContent;
  }
  return null;
}
