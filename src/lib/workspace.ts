// Workspace export — bundle everything needed to restore a kit in another
// browser into a single zip. Unlike the MPC export (which only ships
// pad-assigned sample WAVs alongside the .xpm), this includes the full
// group sample pools too — those normally live only in IndexedDB.
//
// Output:
//   <kitName>-workspace.zip
//     workspace.json    — v1 schema; see WorkspaceJsonV1
//     samples/<file>    — every unique sample WAV, deduped

import JSZip from "jszip";
import { sanitizeName } from "./sanitize";
import {
  DEFAULT_SEQUENCER_BPM,
  clampSequencerBpm,
  createEmptySequencerPattern,
  type SequencerPattern,
} from "./sequencer";
import type {
  Group,
  PadSettings,
  PadState,
  SampleSource,
} from "./types";

export interface WorkspaceExportInput {
  kitName: string;
  currentBank: number;
  promoteEnabled: boolean;
  pads: (PadState | null)[];
  groups: Group[];
  sequencer?: SequencerPattern;
  sequencerBpm?: number;
}

export interface WorkspaceJsonV1 {
  version: 1;
  exportedAt: string;
  exportedBy: "kitboy";
  kitName: string;
  currentBank: number;
  promoteEnabled: boolean;
  sequencer: {
    bpm: number;
    tracks: Array<{ padIndex: number; steps: number[] }>;
  };

  samples: Array<{
    id: string;
    name: string;
    file: string;
    sampleFrames: number;
    byteLength: number;
  }>;

  groups: Array<{
    id: string;
    name: string;
    color: number;
    samplePool: Array<{ id: string }>;
  }>;

  pads: Array<
    | {
        index: number;
        sample: {
          sampleId: string;
          name: string;
          originalName: string;
          sourceId?: string;
        } | null;
        settings: PadSettings;
        groupId: string | null;
      }
    | null
  >;
}

export interface WorkspaceExportResult {
  blob: Blob;
  jsonBytes: number;
  sampleCount: number;
  totalBytes: number;
}

// Stable per-byte-string key for deduping. Pool samples carry a real id;
// pad-only samples (dropped directly) don't, so we synthesize one matching
// the convention used by persistence.ts so future round-trips line up.
function padSampleKey(name: string, sampleFrames: number): string {
  return `pad:${name}:${sampleFrames}`;
}

export async function buildWorkspaceZip(
  input: WorkspaceExportInput,
): Promise<WorkspaceExportResult> {
  const { kitName, currentBank, promoteEnabled, pads, groups } = input;
  const sequencer = input.sequencer ?? createEmptySequencerPattern();

  // Pass 1 — collect every unique sample by its stable key. Pool entries take
  // precedence (real ids), pad-only entries get synthesized keys.
  type SampleEntry = {
    id: string;
    name: string;
    bytes: Uint8Array;
    sampleFrames: number;
  };
  const byKey = new Map<string, SampleEntry>();
  const collect = (
    key: string,
    name: string,
    bytes: Uint8Array,
    sampleFrames: number,
  ) => {
    if (byKey.has(key)) return;
    byKey.set(key, { id: key, name, bytes, sampleFrames });
  };

  for (const g of groups) {
    for (const s of g.samplePool) {
      collect(s.id, s.name, s.bytes, s.sampleFrames);
    }
  }
  for (const p of pads) {
    if (!p?.sample) continue;
    const key = p.sample.sourceId ?? padSampleKey(p.sample.name, p.sample.sampleFrames);
    collect(key, p.sample.name, p.sample.bytes, p.sample.sampleFrames);
  }

  // Pass 2 — assign filesystem-safe filenames. Two distinct ids that sanitize
  // to the same name get suffixed -2, -3, … so the zip can hold them both.
  const takenFilenames = new Set<string>();
  const sampleFiles = new Map<string, string>(); // id → "samples/foo.wav"
  for (const entry of byKey.values()) {
    const base = sanitizeName(entry.name) || "sample";
    let candidate = `${base}.wav`;
    let n = 2;
    while (takenFilenames.has(candidate.toLowerCase())) {
      candidate = `${base}-${n++}.wav`;
    }
    takenFilenames.add(candidate.toLowerCase());
    sampleFiles.set(entry.id, `samples/${candidate}`);
  }

  // Build the JSON manifest.
  const sampleManifest: WorkspaceJsonV1["samples"] = Array.from(byKey.values()).map(
    (entry) => ({
      id: entry.id,
      name: entry.name,
      file: sampleFiles.get(entry.id)!,
      sampleFrames: entry.sampleFrames,
      byteLength: entry.bytes.length,
    }),
  );

  const groupManifest: WorkspaceJsonV1["groups"] = groups.map((g) => ({
    id: g.id,
    name: g.name,
    color: g.color,
    samplePool: g.samplePool.map((s) => ({ id: s.id })),
  }));

  const padManifest: WorkspaceJsonV1["pads"] = pads.map((p, i) => {
    if (!p) return null;
    let sample: WorkspaceJsonV1["pads"][number] extends infer T
      ? T extends { sample: infer S }
        ? S
        : never
      : never = null;
    if (p.sample) {
      const id = p.sample.sourceId ?? padSampleKey(p.sample.name, p.sample.sampleFrames);
      sample = {
        sampleId: id,
        name: p.sample.name,
        originalName: p.sample.originalName,
        sourceId: p.sample.sourceId,
      };
    }
    return {
      index: i,
      sample,
      settings: p.settings,
      groupId: p.groupId,
    };
  });

  const json: WorkspaceJsonV1 = {
    version: 1,
    exportedAt: new Date().toISOString(),
    exportedBy: "kitboy",
    kitName,
    currentBank,
    promoteEnabled,
    sequencer: {
      bpm: clampSequencerBpm(input.sequencerBpm ?? DEFAULT_SEQUENCER_BPM),
      tracks: sequencer.flatMap((row, padIndex) => {
        const steps = row.flatMap((active, stepIndex) => active ? [stepIndex] : []);
        return steps.length ? [{ padIndex, steps }] : [];
      }),
    },
    samples: sampleManifest,
    groups: groupManifest,
    pads: padManifest,
  };

  const zip = new JSZip();
  zip.file("workspace.json", JSON.stringify(json, null, 2));

  let totalSampleBytes = 0;
  for (const entry of byKey.values()) {
    const path = sampleFiles.get(entry.id)!;
    // Cast through ArrayBufferLike — JSZip's types haven't caught up to
    // SharedArrayBuffer-aware Uint8Array typings shipped in TS 5.7+.
    zip.file(path, entry.bytes as unknown as Uint8Array);
    totalSampleBytes += entry.bytes.length;
  }

  const blob = await zip.generateAsync({ type: "blob" });
  return {
    blob,
    jsonBytes: JSON.stringify(json).length,
    sampleCount: byKey.size,
    totalBytes: blob.size,
  };
}

// Re-exported so callers don't have to import from `types` separately —
// keeps the workspace export module self-contained.
export type { SampleSource };
