export type PlatformKind = "web" | "tauri" | "capacitor";

export interface NativeSaveStore {
  load(): Promise<string | null>;
  save(text: string): Promise<boolean>;
}

export interface PlatformLifecycle {
  onSuspend(fn: () => void): () => void;
  onResume(fn: () => void): () => void;
}

export interface PlatformBridge {
  kind: PlatformKind;
  nativeStore: NativeSaveStore | null;
  lifecycle: PlatformLifecycle;
}

interface EventTargetLike {
  addEventListener?(type: string, listener: (event?: { persisted?: boolean }) => void): void;
  removeEventListener?(type: string, listener: (event?: { persisted?: boolean }) => void): void;
}

interface DocumentLike extends EventTargetLike {
  hidden?: boolean;
}

interface TauriInternalsLike {
  invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}

interface CapacitorFilesystemLike {
  readFile?: (options: {
    path: string;
    directory: string;
    encoding: string;
  }) => Promise<{ data?: unknown }>;
  writeFile?: (options: {
    path: string;
    data: string;
    directory: string;
    encoding: string;
  }) => Promise<unknown>;
}

interface CapacitorListenerHandle {
  remove?: () => unknown;
}

interface CapacitorAppLike {
  addListener?: (
    eventName: string,
    listener: (state: { isActive?: boolean }) => void,
  ) => Promise<CapacitorListenerHandle> | CapacitorListenerHandle | (() => void) | void;
}

interface CapacitorPluginsLike {
  Filesystem?: CapacitorFilesystemLike;
  App?: CapacitorAppLike;
}

interface WindowLike extends EventTargetLike {
  document?: DocumentLike;
  __TAURI_INTERNALS__?: TauriInternalsLike;
  Capacitor?: {
    Plugins?: CapacitorPluginsLike;
  };
}

const SAVE_FILE = "levain-save.json";
const BACKUP_FILE = "levain-save.bak.json";
const DATA_DIR = "DATA";
const UTF8 = "utf8";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isThenable(value: unknown): value is PromiseLike<CapacitorListenerHandle | undefined> {
  return isRecord(value) && typeof value.then === "function";
}

function createLifecycle(winObj: WindowLike | undefined, app?: CapacitorAppLike): PlatformLifecycle {
  const doc = winObj?.document ?? (typeof document !== "undefined" ? (document as DocumentLike) : undefined);
  const register = app?.addListener;
  const addAppListener = typeof register === "function" ? register : null;

  const suspendListeners = new Set<() => void>();
  const resumeListeners = new Set<() => void>();
  let suspended = false;
  let attached = false;
  let removeAppHandle: (() => void) | null = null;

  const triggerSuspend = () => {
    if (suspended) return;
    suspended = true;
    for (const fn of suspendListeners) fn();
  };

  const triggerResume = () => {
    if (!suspended) return;
    suspended = false;
    for (const fn of resumeListeners) fn();
  };

  const onVisibility = () => {
    if (doc?.hidden) triggerSuspend();
    else triggerResume();
  };
  const onPageHide = () => {
    triggerSuspend();
  };
  const onPageShow = (event?: { persisted?: boolean }) => {
    if (event?.persisted) triggerResume();
  };

  function ensureAttached() {
    if (attached) return;
    attached = true;
    doc?.addEventListener?.("visibilitychange", onVisibility);
    winObj?.addEventListener?.("pagehide", onPageHide);
    winObj?.addEventListener?.("pageshow", onPageShow);

    if (addAppListener) {
      try {
        const result = addAppListener.call(app, "appStateChange", state => {
          if (!attached) return;
          if (state?.isActive) triggerResume();
          else triggerSuspend();
        });

        if (typeof result === "function") {
          removeAppHandle = result;
        } else if (isThenable(result)) {
          void Promise.resolve(result).then(resolved => {
            const remove = resolved?.remove;
            if (typeof remove !== "function") return;
            if (!attached) {
              void Promise.resolve(remove.call(resolved)).catch(() => undefined);
            } else {
              removeAppHandle = () => {
                void Promise.resolve(remove.call(resolved)).catch(() => undefined);
              };
            }
          }).catch(() => undefined);
        } else if (isRecord(result) && typeof result.remove === "function") {
          const handle = result as CapacitorListenerHandle;
          removeAppHandle = () => {
            void Promise.resolve(handle.remove?.call(handle)).catch(() => undefined);
          };
        }
      } catch {
        // Ignore native listener registration errors; web lifecycle remains active.
      }
    }
  }

  function detachIfEmpty() {
    if (!attached || suspendListeners.size > 0 || resumeListeners.size > 0) return;
    attached = false;
    suspended = false;
    doc?.removeEventListener?.("visibilitychange", onVisibility);
    winObj?.removeEventListener?.("pagehide", onPageHide);
    winObj?.removeEventListener?.("pageshow", onPageShow);
    try {
      removeAppHandle?.();
    } catch {
      // Ignore listener cleanup errors during teardown.
    }
    removeAppHandle = null;
  }

  return {
    onSuspend(fn: () => void) {
      suspendListeners.add(fn);
      ensureAttached();
      return () => {
        suspendListeners.delete(fn);
        detachIfEmpty();
      };
    },
    onResume(fn: () => void) {
      resumeListeners.add(fn);
      ensureAttached();
      return () => {
        resumeListeners.delete(fn);
        detachIfEmpty();
      };
    },
  };
}

