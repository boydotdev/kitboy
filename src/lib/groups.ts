import type { Group, PadSample, PadState, SampleSource } from "./types";

let idCounter = 0;
export function makeId(prefix = "id"): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

// Pick a random sample from a group's pool.
// Preference order:
//   1. Samples that aren't on any other pad yet AND aren't the current one.
//   2. Samples that aren't the current one (any, even if claimed elsewhere).
//   3. Anything in the pool (e.g. single-sample pool — must return something).
// This makes "shuffle" feel like dealing out the pool rather than spinning
// the same few faces.
export function pickShuffleSample(
  group: Group,
  currentSourceId: string | undefined,
  claimedSourceIds: Set<string> = new Set(),
): SampleSource | null {
  const pool = group.samplePool;
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0];

  const unclaimedNotCurrent = pool.filter(
    (s) => s.id !== currentSourceId && !claimedSourceIds.has(s.id),
  );
  if (unclaimedNotCurrent.length > 0) {
    return unclaimedNotCurrent[
      Math.floor(Math.random() * unclaimedNotCurrent.length)
    ];
  }

  const notCurrent = pool.filter((s) => s.id !== currentSourceId);
  if (notCurrent.length > 0) {
    return notCurrent[Math.floor(Math.random() * notCurrent.length)];
  }

  return pool[Math.floor(Math.random() * pool.length)];
}

// Build a PadSample from a SampleSource. We copy the underlying buffer/bytes
// references — they're immutable once decoded, so sharing is safe.
export function sampleSourceToPadSample(source: SampleSource): PadSample {
  return {
    originalName: source.name,
    name: source.name,
    bytes: source.bytes,
    buffer: source.buffer,
    sampleFrames: source.sampleFrames,
    sourceId: source.id,
  };
}

// "Loaded" = has either a sample or some metadata that makes it non-trivial
// to discard (group, non-default color, tuning, etc.). Used to keep paint-mode
// changes from creating phantom pads that nobody asked for.
export function isPadTrivial(pad: PadState | null): boolean {
  if (!pad) return true;
  if (pad.sample) return false;
  if (pad.groupId) return false;
  if (pad.locked) return false;
  if (pad.settings.color !== 0) return false;
  if (pad.settings.tuneCoarse !== 0 || pad.settings.tuneFine !== 0) return false;
  return true;
}

// Default palette for new groups, cycled in order so a new group gets a
// distinct color without forcing the user to pick one.
const GROUP_COLORS = [
  0xee2208, 0x33cccc, 0xeeee00, 0x9933cc,
  0x33cc33, 0xee7700, 0x3377ee, 0xee33aa,
];

export function nextGroupColor(existingGroups: Group[]): number {
  const used = new Set(existingGroups.map((g) => g.color));
  for (const c of GROUP_COLORS) if (!used.has(c)) return c;
  return GROUP_COLORS[existingGroups.length % GROUP_COLORS.length];
}

// Heal pad state from older sessions where group assignment didn't propagate
// to pad color. Any pad that's in a group but has settings.color === 0 picks
// up its group's color. No-op for pads with an explicit color or no group.
// Returns the same array reference when nothing changed so React skips a
// pointless re-render.
export function repairPadColors(
  pads: (PadState | null)[],
  groups: Group[],
): (PadState | null)[] {
  const groupById = new Map(groups.map((g) => [g.id, g]));
  let changed = false;
  const next = pads.map((p) => {
    if (!p?.groupId) return p;
    if (p.settings.color !== 0) return p;
    const group = groupById.get(p.groupId);
    if (!group || group.color === 0) return p;
    changed = true;
    return { ...p, settings: { ...p.settings, color: group.color } };
  });
  return changed ? next : pads;
}
