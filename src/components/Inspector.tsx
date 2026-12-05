import type { Group, PadSettings } from "../lib/types";
import { COLOR_PRESETS, NO_COLOR, colorToHex, hexToColor } from "../lib/color";

interface Props {
  padNumber: number | null;
  bankLabel: string | null;
  sampleName: string | null;
  settings: PadSettings | null;
  group: Group | null;
  poolSize: number;
  canShuffle: boolean;
  // Per-pad sample history scrub for the currently selected pad. Same scrub
  // semantics as the per-pad on-grid buttons, surfaced here so the user can
  // step back/forward from the inspector after a shuffle.
  canHistoryBack: boolean;
  canHistoryForward: boolean;
  onChange: (next: Partial<PadSettings>) => void;
  onShuffle: () => void;
  onStepHistory: (direction: -1 | 1) => void;
}

export default function Inspector({
  padNumber,
  bankLabel,
  sampleName,
  settings,
  group,
  poolSize,
  canShuffle,
  canHistoryBack,
  canHistoryForward,
  onChange,
  onShuffle,
  onStepHistory,
}: Props) {
  if (padNumber == null || settings == null) {
    return (
      <div className="inspector inspector-empty">
        <div className="inspector-empty-mark">—</div>
        <div className="inspector-empty-text">
          Select a pad to edit. Drag samples in, or paint groups and colors first.
        </div>
      </div>
    );
  }

  return (
    <div className="inspector">
      <div className="inspector-id">
        <div className="inspector-pad-number">
          <span className="inspector-bank">{bankLabel}</span>
          <span className="inspector-padnum">{String(padNumber).padStart(2, "0")}</span>
        </div>
        <div className="inspector-id-body">
          <div className="inspector-sample">
            {sampleName ?? <em className="dim">no sample</em>}
          </div>
          {group && (
            <span
              className="inspector-group"
              style={{
                borderColor: colorToHex(group.color),
                color: colorToHex(group.color),
              }}
              title={`Group: ${group.name}`}
            >
              {group.name}
              <span className="inspector-group-count">· {poolSize}</span>
            </span>
          )}
        </div>
        <div
          className="inspector-shuffle-group"
          role="group"
          aria-label="Shuffle this pad and scrub history"
        >
          <button
            type="button"
            className="shuffle-step-btn"
            onClick={() => onStepHistory(-1)}
            disabled={!canHistoryBack}
            title="Previous sample on this pad"
            aria-label="Previous sample"
          >
            ‹
          </button>
          <button
            type="button"
            className="shuffle-btn"
            onClick={onShuffle}
            disabled={!canShuffle}
            title={
              !group
                ? "Assign this pad to a group to enable shuffle"
                : poolSize === 0
                  ? "Group pool is empty"
                  : `Shuffle from "${group.name}" (${poolSize} samples)`
            }
          >
            <span className="shuffle-arrow">⇄</span>
            Shuffle
          </button>
          <button
            type="button"
            className="shuffle-step-btn"
            onClick={() => onStepHistory(1)}
            disabled={!canHistoryForward}
            title="Next sample on this pad"
            aria-label="Next sample"
          >
            ›
          </button>
        </div>
      </div>

      <div className="inspector-controls">
        <Control label="Mode">
          <div className="seg">
            <button
              type="button"
              className={settings.oneShot ? "seg-btn active" : "seg-btn"}
              onClick={() => onChange({ oneShot: true })}
            >
              One-shot
            </button>
            <button
              type="button"
              className={!settings.oneShot ? "seg-btn active" : "seg-btn"}
              onClick={() => onChange({ oneShot: false })}
            >
              Hold
            </button>
          </div>
        </Control>

        <Control label="Tune">
          <div className="tune-pair">
            <NumberControl
              value={settings.tuneCoarse}
              min={-36}
              max={36}
              step={1}
              onChange={(v) => onChange({ tuneCoarse: v })}
              suffix="st"
            />
            <NumberControl
              value={settings.tuneFine}
              min={-100}
              max={100}
              step={1}
              onChange={(v) => onChange({ tuneFine: v })}
              suffix="¢"
            />
          </div>
        </Control>

        <Control label="Volume">
          <SliderControl
            value={settings.volume}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChange({ volume: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
        </Control>

        <Control label="Pan">
          <SliderControl
            value={settings.pan}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => onChange({ pan: v })}
            format={formatPan}
          />
        </Control>
      </div>

      <div className="inspector-color-row">
        <div className="control-label">Color</div>
        <ColorControl
          value={settings.color}
          onChange={(v) => onChange({ color: v })}
        />
      </div>
    </div>
  );
}

function Control({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="control">
      <div className="control-label">{label}</div>
      <div className="control-body">{children}</div>
    </div>
  );
}

interface NumberControlProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  suffix?: string;
}

function NumberControl({ value, min, max, step, onChange, suffix }: NumberControlProps) {
  return (
    <div className="num">
      <button
        type="button"
        className="num-btn"
        onClick={() => onChange(clamp(value - step, min, max))}
        aria-label="Decrease"
      >
        −
      </button>
      <input
        type="number"
        className="num-input"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(clamp(v, min, max));
        }}
      />
      {suffix && <span className="num-suffix">{suffix}</span>}
      <button
        type="button"
        className="num-btn"
        onClick={() => onChange(clamp(value + step, min, max))}
        aria-label="Increase"
      >
        +
      </button>
    </div>
  );
}

interface SliderControlProps {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}

function SliderControl({ value, min, max, step, onChange, format }: SliderControlProps) {
  return (
    <div className="slider">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        onDoubleClick={() => onChange((min + max) / 2)}
        title="Double-click to center"
      />
      <span className="slider-value">{format(value)}</span>
    </div>
  );
}

interface ColorControlProps {
  value: number;
  onChange: (v: number) => void;
}

function ColorControl({ value, onChange }: ColorControlProps) {
  return (
    <div className="color-presets compact">
      <button
        type="button"
        className={`color-swatch color-none ${value === NO_COLOR ? "active" : ""}`}
        onClick={() => onChange(NO_COLOR)}
        title="No color"
        aria-label="No color"
      >
        ∅
      </button>
      {COLOR_PRESETS.map((preset) => (
        <button
          key={preset.value}
          type="button"
          className={`color-swatch ${value === preset.value ? "active" : ""}`}
          style={{ background: colorToHex(preset.value) }}
          onClick={() => onChange(preset.value)}
          title={preset.name}
          aria-label={preset.name}
        />
      ))}
      <input
        type="color"
        className="color-custom"
        value={value === NO_COLOR ? "#888888" : colorToHex(value)}
        onChange={(e) => onChange(hexToColor(e.target.value))}
        title="Custom"
      />
    </div>
  );
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function formatPan(v: number): string {
  const centered = (v - 0.5) * 2;
  if (Math.abs(centered) < 0.01) return "C";
  const side = centered < 0 ? "L" : "R";
  return `${side} ${Math.round(Math.abs(centered) * 100)}`;
}
