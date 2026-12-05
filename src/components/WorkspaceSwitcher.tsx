import { useEffect, useRef, useState } from "react";
import type { WorkspaceMeta } from "../lib/persistence";

interface Props {
  current: string | null;
  workspaces: WorkspaceMeta[];
  onSwitch: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
}

export default function WorkspaceSwitcher({
  current,
  workspaces,
  onSwitch,
  onNew,
  onDelete,
}: Props) {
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

  const currentMeta = workspaces.find((w) => w.id === current);
  const others = workspaces.filter((w) => w.id !== current);

  return (
    <div className="workspace-switcher" ref={ref}>
      <button
        type="button"
        className={`workspace-trigger ${open ? "active" : ""}`}
        onClick={() => setOpen((v) => !v)}
        title="Switch workspaces or start a new one"
      >
        <span className="workspace-trigger-label">Workspace</span>
        <span className="workspace-trigger-name">
          {currentMeta?.name ?? "—"}
        </span>
        <span className="workspace-trigger-chev">▾</span>
      </button>
      {open && (
        <div className="workspace-menu" role="menu">
          <button
            type="button"
            className="workspace-new"
            onClick={() => {
              onNew();
              setOpen(false);
            }}
          >
            + New workspace
          </button>
          {others.length > 0 && <div className="workspace-divider" />}
          {others.map((w) => (
            <div key={w.id} className="workspace-row">
              <button
                type="button"
                className="workspace-row-pick"
                onClick={() => {
                  onSwitch(w.id);
                  setOpen(false);
                }}
              >
                <span className="workspace-row-name">{w.name}</span>
                <span className="workspace-row-time">
                  {formatRelative(w.lastModified)}
                </span>
              </button>
              <button
                type="button"
                className="workspace-row-delete"
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm(`Delete workspace "${w.name}"? This can't be undone.`)) {
                    onDelete(w.id);
                  }
                }}
                aria-label={`Delete ${w.name}`}
                title="Delete workspace"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function formatRelative(ts: number): string {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}
