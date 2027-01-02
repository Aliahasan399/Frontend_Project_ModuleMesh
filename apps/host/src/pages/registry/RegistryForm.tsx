import { useState, type FormEvent } from 'react';
import { remoteConfigSchema, type Environment, type RemoteConfig } from '@modulemesh/contracts';
import { Alert, Button, Field, Input, Select, Textarea } from '../../components/ui';
import { isTrustedOrigin } from '@modulemesh/federation-utils';
import styles from './RegistryForm.module.css';

export function RegistryForm({
  initial,
  isNew,
  existingIds,
  existingNames,
  onSubmit,
  onCancel,
}: {
  initial: RemoteConfig;
  isNew: boolean;
  existingIds: string[];
  existingNames: string[];
  onSubmit: (remote: RemoteConfig) => { ok: boolean; errors?: Record<string, string> };
  onCancel: () => void;
}) {
  const [form, setForm] = useState<RemoteConfig>(() => structuredClone(initial));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showTrust, setShowTrust] = useState(false);

  const originTrusted = isTrustedOrigin(form.entry, form.trusted);
  const externalOrigin = (() => {
    try {
      const origin = new URL(form.entry).origin;
      return !origin.startsWith('http://localhost:') && !origin.startsWith('http://127.0.0.1:');
    } catch {
      return true;
    }
  })();

  const set = <K extends keyof RemoteConfig>(key: K, value: RemoteConfig[K]): void => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      const next = { ...current };
      delete next[String(key)];
      return next;
    });
  };

  const parseList = (value: string): string[] =>
    value
      .split(/[,\n]/)
      .map((item) => item.trim())
      .filter(Boolean);

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (existingIds.includes(form.id) && (isNew || form.id !== initial.id))
      nextErrors.id = 'This id is already used by another remote.';
    if (existingNames.includes(form.name) && (isNew || form.name !== initial.name))
      nextErrors.name = 'This federation name is already used by another remote.';

    const parsed = remoteConfigSchema.safeParse(form);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.') || 'form';
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const result = onSubmit(form);
    if (!result.ok) {
      setErrors(result.errors ?? { form: 'Could not save the remote.' });
    }
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      {Object.keys(errors).length > 0 ? (
        <Alert tone="danger" title="Configuration needs attention">
          <ul className={styles.errorList}>
            {Object.entries(errors).map(([key, message]) => (
              <li key={key}>
                <strong>{key}</strong>: {message}
              </li>
            ))}
          </ul>
        </Alert>
      ) : null}

      <div className={styles.row2}>
        <Field
          label="Registry id"
          hint="Lowercase letters, numbers and hyphens. Stable local key."
          error={errors.id}
          required
        >
          <Input
            value={form.id}
            onChange={(event) => set('id', event.target.value)}
            placeholder="workspace"
          />
        </Field>
        <Field
          label="Federation name"
          hint="Must match `name` in the remote's federation config."
          error={errors.name}
          required
        >
          <Input
            value={form.name}
            onChange={(event) => set('name', event.target.value)}
            placeholder="remote_workspace"
          />
        </Field>
      </div>

      <div className={styles.row2}>
        <Field label="Display name" error={errors.displayName} required>
          <Input
            value={form.displayName}
            onChange={(event) => set('displayName', event.target.value)}
            placeholder="Workspace Hub"
          />
        </Field>
        <Field label="Version" hint="Semantic version metadata." error={errors.version} required>
          <Input
            value={form.version}
            onChange={(event) => set('version', event.target.value)}
            placeholder="1.0.0"
          />
        </Field>
      </div>

      <Field label="Description" error={errors.description}>
        <Textarea
          value={form.description}
          onChange={(event) => set('description', event.target.value)}
          maxLength={280}
        />
      </Field>

      <Field
        label="Remote entry URL"
        hint="For this Vite plugin, use the generated `mf-manifest.json` URL. The entry must be HTTP or HTTPS."
        error={errors.entry}
        required
      >
        <Input
          value={form.entry}
          onChange={(event) => set('entry', event.target.value)}
          placeholder="http://localhost:5001/mf-manifest.json"
        />
      </Field>

      {externalOrigin && !originTrusted ? (
        <Alert tone="warn" icon={<ShieldIcon />} title="This origin is not trusted">
          <p>
            Loading this entry executes its JavaScript inside the ModuleMesh page. Only continue if
            you own or have reviewed this origin. CORS does not make a remote safe.
          </p>
          {!showTrust ? (
            <Button size="sm" onClick={() => setShowTrust(true)}>
              Acknowledge origin risk
            </Button>
          ) : (
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={form.trusted}
                onChange={(event) => set('trusted', event.target.checked)}
              />
              <span>I reviewed this origin and trust its code to run in this browser page.</span>
            </label>
          )}
        </Alert>
      ) : null}

      <div className={styles.row3}>
        <Field label="Environment" error={errors.environment}>
          <Select
            value={form.environment}
            onChange={(event) => set('environment', event.target.value as Environment)}
          >
            <option value="local">local</option>
            <option value="staging">staging</option>
            <option value="production">production</option>
          </Select>
        </Field>
        <Field label="Build tool" error={errors.buildTool}>
          <Input
            value={form.buildTool}
            onChange={(event) => set('buildTool', event.target.value)}
          />
        </Field>
        <Field label="Owner team" error={errors.owner} required>
          <Input
            value={form.owner}
            onChange={(event) => set('owner', event.target.value)}
            placeholder="Frontend Platform"
          />
        </Field>
      </div>

      <div className={styles.row2}>
        <Field
          label="Exposed modules"
          hint="Comma-separated, e.g. ./WorkspaceApp"
          error={errors.exposedModules}
          required
        >
          <Input
            value={form.exposedModules.join(', ')}
            onChange={(event) => set('exposedModules', parseList(event.target.value))}
            placeholder="./App"
          />
        </Field>
        <Field label="Routes" hint="Comma-separated route namespace paths." error={errors.routes}>
          <Input
            value={form.routes.join(', ')}
            onChange={(event) => set('routes', parseList(event.target.value))}
            placeholder="/workspace, /workspace/projects"
          />
        </Field>
      </div>

      <div className={styles.row3}>
        <Field label="Bundle size (KB)" error={errors.bundleSizeKb}>
          <Input
            type="number"
            min="0"
            value={form.bundleSizeKb}
            onChange={(event) => set('bundleSizeKb', Number(event.target.value))}
          />
        </Field>
        <Field label="Build duration (ms)" error={errors.buildDurationMs}>
          <Input
            type="number"
            min="0"
            value={form.buildDurationMs}
            onChange={(event) => set('buildDurationMs', Number(event.target.value))}
          />
        </Field>
        <Field label="Last built at (ISO)" error={errors.lastBuiltAt}>
          <Input
            value={form.lastBuiltAt}
            onChange={(event) => set('lastBuiltAt', event.target.value)}
          />
        </Field>
      </div>

      <Field
        label="Declared dependencies"
        hint="JSON object of package name to version. Only declared metadata is analysed."
      >
        <Textarea
          rows={3}
          value={JSON.stringify(form.dependencies, null, 2)}
          onChange={(event) => {
            try {
              const parsed: unknown = JSON.parse(event.target.value);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
                set('dependencies', parsed as Record<string, string>);
              setErrors((current) => ({ ...current, dependencies: '' }));
            } catch {
              setErrors((current) => ({ ...current, dependencies: 'Enter valid JSON.' }));
            }
          }}
          aria-invalid={Boolean(errors.dependencies)}
        />
        {errors.dependencies ? (
          <span className={styles.fieldError}>{errors.dependencies}</span>
        ) : null}
      </Field>

      <Field
        label="Shared dependency declarations"
        hint={'JSON object, e.g. { "react": { "version": "19.3.1", "singleton": true } }'}
      >
        <Textarea
          rows={3}
          value={JSON.stringify(form.sharedDependencies, null, 2)}
          onChange={(event) => {
            try {
              const parsed: unknown = JSON.parse(event.target.value);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
                set('sharedDependencies', parsed as RemoteConfig['sharedDependencies']);
              setErrors((current) => ({ ...current, sharedDependencies: '' }));
            } catch {
              setErrors((current) => ({ ...current, sharedDependencies: 'Enter valid JSON.' }));
            }
          }}
          aria-invalid={Boolean(errors.sharedDependencies)}
        />
        {errors.sharedDependencies ? (
          <span className={styles.fieldError}>{errors.sharedDependencies}</span>
        ) : null}
      </Field>

      <div className={styles.flags}>
        <label className={styles.checkboxLabel}>
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(event) => set('enabled', event.target.checked)}
          />
          <span>Enabled — this remote may load from the host.</span>
        </label>
        {form.trusted ? (
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={form.trusted}
              onChange={(event) => set('trusted', event.target.checked)}
            />
            <span>Origin trust acknowledged.</span>
          </label>
        ) : null}
      </div>

      <footer className={styles.footer}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary">
          {isNew ? 'Register remote' : 'Save changes'}
        </Button>
      </footer>
    </form>
  );
}

function ShieldIcon() {
  return <span aria-hidden="true">⚠</span>;
}
