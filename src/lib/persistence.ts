// IndexedDB-backed snapshot of the live kit state. Survives page reloads
// (including across version deploys). One record holds the entire kit; we
// strip the (non-serializable) AudioBuffer fields on save and re-decode the
// stored bytes on load.

import { decodeAudio } from "./audio";
import {
  DEFAULT_SEQUENCER_BPM,
  clampSequencerBpm,
  createEmptySequencerPattern,
  normalizeSequencerPattern,
  type SequencerPattern,
} from "./sequencer";
import {
  TOTAL_PADS,
  type BankIndex,
  type Group,
  type PadSample,
  type PadSettings,
  type PadState,
  type SampleSource,
} from "./types";

const DB_NAME = "mpc-kits";
const DB_VERSION = 1;
const STORE = "state";

// Multiple workspaces — each kit lives at `workspace:<id>`. An index record
// lists their metadata for the switcher dropdown without loading each kit's
// full bytes. `currentWorkspaceId` is the active one.
const WORKSPACE_PREFIX = "workspace:";
const WORKSPACE_INDEX_KEY = "workspaceIndex";
const CURRENT_WORKSPACE_KEY = "currentWorkspaceId";
// Legacy single-kit key from before workspaces; migrated on first load.
const LEGACY_KEY = "currentKit";

// Bump this if the snapshot shape changes incompatibly. On load we discard
// snapshots from an older version rather than silently misreading them.
const SCHEMA_VERSION = 1;

export interface WorkspaceMeta {
  id: string;
  name: string;
  lastModified: number;
}

interface KitSnapshot {
  schemaVersion: number;
  kitName: string;
  currentBank: number;
  pads: (PadSnapshot | null)[];
  groups: GroupSnapshot[];
  // Added later; absent in older saves (treated as false on load).
  promoteEnabled?: boolean;
  // Added later; absent in older saves (treated as an empty 96 BPM pattern).
  sequencer?: SequencerPattern;
  sequencerBpm?: number;
}

interface PadSnapshot {
  sample: PadSampleSnapshot | null;
  settings: PadSettings;
  groupId: string | null;
  // Optional — absent in saves predating the lock feature; treated as unlocked.
  locked?: boolean;
}

interface PadSampleSnapshot {
  name: string;
  originalName: string;
  bytes: Uint8Array;
  sampleFrames: number;
  sourceId?: string;
}

interface GroupSnapshot {
  id: string;
  name: string;
  color: number;
  samplePool: SourceSnapshot[];
}

interface SourceSnapshot {
  id: string;
  name: string;
  bytes: Uint8Array;
  sampleFrames: number;
}

// ---------- IDB helpers ----------

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
  });
  return dbPromise;
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(key);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result as T | undefined);
  });
}

