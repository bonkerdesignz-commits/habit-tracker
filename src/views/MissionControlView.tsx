import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Circle,
  Clock,
  Lock,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Unlock,
} from 'lucide-react';
import type {
  ActiveTimerState,
  DashboardBundle,
  NavSection,
  Task,
} from '../types/focuslock';
import {
  addDays,
  calculateDailyProgress,
  calculateHabitStreaks,
  calculateTimerElapsedSeconds,
  calculateTimerPausedSeconds,
  calculateWeeklyOverview,
  evaluateFocusLockStatus,
  evaluateTaskVerification,
  formatClockSeconds,
  formatDurationMinutes,
  getWeekDates,
  toDateKey,
} from '../utils/logic';
import { DailyRingGauge } from '../components/Charts';

interface MissionControlViewProps {
  bundle: DashboardBundle;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  onNavigate: (section: NavSection) => void;
  onNewTask: () => void;
  onEditTask: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onToggleTaskComplete: (task: Task) => void;
  onRescheduleTask: (taskId: string, newDate: string) => void;
  onReorderTask: (taskId: string, direction: 'up' | 'down') => void;
  onOpenProofMode: (task: Task) => void;
  onStartTaskTimer: (task: Task) => void;
  onSaveReflection: (taskId: string, reflectionText: string) => Promise<void>;
  onToggleHabitToday: (habitId: string) => void;
}

