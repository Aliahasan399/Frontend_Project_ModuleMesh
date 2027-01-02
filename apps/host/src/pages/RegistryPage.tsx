import { useMemo, useRef, useState } from 'react';
import { Download, Plus, ShieldAlert, Trash2, Upload } from 'lucide-react';
import type { Environment, RemoteConfig } from '@modulemesh/contracts';
import { remoteConfigSchema } from '@modulemesh/contracts';
import {
  exportRegistry,
  parseRegistryImport,
  useRegistryStore,
  validateRemoteForForm,
} from '../stores/registry';
import { federationManager } from '../federation/manager';
import { useAllRemoteSnapshots } from '../federation/useRemote';
import { Alert, Badge, Button, Card, ConfirmDialog, Modal, PageHeader } from '../components/ui';
import { toast } from '../stores/toast';
import { RegistryForm } from './registry/RegistryForm';
import { formatDateTime, formatMs } from '../lib/format';
import shared from './pages.module.css';
import styles from './RegistryPage.module.css';

const STATUS_TONE = {
  'not-registered': 'neutral',
  registered: 'info',
  loading: 'info',
  loaded: 'accent',
  failed: 'danger',
  unavailable: 'warn',
  disabled: 'neutral',
} as const;

function emptyRemote(): RemoteConfig {
  return {
    id: '',
    name: '',
    displayName: '',
    description: '',
    entry: 'http://localhost:',
    version: '1.0.0',
    environment: 'local',
    enabled: true,
    exposedModules: ['./App'],
    dependencies: {},
    routes: [],
    owner: '',
    buildTool: 'Vite 8',
    sharedDependencies: {},
    bundleSizeKb: 0,
    buildDurationMs: 0,
    lastBuiltAt: new Date().toISOString(),
    trusted: false,
  };
}

/**
 * Application Registry: the source of truth for which remotes the host knows about.
 * Registering here only edits host configuration; nothing is fetched until a load is
 * requested (from the Runtime Playground or a routed page).
 */
