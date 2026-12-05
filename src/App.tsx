import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PadGrid from "./components/PadGrid";
import Inspector from "./components/Inspector";
import BankSelector from "./components/BankSelector";
import {
  CopyBankMenu,
  KeyboardModeToggle,
  PromoteToggle,
  RandomizePageButton,
} from "./components/BankActions";
import ExportMenu from "./components/ExportMenu";
import { buildWorkspaceZip } from "./lib/workspace";
import PaintToolbar from "./components/PaintToolbar";
import GroupsPanel from "./components/GroupsPanel";
import WorkspaceSwitcher from "./components/WorkspaceSwitcher";
import { exportKitZip, downloadBlob, loadKit, fileToSampleSource } from "./lib/kit";
import {
  buildM8BatchZip,
  type M8BatchExportOptions,
} from "./lib/m8";
import M8BatchExportModal from "./components/M8BatchExportModal";
import AbletonExportModal from "./components/AbletonExportModal";
import {
  buildAbletonDrumRackZip,
  type AbletonExportOptions,
  type AbletonPadInput,
} from "./lib/ableton";
import {
  buildSPKitWav,
  getSPBankSlots,
  resampleSlotsToSP,
} from "./lib/sp404mk2";
import { attachMidi, midiHitToPadIndex, type MidiHit } from "./lib/midi";
import { sanitizeName, formatBytes } from "./lib/sanitize";
import {
  bootstrapWorkspaces,
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  loadWorkspace,
  saveWorkspace,
  setCurrentWorkspaceId,
  type WorkspaceMeta,
} from "./lib/persistence";
import {
  DEFAULT_PAD_SETTINGS,
  NUM_BANKS,
  PADS_PER_BANK,
  TOTAL_PADS,
  BANK_LABELS,
  type BankIndex,
  type Group,
  type PadSample,
  type PadSettings,
  type PadState,
  type PaintMode,
  type SampleSource,
} from "./lib/types";
import {
  isPadTrivial,
  makeId,
  nextGroupColor,
  pickShuffleSample,
  repairPadColors,
  sampleSourceToPadSample,
} from "./lib/groups";
import {
  FACTORY_KITS,
  factoryKitById,
  loadFactoryKit,
} from "./lib/factoryKits";
import { attachMixboyOutput } from "./lib/mixboyAudio";
import { useMixboyAudio } from "./hooks/useMixboyAudio";
import StepSequencer from "./components/StepSequencer";
import {
  DEFAULT_SEQUENCER_BPM,
  SEQUENCER_STEPS,
  bankHasSequence,
  clampSequencerBpm,
  clearSequencerBank,
  clearSequencerTrack,
  createEmptySequencerPattern,
  sequencerStepSeconds,
  toggleSequencerStep,
  type SequencerPattern,
} from "./lib/sequencer";

type Status = { message: string; kind?: "error" | "success" | "info" };

// Keyboard play map — QWERTY rows map top-down onto the visual pad grid so
// "1234" plays the top row (pads 13–16) and "ZXCV" plays the bottom (pads
// 1–4). Values are 1-based pad numbers within the current bank.
const KEY_TO_PAD_NUM: Record<string, number> = {
  "1": 13, "2": 14, "3": 15, "4": 16,
  "q": 9, "w": 10, "e": 11, "r": 12,
  "a": 5, "s": 6, "d": 7, "f": 8,
  "z": 1, "x": 2, "c": 3, "v": 4,
};

// Reverse lookup for rendering the key hint on each pad when keyboard mode
// is on. Uppercase so the label reads clearly at small sizes.
const PAD_NUM_TO_KEY: Record<number, string> = (() => {
  const out: Record<number, string> = {};
  for (const [k, n] of Object.entries(KEY_TO_PAD_NUM)) out[n] = k.toUpperCase();
  return out;
})();

// Treat these as "the user is typing" and suppress keyboard-play handling.
// Buttons receive focus too but they don't accept text, so they pass through.
function isEditableTarget(el: EventTarget | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return ![
      "button",
      "submit",
      "reset",
      "checkbox",
      "radio",
      "range",
      "color",
      "file",
      "image",
    ].includes(type);
  }
  return false;
}

type Theme = "brutalist" | "paper" | "clean";
const THEME_STORAGE_KEY = "mpc-kit:theme";
const DEFAULT_THEME: Theme = "clean";

function loadTheme(): Theme {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === "brutalist" || v === "paper" || v === "clean") return v;
  } catch { /* localStorage may be unavailable */ }
  return DEFAULT_THEME;
}

// Snapshots of the 16 pads in a single bank, for randomize undo/redo.
// `entries[0]` is the oldest known state for the bank; `cursor` points at the
// currently-displayed snapshot. Back decrements, Forward increments.
type BankHistory = { entries: (PadState | null)[][]; cursor: number };

// Per-pad sample history for the per-pad shuffle/back/forward controls.
// Stores just the `sample` field — settings/groupId aren't changed by shuffle.
type PadHistory = { entries: (PadSample | null)[]; cursor: number };

const HISTORY_LIMIT = 50;
const PAD_HISTORY_LIMIT = 30;

// Append a pad-history snapshot, truncating any forward entries from the
// cursor (standard undo branching), and capping the stack length.
function appendPadHistory(
  existing: PadHistory | undefined,
  before: PadSample | null,
  after: PadSample | null,
): PadHistory {
  let entries: (PadSample | null)[];
  let cursor: number;
  if (!existing) {
    entries = [before, after];
    cursor = 1;
  } else {
    entries = existing.entries.slice(0, existing.cursor + 1);
    entries.push(after);
    cursor = entries.length - 1;
  }
  if (entries.length > PAD_HISTORY_LIMIT) {
    const drop = entries.length - PAD_HISTORY_LIMIT;
    entries = entries.slice(drop);
    cursor -= drop;
  }
  return { entries, cursor };
}

// Stable-ish key for "this pad's sample reference" — used to skip history
// pushes when the randomize didn't actually change a pad.
function padSampleSig(s: PadSample | null | undefined): string {
  if (!s) return "";
  return s.sourceId ? `src:${s.sourceId}` : `name:${s.name.toLowerCase()}`;
}

// Candidate for a randomize/shuffle slot: either a fresh pool entry (copy
// the source onto the pad) or a donor pad from a later bank (swap samples
// between the two pads). Used when "Promote" is enabled.
type ShuffleCandidate =
  | { kind: "pool"; source: SampleSource }
  | { kind: "swap"; donorIdx: number; sample: PadSample };

function candidateSig(c: ShuffleCandidate): string {
  if (c.kind === "pool") return `src:${c.source.id}`;
  return padSampleSig(c.sample);
}

// Pool of donor pads in later banks with a sample in the same group. Used
// to "promote" a deeper sample to the front by swapping.
function gatherDonors(
  pads: (PadState | null)[],
  groupId: string,
  fromBankIdx: number,
  consumed: Set<number>,
): { padIdx: number; sample: PadSample }[] {
  const start = (fromBankIdx + 1) * PADS_PER_BANK;
  const donors: { padIdx: number; sample: PadSample }[] = [];
  for (let i = start; i < TOTAL_PADS; i++) {
    if (consumed.has(i)) continue;
    const p = pads[i];
    if (p?.locked) continue;
    if (p?.groupId === groupId && p.sample) {
      donors.push({ padIdx: i, sample: p.sample });
    }
  }
  return donors;
}

