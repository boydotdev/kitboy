export interface PadSettings {
  oneShot: boolean;
  tuneCoarse: number; // semitones, -36..+36
  tuneFine: number;   // cents, -100..+100
  volume: number;     // 0..1
  pan: number;        // 0..1 with 0.5 = center
  color: number;      // 24-bit packed RGB, 0 = no color
}

export const DEFAULT_PAD_SETTINGS: PadSettings = {
  oneShot: true,
  tuneCoarse: 0,
  tuneFine: 0,
  volume: 0.707946,
  pan: 0.5,
  color: 0,
};

// A loaded audio sample — owned either by a pad directly or by a group pool.
export interface SampleSource {
  id: string;
  // Sanitized basename without extension. Used as <SampleName> in the .xpm
  // and as the .wav filename in the exported kit folder.
  name: string;
  bytes: Uint8Array;
  buffer: AudioBuffer;
  sampleFrames: number;
}

export interface PadSample {
  originalName: string;
  // Mirror of SampleSource fields — when the sample came from a group pool,
  // this is a snapshot/copy so the pad can keep playing it even if removed
  // from the group.
  name: string;
  bytes: Uint8Array;
  buffer: AudioBuffer;
  sampleFrames: number;
  // If this sample came from a group pool, track which pool entry — used by
  // shuffle to avoid repeating the same sample twice in a row.
  sourceId?: string;
}

export interface PadState {
  // null when the pad has no sample (it can still exist with color/group
  // metadata, which is how "structure first, samples later" works).
  sample: PadSample | null;
  settings: PadSettings;
  groupId: string | null;
  // When true, randomize-page / per-pad-shuffle / group-shuffle / donor-promotion
  // skip this pad. Explicit user edits (clear, rename, drop) still apply.
  locked?: boolean;
}

export interface Group {
  id: string;
  name: string;
  color: number; // visual aid; same 24-bit packed RGB encoding as pads
  samplePool: SampleSource[];
}

// Paint mode: "arm" a value, then click pads to apply.
// kind === "none" disables paint mode (regular pad behavior).
export type PaintMode =
  | { kind: "none" }
  | { kind: "color"; value: number } // value 0 = clear-color
  | { kind: "group"; groupId: string | null }; // null = clear-group

export const NUM_BANKS = 8;
export const PADS_PER_BANK = 16;
export const TOTAL_PADS = NUM_BANKS * PADS_PER_BANK; // 128

export const BANK_LABELS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

export type BankIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