export const MissionControlView: React.FC<MissionControlViewProps> = ({
  bundle,
  activeTimer,
  nowMs,
  onNavigate,
  onNewTask,
  onEditTask,
  onDeleteTask,
  onToggleTaskComplete,
  onRescheduleTask,
  onReorderTask,
  onOpenProofMode,
  onStartTaskTimer,
  onSaveReflection,
  onToggleHabitToday,
}) => {
  const todayStr = toDateKey(new Date());
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const daily = calculateDailyProgress(bundle.tasks, todayStr);
  const focusStatus = evaluateFocusLockStatus(bundle.focusLock, bundle.tasks, todayStr, nowMs);

  const todaysTasks = bundle.tasks
    .filter((t) => t.scheduledDate === todayStr)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const overdueTasks = bundle.tasks.filter(
    (t) => t.state === 'overdue' || (t.scheduledDate < todayStr && t.state !== 'completed')
  );

  const upcomingTasks = bundle.tasks
    .filter((t) => t.scheduledDate > todayStr && t.state !== 'completed')
    .slice(0, 4);

  const todayStudyMins = Math.round(
    bundle.studySessions
      .filter((s) => s.date === todayStr && s.sessionStatus !== 'cancelled')
      .reduce((acc, s) => acc + s.durationSeconds, 0) / 60
  );
  const todayExerciseMins = Math.round(
    bundle.exerciseSessions
      .filter((e) => e.date === todayStr && e.sessionStatus !== 'cancelled')
      .reduce((acc, e) => acc + e.durationSeconds, 0) / 60
  );

  const weekDates = getWeekDates(todayStr, bundle.settings.firstDayOfWeek);
  const prevWeekDates = getWeekDates(addDays(todayStr, -7), bundle.settings.firstDayOfWeek);
  const weekly = calculateWeeklyOverview(
    bundle.studySessions,
    bundle.exerciseSessions,
    bundle.tasks,
    bundle.weeklyGoals,
    weekDates,
    prevWeekDates
  );

  const habitsTodayDone = bundle.habits.filter(
    (h) => calculateHabitStreaks(h, bundle.habitLogs, todayStr).completedToday
  ).length;
  const maxHabitStreak = bundle.habits.reduce(
    (max, h) => Math.max(max, calculateHabitStreaks(h, bundle.habitLogs, todayStr).currentStreak),
    0
  );

  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [reflectionMap, setReflectionMap] = useState<Record<string, string>>({});

  const timerElapsed = activeTimer ? calculateTimerElapsedSeconds(activeTimer, nowMs) : 0;
  const timerPaused = activeTimer ? calculateTimerPausedSeconds(activeTimer, nowMs) : 0;
  const timerRemaining = activeTimer
    ? Math.max(0, activeTimer.targetSeconds - timerElapsed)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between border-b border-zinc-200 dark:border-zinc-800/80 pb-5">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {greeting}, {bundle.settings.displayName}
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Plan your day. Complete your missions. Prove your progress. Earn your freedom.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('focus-lock')}
            className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              focusStatus.lockActive
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {focusStatus.lockActive ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
            Focus Lock: {focusStatus.statusLabel}
          </button>
          <button
            type="button"
            onClick={onNewTask}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Add Mission
          </button>
        </div>
      </div>

      {/* Mission Completion Celebration Banner */}
      {daily.allRequiredDone && (
        <div
          data-testid="mission-completion-banner"
          className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 sm:p-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold text-emerald-700 dark:text-emerald-300">
                All Required Missions Completed
              </h3>
              <p className="mt-1 text-sm text-emerald-800/80 dark:text-emerald-200/80">
                Focus Lock unlock conditions are satisfied for today.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-left sm:text-right font-mono tabular-nums text-xs">
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Tasks</div>
                <div className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {daily.requiredCompleted}/{daily.requiredTotal}
                </div>
              </div>
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Study</div>
                <div className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {formatDurationMinutes(todayStudyMins)}
                </div>
              </div>
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Exercise</div>
                <div className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {formatDurationMinutes(todayExerciseMins)}
                </div>
              </div>
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Habits</div>
                <div className="text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {habitsTodayDone}/{bundle.habits.length}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overdue Missed-Task Recovery Alert */}
      {overdueTasks.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-300">
              {overdueTasks.length} Missed or Overdue Mission{overdueTasks.length > 1 ? 's' : ''}
            </h3>
            <p className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/80">
              {overdueTasks[0].title} ({overdueTasks[0].scheduledDate}) — reschedule or keep visible.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onRescheduleTask(overdueTasks[0].id, todayStr)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Move to Today
            </button>
            <button
              type="button"
              onClick={() => onNavigate('planner')}
              className="min-h-[38px] rounded-xl border border-amber-500/30 px-3.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-500/10 whitespace-nowrap"
            >
              Repair Schedule
            </button>
          </div>
        </div>
      )}

      {/* Top Overview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Progress Ring & Primary Metrics */}
        <div className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 flex flex-col sm:flex-row items-center gap-6">
          <DailyRingGauge percentage={daily.progressPct} label="Daily Goal" />
          <div className="flex-1 w-full grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Required Done</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {daily.requiredCompleted}/{daily.requiredTotal}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Remaining</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {Math.max(0, daily.requiredTotal - daily.requiredCompleted)}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Study Today</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-indigo-500">
                {formatDurationMinutes(todayStudyMins)}
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Exercise Today</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-500">
                {formatDurationMinutes(todayExerciseMins)}
              </div>
            </div>
          </div>
        </div>

        {/* Active Timer + Streak + Weekly Goal Snapshot */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 flex flex-col justify-between">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                {activeTimer ? `${activeTimer.kind.toUpperCase()} Timer (${activeTimer.status})` : 'Active Timer'}
              </div>
              {activeTimer ? (
                <>
                  <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                    {formatClockSeconds(timerRemaining)}
                  </div>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {activeTimer.taskTitle || activeTimer.subjectName || activeTimer.exerciseCategory}
                    {timerPaused > 0 ? ` · Paused ${formatClockSeconds(timerPaused)}` : ''}
                  </p>
                </>
              ) : (
                <>
                  <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-400 dark:text-zinc-600">
                    00:00
                  </div>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    No active session running
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  activeTimer?.kind === 'exercise'
                    ? 'exercise'
                    : activeTimer?.kind === 'pomodoro'
                      ? 'focus-lock'
                      : 'study'
                )
              }
              className="mt-4 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Clock className="h-3.5 w-3.5" />
              {activeTimer ? 'Open Active Timer' : 'Launch Study Timer'}
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 flex flex-col justify-between">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Current Streak</div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {maxHabitStreak} days
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {habitsTodayDone} of {bundle.habits.length} habits checked today
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="mt-4 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Manage Habits
            </button>
          </div>

          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 flex flex-col justify-between">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Weekly Activity</div>
              <div className="mt-2 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {weekly.combinedHours}h
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {weekly.totalStudyHours}h study · {weekly.totalExerciseHours}h exercise
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="mt-4 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              Weekly Overview
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Split: Today's Missions + Habits & Upcoming */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Today's Missions */}
        <section className="lg:col-span-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
                Today&apos;s Missions
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Required tasks determine daily completion and Focus Lock status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              View All Tasks
            </button>
          </div>

          {todaysTasks.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                No missions scheduled for today yet.
              </p>
              <button
                type="button"
                onClick={onNewTask}
                className="mt-3 min-h-[40px] rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Create First Mission
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {todaysTasks.map((task, idx) => {
                const isDone = task.state === 'completed';
                const evalResult = evaluateTaskVerification(
                  task,
                  bundle.studySessions,
                  bundle.exerciseSessions,
                  bundle.evidence,
                  bundle.focusSessions
                );
                const isExpanded = expandedTaskId === task.id;
                const draftReflection = reflectionMap[task.id] ?? task.reflectionText ?? '';

                return (
                  <div key={task.id} className="py-3.5 first:pt-4 last:pb-1">
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => onToggleTaskComplete(task)}
                        aria-label={`${isDone ? 'Reopen' : 'Complete'} mission '${task.title}'`}
                        className="mt-0.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-[var(--accent)]"
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                            className={`text-left text-sm font-medium transition-colors ${
                              isDone
                                ? 'line-through text-zinc-400 dark:text-zinc-500'
                                : 'text-zinc-900 dark:text-zinc-100 hover:text-[var(--accent)]'
                            }`}
                          >
                            {task.title}
                          </button>
                          <div className="flex items-center gap-1">
                            {!isDone && evalResult.needsTimer && (
                              <button
                                type="button"
                                onClick={() => onStartTaskTimer(task)}
                                aria-label={`Start timer for '${task.title}'`}
                                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:opacity-90 whitespace-nowrap"
                              >
                                <Play className="h-3 w-3" />
                                Timer ({Math.round(evalResult.timerTargetSeconds / 60)}m)
                              </button>
                            )}
                            {!isDone && evalResult.needsEvidence && (
                              <button
                                type="button"
                                onClick={() => onOpenProofMode(task)}
                                aria-label={`Upload proof for '${task.title}'`}
                                className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
                              >
                                <Camera className="h-3 w-3" />
                                Proof ({evalResult.evidenceCount})
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onReorderTask(task.id, 'up')}
                              disabled={idx === 0}
                              aria-label={`Move '${task.title}' up`}
                              className="min-h-[32px] min-w-[32px] hidden sm:flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onReorderTask(task.id, 'down')}
                              disabled={idx === todaysTasks.length - 1}
                              aria-label={`Move '${task.title}' down`}
                              className="min-h-[32px] min-w-[32px] hidden sm:flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              aria-label={`Edit '${task.title}'`}
                              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task)}
                              aria-label={`Delete '${task.title}'`}
                              className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-red-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Unboxed zero-pill metadata */}
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                          <span>{task.category}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              task.priority === 'critical'
                                ? 'text-red-500 font-medium'
                                : task.priority === 'high'
                                  ? 'text-amber-500 font-medium'
                                  : ''
                            }
                          >
                            {task.priority.charAt(0).toUpperCase() + task.priority.slice(1)} priority
                          </span>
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
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              evalResult.status === 'completed' ||
                              evalResult.status === 'requirements_satisfied'
                                ? 'text-emerald-500 font-medium'
                                : evalResult.status === 'evidence_submitted'
                                  ? 'text-indigo-500 font-medium'
                                  : ''
                            }
                          >
                            {evalResult.statusLabel}
                          </span>
                        </div>

                        {isExpanded && (
                          <div className="mt-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 p-3 text-xs text-zinc-600 dark:text-zinc-300 space-y-2.5">
                            {task.description && <p>{task.description}</p>}
                            {evalResult.missingRequirements.length > 0 && (
                              <p className="text-amber-600 dark:text-amber-400">
                                Remaining: {evalResult.missingRequirements.join(' · ')}
                              </p>
                            )}
                            {evalResult.needsReflection && (
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={draftReflection}
                                  onChange={(e) =>
                                    setReflectionMap((m) => ({ ...m, [task.id]: e.target.value }))
                                  }
                                  placeholder="Write completion reflection..."
                                  className="flex-1 min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={draftReflection.trim().length < 3}
                                  onClick={() => onSaveReflection(task.id, draftReflection.trim())}
                                  className="min-h-[34px] rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-white disabled:opacity-50"
                                >
                                  Save Reflection
                                </button>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              <button
                                type="button"
                                onClick={() => onRescheduleTask(task.id, addDays(todayStr, 1))}
                                className="text-[var(--accent)] hover:underline font-medium"
                              >
                                Reschedule to Tomorrow
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenProofMode(task)}
                                className="text-zinc-700 dark:text-zinc-200 hover:underline font-medium"
                              >
                                Attach Evidence
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Today's Habits + Weekly Goals + Upcoming */}
        <div className="lg:col-span-4 space-y-5">
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Current Habits
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                All Habits
              </button>
            </div>
            <div className="space-y-2">
              {bundle.habits.map((h) => {
                const stats = calculateHabitStreaks(h, bundle.habitLogs, todayStr);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onToggleHabitToday(h.id)}
                    className="w-full min-h-[44px] flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 px-3.5 py-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/70 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {stats.completedToday ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-zinc-400" />
                      )}
                      <span className="text-sm font-medium text-zinc-800 dark:text-zinc-200 truncate">
                        {h.name}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums shrink-0">
                      {stats.currentStreak}d
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Weekly Goal Progress
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('activity')}
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                Details
              </button>
            </div>
            <div className="space-y-3.5">
              {weekly.goalProgress.map((gp) => (
                <div key={gp.goal.id}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {gp.goal.title}
                    </span>
                    <span className="font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {gp.actualHours}h / {gp.goal.targetHours}h ({gp.completionPct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                      style={{ width: `${gp.completionPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {upcomingTasks.length > 0 && (
            <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 mb-3">
                Upcoming Missions
              </h3>
              <div className="space-y-2.5">
                {upcomingTasks.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-800 dark:text-zinc-200 truncate">{t.title}</span>
                    <span className="font-mono text-zinc-500 dark:text-zinc-400 shrink-0 tabular-nums">
                      {t.scheduledDate}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
