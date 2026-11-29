import React, { useState } from 'react';
import { Calendar, Wand2, RotateCcw, Check } from 'lucide-react';
import type { DashboardBundle } from '../types/focuslock';
import {
  autoScheduleTasks,
  formatShortDay,
  getWeekDates,
  toDateKey,
  type SuggestedSlot,
} from '../utils/logic';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface PlannerViewProps {
  bundle: DashboardBundle;
  onApplySchedule: (
    updates: Array<{ taskId: string; scheduledDate: string; startTime: string }>
  ) => Promise<void>;
  onNewTaskForDate: (date: string) => void;
}

export const PlannerView: React.FC<PlannerViewProps> = ({
  bundle,
  onApplySchedule,
  onNewTaskForDate,
}) => {
  const todayStr = toDateKey(new Date());
  const weekDates = getWeekDates(todayStr, bundle.settings.firstDayOfWeek);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [suggestedSlots, setSuggestedSlots] = useState<SuggestedSlot[]>([]);
  const [confirmApplyOpen, setConfirmApplyOpen] = useState(false);
  const [applying, setApplying] = useState(false);

  const overdueTasks = bundle.tasks.filter(
    (t) => t.state === 'overdue' || (t.scheduledDate < todayStr && t.state !== 'completed')
  );

  const generateDailySchedule = () => {
    const slots = autoScheduleTasks(
      bundle.tasks,
      selectedDate,
      bundle.settings.dailyAvailabilityStart,
      bundle.settings.dailyAvailabilityEnd,
      10
    );
    setSuggestedSlots(slots);
  };

  const generateRepairSchedule = () => {
    const combinedTasks = bundle.tasks.map((t) =>
      overdueTasks.some((o) => o.id === t.id)
        ? { ...t, scheduledDate: todayStr, state: 'overdue' as const, startTime: null }
        : t
    );
    const slots = autoScheduleTasks(
      combinedTasks,
      todayStr,
      bundle.settings.dailyAvailabilityStart,
      bundle.settings.dailyAvailabilityEnd,
      10
    );
    setSelectedDate(todayStr);
    setSuggestedSlots(slots);
  };

  const dayTasks = bundle.tasks
    .filter((t) => t.scheduledDate === selectedDate)
    .sort((a, b) => (a.startTime || '99:99').localeCompare(b.startTime || '99:99'));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Weekly Planner & Smart Scheduler
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Automatically distribute tasks into open availability ({bundle.settings.dailyAvailabilityStart} – {bundle.settings.dailyAvailabilityEnd}) without overlaps.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {overdueTasks.length > 0 && (
            <button
              type="button"
              onClick={generateRepairSchedule}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-600 dark:text-amber-300 hover:bg-amber-500/20 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Repair {overdueTasks.length} Missed
            </button>
          )}
          <button
            type="button"
            onClick={generateDailySchedule}
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Auto-Schedule Day
          </button>
        </div>
      </div>

      {/* 7-Day Selector Strip */}
      <div className="grid grid-cols-7 gap-2">
        {weekDates.map((d) => {
          const count = bundle.tasks.filter((t) => t.scheduledDate === d).length;
          const active = selectedDate === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                setSelectedDate(d);
                setSuggestedSlots([]);
              }}
              className={`min-h-[68px] rounded-2xl border p-2.5 text-center transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
              }`}
            >
              <div className="text-[11px] font-medium">{formatShortDay(d)}</div>
              <div className="mt-0.5 font-mono text-base font-bold tabular-nums">
                {d.slice(8)}
              </div>
              <div className="mt-0.5 font-mono text-[10px] opacity-75 tabular-nums">
                {count} tasks
              </div>
            </button>
          );
        })}
      </div>

      {/* Suggested Auto-Schedule Preview */}
      {suggestedSlots.length > 0 && (
        <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                Suggested Non-Overlapping Schedule ({suggestedSlots.length} tasks)
              </h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-300">
                Review proposed time slots before committing changes. Existing tasks are never deleted.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSuggestedSlots([])}
                className="min-h-[36px] rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 text-xs font-medium text-zinc-700 dark:text-zinc-200"
              >
                Dismiss
              </button>
              <button
                type="button"
                onClick={() => setConfirmApplyOpen(true)}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                <Check className="h-3.5 w-3.5" />
                Approve & Apply
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {suggestedSlots.map((slot) => (
              <div
                key={slot.taskId}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {slot.taskTitle}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                    {slot.suggestedStartTime} ({slot.durationMinutes}m)
                  </span>
                </div>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {slot.suggestedDate} · {slot.reason}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected Day Timeline */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-zinc-400" />
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
              Schedule for {selectedDate}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNewTaskForDate(selectedDate)}
            className="text-xs font-medium text-[var(--accent)] hover:underline"
          >
            + Add to {selectedDate}
          </button>
        </div>

        {dayTasks.length === 0 ? (
          <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No missions planned on {selectedDate}.
          </p>
        ) : (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {dayTasks.map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-16 shrink-0 font-mono text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {t.startTime || 'Unscheduled'}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {t.title}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      {t.category} · {t.estimatedMinutes}m · {t.state.replace('_', ' ')}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 capitalize shrink-0">
                  {t.priority}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmApplyOpen}
        title="Apply Suggested Schedule?"
        description={`This will update start times and dates for ${suggestedSlots.length} mission(s) without deleting any existing tasks.`}
        confirmLabel="Apply Schedule"
        loading={applying}
        onCancel={() => setConfirmApplyOpen(false)}
        onConfirm={async () => {
          setApplying(true);
          try {
            await onApplySchedule(
              suggestedSlots.map((s) => ({
                taskId: s.taskId,
                scheduledDate: s.suggestedDate,
                startTime: s.suggestedStartTime,
              }))
            );
            setSuggestedSlots([]);
            setConfirmApplyOpen(false);
          } finally {
            setApplying(false);
          }
        }}
      />
    </div>
  );
};