function createTauriStore(
  invoke: NonNullable<TauriInternalsLike["invoke"]>,
  target: TauriInternalsLike,
): NativeSaveStore {
  return {
    async load() {
      try {
        const result = await invoke.call(target, "load_save");
        return typeof result === "string" && result.length > 0 ? result : null;
      } catch {
        return null;
      }
    },
    async save(text: string) {
      try {
        await invoke.call(target, "write_save", { payload: text });
        return true;
      } catch {
        return false;
      }
    },
  };
}

function isValidJson(raw: string): boolean {
  try {
    JSON.parse(raw);
    return true;
  } catch {
    return false;
  }
}

function createCapacitorStore(fs: CapacitorFilesystemLike): NativeSaveStore | null {
  const readFile = fs.readFile;
  const writeFile = fs.writeFile;
  if (typeof readFile !== "function" || typeof writeFile !== "function") return null;
  let writeChain: Promise<void> = Promise.resolve();

  async function read(path: string): Promise<string | null> {
    try {
      const result = await readFile!.call(fs, {
        path,
        directory: DATA_DIR,
        encoding: UTF8,
      });
      return typeof result?.data === "string" && result.data.length > 0 ? result.data : null;
    } catch {
      return null;
    }
  }

  return {
    async load() {
      const primary = await read(SAVE_FILE);
      if (primary !== null && isValidJson(primary)) return primary;
      const backup = await read(BACKUP_FILE);
      return backup !== null && isValidJson(backup) ? backup : null;
    },
    save(text: string) {
      const run = writeChain.then(async () => {
        try {
          const prior = await read(SAVE_FILE);
          if (prior !== null && isValidJson(prior)) {
            await writeFile!.call(fs, {
              path: BACKUP_FILE,
              data: prior,
              directory: DATA_DIR,
              encoding: UTF8,
            });
          }
          await writeFile!.call(fs, {
            path: SAVE_FILE,
            data: text,
            directory: DATA_DIR,
            encoding: UTF8,
          });
          return true;
        } catch {
          return false;
        }
      });
      writeChain = run.then(() => undefined, () => undefined);
      return run;
    },
  };
}

export function detectPlatform(win: unknown = typeof window !== "undefined" ? window : undefined): PlatformBridge {
  const winObj = isRecord(win) ? (win as WindowLike) : undefined;
  const tauri = isRecord(winObj?.__TAURI_INTERNALS__) ? (winObj.__TAURI_INTERNALS__ as TauriInternalsLike) : undefined;
  if (tauri && typeof tauri.invoke === "function") {
    return {
      kind: "tauri",
      nativeStore: createTauriStore(tauri.invoke, tauri),
      lifecycle: createLifecycle(winObj),
    };
  }

  const plugins = isRecord(winObj?.Capacitor?.Plugins) ? (winObj.Capacitor.Plugins as CapacitorPluginsLike) : undefined;
  if (plugins) {
    const fs = isRecord(plugins.Filesystem) ? (plugins.Filesystem as CapacitorFilesystemLike) : undefined;
    const app = isRecord(plugins.App) ? (plugins.App as CapacitorAppLike) : undefined;
    return {
      kind: "capacitor",
      nativeStore: fs ? createCapacitorStore(fs) : null,
      lifecycle: createLifecycle(winObj, app),
    };
  }

  return {
    kind: "web",
    nativeStore: null,
    lifecycle: createLifecycle(winObj),
  };
}
