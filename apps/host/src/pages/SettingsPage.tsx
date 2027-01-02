import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { clearAllModuleMeshStorage } from '../lib/storage';
import { useSettingsStore, type ThemePreference } from '../stores/settings';
import { useRegistryStore } from '../stores/registry';
import { useReleaseStore } from '../stores/releases';
import { useEventStore } from '../stores/events';
import { useScenarioStore } from '../stores/scenarios';
import { federationManager } from '../federation/manager';
import { Badge, Button, Card, ConfirmDialog, PageHeader, Segmented } from '../components/ui';
import { toast } from '../stores/toast';
import shared from './pages.module.css';
import styles from './SettingsPage.module.css';

export default function SettingsPage() {
  const settings = useSettingsStore();
  const resetRegistry = useRegistryStore((state) => state.resetDemo);
  const resetReleases = useReleaseStore((state) => state.reset);
  const resetEvents = useEventStore((state) => state.reset);
  const clearScenarios = useScenarioStore((state) => state.clearAll);
  const [confirmReset, setConfirmReset] = useState(false);

  const resetDemoEnvironment = (): void => {
    // Clear every ModuleMesh key (including remote-owned data), then reset in-memory stores.
    clearAllModuleMeshStorage();
    resetRegistry();
    resetReleases();
    resetEvents();
    clearScenarios();
    for (const id of federationManager.knownRemoteIds()) void federationManager.resetRemote(id);
    setConfirmReset(false);
    toast(
      'success',
      'Demo environment reset',
      'Settings, registry, releases, events, task data and incident data were restored.',
    );
  };

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Operations"
        title="Settings"
        description="Theme, comfort preferences and local data controls. Everything is stored in this browser only."
      />

      <div className={shared.grid2}>
        <Card
          title="Appearance"
          subtitle="Theme changes apply immediately and persist across reloads."
        >
          <Segmented<ThemePreference>
            label="Theme"
            value={settings.theme}
            onChange={(value) => settings.setTheme(value)}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
              { value: 'system', label: 'System' },
            ]}
          />
          <p className={shared.faint} style={{ display: 'block', marginTop: 10 }}>
            System follows your operating system preference.
          </p>
        </Card>

        <Card title="Workspace preferences" subtitle="Comfort and safety options for this browser.">
          <div className={styles.preferences}>
            <PreferenceRow
              label="Collapse sidebar by default"
              checked={settings.sidebarCollapsed}
              onChange={(checked) => settings.setSidebarCollapsed(checked)}
            />
            <PreferenceRow
              label="Reduce motion"
              checked={settings.reducedMotion}
              onChange={(checked) => settings.update({ reducedMotion: checked })}
            />
            <PreferenceRow
              label="Confirm before destructive actions"
              checked={settings.confirmDestructive}
              onChange={(checked) => settings.update({ confirmDestructive: checked })}
            />
            <PreferenceRow
              label="Show synthetic data labels"
              checked={settings.showSimulatedDataLabels}
              onChange={(checked) => settings.update({ showSimulatedDataLabels: checked })}
            />
          </div>
        </Card>
      </div>

      <Card
        title="Local data"
        subtitle="ModuleMesh stores configuration, user settings and demo data in namespaced LocalStorage keys. Nothing leaves this browser."
      >
        <ul className={styles.keyList}>
          {[
            ['mm:settings:v1', 'Theme and comfort preferences (host)'],
            ['mm:registry:v1', 'Application registry edits (host)'],
            ['mm:events:v1', 'Recent event history (host)'],
            ['mm:releases:v1', 'Release history and selected versions (host)'],
            ['mm:workspace:data:v1', 'Projects and tasks (Workspace Hub, remote-owned)'],
            ['mm:incidents:data:v1', 'Incidents and timelines (Incident Desk, remote-owned)'],
            ['mm:lab:*:v1', 'Isolation lab demo stores (host)'],
          ].map(([key, description]) => (
            <li key={key}>
              <code>{key}</code>
              <span>{description}</span>
            </li>
          ))}
        </ul>
        <div className={styles.resetRow}>
          <div>
            <p className={styles.resetTitle}>Reset demo environment</p>
            <p className={shared.faint}>
              Restores the original registry, release history, empty events, and sample workspace
              and incident data. Removes your local edits.
            </p>
          </div>
          <Button
            variant="danger"
            icon={<RotateCcw size={14} />}
            onClick={() => setConfirmReset(true)}
          >
            Reset demo environment
          </Button>
        </div>
      </Card>

      <Card
        title="About this build"
        subtitle="Environment details for debugging and portfolio context."
      >
        <dl className={shared.dl}>
          <div className={shared.dlRow}>
            <dt>Host version</dt>
            <dd>
              <Badge tone="accent">1.0.0</Badge>
            </dd>
          </div>
          <div className={shared.dlRow}>
            <dt>Frontend only</dt>
            <dd>Yes — no backend, database, auth server or paid service.</dd>
          </div>
          <div className={shared.dlRow}>
            <dt>Federation runtime</dt>
            <dd>
              <code>@module-federation/enhanced</code> 2.9.7 with{' '}
              <code>@module-federation/vite</code> 1.26.3
            </dd>
          </div>
          <div className={shared.dlRow}>
            <dt>Environment</dt>
            <dd>{import.meta.env.MODE}</dd>
          </div>
          <div className={shared.dlRow}>
            <dt>Host shared libraries</dt>
            <dd>react 19.3.1 · react-dom 19.3.1 · react-router 7.18.8 (singletons)</dd>
          </div>
        </dl>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        title="Reset the demo environment?"
        message="This clears every ModuleMesh LocalStorage key in this browser, including tasks and incidents you created, then restores the deterministic sample data. It cannot be undone."
        confirmLabel="Reset everything"
        onCancel={() => setConfirmReset(false)}
        onConfirm={resetDemoEnvironment}
      />
    </div>
  );
}

function PreferenceRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.preference}>
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}
