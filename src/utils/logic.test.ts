import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoScheduleTasks,
  calculateAnalyticsSummary,
  calculateDailyProgress,
  calculateHabitStreaks,
  calculateTimerElapsedSeconds,
  calculateTimerPausedSeconds,
  calculateWeeklyOverview,
  evaluateFocusLockStatus,
  evaluateTaskVerification,
  getMonthGridDates,
  getSubtaskProgress,
  getWeekDates,
  isHabitScheduledOnDate,
  isSupportedEvidenceMime,
  transitionPomodoroPhase,
} from './logic';
import type {
  ActiveTimerState,
  EvidenceFile,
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
  requiresScreenshot: false,
  requiresTimer: false,
  requiredTimerMinutes: 0,
  requiresReflection: false,
  verificationStatus: 'not_started',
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

test('evaluateTaskVerification enforces multi-requirement rules across multiple sessions and evidence', () => {
  const task = baseTask({
    id: 'multi-1',
    requiresPhoto: true,
    requiresTimer: true,
    requiredTimerMinutes: 30,
    requiresReflection: true,
    reflectionText: '',
    state: 'not_started',
  });

  // Initial state: not_started with 3 missing requirements
  const ev0 = evaluateTaskVerification(task, [], [], []);
  assert.equal(ev0.status, 'not_started');
  assert.equal(ev0.allSatisfied, false);
  assert.equal(ev0.missingRequirements.length, 3);

  // Failed upload does NOT count as valid proof
  const failedPhoto: EvidenceFile = {
    id: 'ev-fail',
    userId: 'u1',
    taskId: 'multi-1',
    habitId: null,
    fileUrl: '',
    mimeType: 'image/jpeg',
    fileName: 'bad.jpg',
    kind: 'photo',
    uploadStatus: 'failed',
    aiAnalysis: null,
    createdAt: '2026-11-28T10:00:00Z',
  };
  assert.equal(evaluateTaskVerification(task, [], [], [failedPhoto]).hasEvidence, false);

  // Valid photo submitted while timer + reflection still missing => evidence_submitted (NOT completed!)
  const validPhoto: EvidenceFile = {
    ...failedPhoto,
    id: 'ev-ok',
    fileUrl: '/uploads/ok.jpg',
    uploadStatus: 'uploaded',
  };
  const ev1 = evaluateTaskVerification(task, [], [], [validPhoto]);
  assert.equal(ev1.status, 'evidence_submitted');
  assert.equal(ev1.allSatisfied, false);
  assert.equal(ev1.missingRequirements.length, 2);

  // Two 15m study sessions satisfy the 30m cumulative requirement
  const makeStudySession = (id: string, secs: number): StudySession => ({
    id,
    userId: 'u1',
    subjectId: 'sub1',
    subjectName: 'Math',
    chapterId: null,
    chapterTitle: '',
    taskId: 'multi-1',
    taskTitle: 'Task',
    durationSeconds: secs,
    date: '2026-11-28',
    startedAt: '',
    endedAt: '',
    journalStudied: '',
    journalCompletedChapter: '',
    journalLearned: '',
    journalNeedsRevision: '',
    clientSessionKey: id,
  });
  const twoSessions = [makeStudySession('s1', 900), makeStudySession('s2', 900)];
  const taskWithReflection = { ...task, reflectionText: 'Solved all 10 ODE problems.' };

  const ev2 = evaluateTaskVerification(taskWithReflection, twoSessions, [], [validPhoto]);
  assert.equal(ev2.timerLoggedSeconds, 1800);
  assert.equal(ev2.timerSatisfied, true);
  assert.equal(ev2.allSatisfied, true);
  assert.equal(ev2.status, 'requirements_satisfied');

  const evDone = evaluateTaskVerification(
    { ...taskWithReflection, state: 'completed' },
    twoSessions,
    [],
    [validPhoto]
  );
  assert.equal(evDone.status, 'completed');
});

test('calculateTimerPausedSeconds and Pomodoro phase transition exclude break/paused time', () => {
  const pausedSecs = calculateTimerPausedSeconds(
    { status: 'paused', accumulatedPausedMs: 30_000, pausedAtMs: 1_000_000 },
    1_045_000
  );
  assert.equal(pausedSecs, 75);

  const pomoFocus: ActiveTimerState = {
    id: 'p1',
    kind: 'pomodoro',
    status: 'running',
    startedAtMs: 1_000_000,
    accumulatedActiveMs: 1_500_000,
    accumulatedPausedMs: 0,
    pausedAtMs: null,
    lastResumedAtMs: 1_000_000,
    targetSeconds: 1500,
    focusSeconds: 1500,
    breakSeconds: 300,
    phase: 'focus',
    autoTransition: true,
    completedFocusCycles: 0,
    subjectId: null,
    subjectName: '',
    chapterId: null,
    chapterTitle: '',
    taskId: null,
    taskTitle: 'Deep Work',
    exerciseCategory: '',
    intensity: 'moderate',
    pomodoroMode: '25/5',
  };

  const toBreak = transitionPomodoroPhase(pomoFocus, 1_000_000);
  assert.equal(toBreak.completedFocusSeconds, 1500);
  assert.equal(toBreak.nextTimer.phase, 'break');
  assert.equal(toBreak.nextTimer.targetSeconds, 300);
  assert.equal(toBreak.nextTimer.completedFocusCycles, 1);

  const backToFocus = transitionPomodoroPhase(toBreak.nextTimer, 1_300_000);
  assert.equal(backToFocus.completedFocusSeconds, 0);
  assert.equal(backToFocus.nextTimer.phase, 'focus');
  assert.equal(backToFocus.nextTimer.targetSeconds, 1500);
});

test('isSupportedEvidenceMime accepts JPG/JPEG/PNG/WebP only', () => {
  assert.equal(isSupportedEvidenceMime('image/jpeg'), true);
  assert.equal(isSupportedEvidenceMime('image/jpg'), true);
  assert.equal(isSupportedEvidenceMime('image/png'), true);
  assert.equal(isSupportedEvidenceMime('image/webp'), true);
  assert.equal(isSupportedEvidenceMime('image/svg+xml'), false);
  assert.equal(isSupportedEvidenceMime('application/pdf'), false);
});

test('getSubtaskProgress and isHabitScheduledOnDate handle bounds accurately', () => {
  const sub = getSubtaskProgress({
    subtasks: [
      { id: '1', title: 'Step 1', completed: true },
      { id: '2', title: 'Step 2', completed: false },
      { id: '3', title: 'Step 3', completed: true },
    ],
  });
  assert.deepEqual(sub, { completed: 2, total: 3, pct: 67 });

  const boundedHabit: Habit = {
    id: 'hb1',
    userId: 'u1',
    name: 'Bounded Habit',
    category: 'Study',
    recurrence: 'daily',
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    verificationType: 'manual',
    targetPerWeek: 7,
    startDate: '2026-11-10',
    endDate: '2026-11-20',
    createdAt: '2026-11-01T00:00:00Z',
  };
  assert.equal(isHabitScheduledOnDate(boundedHabit, '2026-11-09'), false);
  assert.equal(isHabitScheduledOnDate(boundedHabit, '2026-11-15'), true);
  assert.equal(isHabitScheduledOnDate(boundedHabit, '2026-11-21'), false);
});

test('getMonthGridDates returns aligned calendar cells and calculateAnalyticsSummary computes timeframe breakdowns', () => {
  const cells = getMonthGridDates('2026-11', 'monday');
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.filter((c) => c.inMonth).length, 30);

  const summary = calculateAnalyticsSummary(
    {
      studySessions: [
        {
          id: 'ss1',
          userId: 'u1',
          subjectId: 's1',
          subjectName: 'Mathematics',
          chapterId: null,
          chapterTitle: '',
          taskId: null,
          taskTitle: '',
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
        {
          id: 'ss2',
          userId: 'u1',
          subjectId: 's2',
          subjectName: 'Biology',
          chapterId: null,
          chapterTitle: '',
          taskId: null,
          taskTitle: '',
          durationSeconds: 1800,
          date: '2026-10-01', // outside 7d
          startedAt: '',
          endedAt: '',
          journalStudied: '',
          journalCompletedChapter: '',
          journalLearned: '',
          journalNeedsRevision: '',
          clientSessionKey: 'k2',
        },
      ],
      exerciseSessions: [
        {
          id: 'es1',
          userId: 'u1',
          category: 'Running',
          durationSeconds: 1800,
          date: '2026-11-27',
          startedAt: '',
          endedAt: '',
          notes: '',
          intensity: 'moderate',
          clientSessionKey: 'e1',
        },
      ],
      focusSessions: [],
      tasks: [
        baseTask({ id: 't1', scheduledDate: '2026-11-28', estimatedMinutes: 60, state: 'completed' }),
        baseTask({ id: 't2', scheduledDate: '2026-11-27', estimatedMinutes: 30, state: 'skipped' }),
      ],
    },
    '7d',
    '',
    '',
    '2026-11-28'
  );
  assert.equal(summary.dayCount, 7);
  assert.equal(summary.totalStudyMinutes, 60);
  assert.equal(summary.totalExerciseMinutes, 30);
  assert.equal(summary.totalPlannedMinutes, 60); // excludes skipped task
  assert.equal(summary.totalActualMinutes, 90);
  assert.equal(summary.subjectBreakdown.length, 1);
  assert.equal(summary.subjectBreakdown[0].subjectName, 'Mathematics');
});

