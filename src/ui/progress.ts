import { deserialise, serialise } from "../core/save";
import type { GameState } from "../core/state";
import { text } from "./text";

export const SAVE_KEY = "levain.save";
const WRITER_LOCK = "levain.writer";
const HANDOFF_MS = 2_000;

export type Access = "starting" | "writer" | "reader" | "manual";
export type ClaimWriter = (wait?: AbortSignal) => Promise<(() => void) | null>;

interface ProgressOptions {
  storage: () => Pick<Storage, "getItem" | "setItem">;
  now: () => number;
  claim?: ClaimWriter;
  requestHandoff: () => void;
  snapshot: () => GameState;
  accept: (state: GameState) => void;
  access: (mode: Access) => void;
  warning: (message: string) => void;
}

export function webLockClaim(locks: LockManager): ClaimWriter {
  return wait => new Promise((resolve, reject) => {
    const options: LockOptions = wait ? { signal: wait, mode: "exclusive" } : { ifAvailable: true, mode: "exclusive" };
    void locks.request(WRITER_LOCK, options, lock => {
      if (!lock) { resolve(null); return; }
      return new Promise<void>(release => resolve(release));
    }).catch(reject);
  });
}

export function createProgress(options: ProgressOptions) {
  let mode: Access = "starting";
  let lease: (() => void) | null = null;
  let pending: Promise<boolean> | null = null;
  let generation = 0;

  function setMode(next: Access) {
    if (mode === next) return;
    mode = next;
    options.access(mode);
  }

  function reportStorageFailure() {
    options.warning(text.storageBlocked);
  }

  function readDisk(): { ok: true; state: GameState | null } | { ok: false } {
    try {
      const saved = options.storage().getItem(SAVE_KEY);
      if (saved === null) return { ok: true, state: null };
      const parsed = deserialise(saved);
      if (parsed.ok) return parsed;
      options.warning(text.badStoredSave(parsed.problem));
    } catch {
      reportStorageFailure();
    }
    return { ok: false };
  }

  function relinquish() {
    const release = lease;
    lease = null;
    if (release) release();
    setMode("reader");
  }

  function save(incoming = options.snapshot(), batchReset = false): boolean {
    if (!lease) return false;
    const current = options.snapshot();
    const disk = readDisk();
    if (!disk.ok) return false;
    if (disk.state && disk.state.saveCounter > current.saveCounter) {
      relinquish();
      options.accept(disk.state);
      options.warning(text.newerStoredSave);
      return false;
    }

    const observedAt = batchReset ? current.lastSeenMs : (incoming === current ? current.lastSeenMs : options.now());
    const saved = {
      ...incoming,
      saveCounter: Math.max(current.saveCounter, incoming.saveCounter) + 1,
      lastSeenMs: Math.max(current.lastSeenMs, incoming.lastSeenMs, observedAt),
    };
    try {
      options.storage().setItem(SAVE_KEY, serialise(saved));
      options.warning("");
      if (incoming === current) {
        current.saveCounter = saved.saveCounter;
        current.lastSeenMs = saved.lastSeenMs;
      } else {
        options.accept(saved);
      }
      return true;
    } catch {
      reportStorageFailure();
      return false;
    }
  }

  function acquire(wait?: AbortSignal): Promise<boolean> {
    if (lease || mode === "manual") return Promise.resolve(true);
    if (pending) return pending;
    const claim = options.claim;
    if (!claim) {
      setMode("manual");
      return Promise.resolve(true);
    }
    const requested = generation;
    pending = (async () => {
      try {
        const release = await claim(wait);
        if (requested !== generation) {
          if (release) release();
          return false;
        }
        lease = release;
        const disk = readDisk();
        if (disk.ok && disk.state) options.accept(disk.state);
        setMode(lease ? "writer" : "reader");
        return lease !== null;
      } catch {
        if (requested !== generation) return false;
        setMode(wait ? "reader" : "manual");
        return wait === undefined;
      } finally {
        pending = null;
      }
    })();
    return pending;
  }

  function takeover() {
    if (mode === "reader") options.requestHandoff();
    return acquire(AbortSignal.timeout(HANDOFF_MS));
  }

  return {
    start: () => acquire(),
    canPlay: () => mode === "writer" || mode === "manual",
    save: () => save(),
    commitBake(incoming: GameState) {
      if (mode === "manual") { options.accept(incoming); return true; }
      return save(incoming, true);
    },
    takeover,
    async importProgress(incoming: GameState) {
      if (!await takeover()) return false;
      if (mode === "manual") {
        options.accept({ ...incoming, lastSeenMs: Math.max(options.snapshot().lastSeenMs, incoming.lastSeenMs, options.now()) });
        return true;
      }
      return save(incoming);
    },
    receiveHandoff() {
      if (lease && save()) relinquish();
    },
    diskChanged() {
      if (mode !== "reader") return;
      const disk = readDisk();
      if (disk.ok && disk.state) options.accept(disk.state);
    },
    close() {
      generation += 1;
      if (lease) save();
      relinquish();
    },
  };
}
