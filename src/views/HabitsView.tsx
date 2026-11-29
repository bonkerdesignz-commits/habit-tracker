import React, { useState } from 'react';
import { CalendarDays, CheckCircle2, Circle, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import type { DashboardBundle, Habit, VerificationType } from '../types/focuslock';
import { addDays, calculateHabitStreaks, toDateKey } from '../utils/logic';

interface HabitsViewProps {
  bundle: DashboardBundle;
  onAddHabit: (payload: {
    name: string;
    description?: string;
    category: string;
    recurrence: Habit['recurrence'];
    verificationType: VerificationType;
    targetPerWeek: number;
    startDate?: string | null;
    endDate?: string | null;
    reminderTime?: string | null;
  }) => Promise<void>;
  onEditHabit: (id: string, payload: Partial<Habit>) => Promise<void>;
  onDeleteHabit: (id: string) => Promise<void>;
  onToggleHabitDate: (habitId: string, date: string) => Promise<void>;
}

export const HabitsView: React.FC<HabitsViewProps> = ({
  bundle,
  onAddHabit,
  onEditHabit,
  onDeleteHabit,
  onToggleHabitDate,
}) => {
  const todayStr = toDateKey(new Date());
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Reading');
  const [recurrence, setRecurrence] = useState<Habit['recurrence']>('daily');
  const [verificationType, setVerificationType] = useState<VerificationType>('manual');
  const [targetPerWeek, setTargetPerWeek] = useState(7);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reminderTime, setReminderTime] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    description: string;
    category: string;
    recurrence: Habit['recurrence'];
    verificationType: VerificationType;
    targetPerWeek: number;
    reminderTime: string;
  } | null>(null);
  const [expandedGridIds, setExpandedGridIds] = useState<Record<string, boolean>>({});

  const last14Days = Array.from({ length: 14 }, (_, i) => addDays(todayStr, -(13 - i)));
  const last30Days = Array.from({ length: 30 }, (_, i) => addDays(todayStr, -(29 - i)));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onAddHabit({
      name: name.trim(),
      description: description.trim(),
      category,
      recurrence,
      verificationType,
      targetPerWeek,
      startDate: startDate || null,
      endDate: endDate || null,
      reminderTime: reminderTime || null,
    });
    setName('');
    setDescription('');
    setStartDate('');
    setEndDate('');
    setReminderTime('');
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Habits &amp; Consistency
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Build daily, weekday, or weekly habits with accurate streak tracking, reminders, and 30-day history grids.
        </p>
      </div>

      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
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
            aria-label="Habit category"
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
            aria-label="Habit recurrence"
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
        </div>

        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs font-medium text-[var(--accent)] hover:underline"
          >
            {showAdvanced ? 'Hide Schedule & Reminder Options' : '+ Add Description, Dates, Reminder & Verification'}
          </button>
        </div>

        {showAdvanced && (
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Habit description / cue"
              className="sm:col-span-2 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
            />
            <select
              value={verificationType}
              onChange={(e) => setVerificationType(e.target.value as VerificationType)}
              aria-label="Habit verification method"
              className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
            >
              <option value="manual">Manual Check-in</option>
              <option value="photo">Photo Proof</option>
              <option value="reflection">Reflection</option>
              <option value="study_timer">Study Timer</option>
              <option value="exercise_timer">Exercise Timer</option>
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              title="Start date (optional)"
              aria-label="Habit start date"
              className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                title="End date (optional)"
                aria-label="Habit end date"
                className="flex-1 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs"
              />
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                title="Reminder time (optional)"
                aria-label="Habit reminder time"
                className="w-24 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs"
              />
            </div>
          </div>
        )}
      </form>

      <div className="space-y-4">
        {bundle.habits.map((h) => {
          const streak = calculateHabitStreaks(h, bundle.habitLogs, todayStr);
          const completedSet = new Set(
            bundle.habitLogs.filter((l) => l.habitId === h.id && l.completed).map((l) => l.date)
          );
          const show30 = Boolean(expandedGridIds[h.id]);
          const gridDays = show30 ? last30Days : last14Days;
          const isEditing = editingHabitId === h.id && editDraft !== null;

          return (
            <div
              key={h.id}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5"
            >
              {isEditing ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={editDraft.name}
                      onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                      className="sm:col-span-2 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={editDraft.category}
                      onChange={(e) => setEditDraft({ ...editDraft, category: e.target.value })}
                      className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                    />
                    <select
                      value={editDraft.recurrence}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          recurrence: e.target.value as Habit['recurrence'],
                        })
                      }
                      className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
                    >
                      <option value="daily">Daily</option>
                      <option value="weekdays">Weekdays</option>
                      <option value="weekly">Weekly</option>
                      <option value="custom">Custom</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={editDraft.description}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, description: e.target.value })
                      }
                      placeholder="Description..."
                      className="sm:col-span-2 min-h-[36px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                    />
                    <input
                      type="time"
                      value={editDraft.reminderTime}
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, reminderTime: e.target.value })
                      }
                      className="min-h-[36px] rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHabitId(null);
                        setEditDraft(null);
                      }}
                      className="min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onEditHabit(h.id, {
                          name: editDraft.name,
                          description: editDraft.description,
                          category: editDraft.category,
                          recurrence: editDraft.recurrence,
                          verificationType: editDraft.verificationType,
                          targetPerWeek: editDraft.targetPerWeek,
                          reminderTime: editDraft.reminderTime || null,
                        });
                        setEditingHabitId(null);
                        setEditDraft(null);
                      }}
                      className="min-h-[34px] rounded-lg bg-[var(--accent)] px-4 text-xs font-medium text-white"
                    >
                      Save Habit
                    </button>
                  </div>
                </div>
              ) : (
                <>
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
                          {h.reminderTime ? ` · Reminder ${h.reminderTime}` : ''}
                        </div>
                        {h.description && (
                          <p className="text-xs text-zinc-400 mt-0.5">{h.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
                      <div className="flex items-center gap-1.5 text-amber-500">
                        <Flame className="h-4 w-4" />
                        <span>{streak.currentStreak}d current</span>
                      </div>
                      <div className="text-zinc-500">Best {streak.longestStreak}d</div>
                      <div className="text-emerald-500 font-semibold">{streak.completionRatePct}% (30d)</div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedGridIds((prev) => ({ ...prev, [h.id]: !prev[h.id] }))
                        }
                        title="Toggle 14-day / 30-day calendar grid"
                        className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 dark:border-zinc-700 px-2 py-1 text-[11px] font-sans text-zinc-600 dark:text-zinc-300"
                      >
                        <CalendarDays className="h-3 w-3" />
                        {show30 ? '30d Grid' : '14d Strip'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingHabitId(h.id);
                          setEditDraft({
                            name: h.name,
                            description: h.description || '',
                            category: h.category,
                            recurrence: h.recurrence,
                            verificationType: h.verificationType,
                            targetPerWeek: h.targetPerWeek,
                            reminderTime: h.reminderTime || '',
                          });
                        }}
                        aria-label={`Edit habit ${h.name}`}
                        className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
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

                  {/* 14-day or 30-day interactive mini calendar */}
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    {gridDays.map((d) => {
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
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
