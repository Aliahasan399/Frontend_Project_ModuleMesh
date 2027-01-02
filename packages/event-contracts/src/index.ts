import { z } from 'zod';

/**
 * Cross-application event contracts.
 *
 * Remotes never import each other. They describe what happened with one of these
 * typed messages and the host validates + publishes it on a single bus. Payloads are
 * deliberately small identifiers rather than copies of domain objects: subscribers
 * read the current state from the owning application instead of trusting a snapshot.
 */

const id = z.string().trim().min(1).max(80);

export const eventSchemas = {
  'task.created': z.object({
    taskId: id,
    projectId: id,
    title: z.string().trim().min(1).max(160),
  }),
  'task.updated': z.object({
    taskId: id,
    status: z.enum(['backlog', 'in-progress', 'review', 'done']),
  }),
  'task.archived': z.object({ taskId: id }),
  'incident.created': z.object({
    incidentId: id,
    severity: z.enum(['low', 'medium', 'high', 'critical']),
    remoteId: id,
  }),
  'incident.status.changed': z.object({
    incidentId: id,
    status: z.enum(['open', 'investigating', 'monitoring', 'resolved']),
  }),
  'incident.resolved': z.object({ incidentId: id, resolution: z.string().trim().min(1).max(400) }),
  'remote.status.changed': z.object({
    remoteId: id,
    status: z.enum([
      'not-registered',
      'registered',
      'loading',
      'loaded',
      'failed',
      'unavailable',
      'disabled',
    ]),
  }),
  'release.selected': z.object({
    remoteId: id,
    version: z.string().min(1).max(40),
    environment: z.enum(['local', 'staging', 'production']),
  }),
  'navigation.requested': z.object({ path: z.string().startsWith('/').max(160) }),
  'experiment.event': z.object({ note: z.string().trim().min(1).max(180) }),
  'insights.exported': z.object({
    format: z.literal('csv'),
    rows: z.number().int().nonnegative(),
    range: z.enum(['7d', '30d', '90d']),
  }),
  // Deliberately small, intentionally published summaries. Applications send counts only;
  // the host never reads another application's store.
  'workspace.summary': z.object({
    active: z.number().int().nonnegative(),
    done: z.number().int().nonnegative(),
    overdue: z.number().int().nonnegative(),
  }),
  'incidents.summary': z.object({
    open: z.number().int().nonnegative(),
    critical: z.number().int().nonnegative(),
    resolved: z.number().int().nonnegative(),
  }),
  'insights.summary': z.object({
    releases: z.number().int().nonnegative(),
    avgLoadMs: z.number().nonnegative(),
  }),
} as const;

export type EventType = keyof typeof eventSchemas;
export type EventPayload<T extends EventType> = z.infer<(typeof eventSchemas)[T]>;
export type EventSource = 'host' | 'workspace' | 'incidents' | 'insights' | 'operator';
export type EventDestination = 'host' | 'all' | 'workspace' | 'incidents' | 'insights';

export interface ModuleMeshEvent<T extends EventType = EventType> {
  id: string;
  type: T;
  payload: EventPayload<T>;
  source: EventSource;
  destination: EventDestination;
  timestamp: string;
  replayed?: boolean;
}

export type EventInput<T extends EventType = EventType> = {
  type: T;
  payload: EventPayload<T>;
  source: EventSource;
  destination: EventDestination;
};

/**
 * Events that only publish read-only information and are therefore safe to replay.
 * Anything that corresponds to a state change (task.created, incident.resolved, …) is
 * excluded: replaying it would duplicate the side effect.
 */
export const REPLAYABLE_EVENTS: ReadonlySet<EventType> = new Set<EventType>([
  'experiment.event',
  'navigation.requested',
  'workspace.summary',
  'incidents.summary',
  'insights.summary',
  'insights.exported',
]);

export interface EventValidationFailure {
  input: unknown;
  reason: string;
}

type Listener = (event: ModuleMeshEvent) => void;
type FailureListener = (failure: EventValidationFailure) => void;

const MAX_HISTORY = 300;

export const eventEnvelopeSchema = z.object({
  type: z.string().min(1),
  payload: z.unknown(),
  source: z.enum(['host', 'workspace', 'incidents', 'insights', 'operator']),
  destination: z.enum(['host', 'all', 'workspace', 'incidents', 'insights']),
});

