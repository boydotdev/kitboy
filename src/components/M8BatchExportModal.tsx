import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  estimateM8KitSize,
  getGroupExportSlices,
  sanitizeM8Filename,
  M8_MAX_SLICES,
  type M8BatchExportOptions,
  type M8Format,
  type M8Scope,
} from "../lib/m8";
import { formatBytes, sanitizeName } from "../lib/sanitize";
import { colorToHex } from "../lib/color";
import type { Group, PadState } from "../lib/types";

interface Props {
  kitName: string;
  groups: Group[];
  pads: (PadState | null)[];
  // Groups to start checked. If empty, opens with all groups selected.
  initialSelectedIds?: string[];
  onClose: () => void;
  onExport: (opts: M8BatchExportOptions) => void;
}

// Multi-group M8 export modal. Renders a checkbox list of every group with
// live per-group slice count + size; the top controls (scope, format,
// prefix) apply globally to every selected group. Output is a single zip
// with one .WAV per selected group.
export default function M8BatchExportModal({
  kitName,
  groups,
  pads,
  initialSelectedIds,
  onClose,
  onExport,
}: Props) {
  const [selected, setSelected] = useState<Set<string>>(() => {
    if (initialSelectedIds && initialSelectedIds.length > 0) {
      return new Set(initialSelectedIds);
    }
    return new Set(groups.map((g) => g.id));
  });
  const [scope, setScope] = useState<M8Scope>("all");
  const [format, setFormat] = useState<M8Format>("16-mono");
  const [prefix, setPrefix] = useState<string>(() => {
    const base = sanitizeName(kitName);
    return base ? `${base}_` : "";
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Per-group info computed in the current scope. Recomputed when scope
  // changes since the slice count can shrink/grow dramatically.
  const groupRows = useMemo(
    () =>
      groups.map((g) => {
        const slices = getGroupExportSlices(g, pads, scope);
        const size = estimateM8KitSize(slices, format);
        return {
          group: g,
          slices: slices.length,
          size,
          overCap: slices.length > M8_MAX_SLICES,
          empty: slices.length === 0,
        };
      }),
    [groups, pads, scope, format],
  );

  const selectedRows = groupRows.filter((r) => selected.has(r.group.id));
  const totalSlices = selectedRows.reduce((n, r) => n + r.slices, 0);
  const totalBytes = selectedRows.reduce((n, r) => n + r.size, 0);
  const anyOverCap = selectedRows.some((r) => r.overCap);
  const anyEmpty = selectedRows.some((r) => r.empty);
  const canExport =
    !submitting && selected.size > 0 && !anyOverCap && !anyEmpty;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(groups.map((g) => g.id)));
  const selectNone = () => setSelected(new Set());

  const handleSubmit = () => {
    if (!canExport) return;
    setSubmitting(true);
    onExport({
      groupIds: Array.from(selected),
      scope,
      format,
      prefix,
    });
  };

  // Preview the on-disk filename for the first selected group so users see
  // exactly what they'll get before clicking Export.
  const previewFilename = (() => {
    const first = selectedRows[0]?.group;
    if (!first) return "";
    return `${sanitizeM8Filename(prefix + first.name)}.WAV`;
  })();

  return createPortal(
    <div className="m8-modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="m8-modal m8-batch-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="m8-batch-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="m8-modal-head">
          <h2 id="m8-batch-title" className="m8-modal-title">
            Export to M8
          </h2>
          <span className="m8-modal-sub">
            One .WAV per selected group, bundled in a zip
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
          {/* Top controls — apply to every selected group */}
          <label className="m8-field">
            <span className="m8-field-label">Filename prefix</span>
            <input
              className="m8-field-input"
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              maxLength={32}
              placeholder="(optional)"
            />
          </label>
          {previewFilename && (
            <div className="m8-field-preview">
              <span className="m8-field-preview-label">first file</span>
              <code>{previewFilename}</code>
            </div>
          )}

          <fieldset className="m8-fieldset">
            <legend>Include per group</legend>
            <label className="m8-radio">
              <input
                type="radio"
                name="m8-scope"
                checked={scope === "all"}
                onChange={() => setScope("all")}
              />
              <span className="m8-radio-label">All pool samples</span>
            </label>
            <label className="m8-radio">
              <input
                type="radio"
                name="m8-scope"
                checked={scope === "assigned"}
                onChange={() => setScope("assigned")}
              />
              <span className="m8-radio-label">Only samples on pads</span>
            </label>
          </fieldset>

          <fieldset className="m8-fieldset">
            <legend>Format · 44.1 kHz</legend>
            <label className="m8-radio">
              <input
                type="radio"
                name="m8-format"
                checked={format === "16-mono"}
                onChange={() => setFormat("16-mono")}
              />
              <span className="m8-radio-label">16-bit · mono</span>
              <span className="m8-radio-hint">small file</span>
            </label>
            <label className="m8-radio">
              <input
                type="radio"
                name="m8-format"
                checked={format === "24-stereo"}
                onChange={() => setFormat("24-stereo")}
              />
              <span className="m8-radio-label">24-bit · stereo</span>
              <span className="m8-radio-hint">M8 max quality</span>
            </label>
          </fieldset>

          {/* Per-group checklist */}
          <div className="m8-batch-list-head">
            <span className="m8-field-label">Groups</span>
            <div className="m8-batch-bulk">
              <button type="button" onClick={selectAll}>All</button>
              <button type="button" onClick={selectNone}>None</button>
            </div>
          </div>
          <ul className="m8-batch-list">
            {groupRows.length === 0 && (
              <li className="m8-batch-empty">No groups yet — create one first.</li>
            )}
            {groupRows.map((row) => {
              const checked = selected.has(row.group.id);
              const disabled = row.empty;
              return (
                <li
                  key={row.group.id}
                  className={`m8-batch-row ${row.overCap ? "over-cap" : ""} ${
                    row.empty ? "empty" : ""
                  }`}
                >
                  <label className="m8-batch-row-pick">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(row.group.id)}
                      disabled={disabled}
                    />
                    <span
                      className="m8-batch-row-swatch"
                      style={{ background: colorToHex(row.group.color) }}
                      aria-hidden="true"
                    />
                    <span className="m8-batch-row-name">{row.group.name}</span>
                  </label>
                  <span className="m8-batch-row-stats">
                    <span>{row.slices} slice{row.slices === 1 ? "" : "s"}</span>
                    <span aria-hidden="true">·</span>
                    <span>~{formatBytes(row.size)}</span>
                  </span>
                  {row.overCap && (
                    <span className="m8-batch-row-warn">
                      &gt; {M8_MAX_SLICES} — split the group
                    </span>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="m8-summary">
            <span>
              {selected.size} group{selected.size === 1 ? "" : "s"} selected
            </span>
            <span aria-hidden="true">·</span>
            <span>{totalSlices} total slices</span>
            <span aria-hidden="true">·</span>
            <span>~{formatBytes(totalBytes)}</span>
          </div>

          {anyOverCap && (
            <div className="m8-warn">
              At least one selected group exceeds M8's {M8_MAX_SLICES}-slice
              cap. Deselect it or switch to &ldquo;Only samples on pads&rdquo;.
            </div>
          )}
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
            {submitting ? "Rendering…" : `Export ${selected.size} group${
              selected.size === 1 ? "" : "s"
            }`}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
