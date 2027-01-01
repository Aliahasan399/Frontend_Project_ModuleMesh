import { create } from 'zustand';
import type { RuntimeScenario } from '@modulemesh/contracts';

/**
 * Playground scenarios, keyed by remote id.
 *
 * Scenarios are host-side load options passed to the federation manager, never URL
 * rewrites. `none` performs the real Module Federation load. Keeping them in a separate
 * store means the Runtime Playground can arm a failure for the routing page as well,
 * and the UI can always tell simulated failures from real ones (`error.simulated`).
 */
interface ScenarioStore {
  scenarios: Record<string, RuntimeScenario>;
  setScenario: (remoteId: string, scenario: RuntimeScenario) => void;
  clearScenario: (remoteId: string) => void;
  clearAll: () => void;
}

export const useScenarioStore = create<ScenarioStore>((set, get) => ({
  scenarios: {},
  setScenario(remoteId, scenario) {
    set({ scenarios: { ...get().scenarios, [remoteId]: scenario } });
  },
  clearScenario(remoteId) {
    const next = { ...get().scenarios };
    delete next[remoteId];
    set({ scenarios: next });
  },
  clearAll() {
    set({ scenarios: {} });
  },
}));
