/**
 * Versioned, namespaced browser storage.
 *
 * Every persisted payload carries `{ version, data }` under an `mm:<area>:v<version>` key.
 * Reads validate the version and shape; anything unexpected is treated as absent rather
 * than crashing the app. LocalStorage can throw (private mode, quota, disabled storage),
 * so every access is guarded.
 */

export interface StorageEnvelope<T> {
  version: number;
  data: T;
}

export interface StorageOptions<T> {
  area: string;
  version: number;
  fallback: () => T;
  validate: (value: unknown) => value is T;
  /** Optional migration from an older payload shape. */
  migrate?: (oldVersion: number, data: unknown) => T | null;
}

export function storageKey(area: string, version: number): string {
  return `mm:${area}:v${version}`;
}

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage is unavailable; nothing to remove.
  }
}

export function readStored<T>(options: StorageOptions<T>): T {
  const key = storageKey(options.area, options.version);
  const raw = safeGet(key);
  if (!raw) return options.fallback();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'version' in parsed &&
      'data' in parsed
    ) {
      const envelope = parsed as StorageEnvelope<unknown>;
      if (envelope.version === options.version && options.validate(envelope.data)) {
        return envelope.data;
      }
      if (options.migrate && envelope.version < options.version) {
        const migrated = options.migrate(envelope.version, envelope.data);
        if (migrated && options.validate(migrated)) {
          writeStored(options.area, options.version, migrated);
          return migrated;
        }
      }
    }
  } catch {
    // Corrupt JSON — fall through to the deterministic fallback.
  }
  return options.fallback();
}

export function writeStored<T>(area: string, version: number, data: T): boolean {
  return safeSet(storageKey(area, version), JSON.stringify({ version, data } satisfies StorageEnvelope<T>));
}

export function removeStored(area: string, version: number): void {
  safeRemove(storageKey(area, version));
}

/** Remove every key ModuleMesh owns. Used by "Reset demo environment". */
export function clearAllModuleMeshStorage(): void {
  try {
    const keys: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key && key.startsWith('mm:')) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // Storage unavailable — nothing to clear.
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