async function idbPut(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ---------- Save ----------

export interface SaveInput {
  kitName: string;
  currentBank: BankIndex;
  pads: (PadState | null)[];
  groups: Group[];
  promoteEnabled: boolean;
  sequencer: SequencerPattern;
  sequencerBpm: number;
}

function buildSnapshot(input: SaveInput): KitSnapshot {
  return {
    schemaVersion: SCHEMA_VERSION,
    kitName: input.kitName,
    currentBank: input.currentBank,
    pads: input.pads.map(padToSnapshot),
    groups: input.groups.map(groupToSnapshot),
    promoteEnabled: input.promoteEnabled,
    sequencer: input.sequencer,
    sequencerBpm: clampSequencerBpm(input.sequencerBpm),
  };
}

export async function saveWorkspace(
  id: string,
  input: SaveInput,
): Promise<void> {
  await idbPut(WORKSPACE_PREFIX + id, buildSnapshot(input));
  // Update the index so the switcher sees the new name/timestamp.
  const existing = await listWorkspaces();
  const meta: WorkspaceMeta = { id, name: input.kitName, lastModified: Date.now() };
  const next = existing.filter((w) => w.id !== id);
  next.push(meta);
  next.sort((a, b) => b.lastModified - a.lastModified);
  await idbPut(WORKSPACE_INDEX_KEY, next);
}

export async function listWorkspaces(): Promise<WorkspaceMeta[]> {
  try {
    const list = await idbGet<WorkspaceMeta[]>(WORKSPACE_INDEX_KEY);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function getCurrentWorkspaceId(): Promise<string | null> {
  try {
    const id = await idbGet<string>(CURRENT_WORKSPACE_KEY);
    return id ?? null;
  } catch {
    return null;
  }
}

export async function setCurrentWorkspaceId(id: string): Promise<void> {
  await idbPut(CURRENT_WORKSPACE_KEY, id);
}

export async function deleteWorkspace(id: string): Promise<void> {
  await idbDelete(WORKSPACE_PREFIX + id);
  const list = await listWorkspaces();
  await idbPut(
    WORKSPACE_INDEX_KEY,
    list.filter((w) => w.id !== id),
  );
}

// One-shot migration: if a kit was saved under the legacy single-kit key
// (everyone running before workspaces shipped), promote it to the first
// workspace and adopt that as current. No-op if there's nothing legacy.
async function migrateLegacyKit(): Promise<string | null> {
  let legacy: KitSnapshot | undefined;
  try {
    legacy = await idbGet<KitSnapshot>(LEGACY_KEY);
  } catch {
    return null;
  }
  if (!legacy) return null;
  const id = `ws-${Date.now().toString(36)}`;
  await idbPut(WORKSPACE_PREFIX + id, legacy);
  await idbPut(WORKSPACE_INDEX_KEY, [
    { id, name: legacy.kitName, lastModified: Date.now() },
  ]);
  await idbPut(CURRENT_WORKSPACE_KEY, id);
  await idbDelete(LEGACY_KEY);
  return id;
}

function padToSnapshot(p: PadState | null): PadSnapshot | null {
  if (!p) return null;
  return {
    sample: p.sample
      ? {
          name: p.sample.name,
          originalName: p.sample.originalName,
          bytes: p.sample.bytes,
          sampleFrames: p.sample.sampleFrames,
          sourceId: p.sample.sourceId,
        }
      : null,
    settings: p.settings,
    groupId: p.groupId,
    locked: p.locked ? true : undefined,
  };
}

function groupToSnapshot(g: Group): GroupSnapshot {
  return {
    id: g.id,
    name: g.name,
    color: g.color,
    samplePool: g.samplePool.map((s) => ({
      id: s.id,
      name: s.name,
      bytes: s.bytes,
      sampleFrames: s.sampleFrames,
    })),
  };
}

// ---------- Load ----------

export interface RestoredKit {
  kitName: string;
  currentBank: BankIndex;
  pads: (PadState | null)[];
  groups: Group[];
  promoteEnabled: boolean;
  sequencer: SequencerPattern;
  sequencerBpm: number;
}

export async function loadWorkspace(
  id: string,
  ctx: BaseAudioContext,
): Promise<RestoredKit | null> {
  let snapshot: KitSnapshot | undefined;
  try {
    snapshot = await idbGet<KitSnapshot>(WORKSPACE_PREFIX + id);
  } catch {
    return null;
  }
  if (!snapshot) return null;
  if (snapshot.schemaVersion !== SCHEMA_VERSION) {
    return null;
  }

  // Cache decoded buffers by their stable id (sourceId from a pool entry, or
  // a derived key for hand-dropped pad samples). Two pads sharing a pool
  // source end up with the same AudioBuffer reference — same as in-session.
  const cache = new Map<string, AudioBuffer>();
  const decodeBytes = async (
    bytes: Uint8Array,
    cacheKey: string,
  ): Promise<AudioBuffer> => {
    const cached = cache.get(cacheKey);
    if (cached) return cached;
    // Slice gives a fresh ArrayBuffer in case the Uint8Array was a view.
    const ab = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    );
    const buffer = await decodeAudio(ab as ArrayBuffer, ctx);
    cache.set(cacheKey, buffer);
    return buffer;
  };

  // Decode pool sources first so pad samples that share a source can reuse
  // the cached buffer via sourceId.
  const groups: Group[] = await Promise.all(
    snapshot.groups.map(async (g) => ({
      id: g.id,
      name: g.name,
      color: g.color,
      samplePool: await Promise.all(
        g.samplePool.map(async (s) => {
          const buffer = await decodeBytes(s.bytes, s.id);
          return {
            id: s.id,
            name: s.name,
            bytes: s.bytes,
            sampleFrames: s.sampleFrames,
            buffer,
          } as SampleSource;
        }),
      ),
    })),
  );

  const pads: (PadState | null)[] = await Promise.all(
    (snapshot.pads.length === TOTAL_PADS
      ? snapshot.pads
      : [
          ...snapshot.pads,
          ...new Array(TOTAL_PADS - snapshot.pads.length).fill(null),
        ]
    )
      .slice(0, TOTAL_PADS)
      .map(async (p) => {
        if (!p) return null;
        let sample: PadSample | null = null;
        if (p.sample) {
          const key =
            p.sample.sourceId ??
            `pad:${p.sample.name}:${p.sample.sampleFrames}`;
          const buffer = await decodeBytes(p.sample.bytes, key);
          sample = {
            name: p.sample.name,
            originalName: p.sample.originalName,
            bytes: p.sample.bytes,
            sampleFrames: p.sample.sampleFrames,
            sourceId: p.sample.sourceId,
            buffer,
          };
        }
        return {
          sample,
          settings: p.settings,
          groupId: p.groupId,
          ...(p.locked ? { locked: true } : {}),
        };
      }),
  );

  return {
    kitName: snapshot.kitName,
    currentBank: clampBank(snapshot.currentBank),
    pads,
    groups,
    promoteEnabled: snapshot.promoteEnabled ?? false,
    sequencer: snapshot.sequencer
      ? normalizeSequencerPattern(snapshot.sequencer)
      : createEmptySequencerPattern(),
    sequencerBpm: snapshot.sequencerBpm === undefined
      ? DEFAULT_SEQUENCER_BPM
      : clampSequencerBpm(snapshot.sequencerBpm),
  };
}

// Bootstrap on app mount. Handles the one-time migration from the legacy
// single-kit key, then returns the metadata we need to render the switcher
// and decide which workspace to restore. Creates a fresh workspace if the
// user has nothing saved yet so the rest of the app doesn't have to special-
// case the empty state.
export interface BootstrapResult {
  workspaces: WorkspaceMeta[];
  currentId: string;
  isNew: boolean; // true when we just minted a workspace (nothing to restore)
}

export async function bootstrapWorkspaces(): Promise<BootstrapResult> {
  await migrateLegacyKit();
  let workspaces = await listWorkspaces();
  let currentId = await getCurrentWorkspaceId();

  // Validate current — it might point at a deleted workspace.
  if (currentId && !workspaces.some((w) => w.id === currentId)) {
    currentId = null;
  }
  if (!currentId && workspaces.length > 0) {
    currentId = workspaces[0].id;
    await setCurrentWorkspaceId(currentId);
  }

  // First-run: no workspaces exist. Mint one so the app has a stable home.
  if (!currentId) {
    currentId = `ws-${Date.now().toString(36)}`;
    await setCurrentWorkspaceId(currentId);
    const meta: WorkspaceMeta = {
      id: currentId,
      name: "My Kit",
      lastModified: Date.now(),
    };
    await idbPut(WORKSPACE_INDEX_KEY, [meta]);
    workspaces = [meta];
    return { workspaces, currentId, isNew: true };
  }

  return { workspaces, currentId, isNew: false };
}

// Create a fresh empty workspace. Caller is responsible for clearing
// in-memory state and saving the new (empty) snapshot.
export async function createWorkspace(name: string): Promise<WorkspaceMeta> {
  const id = `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const meta: WorkspaceMeta = { id, name, lastModified: Date.now() };
  const list = await listWorkspaces();
  await idbPut(WORKSPACE_INDEX_KEY, [meta, ...list]);
  await idbPut(CURRENT_WORKSPACE_KEY, id);
  return meta;
}

function clampBank(n: number): BankIndex {
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(0, Math.min(7, Math.floor(n)));
  return clamped as BankIndex;
}
