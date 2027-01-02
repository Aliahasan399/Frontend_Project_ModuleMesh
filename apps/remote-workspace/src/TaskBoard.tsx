import { useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  CalendarDays,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Project, Task, TaskStatus } from '@modulemesh/contracts';
import { STATUS_COLUMNS, formatDate, isOverdue } from './format';
import styles from './styles.module.css';

const PRIORITY_CLASS = {
  low: styles.chipLow,
  medium: styles.chipMedium,
  high: styles.chipHigh,
  critical: styles.chipCritical,
} as const;

export function PriorityChip({ priority }: { priority: Task['priority'] }) {
  return (
    <span className={`${styles.chip} ${PRIORITY_CLASS[priority]}`}>
      {priority[0]!.toUpperCase() + priority.slice(1)}
    </span>
  );
}

export function DueBadge({ task }: { task: Task }) {
  const overdue = isOverdue(task.dueDate, task.status);
  return (
    <span
      className={`${styles.due} ${overdue ? styles.dueOverdue : ''}`.trim()}
      title={overdue ? 'Overdue' : 'Due date'}
    >
      {overdue ? (
        <AlertTriangle size={11} aria-hidden="true" />
      ) : (
        <CalendarDays size={11} aria-hidden="true" />
      )}
      {formatDate(task.dueDate)}
      {overdue ? <span className={styles.srOnly}>(overdue)</span> : null}
    </span>
  );
}

/** HTML5 drag-and-drop board. Keyboard users move tasks with the card menu instead. */
export function TaskBoard({
  tasks,
  projects,
  onMove,
  onEdit,
  onDelete,
  onArchive,
  onAddInColumn,
}: {
  tasks: Task[];
  projects: Project[];
  onMove: (taskId: string, status: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onArchive: (task: Task) => void;
  onAddInColumn: (status: TaskStatus) => void;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overColumn, setOverColumn] = useState<TaskStatus | null>(null);

  const projectName = (id: string): string =>
    projects.find((project) => project.id === id)?.name ?? 'Unknown project';

  const handleDragStart = (event: DragEvent<HTMLElement>, task: Task): void => {
    setDraggingId(task.id);
    event.dataTransfer.setData('text/plain', task.id);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (event: DragEvent<HTMLElement>, status: TaskStatus): void => {
    event.preventDefault();
    const id = event.dataTransfer.getData('text/plain') || draggingId;
    setOverColumn(null);
    setDraggingId(null);
    if (id) onMove(id, status);
  };

  return (
    <div className={styles.board} aria-label="Task board">
      {STATUS_COLUMNS.map((column) => {
        const columnTasks = tasks.filter((task) => task.status === column.id);
        return (
          <section
            key={column.id}
            aria-label={`${column.label} column, ${columnTasks.length} tasks`}
            className={`${styles.column} ${overColumn === column.id ? styles.columnOver : ''}`.trim()}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              if (overColumn !== column.id) setOverColumn(column.id);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null))
                setOverColumn(null);
            }}
            onDrop={(event) => handleDrop(event, column.id)}
          >
            <header className={styles.columnHead}>
              <h3 className={styles.columnTitle}>
                {column.label}
                <span className={styles.columnCount}>{columnTasks.length}</span>
              </h3>
            </header>

            {columnTasks.length === 0 ? (
              <p className={styles.empty} style={{ padding: '18px 8px' }}>
                Drop tasks here
              </p>
            ) : (
              columnTasks.map((task) => (
                <article
                  key={task.id}
                  draggable
                  onDragStart={(event) => handleDragStart(event, task)}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setOverColumn(null);
                  }}
                  className={`${styles.card} ${draggingId === task.id ? styles.cardDragging : ''}`.trim()}
                  aria-label={task.title}
                >
                  <p className={styles.cardTitle}>{task.title}</p>
                  {task.description ? <p className={styles.cardDesc}>{task.description}</p> : null}
                  <div className={styles.cardMeta}>
                    <PriorityChip priority={task.priority} />
                    <span className={styles.chip}>{projectName(task.projectId)}</span>
                    <DueBadge task={task} />
                  </div>
                  <div className={styles.cardMeta}>
                    <span className={styles.chip}>{task.assignee}</span>
                  </div>
                  <div className={styles.cardActions}>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      onClick={() => onEdit(task)}
                      aria-label={`Edit ${task.title}`}
                    >
                      <Pencil size={12} aria-hidden="true" /> Edit
                    </button>
                    <label className={styles.srOnly} htmlFor={`move-${task.id}`}>
                      Move {task.title} to
                    </label>
                    <select
                      id={`move-${task.id}`}
                      className={styles.miniBtn}
                      value={task.status}
                      onChange={(event) => onMove(task.id, event.target.value as TaskStatus)}
                      title="Move to another column"
                    >
                      {STATUS_COLUMNS.map((option) => (
                        <option key={option.id} value={option.id}>
                          Move: {option.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      onClick={() => onArchive(task)}
                      aria-label={task.archived ? `Restore ${task.title}` : `Archive ${task.title}`}
                    >
                      {task.archived ? (
                        <ArchiveRestore size={12} aria-hidden="true" />
                      ) : (
                        <Archive size={12} aria-hidden="true" />
                      )}
                      {task.archived ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      className={styles.miniBtn}
                      onClick={() => onDelete(task)}
                      aria-label={`Delete ${task.title}`}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))
            )}

            <button
              type="button"
              className={styles.addTaskInColumn}
              onClick={() => onAddInColumn(column.id)}
              aria-label={`Add task to ${column.label}`}
            >
              <Plus size={13} aria-hidden="true" /> Add task
            </button>
          </section>
        );
      })}
    </div>
  );
}
