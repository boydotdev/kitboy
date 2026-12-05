import { PADS_PER_BANK, TOTAL_PADS } from "./types";

export const SEQUENCER_STEPS = 16;
export const DEFAULT_SEQUENCER_BPM = 96;
export type SequencerPattern = boolean[][];

export function createEmptySequencerPattern(): SequencerPattern {
  return Array.from({ length: TOTAL_PADS }, () =>
    new Array(SEQUENCER_STEPS).fill(false),
  );
}

export function normalizeSequencerPattern(value: unknown): SequencerPattern {
  const empty = createEmptySequencerPattern();
  if (!Array.isArray(value)) return empty;
  for (let pad = 0; pad < Math.min(value.length, TOTAL_PADS); pad++) {
    const row = value[pad];
    if (!Array.isArray(row)) continue;
    for (let step = 0; step < Math.min(row.length, SEQUENCER_STEPS); step++) {
      empty[pad][step] = row[step] === true;
    }
  }
  return empty;
}

export function toggleSequencerStep(
  pattern: SequencerPattern,
  padIndex: number,
  stepIndex: number,
): SequencerPattern {
  if (
    padIndex < 0 ||
    padIndex >= TOTAL_PADS ||
    stepIndex < 0 ||
    stepIndex >= SEQUENCER_STEPS
  ) {
    return pattern;
  }
  const next = [...pattern];
  next[padIndex] = [...pattern[padIndex]];
  next[padIndex][stepIndex] = !next[padIndex][stepIndex];
  return next;
}

export function clearSequencerTrack(
  pattern: SequencerPattern,
  padIndex: number,
): SequencerPattern {
  if (padIndex < 0 || padIndex >= TOTAL_PADS) return pattern;
  const next = [...pattern];
  next[padIndex] = new Array(SEQUENCER_STEPS).fill(false);
  return next;
}

export function clearSequencerBank(
  pattern: SequencerPattern,
  bankIndex: number,
): SequencerPattern {
  const start = bankIndex * PADS_PER_BANK;
  if (start < 0 || start >= TOTAL_PADS) return pattern;
  const next = [...pattern];
  for (let pad = start; pad < start + PADS_PER_BANK; pad++) {
    next[pad] = new Array(SEQUENCER_STEPS).fill(false);
  }
  return next;
}

export function bankHasSequence(
  pattern: SequencerPattern,
  bankIndex: number,
): boolean {
  const start = bankIndex * PADS_PER_BANK;
  return pattern.slice(start, start + PADS_PER_BANK).some((row) => row.some(Boolean));
}

export function clampSequencerBpm(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SEQUENCER_BPM;
  return Math.max(40, Math.min(240, Math.round(value)));
}

export function sequencerStepSeconds(bpm: number): number {
  return 60 / clampSequencerBpm(bpm) / 4;
}
