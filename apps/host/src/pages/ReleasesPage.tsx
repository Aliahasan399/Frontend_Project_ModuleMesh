import { useMemo, useState } from 'react';
import { GitBranch, History, RotateCcw, Search, Upload } from 'lucide-react';
import type { Environment, Release } from '@modulemesh/contracts';
import { useRegistryStore } from '../stores/registry';
import { useReleaseStore, nextVersion } from '../stores/releases';
import { useEventStore } from '../stores/events';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Field,
  Modal,
  PageHeader,
  Select,
} from '../components/ui';
import { Input } from '../components/ui';
import { toast } from '../stores/toast';
import { formatDateTime } from '../lib/format';
import shared from './pages.module.css';
import styles from './ReleasesPage.module.css';

export default function ReleasesPage() {
  const remotes = useRegistryStore((state) => state.remotes);
  const updateRemote = useRegistryStore((state) => state.updateRemote);
  const releases = useReleaseStore((state) => state.releases);
  const selected = useReleaseStore((state) => state.selected);
  const selectVersion = useReleaseStore((state) => state.selectVersion);
  const rollback = useReleaseStore((state) => state.rollback);
  const addCandidate = useReleaseStore((state) => state.addCandidate);
  const tryPublish = useEventStore((state) => state.tryPublish);

  // Release actions always target one concrete environment: a rollback has to be
  // simulated in a named environment, not "all".
  const [environment, setEnvironment] = useState<Environment>('local');
  const [remoteFilter, setRemoteFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [pendingRollback, setPendingRollback] = useState<string | null>(null);
  const [candidateFor, setCandidateFor] = useState<string | null>(null);
  const [candidateNotes, setCandidateNotes] = useState('');

  const sorted = useMemo(
    () =>
      [...releases]
        .filter(
          (release) =>
            (remoteFilter === 'all' || release.remoteId === remoteFilter) &&
            release.environment === environment,
        )
        .filter(
          (release) =>
            !query ||
            `${release.remoteId} ${release.version} ${release.notes} ${release.status}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        )
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    [releases, remoteFilter, environment, query],
  );

  const recordVersionChange = (remoteId: string, version: string): void => {
    const remote = remotes.find((item) => item.id === remoteId);
    if (!remote) return;
    updateRemote(remoteId, { ...remote, version });
    tryPublish({
      type: 'release.selected',
      payload: { remoteId, version, environment },
      source: 'host',
      destination: 'all',
    });
  };

  const handleSelect = (remoteId: string, version: string): void => {
    selectVersion(remoteId, version, environment);
    recordVersionChange(remoteId, version);
    toast(
      'info',
      'Version selected locally',
      `${remoteId} → ${version}. The local registry metadata now reflects this version; nothing was deployed.`,
    );
  };

  const handleRollback = (remoteId: string): void => {
    const result = rollback(remoteId, environment);
    setPendingRollback(null);
    if (!result.ok) {
      toast('error', 'Rollback not available', result.error);
      return;
    }
    recordVersionChange(remoteId, result.toVersion);
    toast(
      'success',
      'Rollback simulated',
      `${remoteId} moved to ${result.toVersion} in local configuration only.`,
    );
  };

  const handleCandidate = (remoteId: string, version: string, notes: string): void => {
    addCandidate(remoteId, version, environment, notes || 'Candidate created locally.');
    selectVersion(remoteId, version, environment);
    recordVersionChange(remoteId, version);
    setCandidateFor(null);
    setCandidateNotes('');
    toast(
      'success',
      'Candidate version recorded',
      `${remoteId} ${version} is now selected locally.`,
    );
  };

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Operations"
        title="Release Manager"
        description="Inspect the synthetic release history, compare the locally selected version with each remote's registry metadata, and simulate moving between versions."
      />

      <Alert tone="warn" title="Local simulation only">
        <p>
          ModuleMesh is frontend-only. Selecting a version or simulating a rollback edits local
          release state and registry metadata. It does not build, publish, deploy or roll back
          anything on any server.
        </p>
      </Alert>

      <div className={shared.toolbar}>
        <Select
          value={remoteFilter}
          onChange={(event) => setRemoteFilter(event.target.value)}
          aria-label="Filter by remote"
        >
          <option value="all">All remotes</option>
          {remotes.map((remote) => (
            <option key={remote.id} value={remote.id}>
              {remote.displayName}
            </option>
          ))}
        </Select>
        <Select
          value={environment}
          onChange={(event) => setEnvironment(event.target.value as Environment)}
          aria-label="Environment"
        >
          <option value="local">local</option>
          <option value="staging">staging</option>
          <option value="production">production</option>
        </Select>
        <div className={shared.searchBox}>
          <Search size={14} aria-hidden="true" />
          <Input
            className={shared.searchInput}
            placeholder="Search versions, notes, status…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search releases"
          />
        </div>
      </div>

      <div className={styles.remoteGrid}>
        {remotes.map((remote) => {
          const current = selected[remote.id] ?? remote.version;
          const candidate = nextVersion(current);
          const remoteReleases = releases.filter((release) => release.remoteId === remote.id);
          return (
            <Card
              key={remote.id}
              title={remote.displayName}
              subtitle={`Registered version: ${remote.version}`}
              actions={
                <Badge tone="info" dot>
                  selected {current}
                </Badge>
              }
            >
              <div className={styles.versionRow}>
                <div>
                  <p className={styles.versionLabel}>Locally selected</p>
                  <p className={styles.versionValue}>{current}</p>
                </div>
                <GitBranch size={18} className={shared.faint} aria-hidden="true" />
                <div>
                  <p className={styles.versionLabel}>Registry metadata</p>
                  <p className={styles.versionValue}>{remote.version}</p>
                </div>
              </div>
              <div className={styles.actions}>
                <Button
                  size="sm"
                  onClick={() =>
                    handleSelect(
                      remote.id,
                      current === remote.version ? remote.version : remote.version,
                    )
                  }
                  disabled={current === remote.version}
                >
                  Use registry version
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Upload size={13} />}
                  onClick={() => handleSelect(remote.id, candidate)}
                >
                  Simulate upgrading to {candidate}
                </Button>
                <Button
                  size="sm"
                  icon={<RotateCcw size={13} />}
                  onClick={() => setPendingRollback(remote.id)}
                >
                  Simulate rollback
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setCandidateFor(remote.id);
                    setCandidateNotes('');
                  }}
                >
                  Add candidate release note
                </Button>
              </div>
              <p className={shared.faint} style={{ display: 'block', marginTop: 10 }}>
                {remoteReleases.length} release{remoteReleases.length === 1 ? '' : 's'} recorded for
                this remote · next candidate {candidate}
              </p>
            </Card>
          );
        })}
      </div>

      <Card
        title="Release timeline"
        subtitle="Synthetic build/release ledger · local simulation only"
        actions={
          <Badge tone="neutral">
            <History size={13} aria-hidden="true" />
            {sorted.length} entries
          </Badge>
        }
      >
        {sorted.length === 0 ? (
          <p className={shared.muted}>No releases match the current filters.</p>
        ) : (
          <div className={shared.tableWrap}>
            <table className={shared.table}>
              <thead>
                <tr>
                  <th scope="col">Published</th>
                  <th scope="col">Remote</th>
                  <th scope="col">Version</th>
                  <th scope="col">Environment</th>
                  <th scope="col">Status</th>
                  <th scope="col">Build duration</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((release) => (
                  <ReleaseRow
                    key={release.id}
                    release={release}
                    remoteName={
                      remotes.find((remote) => remote.id === release.remoteId)?.displayName ??
                      release.remoteId
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className={shared.faint} style={{ display: 'block', marginTop: 10 }}>
          Rollback simulation marks the current version as rolled-back locally and selects the
          previous minor version. No remote process was contacted.
        </p>
      </Card>

      <ConfirmDialog
        open={pendingRollback !== null}
        title="Simulate a rollback?"
        message={
          <>
            <strong>{remotes.find((remote) => remote.id === pendingRollback)?.displayName}</strong>{' '}
            will move to the previous minor version in local release state and registry metadata.
            This is a local simulation — it does not contact any server or deployment system.
          </>
        }
        confirmLabel="Simulate rollback"
        tone="primary"
        onCancel={() => setPendingRollback(null)}
        onConfirm={() => pendingRollback && handleRollback(pendingRollback)}
      />

      {candidateFor
        ? (() => {
            const remote = remotes.find((item) => item.id === candidateFor);
            if (!remote) return null;
            const version = nextVersion(selected[remote.id] ?? remote.version);
            return (
              <Modal
                open
                onClose={() => setCandidateFor(null)}
                title={`Add candidate release for ${remote.displayName}`}
                size="md"
                footer={
                  <>
                    <Button onClick={() => setCandidateFor(null)}>Cancel</Button>
                    <Button
                      variant="primary"
                      onClick={() => handleCandidate(remote.id, version, candidateNotes)}
                    >
                      Add candidate {version}
                    </Button>
                  </>
                }
              >
                <div className={styles.candidateForm}>
                  <Field label="Version">
                    <Input value={version} readOnly />
                  </Field>
                  <Field label="Release notes" hint="Stored locally in the release history.">
                    <textarea
                      className={styles.textarea}
                      rows={3}
                      value={candidateNotes}
                      onChange={(event) => setCandidateNotes(event.target.value)}
                      placeholder="What changed in this candidate?"
                    />
                  </Field>
                  <p className={shared.faint}>
                    Adding a candidate also selects it locally. Nothing is deployed.
                  </p>
                </div>
              </Modal>
            );
          })()
        : null}
    </div>
  );
}

function ReleaseRow({ release, remoteName }: { release: Release; remoteName: string }) {
  return (
    <tr>
      <th scope="row">{formatDateTime(release.publishedAt)}</th>
      <td>{remoteName}</td>
      <td className={shared.mono}>{release.version}</td>
      <td>
        <Badge
          tone={
            release.environment === 'production'
              ? 'violet'
              : release.environment === 'staging'
                ? 'info'
                : 'neutral'
          }
        >
          {release.environment}
        </Badge>
      </td>
      <td>
        <Badge
          tone={
            release.status === 'verified'
              ? 'accent'
              : release.status === 'rolled-back'
                ? 'warn'
                : 'info'
          }
        >
          {release.status}
        </Badge>
      </td>
      <td className={shared.muted}>
        {Math.floor(release.durationMs / 60000)}m {Math.round((release.durationMs % 60000) / 1000)}s
      </td>
      <td className={shared.muted} style={{ maxWidth: 340 }}>
        {release.notes}
      </td>
    </tr>
  );
}