export default function RegistryPage() {
  const remotes = useRegistryStore((state) => state.remotes);
  const addRemote = useRegistryStore((state) => state.addRemote);
  const updateRemote = useRegistryStore((state) => state.updateRemote);
  const removeRemote = useRegistryStore((state) => state.removeRemote);
  const setEnabled = useRegistryStore((state) => state.setEnabled);
  const replaceAll = useRegistryStore((state) => state.replaceAll);
  const resetDemo = useRegistryStore((state) => state.resetDemo);
  const snapshots = useAllRemoteSnapshots();

  const [editing, setEditing] = useState<RemoteConfig | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RemoteConfig | null>(null);
  const [importText, setImportText] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [validationResults, setValidationResults] = useState<
    Record<string, { ok: boolean; message: string }>
  >({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSave = (remote: RemoteConfig): { ok: boolean; errors?: Record<string, string> } => {
    const result = isNew ? addRemote(remote) : updateRemote(editing?.id ?? remote.id, remote);
    if (result.ok) {
      toast(
        'success',
        isNew ? 'Remote registered' : 'Remote updated',
        `${remote.displayName} (${remote.name})`,
      );
      // A changed entry URL must be re-registered with the federation runtime on next load.
      if (!isNew && editing && editing.entry !== remote.entry) {
        void federationManager.resetRemote(remote.id);
      }
      setEditing(null);
      return { ok: true };
    }
    return { ok: false, errors: result.errors };
  };

  const handleToggle = (remote: RemoteConfig): void => {
    const next = !remote.enabled;
    setEnabled(remote.id, next);
    if (!next) {
      // Disabling should not leave a loaded module in memory; the manager marks it disabled,
      // which unmounts the remote outlet on its next render.
      void federationManager.registerRemote({ ...remote, enabled: false });
    }
    toast(
      'info',
      next ? 'Remote enabled' : 'Remote disabled',
      `${remote.displayName} — loads will ${next ? 'be allowed' : 'fail with DISABLED'}`,
    );
  };

  const handleValidate = async (remote: RemoteConfig): Promise<void> => {
    const parsed = remoteConfigSchema.safeParse(remote);
    const validation = validateRemoteForForm(remote);
    if (!parsed.success || !validation.ok) {
      setValidationResults((current) => ({
        ...current,
        [remote.id]: {
          ok: false,
          message: 'Schema validation failed. Open edit to see field errors.',
        },
      }));
      return;
    }
    try {
      await federationManager.validateRemote(remote);
      setValidationResults((current) => ({
        ...current,
        [remote.id]: {
          ok: true,
          message: 'Configuration is valid and the entry is a permitted http(s) URL.',
        },
      }));
    } catch (error) {
      setValidationResults((current) => ({
        ...current,
        [remote.id]: {
          ok: false,
          message: error instanceof Error ? error.message : 'Validation failed.',
        },
      }));
    }
  };

  const handleTestConnectivity = async (remote: RemoteConfig): Promise<void> => {
    setTestingId(remote.id);
    try {
      const response = await fetch(remote.entry, { method: 'GET', cache: 'no-store' });
      const contentType = response.headers.get('content-type') ?? '';
      if (!response.ok) {
        setValidationResults((current) => ({
          ...current,
          [remote.id]: { ok: false, message: `Entry responded with HTTP ${response.status}.` },
        }));
      } else if (contentType.includes('json')) {
        const body: unknown = await response.json().catch(() => null);
        const isManifest = typeof body === 'object' && body !== null && 'exposes' in body;
        setValidationResults((current) => ({
          ...current,
          [remote.id]: {
            ok: isManifest,
            message: `Entry reachable (HTTP ${response.status}). Responded with ${isManifest ? 'a Module Federation manifest' : 'JSON that is not a manifest'}.`,
          },
        }));
      } else {
        setValidationResults((current) => ({
          ...current,
          [remote.id]: {
            ok: response.ok,
            message: `Entry reachable (HTTP ${response.status}, ${contentType || 'unknown content type'}). Use the Runtime Playground to confirm the module actually loads.`,
          },
        }));
      }
    } catch (error) {
      setValidationResults((current) => ({
        ...current,
        [remote.id]: {
          ok: false,
          message: `Network request failed: ${error instanceof Error ? error.message : 'unknown error'}. The server may be down or blocking the request (CORS).`,
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleExport = (): void => {
    const blob = new Blob([exportRegistry(remotes)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'modulemesh-registry.json';
    anchor.click();
    URL.revokeObjectURL(url);
    toast(
      'success',
      'Registry exported',
      `${remotes.length} remote${remotes.length === 1 ? '' : 's'} written to modulemesh-registry.json`,
    );
  };

  const handleFile = async (file: File): Promise<void> => {
    const text = await file.text();
    setImportText(text);
    setImportError(null);
  };

  const confirmImport = (): void => {
    if (importText === null) return;
    const result = parseRegistryImport(importText);
    if (!result.ok) {
      setImportError(result.error);
      return;
    }
    replaceAll(result.remotes);
    setImportText(null);
    toast(
      'success',
      'Registry imported',
      `${result.count} remote${result.count === 1 ? '' : 's'} loaded. Imported remotes require trust acknowledgement before they can load.`,
    );
  };

  const grouped = useMemo(() => {
    const byEnv = new Map<Environment, RemoteConfig[]>();
    for (const remote of remotes) {
      const list = byEnv.get(remote.environment) ?? [];
      list.push(remote);
      byEnv.set(remote.environment, list);
    }
    return [...byEnv.entries()];
  }, [remotes]);

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="Application Registry"
        description="The host's source of truth for remote applications. Register, validate, enable, export and import remote metadata. Loading is always explicit."
        actions={
          <>
            <Button
              onClick={handleExport}
              icon={<Download size={14} />}
              disabled={remotes.length === 0}
            >
              Export JSON
            </Button>
            <Button onClick={() => fileInputRef.current?.click()} icon={<Upload size={14} />}>
              Import JSON
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleFile(file);
                event.target.value = '';
              }}
            />
            <Button
              variant="primary"
              icon={<Plus size={14} />}
              onClick={() => {
                setEditing(emptyRemote());
                setIsNew(true);
              }}
            >
              Register remote
            </Button>
          </>
        }
      />

      <Alert tone="warn" icon={<ShieldAlert size={16} />} title="Remote code is executable code">
        <p>
          A Module Federation remote runs its JavaScript inside this page with the same privileges
          as the host. It is not sandboxed. Only load remotes from origins you control or trust.
          Imported entries and entries pointing outside the local demo ports start untrusted and
          must be acknowledged before they can load.
        </p>
      </Alert>

      {grouped.length === 0 ? (
        <Card>
          <p className={shared.muted}>
            The registry is empty. Register a remote or reset the demo environment from Settings.
          </p>
        </Card>
      ) : (
        grouped.map(([environment, list]) => (
          <section key={environment} aria-label={`${environment} remotes`}>
            <h2 className={styles.envHeading}>
              {environment}{' '}
              <span className={shared.faint}>
                {list.length} remote{list.length === 1 ? '' : 's'}
              </span>
            </h2>
            <div className={styles.cards}>
              {list.map((remote) => {
                const status = snapshots[remote.id]?.status ?? 'not-registered';
                const snapshot = snapshots[remote.id];
                const validation = validationResults[remote.id];
                return (
                  <article key={remote.id} className={styles.card}>
                    <header className={styles.cardHead}>
                      <div className={styles.cardTitleRow}>
                        <h3 className={styles.cardTitle}>{remote.displayName}</h3>
                        <Badge tone={STATUS_TONE[status]} dot>
                          {status.replaceAll('-', ' ')}
                        </Badge>
                        {!remote.trusted && <Badge tone="warn">untrusted origin</Badge>}
                      </div>
                      <p className={styles.cardSub}>
                        <code>{remote.name}</code> · id <code>{remote.id}</code> · v{remote.version}
                      </p>
                    </header>

                    <p className={styles.cardDesc}>{remote.description || 'No description.'}</p>

                    <dl className={styles.metaGrid}>
                      <div>
                        <dt>Entry</dt>
                        <dd className={shared.mono}>{remote.entry}</dd>
                      </div>
                      <div>
                        <dt>Owner</dt>
                        <dd>{remote.owner}</dd>
                      </div>
                      <div>
                        <dt>Exposed</dt>
                        <dd>{remote.exposedModules.join(', ')}</dd>
                      </div>
                      <div>
                        <dt>Routes</dt>
                        <dd>{remote.routes.join(', ') || 'None'}</dd>
                      </div>
                      <div>
                        <dt>Bundle / build</dt>
                        <dd>
                          {remote.bundleSizeKb} KB · {formatMs(remote.buildDurationMs)} ·{' '}
                          {formatDateTime(remote.lastBuiltAt)}
                        </dd>
                      </div>
                      <div>
                        <dt>Last load</dt>
                        <dd>
                          {snapshot?.status === 'loaded' && snapshot.durationMs !== undefined
                            ? `${formatMs(snapshot.durationMs)} · ${formatDateTime(snapshot.loadedAt)}`
                            : snapshot?.error
                              ? `${snapshot.error.code}${snapshot.error.simulated ? ' (simulated)' : ''}`
                              : 'Not loaded in this session'}
                        </dd>
                      </div>
                    </dl>

                    {validation ? (
                      <p
                        className={validation.ok ? styles.validOk : styles.validFail}
                        role="status"
                      >
                        {validation.message}
                      </p>
                    ) : null}

                    <footer className={styles.cardActions}>
                      <Button size="sm" onClick={() => void handleValidate(remote)}>
                        Validate config
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => void handleTestConnectivity(remote)}
                        disabled={testingId === remote.id}
                      >
                        {testingId === remote.id ? 'Testing…' : 'Test connectivity'}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setEditing(remote);
                          setIsNew(false);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => handleToggle(remote)}
                        aria-pressed={remote.enabled}
                      >
                        {remote.enabled ? 'Disable' : 'Enable'}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        icon={<Trash2 size={12} />}
                        onClick={() => setPendingDelete(remote)}
                      >
                        Remove
                      </Button>
                    </footer>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}

      {remotes.length > 0 ? (
        <div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              resetDemo();
              toast('info', 'Registry reset', 'The three demo remotes were restored.');
            }}
          >
            Restore demo registry
          </Button>
        </div>
      ) : null}

      {editing ? (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={
            isNew ? 'Register remote application' : `Edit ${editing.displayName || editing.id}`
          }
          size="lg"
        >
          <RegistryForm
            initial={editing}
            isNew={isNew}
            existingIds={remotes.map((remote) => remote.id)}
            existingNames={remotes.map((remote) => remote.name)}
            onSubmit={handleSave}
            onCancel={() => setEditing(null)}
          />
        </Modal>
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Remove remote from registry?"
        message={
          <>
            Remove <strong>{pendingDelete?.displayName}</strong> from this browser&apos;s registry?
            This only edits local configuration — the remote application itself is not affected.
          </>
        }
        confirmLabel="Remove remote"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return;
          removeRemote(pendingDelete.id);
          void federationManager.resetRemote(pendingDelete.id);
          toast('info', 'Remote removed', pendingDelete.displayName);
          setPendingDelete(null);
        }}
      />

      <Modal
        open={importText !== null}
        onClose={() => {
          setImportText(null);
          setImportError(null);
        }}
        title="Import registry configuration"
        size="md"
        footer={
          <>
            <Button
              onClick={() => {
                setImportText(null);
                setImportError(null);
              }}
            >
              Cancel
            </Button>
            <Button variant="primary" onClick={confirmImport}>
              Replace registry
            </Button>
          </>
        }
      >
        <p className={shared.muted} style={{ fontSize: 13, marginBottom: 10 }}>
          Importing <strong>replaces</strong> the current registry with the remotes in the file.
          Each entry is validated against the schema; imported remotes are marked untrusted until
          you acknowledge their origin.
        </p>
        <pre className={shared.codePanel} style={{ maxHeight: 200, overflow: 'auto' }}>
          {importText?.slice(0, 4000)}
        </pre>
        {importError ? (
          <Alert tone="danger" title="Import rejected">
            <p>{importError}</p>
          </Alert>
        ) : null}
      </Modal>
    </div>
  );
}
