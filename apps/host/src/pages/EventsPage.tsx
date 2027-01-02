import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, Play, Radio, Search, Trash2 } from 'lucide-react';
import {
  eventSchemas,
  type EventType,
  type EventSource,
  type EventDestination,
} from '@modulemesh/event-contracts';
import { useEventStore } from '../stores/events';
import { useRegistryStore } from '../stores/registry';
import {
  Alert,
  Badge,
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
} from '../components/ui';
import { toast } from '../stores/toast';
import { formatDateTime } from '../lib/format';
import shared from './pages.module.css';
import styles from './EventsPage.module.css';

const TYPES = Object.keys(eventSchemas) as EventType[];
const SOURCES: EventSource[] = ['host', 'workspace', 'incidents', 'insights', 'operator'];
const DESTINATIONS: EventDestination[] = ['host', 'all', 'workspace', 'incidents', 'insights'];

const PAYLOAD_HINTS: Record<EventType, string> = {
  'task.created': '{"taskId":"task-1","projectId":"proj-1","title":"Add event boundary"}',
  'task.updated': '{"taskId":"task-1","status":"review"}',
  'task.archived': '{"taskId":"task-1"}',
  'incident.created': '{"incidentId":"INC-2046","severity":"high","remoteId":"workspace"}',
  'incident.status.changed': '{"incidentId":"INC-2046","status":"investigating"}',
  'incident.resolved':
    '{"incidentId":"INC-2046","resolution":"Restarted the remote and verified the host load."}',
  'remote.status.changed': '{"remoteId":"workspace","status":"loaded"}',
  'release.selected': '{"remoteId":"workspace","version":"1.4.0","environment":"local"}',
  'navigation.requested': '{"path":"/workspace"}',
  'experiment.event': '{"note":"Playground event from the Event Bus inspector"}',
  'insights.exported': '{"format":"csv","rows":30,"range":"30d"}',
  'workspace.summary': '{"active":8,"done":3,"overdue":1}',
  'incidents.summary': '{"open":3,"critical":1,"resolved":2}',
  'insights.summary': '{"releases":10,"avgLoadMs":154}',
};

