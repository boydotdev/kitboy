import { useEffect, useRef, useState } from "react";
import { BANK_LABELS, type BankIndex } from "../lib/types";
import Tooltip from "./Tooltip";

interface CopyMenuProps {
  currentBank: BankIndex;
  onCopy: (target: BankIndex) => void;
}

export function CopyBankMenu({ currentBank, onCopy }: CopyMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="bank-action" ref={ref}>
      <Tooltip
        text={
          <>
            <b>Copy bank</b> — duplicate the 16 pads of bank{" "}
            {BANK_LABELS[currentBank]} (samples, settings, group assignments,
            colors) onto another bank.
          </>
        }
      >
        <button
          type="button"
          className={`bank-action-trigger ${open ? "active" : ""}`}
          onClick={() => setOpen((v) => !v)}
        >
          ⎘ Copy →
        </button>
      </Tooltip>
      {open && (
        <div className="bank-action-menu" role="menu">
          <span className="bank-action-menu-label">
            Copy bank {BANK_LABELS[currentBank]} to:
          </span>
          <div className="bank-action-menu-row">
            {BANK_LABELS.map((label, i) => {
              if (i === currentBank) return null;
              return (
                <button
                  key={label}
                  type="button"
                  className="bank-action-target"
                  onClick={() => {
                    onCopy(i as BankIndex);
                    setOpen(false);
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface PromoteProps {
  enabled: boolean;
  onToggle: () => void;
}

// Toggle for the "promote samples from deeper banks" randomize mode. Lives
// next to the Randomize controls because that's the verb it modifies. Uses
// the `.active` class to inherit the amber on-state from theme CSS.
export function PromoteToggle({ enabled, onToggle }: PromoteProps) {
  return (
    <Tooltip
      text={
        <>
          <b>Promote</b> — when ON, Randomize can swap samples from later
          banks (same group) into the current bank, so deeper picks rotate
          to the front. When OFF, Randomize only pulls fresh samples from
          the group's pool.
        </>
      }
    >
      <button
        type="button"
        className={`bank-action-trigger promote-toggle ${enabled ? "active" : ""}`}
        onClick={onToggle}
        aria-pressed={enabled}
      >
        ↥ Promote {enabled ? "ON" : "OFF"}
      </button>
    </Tooltip>
  );
}

interface KeyboardModeProps {
  enabled: boolean;
  onToggle: () => void;
}

// One-handed playing: 1234/QWER/ASDF/ZXCV trigger pads in the current bank,
// ←/→ scrub the active pad's history, ↓ shuffles it, ,/. move banks. The
// title attribute documents the binding for first-time users.
export function KeyboardModeToggle({ enabled, onToggle }: KeyboardModeProps) {
  return (
    <Tooltip
      text={
        <>
          <b>Keys</b> — one-handed playing.
          <ul className="ui-tooltip-list">
            <li>
              <kbd>1 2 3 4</kbd> <kbd>Q W E R</kbd> <kbd>A S D F</kbd>{" "}
              <kbd>Z X C V</kbd> play the 16 pads (top row to bottom).
            </li>
            <li>
              <kbd>↓</kbd> shuffles the last-played pad.
            </li>
            <li>
              <kbd>←</kbd> <kbd>→</kbd> scrub its sample history.
            </li>
            <li>
              <kbd>,</kbd> <kbd>.</kbd> step bank ← / →.
            </li>
          </ul>
          Auto-disables when you click into a text field.
        </>
      }
    >
      <button
        type="button"
        className={`bank-action-trigger keyboard-mode-toggle ${enabled ? "active" : ""}`}
        onClick={onToggle}
        aria-pressed={enabled}
        aria-label={`Keyboard play mode ${enabled ? "on" : "off"}`}
      >
        ⌨ Keys {enabled ? "ON" : "OFF"}
      </button>
    </Tooltip>
  );
}

interface RandomizeProps {
  onRandomize: () => void;
  onBack: () => void;
  onForward: () => void;
  canBack: boolean;
  canForward: boolean;
  disabled?: boolean;
}

export function RandomizePageButton({
  onRandomize,
  onBack,
  onForward,
  canBack,
  canForward,
  disabled,
}: RandomizeProps) {
  return (
    <div className="bank-action bank-action-randomize-group">
      <Tooltip text="Undo the last bank-wide Randomize on this bank.">
        <button
          type="button"
          className="bank-action-trigger bank-action-history"
          onClick={onBack}
          disabled={!canBack}
        >
          ← Back
        </button>
      </Tooltip>
      <Tooltip
        text={
          <>
            <b>Randomize</b> — re-roll every grouped pad on the current
            bank, pulling a fresh sample from each pad's group pool. Pads
            without a group are untouched.
          </>
        }
      >
        <button
          type="button"
          className="bank-action-trigger bank-action-randomize"
          onClick={onRandomize}
          disabled={disabled}
        >
          ⇄ Randomize
        </button>
      </Tooltip>
      <Tooltip text="Redo: step forward to a more recent Randomize on this bank.">
        <button
          type="button"
          className="bank-action-trigger bank-action-history"
          onClick={onForward}
          disabled={!canForward}
        >
          Forward →
        </button>
      </Tooltip>
    </div>
  );
}
