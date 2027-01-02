import { z } from 'zod';
import type {
  LoadMeasurement,
  RemoteModulePropsComponent,
  RemoteStatus,
  RuntimeScenario,
} from './domain';

export const environmentSchema = z.enum(['local', 'staging', 'production']);
export const semverSchema = z
  .string()
  .trim()
  .regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/, 'Use a semantic version such as 1.4.0');

const remoteIdSchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9-]{1,30}$/, 'Use lowercase letters, numbers and hyphens (2–31 chars)');
const federationNameSchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-zA-Z0-9_]{1,39}$/, 'Use a valid federation name, e.g. remote_workspace');
const modulePathSchema = z
  .string()
  .trim()
  .regex(/^\.\/[a-zA-Z0-9-]+$/, 'Use ./ModuleName');
const routeSchema = z
  .string()
  .trim()
  .regex(/^\/[a-z0-9-]*(?:\/[a-z0-9:-]*)*$/i, 'Routes start with / and contain URL-safe segments');

/**
 * URLs are validated strictly: only http(s) origins. Paths of file:, data: and
 * javascript: entries are rejected here before the federation runtime ever sees them.
 */
export const remoteEntrySchema = z
  .string()
  .trim()
  .url('Enter a complete http(s) URL')
  .refine((value) => /^https?:\/\//i.test(value), 'Entry must use http or https');

export const remoteConfigSchema = z.object({
  id: remoteIdSchema,
  name: federationNameSchema,
  displayName: z.string().trim().min(2, 'Enter a display name').max(60, 'Maximum 60 characters'),
  description: z.string().trim().max(280, 'Maximum 280 characters'),
  entry: remoteEntrySchema,
  version: semverSchema,
  environment: environmentSchema,
  enabled: z.boolean(),
  exposedModules: z.array(modulePathSchema).min(1, 'Expose at least one module').max(12),
  dependencies: z.record(z.string(), z.string().trim().min(1)),
  routes: z.array(routeSchema).max(12),
  owner: z.string().trim().min(2, 'Enter a team or owner').max(80),
  buildTool: z.string().trim().min(1).max(40),
  sharedDependencies: z.record(
    z.string(),
    z.object({ version: semverSchema, singleton: z.boolean() }),
  ),
  bundleSizeKb: z.number().nonnegative(),
  buildDurationMs: z.number().nonnegative(),
  lastBuiltAt: z.string(),
  trusted: z.boolean().default(false),
});

export const registryImportSchema = z.object({
  version: z.literal(1),
  remotes: z.array(remoteConfigSchema).min(1).max(20),
});
export type RemoteConfig = z.infer<typeof remoteConfigSchema>;

// `RemoteStatus` itself is declared in domain.ts so the runtime and the UI share one type.
export const remoteStatusSchema = z.enum([
  'not-registered',
  'registered',
  'loading',
  'loaded',
  'failed',
  'unavailable',
  'disabled',
]);

export type RemoteLoadErrorCode =
  | 'DISABLED'
  | 'INVALID_CONFIG'
  | 'SIMULATED_UNAVAILABLE'
  | 'SIMULATED_INVALID'
  | 'TIMEOUT'
  | 'LOAD_FAILED'
  | 'MISSING_MODULE'
  | 'INVALID_EXPORT'
  | 'VERSION_MISMATCH'
  | 'CANCELLED'
  | 'UNTRUSTED_ORIGIN';

export interface RemoteLoadError {
  code: RemoteLoadErrorCode;
  message: string;
  details?: string;
  retryable: boolean;
  /** True when the failure was produced by a playground scenario rather than the network. */
  simulated: boolean;
}

export interface RemoteSnapshot {
  status: RemoteStatus;
  module?: RemoteModulePropsComponent;
  error?: RemoteLoadError;
  registeredAt?: string;
  loadedAt?: string;
  startedAt?: string;
  durationMs?: number;
  requestId?: string;
  /** Monotonic per-remote counter. Stale async completions compare against it and bail out. */
  generation: number;
  simulated?: RuntimeScenario;
}

/**
 * The runtime boundary the host UI talks to. Nothing in page components imports
 * `@module-federation/*` directly; everything goes through this interface.
 */
export interface FederationManager {
  registerRemote(config: RemoteConfig): Promise<void>;
  loadRemote(id: string, moduleName: string): Promise<void>;
  unloadRemote(id: string): void;
  resetRemote(id: string): Promise<void>;
  validateRemote(config: RemoteConfig): Promise<void>;
  retryRemote(id: string, moduleName: string): Promise<void>;
  getRemoteStatus(id: string): RemoteSnapshot;
  subscribe(listener: () => void): () => void;
}

export type Measurement = LoadMeasurement;

/** Anything that can be persisted as JSON. Used by the safe storage helpers. */
export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
