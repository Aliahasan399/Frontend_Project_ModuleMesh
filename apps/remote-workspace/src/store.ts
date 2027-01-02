import { create } from 'zustand';
import { z } from 'zod';
import type { Priority, Task, TaskStatus, WorkspaceData } from '@modulemesh/contracts';
import { seedWorkspace } from './seed';

/**
 * Workspace Hub's own store. It is created inside the remote's module graph and is NOT
 * shared with the host or with other remotes, so `useWorkspaceStore` only exists here.
 * Persistence lives under the `mm:workspace:*` namespace so it cannot collide.
 */
const STORAGE_KEY = 'mm:workspace:data:v1';

const taskSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  title: z.string(),
  description: z.string(),
  status: z.enum(['backlog', 'in-progress', 'review', 'done']),
  priority: z.enum(['low', 'medium', 'high', 'critical']),
  assignee: z.string(),
  dueDate: z.string(),
  archived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const workspaceSchema = z.object({
  projects: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      code: z.string(),
      description: z.string(),
      owner: z.string(),
      color: z.string(),
    }),
  ),
  tasks: z.array(taskSchema),
  activity: z.array(z.object({ id: z.string(), message: z.string(), at: z.string() })),
});

function loadWorkspace(): WorkspaceData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(seedWorkspace);
    const parsed = workspaceSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return parsed.data;
  } catch {
    // Storage disabled or corrupt: fall back to the deterministic seed.
  }
  return structuredClone(seedWorkspace);
}

function persist(data: WorkspaceData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Storage unavailable; the in-memory store still works for this session.
  }
}

export type TaskDraft = {
  projectId: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string;
  dueDate: string;
};

interface WorkspaceStore extends WorkspaceData {
  addTask: (draft: TaskDraft) => Task;
  updateTask: (id: string, patch: Partial<TaskDraft>) => void;
  moveTask: (id: string, status: TaskStatus) => void;
  toggleArchive: (id: string) => void;
  deleteTask: (id: string) => void;
  reset: () => void;
}

function logActivity(
  activity: WorkspaceData['activity'],
  message: string,
): WorkspaceData['activity'] {
  return [
    {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      message,
      at: new Date().toISOString(),
    },
    ...activity,
  ].slice(0, 40);
}

const STATUS_LABEL: Record<TaskStatus, string> = {
  backlog: 'Backlog',
  'in-progress': 'In progress',
  review: 'Review',
  done: 'Done',
};

export const useWorkspaceStore = create<WorkspaceStore>((set, get) => {
  const commit = (next: Pick<WorkspaceData, 'tasks' | 'activity'>): void => {
    persist({ projects: get().projects, ...next });
    set(next);
  };

  return {
    ...loadWorkspace(),

    addTask(draft) {
      const now = new Date().toISOString();
      const task: Task = {
        id: `task-${Date.now().toString(36)}`,
        ...draft,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const tasks = [task, ...get().tasks];
      const activity = logActivity(
        get().activity,
        `Created “${task.title}” in ${STATUS_LABEL[task.status]}`,
      );
      commit({ tasks, activity });
      return task;
    },

    updateTask(id, patch) {
      const existing = get().tasks.find((task) => task.id === id);
      if (!existing) return;
      const tasks = get().tasks.map((task) =>
        task.id === id ? { ...task, ...patch, updatedAt: new Date().toISOString() } : task,
      );
      const activity =
        patch.status && patch.status !== existing.status
          ? logActivity(
              get().activity,
              `Moved “${patch.title ?? existing.title}” to ${STATUS_LABEL[patch.status]}`,
            )
          : get().activity;
      commit({ tasks, activity });
    },

    moveTask(id, status) {
      const existing = get().tasks.find((task) => task.id === id);
      if (!existing || existing.status === status) return;
      const tasks = get().tasks.map((task) =>
        task.id === id ? { ...task, status, updatedAt: new Date().toISOString() } : task,
      );
      const activity = logActivity(
        get().activity,
        `Moved “${existing.title}” to ${STATUS_LABEL[status]}`,
      );
      commit({ tasks, activity });
    },

    toggleArchive(id) {
      const tasks = get().tasks.map((task) =>
        task.id === id
          ? { ...task, archived: !task.archived, updatedAt: new Date().toISOString() }
          : task,
      );
      commit({ tasks, activity: get().activity });
    },

    deleteTask(id) {
      const existing = get().tasks.find((task) => task.id === id);
      if (!existing) return;
      const tasks = get().tasks.filter((task) => task.id !== id);
      const activity = logActivity(get().activity, `Deleted “${existing.title}”`);
      commit({ tasks, activity });
    },

    reset() {
      const seed = structuredClone(seedWorkspace);
      persist(seed);
      set(seed);
    },
  };
});
