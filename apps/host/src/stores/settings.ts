import { create } from 'zustand';
import { readStored, writeStored, isRecord } from '../lib/storage';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

export interface SettingsState {
  theme: ThemePreference;
  sidebarCollapsed: boolean;
  reducedMotion: boolean;
  denseTables: boolean;
  confirmDestructive: boolean;
  showSimulatedDataLabels: boolean;
}

export const defaultSettings: SettingsState = {
  theme: 'dark',
  sidebarCollapsed: false,
  reducedMotion: false,
  denseTables: false,
  confirmDestructive: true,
  showSimulatedDataLabels: true,
};

const STORAGE_AREA = 'settings';
const STORAGE_VERSION = 1;

function isSettingsState(value: unknown): value is SettingsState {
  if (!isRecord(value)) return false;
  return (
    (value.theme === 'dark' || value.theme === 'light' || value.theme === 'system') &&
    typeof value.sidebarCollapsed === 'boolean' &&
    typeof value.reducedMotion === 'boolean' &&
    typeof value.denseTables === 'boolean' &&
    typeof value.confirmDestructive === 'boolean' &&
    typeof value.showSimulatedDataLabels === 'boolean'
  );
}

export function loadSettings(): SettingsState {
  return readStored({
    area: STORAGE_AREA,
    version: STORAGE_VERSION,
    fallback: () => ({ ...defaultSettings }),
    validate: isSettingsState,
  });
}

export function resolveTheme(theme: ThemePreference): ResolvedTheme {
  if (theme !== 'system') return theme;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

export function applyTheme(theme: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(theme);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
  }
  return resolved;
}

interface SettingsStore extends SettingsState {
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  update: (patch: Partial<Omit<SettingsState, 'theme' | 'sidebarCollapsed'>>) => void;
  reset: () => void;
}

const initial = loadSettings();

export const useSettingsStore = create<SettingsStore>((set, get) => {
  const persist = (): void => {
    const state = get();
    writeStored(STORAGE_AREA, STORAGE_VERSION, {
      theme: state.theme,
      sidebarCollapsed: state.sidebarCollapsed,
      reducedMotion: state.reducedMotion,
      denseTables: state.denseTables,
      confirmDestructive: state.confirmDestructive,
      showSimulatedDataLabels: state.showSimulatedDataLabels,
    } satisfies SettingsState);
  };

  return {
    ...initial,
    resolvedTheme: resolveTheme(initial.theme),

    setTheme(theme) {
      const resolved = applyTheme(theme);
      set({ theme, resolvedTheme: resolved });
      persist();
    },

    toggleSidebar() {
      set({ sidebarCollapsed: !get().sidebarCollapsed });
      persist();
    },

    setSidebarCollapsed(collapsed) {
      set({ sidebarCollapsed: collapsed });
      persist();
    },

    update(patch) {
      set(patch);
      persist();
    },

    reset() {
      const resolved = applyTheme(defaultSettings.theme);
      set({ ...defaultSettings, resolvedTheme: resolved });
      persist();
    },
  };
});

/**
 * Apply the persisted theme synchronously at module import, and keep `system` theme in
 * sync with OS preference changes while the app is open.
 */
export function initThemeSync(): () => void {
  const initialTheme = useSettingsStore.getState().theme;
  applyTheme(initialTheme);
  const media = window.matchMedia('(prefers-color-scheme: light)');
  const onChange = (): void => {
    const { theme, setTheme } = useSettingsStore.getState();
    if (theme === 'system') setTheme('system');
  };
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}
