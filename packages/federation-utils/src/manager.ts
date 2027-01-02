import {
  remoteConfigSchema,
  type FederationManager,
  type LoadMeasurement,
  type RemoteConfig,
  type RemoteLoadError,
  type RemoteLoadErrorCode,
  type RemoteModulePropsComponent,
  type RemoteSnapshot,
  type RemoteStatus,
  type RuntimeScenario,
} from '@modulemesh/contracts';
import { isAllowedEntry, isTrustedOrigin } from './origin';
import type { FederationRuntimeAdapter, RemoteRegistration } from './runtime-adapter';

export interface FederationManagerOptions {
  adapter: FederationRuntimeAdapter;
  /** How long a single load may take before it is reported as a timeout. */
  timeoutMs?: number;
  /** Artificial delay used by the `delayed` scenario and by tests. */
  simulatedDelayMs?: number;
  now?: () => Date;
}

export interface LoadRequestOptions {
  /** Playground scenarios. `none` performs the real load. */
  scenario?: RuntimeScenario;
  /** Changing the entry URL requires an explicit force re-registration. */
  forceRegister?: boolean;
  /** Disable the timeout for calls where the caller supplies its own. */
  timeoutMs?: number;
}

type Listener = () => void;

interface ActiveRequest {
  requestId: string;
  generation: number;
  timer?: ReturnType<typeof setTimeout>;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function toErrorCode(error: unknown): { code: RemoteLoadErrorCode; details: string } {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  if (
    lower.includes('does not exist in container') ||
    (lower.includes('module') && lower.includes('not exist'))
  ) {
    return { code: 'MISSING_MODULE', details: message };
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return { code: 'TIMEOUT', details: message };
  }
  return { code: 'LOAD_FAILED', details: message };
}

function describeError(
  code: RemoteLoadErrorCode,
  remote: RemoteConfig,
  details?: string,
): RemoteLoadError {
  switch (code) {
    case 'DISABLED':
      return {
        code,
        message: `${remote.displayName} is disabled in the registry.`,
        details,
        retryable: false,
        simulated: false,
      };
    case 'UNTRUSTED_ORIGIN':
      return {
        code,
        message: `${remote.displayName} points at an origin that has not been trusted.`,
        details:
          'Enable "trusted origin" for this remote in the registry after reviewing where its code comes from.',
        retryable: false,
        simulated: false,
      };
    case 'INVALID_CONFIG':
      return {
        code,
        message: `${remote.displayName} has an invalid remote configuration.`,
        details,
        retryable: false,
        simulated: false,
      };
    case 'SIMULATED_UNAVAILABLE':
      return {
        code,
        message: `Simulated: ${remote.displayName} is unavailable.`,
        details: 'This failure was produced by a playground scenario. No network request was made.',
        retryable: true,
        simulated: true,
      };
    case 'SIMULATED_INVALID':
      return {
        code,
        message: `Simulated: ${remote.displayName} has an invalid remote entry.`,
        details:
          'This failure was produced by a playground scenario. The real entry was never fetched.',
        retryable: true,
        simulated: true,
      };
    case 'VERSION_MISMATCH':
      return {
        code,
        message: `Simulated: ${remote.displayName} requests a shared dependency version the host cannot provide.`,
        details: 'This failure was produced by a playground scenario.',
        retryable: true,
        simulated: true,
      };
    case 'MISSING_MODULE':
      return {
        code,
        message: `${remote.displayName} does not expose the requested module.`,
        details,
        retryable: false,
        simulated: false,
      };
    case 'INVALID_EXPORT':
      return {
        code,
        message: `${remote.displayName} loaded, but the exposed module is not a React component.`,
        details: 'The exposed module must export a default function component.',
        retryable: false,
        simulated: false,
      };
    case 'TIMEOUT':
      return {
        code,
        message: `${remote.displayName} did not respond in time.`,
        details,
        retryable: true,
        simulated: false,
      };
    case 'CANCELLED':
      return {
        code,
        message: `Loading ${remote.displayName} was cancelled.`,
        details,
        retryable: true,
        simulated: false,
      };
    default:
      return {
        code,
        message: `Could not load ${remote.displayName}.`,
        details,
        retryable: true,
        simulated: false,
      };
  }
}

/**
 * Owns every Module Federation interaction for the host.
 *
 * State lives in a plain Map with immutable snapshots so React can subscribe through
 * `useSyncExternalStore`. Per-remote `generation` counters make late async completions
 * harmless: a result only lands if no newer request for the same remote has started.
 */
export class ModuleFederationManager implements FederationManager {
  private readonly adapter: FederationRuntimeAdapter;
  private readonly timeoutMs: number;
  private readonly simulatedDelayMs: number;
  private readonly now: () => Date;
  private readonly snapshots = new Map<string, RemoteSnapshot>();
  private readonly configs = new Map<string, RemoteConfig>();
  private readonly activeRequests = new Map<string, ActiveRequest>();
  private readonly registeredEntries = new Map<string, string>();
  private readonly listeners = new Set<Listener>();
  private readonly measurements: LoadMeasurement[] = [];
  private sequence = 0;

