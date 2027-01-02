import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Plus, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import type {
  Environment,
  Incident,
  IncidentStatus,
  Priority,
  RemoteModuleProps,
} from '@modulemesh/contracts';
import { useIncidentStore, RUNBOOKS, type IncidentDraft } from './store';
import { incidentAssignees } from './seed';
import styles from './styles.module.css';

type Tab = 'incidents' | 'runbooks';
type SeverityFilter = 'all' | Priority;
type StatusFilter = 'all' | IncidentStatus;

const INCIDENT_REMOTES = [
  { id: 'workspace', label: 'Workspace Hub' },
  { id: 'incidents', label: 'Incident Desk' },
  { id: 'insights', label: 'Engineering Insights' },
  { id: 'host', label: 'Host shell' },
];

const SEVERITIES: Priority[] = ['low', 'medium', 'high', 'critical'];
const STATUSES: IncidentStatus[] = ['open', 'investigating', 'monitoring', 'resolved'];
const ENVIRONMENTS: Environment[] = ['local', 'staging', 'production'];

const STATUS_LABEL: Record<IncidentStatus, string> = {
  open: 'Open',
  investigating: 'Investigating',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
};

function publish(
  publishEvent: RemoteModuleProps['publishEvent'],
  type: string,
  payload: unknown,
): void {
  publishEvent?.({ type, payload, destination: 'all' });
}

function tabFromRoute(routePath: string | undefined): Tab {
  return routePath?.includes('/runbooks') ? 'runbooks' : 'incidents';
}

function incidentFromRoute(routePath: string | undefined): string | null {
  const match = routePath ? /\/incidents\/(INC-\d+)/i.exec(routePath) : null;
  return match?.[1]?.toUpperCase() ?? null;
}

