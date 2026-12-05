import Pad from "./Pad";
import {
  PADS_PER_BANK,
  type BankIndex,
  type Group,
  type PadState,
  type PaintMode,
} from "../lib/types";

// MPC visual order: pad 13–16 top row, pad 1–4 bottom row (within a bank).
const VISUAL_ORDER = [13, 14, 15, 16, 9, 10, 11, 12, 5, 6, 7, 8, 1, 2, 3, 4];

interface Props {
  pads: (PadState | null)[]; // full 128
  bank: BankIndex;
  selectedIdx: number | null; // absolute 0..127
  paintMode: PaintMode;
  groups: Group[];
  // Set of stable sample keys that appear on more than one pad (any bank).
  duplicateKeys: Set<string>;
  // Per-pad history existence flags, keyed by absolute pad index. Drives the
  // pad's ← / → buttons; the actual entries live in App.
  padCanBack: Set<number>;
  padCanForward: Set<number>;
  // Absolute index of the pad currently flashing from a MIDI hit (or null).
  midiFlashIdx: number | null;
  // Map of 1-based pad number (1..16) → uppercase key label. Empty when
  // keyboard-play mode is off; populated maps will render a key chip on
  // each pad.
  keyboardKeys: Record<number, string> | null;
  onDrop: (absoluteIdx: number, file: File) => void;
  onDropSampleSource: (absoluteIdx: number, groupId: string, sampleId: string) => void;
  onClick: (absoluteIdx: number) => void;
  onClear: (absoluteIdx: number) => void;
  onRename: (absoluteIdx: number, name: string) => void;
  onPaintApply: (absoluteIdx: number) => void;
  onShuffle: (absoluteIdx: number) => void;
  onStepHistory: (absoluteIdx: number, direction: -1 | 1) => void;
  onToggleLock: (absoluteIdx: number) => void;
}

export default function PadGrid({
  pads,
  bank,
  selectedIdx,
  paintMode,
  groups,
  duplicateKeys,
  padCanBack,
  padCanForward,
  midiFlashIdx,
  keyboardKeys,
  onDrop,
  onDropSampleSource,
  onClick,
  onClear,
  onRename,
  onPaintApply,
  onShuffle,
  onStepHistory,
  onToggleLock,
}: Props) {
  const bankBase = bank * PADS_PER_BANK;
  const groupById = new Map(groups.map((g) => [g.id, g]));

  return (
    <div className="pad-grid" role="group" aria-label="MPC pads">
      {VISUAL_ORDER.map((padNum) => {
        const localIdx = padNum - 1;
        const absoluteIdx = bankBase + localIdx;
        const state = pads[absoluteIdx];
        const group = state?.groupId ? groupById.get(state.groupId) ?? null : null;
        const canShuffle = !!group && group.samplePool.length > 0;
        let dup = false;
        if (state?.sample) {
          const key = state.sample.sourceId
            ? `src:${state.sample.sourceId}`
            : `name:${state.sample.name.toLowerCase()}`;
          dup = duplicateKeys.has(key);
        }
        return (
          <Pad
            key={`${bank}-${padNum}`}
            padNumber={padNum}
            state={state}
            selected={selectedIdx === absoluteIdx}
            paintMode={paintMode}
            group={group}
            canShuffle={canShuffle}
            isDuplicate={dup}
            onDrop={(file) => onDrop(absoluteIdx, file)}
            onDropSampleSource={(groupId, sampleId) =>
              onDropSampleSource(absoluteIdx, groupId, sampleId)
            }
            onClick={() => onClick(absoluteIdx)}
            onClear={() => onClear(absoluteIdx)}
            onRename={(name) => onRename(absoluteIdx, name)}
            onPaintApply={() => onPaintApply(absoluteIdx)}
            onShuffle={() => onShuffle(absoluteIdx)}
            canBack={padCanBack.has(absoluteIdx)}
            canForward={padCanForward.has(absoluteIdx)}
            externalPlaying={midiFlashIdx === absoluteIdx}
            onStepBack={() => onStepHistory(absoluteIdx, -1)}
            onStepForward={() => onStepHistory(absoluteIdx, 1)}
            onToggleLock={() => onToggleLock(absoluteIdx)}
            keyboardKey={keyboardKeys ? keyboardKeys[padNum] ?? null : null}
          />
        );
      })}
    </div>
  );
}
