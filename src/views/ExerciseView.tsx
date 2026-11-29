import React, { useState } from 'react';
import { Activity, Pause, Play, Plus, RotateCcw, Square, Trash2 } from 'lucide-react';
import type { ActiveTimerState, DashboardBundle, ExerciseSession } from '../types/focuslock';
import {
  calculateTimerElapsedSeconds,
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

interface ExerciseViewProps {
  bundle: DashboardBundle;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  onStartExerciseTimer: (opts: {
    category: string;
    minutes: number;
    intensity: ExerciseSession['intensity'];
  }) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onSaveExerciseSession: (payload: {
    category: string;
    durationSeconds: number;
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
  const [manualMinutes, setManualMinutes] = useState(30);
  const [manualDate, setManualDate] = useState(toDateKey(new Date()));
  const [manualNotes, setManualNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const todayStr = toDateKey(new Date());
  const weekSet = new Set(getWeekDates(todayStr, bundle.settings.firstDayOfWeek));
  const monthPrefix = todayStr.slice(0, 7);

  const weeklyExerciseMins = Math.round(
    bundle.exerciseSessions
      .filter((e) => weekSet.has(e.date))
      .reduce((acc, e) => acc + e.durationSeconds, 0) / 60
  );
  const monthlyExerciseMins = Math.round(
    bundle.exerciseSessions
      .filter((e) => e.date.startsWith(monthPrefix))
      .reduce((acc, e) => acc + e.durationSeconds, 0) / 60
  );

  const isExTimer = activeTimer?.kind === 'exercise';
  const elapsedSeconds = isExTimer
    ? calculateTimerElapsedSeconds(activeTimer, nowMs)
    : 0;

  const resolvedCategory =
    category === 'Custom' && customCategory.trim() ? customCategory.trim() : category;

  const handleSaveTimerSession = async () => {
    if (!activeTimer || !isExTimer) return;
    const secs = Math.max(60, calculateTimerElapsedSeconds(activeTimer, Date.now()));
    setSaving(true);
    try {
      await onSaveExerciseSession({
        category: activeTimer.exerciseCategory,
        durationSeconds: secs,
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
        category: resolvedCategory,
        durationSeconds: Math.max(5, manualMinutes) * 60,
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
            Track physical training separately from study time. Rest days and sustainable pacing are built into your goals.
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
            <h3 className="text-base font-semibold">Exercise Timer</h3>
            <Activity className="h-4 w-4 text-emerald-500" />
          </div>

          <div className="text-center py-2">
            <div className="font-mono text-5xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {formatClockSeconds(elapsedSeconds)}
            </div>
            <p className="mt-2 text-xs text-zinc-500">
              {isExTimer && activeTimer
                ? `${activeTimer.exerciseCategory} · ${activeTimer.intensity} intensity`
                : 'Select an activity and start live workout tracking'}
            </p>
          </div>

          {!isExTimer && (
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
                  })
                }
                className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <Play className="h-4 w-4" />
                Start Workout Timer
              </button>
            ) : (
              <>
                {activeTimer.status === 'running' ? (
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
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 text-sm text-zinc-500"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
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
                min={5}
                max={300}
                value={manualMinutes}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setManualMinutes(v);
                  setTargetMinutes(v);
                }}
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
                  </div>
                  <div className="text-xs text-zinc-500">
                    {ex.date} {ex.notes ? `· ${ex.notes}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-sm font-semibold text-emerald-500 tabular-nums">
                    {formatDurationMinutes(Math.round(ex.durationSeconds / 60))}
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
