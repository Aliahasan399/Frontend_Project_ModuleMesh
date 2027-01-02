import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Plus, RotateCcw, Search, Users } from 'lucide-react';
import type { Priority, RemoteModuleProps, Task, TaskStatus } from '@modulemesh/contracts';
import { useWorkspaceStore, type TaskDraft } from './store';
import { TaskBoard, PriorityChip, DueBadge } from './TaskBoard';
import { TaskForm, type TaskFormValues } from './TaskForm';
import { STATUS_LABELS, isOverdue } from './format';
import { assignees } from './seed';
import styles from './styles.module.css';

type ViewTab = 'board' | 'projects' | 'pulse';

function publish(
  publishEvent: RemoteModuleProps['publishEvent'],
  type: string,
  payload: unknown,
): void {
  publishEvent?.({ type, payload, destination: 'all' });
}

/**
 * Workspace Hub entry component.
 *
 * This is the module exposed through Module Federation (`./WorkspaceApp`). It also
 * renders standalone: the standalone entry passes `standalone` and no host callbacks,
 * and everything still works because state and persistence live inside this remote.
 */
function tabFromRoute(routePath: string | undefined): ViewTab {
  if (routePath?.includes('/projects')) return 'projects';
  if (routePath?.includes('/pulse')) return 'pulse';
  return 'board';
}

