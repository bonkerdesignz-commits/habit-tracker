import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoScheduleTasks,
  calculateDailyProgress,
  calculateHabitStreaks,
  calculateTimerElapsedSeconds,
  calculateWeeklyOverview,
  evaluateFocusLockStatus,
  getWeekDates,
} from './logic';
import type {
  ExerciseSession,
  FocusLockConfig,
  Habit,
  HabitLog,
  StudySession,
  Task,
  WeeklyGoal,
} from '../types/focuslock';

const baseTask = (overrides: Partial<Task>): Task => ({
  id: 't1',
  userId: 'u1',
  title: 'Task',
  description: '',
  category: 'Studying',
  priority: 'medium',
  deadline: null,
  scheduledDate: '2026-11-28',
  startTime: null,
  estimatedMinutes: 30,
  recurrence: 'none',
  notes: '',
  verificationType: 'manual',
  requiresPhoto: false,
  requiresTimer: false,
  requiredTimerMinutes: 0,
  isRequired: true,
  requireForFocusUnlock: true,
  state: 'not_started',
  weight: 1,
  sortOrder: 0,
  subjectId: null,
  chapterId: null,
  reflectionText: '',
  completedAt: null,
  createdAt: '2026-11-28T08:00:00Z',
  updatedAt: '2026-11-28T08:00:00Z',
  ...overrides,
});

test('calculateDailyProgress excludes optional tasks from mandatory progress denominator', () => {
  const tasks: Task[] = [
    baseTask({ id: '1', isRequired: true, weight: 2, state: 'completed' }),
    baseTask({ id: '2', isRequired: true, weight: 2, state: 'not_started' }),
    baseTask({ id: '3', isRequired: false, weight: 10, state: 'not_started' }),
  ];
  const res = calculateDailyProgress(tasks, '2026-11-28');
  assert.equal(res.progressPct, 50);
  assert.equal(res.requiredTotal, 2);
  assert.equal(res.requiredCompleted, 1);
  assert.equal(res.optionalTotal, 1);
  assert.equal(res.allRequiredDone, false);
});

test('calculateTimerElapsedSeconds excludes paused intervals accurately', () => {
  const pausedElapsed = calculateTimerElapsedSeconds(
    {
      status: 'paused',
      accumulatedActiveMs: 125_000,
      lastResumedAtMs: 1_000_000,
    },
    2_000_000
  );
  assert.equal(pausedElapsed, 125);

  const runningElapsed = calculateTimerElapsedSeconds(
    {
      status: 'running',
      accumulatedActiveMs: 60_000,
      lastResumedAtMs: 1_000_000,
    },
    1_045_000
  );
  assert.equal(runningElapsed, 105);
});

test('calculateHabitStreaks tracks current and longest streak and misses', () => {
  const habit: Habit = {
    id: 'h1',
    userId: 'u1',
    name: 'Read 20 pages',
    category: 'Reading',
    recurrence: 'daily',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    verificationType: 'manual',
    targetPerWeek: 7,
    createdAt: '2026-11-01T00:00:00Z',
  };
  const logs: HabitLog[] = [
    { id: 'l1', habitId: 'h1', userId: 'u1', date: '2026-11-28', completed: true, note: '' },
    { id: 'l2', habitId: 'h1', userId: 'u1', date: '2026-11-27', completed: true, note: '' },
    { id: 'l3', habitId: 'h1', userId: 'u1', date: '2026-11-26', completed: true, note: '' },
    // 2026-11-25 missed
    { id: 'l4', habitId: 'h1', userId: 'u1', date: '2026-11-24', completed: true, note: '' },
    { id: 'l5', habitId: 'h1', userId: 'u1', date: '2026-11-23', completed: true, note: '' },
  ];
  const streak = calculateHabitStreaks(habit, logs, '2026-11-28');
  assert.equal(streak.currentStreak, 3);
  assert.equal(streak.longestStreak, 3);
  assert.equal(streak.completedToday, true);
});