export function validateEvent(
  input: unknown,
): { ok: true; event: Omit<ModuleMeshEvent, 'id' | 'timestamp'> } | { ok: false; reason: string } {
  const envelope = eventEnvelopeSchema.safeParse(input);
  if (!envelope.success) {
    return {
      ok: false,
      reason: envelope.error.issues[0]?.message ?? 'The event envelope is invalid.',
    };
  }
  const schema = eventSchemas[envelope.data.type as EventType];
  if (!schema) {
    return { ok: false, reason: `Unknown event contract: "${envelope.data.type}".` };
  }
  const payload = schema.safeParse(envelope.data.payload);
  if (!payload.success) {
    const issue = payload.error.issues[0];
    const path = issue?.path.length ? ` at "${issue.path.join('.')}"` : '';
    return { ok: false, reason: `Payload rejected${path}: ${issue?.message ?? 'invalid shape'}` };
  }
  return {
    ok: true,
    event: {
      type: envelope.data.type as EventType,
      payload: payload.data as EventPayload<EventType>,
      source: envelope.data.source,
      destination: envelope.data.destination,
    },
  };
}

/**
 * In-memory typed event bus. Validation happens at the boundary, before any subscriber
 * can observe a payload, so a malformed message never reaches application code.
 */
export class EventBus {
  private listeners = new Set<Listener>();
  private failureListeners = new Set<FailureListener>();
  private history: ModuleMeshEvent[] = [];
  private sequence = 0;
  private now: () => Date;

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date());
  }

  /** Throws a descriptive error for invalid input. Used when the caller wants feedback. */
  publish(input: unknown): ModuleMeshEvent {
    const result = validateEvent(input);
    if (!result.ok) {
      this.reportFailure({ input, reason: result.reason });
      throw new Error(result.reason);
    }
    const event = {
      ...result.event,
      id: `evt-${this.now().getTime()}-${++this.sequence}`,
      timestamp: this.now().toISOString(),
    } as ModuleMeshEvent;
    this.history = [event, ...this.history].slice(0, MAX_HISTORY);
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        // One failing subscriber must not prevent the other applications from receiving it.
        console.error('Event subscriber failed', error);
      }
    }
    return event;
  }

  /**
   * Non-throwing publish used by the host's remote-facing bridge: a malformed event from
   * a remote is recorded as a contract failure for the diagnostics page instead of
   * surfacing as an exception inside the remote's event handler.
   */
  tryPublish(input: unknown): ModuleMeshEvent | null {
    const result = validateEvent(input);
    if (!result.ok) {
      this.reportFailure({ input, reason: result.reason });
      return null;
    }
    try {
      return this.publish(input);
    } catch {
      return null;
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeToFailures(listener: FailureListener): () => void {
    this.failureListeners.add(listener);
    return () => {
      this.failureListeners.delete(listener);
    };
  }

  private reportFailure(failure: EventValidationFailure): void {
    for (const listener of this.failureListeners) {
      try {
        listener(failure);
      } catch (error) {
        console.error('Failure listener failed', error);
      }
    }
  }

  getHistory(): ModuleMeshEvent[] {
    return [...this.history];
  }

  clear(): void {
    this.history = [];
  }

  /** Seed the inspector from persisted history after a reload. */
  restore(events: ModuleMeshEvent[]): void {
    const valid = events.filter((event) => validateEvent(event).ok).slice(0, MAX_HISTORY);
    this.history = valid;
    for (const event of valid) {
      const match = /-(\d+)$/.exec(event.id);
      if (match) this.sequence = Math.max(this.sequence, Number(match[1]));
    }
  }

  replay(id: string): ModuleMeshEvent {
    const original = this.history.find((event) => event.id === id);
    if (!original) throw new Error('The event is no longer in history.');
    if (!REPLAYABLE_EVENTS.has(original.type)) {
      throw new Error(
        `"${original.type}" changes domain data and cannot be replayed without duplicating its effect.`,
      );
    }
    const replayed = this.publish({
      type: original.type,
      payload: original.payload,
      source: original.source,
      destination: original.destination,
    });
    const marked: ModuleMeshEvent = { ...replayed, replayed: true };
    this.history[0] = marked;
    return marked;
  }
}

/**
 * The single bus instance shared by the host and every remote loaded into it.
 * Remotes receive `publishEvent` through props rather than importing this module, so
 * they cannot bypass validation.
 */
export const eventBus = new EventBus();
