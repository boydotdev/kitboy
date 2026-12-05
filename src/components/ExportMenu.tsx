import { useEffect, useRef, useState } from "react";
import Tooltip from "./Tooltip";

interface Props {
  // Each handler runs on row click; the menu then closes. MPC is the only
  // option that disables on empty-kit since the others may have their own
  // modals that handle the empty case (or, in workspace's case, succeed
  // anyway because group pools live in IDB even with no pads loaded).
  mpcDisabled: boolean;
  onExportMPC: () => void;
  onExportM8: () => void;
  onExportAbleton: () => void;
  onExportSP404: () => void;
  onExportWorkspace: () => void;
}

// Four-row export dropdown. Trigger replaces the old single "Export" button;
// open/close + outside-click + Escape mirror BankActions.CopyBankMenu and
// WorkspaceSwitcher so the UX feels native to the existing toolbar.
export default function ExportMenu({
  mpcDisabled,
  onExportMPC,
  onExportM8,
  onExportAbleton,
  onExportSP404,
  onExportWorkspace,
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

  const fire = (handler: () => void) => () => {
    setOpen(false);
    handler();
  };

  return (
    <div className="export-menu" ref={ref}>
      <Tooltip text="Export this kit as MPC, M8, Ableton, or a full workspace bundle">
        <button
          type="button"
          className={`primary export-trigger ${open ? "active" : ""}`}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
        >
          Export <span className="export-trigger-chev" aria-hidden="true">▾</span>
        </button>
      </Tooltip>

      {open && (
        <div className="export-menu-panel" role="menu">
          <button
            type="button"
            role="menuitem"
            className="export-menu-row"
            onClick={fire(onExportMPC)}
            disabled={mpcDisabled}
          >
            <span className="export-menu-row-title">MPC</span>
            <span className="export-menu-row-sub">.xpm + samples zip for MPC standalone</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-row"
            onClick={fire(onExportM8)}
          >
            <span className="export-menu-row-title">M8</span>
            <span className="export-menu-row-sub">Sliced .WAV per group for Dirtywave M8</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-row"
            onClick={fire(onExportAbleton)}
          >
            <span className="export-menu-row-title">Ableton</span>
            <span className="export-menu-row-sub">.adg drum rack for Live 12</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-row"
            onClick={fire(onExportSP404)}
          >
            <span className="export-menu-row-title">SP-404MKII</span>
            <span className="export-menu-row-sub">
              Stitched chop WAV (current bank, 48k/16) — untested, no SP on hand, best-shot
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="export-menu-row"
            onClick={fire(onExportWorkspace)}
          >
            <span className="export-menu-row-title">Workspace</span>
            <span className="export-menu-row-sub">Full kitboy backup with pool samples</span>
          </button>
        </div>
      )}
    </div>
  );
}
