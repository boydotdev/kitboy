import { useState, useRef, useEffect } from "react";
import type { CSSProperties } from "react";
import type { Group, PadState, PaintMode } from "../lib/types";
import { colorToHex } from "../lib/color";

// Module-scoped flag tracks whether a paint-drag is in progress. Set on
// mousedown on a pad while paint armed; cleared on mouseup anywhere. Lets
// us distinguish "user is dragging across pads to paint" from "user is
// dragging in some other unrelated way" (e.g. text drag from another tab).
let isPaintDragging = false;
if (typeof window !== "undefined") {
  window.addEventListener("mouseup", () => {
    isPaintDragging = false;
  });
}

interface Props {
  padNumber: number;
  state: PadState | null;
  selected: boolean;
  paintMode: PaintMode;
  group: Group | null;
  // pad's group pool size; gates the shuffle icon
  canShuffle: boolean;
  // True when this pad's sample also appears on another pad anywhere in the
  // kit. Renders a small low-key indicator — often intentional after a bank
  // copy, so the icon shouldn't be loud.
  isDuplicate: boolean;
  onDrop: (file: File) => void;
  // Internal drag from the per-group sample-usage grid. Distinct path from
  // file drops — bytes are already decoded, so no async work.
  onDropSampleSource: (groupId: string, sampleId: string) => void;
  onClick: () => void;
  onClear: () => void;
  onRename: (name: string) => void;
  // Drag-to-paint: fired on mousedown AND while the mouse enters with button
  // held. App-side handler is a no-op when paintMode is "none".
  onPaintApply: () => void;
  onShuffle: () => void;
  // Per-pad sample history — scrubs through prior shuffle picks on this pad.
  canBack: boolean;
  canForward: boolean;
  onStepBack: () => void;
  onStepForward: () => void;
  onToggleLock: () => void;
  // Externally driven "playing" flash — used by the MIDI dispatcher so a
  // hardware hit shows the same animation as a click.
  externalPlaying: boolean;
  // Single-char key label that triggers this pad in keyboard-play mode.
  // null when keyboard mode is off — the chip is hidden via CSS otherwise.
  keyboardKey: string | null;
}

