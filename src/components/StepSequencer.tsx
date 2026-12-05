import { useEffect, useState } from "react";
import { clampSequencerBpm, SEQUENCER_STEPS } from "../lib/sequencer";

interface StepSequencerProps {
  bankLabel: string;
  selectedPadNumber: number | null;
  selectedSampleName: string | null;
  steps: readonly boolean[];
  bpm: number;
  playing: boolean;
  currentStep: number;
  bankHasSteps: boolean;
  onToggleStep: (stepIndex: number) => void;
  onBpmChange: (bpm: number) => void;
  onTogglePlay: () => void;
  onClearTrack: () => void;
  onClearBank: () => void;
}

export default function StepSequencer({
  bankLabel,
  selectedPadNumber,
  selectedSampleName,
  steps,
  bpm,
  playing,
  currentStep,
  bankHasSteps,
  onToggleStep,
  onBpmChange,
  onTogglePlay,
  onClearTrack,
  onClearBank,
}: StepSequencerProps) {
  const hasTrack = selectedPadNumber !== null && selectedSampleName !== null;
  const [bpmDraft, setBpmDraft] = useState(String(bpm));

  useEffect(() => setBpmDraft(String(bpm)), [bpm]);

  const commitBpm = () => {
    const next = clampSequencerBpm(Number(bpmDraft));
    setBpmDraft(String(next));
    onBpmChange(next);
  };

  return (
    <section className={`step-sequencer ${playing ? "is-playing" : ""}`} aria-label="16-step sequencer">
      <div className="sequencer-transport">
        <span className="sequencer-title">SEQ · BANK {bankLabel}</span>
        <button
          type="button"
          className="sequencer-play"
          aria-pressed={playing}
          disabled={!bankHasSteps}
          onClick={onTogglePlay}
        >
          {playing ? "■ STOP" : "▶ PLAY"}
        </button>
        <label className="sequencer-bpm">
          <span>BPM</span>
          <input
            type="number"
            min={40}
            max={240}
            inputMode="numeric"
            value={bpmDraft}
            onChange={(event) => setBpmDraft(event.target.value)}
            onBlur={commitBpm}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        </label>
        <button type="button" disabled={!bankHasSteps} onClick={onClearBank}>CLEAR BANK</button>
      </div>
      <div className="sequencer-track">
        <div className="sequencer-track-name" title={selectedSampleName ?? undefined}>
          {hasTrack ? (
            <><b>{bankLabel}{String(selectedPadNumber).padStart(2, "0")}</b><span>{selectedSampleName}</span></>
          ) : (
            <span>Select a loaded pad</span>
          )}
        </div>
        <div className="sequencer-steps" role="group" aria-label={hasTrack ? `${selectedSampleName} steps` : "No pad selected"}>
          {Array.from({ length: SEQUENCER_STEPS }, (_, stepIndex) => (
            <button
              key={stepIndex}
              type="button"
              className={`${steps[stepIndex] ? "is-on" : ""} ${currentStep === stepIndex ? "is-current" : ""} ${stepIndex % 4 === 0 ? "is-beat" : ""}`}
              aria-label={`Step ${stepIndex + 1}`}
              aria-pressed={steps[stepIndex] ?? false}
              disabled={!hasTrack}
              onClick={() => onToggleStep(stepIndex)}
            >
              <span>{stepIndex + 1}</span>
            </button>
          ))}
        </div>
        <button type="button" className="sequencer-clear-track" disabled={!hasTrack || !steps.some(Boolean)} onClick={onClearTrack}>
          CLEAR TRACK
        </button>
      </div>
    </section>
  );
}
