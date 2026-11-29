import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Circle,
  CloudDownload,
  CloudUpload,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { DashboardBundle, Task, TaskState } from '../types/focuslock';
import { toDateKey } from '../utils/logic';
import {
  createGoogleTask,
  deleteGoogleTask,
  fetchGoogleTaskLists,
  fetchGoogleTasks,
  getCachedGoogleAccessToken,
  initGoogleAuth,
  signInWithGoogleTasks,
  signOutGoogle,
  updateGoogleTaskStatus,
  type GoogleTaskItem,
  type GoogleTaskList,
} from '../services/googleTasks';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface TasksViewProps {
  bundle: DashboardBundle;
  onNewTask: () => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onToggleTaskComplete: (task: Task) => void;
  onUpdateTaskState: (taskId: string, state: TaskState) => void;
  onRescheduleTask: (taskId: string, newDate: string) => void;
  onOpenProofMode: (task: Task) => void;
  onCreateTaskDirect: (payload: Record<string, unknown>) => Promise<void>;
}

const STATE_OPTIONS: Array<{ value: 'all' | TaskState; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'completed', label: 'Completed' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'rescheduled', label: 'Rescheduled' },
];

export const TasksView: React.FC<TasksViewProps> = ({
  bundle,
  onNewTask,
  onEditTask,
  onDeleteTask,
  onToggleTaskComplete,
  onUpdateTaskState,
  onRescheduleTask,
  onOpenProofMode,
  onCreateTaskDirect,
}) => {
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState<'all' | TaskState>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Google Tasks State
  const [googleToken, setGoogleToken] = useState<string | null>(getCachedGoogleAccessToken());
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('@default');
  const [googleTasks, setGoogleTasks] = useState<GoogleTaskItem[]>([]);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const [pendingGoogleAction, setPendingGoogleAction] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    const unsub = initGoogleAuth(
      (user, token) => {
        setGoogleToken(token);
        setGoogleEmail(user.email || user.displayName || 'Connected Google Account');
      },
      () => {
        setGoogleToken(null);
        setGoogleEmail(null);
      }
    );
    return () => unsub();
  }, []);

  const loadGoogleTasksData = async (token: string, listId = selectedListId) => {
    setGoogleLoading(true);
    setGoogleError(null);
    try {
      const lists = await fetchGoogleTaskLists(token);
      setTaskLists(lists);
      const targetList = lists.some((l) => l.id === listId)
        ? listId
        : lists[0]?.id || '@default';
      setSelectedListId(targetList);
      const items = await fetchGoogleTasks(token, targetList);
      setGoogleTasks(items);
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Unable to fetch Google Tasks.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleError(null);
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogleTasks();
      setGoogleToken(res.accessToken);
      setGoogleEmail(res.user.email || res.user.displayName || 'Google Account');
      await loadGoogleTasksData(res.accessToken, '@default');
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : 'Google Sign-In cancelled or failed.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const categories = ['all', ...Array.from(new Set(bundle.tasks.map((t) => t.category)))];
  const todayStr = toDateKey(new Date());

  const filtered = bundle.tasks.filter((t) => {
    if (stateFilter !== 'all' && t.state !== stateFilter) return false;
    if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
    if (
      search.trim() &&
      !t.title.toLowerCase().includes(search.toLowerCase()) &&
      !t.category.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Tasks & Missions
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Manage general-purpose tasks, verification rules, missed-task recovery, and Google Tasks sync.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewTask}
          className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          New Mission
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          {STATE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setStateFilter(opt.value)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                stateFilter === opt.value
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 sm:w-60">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search missions..."
              aria-label="Search missions"
              className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] pl-9 pr-3 text-sm text-zinc-900 dark:text-zinc-100"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] px-3 text-sm text-zinc-900 dark:text-zinc-100"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tasks List */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] divide-y divide-zinc-200 dark:divide-zinc-800">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No missions match the selected filters.
            </p>
          </div>
        ) : (
          filtered.map((task) => {
            const isDone = task.state === 'completed';
            return (
              <div key={task.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onToggleTaskComplete(task)}
                    aria-label={`Toggle completion for '${task.title}'`}
                    className="mt-0.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-[var(--accent)]"
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium ${
                        isDone
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>{task.category}</span>
                      <span aria-hidden="true">·</span>
                      <span>{task.priority}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{task.scheduledDate}</span>
                      {task.startTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{task.startTime}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{task.estimatedMinutes}m</span>
                      <span aria-hidden="true">·</span>
                      <span>{task.isRequired ? 'Required' : 'Optional'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pl-11 sm:pl-0">
                  <select
                    value={task.state}
                    aria-label={`State for '${task.title}'`}
                    onChange={(e) => onUpdateTaskState(task.id, e.target.value as TaskState)}
                    className="min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs text-zinc-800 dark:text-zinc-200"
                  >
                    <option value="not_started">Not started</option>
                    <option value="in_progress">In progress</option>
                    <option value="waiting">Waiting</option>
                    <option value="completed">Completed</option>
                    <option value="overdue">Overdue</option>
                    <option value="rescheduled">Rescheduled</option>
                  </select>

                  {task.state === 'overdue' && (
                    <button
                      type="button"
                      onClick={() => onRescheduleTask(task.id, todayStr)}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 text-xs font-medium text-amber-600 dark:text-amber-400"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Today
                    </button>
                  )}

                  {task.requiresPhoto && (
                    <button
                      type="button"
                      onClick={() => onOpenProofMode(task)}
                      className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 text-xs text-zinc-700 dark:text-zinc-200"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Proof
                    </button>
                  )}

                  {googleToken && (
                    <button
                      type="button"
                      onClick={() =>
                        setPendingGoogleAction({
                          title: 'Push Mission to Google Tasks?',
                          description: `Create "${task.title}" inside your connected Google Tasks list?`,
                          confirmLabel: 'Push to Google Tasks',
                          run: async () => {
                            await createGoogleTask(googleToken, selectedListId, {
                              title: task.title,
                              notes: `${task.category} · ${task.estimatedMinutes}m`,
                            });
                            await loadGoogleTasksData(googleToken, selectedListId);
                          },
                        })
                      }
                      title="Sync to Google Tasks"
                      aria-label={`Push '${task.title}' to Google Tasks`}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    >
                      <CloudUpload className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onEditTask(task)}
                    aria-label={`Edit '${task.title}'`}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task)}
                    aria-label={`Delete '${task.title}'`}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Google Tasks Sync Section */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Google Tasks Integration
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Connect your Google account to view, import, update, or sync tasks with Google Tasks.
            </p>
          </div>
          {!googleToken ? (
            <GoogleSignInButton
              onClick={handleGoogleLogin}
              disabled={googleLoading}
              label={googleLoading ? 'Connecting...' : 'Sign in with Google'}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{googleEmail}</span>
              <button
                type="button"
                onClick={() => loadGoogleTasksData(googleToken, selectedListId)}
                className="min-h-[36px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOutGoogle();
                  setGoogleToken(null);
                  setGoogleTasks([]);
                }}
                className="min-h-[36px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>

        {googleError && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-400">
            {googleError}
          </div>
        )}

        {googleToken && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label htmlFor="gtask-list" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Task List:
              </label>
              <select
                id="gtask-list"
                value={selectedListId}
                onChange={(e) => {
                  setSelectedListId(e.target.value);
                  loadGoogleTasksData(googleToken, e.target.value);
                }}
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm text-zinc-900 dark:text-zinc-100"
              >
                {taskLists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </div>

            {googleLoading ? (
              <p className="text-xs text-zinc-500">Loading Google Tasks...</p>
            ) : googleTasks.length === 0 ? (
              <p className="text-xs text-zinc-500">No tasks found in this Google Tasks list.</p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800">
                {googleTasks.map((gt) => (
                  <div key={gt.id} className="p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium ${
                          gt.status === 'completed'
                            ? 'line-through text-zinc-400'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {gt.title}
                      </div>
                      {gt.notes && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {gt.notes}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onCreateTaskDirect({
                            title: gt.title,
                            description: gt.notes || 'Imported from Google Tasks',
                            category: 'Work',
                            priority: 'medium',
                            scheduledDate: todayStr,
                            estimatedMinutes: 30,
                          })
                        }
                        className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        <CloudDownload className="h-3.5 w-3.5" />
                        Import
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextStatus =
                            gt.status === 'completed' ? 'needsAction' : 'completed';
                          setPendingGoogleAction({
                            title: 'Update Google Task?',
                            description: `Mark "${gt.title}" as ${
                              nextStatus === 'completed' ? 'completed' : 'needs action'
                            } in Google Tasks?`,
                            confirmLabel: 'Update Google Task',
                            run: async () => {
                              await updateGoogleTaskStatus(
                                googleToken,
                                selectedListId,
                                gt.id,
                                nextStatus
                              );
                              await loadGoogleTasksData(googleToken, selectedListId);
                            },
                          });
                        }}
                        className="min-h-[32px] rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        {gt.status === 'completed' ? 'Reopen' : 'Complete'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingGoogleAction({
                            title: 'Delete Google Task?',
                            description: `Permanently delete "${gt.title}" from your Google Tasks account? This cannot be undone.`,
                            confirmLabel: 'Delete Task',
                            destructive: true,
                            run: async () => {
                              await deleteGoogleTask(googleToken, selectedListId, gt.id);
                              await loadGoogleTasksData(googleToken, selectedListId);
                            },
                          })
                        }
                        aria-label={`Delete Google Task '${gt.title}'`}
                        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(pendingGoogleAction)}
        title={pendingGoogleAction?.title || ''}
        description={pendingGoogleAction?.description || ''}
        confirmLabel={pendingGoogleAction?.confirmLabel || 'Confirm'}
        destructive={pendingGoogleAction?.destructive}
        onCancel={() => setPendingGoogleAction(null)}
        onConfirm={async () => {
          if (!pendingGoogleAction) return;
          const action = pendingGoogleAction;
          setPendingGoogleAction(null);
          try {
            await action.run();
          } catch (err) {
            setGoogleError(err instanceof Error ? err.message : 'Google Tasks action failed.');
          }
        }}
      />
    </div>
  );
};