  constructor(options: FederationManagerOptions) {
    this.adapter = options.adapter;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.simulatedDelayMs = options.simulatedDelayMs ?? 650;
    this.now = options.now ?? (() => new Date());
  }

  // ---------------------------------------------------------------------------
  // Subscription plumbing
  // ---------------------------------------------------------------------------

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    // Any change invalidates the aggregate views handed to `useSyncExternalStore`.
    this.recordsCache = null;
    this.measurementsCache.clear();
    for (const listener of this.listeners) listener();
  }

  /**
   * `useSyncExternalStore` calls getSnapshot on every render and compares with Object.is.
   * Returning a freshly built object each time would make React think the store changed on
   * every render and loop forever, so snapshots are cached until `emit()` invalidates them.
   */
  private recordsCache: Record<string, RemoteSnapshot> | null = null;
  private readonly measurementsCache = new Map<string, LoadMeasurement[]>();
  private readonly notRegistered: RemoteSnapshot = { status: 'not-registered', generation: 0 };

  private snapshotOf(id: string): RemoteSnapshot {
    return this.snapshots.get(id) ?? this.notRegistered;
  }

  private writeSnapshot(id: string, next: RemoteSnapshot): void {
    this.snapshots.set(id, next);
    this.emit();
  }

  getRemoteStatus(id: string): RemoteSnapshot {
    return this.snapshotOf(id);
  }

  getAllSnapshots(): Record<string, RemoteSnapshot> {
    if (!this.recordsCache) this.recordsCache = Object.fromEntries(this.snapshots);
    return this.recordsCache;
  }

  getMeasurements(remoteId?: string): LoadMeasurement[] {
    const key = remoteId ?? '*';
    const cached = this.measurementsCache.get(key);
    if (cached) return cached;
    const next = remoteId
      ? this.measurements.filter((item) => item.remoteId === remoteId)
      : [...this.measurements];
    this.measurementsCache.set(key, next);
    return next;
  }

  // ---------------------------------------------------------------------------
  // Validation and registration
  // ---------------------------------------------------------------------------

