import React, { useState } from 'react';
import { Award, CheckCircle2, Circle, Plus, Target, Trash2 } from 'lucide-react';
import type { DashboardBundle, PersonalGoal } from '../types/focuslock';
import {
  addDays,
  calculateHabitStreaks,
  formatDurationMinutes,
  toDateKey,
} from '../utils/logic';
import { ActivityHeatmap } from '../components/Charts';

export const GoalsView: React.FC<{
  bundle: DashboardBundle;
  onAddGoal: (payload: {
    title: string;
    horizon: PersonalGoal['horizon'];
    category: string;
    targetDate: string;
    milestones: Array<{ title: string }>;
  }) => Promise<void>;
  onUpdateGoal: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
  onAddChallenge: (payload: { title: string; durationDays: number; category: string }) => Promise<void>;
  onToggleChallengeDay: (id: string, date: string) => Promise<void>;
}> = ({
  bundle,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
  onAddChallenge,
  onToggleChallengeDay,
}) => {
  const todayStr = toDateKey(new Date());
  const [title, setTitle] = useState('');
  const [horizon, setHorizon] = useState<PersonalGoal['horizon']>('monthly');
  const [category, setCategory] = useState('Learning');
  const [targetDate, setTargetDate] = useState(addDays(todayStr, 30));
  const [milestonesInput, setMilestonesInput] = useState('');

  const [chTitle, setChTitle] = useState('');
  const [chDays, setChDays] = useState(30);

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Personal Goals & Challenges
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Track daily, weekly, monthly, yearly, and long-term milestones alongside 7-day and 30-day discipline challenges.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!title.trim()) return;
              const ms = milestonesInput
                .split(',')
                .map((m) => m.trim())
                .filter(Boolean)
                .map((m) => ({ title: m }));
              await onAddGoal({ title: title.trim(), horizon, category, targetDate, milestones: ms });
              setTitle('');
              setMilestonesInput('');
            }}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold">Create Personal Goal</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                placeholder="Goal title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="sm:col-span-2 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
              />
              <select
                value={horizon}
                onChange={(e) => setHorizon(e.target.value as PersonalGoal['horizon'])}
                className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="long_term">Long-term</option>
              </select>
              <input
                type="text"
                placeholder="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
              />
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[var(--accent)] text-sm font-medium text-white"
              >
                Add Goal
              </button>
            </div>
            <input
              type="text"
              placeholder="Milestones separated by commas (e.g. Outline, Draft, Final)"
              value={milestonesInput}
              onChange={(e) => setMilestonesInput(e.target.value)}
              className="w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
            />
          </form>

          {bundle.goals.map((g) => (
            <div
              key={g.id}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Target className="h-4 w-4 text-[var(--accent)]" />
                    <h4 className="text-base font-semibold">{g.title}</h4>
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {g.horizon.replace('_', ' ')} · {g.category} · Target {g.targetDate}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-bold tabular-nums text-[var(--accent)]">
                    {g.progressPct}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteGoal(g.id)}
                    aria-label={`Delete goal ${g.title}`}
                    className="p-1 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all"
                  style={{ width: `${g.progressPct}%` }}
                />
              </div>

              {g.milestones.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {g.milestones.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const updated = g.milestones.map((item) =>
                          item.id === m.id ? { ...item, completed: !item.completed } : item
                        );
                        onUpdateGoal(g.id, { milestones: updated });
                      }}
                      className="w-full flex items-center gap-2.5 text-left text-xs py-1 hover:text-[var(--accent)]"
                    >
                      {m.completed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-zinc-400 shrink-0" />
                      )}
                      <span className={m.completed ? 'line-through text-zinc-400' : ''}>
                        {m.title}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>

        <section className="lg:col-span-5 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!chTitle.trim()) return;
              await onAddChallenge({
                title: chTitle.trim(),
                durationDays: chDays,
                category: 'Discipline',
              });
              setChTitle('');
            }}
            className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3"
          >
            <h3 className="text-sm font-semibold">Launch Custom Challenge</h3>
            <input
              type="text"
              placeholder="e.g. 7-Day Zero Social Media"
              value={chTitle}
              onChange={(e) => setChTitle(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
            />
            <div className="flex items-center gap-2">
              <select
                value={chDays}
                onChange={(e) => setChDays(Number(e.target.value))}
                className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
              >
                <option value={7}>7-Day Challenge</option>
                <option value={14}>14-Day Challenge</option>
                <option value={30}>30-Day Challenge</option>
                <option value={60}>60-Day Challenge</option>
              </select>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-white"
              >
                Start
              </button>
            </div>
          </form>

          {bundle.challenges.map((c) => {
            const pct = Math.min(
              100,
              Math.round((c.completedDays.length / Math.max(1, c.durationDays)) * 100)
            );
            const checkedToday = c.completedDays.includes(todayStr);
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold">{c.title}</h4>
                    <p className="text-xs text-zinc-500 font-mono tabular-nums">
                      {c.completedDays.length} / {c.durationDays} days ({pct}%)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleChallengeDay(c.id, todayStr)}
                    className={`min-h-[36px] rounded-xl px-3 text-xs font-medium ${
                      checkedToday
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-[var(--accent)] text-white'
                    }`}
                  >
                    {checkedToday ? 'Logged Today' : 'Log Today'}
                  </button>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
};

export const MyLifeView: React.FC<{
  bundle: DashboardBundle;
  onAddLifeEntry: (payload: {
    categoryGroup: string;
    title: string;
    notes: string;
    durationMinutes: number;
    isMilestone: boolean;
  }) => Promise<void>;
  onDeleteLifeEntry: (id: string) => Promise<void>;
}> = ({ bundle, onAddLifeEntry, onDeleteLifeEntry }) => {
  const [group, setGroup] = useState('Learning');
  const [customGroup, setCustomGroup] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [mins, setMins] = useState(30);
  const [isMilestone, setIsMilestone] = useState(false);

  const builtInGroups = ['Learning', 'Fitness', 'Personal Development', 'Achievements'];
  const dynamicGroups = Array.from(
    new Set([...builtInGroups, ...bundle.lifeEntries.map((l) => l.categoryGroup)])
  );

  const studyTotalMins = Math.round(
    bundle.studySessions.reduce((a, b) => a + b.durationSeconds, 0) / 60
  );
  const fitnessTotalMins = Math.round(
    bundle.exerciseSessions.reduce((a, b) => a + b.durationSeconds, 0) / 60
  );

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          My Life Dashboard
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Your personal development hub across learning, fitness, creative projects, and completed milestones.
        </p>
      </div>

      {/* Category Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Learning & Skills</div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-500 tabular-nums">
            {formatDurationMinutes(studyTotalMins)}
          </div>
          <div className="text-xs text-zinc-500">{bundle.subjects.length} active subjects</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Fitness & Active Time</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500 tabular-nums">
            {formatDurationMinutes(fitnessTotalMins)}
          </div>
          <div className="text-xs text-zinc-500">{bundle.exerciseSessions.length} logged sessions</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Personal Development</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {bundle.lifeEntries.filter((l) => l.categoryGroup === 'Personal Development').length} logs
          </div>
          <div className="text-xs text-zinc-500">Journals & creative blocks</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Achievements</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-500 tabular-nums">
            {bundle.lifeEntries.filter((l) => l.isMilestone).length +
              bundle.goals.filter((g) => g.completed).length}
          </div>
          <div className="text-xs text-zinc-500">Milestones & completed goals</div>
        </div>
      </div>

      {/* Add Entry */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim()) return;
          const resolved = group === '__custom__' && customGroup.trim() ? customGroup.trim() : group;
          await onAddLifeEntry({
            categoryGroup: resolved,
            title: title.trim(),
            notes: notes.trim(),
            durationMinutes: mins,
            isMilestone,
          });
          setTitle('');
          setNotes('');
        }}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 grid grid-cols-1 sm:grid-cols-6 gap-3"
      >
        <select
          value={group}
          onChange={(e) => setGroup(e.target.value)}
          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
        >
          {dynamicGroups.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
          <option value="__custom__">+ Custom Category</option>
        </select>
        {group === '__custom__' && (
          <input
            type="text"
            placeholder="Category name"
            value={customGroup}
            onChange={(e) => setCustomGroup(e.target.value)}
            className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
          />
        )}
        <input
          type="text"
          placeholder="Skill, project, or milestone title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="sm:col-span-2 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
        />
        <input
          type="number"
          min={0}
          value={mins}
          onChange={(e) => setMins(Number(e.target.value))}
          placeholder="Mins"
          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm font-mono"
        />
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={isMilestone}
            onChange={(e) => setIsMilestone(e.target.checked)}
          />
          Milestone
        </label>
        <button
          type="submit"
          className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-white"
        >
          <Plus className="h-4 w-4" />
          Log
        </button>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {dynamicGroups.map((grp) => {
          const items = bundle.lifeEntries.filter((l) => l.categoryGroup === grp);
          return (
            <div
              key={grp}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold">{grp}</h3>
                <span className="text-xs text-zinc-500">{items.length} entries</span>
              </div>
              {items.length === 0 ? (
                <p className="text-xs text-zinc-500">No logs yet in {grp}.</p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {items.map((item) => (
                    <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-medium">
                          {item.isMilestone && <Award className="h-3.5 w-3.5 text-amber-500" />}
                          <span>{item.title}</span>
                        </div>
                        <div className="text-xs text-zinc-500">
                          {item.date} {item.durationMinutes > 0 ? `· ${item.durationMinutes}m` : ''}{' '}
                          {item.notes ? `· ${item.notes}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteLifeEntry(item.id)}
                        aria-label={`Delete life entry ${item.title}`}
                        className="p-1 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const AnalyticsView: React.FC<{ bundle: DashboardBundle }> = ({ bundle }) => {
  const todayStr = toDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const minutesByDate: Record<string, number> = {};
  for (const s of bundle.studySessions) {
    minutesByDate[s.date] = (minutesByDate[s.date] || 0) + Math.round(s.durationSeconds / 60);
  }
  for (const e of bundle.exerciseSessions) {
    minutesByDate[e.date] = (minutesByDate[e.date] || 0) + Math.round(e.durationSeconds / 60);
  }

  const totalStudyHrs = Number(
    (bundle.studySessions.reduce((a, b) => a + b.durationSeconds, 0) / 3600).toFixed(1)
  );
  const totalExHrs = Number(
    (bundle.exerciseSessions.reduce((a, b) => a + b.durationSeconds, 0) / 3600).toFixed(1)
  );
  const completedTasks = bundle.tasks.filter((t) => t.state === 'completed').length;
  const bestStreak = bundle.habits.reduce(
    (m, h) => Math.max(m, calculateHabitStreaks(h, bundle.habitLogs, todayStr).longestStreak),
    0
  );

  const bestDayEntry = Object.entries(minutesByDate).sort((a, b) => b[1] - a[1])[0];

  const dayStudy = bundle.studySessions.filter((s) => s.date === selectedDate);
  const dayExercise = bundle.exerciseSessions.filter((e) => e.date === selectedDate);
  const dayTasks = bundle.tasks.filter((t) => t.scheduledDate === selectedDate);

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Analytics & Activity Heatmap
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Personal records, lifetime totals, and clickable historical inspection from persisted logs.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">All-Time Study</div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-500 tabular-nums">
            {totalStudyHrs}h
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">All-Time Exercise</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500 tabular-nums">
            {totalExHrs}h
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Missions Completed</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{completedTasks}</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Longest Habit Streak</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-500 tabular-nums">
            {bestStreak} days
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6">
          <h3 className="text-base font-semibold mb-4">Activity Heatmap</h3>
          <ActivityHeatmap
            todayStr={todayStr}
            minutesByDate={minutesByDate}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
          {bestDayEntry && (
            <div className="mt-4 pt-4 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
              Personal Record Day: <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{bestDayEntry[0]}</span> with{' '}
              <span className="font-mono font-semibold text-emerald-500">
                {formatDurationMinutes(bestDayEntry[1])}
              </span>{' '}
              recorded active time.
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-3">
          <h3 className="text-base font-semibold">Activity on {selectedDate}</h3>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-zinc-500">Study Sessions</span>
              <span className="font-mono">{dayStudy.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Exercise Sessions</span>
              <span className="font-mono">{dayExercise.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Focus Pomodoros</span>
              <span className="font-mono">
                {bundle.focusSessions.filter((f) => f.date === selectedDate).length}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-500">Scheduled Tasks</span>
              <span className="font-mono">{dayTasks.length}</span>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
            {dayStudy.map((s) => (
              <div key={s.id} className="text-xs">
                <span className="text-indigo-500 font-medium">{s.subjectName}</span> ·{' '}
                {formatDurationMinutes(Math.round(s.durationSeconds / 60))}
              </div>
            ))}
            {dayExercise.map((e) => (
              <div key={e.id} className="text-xs">
                <span className="text-emerald-500 font-medium">{e.category}</span> ·{' '}
                {formatDurationMinutes(Math.round(e.durationSeconds / 60))}
              </div>
            ))}
            {dayStudy.length === 0 && dayExercise.length === 0 && (
              <p className="text-xs text-zinc-500">No study or exercise sessions logged on {selectedDate}.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
