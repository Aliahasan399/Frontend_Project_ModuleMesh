import { useMemo, useState } from 'react';
import { useRegistryStore } from '../stores/registry';
import { useEventStore } from '../stores/events';
import { useSettingsStore } from '../stores/settings';
import { eventBus } from '@modulemesh/event-contracts';
import { Alert, Badge, Button, Card, PageHeader, Segmented } from '../components/ui';
import { toast } from '../stores/toast';
import shared from './pages.module.css';
import styles from './IsolationPage.module.css';

type DemoState = { count: number; text: string };

const STORE_KEYS = {
  host: 'mm:lab:host:v1',
  workspace: 'mm:lab:workspace:v1',
  incidents: 'mm:lab:incidents:v1',
  insights: 'mm:lab:insights:v1',
} as const;

function readDemo(key: string): DemoState {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
    if (
      value &&
      typeof value === 'object' &&
      'count' in value &&
      typeof value.count === 'number' &&
      'text' in value &&
      typeof value.text === 'string'
    ) {
      return value as DemoState;
    }
  } catch {
    // fall through to default
  }
  return { count: 0, text: '' };
}

function writeDemo(key: string, value: DemoState): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* in-memory still updates */
  }
}

export default function IsolationPage() {
  const remotes = useRegistryStore((state) => state.remotes);
  const events = useEventStore((state) => state.history);
  const settings = useSettingsStore();
  const [selected, setSelected] = useState<'host' | 'workspace' | 'incidents' | 'insights'>('host');
  const [states, setStates] = useState<Record<keyof typeof STORE_KEYS, DemoState>>(() => ({
    host: readDemo(STORE_KEYS.host),
    workspace: readDemo(STORE_KEYS.workspace),
    incidents: readDemo(STORE_KEYS.incidents),
    insights: readDemo(STORE_KEYS.insights),
  }));
  const [customText, setCustomText] = useState('');

  const updateState = (app: keyof typeof STORE_KEYS, patch: Partial<DemoState>): void => {
    const next = { ...states[app], ...patch };
    setStates((current) => ({ ...current, [app]: next }));
    writeDemo(STORE_KEYS[app], next);
  };

  // Recompute whenever any lab state or settings changes; the dependency list is exactly
  // the slice of state that can write new keys.
  const storageKeys = useMemo(() => {
    void settings.theme;
    void events.length;
    void remotes.length;
    void states;
    const keys: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key?.startsWith('mm:')) keys.push(key);
      }
    } catch {
      /* storage unavailable */
    }
    return keys.sort();
  }, [settings.theme, events.length, remotes.length, states]);

  const publishSummary = (): void => {
    const eventType =
      selected === 'workspace'
        ? 'workspace.summary'
        : selected === 'incidents'
          ? 'incidents.summary'
          : selected === 'insights'
            ? 'insights.summary'
            : 'experiment.event';
    const payload =
      selected === 'workspace'
        ? { active: states.workspace.count, done: 0, overdue: 0 }
        : selected === 'incidents'
          ? { open: states.incidents.count, critical: 0, resolved: 0 }
          : selected === 'insights'
            ? { releases: states.insights.count, avgLoadMs: 0 }
            : { note: customText || `Host lab state count ${states.host.count}` };
    try {
      eventBus.publish({ type: eventType, payload, source: selected, destination: 'all' });
      toast('success', 'Summary published', 'Only the small, validated event payload was shared.');
    } catch (error) {
      toast(
        'error',
        'Event rejected',
        error instanceof Error ? error.message : 'Invalid event payload.',
      );
    }
  };

  const resetStores = (): void => {
    for (const key of Object.values(STORE_KEYS)) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
    setStates({
      host: { count: 0, text: '' },
      workspace: { count: 0, text: '' },
      incidents: { count: 0, text: '' },
      insights: { count: 0, text: '' },
    });
  };

  const activeState = states[selected];

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="State & CSS Isolation Lab"
        description="Each remote owns its store and persistence namespace. This lab demonstrates that one remote's local state does not mutate another's; only explicit event contracts publish a small summary."
      />

      <Alert tone="info" title="Isolation is an architecture boundary, not a JavaScript sandbox">
        <p>
          Separate Zustand stores and LocalStorage keys prevent accidental coupling. Module
          Federation still runs every remote in the same JavaScript realm, so malicious code could
          read global state. Use a sandboxed iframe for genuinely untrusted code (not implemented in
          this demo).
        </p>
      </Alert>

      <div className={styles.layout}>
        <Card
          title="Store isolation experiment"
          subtitle="Edit each application's own local counter and text. Switch between applications to verify the values stay independent."
        >
          <Segmented
            label="Select application state"
            value={selected}
            onChange={setSelected}
            options={[
              { value: 'host', label: 'Host' },
              { value: 'workspace', label: 'Workspace' },
              { value: 'incidents', label: 'Incidents' },
              { value: 'insights', label: 'Insights' },
            ]}
          />
          <div className={styles.stateEditor}>
            <p className={styles.storeKey}>
              Persistence key: <code>{STORE_KEYS[selected]}</code>
            </p>
            <div className={styles.counter}>
              <span className={styles.counterValue}>{activeState.count}</span>
              <div className={styles.actions}>
                <Button onClick={() => updateState(selected, { count: activeState.count - 1 })}>
                  − Decrement
                </Button>
                <Button
                  variant="primary"
                  onClick={() => updateState(selected, { count: activeState.count + 1 })}
                >
                  + Increment
                </Button>
                <Button onClick={() => updateState(selected, { count: 0, text: '' })}>
                  Reset this store
                </Button>
              </div>
            </div>
            <label className={styles.label} htmlFor="isolation-text">
              Local note
            </label>
            <input
              id="isolation-text"
              className={styles.input}
              value={activeState.text}
              onChange={(event) => updateState(selected, { text: event.target.value })}
              placeholder={`Text scoped to the ${selected} store`}
            />
            {selected !== 'host' ? (
              <div className={styles.actions}>
                <Button onClick={() => setCustomText(`Summary from ${selected} store`)}>
                  Prepare safe summary
                </Button>
                <Button variant="primary" onClick={publishSummary}>
                  Publish summary through event bus
                </Button>
              </div>
            ) : (
              <div className={styles.actions}>
                <Button variant="primary" onClick={publishSummary}>
                  Publish experiment note
                </Button>
              </div>
            )}
          </div>
          <div className={styles.mirror}>
            <p className={styles.sectionTitle}>All store values (live)</p>
            <div className={styles.mirrorGrid}>
              {(Object.keys(STORE_KEYS) as Array<keyof typeof STORE_KEYS>).map((key) => (
                <div key={key} className={styles.mirrorCell}>
                  <span>{key}</span>
                  <strong>{states[key].count}</strong>
                  <small>{states[key].text || 'No local note'}</small>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card
          title="Persistence namespaces"
          subtitle="The host and each remote use separate, versioned keys. No sensitive data is stored."
        >
          <ul className={shared.list}>
            {storageKeys.map((key) => (
              <li key={key} className={shared.listItem}>
                <span
                  className={shared.dot}
                  style={{
                    background: key.includes('workspace')
                      ? 'var(--mm-accent)'
                      : key.includes('incidents')
                        ? 'var(--mm-warn)'
                        : 'var(--mm-info)',
                  }}
                  aria-hidden="true"
                />
                <div className={shared.listMain}>
                  <p className={styles.keyText}>{key}</p>
                  <p className={shared.listMeta}>
                    {key.startsWith('mm:workspace:')
                      ? 'Workspace Hub · remote-owned'
                      : key.startsWith('mm:incidents:')
                        ? 'Incident Desk · remote-owned'
                        : key.startsWith('mm:insights:')
                          ? 'Engineering Insights · remote-owned'
                          : 'ModuleMesh host · host-owned'}
                  </p>
                </div>
                <Badge>{key.split(':')[2] ?? 'v1'}</Badge>
              </li>
            ))}
          </ul>
          <div className={styles.actions}>
            <Button variant="danger" onClick={resetStores}>
              Reset lab stores only
            </Button>
          </div>
        </Card>
      </div>

      <Card
        title="CSS scoping demonstration"
        subtitle="CSS Modules localize class names but do not isolate the runtime, DOM, or inherited custom properties."
      >
        <div className={styles.cssGrid}>
          <div className={styles.scopedDemo}>
            <p className={styles.demoLabel}>Scoped style (CSS Module)</p>
            <div className={styles.scopedBox}>
              <strong>Workspace Hub card</strong>
              <span>.card_xyz123 only styles this component's DOM class.</span>
            </div>
          </div>
          <div className={styles.unsafeDemo}>
            <p className={styles.demoLabel}>
              Intentionally unsafe selector (confined to this demo box)
            </p>
            <div className={styles.unsafeBox}>
              <strong>Unsafe example</strong>
              <span>
                {'A global `.button { color: red }` would affect the host and every remote.'}
              </span>
            </div>
          </div>
        </div>
        <p className={styles.cssNote}>
          In the real remotes, styles live in <code>*.module.css</code> files and root classes are
          namespaced. Only the shared `--mm-*` design tokens are global. CSS Modules help prevent
          accidental collisions; they are not a security boundary.
        </p>
      </Card>
    </div>
  );
}