  async validateRemote(config: RemoteConfig): Promise<void> {
    const parsed = remoteConfigSchema.safeParse(config);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      throw Object.assign(new Error(first?.message ?? 'Invalid remote configuration'), {
        code: 'INVALID_CONFIG' as const,
      });
    }
    if (!isAllowedEntry(config.entry)) {
      throw Object.assign(new Error('Remote entry must be an http(s) URL'), {
        code: 'INVALID_CONFIG' as const,
      });
    }
  }

  async registerRemote(config: RemoteConfig): Promise<void> {
    await this.validateRemote(config);
    this.configs.set(config.id, config);

    const previous = this.snapshotOf(config.id);
    const registration: RemoteRegistration = {
      name: config.name,
      entry: config.entry,
      type: 'module',
    };

    // `force` clears the runtime's module cache for this remote and drops any remote-level
    // shared providers it contributed. That is only safe when nothing is mounted, so a
    // registered + loaded remote is not re-registered unless the entry actually changed
    // or the caller explicitly asked for a fresh registration.
    const entryChanged = this.registeredEntries.get(config.id) !== config.entry;
    const alreadyRegistered =
      previous.status !== 'not-registered' && previous.status !== 'disabled';
    if (!alreadyRegistered || entryChanged) {
      await this.adapter.registerRemote(registration, {
        force: alreadyRegistered,
      });
      this.registeredEntries.set(config.id, config.entry);
    }

    this.writeSnapshot(config.id, {
      ...previous,
      status: config.enabled ? 'registered' : 'disabled',
      registeredAt: this.now().toISOString(),
      error: undefined,
      module: undefined,
      generation: previous.generation,
    });
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  async loadRemote(
    id: string,
    moduleName: string,
    options: LoadRequestOptions = {},
  ): Promise<void> {
    const config = this.configs.get(id);
    const scenario = options.scenario ?? 'none';
    const generation = this.snapshotOf(id).generation + 1;
    const requestId = `req-${++this.sequence}`;
    const startedAt = this.now();
    const request: ActiveRequest = { requestId, generation };
    this.activeRequests.set(id, request);

    /**
     * Record a failed load. `status` lets a disabled remote keep the `disabled` status
     * instead of being flattened into `failed`, and `recordMeasurement` is false for a
     * disabled remote because refusing to load an intentionally disabled application is
     * not a failed network attempt worth counting.
     */
    const recordFailure = (
      error: RemoteLoadError,
      status: RemoteStatus,
      recordMeasurement: boolean,
    ): void => {
      this.writeSnapshot(id, {
        status,
        error,
        registeredAt: this.snapshotOf(id).registeredAt,
        startedAt: startedAt.toISOString(),
        requestId,
        generation,
        simulated: scenario,
      });
      if (recordMeasurement) {
        this.measurements.unshift({
          id: requestId,
          remoteId: id,
          startedAt: startedAt.toISOString(),
          durationMs: Date.now() - startedAt.getTime(),
          outcome: 'failed',
          simulated: error.simulated,
          errorCode: error.code,
        });
        this.measurements.splice(200);
      }
    };

    // These three refusals happen synchronously before any await, so they cannot be
    // superseded by a newer request and are recorded without the generation guard that
    // protects the asynchronous completion paths below.
    if (!config) {
      recordFailure(
        describeError(
          'INVALID_CONFIG',
          { displayName: id, id } as RemoteConfig,
          'The remote has not been registered.',
        ),
        'failed',
        true,
      );
      return;
    }
    if (!config.enabled || scenario === 'disabled') {
      recordFailure(describeError('DISABLED', config), 'disabled', false);
      return;
    }
    if (!isTrustedOrigin(config.entry, config.trusted)) {
      recordFailure(describeError('UNTRUSTED_ORIGIN', config), 'failed', true);
      return;
    }

    const fail = (error: RemoteLoadError): void => {
      if (this.snapshotOf(id).generation !== generation) return;
      recordFailure(error, 'failed', true);
    };

    this.writeSnapshot(id, {
      status: 'loading',
      startedAt: startedAt.toISOString(),
      requestId,
      generation,
      simulated: scenario,
      registeredAt: this.snapshotOf(id).registeredAt,
    });

    if (scenario === 'unavailable') {
      await this.wait(Math.min(this.simulatedDelayMs, 400), generation);
      fail(describeError('SIMULATED_UNAVAILABLE', config));
      return;
    }
    if (scenario === 'invalid-entry') {
      await this.wait(Math.min(this.simulatedDelayMs, 400), generation);
      fail(describeError('SIMULATED_INVALID', config));
      return;
    }
    if (scenario === 'version-mismatch') {
      await this.wait(Math.min(this.simulatedDelayMs, 400), generation);
      fail(describeError('VERSION_MISMATCH', config));
      return;
    }
    if (scenario === 'delayed') {
      await this.wait(this.simulatedDelayMs * 3, generation);
      if (this.snapshotOf(id).generation !== generation) return;
    }

    const effectiveModule = scenario === 'missing-module' ? './DoesNotExist' : moduleName;
    const timeout = options.timeoutMs ?? this.timeoutMs;

    const result = await this.withTimeout(
      this.adapter.loadRemote(`${config.name}/${effectiveModule.replace(/^\.\//, '')}`),
      timeout,
      request,
      generation,
    );

    // A newer request or an unload superseded this one while it was in flight.
    const latest = this.snapshotOf(id);
    if (latest.generation !== generation) {
      this.measurements.unshift({
        id: requestId,
        remoteId: id,
        startedAt: startedAt.toISOString(),
        durationMs: Date.now() - startedAt.getTime(),
        outcome: 'cancelled',
        simulated: false,
      });
      return;
    }

    // A timeout resolves `{ timedOut: true }` with no error, so it must be checked before
    // unwrapping the (absent) module value.
    if (result.timedOut) {
      fail({ ...describeError('TIMEOUT', config), simulated: false });
      return;
    }

    if (result.error) {
      const code = toErrorCode(result.error).code;
      fail(
        describeError(
          code,
          config,
          result.error instanceof Error ? result.error.message : String(result.error),
        ),
      );
      return;
    }

    const exported = this.unwrapModule(result.value, effectiveModule, config);
    if ('error' in exported) {
      fail(exported.error);
      return;
    }

    const durationMs = Date.now() - startedAt.getTime();
    this.writeSnapshot(id, {
      status: 'loaded',
      module: exported.component,
      registeredAt: this.snapshotOf(id).registeredAt,
      loadedAt: this.now().toISOString(),
      startedAt: startedAt.toISOString(),
      durationMs,
      requestId,
      generation,
      simulated: scenario,
    });
    this.measurements.unshift({
      id: requestId,
      remoteId: id,
      startedAt: startedAt.toISOString(),
      durationMs,
      outcome: 'loaded',
      simulated: false,
    });
    this.measurements.splice(200);
  }

  async retryRemote(
    id: string,
    moduleName: string,
    options: LoadRequestOptions = {},
  ): Promise<void> {
    const config = this.configs.get(id);
    if (!config) return;
    // A retry after a failed registration re-registers first; `force` is safe because the
    // previous attempt never produced a mounted module.
    if (this.snapshotOf(id).status === 'failed') {
      this.snapshots.set(id, {
        ...this.snapshotOf(id),
        error: undefined,
      });
    }
    await this.loadRemote(id, moduleName, options);
  }

  // ---------------------------------------------------------------------------
  // Unloading and reset
  // ---------------------------------------------------------------------------

  unloadRemote(id: string): void {
    const previous = this.snapshotOf(id);
    const config = this.configs.get(id);
    this.activeRequests.delete(id);
    this.writeSnapshot(id, {
      status: config?.enabled === false ? 'disabled' : config ? 'registered' : 'not-registered',
      registeredAt: previous.registeredAt,
      generation: previous.generation + 1,
    });
  }

  async resetRemote(id: string): Promise<void> {
    const config = this.configs.get(id);
    this.snapshots.delete(id);
    this.activeRequests.delete(id);
    this.configs.delete(id);
    this.registeredEntries.delete(id);
    // Re-registering without force is enough here: the next load of the same remote will
    // reuse the cached entry, which is correct while the entry URL has not changed.
    if (config) {
      this.writeSnapshot(id, { status: 'not-registered', generation: 0 });
    }
    this.emit();
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private wait(ms: number, generation: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(() => {
        void generation;
        resolve();
      }, ms);
    });
  }

  private async withTimeout(
    promise: Promise<unknown>,
    timeoutMs: number,
    request: ActiveRequest,
    generation: number,
  ): Promise<{ value?: unknown; error?: unknown; timedOut?: boolean }> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        promise.then(
          (value) => ({ value }),
          (error: unknown) => ({ error }),
        ),
        new Promise<{ timedOut: true }>((resolve) => {
          timer = setTimeout(() => resolve({ timedOut: true }), timeoutMs);
          request.timer = timer;
        }),
      ]);
      void generation;
      return result;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  private unwrapModule(
    value: unknown,
    moduleName: string,
    config: RemoteConfig,
  ): { component: RemoteModulePropsComponent } | { error: RemoteLoadError } {
    if (value === null || value === undefined) {
      return {
        error: describeError('MISSING_MODULE', config, `The remote did not return ${moduleName}.`),
      };
    }
    const record = value as Record<string, unknown>;
    const candidate = record.default ?? record;
    if (typeof candidate !== 'function') {
      return { error: describeError('INVALID_EXPORT', config) };
    }
    return { component: candidate as RemoteModulePropsComponent };
  }

  /** Exposed for the Runtime Playground's "register only" experiment. */
  isRegistered(id: string): boolean {
    const status = this.snapshotOf(id).status;
    return status !== 'not-registered';
  }

  /** Every remote id the manager has seen, for tests and diagnostics. */
  knownRemoteIds(): string[] {
    return [...new Set([...this.configs.keys(), ...this.snapshots.keys()])];
  }
}
