import { create } from 'zustand';
import {
  remoteConfigSchema,
  registryImportSchema,
  seedRemotes,
  type RemoteConfig,
} from '@modulemesh/contracts';
import { isRecord, readStored, writeStored } from '../lib/storage';

const STORAGE_AREA = 'registry';
const STORAGE_VERSION = 1;

function isRemoteList(value: unknown): value is RemoteConfig[] {
  if (!Array.isArray(value)) return false;
  return value.every((item) => remoteConfigSchema.safeParse(item).success);
}

export function loadRegistry(): RemoteConfig[] {
  return readStored({
    area: STORAGE_AREA,
    version: STORAGE_VERSION,
    fallback: () => structuredClone(seedRemotes),
    validate: isRemoteList,
  });
}

export type ImportResult =
  { ok: true; remotes: RemoteConfig[]; count: number } | { ok: false; error: string };

/**
 * Parse an imported registry document. The input is treated as data only: it is validated
 * by Zod, capped at 20 remotes, and every entry URL must be http(s). Imported remotes are
 * never marked trusted automatically.
 */
export function parseRegistryImport(text: string): ImportResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON.' };
  }
  if (!isRecord(json) || !('version' in json) || !('remotes' in json)) {
    return { ok: false, error: 'Expected an object with "version": 1 and a "remotes" array.' };
  }
  const parsed = registryImportSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.length ? ` (at ${issue.path.join('.')})` : '';
    return { ok: false, error: `${issue?.message ?? 'Invalid registry document'}${path}` };
  }
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const remote of parsed.data.remotes) {
    if (ids.has(remote.id)) return { ok: false, error: `Duplicate remote id "${remote.id}".` };
    if (names.has(remote.name))
      return { ok: false, error: `Duplicate federation name "${remote.name}".` };
    ids.add(remote.id);
    names.add(remote.name);
  }
  // Imported remotes must go through the trust acknowledgement again.
  return {
    ok: true,
    remotes: parsed.data.remotes.map((remote) => ({ ...remote, trusted: false })),
    count: parsed.data.remotes.length,
  };
}

export function exportRegistry(remotes: RemoteConfig[]): string {
  return JSON.stringify({ version: 1, remotes }, null, 2);
}

export type SaveResult = { ok: true } | { ok: false; errors: Record<string, string> };

interface RegistryStore {
  remotes: RemoteConfig[];
  addRemote: (remote: RemoteConfig) => SaveResult;
  updateRemote: (id: string, remote: RemoteConfig) => SaveResult;
  removeRemote: (id: string) => void;
  setEnabled: (id: string, enabled: boolean) => void;
  replaceAll: (remotes: RemoteConfig[]) => void;
  resetDemo: () => void;
}

function persist(remotes: RemoteConfig[]): void {
  writeStored(STORAGE_AREA, STORAGE_VERSION, remotes);
}

/** Flatten Zod issues into field -> message for the registry form. */
export function validateRemoteForForm(remote: RemoteConfig): SaveResult {
  const parsed = remoteConfigSchema.safeParse(remote);
  if (parsed.success) return { ok: true };
  const errors: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

export const useRegistryStore = create<RegistryStore>((set, get) => ({
  remotes: loadRegistry(),

  addRemote(remote) {
    const state = get();
    if (state.remotes.some((item) => item.id === remote.id)) {
      return { ok: false, errors: { id: `A remote with id "${remote.id}" already exists.` } };
    }
    if (state.remotes.some((item) => item.name === remote.name)) {
      return { ok: false, errors: { name: `Federation name "${remote.name}" is already in use.` } };
    }
    const validation = validateRemoteForForm(remote);
    if (!validation.ok) return validation;
    const next = [...state.remotes, remote];
    set({ remotes: next });
    persist(next);
    return { ok: true };
  },

  updateRemote(id, remote) {
    const state = get();
    if (state.remotes.some((item) => item.id !== id && item.id === remote.id)) {
      return { ok: false, errors: { id: `A remote with id "${remote.id}" already exists.` } };
    }
    if (state.remotes.some((item) => item.id !== id && item.name === remote.name)) {
      return { ok: false, errors: { name: `Federation name "${remote.name}" is already in use.` } };
    }
    const validation = validateRemoteForForm(remote);
    if (!validation.ok) return validation;
    const next = state.remotes.map((item) => (item.id === id ? remote : item));
    set({ remotes: next });
    persist(next);
    return { ok: true };
  },

  removeRemote(id) {
    const next = get().remotes.filter((item) => item.id !== id);
    set({ remotes: next });
    persist(next);
  },

  setEnabled(id, enabled) {
    const next = get().remotes.map((item) => (item.id === id ? { ...item, enabled } : item));
    set({ remotes: next });
    persist(next);
  },

  replaceAll(remotes) {
    set({ remotes });
    persist(remotes);
  },

  resetDemo() {
    const next = structuredClone(seedRemotes);
    set({ remotes: next });
    persist(next);
  },
}));
