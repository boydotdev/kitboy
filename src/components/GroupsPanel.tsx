import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { COLOR_PRESETS, colorToHex } from "../lib/color";
import type { Group, PadState, SampleSource } from "../lib/types";

interface Props {
  groups: Group[];
  pads: (PadState | null)[]; // full 128
  onAddGroup: () => void;
  onRenameGroup: (id: string, name: string) => void;
  onRecolorGroup: (id: string, color: number) => void;
  onDeleteGroup: (id: string) => void;
  onAddPoolFiles: (groupId: string, files: FileList) => void;
  onRemovePoolSample: (groupId: string, sampleId: string) => void;
  onShuffleGroup: (groupId: string) => void;
  onPreviewSample: (source: SampleSource) => void;
  // Opens the batch-export modal preselected to this single group. The
  // actual zip-build lives in App.
  onOpenM8Export: (groupId: string) => void;
}

export default function GroupsPanel(props: Props) {
  const { groups, onAddGroup } = props;

  return (
    <div className="groups-panel">
      <div className="groups-header">
        <div className="groups-title-wrap">
          <span className="groups-title">Groups</span>
          <span className="groups-count" aria-label={`${groups.length} groups`}>
            {String(groups.length).padStart(2, "0")}
          </span>
        </div>
        <button type="button" onClick={onAddGroup} className="add-group-btn">
          <span aria-hidden="true">+</span> New
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="groups-empty">
          <span className="groups-empty-mark">⌬</span>
          <p>No groups yet.</p>
          <small>
            Create one to bundle pads, then drop samples to build a shuffle pool.
          </small>
        </div>
      ) : (
        <div className="groups-list">
          {groups.map((g, i) => (
            <GroupCard key={g.id} group={g} index={i} {...props} />
          ))}
        </div>
      )}
    </div>
  );
}

interface CardProps extends Props {
  group: Group;
  index: number;
}

