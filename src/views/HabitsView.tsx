import React, { useState } from 'react';
import { CheckCircle2, Circle, Flame, Plus, Trash2 } from 'lucide-react';
import type { DashboardBundle, Habit, VerificationType } from '../types/focuslock';
import { addDays, calculateHabitStreaks, toDateKey } from '../utils/logic';

interface HabitsViewProps {
  bundle: DashboardBundle;
  onAddHabit: (payload: {
    name: string;
    category: string;
    recurrence: Habit['recurrence'];
    verificationType: VerificationType;
    targetPerWeek: number;
  }) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
  onToggleHabitDate: (habitId: string, date: string) => Promise<void>;
}

export const HabitsView: React.FC<HabitsViewProps> = ({
  bundle,
  onAddHabit,
  onDeleteHabit,
  onToggleHabitDate,
}) => {
  const todayStr = toDateKey(new Date());
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Reading');
  const [recurrence, setRecurrence] = useState<Habit['recurrence']>('daily');
  const [verificationType, setVerificationType] = useState<VerificationType>('manual');
  const [targetPerWeek, setTargetPerWeek] = useState(7);

  const last14Days = Array.from({ length: 14 }, (_, i) => addDays(todayStr, -(13 - i)));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onAddHabit({
      name: name.trim(),
      category,
      recurrence,
      verificationType,
      targetPerWeek,
    });
    setName('');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Habits & Consistency
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Build daily, weekday, or weekly habits with accurate streak tracking and flexible verification.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 grid grid-cols-1 sm:grid-cols-5 gap-3"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Habit name (e.g. Practice Spanish 20m)"
          className="sm:col-span-2 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
        >
          <option value="Reading">Reading</option>
          <option value="Fitness">Fitness</option>
          <option value="Language">Language</option>
          <option value="Study">Study</option>
          <option value="Coding">Coding</option>
          <option value="Personal">Personal</option>
        </select>
        <select
          value={recurrence}
          onChange={(e) => {
            const val = e.target.value as Habit['recurrence'];
            setRecurrence(val);
            setTargetPerWeek(val === 'weekdays' ? 5 : val === 'weekly' ? 3 : 7);
          }}
          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
        >
          <option value="daily">Daily</option>
          <option value="weekdays">Weekdays</option>
          <option value="weekly">Weekly</option>
          <option value="custom">Custom</option>
        </select>
        <button
          type="submit"
          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" />
          Add Habit
        </button>
      </form>

      <div className="space-y-4">
        {bundle.habits.map((h) => {
          const streak = calculateHabitStreaks(h, bundle.habitLogs, todayStr);
          const completedSet = new Set(
            bundle.habitLogs.filter((l) => l.habitId === h.id && l.completed).map((l) => l.date)
          );
          return (
            <div
              key={h.id}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleHabitDate(h.id, todayStr)}
                    aria-label={`Toggle habit '${h.name}' for today`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-[var(--accent)]"
                  >
                    {streak.completedToday ? (
                      <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                    ) : (
                      <Circle className="h-6 w-6" />
                    )}
                  </button>
                  <div>
                    <div className="text-base font-semibold">{h.name}</div>
                    <div className="text-xs text-zinc-500">
                      {h.category} · {h.recurrence} · {h.verificationType}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-5 font-mono text-xs tabular-nums">
                  <div className="flex items-center gap-1.5 text-amber-500">
                    <Flame className="h-4 w-4" />
                    <span>{streak.currentStreak}d current</span>
                  </div>
                  <div className="text-zinc-500">Best {streak.longestStreak}d</div>
                  <div className="text-emerald-500 font-semibold">{streak.completionRatePct}% (30d)</div>
                  <button
                    type="button"
                    onClick={() => onDeleteHabit(h.id)}
                    aria-label={`Delete habit ${h.name}`}
                    className="p-1.5 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* 14-day interactive mini calendar */}
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                {last14Days.map((d) => {
                  const done = completedSet.has(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => onToggleHabitDate(h.id, d)}
                      title={`${h.name} on ${d}`}
                      aria-label={`Toggle ${h.name} on ${d}`}
                      className={`h-8 w-8 rounded-lg font-mono text-[10px] tabular-nums transition-colors ${
                        done
                          ? 'bg-emerald-500 text-white font-semibold'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {d.slice(8)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
