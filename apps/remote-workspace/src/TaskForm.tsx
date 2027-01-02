import { useState, type FormEvent } from 'react';
import type { Priority, Task, TaskStatus } from '@modulemesh/contracts';
import { assignees } from './seed';
import { PRIORITIES, STATUS_COLUMNS } from './format';
import styles from './styles.module.css';

export interface TaskFormValues {
  title: string;
  description: string;
  projectId: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string;
  dueDate: string;
}

const emptyValues: TaskFormValues = {
  title: '',
  description: '',
  projectId: '',
  status: 'backlog',
  priority: 'medium',
  assignee: assignees[0],
  dueDate: '',
};

export function TaskForm({
  task,
  projects,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  task?: Task;
  projects: Array<{ id: string; name: string }>;
  onSubmit: (values: TaskFormValues) => void;
  onCancel: () => void;
  submitLabel: string;
}) {
  const [values, setValues] = useState<TaskFormValues>(() =>
    task
      ? {
          title: task.title,
          description: task.description,
          projectId: task.projectId,
          status: task.status,
          priority: task.priority,
          assignee: task.assignee,
          dueDate: task.dueDate,
        }
      : { ...emptyValues, projectId: projects[0]?.id ?? '' },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  // If the project list changes and the current selection disappears, fall back to the
  // first project at render time instead of syncing state from an effect.
  const effectiveProjectId = projects.some((project) => project.id === values.projectId)
    ? values.projectId
    : (projects[0]?.id ?? '');

  const set = <K extends keyof TaskFormValues>(key: K, value: TaskFormValues[K]): void => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (values.title.trim().length < 3)
      nextErrors.title = 'Enter a title of at least 3 characters.';
    if (!effectiveProjectId) nextErrors.projectId = 'Choose a project.';
    if (!values.dueDate) nextErrors.dueDate = 'Pick a due date.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    onSubmit({
      ...values,
      projectId: effectiveProjectId,
      title: values.title.trim(),
      description: values.description.trim(),
      dueDate: values.dueDate,
    });
  };

  return (
    <form className={styles.form} onSubmit={handleSubmit} noValidate>
      <div className={`${styles.field} ${styles.formFull}`}>
        <label className={styles.label} htmlFor="ws-task-title">
          Title
        </label>
        <input
          id="ws-task-title"
          className={styles.input}
          value={values.title}
          onChange={(event) => set('title', event.target.value)}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? 'ws-task-title-error' : undefined}
        />
        {errors.title ? (
          <p className={styles.error} id="ws-task-title-error" role="alert">
            {errors.title}
          </p>
        ) : null}
      </div>

      <div className={`${styles.field} ${styles.formFull}`}>
        <label className={styles.label} htmlFor="ws-task-description">
          Description
        </label>
        <textarea
          id="ws-task-description"
          className={styles.textarea}
          value={values.description}
          onChange={(event) => set('description', event.target.value)}
        />
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="ws-task-project">
          Project
        </label>
        <select
          id="ws-task-project"
          className={styles.formSelect}
          value={effectiveProjectId}
          onChange={(event) => set('projectId', event.target.value)}
        >
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="ws-task-status">
          Status
        </label>
        <select
          id="ws-task-status"
          className={styles.formSelect}
          value={values.status}
          onChange={(event) => set('status', event.target.value as TaskStatus)}
        >
          {STATUS_COLUMNS.map((column) => (
            <option key={column.id} value={column.id}>
              {column.label}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="ws-task-priority">
          Priority
        </label>
        <select
          id="ws-task-priority"
          className={styles.formSelect}
          value={values.priority}
          onChange={(event) => set('priority', event.target.value as Priority)}
        >
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {priority[0]!.toUpperCase() + priority.slice(1)}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="ws-task-assignee">
          Assignee
        </label>
        <select
          id="ws-task-assignee"
          className={styles.formSelect}
          value={values.assignee}
          onChange={(event) => set('assignee', event.target.value)}
        >
          {assignees.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor="ws-task-due">
          Due date
        </label>
        <input
          id="ws-task-due"
          type="date"
          className={styles.input}
          value={values.dueDate}
          onChange={(event) => set('dueDate', event.target.value)}
          aria-invalid={Boolean(errors.dueDate)}
          aria-describedby={errors.dueDate ? 'ws-task-due-error' : undefined}
        />
        {errors.dueDate ? (
          <p className={styles.error} id="ws-task-due-error" role="alert">
            {errors.dueDate}
          </p>
        ) : null}
      </div>

      <div
        className={`${styles.actions} ${styles.formFull}`}
        style={{ justifyContent: 'flex-end' }}
      >
        <button type="button" className={styles.btn} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
