import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Share2, Trash2 } from 'lucide-react';
import type { DashboardBundle, WeeklyGoal } from '../types/focuslock';
import {
  addDays,
  calculateWeeklyOverview,
  formatDurationMinutes,
  getWeekDates,
  toDateKey,
} from '../utils/logic';
import { StudyExerciseBarChart } from '../components/Charts';
import { shareContentNative } from '../services/nativeBridge';

interface WeeklyOverviewViewProps {
  bundle: DashboardBundle;
  onAddWeeklyGoal: (payload: {
    title: string;
    metricType: WeeklyGoal['metricType'];
    targetHours: number;
  }) => Promise<void>;
  onDeleteWeeklyGoal: (id: string) => Promise<void>;
}

export const WeeklyOverviewView: React.FC<WeeklyOverviewViewProps> = ({
  bundle,
  onAddWeeklyGoal,
  onDeleteWeeklyGoal,
}) => {
  const todayStr = toDateKey(new Date());
  const [weekOffset, setWeekOffset] = useState(0);
  const [chartMode, setChartMode] = useState<'grouped' | 'stacked' | 'study' | 'exercise'>('grouped');
  const [timeframe, setTimeframe] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('weekly');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Add weekly goal form
  const [goalTitle, setGoalTitle] = useState('');
  const [goalMetric, setGoalMetric] = useState<WeeklyGoal['metricType']>('study');
  const [goalTarget, setGoalTarget] = useState(10);

  const refDate = addDays(todayStr, weekOffset * 7);
  const weekDates = getWeekDates(refDate, bundle.settings.firstDayOfWeek);
  const prevWeekDates = getWeekDates(addDays(refDate, -7), bundle.settings.firstDayOfWeek);

  const overview = calculateWeeklyOverview(
    bundle.studySessions,
    bundle.exerciseSessions,
    bundle.tasks,
    bundle.weeklyGoals,
    weekDates,
    prevWeekDates
  );

  // Month & Year comparisons from real saved sessions
  const currentMonthPrefix = todayStr.slice(0, 7);
  const lastMonthDate = new Date();
  lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
  const prevMonthPrefix = toDateKey(lastMonthDate).slice(0, 7);
  const currentYearPrefix = todayStr.slice(0, 4);

  const sumHours = (prefix: string, kind: 'study' | 'exercise') => {
    const secs =
      kind === 'study'
        ? bundle.studySessions
            .filter((s) => s.date.startsWith(prefix))
            .reduce((a, b) => a + b.durationSeconds, 0)
        : bundle.exerciseSessions
            .filter((e) => e.date.startsWith(prefix))
            .reduce((a, b) => a + b.durationSeconds, 0);
    return Number((secs / 3600).toFixed(2));
  };

  const thisMonthStudy = sumHours(currentMonthPrefix, 'study');
  const lastMonthStudy = sumHours(prevMonthPrefix, 'study');
  const thisMonthEx = sumHours(currentMonthPrefix, 'exercise');
  const lastMonthEx = sumHours(prevMonthPrefix, 'exercise');
  const thisYearStudy = sumHours(currentYearPrefix, 'study');
  const thisYearEx = sumHours(currentYearPrefix, 'exercise');

  // Inspect selected date history
  const dayStudy = bundle.studySessions.filter((s) => s.date === selectedDate);
  const dayExercise = bundle.exerciseSessions.filter((e) => e.date === selectedDate);
  const dayTasks = bundle.tasks.filter((t) => t.scheduledDate === selectedDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Weekly Overview
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Combined study & exercise telemetry calculated strictly from saved sessions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-1">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              aria-label="Previous week"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 font-mono text-xs tabular-nums">
              {weekDates[0]} to {weekDates[6]}
            </span>
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              aria-label="Next week"
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium capitalize ${
                  timeframe === tf
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                    : 'text-zinc-500'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              shareContentNative(
                `FOCUSLOCK Weekly Overview (${weekDates[0]} to ${weekDates[6]})`,
                `Study: ${overview.totalStudyHours}h (${overview.totalStudySessions} sessions)\nExercise: ${overview.totalExerciseHours}h (${overview.totalExerciseSessions} sessions)\nCombined: ${overview.combinedHours}h\nMissions Completed: ${overview.completedTasks}/${overview.totalScheduledTasks}`
              )
            }
            aria-label="Share weekly summary"
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] px-3 text-xs font-medium"
          >
            <Share2 className="h-3.5 w-3.5" />
            Share
          </button>
        </div>
      </div>

      {/* Weekly Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Total Study Hours</div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-500 tabular-nums">
            {overview.totalStudyHours}h
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            {overview.totalStudySessions} sessions · avg {overview.avgDailyStudyMinutes}m/day
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Total Exercise Hours</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500 tabular-nums">
            {overview.totalExerciseHours}h
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            {overview.totalExerciseSessions} sessions · avg {overview.avgDailyExerciseMinutes}m/day
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Combined Activity</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
            {overview.combinedHours}h
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Study + Exercise total
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Tasks Completed</div>
          <div className="mt-1 font-mono text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums">
            {overview.completedTasks}/{overview.totalScheduledTasks}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            {overview.weeklyCompletionPct}% weekly completion
          </div>
        </div>

        <div className="col-span-2 sm:col-span-4 lg:col-span-1 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">vs Last Week</div>
          <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-indigo-500">
            Study {overview.studyDeltaPct >= 0 ? `+${overview.studyDeltaPct}%` : `${overview.studyDeltaPct}%`}
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-emerald-500">
            Exercise {overview.exerciseDeltaPct >= 0 ? `+${overview.exerciseDeltaPct}%` : `${overview.exerciseDeltaPct}%`}
          </div>
        </div>
      </div>

      {/* Main Chart + Goals Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className="text-base font-semibold">
              {timeframe === 'monthly'
                ? `Monthly Totals (${currentMonthPrefix}: ${thisMonthStudy}h study · ${thisMonthEx}h exercise)`
                : timeframe === 'yearly'
                  ? `Yearly Totals (${currentYearPrefix}: ${thisYearStudy}h study · ${thisYearEx}h exercise)`
                  : 'Seven-Day Breakdown (Monday – Sunday)'}
            </h3>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              {(
                [
                  ['grouped', 'Study vs Exercise'],
                  ['stacked', 'Combined'],
                  ['study', 'Study'],
                  ['exercise', 'Exercise'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMode(m)}
                  className={`min-h-[30px] rounded-lg px-2.5 text-xs font-medium whitespace-nowrap ${
                    chartMode === m
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                      : 'text-zinc-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <StudyExerciseBarChart
            days={overview.days}
            mode={chartMode}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />

          {/* 7-Day Table */}
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
                <tr>
                  <th className="py-2 font-medium">Day</th>
                  <th className="py-2 font-medium text-right">Study</th>
                  <th className="py-2 font-medium text-right">Exercise</th>
                  <th className="py-2 font-medium text-right">Combined</th>
                  <th className="py-2 font-medium text-right">Sessions</th>
                  <th className="py-2 font-medium text-right">Tasks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/70 font-mono tabular-nums">
                {overview.days.map((d) => (
                  <tr
                    key={d.date}
                    onClick={() => setSelectedDate(d.date)}
                    className={`cursor-pointer transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900/50 ${
                      selectedDate === d.date ? 'bg-zinc-50 dark:bg-zinc-900/70' : ''
                    }`}
                  >
                    <td className="py-2.5 font-sans font-medium text-zinc-800 dark:text-zinc-200">
                      {d.label} · {d.date}
                    </td>
                    <td className="py-2.5 text-right text-indigo-500">
                      {formatDurationMinutes(d.studyMinutes)}
                    </td>
                    <td className="py-2.5 text-right text-emerald-500">
                      {formatDurationMinutes(d.exerciseMinutes)}
                    </td>
                    <td className="py-2.5 text-right font-semibold">
                      {formatDurationMinutes(d.combinedMinutes)}
                    </td>
                    <td className="py-2.5 text-right text-zinc-500">
                      {d.studySessions + d.exerciseSessions}
                    </td>
                    <td className="py-2.5 text-right text-zinc-500">{d.completedTasks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Weekly Goals & Historical Comparison */}
        <div className="lg:col-span-4 space-y-5">
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4">
            <h3 className="text-base font-semibold">Weekly Goals</h3>
            <div className="space-y-3.5">
              {overview.goalProgress.map((gp) => (
                <div key={gp.goal.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium truncate">{gp.goal.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-zinc-500">
                        {gp.actualHours}h / {gp.goal.targetHours}h ({gp.completionPct}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteWeeklyGoal(gp.goal.id)}
                        aria-label={`Delete goal ${gp.goal.title}`}
                        className="text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        gp.goal.metricType === 'exercise' ? 'bg-emerald-500' : 'bg-indigo-500'
                      }`}
                      style={{ width: `${gp.completionPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-zinc-500 tabular-nums">
                    {gp.remainingHours}h remaining
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="text-xs font-medium text-zinc-500">Add Custom Target</div>
              <input
                type="text"
                placeholder="Goal title (e.g. Reading)"
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                className="w-full min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <div className="flex gap-2">
                <select
                  value={goalMetric}
                  onChange={(e) => setGoalMetric(e.target.value as WeeklyGoal['metricType'])}
                  className="flex-1 min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs"
                >
                  <option value="study">Studying</option>
                  <option value="exercise">Exercise</option>
                  <option value="reading">Reading</option>
                  <option value="language">Language</option>
                  <option value="custom">Combined</option>
                </select>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(Number(e.target.value))}
                  className="w-20 min-h-[36px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!goalTitle.trim()) return;
                    await onAddWeeklyGoal({
                      title: goalTitle.trim(),
                      metricType: goalMetric,
                      targetHours: goalTarget,
                    });
                    setGoalTitle('');
                  }}
                  className="min-h-[36px] rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Historical Comparison</h3>
            <div className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="font-sans text-zinc-500">This Week vs Last Week (Study)</span>
                <span>
                  {overview.totalStudyHours}h vs {overview.prevWeekStudyHours}h
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-zinc-500">This Week vs Last Week (Exercise)</span>
                <span>
                  {overview.totalExerciseHours}h vs {overview.prevWeekExerciseHours}h
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-zinc-500">This Month vs Last Month (Study)</span>
                <span>
                  {thisMonthStudy}h vs {lastMonthStudy}h
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-zinc-500">This Month vs Last Month (Exercise)</span>
                <span>
                  {thisMonthEx}h vs {lastMonthEx}h
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-2">
            <h3 className="text-sm font-semibold">History for {selectedDate}</h3>
            {dayStudy.length === 0 && dayExercise.length === 0 && dayTasks.length === 0 ? (
              <p className="text-xs text-zinc-500">No saved sessions or missions on this date.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {dayStudy.map((s) => (
                  <div key={s.id} className="flex justify-between">
                    <span className="text-indigo-500 truncate">Study: {s.subjectName}</span>
                    <span className="font-mono tabular-nums">
                      {formatDurationMinutes(Math.round(s.durationSeconds / 60))}
                    </span>
                  </div>
                ))}
                {dayExercise.map((e) => (
                  <div key={e.id} className="flex justify-between">
                    <span className="text-emerald-500 truncate">Exercise: {e.category}</span>
                    <span className="font-mono tabular-nums">
                      {formatDurationMinutes(Math.round(e.durationSeconds / 60))}
                    </span>
                  </div>
                ))}
                {dayTasks.map((t) => (
                  <div key={t.id} className="flex justify-between text-zinc-500">
                    <span className="truncate">{t.title}</span>
                    <span>{t.state}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