export default function WorkspaceApp({
  standalone = false,
  routePath,
  onNavigate,
  publishEvent,
}: RemoteModuleProps) {
  // The active tab is derived from the host URL rather than synced in an effect. A local
  // choice (clicking a tab) only applies while the URL stays the same.
  const [tabChoice, setTabChoice] = useState<{ route: string | undefined; tab: ViewTab } | null>(
    null,
  );
  const tab: ViewTab =
    tabChoice && tabChoice.route === routePath ? tabChoice.tab : tabFromRoute(routePath);
  const setTab = (next: ViewTab): void => setTabChoice({ route: routePath, tab: next });
  // A single "today" captured per mount keeps the render pure; overdue/upcoming are
  // calculated against it instead of calling Date.now() during render.
  const [today] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [projectFilter, setProjectFilter] = useState('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [creatingStatus, setCreatingStatus] = useState<TaskStatus | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Task | null>(null);

  const projects = useWorkspaceStore((state) => state.projects);
  const tasks = useWorkspaceStore((state) => state.tasks);
  const activity = useWorkspaceStore((state) => state.activity);
  const addTask = useWorkspaceStore((state) => state.addTask);
  const updateTask = useWorkspaceStore((state) => state.updateTask);
  const moveTask = useWorkspaceStore((state) => state.moveTask);
  const toggleArchive = useWorkspaceStore((state) => state.toggleArchive);
  const deleteTask = useWorkspaceStore((state) => state.deleteTask);
  const reset = useWorkspaceStore((state) => state.reset);

  const openTasks = useMemo(() => tasks.filter((task) => !task.archived), [tasks]);
  const visibleTasks = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tasks.filter((task) => {
      // The board tab shows active tasks; the archived toggle shows archived ones instead.
      if (showArchived !== task.archived) return false;
      if (projectFilter !== 'all' && task.projectId !== projectFilter) return false;
      if (assigneeFilter !== 'all' && task.assignee !== assigneeFilter) return false;
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
      if (
        needle &&
        !`${task.title} ${task.description} ${task.assignee}`.toLowerCase().includes(needle)
      )
        return false;
      return true;
    });
  }, [tasks, query, projectFilter, assigneeFilter, priorityFilter, showArchived]);

  const stats = useMemo(() => {
    const done = openTasks.filter((task) => task.status === 'done').length;
    const inProgress = openTasks.filter((task) => task.status === 'in-progress').length;
    const overdue = openTasks.filter((task) => isOverdue(task.dueDate, task.status, today)).length;
    const upcoming = openTasks.filter((task) => {
      if (task.status === 'done') return false;
      const days = Math.round(
        (new Date(`${task.dueDate}T00:00:00`).getTime() - today.getTime()) / 86_400_000,
      );
      return days >= 0 && days <= 7;
    }).length;
    return { done, inProgress, overdue, upcoming, total: openTasks.length };
  }, [openTasks, today]);

  const workload = useMemo(() => {
    return assignees
      .map((name) => {
        const assigned = openTasks.filter(
          (task) => task.assignee === name && task.status !== 'done',
        );
        const points = assigned.reduce((sum, task) => {
          const weight =
            task.priority === 'critical'
              ? 4
              : task.priority === 'high'
                ? 3
                : task.priority === 'medium'
                  ? 2
                  : 1;
          return sum + weight;
        }, 0);
        return { name, open: assigned.length, points };
      })
      .sort((a, b) => b.points - a.points);
  }, [openTasks]);
  const maxWorkload = Math.max(1, ...workload.map((item) => item.points));

  const projectHealth = useMemo(() => {
    return projects.map((project) => {
      const projectTasks = openTasks.filter((task) => task.projectId === project.id);
      const done = projectTasks.filter((task) => task.status === 'done').length;
      const overdue = projectTasks.filter((task) =>
        isOverdue(task.dueDate, task.status, today),
      ).length;
      const critical = projectTasks.filter(
        (task) => task.priority === 'critical' && task.status !== 'done',
      ).length;
      const completion =
        projectTasks.length === 0 ? 0 : Math.round((done / projectTasks.length) * 100);
      const level: 'good' | 'watch' | 'risk' =
        overdue > 1 || critical > 0 ? 'risk' : overdue === 1 ? 'watch' : 'good';
      return { project, total: projectTasks.length, done, overdue, critical, completion, level };
    });
  }, [projects, openTasks, today]);

  const deadlines = useMemo(() => {
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    return openTasks
      .filter((task) => task.status !== 'done')
      .map((task) => ({
        task,
        days: Math.round(
          (new Date(`${task.dueDate}T00:00:00`).getTime() - todayStart) / 86_400_000,
        ),
      }))
      .filter((item) => item.days <= 7)
      .sort((a, b) => a.days - b.days)
      .slice(0, 5);
  }, [openTasks, today]);

  // Publish a small, intentionally shared summary whenever the board totals change.
  const summaryActive = stats.total - stats.done;
  useEffect(() => {
    publish(publishEvent, 'workspace.summary', {
      active: openTasks.length - stats.done,
      done: stats.done,
      overdue: stats.overdue,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stats.total, stats.done, stats.overdue, summaryActive]);

  const handleCreate = (values: TaskFormValues): void => {
    const draft: TaskDraft = { ...values };
    const task = addTask(draft);
    publish(publishEvent, 'task.created', {
      taskId: task.id,
      projectId: task.projectId,
      title: task.title,
    });
    setCreatingStatus(null);
  };

  const handleUpdate = (values: TaskFormValues): void => {
    if (!editing) return;
    updateTask(editing.id, values);
    if (values.status !== editing.status) {
      publish(publishEvent, 'task.updated', { taskId: editing.id, status: values.status });
    }
    setEditing(null);
  };

  const handleMove = useCallback(
    (taskId: string, status: TaskStatus) => {
      const task = useWorkspaceStore.getState().tasks.find((item) => item.id === taskId);
      if (!task || task.status === status) return;
      moveTask(taskId, status);
      publish(publishEvent, 'task.updated', { taskId, status });
    },
    [moveTask, publishEvent],
  );

  const handleArchive = (task: Task): void => {
    toggleArchive(task.id);
    if (!task.archived) publish(publishEvent, 'task.archived', { taskId: task.id });
  };

  const handleDelete = (): void => {
    if (!confirmDelete) return;
    deleteTask(confirmDelete.id);
    setConfirmDelete(null);
  };

  const handleReset = (): void => {
    reset();
    publish(publishEvent, 'experiment.event', { note: 'Workspace Hub demo data reset locally' });
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className={styles.root} data-standalone={standalone ? 'true' : undefined}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>
            {standalone ? 'Workspace Hub · standalone build' : 'Remote application · Workspace Hub'}
          </p>
          <h1 className={styles.title}>Projects &amp; task board</h1>
          <p className={styles.subtitle}>
            Coordinate day-to-day delivery across three teams. Data is stored locally in this
            application's own namespace and is never shared with other remotes except through
            published summary events.
          </p>
        </div>
        <div className={styles.actions}>
          {onNavigate ? (
            <button
              type="button"
              className={`${styles.btn} ${styles.btnGhost}`}
              onClick={() => onNavigate('/workspace/projects')}
            >
              Project overview
            </button>
          ) : null}
          <button
            type="button"
            className={styles.btn}
            onClick={handleReset}
            title="Restore the deterministic sample workspace"
          >
            <RotateCcw size={13} aria-hidden="true" /> Reset sample data
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.btnPrimary}`}
            onClick={() => setCreatingStatus('backlog')}
          >
            <Plus size={14} aria-hidden="true" /> New task
          </button>
        </div>
      </header>

      <section className={styles.stats} aria-label="Task statistics">
        <div className={styles.stat}>
          <p className={styles.statLabel}>Open tasks</p>
          <p className={styles.statValue}>{stats.total - stats.done}</p>
          <p className={styles.statHint}>{stats.inProgress} in progress</p>
        </div>
        <div className={styles.stat}>
          <p className={styles.statLabel}>Completed</p>
          <p className={styles.statValue}>{stats.done}</p>
          <p className={styles.statHint}>
            {stats.total === 0
              ? 'No tasks yet'
              : `${Math.round((stats.done / stats.total) * 100)}% of all tasks`}
          </p>
        </div>
        <div className={styles.stat}>
          <p className={styles.statLabel}>Overdue</p>
          <p
            className={styles.statValue}
            style={{ color: stats.overdue > 0 ? 'var(--mm-danger)' : undefined }}
          >
            {stats.overdue}
          </p>
          <p className={styles.statHint}>{stats.upcoming} due within 7 days</p>
        </div>
        <div className={styles.stat}>
          <p className={styles.statLabel}>Projects</p>
          <p className={styles.statValue}>{projects.length}</p>
          <p className={styles.statHint}>
            {projectHealth.filter((item) => item.level !== 'good').length} need attention
          </p>
        </div>
      </section>

      <div className={styles.tabs} role="tablist" aria-label="Workspace views">
        {(
          [
            { id: 'board', label: 'Board' },
            { id: 'projects', label: 'Projects & health' },
            { id: 'pulse', label: 'Workload & activity' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`${styles.tab} ${tab === item.id ? styles.tabActive : ''}`.trim()}
            onClick={() => {
              setTab(item.id);
              if (onNavigate && !standalone) {
                onNavigate(
                  item.id === 'board'
                    ? '/workspace'
                    : item.id === 'projects'
                      ? '/workspace/projects'
                      : '/workspace/pulse',
                );
              }
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={14} className={styles.searchIcon} aria-hidden="true" />
          <input
            className={styles.searchInput}
            placeholder="Search tasks, description or assignee…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search tasks"
          />
        </div>
        <select
          className={styles.select}
          value={projectFilter}
          onChange={(event) => setProjectFilter(event.target.value)}
          aria-label="Filter by project"
        >
          <option value="all">All projects</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={assigneeFilter}
          onChange={(event) => setAssigneeFilter(event.target.value)}
          aria-label="Filter by assignee"
        >
          <option value="all">All assignees</option>
          {assignees.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={priorityFilter}
          onChange={(event) => setPriorityFilter(event.target.value as 'all' | Priority)}
          aria-label="Filter by priority"
        >
          <option value="all">Any priority</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button
          type="button"
          className={`${styles.btn} ${showArchived ? styles.btnPrimary : ''}`.trim()}
          aria-pressed={showArchived}
          onClick={() => setShowArchived((value) => !value)}
        >
          Archived ({tasks.filter((task) => task.archived).length})
        </button>
      </div>

      {tab === 'board' ? (
        showArchived ? (
          <ArchivedList
            tasks={visibleTasks}
            projects={projects}
            onRestore={handleArchive}
            onDelete={setConfirmDelete}
          />
        ) : (
          <TaskBoard
            tasks={visibleTasks}
            projects={projects}
            onMove={handleMove}
            onEdit={setEditing}
            onDelete={setConfirmDelete}
            onArchive={handleArchive}
            onAddInColumn={(status) => setCreatingStatus(status)}
          />
        )
      ) : null}

      {tab === 'projects' ? (
        <div className={styles.grid2}>
          {projectHealth.map((item) => (
            <article key={item.project.id} className={styles.projectCard}>
              <div className={styles.projectHead}>
                <span
                  className={styles.projectSwatch}
                  style={{ background: item.project.color }}
                  aria-hidden="true"
                />
                <div>
                  <p className={styles.projectName}>{item.project.name}</p>
                  <p className={styles.projectCode}>
                    {item.project.code} · Owner {item.project.owner}
                  </p>
                </div>
              </div>
              <p className={styles.projectDesc}>{item.project.description}</p>
              <div>
                <div
                  className={styles.progressTrack}
                  role="progressbar"
                  aria-label={`${item.project.name} completion`}
                  aria-valuenow={item.completion}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className={styles.progressFill} style={{ width: `${item.completion}%` }} />
                </div>
                <div className={styles.projectFoot} style={{ marginTop: 6 }}>
                  <span>
                    {item.done} of {item.total} done
                  </span>
                  <span>{item.completion}%</span>
                </div>
              </div>
              <div className={styles.cardMeta}>
                <span
                  className={`${styles.health} ${item.level === 'good' ? styles.healthGood : item.level === 'watch' ? styles.healthWatch : styles.healthRisk}`}
                >
                  ●{' '}
                  {item.level === 'good'
                    ? 'On track'
                    : item.level === 'watch'
                      ? 'Watch: one overdue task'
                      : 'At risk'}
                </span>
                {item.overdue > 0 ? (
                  <span className={styles.chip}>{item.overdue} overdue</span>
                ) : null}
                {item.critical > 0 ? (
                  <span className={styles.chip}>{item.critical} critical</span>
                ) : null}
              </div>
              <button
                type="button"
                className={styles.btn}
                onClick={() => {
                  setProjectFilter(item.project.id);
                  setTab('board');
                }}
              >
                Open project board
              </button>
            </article>
          ))}
        </div>
      ) : null}

      {tab === 'pulse' ? (
        <div className={styles.grid2}>
          <section className={styles.projectCard} aria-label="Workload by assignee">
            <div className={styles.projectHead}>
              <Users size={16} aria-hidden="true" />
              <p className={styles.projectName}>Open workload (priority-weighted)</p>
            </div>
            {workload.map((item) => (
              <div key={item.name} className={styles.workloadRow}>
                <span>{item.name}</span>
                <div
                  className={styles.workloadBar}
                  title={`${item.points} points across ${item.open} open tasks`}
                >
                  <div
                    className={styles.workloadFill}
                    style={{ width: `${(item.points / maxWorkload) * 100}%` }}
                  />
                </div>
                <span>{item.open}</span>
              </div>
            ))}
            <p className={styles.projectDesc}>
              Weights: critical 4, high 3, medium 2, low 1. Completed tasks are excluded.
            </p>
          </section>

          <section className={styles.projectCard} aria-label="Upcoming deadlines">
            <p className={styles.projectName}>Upcoming deadlines</p>
            {deadlines.length === 0 ? (
              <p className={styles.projectDesc}>Nothing is due in the next seven days.</p>
            ) : (
              deadlines.map(({ task, days }) => (
                <div
                  key={task.id}
                  className={styles.workloadRow}
                  style={{ gridTemplateColumns: '1fr auto' }}
                >
                  <div>
                    <p className={styles.rowTitle}>{task.title}</p>
                    <p className={styles.rowMeta}>
                      {task.assignee} · {STATUS_LABELS[task.status]}
                    </p>
                  </div>
                  <span
                    className={`${styles.chip} ${days < 0 ? styles.chipCritical : days <= 2 ? styles.chipHigh : styles.chipMedium}`}
                  >
                    {days < 0
                      ? `${Math.abs(days)}d overdue`
                      : days === 0
                        ? 'Due today'
                        : `in ${days}d`}
                  </span>
                </div>
              ))
            )}
          </section>

          <section
            className={styles.projectCard}
            aria-label="Activity timeline"
            style={{ gridColumn: '1 / -1' }}
          >
            <p className={styles.projectName}>Activity timeline</p>
            <ul className={styles.activity}>
              {activity.slice(0, 8).map((entry) => (
                <li key={entry.id} className={styles.activityItem}>
                  <span className={styles.activityDot} aria-hidden="true" />
                  <div>
                    <p className={styles.activityText}>{entry.message}</p>
                    <p className={styles.activityTime}>{formatActivityTime(entry.at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {/* Modals */}
      {creatingStatus ? (
        <Modal title="New task" onClose={() => setCreatingStatus(null)}>
          <TaskForm
            projects={projects}
            submitLabel="Create task"
            onCancel={() => setCreatingStatus(null)}
            onSubmit={(values) => handleCreate({ ...values, status: creatingStatus })}
          />
        </Modal>
      ) : null}

      {editing ? (
        <Modal title="Edit task" onClose={() => setEditing(null)}>
          <TaskForm
            task={editing}
            projects={projects}
            submitLabel="Save changes"
            onCancel={() => setEditing(null)}
            onSubmit={handleUpdate}
          />
        </Modal>
      ) : null}

      {confirmDelete ? (
        <Modal title="Delete task" onClose={() => setConfirmDelete(null)}>
          <p className={styles.projectDesc}>
            Delete “<strong>{confirmDelete.title}</strong>”? Archiving keeps the task in history;
            deleting removes it from this browser permanently.
          </p>
          <div className={styles.actions} style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className={styles.btn} onClick={() => setConfirmDelete(null)}>
              Cancel
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnDanger}`}
              onClick={handleDelete}
            >
              Delete task
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function formatActivityTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ArchivedList({
  tasks,
  projects,
  onRestore,
  onDelete,
}: {
  tasks: Task[];
  projects: Array<{ id: string; name: string }>;
  onRestore: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  if (tasks.length === 0) {
    return <p className={styles.empty}>No archived tasks match the current filters.</p>;
  }
  return (
    <div className={styles.list}>
      {tasks.map((task) => (
        <div key={task.id} className={styles.row}>
          <div className={styles.rowMain}>
            <p className={styles.rowTitle}>
              {task.title}
              <PriorityChip priority={task.priority} />
            </p>
            <p className={styles.rowMeta}>
              <span>
                {projects.find((project) => project.id === task.projectId)?.name ??
                  'Unknown project'}
              </span>
              <span>{task.assignee}</span>
              <span>{STATUS_LABELS[task.status]}</span>
              <DueBadge task={task} />
            </p>
          </div>
          <div className={styles.rowActions}>
            <button type="button" className={styles.btn} onClick={() => onRestore(task)}>
              Restore
            </button>
            <button
              type="button"
              className={`${styles.btn} ${styles.btnDanger}`}
              onClick={() => onDelete(task)}
            >
              Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Lightweight modal owned by the remote. It does not reuse the host's dialog so the
 * remote stays independent; it layers using the shared --mm-z-modal token.
 */
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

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
        aria-label={title}
        style={{
          width: 'min(620px, 100%)',
          maxHeight: 'calc(100vh - 48px)',
          overflowY: 'auto',
          background: 'var(--mm-surface)',
          border: '1px solid var(--mm-border)',
          borderRadius: 'var(--mm-radius-lg)',
          padding: 20,
          boxShadow: 'var(--mm-shadow)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
          }}
        >
          <h2 style={{ fontFamily: 'var(--mm-font-display)', fontSize: 16 }}>{title}</h2>
          <button type="button" className={styles.btn} onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