function GroupCard({
  group,
  index,
  pads,
  onRenameGroup,
  onRecolorGroup,
  onDeleteGroup,
  onAddPoolFiles,
  onRemovePoolSample,
  onShuffleGroup,
  onPreviewSample,
  onOpenM8Export,
}: CardProps) {
  const [dragOver, setDragOver] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(group.name);
  const [expanded, setExpanded] = useState(false);
  const [colorOpen, setColorOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState({ top: 0, left: 0 });
  const nameInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stripeRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  // Counts nested dragenter/dragleave so the overlay clears only when the
  // pointer truly exits the card (children fire leave on internal crossings).
  const dragDepthRef = useRef(0);

  // A drag ending outside any drop target (Esc, drop on a non-target) leaves
  // the overlay stuck — clear on global dragend.
  useEffect(() => {
    const onEnd = () => {
      dragDepthRef.current = 0;
      setDragOver(false);
    };
    window.addEventListener("dragend", onEnd);
    window.addEventListener("drop", onEnd);
    return () => {
      window.removeEventListener("dragend", onEnd);
      window.removeEventListener("drop", onEnd);
    };
  }, []);

  // Position the popover relative to the color stripe and close on outside
  // click / Esc. Portaled so parent overflow:hidden / overflow:auto can't
  // clip it.
  useEffect(() => {
    if (!colorOpen) return;
    if (stripeRef.current) {
      const rect = stripeRef.current.getBoundingClientRect();
      setPopoverPos({ top: rect.bottom + 6, left: rect.left });
    }
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (stripeRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setColorOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setColorOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [colorOpen]);

  const padCount = pads.filter((p) => p?.groupId === group.id).length;
  const poolSize = group.samplePool.length;
  const hasPool = poolSize > 0;

  // Set of pool sourceIds that appear on at least one pad anywhere in the
  // kit. Drives the filled-vs-outline cell rendering in the usage grid.
  const usedSourceIds = useMemo(() => {
    const used = new Set<string>();
    for (const p of pads) {
      const sid = p?.sample?.sourceId;
      if (sid) used.add(sid);
    }
    return used;
  }, [pads]);

  const groupHex = colorToHex(group.color);

  // Debounce hover-previews so scrubbing across the grid doesn't fire one
  // voice per cell — wait a beat for the pointer to settle. Click bypasses
  // this and plays immediately.
  const previewTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (previewTimerRef.current != null) {
        window.clearTimeout(previewTimerRef.current);
      }
    };
  }, []);
  const schedulePreview = (s: SampleSource) => {
    if (previewTimerRef.current != null) {
      window.clearTimeout(previewTimerRef.current);
    }
    previewTimerRef.current = window.setTimeout(() => {
      onPreviewSample(s);
      previewTimerRef.current = null;
    }, 60);
  };
  const cancelPreview = () => {
    if (previewTimerRef.current != null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  };

  const commitName = () => {
    setEditingName(false);
    const trimmed = draftName.trim();
    if (trimmed && trimmed !== group.name) onRenameGroup(group.id, trimmed);
    else setDraftName(group.name);
  };

  return (
    <div
      className={`group-card ${dragOver ? "drop" : ""}`}
      onDragEnter={(e) => {
        // Internal sample-cell drags (application/x-mpc-sample) target pads,
        // not pools — ignore them so the "drop to add to pool" overlay
        // doesn't flash when reordering or sending a cell to a pad.
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        dragDepthRef.current += 1;
        setDragOver(true);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDragLeave={() => {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        dragDepthRef.current = 0;
        setDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onAddPoolFiles(group.id, e.dataTransfer.files);
        }
      }}
    >
      {/* Color stripe opens a palette-only picker — the MPC standalone only
          renders colors from its built-in palette, so a free-form RGB
          picker would let users pick colors that won't display on hardware. */}
      <button
        ref={stripeRef}
        type="button"
        className="group-color-stripe"
        style={{ background: colorToHex(group.color) }}
        onClick={() => setColorOpen((v) => !v)}
        title="Click to change group color"
        aria-label={`${group.name} color`}
        aria-expanded={colorOpen}
      />
      {colorOpen &&
        createPortal(
          <div
            ref={popoverRef}
            className="group-color-popover"
            role="menu"
            style={{ top: popoverPos.top, left: popoverPos.left }}
          >
            {COLOR_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                className={`group-color-swatch ${
                  preset.value === group.color ? "active" : ""
                }`}
                style={{ background: colorToHex(preset.value) }}
                onClick={() => {
                  onRecolorGroup(group.id, preset.value);
                  setColorOpen(false);
                }}
                title={preset.name}
                aria-label={preset.name}
              />
            ))}
          </div>,
          document.body,
        )}

      <div className="group-card-body">
        <div className="group-card-head">
          <span className="group-index" aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          {editingName ? (
            <input
              ref={nameInputRef}
              className="group-name-input"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") {
                  setDraftName(group.name);
                  setEditingName(false);
                }
              }}
              autoFocus
              maxLength={32}
            />
          ) : (
            <span
              className="group-name"
              onClick={() => {
                setDraftName(group.name);
                setEditingName(true);
                window.setTimeout(() => nameInputRef.current?.focus(), 0);
              }}
              title="Click to rename"
            >
              {group.name}
            </span>
          )}
          <div className="group-action-cluster">
            <button
              type="button"
              className="group-icon-btn"
              onClick={() => onShuffleGroup(group.id)}
              disabled={poolSize === 0 || padCount === 0}
              title="Re-randomize all pads in this group"
              aria-label="Shuffle group"
            >
              ⇄
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".wav,.aif,.aiff,.flac,.mp3,.ogg"
              multiple
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files) onAddPoolFiles(group.id, e.target.files);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
            />
            <button
              type="button"
              className="group-icon-btn"
              onClick={() => fileInputRef.current?.click()}
              title="Add samples to pool"
              aria-label="Add samples"
            >
              ＋
            </button>
            <button
              type="button"
              className="group-icon-btn group-icon-m8"
              onClick={() => onOpenM8Export(group.id)}
              disabled={poolSize === 0}
              title="Export as M8 tracker kit (sliced WAV)"
              aria-label="Export as M8 kit"
            >
              ▤
            </button>
            <button
              type="button"
              className={`group-icon-btn group-toggle-btn ${expanded ? "open" : ""}`}
              onClick={() => setExpanded((v) => !v)}
              disabled={!hasPool}
              title={hasPool ? (expanded ? "Collapse pool" : "Expand pool") : "Pool is empty"}
              aria-label={expanded ? "Collapse pool" : "Expand pool"}
              aria-expanded={expanded}
            >
              ⌄
            </button>
            <button
              type="button"
              className="group-icon-btn group-icon-danger"
              onClick={() => onDeleteGroup(group.id)}
              title="Delete group"
              aria-label="Delete group"
            >
              ×
            </button>
          </div>
        </div>

        <div className="group-meter">
          <span className="group-meter-block">
            <b>{String(padCount).padStart(2, "0")}</b>
            <i>Pads</i>
          </span>
          <span className="group-meter-sep" aria-hidden="true" />
          <span className="group-meter-block">
            <b>{String(poolSize).padStart(2, "0")}</b>
            <i>Pool</i>
          </span>
          <span className="group-meter-sep" aria-hidden="true" />
          <span className="group-meter-block">
            <b>{String(group.samplePool.filter((s) => usedSourceIds.has(s.id)).length).padStart(2, "0")}</b>
            <i>Used</i>
          </span>
        </div>

        {/* Contribution-style usage grid: one cell per pool sample, filled in
            group color when the sample is currently on a pad, outlined when
            it's idle. */}
        {hasPool && (
          <div className="group-usage-grid" aria-label={`${group.name} sample usage`}>
            {group.samplePool.map((s) => {
              const used = usedSourceIds.has(s.id);
              return (
                <span
                  key={s.id}
                  className={`usage-cell ${used ? "used" : ""}`}
                  style={used ? { background: groupHex } : undefined}
                  title={s.name}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "copy";
                    e.dataTransfer.setData(
                      "application/x-mpc-sample",
                      `${group.id}:${s.id}`,
                    );
                    e.dataTransfer.setData("text/plain", s.name);
                  }}
                  onMouseEnter={() => schedulePreview(s)}
                  onMouseLeave={cancelPreview}
                  onClick={() => {
                    cancelPreview();
                    onPreviewSample(s);
                  }}
                />
              );
            })}
          </div>
        )}

        {!hasPool && (
          <div className="group-pool-hint">Drag samples onto this card to build the pool.</div>
        )}
      </div>

      {/* Pool — collapsible accordion. Hidden when collapsed. */}
      {hasPool && expanded && (
        <ul className="group-pool">
          {group.samplePool.map((s) => {
            const used = usedSourceIds.has(s.id);
            return (
              <li key={s.id} className={`pool-item ${used ? "used" : ""}`}>
                <span className="pool-dot" aria-hidden="true" />
                <span className="pool-name" title={s.name}>{s.name}</span>
                <button
                  type="button"
                  className="pool-remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemovePoolSample(group.id, s.id);
                  }}
                  aria-label={`Remove ${s.name}`}
                  title="Remove from pool"
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
