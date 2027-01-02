import { useState, type ReactNode } from 'react';
import { BookOpen, Code2, ShieldAlert } from 'lucide-react';
import { PageHeader, Select } from '../components/ui';
import shared from './pages.module.css';
import styles from './DocsPage.module.css';

type Topic =
  | 'overview'
  | 'runtime'
  | 'shared'
  | 'state'
  | 'events'
  | 'routing'
  | 'css'
  | 'security'
  | 'adding';

const TOPICS: Array<{ id: Topic; label: string }> = [
  { id: 'overview', label: 'Architecture overview' },
  { id: 'runtime', label: 'Runtime loading' },
  { id: 'shared', label: 'Shared dependencies' },
  { id: 'state', label: 'State isolation' },
  { id: 'events', label: 'Event communication' },
  { id: 'routing', label: 'Routing boundary' },
  { id: 'css', label: 'CSS isolation' },
  { id: 'security', label: 'Security limitations' },
  { id: 'adding', label: 'Adding a remote' },
];

export default function DocsPage() {
  const [topic, setTopic] = useState<Topic>('overview');
  return (
    <div className={shared.stack}>
      <PageHeader
        eyebrow="Operations"
        title="Developer Documentation"
        description="How ModuleMesh is actually assembled. Examples match the code in this repository rather than generic Module Federation pseudocode."
        actions={
          <span className={styles.docMark}>
            <BookOpen size={14} aria-hidden="true" /> In-repository implementation
          </span>
        }
      />
      <div className={styles.layout}>
        <aside className={styles.sidebar} aria-label="Documentation topics">
          <label className={styles.mobileLabel} htmlFor="doc-topic">
            Documentation topic
          </label>
          <Select
            id="doc-topic"
            className={styles.mobileSelect}
            value={topic}
            onChange={(event) => setTopic(event.target.value as Topic)}
          >
            {TOPICS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </Select>
          <nav className={styles.topicNav}>
            {TOPICS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`${styles.topicButton} ${topic === item.id ? styles.topicActive : ''}`.trim()}
                onClick={() => setTopic(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>
        <article className={styles.article}>
          {topic === 'overview' ? <OverviewDoc /> : null}
          {topic === 'runtime' ? <RuntimeDoc /> : null}
          {topic === 'shared' ? <SharedDoc /> : null}
          {topic === 'state' ? <StateDoc /> : null}
          {topic === 'events' ? <EventsDoc /> : null}
          {topic === 'routing' ? <RoutingDoc /> : null}
          {topic === 'css' ? <CssDoc /> : null}
          {topic === 'security' ? <SecurityDoc /> : null}
          {topic === 'adding' ? <AddingDoc /> : null}
        </article>
      </div>
    </div>
  );
}

function Heading({ children, id }: { children: string; id?: string }) {
  return (
    <h2 id={id} className={styles.heading}>
      {children}
    </h2>
  );
}
function Subheading({ children }: { children: string }) {
  return <h3 className={styles.subheading}>{children}</h3>;
}
function P({ children }: { children: ReactNode }) {
  return <p className={styles.paragraph}>{children}</p>;
}
function CodeBlock({ children }: { children: string }) {
  return (
    <pre className={shared.codePanel}>
      <code>{children}</code>
    </pre>
  );
}
function DocCallout({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.callout}>
      {icon ?? <Code2 size={15} aria-hidden="true" />}
      {children}
    </div>
  );
}

function OverviewDoc() {
  return (
    <>
      <Heading>Architecture overview</Heading>
      <P>
        ModuleMesh is a frontend-only monorepo with one React host and three independently built
        Vite applications. Each remote emits its own production assets and a Module Federation
        manifest. The host fetches those assets lazily when a route is visited.
      </P>
      <Subheading>System boundary</Subheading>
      <CodeBlock>{`Host shell (apps/host)
  ├─ Registry + trust decision (LocalStorage)
  ├─ FederationManager → @module-federation/enhanced/runtime
  ├─ Single BrowserRouter (host owns top-level paths)
  ├─ Typed EventBus (Zod validates before publish)
  └─ CSS design tokens (controlled :root custom properties)
       │
       ├─ remote_workspace  (apps/remote-workspace)  /workspace/*
       ├─ remote_incidents  (apps/remote-incidents)  /incidents/*
       └─ remote_insights   (apps/remote-insights)   /insights/*`}</CodeBlock>
      <Subheading>Repository map</Subheading>
      <ul className={styles.list}>
        <li>
          <code>apps/host</code> — host shell, control plane pages and runtime manager adapter.
        </li>
        <li>
          <code>apps/remote-workspace</code> — project/task workflow with its own Zustand store.
        </li>
        <li>
          <code>apps/remote-incidents</code> — incident workflow and resolution timeline.
        </li>
        <li>
          <code>apps/remote-insights</code> — deterministic synthetic analytics and CSV export.
        </li>
        <li>
          <code>packages/contracts</code> — registry schemas, domain types, dependency and route
          rules.
        </li>
        <li>
          <code>packages/event-contracts</code> — typed event contracts + validated event bus.
        </li>
        <li>
          <code>packages/federation-utils</code> — federation runtime boundary and typed manager.
        </li>
        <li>
          <code>packages/design-tokens</code> — shared CSS custom properties, no global component
          selectors.
        </li>
      </ul>
    </>
  );
}

function RuntimeDoc() {
  return (
    <>
      <Heading>Runtime loading lifecycle</Heading>
      <P>
        The host's <code>FederationManager</code> keeps federation calls out of page components. It
        imports the Module Federation runtime lazily, registers the remote from its manifest URL,
        calls the runtime's <code>loadRemote</code>, checks the returned export is a function, then
        stores a typed snapshot that React reads through <code>useSyncExternalStore</code>.
      </P>
      <CodeBlock>{`// apps/host/src/federation/manager.ts
export const federationManager = new ModuleFederationManager({
  adapter: createBrowserRuntimeAdapter(),
});

// pages call the manager, not the runtime directly
await federationManager.registerRemote(remote);
await federationManager.loadRemote(remote.id, './WorkspaceApp');`}</CodeBlock>
      <Subheading>Failure handling</Subheading>
      <P>
        Loading is bounded by a 15-second host timeout (wrapping the runtime promise). A remote
        error updates only that remote's snapshot. <code>RemoteOutlet</code> renders a loading
        skeleton or a retryable failure panel, and <code>RemoteBoundary</code> catches React render
        errors after a module has loaded. This prevents one remote from unmounting the whole shell.
      </P>
      <DocCallout icon={<ShieldAlert size={15} aria-hidden="true" />}>
        <span>
          Unloading detaches the React tree and advances a generation counter; it does not unload
          JavaScript from the browser. Federation caches modules by remote entry, and the runtime
          does not expose a public remove API.
        </span>
      </DocCallout>
    </>
  );
}

function SharedDoc() {
  return (
    <>
      <Heading>Shared dependencies</Heading>
      <P>
        The host shares only React, React DOM and React Router as singletons. React must be one
        runtime instance for hooks/context, and the router must be one instance so remotes use the
        host's navigation context. Zustand is intentionally not shared: each remote owns its own
        store.
      </P>
      <CodeBlock>{`// apps/host/vite.config.ts
shared: {
  react: { singleton: true },
  'react/': { singleton: true },
  'react-dom': { singleton: true },
  'react-dom/': { singleton: true },
  'react-router': { singleton: true },
}`}</CodeBlock>
      <P>
        The Dependency Inspector compares these host versions with the versions declared in each
        registry entry. It does not inspect a remote's package.json or parse its bundle; a missing
        declaration is reported as unknown metadata rather than guessed.
      </P>
    </>
  );
}

function StateDoc() {
  return (
    <>
      <Heading>State isolation</Heading>
      <P>
        Each remote constructs its own Zustand store in its own module graph and persists under a
        namespaced LocalStorage key: <code>mm:workspace:data:v1</code>,{' '}
        <code>mm:incidents:data:v1</code>. The host's settings and registry use separate versioned
        keys. A remote never imports another remote's store.
      </P>
      <P>
        When another application needs a small piece of information, the source can publish an
        explicit summary event (e.g. <code>workspace.summary</code>). The host validates its payload
        and records it. Consumers learn about the event, but they still do not gain access to the
        source store.
      </P>
    </>
  );
}

function EventsDoc() {
  return (
    <>
      <Heading>Event communication</Heading>
      <P>
        Contracts live in <code>packages/event-contracts</code>. The host passes remotes a{' '}
        <code>publishEvent</code> callback. That callback runs the payload through the event's Zod
        schema before delivery, and malformed payloads are visible in Diagnostics without reaching
        subscribers.
      </P>
      <CodeBlock>{`// A remote calls the host-provided callback
publishEvent?.({
  type: 'task.created',
  payload: { taskId, projectId, title },
  destination: 'all',
});

// The host bridge adds source and validates the contract
tryPublish({ ...input, source: 'workspace' });`}</CodeBlock>
      <P>
        The bus keeps a bounded local history. Only read-only message types can be replayed; task
        creation and incident status changes are not replayable because replaying them could
        duplicate a side effect.
      </P>
    </>
  );
}

function RoutingDoc() {
  return (
    <>
      <Heading>Routing boundary</Heading>
      <P>
        The host creates the only <code>BrowserRouter</code>. Its static route table maps{' '}
        <code>/workspace/*</code>, <code>/incidents/*</code> and <code>/insights/*</code> to remote
        outlets. Each outlet passes the full host pathname down as <code>routePath</code>; remote
        tabs choose their view from that value.
      </P>
      <P>
        Navigation is a callback the host provides to the remote. The host keeps its normal
        back/forward and direct-link behavior. The Route Sandbox runs deterministic namespace and
        duplicate-route checks against registry declarations.
      </P>
      <DocCallout>
        <span>
          Independent deployment of a remote does not require it to own browser history. It can
          render its standalone entry point without Router, or it can use host-provided route props
          when federated.
        </span>
      </DocCallout>
    </>
  );
}

function CssDoc() {
  return (
    <>
      <Heading>CSS isolation</Heading>
      <P>
        Component styles live in CSS Modules; Vite generates locally scoped class names. Each remote
        also uses a namespaced root class. The shared token package exports only custom properties,
        not resets or element selectors.
      </P>
      <P>
        CSS Modules help prevent accidental name collisions, but they do not isolate inherited
        styles, custom properties, DOM events, the JavaScript runtime or malicious CSS. They are a
        maintainability boundary, not a security sandbox. Shadow DOM could isolate more styles but
        complicates portals, shared tokens and developer tooling; this demo does not use it.
      </P>
    </>
  );
}

function SecurityDoc() {
  return (
    <>
      <Heading>Security limitations</Heading>
      <P>
        Federated remotes execute in the host page. A compromised remote can read or alter DOM, use
        same-origin browser APIs and observe global state. The origin trust checkbox records an
        operator decision but cannot enforce isolation. CORS controls whether a browser fetch is
        permitted; it does not make remote code safe.
      </P>
      <P>
        Remote URLs and imported JSON are validated; imports are size-bounded and never treated as
        executable code. User-generated copy is rendered as text, never injected as HTML. There are
        no credentials, authentication services or backend APIs in this project.
      </P>
      <DocCallout icon={<ShieldAlert size={15} aria-hidden="true" />}>
        <span>
          For untrusted third-party applications, use a carefully sandboxed iframe with a narrow
          postMessage protocol, separate origin and a reviewed permissions model. This is a
          different architecture from Module Federation and is not implemented here.
        </span>
      </DocCallout>
    </>
  );
}

function AddingDoc() {
  return (
    <>
      <Heading>Adding a remote</Heading>
      <ol className={styles.listOrdered}>
        <li>
          Create a new workspace app under <code>apps/remote-name</code> with its own package.json,
          Vite config, index.html and standalone entry point.
        </li>
        <li>
          Configure <code>federation()</code> with a unique <code>name</code>,{' '}
          <code>manifest: true</code>, an exposed component, and the shared React/router singletons.
        </li>
        <li>
          Use CSS Modules for app styles. Keep the remote's Zustand store and persistence namespace
          local.
        </li>
        <li>
          Build the remote and start its production preview server on a port. Open its standalone
          URL first.
        </li>
        <li>
          Register its manifest URL in Application Registry. Declare owner, version, dependencies,
          exposed modules and route namespace accurately.
        </li>
        <li>
          Review the origin trust warning. Then load it from Runtime Playground to verify the actual
          production artifact.
        </li>
        <li>
          Add route and dependency checks, tests, and a decision note for any shared contract
          changes.
        </li>
      </ol>
      <P>
        For this repository, run <code>pnpm --filter @modulemesh/remote-name build</code> to build
        one app, or <code>pnpm build</code> to build every package and application.
      </P>
    </>
  );
}