export default function IncidentDeskApp({
  standalone = false,
  routePath,
  onNavigate,
  publishEvent,
}: RemoteModuleProps) {
  const [tabChoice, setTabChoice] = useState<{ route: string | undefined; tab: Tab } | null>(null);
  const tab: Tab =
    tabChoice && tabChoice.route === routePath ? tabChoice.tab : tabFromRoute(routePath);
  const setTab = (next: Tab): void => setTabChoice({ route: routePath, tab: next });
  const [selectedChoice, setSelectedChoice] = useState<{
    route: string | undefined;
    id: string | null;
  } | null>(null);
  const selectedId =
    selectedChoice && selectedChoice.route === routePath
      ? selectedChoice.id
      : incidentFromRoute(routePath);
  const setSelectedId = (id: string | null): void => setSelectedChoice({ route: routePath, id });
  const [query, setQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [creating, setCreating] = useState(false);
  const [note, setNote] = useState('');
  const [noteAuthor, setNoteAuthor] = useState<string>(incidentAssignees[0]);
  const [resolutionText, setResolutionText] = useState('');
  const [showResolve, setShowResolve] = useState(false);

  const incidents = useIncidentStore((state) => state.incidents);
  const addIncident = useIncidentStore((state) => state.addIncident);
  const addNote = useIncidentStore((state) => state.addNote);
  const setStatus = useIncidentStore((state) => state.setStatus);
  const resolveIncident = useIncidentStore((state) => state.resolveIncident);
  const deleteIncident = useIncidentStore((state) => state.deleteIncident);
  const reset = useIncidentStore((state) => state.reset);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return incidents.filter((incident) => {
      if (severityFilter !== 'all' && incident.severity !== severityFilter) return false;
      if (statusFilter !== 'all' && incident.status !== statusFilter) return false;
      if (
        needle &&
        !`${incident.id} ${incident.title} ${incident.summary} ${incident.service}`
          .toLowerCase()
          .includes(needle)
      )
        return false;
      return true;
    });
  }, [incidents, query, severityFilter, statusFilter]);

  // Keep the selection valid when filtering or deleting.
  const selected = useMemo<Incident | null>(() => {
    if (!filtered.some((incident) => incident.id === selectedId)) return filtered[0] ?? null;
    return filtered.find((incident) => incident.id === selectedId) ?? filtered[0] ?? null;
  }, [filtered, selectedId]);

  const stats = useMemo(() => {
    const open = incidents.filter((incident) => incident.status !== 'resolved').length;
    const critical = incidents.filter(
      (incident) => incident.severity === 'critical' && incident.status !== 'resolved',
    ).length;
    const investigating = incidents.filter(
      (incident) => incident.status === 'investigating',
    ).length;
    const resolved = incidents.filter((incident) => incident.status === 'resolved').length;
    return { open, critical, investigating, resolved };
  }, [incidents]);

  // Publish the read-only summary whenever it changes; the host never reads this store.
  useEffect(() => {
    publish(publishEvent, 'incidents.summary', {
      open: stats.open,
      critical: stats.critical,
      resolved: stats.resolved,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.open, stats.critical, stats.resolved]);

  const createIncident = (draft: IncidentDraft): void => {
    const incident = addIncident(draft);
    publish(publishEvent, 'incident.created', {
      incidentId: incident.id,
      severity: incident.severity,
      remoteId: incident.remoteId,
    });
    setSelectedId(incident.id);
    setCreating(false);
  };

  const changeStatus = (incident: Incident, status: IncidentStatus): void => {
    if (status === 'resolved') {
      setSelectedId(incident.id);
      setResolutionText(incident.resolution);
      setShowResolve(true);
      return;
    }
    setStatus(incident.id, status, noteAuthor);
    publish(publishEvent, 'incident.status.changed', { incidentId: incident.id, status });
  };

  const submitResolution = (): void => {
    if (!selected) return;
    const text = resolutionText.trim();
    if (text.length < 8) return;
    resolveIncident(selected.id, noteAuthor, text);
    publish(publishEvent, 'incident.status.changed', {
      incidentId: selected.id,
      status: 'resolved',
    });
    publish(publishEvent, 'incident.resolved', { incidentId: selected.id, resolution: text });
    setShowResolve(false);
    setResolutionText('');
  };

  const submitNote = (): void => {
    if (!selected) return;
    const text = note.trim();
    if (text.length < 2) return;
    addNote(selected.id, noteAuthor, text);
    setNote('');
  };

  const handleReset = (): void => {
    reset();
    setSelectedId(null);
    setShowResolve(false);
  };

  const remoteLabel = (id: string): string =>
    INCIDENT_REMOTES.find((item) => item.id === id)?.label ?? id;

  return (
    <div className={styles.root} data-standalone={standalone ? 'true' : undefined}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            {standalone ? 'Incident Desk · standalone build' : 'Remote application · Incident Desk'}
          </p>
          <h1 className={styles.title}>Failure investigation &amp; resolution</h1>
          <p className={styles.subtitle}>
            Demonstration incidents modelled on real Module Federation failure modes: missing
            remotes, version conflicts, unavailable servers and route clashes. All records are
            sample data stored locally.
          </p>
        </div>
        <div className={styles.actions}>
          {onNavigate ? (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnGhost}`}
              onClick={() => onNavigate('/incidents/runbooks')}
            >
              Runbooks
            </button>
          ) : null}
          <button type="button" className={styles.btn} onClick={handleReset}>
            <RotateCcw size={13} aria-hidden="true" /> Reset sample data
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setCreating(true)}
          >
            <Plus size={14} aria-hidden="true" /> New incident
          </button>
        </div>
      </header>

      <section className={styles.stats} aria-label="Incident statistics">
        <div className={styles.stat}>
          <p className={styles.statLabel}>Active</p>
          <p className={styles.statValue}>{stats.open}</p>
          <p className={styles.statHint}>{stats.investigating} investigating</p>
        </div>
        <div className={styles.stat}>
          <p className={styles.statLabel}>Critical &amp; active</p>
          <p
            className={styles.statValue}
            style={{ color: stats.critical > 0 ? 'var(--mm-danger)' : undefined }}
          >
            {stats.critical}
          </p>
          <p className={styles.statHint}>Highest priority queue</p>
        </div>
        <div className={styles.stat}>
          <p className={styles.statLabel}>Resolved</p>
          <p className={styles.statValue}>{stats.resolved}</p>
          <p className={styles.statHint}>With a recorded resolution</p>
        </div>
        <div className={styles.stat}>
          <p className={styles.statLabel}>Runbooks</p>
          <p className={styles.statValue}>{RUNBOOKS.length}</p>
          <p className={styles.statHint}>Linked from incidents</p>
        </div>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Incident Desk views">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'incidents'}
          className={`${styles.tab} ${tab === 'incidents' ? styles.tabActive : ''}`.trim()}
          onClick={() => setTab('incidents')}
        >
          Incidents ({incidents.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'runbooks'}
          className={`${styles.tab} ${tab === 'runbooks' ? styles.tabActive : ''}`.trim()}
          onClick={() => {
            setTab('runbooks');
            if (onNavigate) onNavigate('/incidents/runbooks');
          }}
        >
          Runbooks ({RUNBOOKS.length})
        </button>
      </div>

      {tab === 'runbooks' ? (
        <div className={styles.runbookList}>
          {RUNBOOKS.map((runbook) => (
            <section key={runbook.id} className={styles.runbook}>
              <h2 className={styles.runbookTitle}>
                <span className={styles.runbookId}>{runbook.id}</span>
                {runbook.title}
              </h2>
              <ol className={styles.steps}>
                {runbook.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div className={styles.search}>
              <Search size={14} className={styles.searchIcon} aria-hidden="true" />
              <input
                className={styles.input}
                placeholder="Search incidents by id, title or service…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search incidents"
              />
            </div>
            <select
              className={styles.select}
              value={severityFilter}
              onChange={(event) => setSeverityFilter(event.target.value as SeverityFilter)}
              aria-label="Filter by severity"
            >
              <option value="all">Any severity</option>
              {SEVERITIES.map((severity) => (
                <option key={severity} value={severity}>
                  {severity[0]!.toUpperCase() + severity.slice(1)}
                </option>
              ))}
            </select>
            <select
              className={styles.select}
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              aria-label="Filter by status"
            >
              <option value="all">Any status</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.layout}>
            <ul
              className={styles.list}
              aria-label="Incidents"
              style={{ listStyle: 'none', margin: 0, padding: 0 }}
            >
              {filtered.length === 0 ? (
                <li>
                  <p className={styles.empty}>No incidents match the current filters.</p>
                </li>
              ) : (
                filtered.map((incident) => (
                  <li key={incident.id}>
                    <button
                      type="button"
                      className={`${styles.item} ${selected?.id === incident.id ? styles.itemActive : ''}`.trim()}
                      onClick={() => setSelectedId(incident.id)}
                      aria-pressed={selected?.id === incident.id}
                    >
                      <span className={styles.itemTop}>
                        <span className={styles.id}>{incident.id}</span>
                        <span
                          className={`${styles.badge} ${styles[`sev${incident.severity[0]!.toUpperCase()}${incident.severity.slice(1)}`]}`}
                        >
                          {incident.severity}
                        </span>
                        <span
                          className={`${styles.badge} ${styles[`st${incident.status[0]!.toUpperCase()}${incident.status.slice(1)}`]}`}
                        >
                          {STATUS_LABEL[incident.status]}
                        </span>
                        <span className={styles.id} style={{ marginLeft: 'auto' }}>
                          {incident.environment}
                        </span>
                      </span>
                      <span className={styles.itemTitle}>{incident.title}</span>
                      <span className={styles.itemSummary}>{incident.summary}</span>
                      <span className={styles.itemMeta}>
                        <span>{incident.service}</span>
                        <span>Assignee: {incident.assignee}</span>
                        <span>Updated {formatWhen(incident.updatedAt)}</span>
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>

            {selected ? (
              <IncidentDetail
                incident={selected}
                remoteLabel={remoteLabel(selected.remoteId)}
                note={note}
                setNote={setNote}
                noteAuthor={noteAuthor}
                setNoteAuthor={setNoteAuthor}
                onAddNote={submitNote}
                onChangeStatus={(status) => changeStatus(selected, status)}
                showResolve={showResolve}
                setShowResolve={setShowResolve}
                resolutionText={resolutionText}
                setResolutionText={setResolutionText}
                onSubmitResolution={submitResolution}
                onDelete={() => {
                  deleteIncident(selected.id);
                  setSelectedId(null);
                }}
              />
            ) : (
              <aside className={styles.detail}>
                <p className={styles.empty}>
                  Select an incident to view its investigation timeline.
                </p>
              </aside>
            )}
          </div>
        </>
      )}

      {creating ? (
        <CreateIncidentModal onClose={() => setCreating(false)} onCreate={createIncident} />
      ) : null}
    </div>
  );
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function IncidentDetail({
  incident,
  remoteLabel,
  note,
  setNote,
  noteAuthor,
  setNoteAuthor,
  onAddNote,
  onChangeStatus,
  showResolve,
  setShowResolve,
  resolutionText,
  setResolutionText,
  onSubmitResolution,
  onDelete,
}: {
  incident: Incident;
  remoteLabel: string;
  note: string;
  setNote: (value: string) => void;
  noteAuthor: string;
  setNoteAuthor: (value: string) => void;
  onAddNote: () => void;
  onChangeStatus: (status: IncidentStatus) => void;
  showResolve: boolean;
  setShowResolve: (value: boolean) => void;
  resolutionText: string;
  setResolutionText: (value: string) => void;
  onSubmitResolution: () => void;
  onDelete: () => void;
}) {
  const runbook = RUNBOOKS.find((item) => item.id === incident.runbook);
  return (
    <aside className={styles.detail} aria-label={`Incident ${incident.id} detail`}>
      <div className={styles.detailHead}>
        <span className={styles.id}>{incident.id}</span>
        <span
          className={`${styles.badge} ${styles[`sev${incident.severity[0]!.toUpperCase()}${incident.severity.slice(1)}`]}`}
        >
          {incident.severity}
        </span>
        <span
          className={`${styles.badge} ${styles[`st${incident.status[0]!.toUpperCase()}${incident.status.slice(1)}`]}`}
        >
          {STATUS_LABEL[incident.status]}
        </span>
      </div>
      <h2 className={styles.detailTitle}>{incident.title}</h2>
      <p className={styles.detailSummary}>{incident.summary}</p>

      <dl className={styles.meta}>
        <div>
          <dt className={styles.metaLabel}>Assignee</dt>
          <dd className={styles.metaValue}>{incident.assignee}</dd>
        </div>
        <div>
          <dt className={styles.metaLabel}>Service / owner</dt>
          <dd className={styles.metaValue}>{incident.service}</dd>
        </div>
        <div>
          <dt className={styles.metaLabel}>Related application</dt>
          <dd className={styles.metaValue}>
            {remoteLabel} ({incident.remoteId})
          </dd>
        </div>
        <div>
          <dt className={styles.metaLabel}>Environment</dt>
          <dd className={styles.metaValue}>{incident.environment}</dd>
        </div>
        <div>
          <dt className={styles.metaLabel}>Runbook</dt>
          <dd className={styles.metaValue}>
            {runbook ? `${runbook.id} — ${runbook.title}` : incident.runbook || 'None'}
          </dd>
        </div>
        <div>
          <dt className={styles.metaLabel}>Scenario</dt>
          <dd className={styles.metaValue}>{incident.scenario.replaceAll('-', ' ')}</dd>
        </div>
        <div>
          <dt className={styles.metaLabel}>Opened</dt>
          <dd className={styles.metaValue}>{formatWhen(incident.createdAt)}</dd>
        </div>
        <div>
          <dt className={styles.metaLabel}>Last update</dt>
          <dd className={styles.metaValue}>{formatWhen(incident.updatedAt)}</dd>
        </div>
      </dl>

      {incident.resolution ? (
        <div className={styles.contractNote}>
          <strong>Resolution.</strong> {incident.resolution}
        </div>
      ) : null}

      <div>
        <p className={styles.sectionTitle} style={{ marginBottom: 10 }}>
          Resolution workflow
        </p>
        <div className={styles.fieldRow}>
          <label className={styles.metaLabel} htmlFor="inc-act-as">
            Acting as
          </label>
          <select
            id="inc-act-as"
            className={styles.select}
            value={noteAuthor}
            onChange={(event) => setNoteAuthor(event.target.value)}
            aria-label="Acting as"
          >
            {incidentAssignees.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <label className={styles.metaLabel} htmlFor="inc-status">
            Status
          </label>
          <select
            id="inc-status"
            className={styles.select}
            value={incident.status}
            onChange={(event) => onChangeStatus(event.target.value as IncidentStatus)}
            aria-label="Change incident status"
          >
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABEL[status]}
              </option>
            ))}
          </select>
          {incident.status !== 'resolved' ? (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnPrimary}`}
              onClick={() => setShowResolve(!showResolve)}
            >
              <CheckCircle2 size={13} aria-hidden="true" /> Resolve…
            </button>
          ) : null}
        </div>

        {showResolve && incident.status !== 'resolved' ? (
          <div className={styles.noteForm} style={{ marginTop: 10 }}>
            <label className={styles.label} htmlFor="inc-resolution">
              Resolution record (required to resolve)
            </label>
            <textarea
              id="inc-resolution"
              className={styles.textarea}
              value={resolutionText}
              onChange={(event) => setResolutionText(event.target.value)}
              placeholder="What fixed the incident? Include the change and how it was verified."
            />
            <div className={styles.fieldRow}>
              <button
                type="button"
                className={`${styles.btn} ${styles.btnPrimary}`}
                disabled={resolutionText.trim().length < 8}
                onClick={onSubmitResolution}
              >
                Record resolution
              </button>
              <button type="button" className={styles.btn} onClick={() => setShowResolve(false)}>
                Cancel
              </button>
              {resolutionText.trim().length < 8 ? (
                <span className={styles.error}>At least 8 characters.</span>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div>
        <p className={styles.sectionTitle} style={{ marginBottom: 10 }}>
          Investigation timeline
        </p>
        <ol className={styles.timeline}>
          {[...incident.timeline].reverse().map((update) => (
            <li key={update.id} className={styles.timelineItem}>
              <span
                className={`${styles.timelineDot} ${update.kind === 'resolution' ? styles.dotResolution : update.kind === 'status' ? styles.dotStatus : ''}`.trim()}
                aria-hidden="true"
              />
              <p className={styles.timelineText}>{update.text}</p>
              <p className={styles.timelineMeta}>
                {update.author} · {update.kind} · {formatWhen(update.at)}
              </p>
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.noteForm}>
        <label className={styles.label} htmlFor="inc-note">
          Add investigation note
        </label>
        <textarea
          id="inc-note"
          className={styles.textarea}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Observation, hypothesis or next step…"
        />
        <div className={styles.fieldRow}>
          <button
            type="button"
            className={styles.btn}
            disabled={note.trim().length < 2}
            onClick={onAddNote}
          >
            <Clock size={13} aria-hidden="true" /> Add note
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnDanger}`}
            onClick={onDelete}
            style={{ marginLeft: 'auto' }}
          >
            Delete incident
          </button>
        </div>
      </div>
    </aside>
  );
}

function CreateIncidentModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (draft: IncidentDraft) => void;
}) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [severity, setSeverity] = useState<Priority>('medium');
  const [assignee, setAssignee] = useState<string>(incidentAssignees[0]);
  const [remoteId, setRemoteId] = useState('workspace');
  const [environment, setEnvironment] = useState<Environment>('local');
  const [runbook, setRunbook] = useState(RUNBOOKS[0]!.id);
  const [scenario, setScenario] = useState('remote-module-fails-to-load');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (): void => {
    const next: Record<string, string> = {};
    if (title.trim().length < 5) next.title = 'Enter a title of at least 5 characters.';
    if (summary.trim().length < 10)
      next.summary = 'Describe the failure in at least 10 characters.';
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const service = INCIDENT_REMOTES.find((item) => item.id === remoteId)?.label ?? remoteId;
    onCreate({
      title: title.trim(),
      summary: summary.trim(),
      severity,
      assignee,
      service,
      remoteId,
      environment,
      runbook,
      scenario,
    });
  };

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'var(--mm-overlay)',
        zIndex: 'var(--mm-z-modal)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New incident"
        style={{
          width: 'min(640px, 100%)',
          maxHeight: 'calc(100vh - 48px)',
          overflowY: 'auto',
          background: 'var(--mm-surface)',
          border: '1px solid var(--mm-border)',
          borderRadius: 'var(--mm-radius-lg)',
          padding: 20,
          boxShadow: 'var(--mm-shadow)',
        }}
      >
        <h2 style={{ fontFamily: 'var(--mm-font-display)', fontSize: 16, marginBottom: 14 }}>
          New incident
        </h2>
        <div className={styles.form}>
          <div className={`${styles.field} ${styles.formFull}`}>
            <label className={styles.label} htmlFor="inc-title">
              Title
            </label>
            <input
              id="inc-title"
              className={styles.inputPlain}
              style={{ paddingLeft: 10 }}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            {errors.title ? (
              <p className={styles.error} role="alert">
                {errors.title}
              </p>
            ) : null}
          </div>
          <div className={`${styles.field} ${styles.formFull}`}>
            <label className={styles.label} htmlFor="inc-summary">
              Summary
            </label>
            <textarea
              id="inc-summary"
              className={styles.textarea}
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
            />
            {errors.summary ? (
              <p className={styles.error} role="alert">
                {errors.summary}
              </p>
            ) : null}
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="inc-severity">
              Severity
            </label>
            <select
              id="inc-severity"
              className={styles.select}
              style={{ width: '100%' }}
              value={severity}
              onChange={(event) => setSeverity(event.target.value as Priority)}
            >
              {SEVERITIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="inc-assignee">
              Assignee
            </label>
            <select
              id="inc-assignee"
              className={styles.select}
              style={{ width: '100%' }}
              value={assignee}
              onChange={(event) => setAssignee(event.target.value)}
            >
              {incidentAssignees.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="inc-remote">
              Related application
            </label>
            <select
              id="inc-remote"
              className={styles.select}
              style={{ width: '100%' }}
              value={remoteId}
              onChange={(event) => setRemoteId(event.target.value)}
            >
              {INCIDENT_REMOTES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="inc-env">
              Environment
            </label>
            <select
              id="inc-env"
              className={styles.select}
              style={{ width: '100%' }}
              value={environment}
              onChange={(event) => setEnvironment(event.target.value as Environment)}
            >
              {ENVIRONMENTS.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="inc-runbook">
              Runbook
            </label>
            <select
              id="inc-runbook"
              className={styles.select}
              style={{ width: '100%' }}
              value={runbook}
              onChange={(event) => setRunbook(event.target.value)}
            >
              {RUNBOOKS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} — {item.title}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="inc-scenario">
              Failure scenario
            </label>
            <select
              id="inc-scenario"
              className={styles.select}
              style={{ width: '100%' }}
              value={scenario}
              onChange={(event) => setScenario(event.target.value)}
            >
              <option value="remote-module-fails-to-load">Remote module fails to load</option>
              <option value="shared-dependency-version-conflict">
                Shared dependency version conflict
              </option>
              <option value="deployment-compatibility-issue">Deployment compatibility issue</option>
              <option value="remote-application-unavailable">Remote application unavailable</option>
              <option value="route-conflict">Route conflict</option>
            </select>
          </div>
          <div
            className={`${styles.fieldRow} ${styles.formFull}`}
            style={{ justifyContent: 'flex-end' }}
          >
            <button type="button" className={styles.btn} onClick={onClose}>
              Cancel
            </button>
            <button type="button" className={`${styles.btn} ${styles.btnPrimary}`} onClick={submit}>
              <ShieldAlert size={13} aria-hidden="true" /> Create incident
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
