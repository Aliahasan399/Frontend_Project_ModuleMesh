import { create } from 'zustand';
import {
  eventBus,
  type EventType,
  type ModuleMeshEvent,
  type EventValidationFailure,
} from '@modulemesh/event-contracts';
import { readStored, writeStored, isRecord } from '../lib/storage';

const STORAGE_AREA = 'events';
const STORAGE_VERSION = 1;
const MAX_STORED = 120;

function isEventArray(value: unknown): value is ModuleMeshEvent[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      isRecord(item) &&
      typeof item.id === 'string' &&
      typeof item.type === 'string' &&
      typeof item.timestamp === 'string' &&
      isRecord(item.payload),
  );
}

interface EventStoreState {
  history: ModuleMeshEvent[];
  failures: EventValidationFailure[];
  /** Publish a validated event, record the result and return it. Throws on invalid input. */
  publish: (input: unknown) => ModuleMeshEvent;
  /** Publish without throwing; invalid events are recorded as contract failures. */
  tryPublish: (input: unknown) => ModuleMeshEvent | null;
  replay: (id: string) => { ok: true } | { ok: false; error: string };
  clearHistory: () => void;
  dismissFailure: (index: number) => void;
  addFailure: (failure: EventValidationFailure) => void;
  reset: () => void;
}

function persistHistory(history: ModuleMeshEvent[]): void {
  writeStored(STORAGE_AREA, STORAGE_VERSION, history.slice(0, MAX_STORED));
}

const initialHistory = readStored({
  area: STORAGE_AREA,
  version: STORAGE_VERSION,
  fallback: () => [] as ModuleMeshEvent[],
  validate: isEventArray,
});
eventBus.restore(initialHistory);

export const useEventStore = create<EventStoreState>((set, get) => ({
  history: initialHistory,
  failures: [],

  publish(input) {
    const event = eventBus.publish(input);
    const history = eventBus.getHistory();
    set({ history });
    persistHistory(history);
    return event;
  },

  tryPublish(input) {
    const event = eventBus.tryPublish(input);
    const history = eventBus.getHistory();
    set({ history });
    persistHistory(history);
    return event;
  },

  replay(id) {
    try {
      eventBus.replay(id);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Replay failed.' };
    }
    const history = eventBus.getHistory();
    set({ history });
    persistHistory(history);
    return { ok: true };
  },

  clearHistory() {
    eventBus.clear();
    set({ history: [] });
    persistHistory([]);
  },

  dismissFailure(index) {
    set({ failures: get().failures.filter((_, current) => current !== index) });
  },

  addFailure(failure) {
    set({ failures: [failure, ...get().failures].slice(0, 50) });
  },

  reset() {
    eventBus.clear();
    set({ history: [], failures: [] });
    persistHistory([]);
  },
}));

/**
 * Called once from the host entry. The event store is the only subscriber that needs to
 * observe every event for history; applications subscribe to the bus directly through
 * the props the host passes them. Keeping the subscription here (rather than in a React
 * effect) means events published before React mounts are not lost.
 */
export function connectEventBus(): () => void {
  const unsubscribe = eventBus.subscribe(() => {
    const history = eventBus.getHistory();
    useEventStore.setState({ history });
    persistHistory(history);
  });
  const unsubscribeFailures = eventBus.subscribeToFailures((failure) => {
    useEventStore.getState().addFailure(failure);
  });
  return () => {
    unsubscribe();
    unsubscribeFailures();
  };
}

/** Typed helper used by the Playground's event composer. */
export function describeEventType(type: EventType): string {
  return type;
}

/**
 * Convenience: subscribe from React to events of a given type (or all). Returns cleanup.
 * Used by the overview's activity feed and the representatives in the event inspector.
 */
export function subscribeToEvents(
  handler: (event: ModuleMeshEvent) => void,
  filter?: (event: ModuleMeshEvent) => boolean,
): () => void {
  return eventBus.subscribe((event) => {
    if (!filter || filter(event)) handler(event);
  });
}
