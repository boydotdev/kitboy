import {
  cloneElement,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ReactElement, ReactNode, SyntheticEvent } from "react";
import { createPortal } from "react-dom";

// Lightweight styled tooltip. Wraps a single DOM-element child, schedules a
// short delay on hover/focus, and renders a portaled bubble that's themed
// alongside the rest of the UI. Replaces the native `title` attribute when
// we want a) faster reveal, b) custom typography, c) multi-line content.

interface Props {
  text: ReactNode;
  // Show delay in ms. Native `title` is ~1.5s on most browsers; we use 500ms
  // because the toolbar buttons are short-glance reads, not paragraphs.
  delay?: number;
  side?: "top" | "bottom";
  children: ReactElement;
}

export default function Tooltip({
  text,
  delay = 500,
  side = "bottom",
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; side: "top" | "bottom" }>(
    { top: 0, left: 0, side },
  );
  const triggerElRef = useRef<HTMLElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const cancelTimer = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const show = (e: SyntheticEvent) => {
    triggerElRef.current = e.currentTarget as HTMLElement;
    cancelTimer();
    timerRef.current = window.setTimeout(() => setOpen(true), delay);
  };

  const hide = () => {
    cancelTimer();
    setOpen(false);
  };

  useEffect(() => () => cancelTimer(), []);

  // Re-position after the tooltip renders so we can measure its actual size,
  // then flip to the opposite side if the preferred side overflows the
  // viewport. Clamps horizontally so long text stays on screen.
  useLayoutEffect(() => {
    if (!open || !triggerElRef.current || !tooltipRef.current) return;
    const t = triggerElRef.current.getBoundingClientRect();
    const tt = tooltipRef.current.getBoundingClientRect();
    const margin = 8;
    let actualSide: "top" | "bottom" = side;
    let top = side === "bottom" ? t.bottom + 8 : t.top - tt.height - 8;
    if (side === "bottom" && top + tt.height > window.innerHeight - margin) {
      actualSide = "top";
      top = t.top - tt.height - 8;
    } else if (side === "top" && top < margin) {
      actualSide = "bottom";
      top = t.bottom + 8;
    }
    let left = t.left + t.width / 2 - tt.width / 2;
    if (left < margin) left = margin;
    if (left + tt.width > window.innerWidth - margin) {
      left = window.innerWidth - margin - tt.width;
    }
    setPos({ top, left, side: actualSide });
  }, [open, side, text]);

  if (!isValidElement(children)) return <>{children}</>;

  type EvtProps = {
    onMouseEnter?: (e: React.MouseEvent) => void;
    onMouseLeave?: (e: React.MouseEvent) => void;
    onFocus?: (e: React.FocusEvent) => void;
    onBlur?: (e: React.FocusEvent) => void;
  };
  const orig = (children.props ?? {}) as EvtProps;

  const augmented = cloneElement(children, {
    onMouseEnter: (e: React.MouseEvent) => {
      show(e);
      orig.onMouseEnter?.(e);
    },
    onMouseLeave: (e: React.MouseEvent) => {
      hide();
      orig.onMouseLeave?.(e);
    },
    onFocus: (e: React.FocusEvent) => {
      show(e);
      orig.onFocus?.(e);
    },
    onBlur: (e: React.FocusEvent) => {
      hide();
      orig.onBlur?.(e);
    },
  } as EvtProps);

  return (
    <>
      {augmented}
      {open &&
        createPortal(
          <div
            ref={tooltipRef}
            className={`ui-tooltip ui-tooltip-${pos.side}`}
            role="tooltip"
            style={{ top: pos.top, left: pos.left }}
          >
            {text}
          </div>,
          document.body,
        )}
    </>
  );
}