export default function Pad({
  padNumber,
  state,
  selected,
  paintMode,
  group,
  canShuffle,
  isDuplicate,
  onDrop,
  onDropSampleSource,
  onClick,
  onClear,
  onRename,
  onPaintApply,
  onShuffle,
  canBack,
  canForward,
  onStepBack,
  onStepForward,
  onToggleLock,
  externalPlaying,
  keyboardKey,
}: Props) {
  const [dragOver, setDragOver] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (e.target === e.currentTarget) setDragOver(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    // Internal sample-grid drag wins over file drop — when both are set
    // (rare, but possible if a browser synthesizes both), the typed payload
    // is the one we authored.
    const internal = e.dataTransfer.getData("application/x-mpc-sample");
    if (internal) {
      const sep = internal.indexOf(":");
      if (sep > 0) {
        const groupId = internal.slice(0, sep);
        const sampleId = internal.slice(sep + 1);
        onDropSampleSource(groupId, sampleId);
        return;
      }
    }
    const file = e.dataTransfer.files?.[0];
    if (file) onDrop(file);
  };

  // Click: in paint mode it's a no-op (mousedown already applied paint).
  // Out of paint mode it selects + plays.
  const handleClick = (e: React.MouseEvent) => {
    if (editing) return;
    const target = e.target as HTMLElement;
    if (
      target.closest(".pad-clear") ||
      target.closest(".pad-name-input") ||
      target.closest(".pad-shuffle") ||
      target.closest(".pad-history-btn") ||
      target.closest(".pad-lock")
    )
      return;
    if (paintMode.kind !== "none") return;
    onClick();
    if (state?.sample) {
      setPlaying(true);
      window.setTimeout(() => setPlaying(false), 140);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if (paintMode.kind === "none") return;
    const target = e.target as HTMLElement;
    if (
      target.closest(".pad-clear") ||
      target.closest(".pad-name-input") ||
      target.closest(".pad-shuffle") ||
      target.closest(".pad-history-btn") ||
      target.closest(".pad-lock")
    )
      return;
    e.preventDefault();
    isPaintDragging = true;
    onPaintApply();
  };

  // Only continue painting if the drag started on a pad — otherwise the user
  // is dragging unrelated content (text, a file from another tab, etc.) and
  // we shouldn't paint pads as their pointer crosses them.
  const handleMouseEnter = (e: React.MouseEvent) => {
    if (!isPaintDragging) return;
    if (e.buttons !== 1) {
      isPaintDragging = false;
      return;
    }
    if (paintMode.kind === "none") return;
    onPaintApply();
  };

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!state?.sample) return;
    setDraftName(state.sample.name);
    setEditing(true);
  };

  const commitEdit = () => {
    setEditing(false);
    if (state?.sample && draftName.trim() && draftName !== state.sample.name) {
      onRename(draftName);
    }
  };

  const cancelEdit = () => {
    setEditing(false);
  };

  const hasSample = !!state?.sample;
  const hasGroup = !!state?.groupId;
  const locked = !!state?.locked;
  const inPaintMode = paintMode.kind !== "none";

  const classes = [
    "pad",
    hasSample ? "loaded" : "",
    !hasSample && hasGroup ? "group-only" : "",
    dragOver ? "drop" : "",
    playing || externalPlaying ? "playing" : "",
    selected ? "selected" : "",
    inPaintMode ? "paint" : "",
    locked ? "locked" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const style: CSSProperties = {};
  if (state && state.settings.color !== 0) {
    (style as Record<string, string>)["--pad-color"] = colorToHex(state.settings.color);
  }
  if (group) {
    (style as Record<string, string>)["--group-color"] = colorToHex(group.color);
  }

  return (
    <div
      className={classes}
      style={style}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      onMouseEnter={handleMouseEnter}
      role="button"
      tabIndex={0}
      aria-label={
        hasSample
          ? `Pad ${padNumber}, ${state!.sample!.name}`
          : `Pad ${padNumber}, empty`
      }
      aria-pressed={selected}
    >
      {state && state.settings.color !== 0 && (
        <div
          className="pad-color-bar"
          title={group ? `Group: ${group.name}` : "Pad color"}
        />
      )}

      <div className="pad-meta">
        <span className="pad-num">{String(padNumber).padStart(2, "0")}</span>
        {keyboardKey && (
          <span
            className="pad-key"
            aria-hidden="true"
            title={`Press ${keyboardKey} to play this pad`}
          >
            {keyboardKey}
          </span>
        )}
        {isDuplicate && (
          <span
            className="pad-dup"
            title="This sample is also on another pad"
            aria-label="Sample shared with another pad"
          >
            ⎘
          </span>
        )}
        {group && <span className="pad-group-label">{group.name}</span>}
      </div>

      {hasSample ? (
        editing ? (
          <input
            ref={inputRef}
            className="pad-name-input"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitEdit}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitEdit();
              if (e.key === "Escape") cancelEdit();
            }}
            maxLength={48}
          />
        ) : (
          <div className="pad-name" onClick={startEdit} title="Click to rename">
            {state!.sample!.name}
          </div>
        )
      ) : hasGroup ? (
        <div className="pad-name empty">⌁ empty</div>
      ) : (
        <div className="pad-name empty">·</div>
      )}

      {state && (
        <button
          type="button"
          className="pad-clear"
          aria-label={`Clear pad ${padNumber}`}
          title="Clear pad"
          onClick={(e) => {
            e.stopPropagation();
            onClear();
          }}
        >
          ×
        </button>
      )}

      {(canShuffle || canBack || canForward || hasSample) && (
        <div className="pad-actions">
          {hasSample && (
            <button
              type="button"
              className={`pad-lock ${locked ? "is-locked" : ""}`}
              aria-label={locked ? `Unlock pad ${padNumber}` : `Lock pad ${padNumber}`}
              aria-pressed={locked}
              title={locked ? "Locked — randomize will skip this pad" : "Lock this pad (randomize will skip it)"}
              onClick={(e) => {
                e.stopPropagation();
                onToggleLock();
              }}
            >
              {locked ? "\u{1F512}︎" : "\u{1F513}︎"}
            </button>
          )}
          {!locked && (canBack || canForward) && (
            <>
              <button
                type="button"
                className="pad-history-btn pad-history-back"
                aria-label={`Previous sample on pad ${padNumber}`}
                title="Previous sample on this pad"
                disabled={!canBack}
                onClick={(e) => {
                  e.stopPropagation();
                  onStepBack();
                }}
              >
                ‹
              </button>
              <button
                type="button"
                className="pad-history-btn pad-history-forward"
                aria-label={`Next sample on pad ${padNumber}`}
                title="Next sample on this pad"
                disabled={!canForward}
                onClick={(e) => {
                  e.stopPropagation();
                  onStepForward();
                }}
              >
                ›
              </button>
            </>
          )}
          {!locked && canShuffle && (
            <button
              type="button"
              className="pad-shuffle"
              aria-label={`Shuffle pad ${padNumber}`}
              title="Shuffle this pad"
              onClick={(e) => {
                e.stopPropagation();
                onShuffle();
              }}
            >
              ⇄
            </button>
          )}
        </div>
      )}
    </div>
  );
}
