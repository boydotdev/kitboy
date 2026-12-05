import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { formatBytes, sanitizeName } from "../lib/sanitize";
import {
  ABLETON_MAX_PADS,
  type AbletonExportOptions,
} from "../lib/ableton";
import type { PadState } from "../lib/types";

interface Props {
  kitName: string;
  pads: (PadState | null)[];
  onClose: () => void;
  onExport: (opts: AbletonExportOptions) => void;
}

// Ableton .adg export options. Smaller surface than the M8 modal — we have
// fewer choices to expose (Live decides bit depth from the WAV, sample
// rate is fixed at 44.1 kHz, the format itself is one thing).
export default function AbletonExportModal({
  kitName,
  pads,
  onClose,
  onExport,
}: Props) {
  const [name, setName] = useState(kitName);
  const [chokePerGroup, setChokePerGroup] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Count what'll actually make it into the .adg vs. what falls past MIDI 127.
  const counts = useMemo(() => {
    let fit = 0;
    let skipped = 0;
    pads.forEach((p, i) => {
      if (!p?.sample) return;
      if (i < ABLETON_MAX_PADS) fit++;
      else skipped++;
    });
    return { fit, skipped };
  }, [pads]);

  const cleanName = sanitizeName(name) || "Kit";
  const canExport = !submitting && counts.fit > 0 && name.trim().length > 0;

  const handleSubmit = () => {
    if (!canExport) return;
    setSubmitting(true);
    onExport({ kitName: cleanName, chokePerGroup });
  };

  return createPortal(
    <div className="m8-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="m8-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ableton-modal-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="m8-modal-head">
          <h2 id="ableton-modal-title" className="m8-modal-title">
            Export to Ableton
          </h2>
          <span className="m8-modal-sub">
            Drum rack .adg for Live 11/12 · pad 1 = C2 (MIDI 36)
          </span>
          <button
            type="button"
            className="m8-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </header>

        <div className="m8-modal-body">
          <label className="m8-field">
            <span className="m8-field-label">Kit name</span>
            <input
              className="m8-field-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={48}
              autoFocus
            />
          </label>
          <div className="m8-field-preview">
            <span className="m8-field-preview-label">zip</span>
            <code>{cleanName}.zip → {cleanName}/{cleanName}.adg</code>
          </div>

          <fieldset className="m8-fieldset">
            <legend>Choke groups</legend>
            <label className="m8-radio">
              <input
                type="radio"
                checked={!chokePerGroup}
                onChange={() => setChokePerGroup(false)}
              />
              <span className="m8-radio-label">No choking</span>
              <span className="m8-radio-hint">all pads polyphonic</span>
            </label>
            <label className="m8-radio">
              <input
                type="radio"
                checked={chokePerGroup}
                onChange={() => setChokePerGroup(true)}
              />
              <span className="m8-radio-label">One choke group per MPC group</span>
              <span className="m8-radio-hint">e.g. hi-hats cut each other off</span>
            </label>
          </fieldset>

          <div className="m8-summary">
            <span>
              {counts.fit} pad{counts.fit === 1 ? "" : "s"} fit
            </span>
            {counts.skipped > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{counts.skipped} past MIDI 127 (skipped)</span>
              </>
            )}
          </div>

          {counts.skipped > 0 && (
            <div className="m8-warn">
              MIDI tops out at note 127. Pads in banks G/H beyond pad 92 won't
              be addressable in Live and will be omitted from the .adg.
            </div>
          )}
          {counts.fit === 0 && (
            <div className="m8-warn">
              No loaded pads in range — drop samples first.
            </div>
          )}

          <div className="m8-summary" style={{ opacity: 0.7 }}>
            <span>Samples re-encoded to 16-bit · 44.1 kHz</span>
          </div>
        </div>

        <footer className="m8-modal-foot">
          <button type="button" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            disabled={!canExport}
            onClick={handleSubmit}
          >
            {submitting ? "Building…" : `Export ${counts.fit} pad${
              counts.fit === 1 ? "" : "s"
            }`}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

// Re-export so callers don't need both modules.
export { formatBytes };