export default function EventsPage() {
  const events = useEventStore((state) => state.history);
  const failures = useEventStore((state) => state.failures);
  const publish = useEventStore((state) => state.publish);
  const tryPublish = useEventStore((state) => state.tryPublish);
  const replay = useEventStore((state) => state.replay);
  const clear = useEventStore((state) => state.clearHistory);
  const dismissFailure = useEventStore((state) => state.dismissFailure);
  const remotes = useRegistryStore((state) => state.remotes);
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<EventType | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<EventSource | 'all'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [eventType, setEventType] = useState<EventType>('experiment.event');
  const [source, setSource] = useState<EventSource>('operator');
  const [destination, setDestination] = useState<EventDestination>('all');
  const [payloadText, setPayloadText] = useState(PAYLOAD_HINTS['experiment.event']);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [invalidDemoOpen, setInvalidDemoOpen] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return events.filter((event) => {
      if (typeFilter !== 'all' && event.type !== typeFilter) return false;
      if (sourceFilter !== 'all' && event.source !== sourceFilter) return false;
      if (
        needle &&
        !`${event.type} ${event.source} ${event.destination} ${JSON.stringify(event.payload)}`
          .toLowerCase()
          .includes(needle)
      )
        return false;
      return true;
    });
  }, [events, query, typeFilter, sourceFilter]);

  const handlePublish = (): void => {
    let payload: unknown;
    try {
      payload = JSON.parse(payloadText);
    } catch {
      setComposeError('Payload is not valid JSON.');
      return;
    }
    try {
      publish({ type: eventType, payload, source, destination });
      setComposeError(null);
      setComposeOpen(false);
      toast('success', 'Event published', eventType);
    } catch (error) {
      setComposeError(error instanceof Error ? error.message : 'Event rejected.');
    }
  };

  const handleInvalidDemo = (): void => {
    tryPublish({
      type: 'task.created',
      payload: { taskId: 'task-demo', projectId: 'proj-demo', title: 42 },
      source: 'operator',
      destination: 'all',
    });
    setInvalidDemoOpen(false);
    toast(
      'info',
      'Invalid payload rejected',
      'The contract failure is visible below; no subscriber received it.',
    );
  };

  const handleReplay = (id: string): void => {
    const result = replay(id);
    if (!result.ok) toast('error', 'Replay rejected', result.error);
    else toast('success', 'Event replayed', 'Only read-only events can be replayed.');
  };

  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Control plane"
        title="Event Bus"
        description="Typed messages are the only cross-application communication mechanism. The host validates payloads at the boundary; remotes never import each other."
        actions={
          <>
            <Button onClick={() => setInvalidDemoOpen(true)} icon={<AlertTriangle size={14} />}>
              Invalid payload demo
            </Button>
            <Button
              variant="primary"
              onClick={() => setComposeOpen(true)}
              icon={<Play size={14} />}
            >
              Publish event
            </Button>
          </>
        }
      />

      <Alert tone="info" icon={<Radio size={16} />} title="Host-owned communication boundary">
        <p>
          Remotes receive a `publishEvent` callback from the host. The host checks each payload with
          its Zod contract before adding it to history or notifying subscribers. Domain-changing
          events are never replayed.
        </p>
      </Alert>

      <section className={shared.statGrid} aria-label="Event statistics">
        <div className={shared.stat}>
          <span className={shared.statLabel}>Events in history</span>
          <span className={shared.statValue}>{events.length}</span>
          <span className={shared.statHint}>Persisted locally, capped at 120</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Event contracts</span>
          <span className={shared.statValue}>{TYPES.length}</span>
          <span className={shared.statHint}>Typed + runtime-validated</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Contract failures</span>
          <span className={shared.statValue}>{failures.length}</span>
          <span className={shared.statHint}>Invalid payloads were not delivered</span>
        </div>
        <div className={shared.stat}>
          <span className={shared.statLabel}>Active applications</span>
          <span className={shared.statValue}>
            {remotes.filter((remote) => remote.enabled).length}
          </span>
          <span className={shared.statHint}>Can publish to this bus</span>
        </div>
      </section>

      <div className={shared.toolbar}>
        <div className={shared.searchBox}>
          <Search size={14} aria-hidden="true" />
          <Input
            className={shared.searchInput}
            placeholder="Search event type or payload…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search events"
          />
        </div>
        <Select
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value as EventType | 'all')}
          aria-label="Filter by event type"
        >
          <option value="all">All event types</option>
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </Select>
        <Select
          value={sourceFilter}
          onChange={(event) => setSourceFilter(event.target.value as EventSource | 'all')}
          aria-label="Filter by source"
        >
          <option value="all">All sources</option>
          {SOURCES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <div className={shared.spacer} />
        <Button
          size="sm"
          onClick={clear}
          icon={<Trash2 size={13} />}
          disabled={events.length === 0}
        >
          Clear history
        </Button>
      </div>

      {failures.length > 0 ? (
        <Card
          title="Contract failures"
          subtitle="Invalid events were rejected before any subscribers could receive them"
          actions={<Badge tone="danger">{failures.length} rejected</Badge>}
        >
          <ul className={shared.list}>
            {failures.map((failure, index) => (
              <li key={`${index}-${failure.reason}`} className={shared.listItem}>
                <span
                  className={shared.dot}
                  style={{ background: 'var(--mm-danger)' }}
                  aria-hidden="true"
                />
                <div className={shared.listMain}>
                  <p className={shared.listTitle}>{failure.reason}</p>
                  <p className={shared.listMeta}>
                    <code>{JSON.stringify(failure.input)}</code>
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => dismissFailure(index)}>
                  Dismiss
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card
        title="Event history"
        subtitle={`${filtered.length} event${filtered.length === 1 ? '' : 's'} match filters`}
      >
        {filtered.length === 0 ? (
          <p className={shared.muted}>
            No events to display. Publish one or open a remote application.
          </p>
        ) : (
          <div className={shared.tableWrap}>
            <table className={shared.table}>
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Type</th>
                  <th scope="col">Source → destination</th>
                  <th scope="col">Payload</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((event) => (
                  <tr key={event.id}>
                    <th scope="row">
                      {formatDateTime(event.timestamp)}
                      {event.replayed ? <span className={styles.replayTag}> replayed</span> : null}
                    </th>
                    <td className={shared.mono}>{event.type}</td>
                    <td>
                      <Badge tone="info">{event.source}</Badge> → <Badge>{event.destination}</Badge>
                    </td>
                    <td>
                      <code className={styles.payload}>{JSON.stringify(event.payload)}</code>
                    </td>
                    <td>
                      <Button
                        size="sm"
                        onClick={() => handleReplay(event.id)}
                        disabled={
                          event.type !== 'experiment.event' &&
                          event.type !== 'navigation.requested' &&
                          event.type !== 'workspace.summary' &&
                          event.type !== 'incidents.summary' &&
                          event.type !== 'insights.summary' &&
                          event.type !== 'insights.exported'
                        }
                      >
                        Replay
                      </Button>
                      {event.type === 'navigation.requested' ? (
                        <Button
                          size="sm"
                          onClick={() => {
                            const path = (event.payload as { path: string }).path;
                            navigate(path);
                          }}
                        >
                          Navigate
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Event contracts" subtitle="Payload shape validated at publish time">
        <div className={styles.contractGrid}>
          {TYPES.map((type) => (
            <div key={type} className={styles.contract}>
              <code>{type}</code>
              <span>{PAYLOAD_HINTS[type]}</span>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={composeOpen}
        onClose={() => {
          setComposeOpen(false);
          setComposeError(null);
        }}
        title="Publish an event"
        size="md"
        footer={
          <>
            <Button onClick={() => setComposeOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handlePublish}>
              Validate &amp; publish
            </Button>
          </>
        }
      >
        <div className={styles.compose}>
          <Field label="Event type">
            <Select
              value={eventType}
              onChange={(event) => {
                const next = event.target.value as EventType;
                setEventType(next);
                setPayloadText(PAYLOAD_HINTS[next]);
              }}
              aria-label="Event type"
            >
              {TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </Field>
          <div className={styles.row2}>
            <Field label="Source">
              <Select
                value={source}
                onChange={(event) => setSource(event.target.value as EventSource)}
              >
                {SOURCES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Destination">
              <Select
                value={destination}
                onChange={(event) => setDestination(event.target.value as EventDestination)}
              >
                {DESTINATIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field
            label="Payload (JSON)"
            hint="Payload is checked against the selected event contract before it is delivered."
          >
            <Textarea
              rows={5}
              value={payloadText}
              onChange={(event) => setPayloadText(event.target.value)}
            />
          </Field>
          {composeError ? (
            <Alert tone="danger" title="Event rejected">
              <p>{composeError}</p>
            </Alert>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={invalidDemoOpen}
        onClose={() => setInvalidDemoOpen(false)}
        title="Demonstrate payload rejection"
        size="sm"
        footer={
          <>
            <Button onClick={() => setInvalidDemoOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleInvalidDemo}>
              Send invalid payload
            </Button>
          </>
        }
      >
        <p className={shared.muted}>
          This publishes a <code>task.created</code> event with a numeric title. Zod will reject it
          at the boundary; no subscriber will receive it. The failure is recorded below.
        </p>
      </Modal>
    </div>
  );
}