export default function App() {
  const mixboy = useMixboyAudio();
  const [kitName, setKitName] = useState("My Kit");
  const [pads, setPads] = useState<(PadState | null)[]>(
    () => new Array(TOTAL_PADS).fill(null),
  );
  const [groups, setGroups] = useState<Group[]>([]);
  const [currentBank, setCurrentBank] = useState<BankIndex>(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [paintMode, setPaintMode] = useState<PaintMode>({ kind: "none" });
  const [status, setStatus] = useState<Status>({ message: "" });
  // Per-bank randomize history. Each bank keeps its own stack so switching
  // banks doesn't lose the trail. In-memory only.
  const [bankHistory, setBankHistory] = useState<Record<number, BankHistory>>({});
  // Per-pad sample history keyed by absolute pad index (0..127). Survives
  // bank switches because the index is stable. In-memory only.
  const [padHistory, setPadHistory] = useState<Record<number, PadHistory>>({});
  // Absolute pad index of the most recent MIDI-driven hit, cleared after a
  // brief timeout. Drives the same "playing" flash that pad clicks use.
  const [midiFlashIdx, setMidiFlashIdx] = useState<number | null>(null);
  // When on, the bank-level and per-pad randomize can pull samples from pads
  // in *later* banks (same group) and swap with the donor. Lets the user
  // listen on the front page while the deeper banks self-organize.
  const [promoteEnabled, setPromoteEnabled] = useState(false);
  // One-handed play mode — keyboard shortcuts trigger pads + nav. Off by
  // default; auto-disables when an editable element gains focus so it never
  // steals letters from inputs (kit name, group name, etc.).
  const [keyboardMode, setKeyboardMode] = useState(false);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [factoryLoading, setFactoryLoading] = useState(false);
  const [sequencer, setSequencer] = useState<SequencerPattern>(createEmptySequencerPattern);
  const [sequencerBpm, setSequencerBpm] = useState(DEFAULT_SEQUENCER_BPM);
  const [sequencerPlaying, setSequencerPlaying] = useState(false);
  const [sequencerStep, setSequencerStep] = useState(-1);

  useEffect(() => {
    document.body.dataset.theme = theme;
    try { localStorage.setItem(THEME_STORAGE_KEY, theme); } catch { /* ignore */ }
  }, [theme]);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioOutputRef = useRef<GainNode | null>(null);
  const detachMixboyOutputRef = useRef<(() => void) | null>(null);
  const sequencerVoicesRef = useRef(new Set<AudioBufferSourceNode>());
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const loadInputRef = useRef<HTMLInputElement>(null);
  const soundsInputRef = useRef<HTMLInputElement>(null);
  // Guards persistence writes: don't save during the initial restore, and
  // don't save before we've finished hydrating from IDB.
  const restoredRef = useRef(false);
  const [workspaces, setWorkspaces] = useState<WorkspaceMeta[]>([]);
  const [currentWorkspaceId, setCurrentWorkspaceIdState] = useState<string | null>(null);

  const getAudioCtx = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      audioCtxRef.current = new Ctor();
    }
    return audioCtxRef.current;
  }, []);

  const getAudioOutput = useCallback(() => {
    const context = getAudioCtx();
    if (!audioOutputRef.current) {
      const output = context.createGain();
      output.gain.value = 1;
      audioOutputRef.current = output;
      detachMixboyOutputRef.current = attachMixboyOutput(context, output);
    }
    return audioOutputRef.current;
  }, [getAudioCtx]);

  useEffect(() => () => {
    detachMixboyOutputRef.current?.();
    detachMixboyOutputRef.current = null;
    audioOutputRef.current = null;
  }, []);

  useEffect(() => {
    if (mixboy.output === "mixboy" && mixboy.status !== "waiting") {
      getAudioOutput();
    }
  }, [getAudioOutput, mixboy.output, mixboy.status]);

  // ESC exits paint mode (so we don't get stuck holding an armed brush).
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && paintMode.kind !== "none") {
        setPaintMode({ kind: "none" });
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [paintMode.kind]);

  // Toggle a body class while paint is armed — drives a global custom cursor
  // so the user sees they're in paint mode anywhere on the page.
  useEffect(() => {
    const cls = "paint-armed";
    if (paintMode.kind !== "none") document.body.classList.add(cls);
    else document.body.classList.remove(cls);
    return () => document.body.classList.remove(cls);
  }, [paintMode.kind]);

  // Bootstrap on mount: list workspaces, migrate legacy state if needed,
  // restore the current workspace.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const boot = await bootstrapWorkspaces();
        if (cancelled) return;
        setWorkspaces(boot.workspaces);
        setCurrentWorkspaceIdState(boot.currentId);
        // First-run: nothing to restore, just stand up an empty kit.
        if (boot.isNew) return;
        const ctx = getAudioCtx();
        const snapshot = await loadWorkspace(boot.currentId, ctx);
        if (cancelled || !snapshot) return;
        const healedPads = repairPadColors(snapshot.pads, snapshot.groups);
        const healed = healedPads !== snapshot.pads;
        setKitName(snapshot.kitName);
        setPads(healedPads);
        setGroups(snapshot.groups);
        setCurrentBank(snapshot.currentBank);
        setPromoteEnabled(snapshot.promoteEnabled);
        setSequencer(snapshot.sequencer);
        setSequencerBpm(snapshot.sequencerBpm);
        setStatus({
          message: healed
            ? `Restored "${snapshot.kitName}" — also fixed pad colors from group assignments.`
            : `Restored "${snapshot.kitName}" from your last session.`,
          kind: healed ? "success" : "info",
        });
      } catch (err) {
        console.error("Failed to restore workspace:", err);
      } finally {
        if (!cancelled) {
          restoredRef.current = true;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getAudioCtx]);

  // Debounced auto-save: writes the current workspace and refreshes the
  // workspace index (lastModified + name kept in sync with kit name).
  useEffect(() => {
    if (!restoredRef.current) return;
    if (!currentWorkspaceId) return;
    const id = currentWorkspaceId;
    const timer = window.setTimeout(() => {
      saveWorkspace(id, {
        kitName,
        currentBank,
        pads,
        groups,
        promoteEnabled,
        sequencer,
        sequencerBpm,
      })
        .then(() => listWorkspaces())
        .then(setWorkspaces)
        .catch((err) => {
          console.error("Failed to save workspace:", err);
        });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [kitName, currentBank, pads, groups, promoteEnabled, sequencer, sequencerBpm, currentWorkspaceId]);

  const loadedCount = useMemo(
    () => pads.reduce((n, p) => n + (p?.sample ? 1 : 0), 0),
    [pads],
  );

  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  // ---------- Pad mutations ----------

  const updatePad = useCallback(
    (idx: number, fn: (prev: PadState | null) => PadState | null) => {
      setPads((prev) => {
        const next = [...prev];
        const result = fn(next[idx]);
        // Collapse to null if the pad has no meaningful state left.
        next[idx] = isPadTrivial(result) ? null : result;
        return next;
      });
    },
    [],
  );

  const handleDrop = useCallback(
    async (absIdx: number, file: File) => {
      setStatus({ message: `Loading ${file.name}…`, kind: "info" });
      try {
        const ctx = getAudioCtx();
        const source = await fileToSampleSource(file, ctx);
        const sampleName = uniqueSampleName(pads, source.name, absIdx);

        updatePad(absIdx, (prev) => ({
          sample: {
            originalName: file.name,
            name: sampleName,
            bytes: source.bytes,
            buffer: source.buffer,
            sampleFrames: source.sampleFrames,
          },
          settings: prev?.settings ?? { ...DEFAULT_PAD_SETTINGS },
          groupId: prev?.groupId ?? null,
        }));
        setPadHistory((prev) => {
          if (!prev[absIdx]) return prev;
          const out = { ...prev };
          delete out[absIdx];
          return out;
        });
        setSelectedIdx(absIdx);
        setStatus({
          message: `Pad ${(absIdx % PADS_PER_BANK) + 1} (bank ${BANK_LABELS[Math.floor(absIdx / PADS_PER_BANK)]}): ${sampleName}.wav (${formatBytes(source.bytes.length)})`,
          kind: "success",
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setStatus({ message: `Couldn't decode ${file.name}: ${msg}`, kind: "error" });
      }
    },
    [pads, getAudioCtx, updatePad],
  );

  const playPad = useCallback(
    (
      pad: PadState,
      velocityFactor: number = 1,
      when?: number,
      sequenced: boolean = false,
    ) => {
      if (!pad.sample) return;
      const ctx = getAudioCtx();
      if (ctx.state === "suspended") void ctx.resume();
      // Polyphonic by default — each hit starts an independent voice. The kit
      // format has no choke-group concept, so there's nothing to gate against.
      // BufferSourceNodes free themselves when playback ends.
      const src = ctx.createBufferSource();
      src.buffer = pad.sample.buffer;
      src.detune.value = pad.settings.tuneCoarse * 100 + pad.settings.tuneFine;

      const gain = ctx.createGain();
      // MIDI hits scale below the pad's set volume; UI clicks pass 1 (unchanged).
      gain.gain.value = pad.settings.volume * velocityFactor;

      const panner = ctx.createStereoPanner();
      panner.pan.value = (pad.settings.pan - 0.5) * 2;

      src.connect(gain).connect(panner).connect(getAudioOutput());
      if (sequenced) {
        sequencerVoicesRef.current.add(src);
        src.addEventListener("ended", () => sequencerVoicesRef.current.delete(src), { once: true });
      }
      src.start(when);
      return src;
    },
    [getAudioCtx, getAudioOutput],
  );

  const playPadRef = useRef(playPad);
  const sequencerPatternRef = useRef(sequencer);
  const sequencerPadsRef = useRef(pads);
  const sequencerBankRef = useRef(currentBank);
  const sequencerBpmRef = useRef(sequencerBpm);
  playPadRef.current = playPad;
  sequencerPatternRef.current = sequencer;
  sequencerPadsRef.current = pads;
  sequencerBankRef.current = currentBank;
  sequencerBpmRef.current = sequencerBpm;

  useEffect(() => {
    if (!sequencerPlaying) {
      setSequencerStep(-1);
      return;
    }

    const context = getAudioCtx();
    void context.resume();
    let nextStepTime = context.currentTime + 0.05;
    let stepIndex = 0;
    const uiTimers = new Set<number>();

    const schedule = () => {
      while (nextStepTime < context.currentTime + 0.1) {
        const bankStart = sequencerBankRef.current * PADS_PER_BANK;
        for (let localPad = 0; localPad < PADS_PER_BANK; localPad++) {
          const absolutePad = bankStart + localPad;
          if (!sequencerPatternRef.current[absolutePad]?.[stepIndex]) continue;
          const pad = sequencerPadsRef.current[absolutePad];
          if (pad?.sample) playPadRef.current(pad, 1, nextStepTime, true);
        }

        const visibleStep = stepIndex;
        const delay = Math.max(0, (nextStepTime - context.currentTime) * 1000);
        const timer = window.setTimeout(() => {
          uiTimers.delete(timer);
          setSequencerStep(visibleStep);
        }, delay);
        uiTimers.add(timer);
        stepIndex = (stepIndex + 1) % SEQUENCER_STEPS;
        nextStepTime += sequencerStepSeconds(sequencerBpmRef.current);
      }
    };

    schedule();
    const interval = window.setInterval(schedule, 25);
    return () => {
      window.clearInterval(interval);
      for (const timer of uiTimers) window.clearTimeout(timer);
      for (const voice of sequencerVoicesRef.current) {
        try { voice.stop(); } catch { /* already ended */ }
      }
      sequencerVoicesRef.current.clear();
      setSequencerStep(-1);
    };
  }, [getAudioCtx, sequencerPlaying]);

  // MIDI hit dispatcher. Kept in a ref so the listener attaches once on mount
  // but still sees fresh state on every hit (refreshed each render below).
  const midiHandlerRef = useRef<(hit: MidiHit) => void>(() => {});
  midiHandlerRef.current = (hit) => {
    const absIdx = midiHitToPadIndex(hit, currentBank);
    if (absIdx < 0) return;
    setSelectedIdx(absIdx);
    setMidiFlashIdx(absIdx);
    window.setTimeout(() => {
      setMidiFlashIdx((cur) => (cur === absIdx ? null : cur));
    }, 140);
    const pad = pads[absIdx];
    if (pad?.sample) playPad(pad, hit.velocity / 127);
  };

  // Subscribe to Web MIDI once on mount. Reattaches inputs on hot-plug via
  // the helper. Logs go to the status bar so the user sees devices appearing.
  useEffect(() => {
    return attachMidi(
      (hit) => midiHandlerRef.current(hit),
      (msg) => {
        setStatus({ message: msg, kind: "info" });
      },
    );
  }, []);

  // ---------- Keyboard play mode ----------
  // Same pattern as the MIDI dispatcher: refresh the handler on every render
  // so closed-over state stays fresh, but bind the listener once when the
  // mode flips on. preventDefault keeps Arrow/Space/punctuation from
  // bubbling to the browser's own bindings (scroll, find-in-page).
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableTarget(e.target)) return;

    const raw = e.key;
    const key = raw.length === 1 ? raw.toLowerCase() : raw;

    const padNum = KEY_TO_PAD_NUM[key];
    if (padNum !== undefined) {
      e.preventDefault();
      const absIdx = currentBank * PADS_PER_BANK + (padNum - 1);
      setSelectedIdx(absIdx);
      setMidiFlashIdx(absIdx);
      window.setTimeout(() => {
        setMidiFlashIdx((cur) => (cur === absIdx ? null : cur));
      }, 140);
      const pad = pads[absIdx];
      if (pad?.sample) playPad(pad);
      return;
    }

    if (key === "ArrowDown") {
      e.preventDefault();
      if (selectedIdx != null) shuffleOnePad(selectedIdx, { autoPlay: true });
      return;
    }
    if (key === "ArrowLeft") {
      e.preventDefault();
      if (selectedIdx != null) stepPadHistory(selectedIdx, -1);
      return;
    }
    if (key === "ArrowRight") {
      e.preventDefault();
      if (selectedIdx != null) stepPadHistory(selectedIdx, 1);
      return;
    }
    if (key === ",") {
      e.preventDefault();
      setCurrentBank((b) => (b > 0 ? ((b - 1) as BankIndex) : b));
      setSelectedIdx(null);
      return;
    }
    if (key === ".") {
      e.preventDefault();
      setCurrentBank((b) =>
        b < NUM_BANKS - 1 ? ((b + 1) as BankIndex) : b,
      );
      setSelectedIdx(null);
      return;
    }
  };

  useEffect(() => {
    if (!keyboardMode) return;
    const handler = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener("keydown", handler);
    document.body.dataset.keyboardMode = "on";
    return () => {
      window.removeEventListener("keydown", handler);
      delete document.body.dataset.keyboardMode;
    };
  }, [keyboardMode]);

  // Click in a text field → flip the mode off so typing in the kit name or
  // a group name doesn't trigger pads. The user can re-enable from the
  // toolbar when they're done writing.
  useEffect(() => {
    const handler = (e: FocusEvent) => {
      if (isEditableTarget(e.target)) setKeyboardMode(false);
    };
    document.addEventListener("focusin", handler);
    return () => document.removeEventListener("focusin", handler);
  }, []);

  // Lightweight preview for the sample-usage grid: defaults for volume/tune/
  // pan so hovering plays the raw sample, not whatever a pad would shape it
  // into. Reuses activeSourceRef so rapid hover-scans cancel the prior voice.
  const previewSample = useCallback(
    (source: SampleSource) => {
      const ctx = getAudioCtx();
      if (ctx.state === "suspended") ctx.resume();
      if (activeSourceRef.current) {
        try {
          activeSourceRef.current.stop();
        } catch {
          // already stopped
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = source.buffer;
      src.connect(getAudioOutput());
      src.start();
      activeSourceRef.current = src;
    },
    [getAudioCtx, getAudioOutput],
  );

  // Drop from the in-app sample grid onto a pad. Source bytes/buffer are
  // already decoded, so no file work — just resolve the SampleSource and
  // write it into the pad, preserving any color/group the pad already had.
  const handleDropSampleSource = useCallback(
    (absIdx: number, groupId: string, sampleId: string) => {
      const group = groups.find((g) => g.id === groupId);
      const source = group?.samplePool.find((s) => s.id === sampleId);
      if (!group || !source) return;
      const sampleName = uniqueSampleName(pads, source.name, absIdx, source.id);
      updatePad(absIdx, (prev) => ({
        sample: { ...sampleSourceToPadSample(source), name: sampleName },
        settings: prev?.settings ?? { ...DEFAULT_PAD_SETTINGS },
        groupId: prev?.groupId ?? null,
      }));
      setPadHistory((prev) => {
        if (!prev[absIdx]) return prev;
        const out = { ...prev };
        delete out[absIdx];
        return out;
      });
      setSelectedIdx(absIdx);
      setStatus({
        message: `Pad ${(absIdx % PADS_PER_BANK) + 1} (bank ${BANK_LABELS[Math.floor(absIdx / PADS_PER_BANK)]}): ${sampleName}.wav (from group "${group.name}")`,
        kind: "success",
      });
    },
    [groups, pads, updatePad],
  );

  // Apply the currently-armed paint brush to a single pad. Used by both
  // mousedown (single-pad paint) and drag-enter (multi-pad paint).
  const handlePadPaintApply = useCallback(
    (absIdx: number) => {
      if (paintMode.kind === "color") {
        const newColor = paintMode.value;
        updatePad(absIdx, (prev) =>
          prev
            ? { ...prev, settings: { ...prev.settings, color: newColor } }
            : newColor === 0
              ? null
              : {
                  sample: null,
                  settings: { ...DEFAULT_PAD_SETTINGS, color: newColor },
                  groupId: null,
                },
        );
      } else if (paintMode.kind === "group") {
        const newGroup = paintMode.groupId;
        // Inherit the group's color too — the MPC reads pad colors from the
        // per-pad slots in <ProgramPads>, not group assignments. Painting a
        // group on a pad gives it a visible color on the device.
        const groupColor = newGroup
          ? (groupById.get(newGroup)?.color ?? 0)
          : 0;
        updatePad(absIdx, (prev) =>
          prev
            ? {
                ...prev,
                groupId: newGroup,
                settings: { ...prev.settings, color: groupColor },
              }
            : newGroup === null
              ? null
              : {
                  sample: null,
                  settings: { ...DEFAULT_PAD_SETTINGS, color: groupColor },
                  groupId: newGroup,
                },
        );
      }
    },
    [paintMode, updatePad, groupById],
  );

  // Click = select + play. Paint application happens separately on mousedown.
  const handlePadClick = useCallback(
    (absIdx: number) => {
      const pad = pads[absIdx];
      if (!pad) {
        setSelectedIdx(null);
        return;
      }
      setSelectedIdx(absIdx);
      if (pad.sample) playPad(pad);
    },
    [pads, playPad],
  );

  const handleClear = useCallback(
    (absIdx: number) => {
      setPads((prev) => {
        const next = [...prev];
        next[absIdx] = null;
        return next;
      });
      setPadHistory((prev) => {
        if (!prev[absIdx]) return prev;
        const out = { ...prev };
        delete out[absIdx];
        return out;
      });
      if (selectedIdx === absIdx) setSelectedIdx(null);
      setSequencer((current) => clearSequencerTrack(current, absIdx));
      setStatus({ message: `Cleared pad ${(absIdx % PADS_PER_BANK) + 1}.`, kind: "info" });
    },
    [selectedIdx],
  );

  const handleRename = useCallback(
    (absIdx: number, raw: string) => {
      setPads((prev) => {
        const pad = prev[absIdx];
        if (!pad?.sample) return prev;
        const cleaned = sanitizeName(raw) || `pad-${absIdx + 1}`;
        const unique = uniqueSampleName(prev, cleaned, absIdx);
        const next = [...prev];
        next[absIdx] = {
          ...pad,
          sample: { ...pad.sample, name: unique },
        };
        return next;
      });
    },
    [],
  );

  const handleToggleLock = useCallback(
    (absIdx: number) => {
      updatePad(absIdx, (prev) => {
        if (!prev) return prev;
        return { ...prev, locked: !prev.locked };
      });
    },
    [updatePad],
  );

  const handleSettingsChange = useCallback(
    (partial: Partial<PadSettings>) => {
      if (selectedIdx == null) return;
      updatePad(selectedIdx, (prev) => {
        if (!prev) return prev;
        return { ...prev, settings: { ...prev.settings, ...partial } };
      });
    },
    [selectedIdx, updatePad],
  );

  // Copy a whole bank's pad state (samples, groups, settings, colors) onto
  // another bank. The destination pads inherit the source's groupIds, so they
  // can shuffle from the same pools immediately. Sample bytes/buffer refs are
  // shared — they're immutable once decoded.
  const copyBank = useCallback(
    (sourceBankIdx: number, targetBankIdx: number) => {
      if (sourceBankIdx === targetBankIdx) return;
      setPads((prev) => {
        const next = [...prev];
        const srcStart = sourceBankIdx * PADS_PER_BANK;
        const tgtStart = targetBankIdx * PADS_PER_BANK;
        for (let i = 0; i < PADS_PER_BANK; i++) {
          const src = prev[srcStart + i];
          next[tgtStart + i] = src
            ? {
                sample: src.sample ? { ...src.sample } : null,
                settings: { ...src.settings },
                groupId: src.groupId,
              }
            : null;
        }
        return next;
      });
      setSequencer((previous) => {
        const next = [...previous];
        const srcStart = sourceBankIdx * PADS_PER_BANK;
        const tgtStart = targetBankIdx * PADS_PER_BANK;
        for (let i = 0; i < PADS_PER_BANK; i++) {
          next[tgtStart + i] = [...previous[srcStart + i]];
        }
        return next;
      });
      setStatus({
        message: `Copied bank ${BANK_LABELS[sourceBankIdx]} → ${BANK_LABELS[targetBankIdx]}.`,
        kind: "success",
      });
    },
    [],
  );

  // Build a set of sample identifiers that appear on more than one pad.
  // Used by the per-pad "this sample is shared" indicator.
  const duplicateKeys = useMemo(() => {
    const counts = new Map<string, number>();
    pads.forEach((p) => {
      if (!p?.sample) return;
      const key = padSampleKey(p);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    const dups = new Set<string>();
    counts.forEach((c, k) => {
      if (c > 1) dups.add(k);
    });
    return dups;
  }, [pads]);

  const clearAll = () => {
    setSequencerPlaying(false);
    setPads(new Array(TOTAL_PADS).fill(null));
    setGroups([]);
    setSelectedIdx(null);
    setPaintMode({ kind: "none" });
    setPromoteEnabled(false);
    setSequencer(createEmptySequencerPattern());
    setSequencerBpm(DEFAULT_SEQUENCER_BPM);
    setStatus({ message: "Cleared the current workspace.", kind: "info" });
    // Auto-save will overwrite the workspace with the empty state shortly.
  };

  // Create a brand-new workspace and switch to it. Doesn't touch any
  // existing workspace's contents.
  const newWorkspace = useCallback(async () => {
    setSequencerPlaying(false);
    const meta = await createWorkspace("My Kit");
    setWorkspaces(await listWorkspaces());
    setCurrentWorkspaceIdState(meta.id);
    setKitName(meta.name);
    setPads(new Array(TOTAL_PADS).fill(null));
    setGroups([]);
    setSelectedIdx(null);
    setPaintMode({ kind: "none" });
    setCurrentBank(0);
    setPromoteEnabled(false);
    setSequencer(createEmptySequencerPattern());
    setSequencerBpm(DEFAULT_SEQUENCER_BPM);
    setStatus({ message: "Started a new workspace.", kind: "success" });
  }, []);

  // Switch to a different workspace. Persistence happens via the auto-save
  // effect; we just hot-swap state.
  const switchToWorkspace = useCallback(
    async (id: string) => {
      if (id === currentWorkspaceId) return;
      // Prevent the auto-save effect from writing the OLD state into the NEW
      // workspace mid-swap. setCurrentWorkspaceId in IDB is the source of
      // truth across reloads; restoredRef gates only the auto-save effect.
      restoredRef.current = false;
      setSequencerPlaying(false);
      try {
        const ctx = getAudioCtx();
        const snapshot = await loadWorkspace(id, ctx);
        await setCurrentWorkspaceId(id);
        setCurrentWorkspaceIdState(id);
        if (snapshot) {
          const healed = repairPadColors(snapshot.pads, snapshot.groups);
          setKitName(snapshot.kitName);
          setPads(healed);
          setGroups(snapshot.groups);
          setCurrentBank(snapshot.currentBank);
          setPromoteEnabled(snapshot.promoteEnabled);
          setSequencer(snapshot.sequencer);
          setSequencerBpm(snapshot.sequencerBpm);
        } else {
          setPads(new Array(TOTAL_PADS).fill(null));
          setGroups([]);
          setPromoteEnabled(false);
          setSequencer(createEmptySequencerPattern());
          setSequencerBpm(DEFAULT_SEQUENCER_BPM);
        }
        setSelectedIdx(null);
        setPaintMode({ kind: "none" });
        const meta = workspaces.find((w) => w.id === id);
        setStatus({
          message: `Switched to "${meta?.name ?? "workspace"}".`,
          kind: "info",
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setStatus({ message: `Failed to switch: ${msg}`, kind: "error" });
      } finally {
        restoredRef.current = true;
      }
    },
    [currentWorkspaceId, getAudioCtx, workspaces],
  );

  // Delete a workspace. If it's the current one, jump to the next available
  // or create a fresh one.
  const removeWorkspace = useCallback(
    async (id: string) => {
      await deleteWorkspace(id);
      const list = await listWorkspaces();
      setWorkspaces(list);
      if (id === currentWorkspaceId) {
        if (list.length > 0) {
          await switchToWorkspace(list[0].id);
        } else {
          await newWorkspace();
        }
      }
    },
    [currentWorkspaceId, newWorkspace, switchToWorkspace],
  );

  // ---------- Group operations ----------

  const addGroup = useCallback(() => {
    setGroups((prev) => {
      const newGroup: Group = {
        id: makeId("grp"),
        name: `Group ${prev.length + 1}`,
        color: nextGroupColor(prev),
        samplePool: [],
      };
      return [...prev, newGroup];
    });
  }, []);

  const renameGroup = useCallback((id: string, name: string) => {
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, name } : g)));
  }, []);

  const recolorGroup = useCallback((id: string, color: number) => {
    setGroups((prev) => prev.map((g) => (g.id === id ? { ...g, color } : g)));
    // Pads in this group inherit its color; recolor them too so the change
    // surfaces on the MPC after re-export.
    setPads((prev) =>
      prev.map((p) =>
        p && p.groupId === id
          ? { ...p, settings: { ...p.settings, color } }
          : p,
      ),
    );
  }, []);

  const deleteGroup = useCallback((id: string) => {
    setGroups((prev) => prev.filter((g) => g.id !== id));
    setPads((prev) =>
      prev.map((p) => (p && p.groupId === id ? { ...p, groupId: null } : p)),
    );
    setPaintMode((prev) =>
      prev.kind === "group" && prev.groupId === id ? { kind: "none" } : prev,
    );
  }, []);

  const addPoolFiles = useCallback(
    async (groupId: string, files: FileList) => {
      const ctx = getAudioCtx();
      const sources: SampleSource[] = [];
      const failures: string[] = [];
      await Promise.all(
        Array.from(files).map(async (file) => {
          try {
            sources.push(await fileToSampleSource(file, ctx));
          } catch {
            failures.push(file.name);
          }
        }),
      );
      // Track how many we actually added (post-dedup against the existing
      // pool) so the status doesn't lie when the user re-drops duplicates.
      let addedCount = 0;
      if (sources.length > 0) {
        setGroups((prev) =>
          prev.map((g) => {
            if (g.id !== groupId) return g;
            const merged = dedupeByName([...g.samplePool, ...sources]);
            addedCount = merged.length - g.samplePool.length;
            return { ...g, samplePool: merged };
          }),
        );
      }
      const skipped = sources.length - addedCount;
      const parts: string[] = [];
      if (addedCount > 0)
        parts.push(`Added ${addedCount} sample${addedCount === 1 ? "" : "s"}`);
      if (skipped > 0)
        parts.push(`${skipped} duplicate${skipped === 1 ? "" : "s"} skipped`);
      if (failures.length > 0) parts.push(`${failures.length} undecodable`);
      setStatus({
        message: parts.length ? parts.join(" · ") : "No samples added.",
        kind: failures.length === 0 && addedCount > 0 ? "success" : "info",
      });
    },
    [getAudioCtx],
  );

  const removePoolSample = useCallback((groupId: string, sampleId: string) => {
    setGroups((prev) =>
      prev.map((g) =>
        g.id === groupId
          ? { ...g, samplePool: g.samplePool.filter((s) => s.id !== sampleId) }
          : g,
      ),
    );
  }, []);

  // ---------- Shuffle ----------

  const shuffleOnePad = useCallback(
    (absIdx: number, opts?: { silent?: boolean; autoPlay?: boolean }) => {
      const pad = pads[absIdx];
      if (pad?.locked) {
        if (!opts?.silent)
          setStatus({ message: "Pad is locked — unlock it to shuffle.", kind: "info" });
        return;
      }
      if (!pad?.groupId) {
        if (!opts?.silent)
          setStatus({ message: "Pad isn't in a group — nothing to shuffle from.", kind: "error" });
        return;
      }
      const group = groupById.get(pad.groupId);
      if (!group) return;
      const currentBankIdx = Math.floor(absIdx / PADS_PER_BANK);

      // Build candidates: pool entries + (when promoting) donor pads from
      // later banks in the same group.
      const candidates: ShuffleCandidate[] = group.samplePool.map((s) => ({
        kind: "pool",
        source: s,
      }));
      if (promoteEnabled) {
        for (const d of gatherDonors(pads, group.id, currentBankIdx, new Set())) {
          candidates.push({ kind: "swap", donorIdx: d.padIdx, sample: d.sample });
        }
      }
      if (candidates.length === 0) {
        if (!opts?.silent)
          setStatus({ message: "Group pool is empty.", kind: "error" });
        return;
      }

      // Avoid current; prefer pool entries that aren't already on another pad.
      const currentSig = padSampleSig(pad.sample);
      const claimed = new Set<string>();
      pads.forEach((p, i) => {
        if (i === absIdx) return;
        if (p?.sample?.sourceId) claimed.add(`src:${p.sample.sourceId}`);
      });
      const filterStrict = (c: ShuffleCandidate) => {
        const sig = candidateSig(c);
        if (sig === currentSig) return false;
        if (c.kind === "pool" && claimed.has(sig)) return false;
        return true;
      };
      let pool = candidates.filter(filterStrict);
      if (pool.length === 0) pool = candidates.filter((c) => candidateSig(c) !== currentSig);
      if (pool.length === 0) pool = candidates;
      const picked = pool[Math.floor(Math.random() * pool.length)];

      if (picked.kind === "swap") {
        // Trade samples between the two pads. Each pad keeps its own settings
        // and groupId; only the sample reference moves.
        const donorIdx = picked.donorIdx;
        const donorSample: PadSample = { ...picked.sample };
        const myOldSample = pad.sample ? { ...pad.sample } : null;
        setPads((prev) => {
          const out = [...prev];
          const me = out[absIdx];
          const donor = out[donorIdx];
          if (!me || !donor) return prev;
          out[absIdx] = { ...me, sample: donorSample };
          out[donorIdx] = { ...donor, sample: myOldSample };
          return out;
        });
        setPadHistory((prev) => ({
          ...prev,
          [absIdx]: appendPadHistory(prev[absIdx], myOldSample, donorSample),
          [donorIdx]: appendPadHistory(prev[donorIdx], donorSample, myOldSample),
        }));
        if (opts?.autoPlay) {
          playPad({ sample: donorSample, settings: pad.settings, groupId: pad.groupId });
          setSelectedIdx(absIdx);
        }
        if (!opts?.silent) {
          setStatus({
            message: `Pad ${(absIdx % PADS_PER_BANK) + 1}: promoted ${donorSample.name} from bank ${BANK_LABELS[Math.floor(donorIdx / PADS_PER_BANK)]} pad ${(donorIdx % PADS_PER_BANK) + 1}.`,
            kind: "success",
          });
        }
        return;
      }

      // Pool copy — the existing behavior.
      const next = picked.source;
      const unique = uniqueSampleName(pads, next.name, absIdx, next.id);
      const newSample: PadSample = { ...sampleSourceToPadSample(next), name: unique };
      updatePad(absIdx, (prev) =>
        prev
          ? {
              ...prev,
              sample: newSample,
            }
          : null,
      );
      setPadHistory((prev) => ({
        ...prev,
        [absIdx]: appendPadHistory(prev[absIdx], pad.sample ?? null, newSample),
      }));
      if (opts?.autoPlay) {
        // We just picked `next`, so we can preview it directly without waiting
        // for state to flush. Apply the pad's existing settings (tuning, vol,
        // pan) so the preview matches what the kit will actually sound like.
        const settings = pad.settings;
        playPad({
          sample: {
            originalName: next.name,
            name: unique,
            bytes: next.bytes,
            buffer: next.buffer,
            sampleFrames: next.sampleFrames,
          },
          settings,
          groupId: pad.groupId,
        });
        setSelectedIdx(absIdx);
      }
      if (!opts?.silent) {
        setStatus({
          message: `Pad ${(absIdx % PADS_PER_BANK) + 1}: ${unique}`,
          kind: "success",
        });
      }
    },
    [pads, groupById, updatePad, playPad, promoteEnabled],
  );

  // Shuffle every grouped pad on the current bank — quick "give me a fresh
  // page" button. Pads with no group (or with an empty pool) are skipped.
  // Single atomic setPads so claim-tracking sees the updates we just made
  // (otherwise every pad would compute claims against the same stale snapshot).
  const randomizePage = useCallback(() => {
    let shuffled = 0;
    const start = currentBank * PADS_PER_BANK;
    let beforeSlice: (PadState | null)[] | null = null;
    let afterSlice: (PadState | null)[] | null = null;
    // Donors mutated during this pass — outside the bank slice, so we record
    // their before/after separately for the pad-level history pushes below.
    const donorChanges = new Map<number, { before: PadSample | null; after: PadSample | null }>();

    setPads((prev) => {
      const next = [...prev];
      beforeSlice = prev.slice(start, start + PADS_PER_BANK);
      donorChanges.clear();

      // Initial claim set: every sample on a pad OUTSIDE this bank. Within-
      // bank claims will be added as we go.
      const claimed = new Set<string>();
      next.forEach((p, i) => {
        const inBank = i >= start && i < start + PADS_PER_BANK;
        if (!inBank && p?.sample?.sourceId) claimed.add(`src:${p.sample.sourceId}`);
      });
      const consumedDonors = new Set<number>();

      for (let i = 0; i < PADS_PER_BANK; i++) {
        const absIdx = start + i;
        const pad = next[absIdx];
        if (!pad?.groupId) continue;
        if (pad.locked) continue;
        const group = groupById.get(pad.groupId);
        if (!group) continue;

        const candidates: ShuffleCandidate[] = group.samplePool.map((s) => ({
          kind: "pool",
          source: s,
        }));
        if (promoteEnabled) {
          for (const d of gatherDonors(next, group.id, currentBank, consumedDonors)) {
            candidates.push({ kind: "swap", donorIdx: d.padIdx, sample: d.sample });
          }
        }
        if (candidates.length === 0) continue;

        const currentSig = padSampleSig(pad.sample);
        const filterStrict = (c: ShuffleCandidate) => {
          const sig = candidateSig(c);
          if (sig === currentSig) return false;
          if (c.kind === "pool" && claimed.has(sig)) return false;
          return true;
        };
        let pool = candidates.filter(filterStrict);
        if (pool.length === 0) pool = candidates.filter((c) => candidateSig(c) !== currentSig);
        if (pool.length === 0) continue;
        const picked = pool[Math.floor(Math.random() * pool.length)];

        if (picked.kind === "swap") {
          const donorIdx = picked.donorIdx;
          const donor = next[donorIdx];
          if (!donor) continue;
          const myOld = pad.sample ? { ...pad.sample } : null;
          const donorOld = picked.sample;
          next[absIdx] = { ...pad, sample: { ...donorOld } };
          next[donorIdx] = { ...donor, sample: myOld };
          consumedDonors.add(donorIdx);
          claimed.add(`src:${donorOld.sourceId ?? ""}`);
          donorChanges.set(donorIdx, { before: donorOld, after: myOld });
        } else {
          const newSource = picked.source;
          const uniqueName = uniqueSampleName(next, newSource.name, absIdx, newSource.id);
          next[absIdx] = {
            ...pad,
            sample: { ...sampleSourceToPadSample(newSource), name: uniqueName },
          };
          claimed.add(`src:${newSource.id}`);
        }
        shuffled++;
      }
      afterSlice = next.slice(start, start + PADS_PER_BANK);
      return next;
    });

    if (shuffled === 0) {
      setStatus({
        message: `Nothing to randomize on bank ${BANK_LABELS[currentBank]} — no grouped pads with samples in their pool.`,
        kind: "error",
      });
      return;
    }

    // Record both pre- and post-randomize snapshots so Back returns to the
    // prior state and Forward can return to the freshly-randomized one.
    // Truncate any "future" entries since this randomize branches history.
    setBankHistory((prev) => {
      const existing = prev[currentBank];
      const truncated = existing
        ? existing.entries.slice(0, existing.cursor + 1)
        : [];
      const seeded =
        truncated.length === 0 && beforeSlice ? [beforeSlice] : truncated;
      const appended = afterSlice ? [...seeded, afterSlice] : seeded;
      // Drop oldest while keeping cursor pinned to the new head.
      const trimmed =
        appended.length > HISTORY_LIMIT
          ? appended.slice(appended.length - HISTORY_LIMIT)
          : appended;
      return {
        ...prev,
        [currentBank]: { entries: trimmed, cursor: trimmed.length - 1 },
      };
    });

    // Push each reshuffled pad's new sample onto its per-pad history so the
    // user can scrub through individual pads as well as the whole bank.
    // Donors that were swapped out (deeper banks) also get a history entry
    // so the user can rewind a promotion on the donor pad too.
    if (beforeSlice && afterSlice) {
      const before = beforeSlice as (PadState | null)[];
      const after = afterSlice as (PadState | null)[];
      setPadHistory((prev) => {
        const out = { ...prev };
        for (let i = 0; i < PADS_PER_BANK; i++) {
          if (padSampleSig(before[i]?.sample) === padSampleSig(after[i]?.sample)) continue;
          const absIdx = start + i;
          out[absIdx] = appendPadHistory(
            prev[absIdx],
            before[i]?.sample ?? null,
            after[i]?.sample ?? null,
          );
        }
        for (const [donorIdx, change] of donorChanges) {
          out[donorIdx] = appendPadHistory(prev[donorIdx], change.before, change.after);
        }
        return out;
      });
    }

    setStatus({
      message: `Randomized ${shuffled} pad${shuffled === 1 ? "" : "s"} on bank ${BANK_LABELS[currentBank]}.`,
      kind: "success",
    });
  }, [currentBank, groupById, promoteEnabled]);

  // Step a single pad back/forward through its sample history. Auto-plays
  // the sample we stepped to so the user can audition by ear.
  const stepPadHistory = useCallback(
    (absIdx: number, direction: -1 | 1) => {
      const hist = padHistory[absIdx];
      if (!hist) return;
      const newCursor = hist.cursor + direction;
      if (newCursor < 0 || newCursor >= hist.entries.length) return;
      const sample = hist.entries[newCursor];
      // Compute the resulting pad up front so we can audition it without
      // round-tripping through setPads — the autoPlay in shuffleOnePad uses
      // the same pattern.
      const cur = pads[absIdx];
      if (!cur) return;
      const updated: PadState = { ...cur, sample: sample ? { ...sample } : null };
      const finalPad: PadState | null = isPadTrivial(updated) ? null : updated;
      setPads((prev) => {
        const next = [...prev];
        next[absIdx] = finalPad;
        return next;
      });
      setPadHistory((h) => ({
        ...h,
        [absIdx]: { ...hist, cursor: newCursor },
      }));
      if (finalPad?.sample) playPad(finalPad);
      setSelectedIdx(absIdx);
      setStatus({
        message: `Pad ${(absIdx % PADS_PER_BANK) + 1}: sample ${newCursor + 1} / ${hist.entries.length}.`,
        kind: "info",
      });
    },
    [pads, padHistory, playPad],
  );

  // Replace the current bank's 16 pads with a stored snapshot and move the
  // cursor. `direction` is -1 for Back, +1 for Forward.
  const stepHistory = useCallback(
    (direction: -1 | 1) => {
      const hist = bankHistory[currentBank];
      if (!hist) return;
      const nextCursor = hist.cursor + direction;
      if (nextCursor < 0 || nextCursor >= hist.entries.length) return;
      const slice = hist.entries[nextCursor];
      const start = currentBank * PADS_PER_BANK;
      setPads((prev) => {
        const next = [...prev];
        for (let i = 0; i < PADS_PER_BANK; i++) {
          const src = slice[i];
          next[start + i] = src
            ? {
                sample: src.sample ? { ...src.sample } : null,
                settings: { ...src.settings },
                groupId: src.groupId,
              }
            : null;
        }
        return next;
      });
      setBankHistory((prev) => ({
        ...prev,
        [currentBank]: { ...hist, cursor: nextCursor },
      }));
      const verb = direction < 0 ? "back" : "forward";
      setStatus({
        message: `Stepped ${verb} to randomize #${nextCursor + 1} / ${hist.entries.length} on bank ${BANK_LABELS[currentBank]}.`,
        kind: "info",
      });
    },
    [bankHistory, currentBank],
  );

  const currentBankHistory = bankHistory[currentBank];
  const canBack = !!currentBankHistory && currentBankHistory.cursor > 0;
  const canForward =
    !!currentBankHistory &&
    currentBankHistory.cursor < currentBankHistory.entries.length - 1;

  // Sets of pad indices that can step back / forward right now. Building Sets
  // keeps the PadGrid prop comparisons cheap (and stable across pads that
  // haven't accumulated history).
  const { padCanBack, padCanForward } = useMemo(() => {
    const back = new Set<number>();
    const fwd = new Set<number>();
    for (const [k, hist] of Object.entries(padHistory)) {
      const idx = Number(k);
      if (hist.cursor > 0) back.add(idx);
      if (hist.cursor < hist.entries.length - 1) fwd.add(idx);
    }
    return { padCanBack: back, padCanForward: fwd };
  }, [padHistory]);

  // Modal state for the multi-group M8 picker. `initialIds` lets callers
  // preselect groups: the dropdown opens it with everything checked, a
  // group card's M8 icon opens it with just that one group checked.
  const [m8BatchOpen, setM8BatchOpen] = useState<{
    initialIds: string[];
  } | null>(null);

  const openM8ForGroup = useCallback((groupId: string) => {
    setM8BatchOpen({ initialIds: [groupId] });
  }, []);

  const exportM8Batch = useCallback(
    async (opts: M8BatchExportOptions) => {
      setStatus({
        message: `Rendering ${opts.groupIds.length} group${
          opts.groupIds.length === 1 ? "" : "s"
        } for M8…`,
        kind: "info",
      });
      try {
        const result = await buildM8BatchZip(groups, pads, opts);
        const fname = `${sanitizeName(kitName) || "Kit"}-M8.zip`;
        downloadBlob(result.blob, fname);
        const firstTwo = result.perGroup
          .slice(0, 2)
          .map((g) => g.filename)
          .join(", ");
        const more = result.perGroup.length > 2 ? "…" : "";
        setStatus({
          message: `Exported ${fname} — ${result.perGroup.length} file${
            result.perGroup.length === 1 ? "" : "s"
          } (${firstTwo}${more}), ${formatBytes(result.totalBytes)}.`,
          kind: "success",
        });
        setM8BatchOpen(null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setStatus({ message: `M8 export failed: ${msg}`, kind: "error" });
      }
    },
    [groups, pads, kitName],
  );

  const shuffleGroup = useCallback(
    (groupId: string) => {
      const group = groupById.get(groupId);
      if (!group || group.samplePool.length === 0) {
        setStatus({ message: "Group pool is empty.", kind: "error" });
        return;
      }
      let shuffled = 0;
      setPads((prev) => {
        const next = [...prev];
        const indices: number[] = [];
        const claimed = new Set<string>();

        // Seed claimed with samples on pads OUTSIDE this group; within-group
        // claims accumulate as we assign.
        next.forEach((p, i) => {
          if (p?.groupId === groupId) {
            if (!p.locked) indices.push(i);
            // Locked pads stay put, but their sample is still spoken for.
            if (p.locked && p.sample?.sourceId) claimed.add(p.sample.sourceId);
          } else if (p?.sample?.sourceId) {
            claimed.add(p.sample.sourceId);
          }
        });

        for (const i of indices) {
          const pad = next[i];
          if (!pad) continue;
          const newSource = pickShuffleSample(group, pad.sample?.sourceId, claimed);
          if (!newSource) continue;
          const uniqueName = uniqueSampleName(next, newSource.name, i, newSource.id);
          next[i] = {
            ...pad,
            sample: { ...sampleSourceToPadSample(newSource), name: uniqueName },
          };
          claimed.add(newSource.id);
          shuffled++;
        }
        return next;
      });
      setStatus({
        message: `Shuffled ${shuffled} pad${shuffled === 1 ? "" : "s"} in "${group.name}".`,
        kind: "success",
      });
    },
    [groupById],
  );

  // ---------- Export / Load ----------

  // Stub handlers replaced by the M8 multi-group, Workspace, and Ableton
  // slices below. Kept named so ExportMenu can wire them at JSX time without
  // forward-reference juggling — JS hoisting handles const access via the
  // closure ExportMenu captures at render time.
  const openM8Multi = useCallback(() => {
    // Open with no preselection — the modal then defaults to all groups.
    setM8BatchOpen({ initialIds: [] });
  }, []);
  const [abletonOpen, setAbletonOpen] = useState(false);
  const openAbleton = useCallback(() => {
    setAbletonOpen(true);
  }, []);

  const exportAbleton = useCallback(
    async (opts: AbletonExportOptions) => {
      console.log("[ableton] export handler fired", opts);
      setStatus({ message: "Building Ableton drum rack…", kind: "info" });
      try {
        const inputs: AbletonPadInput[] = [];
        pads.forEach((p, i) => {
          if (!p?.sample) return;
          inputs.push({
            padIndex: i,
            sampleName: p.sample.name,
            buffer: p.sample.buffer,
            settings: p.settings,
            groupId: p.groupId,
          });
        });
        console.log(`[ableton] collected ${inputs.length} pad inputs`);
        const result = await buildAbletonDrumRackZip(
          inputs,
          groups.map((g) => ({ id: g.id })),
          opts,
          (p) => {
            // Surface progress in the status bar so the user sees motion
            // even with the modal closed. The modal will close on success.
            if (p.message) {
              setStatus({ message: p.message, kind: "info" });
            }
          },
        );
        downloadBlob(result.blob, result.filename);
        const skipNote =
          result.skippedCount > 0
            ? ` · ${result.skippedCount} skipped past MIDI 127`
            : "";
        setStatus({
          message: `Exported ${result.filename} — ${result.padCount} pads${skipNote}, ${formatBytes(result.totalBytes)}. Unzip and double-click the .adg in Live.`,
          kind: "success",
        });
        setAbletonOpen(false);
      } catch (err) {
        console.error("[ableton] export failed", err);
        const msg = err instanceof Error ? err.message : String(err);
        setStatus({ message: `Ableton export failed: ${msg}`, kind: "error" });
        // Close the modal so the user can see the status toast & retry.
        setAbletonOpen(false);
      }
    },
    [pads, groups],
  );
  const exportWorkspace = useCallback(async () => {
    setStatus({ message: "Bundling workspace…", kind: "info" });
    try {
      const result = await buildWorkspaceZip({
        kitName,
        currentBank,
        promoteEnabled,
        pads,
        groups,
        sequencer,
        sequencerBpm,
      });
      const fname = `${sanitizeName(kitName) || "workspace"}-workspace.zip`;
      downloadBlob(result.blob, fname);
      setStatus({
        message: `Exported ${fname} — ${result.sampleCount} sample${
          result.sampleCount === 1 ? "" : "s"
        }, ${formatBytes(result.totalBytes)}.`,
        kind: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ message: `Workspace export failed: ${msg}`, kind: "error" });
    }
  }, [kitName, currentBank, promoteEnabled, pads, groups, sequencer, sequencerBpm]);

  const exportSP404 = useCallback(async () => {
    const cleanName = sanitizeName(kitName) || "Kit";
    const bankLabel = BANK_LABELS[currentBank];
    setStatus({
      message: `Building SP-404MK2 chop WAV for bank ${bankLabel}…`,
      kind: "info",
    });
    try {
      const slots = getSPBankSlots(pads, currentBank);
      const loaded = slots.filter((s) => s.buffer).length;
      if (loaded === 0) {
        setStatus({
          message: `Bank ${bankLabel} is empty — load samples on this bank first.`,
          kind: "error",
        });
        return;
      }
      const resampled = await resampleSlotsToSP(slots);
      const result = buildSPKitWav(resampled);
      const fname = `${cleanName}_${bankLabel}_SP.WAV`;
      const blob = new Blob([result.bytes as BlobPart], { type: "audio/wav" });
      downloadBlob(blob, fname);
      setStatus({
        message: `Exported ${fname} — ${loaded}/16 pads, ${formatBytes(result.bytes.length)}. Drop in the SP IMPORT folder, then chop into 16 even slices.`,
        kind: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ message: `SP-404MK2 export failed: ${msg}`, kind: "error" });
    }
  }, [kitName, currentBank, pads]);

  const exportKit = async () => {
    if (loadedCount === 0) {
      setStatus({ message: "Load at least one pad before exporting.", kind: "error" });
      return;
    }
    const cleanName = sanitizeName(kitName) || "Kit";
    setStatus({ message: "Building kit…", kind: "info" });
    try {
      // Final safety net — any pad in a group with no color picks up its
      // group color in the export, even if the in-memory state never did.
      const healedPads = repairPadColors(pads, groups);
      if (healedPads !== pads) setPads(healedPads);
      const blob = await exportKitZip(cleanName, healedPads, groups);
      downloadBlob(blob, `${cleanName}.zip`);
      setStatus({
        message: `Exported ${cleanName}.zip — unzip onto your MPC drive, then load ${cleanName}.xpm.`,
        kind: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ message: `Export failed: ${msg}`, kind: "error" });
    }
  };

  const handleLoadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setStatus({ message: "Loading kit…", kind: "info" });
    try {
      const ctx = getAudioCtx();
      const loaded = await loadKit(Array.from(files), ctx);
      // Repair any pads that have a group but no color (legacy state from
      // before the group→pad color sync existed).
      setPads(repairPadColors(loaded.pads, loaded.groups));
      setGroups(loaded.groups);
      setKitName(loaded.programName);
      setSelectedIdx(null);
      setPaintMode({ kind: "none" });
      setCurrentBank(0);
      setSequencerPlaying(false);
      setSequencer(createEmptySequencerPattern());
      setSequencerBpm(DEFAULT_SEQUENCER_BPM);
      const importedCount = loaded.pads.filter((pad) => pad?.sample).length;
      const parts: string[] = [
        loaded.format === "chopboy"
          ? `Imported ${importedCount} Chop Boy chop${importedCount === 1 ? "" : "s"} as "${loaded.programName}".`
          : `Loaded "${loaded.programName}".`,
      ];
      if (loaded.missingSamples.length) {
        const sample = loaded.missingSamples.slice(0, 6).join(", ");
        parts.push(
          `Missing samples: ${sample}${loaded.missingSamples.length > 6 ? "…" : ""}`,
        );
      }
      for (const w of loaded.warnings) parts.push(w);
      setStatus({
        message: parts.join(" "),
        kind:
          loaded.missingSamples.length || loaded.warnings.length
            ? "error"
            : "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ message: `Load failed: ${msg}`, kind: "error" });
    } finally {
      if (loadInputRef.current) loadInputRef.current.value = "";
    }
  };

  const handleFactoryKit = async (id: string) => {
    const definition = factoryKitById(id);
    if (!definition || factoryLoading) return;
    setFactoryLoading(true);
    setStatus({ message: `Loading ${definition.name}…`, kind: "info" });
    try {
      const loaded = await loadFactoryKit(definition, getAudioCtx());
      setPads(loaded.pads);
      setGroups(loaded.groups);
      setKitName(loaded.name);
      setSelectedIdx(null);
      setPaintMode({ kind: "none" });
      setCurrentBank(0);
      setPromoteEnabled(false);
      setSequencerPlaying(false);
      setSequencer(createEmptySequencerPattern());
      setSequencerBpm(DEFAULT_SEQUENCER_BPM);
      setBankHistory({});
      setPadHistory({});
      setStatus({
        message: `Loaded factory kit “${loaded.name}” — 16 sounds on bank A.`,
        kind: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setStatus({ message: `Factory kit failed: ${msg}`, kind: "error" });
    } finally {
      setFactoryLoading(false);
    }
  };

  const handleAddSounds = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const bankStart = currentBank * PADS_PER_BANK;
    const openSlots = Array.from({ length: PADS_PER_BANK }, (_, i) => bankStart + i)
      .filter((idx) => !pads[idx]?.sample);
    const selectedFiles = Array.from(files).slice(0, openSlots.length);

    if (openSlots.length === 0) {
      setStatus({
        message: `Bank ${BANK_LABELS[currentBank]} is full — choose another bank or clear a pad.`,
        kind: "error",
      });
      if (soundsInputRef.current) soundsInputRef.current.value = "";
      return;
    }

    setStatus({
      message: `Adding ${selectedFiles.length} sound${selectedFiles.length === 1 ? "" : "s"} to bank ${BANK_LABELS[currentBank]}…`,
      kind: "info",
    });

    const decoded: { source: SampleSource; slot: number }[] = [];
    let failed = 0;
    const ctx = getAudioCtx();
    for (let i = 0; i < selectedFiles.length; i++) {
      try {
        decoded.push({
          source: await fileToSampleSource(selectedFiles[i], ctx),
          slot: openSlots[i],
        });
      } catch {
        failed++;
      }
    }

    setPads((prev) => {
      const next = [...prev];
      for (const { source, slot } of decoded) {
        const existing = next[slot];
        const sampleName = uniqueSampleName(next, source.name, slot);
        next[slot] = {
          sample: {
            originalName: source.name,
            name: sampleName,
            bytes: source.bytes,
            buffer: source.buffer,
            sampleFrames: source.sampleFrames,
          },
          settings: existing?.settings ?? { ...DEFAULT_PAD_SETTINGS },
          groupId: existing?.groupId ?? null,
        };
      }
      return next;
    });

    const lastAdded = decoded.at(-1);
    if (lastAdded) setSelectedIdx(lastAdded.slot);
    const skipped = Math.max(0, files.length - selectedFiles.length);
    const notes = [
      `${decoded.length} added`,
      failed ? `${failed} unreadable` : "",
      skipped ? `${skipped} skipped (bank full)` : "",
    ].filter(Boolean);
    setStatus({
      message: `Bank ${BANK_LABELS[currentBank]}: ${notes.join(" · ")}.`,
      kind: decoded.length > 0 ? "success" : "error",
    });
    if (soundsInputRef.current) soundsInputRef.current.value = "";
  };

  // ---------- Render ----------

  const selectedPad = selectedIdx != null ? pads[selectedIdx] : null;
  const selectedPadGroup =
    selectedPad?.groupId ? groupById.get(selectedPad.groupId) ?? null : null;
  const selectedSequenceSteps = selectedIdx === null
    ? new Array(SEQUENCER_STEPS).fill(false)
    : sequencer[selectedIdx];
  const currentBankHasSequence = bankHasSequence(sequencer, currentBank);

  const toggleSelectedSequenceStep = (stepIndex: number) => {
    if (selectedIdx === null || !pads[selectedIdx]?.sample) return;
    setSequencer((current) => toggleSequencerStep(current, selectedIdx, stepIndex));
  };

  const clearSelectedSequenceTrack = () => {
    if (selectedIdx === null) return;
    setSequencer((current) => clearSequencerTrack(current, selectedIdx));
  };

  const clearCurrentSequenceBank = () => {
    setSequencerPlaying(false);
    setSequencer((current) => clearSequencerBank(current, currentBank));
  };

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <span className="brand-mark">kitboy</span>
          <span className="brand-sub">
            {theme === "brutalist"
              ? "KIT BUILDER"
              : theme === "clean"
                ? "kit builder"
                : "drum kit builder"}
          </span>
          <a className="brand-domain" href="https://kit.boy.dev/">
            kit.boy.dev
          </a>
        </div>
        <div className="kit-name-wrap">
          <span className="kit-name-label">Program</span>
          <input
            className="kit-name-input"
            type="text"
            value={kitName}
            onChange={(e) => setKitName(e.target.value)}
            maxLength={32}
          />
        </div>
        <WorkspaceSwitcher
          current={currentWorkspaceId}
          workspaces={workspaces}
          onSwitch={switchToWorkspace}
          onNew={newWorkspace}
          onDelete={removeWorkspace}
        />
        <div className="theme-switch" role="tablist" aria-label="Theme">
          <button
            type="button"
            role="tab"
            aria-selected={theme === "brutalist"}
            className={`theme-switch-btn ${theme === "brutalist" ? "active" : ""}`}
            onClick={() => setTheme("brutalist")}
            title="Brutalist theme"
          >
            § BRUT
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={theme === "paper"}
            className={`theme-switch-btn ${theme === "paper" ? "active" : ""}`}
            onClick={() => setTheme("paper")}
            title="Paper theme"
          >
            ✂ paper
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={theme === "clean"}
            className={`theme-switch-btn ${theme === "clean" ? "active" : ""}`}
            onClick={() => setTheme("clean")}
            title="Clean theme — monochrome dark"
          >
            ○ clean
          </button>
        </div>
        <div className="controls">
          <input
            ref={soundsInputRef}
            type="file"
            accept="audio/*,.wav,.aif,.aiff,.mp3,.flac,.ogg,.m4a"
            multiple
            style={{ display: "none" }}
            onChange={(e) => handleAddSounds(e.target.files)}
          />
          <input
            ref={loadInputRef}
            type="file"
            accept=".zip,.xpm,.wav,.aif,.aiff"
            multiple
            style={{ display: "none" }}
            onChange={(e) => handleLoadFiles(e.target.files)}
          />
          <button
            type="button"
            className="add-sounds-btn primary"
            onClick={() => soundsInputRef.current?.click()}
          >
            + Add sounds
          </button>
          <button
            type="button"
            title="Open an MPC kit or Chop Boy pack"
            onClick={() => loadInputRef.current?.click()}
          >
            Open kit
          </button>
          <label className="factory-kit-picker">
            <span>Factory</span>
            <select
              aria-label="Factory kits"
              value=""
              disabled={factoryLoading}
              onChange={(event) => void handleFactoryKit(event.target.value)}
            >
              <option value="">{factoryLoading ? "Loading…" : "Choose kit…"}</option>
              {FACTORY_KITS.map((kit) => (
                <option key={kit.id} value={kit.id}>{kit.name}</option>
              ))}
            </select>
          </label>
          <div className={`audio-output-route is-${mixboy.status}`} aria-label="Audio output">
            <span>OUT</span>
            <button
              type="button"
              className={mixboy.output === "local" ? "is-active" : ""}
              aria-pressed={mixboy.output === "local"}
              onClick={mixboy.selectLocal}
            >
              LOCAL
            </button>
            <button
              type="button"
              className={mixboy.output === "mixboy" ? "is-active" : ""}
              aria-pressed={mixboy.output === "mixboy"}
              title={mixboy.status === "silent" ? "Mix connection was lost; choose Local to restore speakers" : undefined}
              onClick={mixboy.selectMixboy}
            >
              {mixboy.status === "connecting" ? "MIX…" : mixboy.status === "connected" ? "MIX ✓" : "MIX"}
            </button>
          </div>
          <button type="button" onClick={clearAll}>
            Clear all
          </button>
          {theme === "paper" && (
            <span className="export-burst-wrap" aria-hidden="true">
              <svg
                className="sticker-burst export-sticker"
                viewBox="0 0 100 100"
                width="84"
                height="84"
              >
                <polygon
                  points="50,2 58,28 86,18 70,42 96,52 70,60 84,86 58,74 50,98 42,74 16,86 30,60 4,52 30,42 14,18 42,28"
                  fill="#F4D35E"
                  stroke="#2A2D34"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <text
                  x="50"
                  y="58"
                  textAnchor="middle"
                  fontFamily="Caveat, cursive"
                  fontWeight="700"
                  fontSize="18"
                  fill="#E63946"
                  transform="rotate(-6 50 50)"
                >
                  save!
                </text>
              </svg>
            </span>
          )}
          <ExportMenu
            mpcDisabled={loadedCount === 0}
            onExportMPC={exportKit}
            onExportM8={openM8Multi}
            onExportAbleton={openAbleton}
            onExportSP404={exportSP404}
            onExportWorkspace={exportWorkspace}
          />
        </div>
      </header>

      <main className="main">
        <section className="work-area">
          <div className="rack">
            <div className="rack-row rack-row-top">
              <BankSelector
                currentBank={currentBank}
                onSelect={(b) => {
                  setCurrentBank(b);
                  // Drop the selection when switching banks — the selected
                  // pad is from the other bank and the inspector would lie.
                  setSelectedIdx(null);
                }}
                pads={pads}
              />
              <CopyBankMenu
                currentBank={currentBank}
                onCopy={(target) => copyBank(currentBank, target)}
              />
              <RandomizePageButton
                onRandomize={randomizePage}
                onBack={() => stepHistory(-1)}
                onForward={() => stepHistory(1)}
                canBack={canBack}
                canForward={canForward}
              />
              <PromoteToggle
                enabled={promoteEnabled}
                onToggle={() => setPromoteEnabled((v) => !v)}
              />
              <KeyboardModeToggle
                enabled={keyboardMode}
                onToggle={() => setKeyboardMode((v) => !v)}
              />
              {paintMode.kind !== "none" && (
                <button
                  type="button"
                  className="paint-exit-pulse"
                  onClick={() => setPaintMode({ kind: "none" })}
                  title="Exit paint mode"
                >
                  Exit · Esc
                </button>
              )}
            </div>
            <div className="rack-row rack-row-paint">
              <PaintToolbar
                mode={paintMode}
                groups={groups}
                onChange={setPaintMode}
                section="color"
              />
              <div className="rack-divider" aria-hidden="true" />
              <PaintToolbar
                mode={paintMode}
                groups={groups}
                onChange={setPaintMode}
                section="group"
              />
            </div>
            <div className="rack-row rack-row-sequencer">
              <StepSequencer
                bankLabel={BANK_LABELS[currentBank]}
                selectedPadNumber={selectedPad ? (selectedIdx as number) % PADS_PER_BANK + 1 : null}
                selectedSampleName={selectedPad?.sample?.name ?? null}
                steps={selectedSequenceSteps}
                bpm={sequencerBpm}
                playing={sequencerPlaying}
                currentStep={sequencerStep}
                bankHasSteps={currentBankHasSequence}
                onToggleStep={toggleSelectedSequenceStep}
                onBpmChange={(value) => setSequencerBpm(clampSequencerBpm(value))}
                onTogglePlay={() => setSequencerPlaying((playing) => !playing)}
                onClearTrack={clearSelectedSequenceTrack}
                onClearBank={clearCurrentSequenceBank}
              />
            </div>
          </div>
          <div className="pad-stage">
            {theme === "paper" && (
              <>
                <span className="scotch-tape scotch-tl" aria-hidden="true" />
                <span className="scotch-tape scotch-tr" aria-hidden="true" />
                <svg
                  className="marker-arrow pad-arrow"
                  viewBox="0 0 140 90"
                  aria-hidden="true"
                  width="140"
                  height="90"
                >
                  <path
                    d="M10 78 C 30 50, 60 30, 110 28"
                    fill="none"
                    stroke="#E63946"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M104 20 L 118 28 L 102 38"
                    fill="none"
                    stroke="#E63946"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <text
                    x="6"
                    y="86"
                    fontFamily="Shadows Into Light, Caveat, cursive"
                    fontSize="17"
                    fill="#E63946"
                    fontWeight="700"
                    transform="rotate(-6 6 86)"
                  >
                    drop sounds here!
                  </text>
                </svg>
              </>
            )}
            <PadGrid
              pads={pads}
              bank={currentBank}
              selectedIdx={selectedIdx}
              paintMode={paintMode}
              groups={groups}
              duplicateKeys={duplicateKeys}
              padCanBack={padCanBack}
              padCanForward={padCanForward}
              midiFlashIdx={midiFlashIdx}
              keyboardKeys={keyboardMode ? PAD_NUM_TO_KEY : null}
              onDrop={handleDrop}
              onDropSampleSource={handleDropSampleSource}
              onClick={handlePadClick}
              onClear={handleClear}
              onRename={handleRename}
              onPaintApply={handlePadPaintApply}
              onShuffle={(absIdx) => shuffleOnePad(absIdx, { autoPlay: true })}
              onStepHistory={stepPadHistory}
              onToggleLock={handleToggleLock}
            />
          </div>
        </section>

        <aside className="side">
          {theme === "paper" && (
            <svg
              className="marker-arrow groups-arrow"
              viewBox="0 0 130 80"
              aria-hidden="true"
              width="130"
              height="80"
            >
              <path
                d="M118 18 C 90 30, 60 50, 18 60"
                fill="none"
                stroke="#E63946"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                d="M28 50 L 14 62 L 30 70"
                fill="none"
                stroke="#E63946"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <text
                x="50"
                y="14"
                fontFamily="Shadows Into Light, Caveat, cursive"
                fontSize="17"
                fill="#E63946"
                fontWeight="700"
                transform="rotate(5 50 14)"
              >
                make groups!
              </text>
            </svg>
          )}
          <GroupsPanel
            groups={groups}
            pads={pads}
            onAddGroup={addGroup}
            onRenameGroup={renameGroup}
            onRecolorGroup={recolorGroup}
            onDeleteGroup={deleteGroup}
            onAddPoolFiles={addPoolFiles}
            onRemovePoolSample={removePoolSample}
            onShuffleGroup={shuffleGroup}
            onPreviewSample={previewSample}
            onOpenM8Export={openM8ForGroup}
          />
        </aside>

        <section className="dock">
          <Inspector
            padNumber={
              selectedPad ? (selectedIdx as number) % PADS_PER_BANK + 1 : null
            }
            bankLabel={
              selectedIdx != null
                ? BANK_LABELS[Math.floor(selectedIdx / PADS_PER_BANK)]
                : null
            }
            sampleName={selectedPad?.sample?.name ?? null}
            settings={selectedPad?.settings ?? null}
            group={selectedPadGroup}
            poolSize={selectedPadGroup?.samplePool.length ?? 0}
            canShuffle={!!selectedPadGroup && selectedPadGroup.samplePool.length > 0}
            canHistoryBack={selectedIdx != null && padCanBack.has(selectedIdx)}
            canHistoryForward={selectedIdx != null && padCanForward.has(selectedIdx)}
            onChange={handleSettingsChange}
            onShuffle={() =>
              selectedIdx != null &&
              shuffleOnePad(selectedIdx, { autoPlay: true })
            }
            onStepHistory={(dir) => {
              if (selectedIdx != null) stepPadHistory(selectedIdx, dir);
            }}
          />
        </section>
      </main>

      <footer className="footer">
        <span className={`status-dot status-dot-${status.kind ?? "idle"}`} aria-hidden="true" />
        <span className={`status status-${status.kind ?? ""}`}>{status.message || "Ready."}</span>
      </footer>

      {m8BatchOpen && (
        <M8BatchExportModal
          kitName={kitName}
          groups={groups}
          pads={pads}
          initialSelectedIds={m8BatchOpen.initialIds}
          onClose={() => setM8BatchOpen(null)}
          onExport={exportM8Batch}
        />
      )}

      {abletonOpen && (
        <AbletonExportModal
          kitName={kitName}
          pads={pads}
          onClose={() => setAbletonOpen(false)}
          onExport={exportAbleton}
        />
      )}
    </div>
  );
}

// Pick a sampleName for a pad. Three cases:
//   1. The same physical source is already on another pad → share its name
//      (so we don't write byte-duplicate WAVs to the zip on export).
//   2. Some other pad uses this base name with a DIFFERENT source → append a
//      disambiguator so the .xpm's SampleName references are unambiguous.
//   3. Otherwise: just use the base name.
function uniqueSampleName(
  pads: (PadState | null)[],
  base: string,
  ignoreIdx: number,
  sourceId?: string,
): string {
  if (sourceId) {
    for (let i = 0; i < pads.length; i++) {
      if (i === ignoreIdx) continue;
      const p = pads[i];
      if (p?.sample?.sourceId === sourceId) return p.sample.name;
    }
  }
  let candidate = base;
  let n = 2;
  const conflict = (name: string) =>
    pads.some(
      (p, i) =>
        i !== ignoreIdx &&
        p?.sample?.sourceId !== sourceId && // sharing is allowed; collisions aren't
        p?.sample?.name.toLowerCase() === name.toLowerCase(),
    );
  while (conflict(candidate)) {
    candidate = `${base}-${n++}`;
  }
  return candidate;
}

// Stable identifier for "this pad uses sample X" — sourceId is preferred
// (set when the sample came from a group pool or was copied between banks),
// otherwise falls back to the sanitized name. Used for the duplicate indicator.
export function padSampleKey(p: PadState): string {
  if (!p.sample) return "";
  if (p.sample.sourceId) return `src:${p.sample.sourceId}`;
  return `name:${p.sample.name.toLowerCase()}`;
}

function dedupeByName(sources: SampleSource[]): SampleSource[] {
  const seen = new Set<string>();
  const out: SampleSource[] = [];
  for (const s of sources) {
    const key = s.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}
