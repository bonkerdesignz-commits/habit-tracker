import React, { useState } from 'react';
import { Award, BookText, CheckCircle2, Circle, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import type { DashboardBundle, JournalEntry, PersonalGoal } from '../types/focuslock';
import {
  addDays,
  calculateAnalyticsSummary,
  calculateHabitStreaks,
  formatDurationMinutes,
  toDateKey,
  type AnalyticsTimeframe,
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
  const [goalCategoryFilter, setGoalCategoryFilter] = useState('all');

  const goalCategories = ['all', ...Array.from(new Set(bundle.goals.map((g) => g.category)))];
  const visibleGoals = bundle.goals.filter(
    (g) => goalCategoryFilter === 'all' || g.category === goalCategoryFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Personal Goals &amp; Challenges
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Track daily, weekly, monthly, yearly, and long-term milestones alongside 7-day and 30-day discipline challenges.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {goalCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setGoalCategoryFilter(cat)}
              className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium ${
                goalCategoryFilter === cat
                  ? 'bg-[var(--accent)] text-white'
                  : 'border border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              {cat === 'all' ? 'All Categories' : cat}
            </button>
          ))}
        </div>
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

          {visibleGoals.map((g) => (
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
  onAddJournalEntry: (payload: {
    title: string;
    date: string;
    content: string;
    mood: JournalEntry['mood'];
    tags: string[];
  }) => Promise<void>;
  onUpdateJournalEntry: (id: string, payload: Partial<JournalEntry>) => Promise<void>;
  onDeleteJournalEntry: (id: string) => Promise<void>;
}> = ({
  bundle,
  onAddLifeEntry,
  onDeleteLifeEntry,
  onAddJournalEntry,
  onUpdateJournalEntry,
  onDeleteJournalEntry,
}) => {
  const [lifeTab, setLifeTab] = useState<'hub' | 'journal'>('hub');
  const [group, setGroup] = useState('Learning');
  const [customGroup, setCustomGroup] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [mins, setMins] = useState(30);
  const [isMilestone, setIsMilestone] = useState(false);

  // Private Journal state
  const todayStr = toDateKey(new Date());
  const [jTitle, setJTitle] = useState('');
  const [jDate, setJDate] = useState(todayStr);
  const [jMood, setJMood] = useState<JournalEntry['mood']>('focused');
  const [jTags, setJTags] = useState('');
  const [jContent, setJContent] = useState('');
  const [jSearch, setJSearch] = useState('');
  const [editingJournalId, setEditingJournalId] = useState<string | null>(null);

  const journalEntries = bundle.journalEntries || [];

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

  const filteredJournals = journalEntries.filter((je) => {
    if (!jSearch.trim()) return true;
    const q = jSearch.toLowerCase();
    return (
      je.title.toLowerCase().includes(q) ||
      je.content.toLowerCase().includes(q) ||
      je.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            My Life Dashboard &amp; Private Journal
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Personal development logs, completed milestones, and your private reflection journal.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setLifeTab('hub')}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-medium ${
              lifeTab === 'hub'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                : 'text-zinc-500'
            }`}
          >
            Life Categories ({bundle.lifeEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setLifeTab('journal')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-medium ${
              lifeTab === 'journal'
                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                : 'text-zinc-500'
            }`}
          >
            <BookText className="h-3.5 w-3.5" />
            Private Journal ({journalEntries.length})
          </button>
        </div>
      </div>

      {/* Category Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Learning &amp; Skills</div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-500 tabular-nums">
            {formatDurationMinutes(studyTotalMins)}
          </div>
          <div className="text-xs text-zinc-500">{bundle.subjects.length} active subjects</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Fitness &amp; Active Time</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500 tabular-nums">
            {formatDurationMinutes(fitnessTotalMins)}
          </div>
          <div className="text-xs text-zinc-500">{bundle.exerciseSessions.length} logged sessions</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Private Journal</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {journalEntries.length} entries
          </div>
          <div className="text-xs text-zinc-500">Reflections &amp; gratitude</div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Achievements</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-500 tabular-nums">
            {bundle.lifeEntries.filter((l) => l.isMilestone).length +
              bundle.goals.filter((g) => g.completed).length}
          </div>
          <div className="text-xs text-zinc-500">Milestones &amp; completed goals</div>
        </div>
      </div>

      {lifeTab === 'journal' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!jTitle.trim() && !jContent.trim()) return;
              const tags = jTags
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean);
              if (editingJournalId) {
                await onUpdateJournalEntry(editingJournalId, {
                  title: jTitle.trim() || 'Daily Reflection',
                  date: jDate,
                  mood: jMood,
                  tags,
                  content: jContent.trim(),
                });
                setEditingJournalId(null);
              } else {
                await onAddJournalEntry({
                  title: jTitle.trim() || 'Daily Reflection',
                  date: jDate,
                  mood: jMood,
                  tags,
                  content: jContent.trim(),
                });
              }
              setJTitle('');
              setJTags('');
              setJContent('');
            }}
            className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingJournalId ? 'Edit Journal Entry' : 'New Private Journal Entry'}
              </h3>
              {editingJournalId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingJournalId(null);
                    setJTitle('');
                    setJTags('');
                    setJContent('');
                  }}
                  className="text-xs text-zinc-500 hover:underline"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <input
              type="text"
              placeholder="Entry title..."
              value={jTitle}
              onChange={(e) => setJTitle(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={jDate}
                onChange={(e) => setJDate(e.target.value)}
                aria-label="Journal entry date"
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <select
                value={jMood}
                onChange={(e) => setJMood(e.target.value as JournalEntry['mood'])}
                aria-label="Journal mood"
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              >
                <option value="focused">Focused</option>
                <option value="energized">Energized</option>
                <option value="calm">Calm</option>
                <option value="grateful">Grateful</option>
                <option value="tired">Tired</option>
                <option value="stressed">Stressed</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Tags (comma-separated, e.g. focus, study)"
              value={jTags}
              onChange={(e) => setJTags(e.target.value)}
              className="w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
            />
            <textarea
              rows={5}
              placeholder="Write what went well, lessons learned, or mindset notes..."
              value={jContent}
              onChange={(e) => setJContent(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 p-3 text-sm"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl bg-[var(--accent)] text-sm font-medium text-white"
            >
              {editingJournalId ? 'Save Journal Changes' : 'Save Private Entry'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-4">
            <input
              type="text"
              value={jSearch}
              onChange={(e) => setJSearch(e.target.value)}
              placeholder="Search journal entries or tags..."
              aria-label="Search private journal"
              className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] px-3.5 text-sm"
            />
            {filteredJournals.length === 0 ? (
              <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-8 text-center text-sm text-zinc-500">
                No journal entries match your filter.
              </div>
            ) : (
              filteredJournals.map((je) => (
                <article
                  key={je.id}
                  className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-base font-semibold">{je.title}</h4>
                      <div className="text-xs text-zinc-500 font-mono">
                        {je.date} · <span className="capitalize font-sans">{je.mood}</span>
                        {je.tags.length > 0 ? ` · ${je.tags.join(', ')}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingJournalId(je.id);
                          setJTitle(je.title);
                          setJDate(je.date);
                          setJMood(je.mood);
                          setJTags(je.tags.join(', '));
                          setJContent(je.content);
                        }}
                        aria-label={`Edit journal ${je.title}`}
                        className="p-1.5 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteJournalEntry(je.id)}
                        aria-label={`Delete journal ${je.title}`}
                        className="p-1.5 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sm text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                    {je.content}
                  </p>
                </article>
              ))
            )}
          </div>
        </div>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
};

export const AnalyticsView: React.FC<{ bundle: DashboardBundle }> = ({ bundle }) => {
  const todayStr = toDateKey(new Date());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [timeframe, setTimeframe] = useState<AnalyticsTimeframe>('30d');
  const [customStart, setCustomStart] = useState(addDays(todayStr, -13));
  const [customEnd, setCustomEnd] = useState(todayStr);

  const summary = calculateAnalyticsSummary(
    bundle,
    timeframe,
    customStart,
    customEnd,
    todayStr
  );

  const minutesByDate: Record<string, number> = {};
  for (const s of bundle.studySessions) {
    if (s.sessionStatus !== 'cancelled') {
      minutesByDate[s.date] = (minutesByDate[s.date] || 0) + Math.round(s.durationSeconds / 60);
    }
  }
  for (const e of bundle.exerciseSessions) {
    if (e.sessionStatus !== 'cancelled') {
      minutesByDate[e.date] = (minutesByDate[e.date] || 0) + Math.round(e.durationSeconds / 60);
    }
  }

  const bestStreak = bundle.habits.reduce(
    (m, h) => Math.max(m, calculateHabitStreaks(h, bundle.habitLogs, todayStr).longestStreak),
    0
  );

  const bestDayEntry = Object.entries(minutesByDate).sort((a, b) => b[1] - a[1])[0];

  const dayStudy = bundle.studySessions.filter((s) => s.date === selectedDate);
  const dayExercise = bundle.exerciseSessions.filter((e) => e.date === selectedDate);
  const dayTasks = bundle.tasks.filter((t) => t.scheduledDate === selectedDate);

  const plannedVsActualMax = Math.max(
    60,
    summary.totalPlannedMinutes,
    summary.totalActualMinutes
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Analytics &amp; Activity Heatmap
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Timeframe filtering ({summary.startDate} to {summary.endDate}), subject breakdown, planned vs. actual hours, and interactive heatmap.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            {(
              [
                ['7d', '7D'],
                ['30d', '30D'],
                ['90d', '90D'],
                ['year', 'Year (52w)'],
                ['custom', 'Custom'],
              ] as const
            ).map(([tf, label]) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-medium whitespace-nowrap ${
                  timeframe === tf
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                    : 'text-zinc-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {timeframe === 'custom' && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                aria-label="Analytics start date"
                className="min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs"
              />
              <span className="text-xs text-zinc-400">–</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                aria-label="Analytics end date"
                className="min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Study ({timeframe})</div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-500 tabular-nums">
            {formatDurationMinutes(summary.totalStudyMinutes)}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Exercise ({timeframe})</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-500 tabular-nums">
            {formatDurationMinutes(summary.totalExerciseMinutes)}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Missions Completed</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {summary.totalCompletedTasks}
          </div>
        </div>
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
          <div className="text-xs text-zinc-500">Longest Habit Streak</div>
          <div className="mt-1 font-mono text-2xl font-bold text-amber-500 tabular-nums">
            {bestStreak} days
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4">
          <h3 className="text-base font-semibold">Subject Study Distribution</h3>
          {summary.subjectBreakdown.length === 0 ? (
            <p className="text-xs text-zinc-500">No study sessions recorded in this timeframe.</p>
          ) : (
            <div className="space-y-3">
              {summary.subjectBreakdown.map((sb) => (
                <div key={sb.subjectName} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{sb.subjectName}</span>
                    <span className="font-mono text-indigo-500 tabular-nums">
                      {formatDurationMinutes(sb.minutes)} · {sb.pct}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${sb.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4">
          <h3 className="text-base font-semibold">Planned vs. Actual Active Time</h3>
          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-500">Estimated Mission Time ({timeframe})</span>
                <span className="font-mono font-semibold tabular-nums">
                  {formatDurationMinutes(summary.totalPlannedMinutes)}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-zinc-500"
                  style={{
                    width: `${Math.min(100, Math.round((summary.totalPlannedMinutes / plannedVsActualMax) * 100))}%`,
                  }}
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-zinc-500">Actual Recorded Study + Exercise</span>
                <span className="font-mono font-semibold text-emerald-500 tabular-nums">
                  {formatDurationMinutes(summary.totalActualMinutes)}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{
                    width: `${Math.min(100, Math.round((summary.totalActualMinutes / plannedVsActualMax) * 100))}%`,
                  }}
                />
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 pt-1">
              Deep focus Pomodoro logs in range: <span className="font-mono">{formatDurationMinutes(summary.totalFocusMinutes)}</span>.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6">
          <h3 className="text-base font-semibold mb-4">
            Activity Heatmap ({timeframe === 'year' ? '52 Weeks' : '12 Weeks'})
          </h3>
          <ActivityHeatmap
            todayStr={todayStr}
            minutesByDate={minutesByDate}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            weeks={timeframe === 'year' ? 52 : 12}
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