test('calculateWeeklyOverview separates study and exercise and ignores estimated task durations', () => {
  const week = getWeekDates('2026-11-28', 'monday'); // 2026-11-23..2026-11-29
  const prevWeek = getWeekDates('2026-11-21', 'monday');

  const study: StudySession[] = [
    {
      id: 's1',
      userId: 'u1',
      subjectId: 'sub1',
      subjectName: 'Math',
      chapterId: null,
      chapterTitle: '',
      taskId: 't1',
      taskTitle: 'Calculus',
      durationSeconds: 3600,
      date: '2026-11-28',
      startedAt: '',
      endedAt: '',
      journalStudied: '',
      journalCompletedChapter: '',
      journalLearned: '',
      journalNeedsRevision: '',
      clientSessionKey: 'k1',
    },
  ];
  const exercise: ExerciseSession[] = [
    {
      id: 'e1',
      userId: 'u1',
      category: 'Running',
      durationSeconds: 1800,
      date: '2026-11-28',
      startedAt: '',
      endedAt: '',
      notes: '',
      intensity: 'moderate',
      clientSessionKey: 'k2',
    },
  ];
  // Task has 500 estimatedMinutes — must NOT leak into study/exercise hours
  const tasks: Task[] = [
    baseTask({ id: 't1', scheduledDate: '2026-11-28', estimatedMinutes: 500, state: 'completed' }),
  ];
  const goals: WeeklyGoal[] = [
    { id: 'g1', userId: 'u1', title: 'Study Target', metricType: 'study', targetHours: 4, categoryFilter: null },
    { id: 'g2', userId: 'u1', title: 'Exercise Target', metricType: 'exercise', targetHours: 2, categoryFilter: null },
  ];

  const overview = calculateWeeklyOverview(study, exercise, tasks, goals, week, prevWeek);
  assert.equal(overview.totalStudyHours, 1);
  assert.equal(overview.totalExerciseHours, 0.5);
  assert.equal(overview.combinedHours, 1.5);
  assert.equal(overview.goalProgress[0].completionPct, 25);
  assert.equal(overview.goalProgress[1].completionPct, 25);
});

test('autoScheduleTasks avoids overlapping existing scheduled tasks', () => {
  const tasks: Task[] = [
    baseTask({ id: 'fixed', title: 'Morning Class', startTime: '09:00', estimatedMinutes: 60 }),
    baseTask({ id: 'flex', title: 'Physics Revision', startTime: null, estimatedMinutes: 45, priority: 'high' }),
  ];
  const slots = autoScheduleTasks(tasks, '2026-11-28', '09:00', '18:00', 10);
  assert.equal(slots.length, 1);
  assert.equal(slots[0].suggestedStartTime, '10:10');
});

test('evaluateFocusLockStatus unlocks automatically when required missions complete', () => {
  const cfg: FocusLockConfig = {
    id: 'fl1',
    userId: 'u1',
    isEnabled: true,
    mode: 'daily',
    scheduleStart: '07:00',
    scheduleEnd: '22:00',
    blockedApps: ['Instagram', 'YouTube'],
    essentialApps: ['Phone', 'Messages'],
    breakMinutesAllowed: 10,
    emergencyCooldownMinutes: 60,
    lastEmergencyUnlockAt: null,
    lastEmergencyReason: null,
  };
  const incomplete = [baseTask({ id: '1', isRequired: true, state: 'not_started' })];
  assert.equal(evaluateFocusLockStatus(cfg, incomplete, '2026-11-28').lockActive, true);

  const complete = [baseTask({ id: '1', isRequired: true, state: 'completed' })];
  const unlocked = evaluateFocusLockStatus(cfg, complete, '2026-11-28');
  assert.equal(unlocked.lockActive, false);
  assert.equal(unlocked.requirementsSatisfied, true);
  assert.equal(unlocked.statusLabel, 'Unlocked');
});
