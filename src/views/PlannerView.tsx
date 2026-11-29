import React, { useState } from 'react';
import { Calendar, Check, ChevronLeft, ChevronRight, Plus, RotateCcw, Trash2, Wand2 } from 'lucide-react';
import type { CalendarEvent, DashboardBundle } from '../types/focuslock';
import {
  autoScheduleTasks,
  formatShortDay,
  getMonthGridDates,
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
  onAddCalendarEvent: (payload: {
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    category: string;
    recurring: CalendarEvent['recurring'];
    notes: string;
  }) => Promise<void>;
  onDeleteCalendarEvent: (id: string) => Promise<void>;
}

export const PlannerView: React.FC<PlannerViewProps> = ({
  bundle,
  onApplySchedule,
  onNewTaskForDate,
  onAddCalendarEvent,
  onDeleteCalendarEvent,
}) => {
  const todayStr = toDateKey(new Date());
  const weekDates = getWeekDates(todayStr, bundle.settings.firstDayOfWeek);
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month' | 'agenda'>('week');
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [yearMonth, setYearMonth] = useState(todayStr.slice(0, 7));
  const [suggestedSlots, setSuggestedSlots] = useState<SuggestedSlot[]>([]);
  const [confirmApplyOpen, setConfirmApplyOpen] = useState(false);
  const [applying, setApplying] = useState(false);

  // Calendar event creation form
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState(todayStr);
  const [evStart, setEvStart] = useState('14:00');
  const [evEnd, setEvEnd] = useState('15:00');
  const [evCategory, setEvCategory] = useState('Study');
  const [evNotes, setEvNotes] = useState('');

  const calendarEvents = bundle.calendarEvents || [];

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

  const dayEvents = calendarEvents
    .filter((ev) => ev.date === selectedDate)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const shiftMonth = (delta: number) => {
    const [y, m] = yearMonth.split('-').map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    setYearMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  };

  const monthCells = getMonthGridDates(yearMonth, bundle.settings.firstDayOfWeek);
  const weekdayHeaders =
    bundle.settings.firstDayOfWeek === 'monday'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const agendaDates = Array.from(
    new Set([
      ...bundle.tasks.filter((t) => t.scheduledDate >= todayStr).map((t) => t.scheduledDate),
      ...calendarEvents.filter((e) => e.date >= todayStr).map((e) => e.date),
    ])
  ).sort();

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Planner, Calendar &amp; Smart Scheduler
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Day, week, month, and agenda views alongside non-overlapping auto-scheduling ({bundle.settings.dailyAvailabilityStart} – {bundle.settings.dailyAvailabilityEnd}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            {(
              [
                ['day', 'Day'],
                ['week', 'Week'],
                ['month', 'Month'],
                ['agenda', 'Agenda'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium ${
                  viewMode === m
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                    : 'text-zinc-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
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

      {/* Week Selector Strip */}
      {viewMode === 'week' && (
        <div className="grid grid-cols-7 gap-2">
          {weekDates.map((d) => {
            const count =
              bundle.tasks.filter((t) => t.scheduledDate === d).length +
              calendarEvents.filter((e) => e.date === d).length;
            const active = selectedDate === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setSelectedDate(d);
                  setEvDate(d);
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
                  {count} items
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Month Grid View */}
      {viewMode === 'month' && (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold font-mono">{yearMonth}</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-zinc-200 dark:border-zinc-700"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-zinc-500">
            {weekdayHeaders.map((h) => (
              <div key={h}>{h}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((cell) => {
              const itemsCount =
                bundle.tasks.filter((t) => t.scheduledDate === cell.date).length +
                calendarEvents.filter((e) => e.date === cell.date).length;
              const isSelected = selectedDate === cell.date;
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.date);
                    setEvDate(cell.date);
                  }}
                  className={`min-h-[58px] rounded-xl border p-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  } ${cell.inMonth ? '' : 'opacity-40'}`}
                >
                  <div className="font-mono text-xs font-semibold tabular-nums">
                    {cell.date.slice(8)}
                  </div>
                  {itemsCount > 0 && (
                    <div className="mt-1 font-mono text-[10px] text-[var(--accent)]">
                      {itemsCount} item{itemsCount > 1 ? 's' : ''}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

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
                Approve &amp; Apply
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

      {/* Agenda View OR Selected Day Timeline + Add Calendar Event */}
      {viewMode === 'agenda' ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6 space-y-5">
          <h3 className="text-base font-semibold">Upcoming Agenda</h3>
          {agendaDates.length === 0 ? (
            <p className="text-sm text-zinc-500">No upcoming tasks or calendar events scheduled.</p>
          ) : (
            <div className="space-y-4">
              {agendaDates.map((d) => {
                const dTasks = bundle.tasks.filter((t) => t.scheduledDate === d);
                const dEvs = calendarEvents.filter((e) => e.date === d);
                return (
                  <div key={d} className="space-y-2 border-b border-zinc-200 dark:border-zinc-800 pb-4 last:border-b-0">
                    <div className="font-mono text-xs font-semibold text-[var(--accent)]">
                      {d} ({formatShortDay(d)})
                    </div>
                    {dEvs.map((ev) => (
                      <div key={ev.id} className="flex items-center justify-between gap-3 text-xs bg-zinc-50 dark:bg-zinc-900/60 rounded-xl px-3 py-2">
                        <div>
                          <span className="font-mono text-zinc-500 mr-2">
                            {ev.startTime}–{ev.endTime}
                          </span>
                          <span className="font-medium">{ev.title}</span>
                          <span className="text-zinc-500 ml-2">· {ev.category} (Event)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteCalendarEvent(ev.id)}
                          aria-label={`Delete event ${ev.title}`}
                          className="p-1 text-zinc-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {dTasks.map((t) => (
                      <div key={t.id} className="flex items-center justify-between gap-3 text-xs px-3 py-1.5">
                        <div>
                          <span className="font-mono text-zinc-500 mr-2">
                            {t.startTime || 'Flexible'}
                          </span>
                          <span className={t.state === 'completed' ? 'line-through text-zinc-400' : 'font-medium'}>
                            {t.title}
                          </span>
                          <span className="text-zinc-500 ml-2">
                            · {t.category} · {t.estimatedMinutes}m
                          </span>
                        </div>
                        <span className="capitalize text-zinc-500">{t.priority}</span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6">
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
                + Add Mission to {selectedDate}
              </button>
            </div>

            {dayTasks.length === 0 && dayEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                No missions or calendar events planned on {selectedDate}.
              </p>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {dayEvents.map((ev) => (
                  <div key={ev.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="w-24 shrink-0 font-mono text-xs font-medium text-[var(--accent)] tabular-nums">
                        {ev.startTime}–{ev.endTime}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {ev.title}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          Calendar Event · {ev.category} {ev.notes ? `· ${ev.notes}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteCalendarEvent(ev.id)}
                      aria-label={`Delete event ${ev.title}`}
                      className="p-1.5 text-zinc-400 hover:text-red-500 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}

                {dayTasks.map((t) => (
                  <div key={t.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="w-24 shrink-0 font-mono text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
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

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!evTitle.trim()) return;
              await onAddCalendarEvent({
                title: evTitle.trim(),
                date: evDate,
                startTime: evStart,
                endTime: evEnd,
                category: evCategory,
                recurring: 'none',
                notes: evNotes.trim(),
              });
              setEvTitle('');
              setEvNotes('');
            }}
            className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6 space-y-3"
          >
            <h3 className="text-base font-semibold">Add Calendar Event</h3>
            <input
              type="text"
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              placeholder="Event title (e.g. Lab Seminar, Dentist)"
              className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                aria-label="Event date"
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <select
                value={evCategory}
                onChange={(e) => setEvCategory(e.target.value)}
                aria-label="Event category"
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              >
                <option value="Study">Study</option>
                <option value="Appointment">Appointment</option>
                <option value="Exercise">Exercise</option>
                <option value="Personal">Personal</option>
                <option value="Work">Work</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-500">Start</label>
                <input
                  type="time"
                  value={evStart}
                  onChange={(e) => setEvStart(e.target.value)}
                  className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500">End</label>
                <input
                  type="time"
                  value={evEnd}
                  onChange={(e) => setEvEnd(e.target.value)}
                  className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                />
              </div>
            </div>
            <input
              type="text"
              value={evNotes}
              onChange={(e) => setEvNotes(e.target.value)}
              placeholder="Location or notes (optional)"
              className="w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" />
              Save Calendar Event
            </button>
          </form>
        </div>
      )}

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

