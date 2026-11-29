import React, { useState } from 'react';
import {
  Activity,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { ActiveTimerState, DashboardBundle, ExerciseSession } from '../types/focuslock';
import {
  calculateTimerElapsedSeconds,
  calculateTimerPausedSeconds,
  formatClockSeconds,
  formatDurationMinutes,
  getWeekDates,
  toDateKey,
} from '../utils/logic';

const EXERCISE_CATEGORIES = [
  'Walking',
  'Running',
  'Cycling',
  'Gym',
  'Stretching',
  'Yoga',
  'Sports',
  'Custom',
];

const EXERCISE_PRESETS = [5, 10, 15, 25, 30, 45, 60];

interface ExerciseViewProps {
  bundle: DashboardBundle;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  onStartExerciseTimer: (opts: {
    category: string;
    minutes: number;
    intensity: ExerciseSession['intensity'];
    taskId?: string | null;
    taskTitle?: string;
    soundEnabled?: boolean;
  }) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onSaveExerciseSession: (payload: {
    taskId?: string | null;
    taskTitle?: string;
    category: string;
    durationSeconds: number;
    pausedDurationSeconds: number;
    sessionStatus: 'completed' | 'cancelled';
    date: string;
    startedAt: string;
    endedAt: string;
    notes: string;
    intensity: ExerciseSession['intensity'];
    clientSessionKey: string;
  }) => Promise<void>;
  onDeleteExerciseSession: (id: string) => Promise<void>;
}

export const ExerciseView: React.FC<ExerciseViewProps> = ({
  bundle,
  activeTimer,
  nowMs,
  onStartExerciseTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onSaveExerciseSession,
  onDeleteExerciseSession,
}) => {
  const [category, setCategory] = useState('Running');
  const [customCategory, setCustomCategory] = useState('');
  const [targetMinutes, setTargetMinutes] = useState(30);
  const [intensity, setIntensity] = useState<ExerciseSession['intensity']>('moderate');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [manualMinutes, setManualMinutes] = useState(30);
  const [manualDate, setManualDate] = useState(toDateKey(new Date()));
  const [manualNotes, setManualNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const todayStr = toDateKey(new Date());
  const weekSet = new Set(getWeekDates(todayStr, bundle.settings.firstDayOfWeek));
  const monthPrefix = todayStr.slice(0, 7);

  const weeklyExerciseMins = Math.round(
    bundle.exerciseSessions
      .filter((e) => weekSet.has(e.date) && e.sessionStatus !== 'cancelled')
      .reduce((acc, e) => acc + e.durationSeconds, 0) / 60
  );
  const monthlyExerciseMins = Math.round(
    bundle.exerciseSessions
      .filter((e) => e.date.startsWith(monthPrefix) && e.sessionStatus !== 'cancelled')
      .reduce((acc, e) => acc + e.durationSeconds, 0) / 60
  );

  const exerciseTasks = bundle.tasks.filter((t) => t.state !== 'completed');
  const linkedTask = exerciseTasks.find((t) => t.id === selectedTaskId) || null;

  const isExTimer = activeTimer?.kind === 'exercise';
  const elapsedSeconds =
    isExTimer && activeTimer ? calculateTimerElapsedSeconds(activeTimer, nowMs) : 0;
  const pausedSeconds =
    isExTimer && activeTimer ? calculateTimerPausedSeconds(activeTimer, nowMs) : 0;
  const remainingSeconds =
    isExTimer && activeTimer
      ? Math.max(0, activeTimer.targetSeconds - elapsedSeconds)
      : targetMinutes * 60;
  const progressPct =
    isExTimer && activeTimer
      ? Math.min(
          100,
          Math.round((elapsedSeconds / Math.max(1, activeTimer.targetSeconds)) * 100)
        )
      : 0;

  const resolvedCategory =
    category === 'Custom' && customCategory.trim() ? customCategory.trim() : category;

  const handleSaveTimerSession = async () => {
    if (!activeTimer || !isExTimer) return;
    const now = Date.now();
    const secs = Math.max(1, calculateTimerElapsedSeconds(activeTimer, now));
    const pausedSecs = calculateTimerPausedSeconds(activeTimer, now);
    setSaving(true);
    try {
      await onSaveExerciseSession({
        taskId: activeTimer.taskId || null,
        taskTitle: activeTimer.taskTitle || '',
        category: activeTimer.exerciseCategory,
        durationSeconds: secs,
        pausedDurationSeconds: pausedSecs,
        sessionStatus: 'completed',
        date: todayStr,
        startedAt: new Date(activeTimer.startedAtMs).toISOString(),
        endedAt: new Date().toISOString(),
        notes: manualNotes.trim(),
        intensity: activeTimer.intensity,
        clientSessionKey: activeTimer.id,
      });
      setManualNotes('');
      onResetTimer();
    } finally {
      setSaving(false);
    }
  };

  const handleManualLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveExerciseSession({
        taskId: linkedTask?.id || null,
        taskTitle: linkedTask?.title || '',
        category: resolvedCategory,
        durationSeconds: Math.max(1, manualMinutes) * 60,
        pausedDurationSeconds: 0,
        sessionStatus: 'completed',
        date: manualDate,
        startedAt: new Date().toISOString(),
        endedAt: new Date().toISOString(),
        notes: manualNotes.trim(),
        intensity,
        clientSessionKey: `manual-ex-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      });
      setManualNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Exercise & Movement
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Independent exercise timer, categories, optional mission linking, and weekly/monthly workout totals.
          </p>
        </div>
        <div className="flex items-center gap-6 font-mono tabular-nums text-xs">
          <div>
            <span className="text-zinc-500">This Week</span>
            <div className="text-base font-bold text-emerald-500">
              {formatDurationMinutes(weeklyExerciseMins)}
            </div>
          </div>
          <div>
            <span className="text-zinc-500">This Month</span>
            <div className="text-base font-bold text-zinc-900 dark:text-zinc-50">
              {formatDurationMinutes(monthlyExerciseMins)}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Live Exercise Timer */}
        <section className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              <h3 className="text-base font-semibold">Exercise Timer</h3>
            </div>
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label="Toggle exercise completion sound"
              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" />
              )}
              {soundEnabled ? 'Sound On' : 'Muted'}
            </button>
          </div>

          <div className="text-center py-2">
            <div
              data-testid="exercise-timer-countdown"
              className="font-mono text-5xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50"
            >
              {formatClockSeconds(remainingSeconds)}
            </div>
            <div className="mt-2 font-mono text-xs text-zinc-500 tabular-nums">
              Active: {formatClockSeconds(elapsedSeconds)} · Paused: {formatClockSeconds(pausedSeconds)} · {progressPct}%
            </div>
            <p className="mt-1.5 text-xs text-emerald-500 font-medium">
              {isExTimer && activeTimer
                ? `${activeTimer.exerciseCategory} · ${activeTimer.intensity} intensity${
                    activeTimer.taskTitle ? ` · ${activeTimer.taskTitle}` : ''
                  }`
                : 'Select an activity and target duration below'}
            </p>
          </div>

          <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {!isExTimer && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ex-cat" className="block text-xs font-medium text-zinc-500">
                    Activity
                  </label>
                  <select
                    id="ex-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                  >
                    {EXERCISE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="ex-int" className="block text-xs font-medium text-zinc-500">
                    Intensity
                  </label>
                  <select
                    id="ex-int"
                    value={intensity}
                    onChange={(e) => setIntensity(e.target.value as ExerciseSession['intensity'])}
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                  >
                    <option value="light">Light / Recovery</option>
                    <option value="moderate">Moderate</option>
                    <option value="vigorous">Vigorous</option>
                  </select>
                </div>
                {category === 'Custom' && (
                  <input
                    type="text"
                    placeholder="Custom activity name..."
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="col-span-2 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                  />
                )}
              </div>

              <div>
                <label htmlFor="ex-task-sel" className="block text-xs font-medium text-zinc-500">
                  Link Mission / Task (Optional)
                </label>
                <select
                  id="ex-task-sel"
                  value={selectedTaskId}
                  onChange={(e) => setSelectedTaskId(e.target.value)}
                  className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                >
                  <option value="">Standalone Workout</option>
                  {exerciseTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {EXERCISE_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setTargetMinutes(m)}
                    className={`min-h-[34px] rounded-xl border px-2.5 text-xs font-mono tabular-nums ${
                      targetMinutes === m
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={targetMinutes}
                  onChange={(e) => setTargetMinutes(Math.max(1, Number(e.target.value)))}
                  aria-label="Custom exercise target minutes"
                  className="w-16 min-h-[34px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs font-mono tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {!isExTimer ? (
              <button
                type="button"
                onClick={() =>
                  onStartExerciseTimer({
                    category: resolvedCategory,
                    minutes: targetMinutes,
                    intensity,
                    taskId: linkedTask?.id || null,
                    taskTitle: linkedTask?.title || '',
                    soundEnabled,
                  })
                }
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <Play className="h-4 w-4" />
                Start Workout Timer
              </button>
            ) : (
              <>
                {activeTimer?.status === 'running' ? (
                  <button
                    type="button"
                    onClick={onPauseTimer}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-5 text-sm font-medium"
                  >
                    <Pause className="h-4 w-4" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onResumeTimer}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-medium text-white"
                  >
                    <Play className="h-4 w-4" />
                    Resume
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveTimerSession}
                  disabled={saving}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-medium text-white"
                >
                  <Square className="h-4 w-4" />
                  Finish & Log
                </button>
                <button
                  type="button"
                  onClick={onResetTimer}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 text-sm text-zinc-500 hover:text-red-500"
                >
                  <XCircle className="h-4 w-4" />
                  Cancel
                </button>
              </>
            )}
          </div>
        </section>

        {/* Manual Duration Entry */}
        <form
          onSubmit={handleManualLog}
          className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4"
        >
          <h3 className="text-base font-semibold">Manual Exercise Log</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-man-mins" className="block text-xs font-medium text-zinc-500">
                Duration (minutes)
              </label>
              <input
                id="ex-man-mins"
                type="number"
                min={1}
                max={300}
                value={manualMinutes}
                onChange={(e) => setManualMinutes(Number(e.target.value))}
                className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="ex-man-date" className="block text-xs font-medium text-zinc-500">
                Date
              </label>
              <input
                id="ex-man-date"
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="ex-man-notes" className="block text-xs font-medium text-zinc-500">
              Notes (Optional)
            </label>
            <input
              id="ex-man-notes"
              type="text"
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="Distance, sets, or how you felt..."
              className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-sm font-medium text-white dark:text-zinc-900 hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Log {resolvedCategory} Session
          </button>
        </form>
      </div>

      {/* Exercise Category Breakdown */}
      {(() => {
        const valid = bundle.exerciseSessions.filter((e) => e.sessionStatus !== 'cancelled');
        const map = new Map<string, { secs: number; count: number }>();
        for (const e of valid) {
          const cur = map.get(e.category) || { secs: 0, count: 0 };
          cur.secs += e.durationSeconds;
          cur.count += 1;
          map.set(e.category, cur);
        }
        const totalSecs = Array.from(map.values()).reduce((a, b) => a + b.secs, 0);
        const rows = Array.from(map.entries())
          .map(([cat, info]) => ({
            cat,
            mins: Math.round(info.secs / 60),
            count: info.count,
            pct: totalSecs > 0 ? Math.round((info.secs / totalSecs) * 100) : 0,
          }))
          .sort((a, b) => b.mins - a.mins);
        if (rows.length === 0) return null;
        return (
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6 space-y-3">
            <h3 className="text-base font-semibold">Exercise Category Breakdown</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {rows.map((r) => (
                <div key={r.cat} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">
                      {r.cat} ({r.count} {r.count === 1 ? 'session' : 'sessions'})
                    </span>
                    <span className="font-mono text-emerald-500 font-semibold tabular-nums">
                      {formatDurationMinutes(r.mins)} · {r.pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${r.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })()}

      {/* Exercise Session History */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6">
        <h3 className="text-base font-semibold mb-4">Exercise Session History</h3>
        {bundle.exerciseSessions.length === 0 ? (
          <p className="text-sm text-zinc-500">No exercise sessions recorded yet.</p>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {bundle.exerciseSessions.map((ex) => (
              <div key={ex.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium">
                    {ex.category} · <span className="capitalize text-zinc-500">{ex.intensity}</span>
                    {ex.taskTitle ? ` · ${ex.taskTitle}` : ''}
                  </div>
                  <div className="text-xs text-zinc-500">
                    {ex.date}
                    {ex.notes ? ` · ${ex.notes}` : ''}
                    {ex.pausedDurationSeconds && ex.pausedDurationSeconds > 0
                      ? ` · Paused ${formatClockSeconds(ex.pausedDurationSeconds)}`
                      : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-sm font-semibold text-emerald-500 tabular-nums">
                    {formatClockSeconds(ex.durationSeconds)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteExerciseSession(ex.id)}
                    aria-label={`Delete exercise session on ${ex.date}`}
                    className="p-1.5 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
