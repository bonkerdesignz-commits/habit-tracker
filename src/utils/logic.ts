import type {
  ActiveTimerState,
  DashboardBundle,
  DayBreakdown,
  EvidenceFile,
  ExerciseSession,
  FocusLockConfig,
  FocusSession,
  Habit,
  HabitLog,
  StudySession,
  Task,
  VerificationStatus,
  WeeklyGoal,
} from '../types/focuslock.ts';

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export function isSupportedEvidenceMime(mimeType: string): boolean {
  return (ALLOWED_EVIDENCE_MIME_TYPES as readonly string[]).includes(
    mimeType.toLowerCase().trim()
  );
}

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + delta);
  return toDateKey(dt);
}

export function getWeekDates(
  referenceDateStr: string,
  firstDayOfWeek: 'monday' | 'sunday' = 'monday'
): string[] {
  const [y, m, d] = referenceDateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const offset =
    firstDayOfWeek === 'monday' ? (day === 0 ? -6 : 1 - day) : -day;
  const start = new Date(y, m - 1, d + offset);
  const result: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    result.push(toDateKey(cur));
  }
  return result;
}

export function formatShortDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatDurationMinutes(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function formatClockSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export interface DailyProgressSummary {
  progressPct: number;
  requiredTotal: number;
  requiredCompleted: number;
  optionalTotal: number;
  optionalCompleted: number;
  allRequiredDone: boolean;
}

/**
 * Calculates daily progress using configured task weights.
 * Optional tasks do NOT count toward the mandatory denominator.
 */
export function calculateDailyProgress(
  tasks: Task[],
  dateStr: string
): DailyProgressSummary {
  const todaysTasks = tasks.filter((t) => t.scheduledDate === dateStr);
  const required = todaysTasks.filter((t) => t.isRequired);
  const optional = todaysTasks.filter((t) => !t.isRequired);

  const requiredCompleted = required.filter((t) => t.state === 'completed').length;
  const optionalCompleted = optional.filter((t) => t.state === 'completed').length;

  const totalWeight = required.reduce((acc, t) => acc + Math.max(1, t.weight || 1), 0);
  const completedWeight = required
    .filter((t) => t.state === 'completed')
    .reduce((acc, t) => acc + Math.max(1, t.weight || 1), 0);

  const progressPct =
    totalWeight === 0
      ? todaysTasks.length > 0 && optionalCompleted === optional.length
        ? 100
        : 0
      : Math.round((completedWeight / totalWeight) * 100);

  const allRequiredDone =
    required.length > 0 && requiredCompleted === required.length;

  return {
    progressPct,
    requiredTotal: required.length,
    requiredCompleted,
    optionalTotal: optional.length,
    optionalCompleted,
    allRequiredDone,
  };
}

/**
 * Computes active elapsed seconds from persisted timestamps.
 * Paused time is never counted.
 */
export function calculateTimerElapsedSeconds(
  timer: Pick<ActiveTimerState, 'status' | 'accumulatedActiveMs' | 'lastResumedAtMs'>,
  nowMs: number
): number {
  let activeMs = Math.max(0, timer.accumulatedActiveMs);
  if (timer.status === 'running' && timer.lastResumedAtMs !== null) {
    activeMs += Math.max(0, nowMs - timer.lastResumedAtMs);
  }
  return Math.floor(activeMs / 1000);
}

/**
 * Computes total paused seconds from persisted pause timestamps.
 */
export function calculateTimerPausedSeconds(
  timer: Pick<ActiveTimerState, 'status' | 'accumulatedPausedMs' | 'pausedAtMs'>,
  nowMs: number
): number {
  let pausedMs = Math.max(0, timer.accumulatedPausedMs || 0);
  if (timer.status === 'paused' && timer.pausedAtMs) {
    pausedMs += Math.max(0, nowMs - timer.pausedAtMs);
  }
  return Math.floor(pausedMs / 1000);
}

export interface TaskVerificationEvaluation {
  status: VerificationStatus;
  statusLabel: string;
  needsPhoto: boolean;
  needsScreenshot: boolean;
  needsEvidence: boolean;
  hasPhotoEvidence: boolean;
  hasScreenshotEvidence: boolean;
  hasEvidence: boolean;
  evidenceCount: number;
  needsTimer: boolean;
  timerTargetSeconds: number;
  timerLoggedSeconds: number;
  timerSatisfied: boolean;
  needsReflection: boolean;
  hasReflection: boolean;
  allSatisfied: boolean;
  missingRequirements: string[];
}

export function formatVerificationStatusLabel(status: VerificationStatus): string {
  switch (status) {
    case 'not_started':
      return 'Not started';
    case 'in_progress':
      return 'In progress';
    case 'awaiting_evidence':
      return 'Awaiting evidence';
    case 'evidence_submitted':
      return 'Evidence submitted';
    case 'requirements_satisfied':
      return 'Requirements satisfied';
    case 'completed':
      return 'Completed';
  }
}

export function getTaskLoggedTimerSeconds(
  task: Pick<Task, 'id'>,
  studySessions: StudySession[],
  exerciseSessions: ExerciseSession[],
  focusSessions: FocusSession[] = []
): number {
  const studySecs = studySessions
    .filter((s) => s.taskId === task.id && s.sessionStatus !== 'cancelled')
    .reduce((sum, s) => sum + Math.max(0, s.durationSeconds), 0);
  const exSecs = exerciseSessions
    .filter((e) => e.taskId === task.id && e.sessionStatus !== 'cancelled')
    .reduce((sum, e) => sum + Math.max(0, e.durationSeconds), 0);
  const focusSecs = focusSessions
    .filter((f) => f.taskId === task.id)
    .reduce((sum, f) => sum + Math.max(0, f.actualFocusSeconds), 0);
  return studySecs + exSecs + focusSecs;
}

/**
 * Multi-requirement Task Verification Engine.
 * Evaluates manual, photo, screenshot, cumulative timer duration (across sessions), and reflection requirements.
 */
export function evaluateTaskVerification(
  task: Task,
  studySessions: StudySession[],
  exerciseSessions: ExerciseSession[],
  evidence: EvidenceFile[],
  focusSessions: FocusSession[] = []
): TaskVerificationEvaluation {
  const needsPhoto = Boolean(task.requiresPhoto || task.verificationType === 'photo');
  const needsScreenshot = Boolean(
    task.requiresScreenshot || task.verificationType === 'screenshot'
  );
  const needsEvidence = needsPhoto || needsScreenshot;
  const needsTimer = Boolean(
    task.requiresTimer ||
      task.verificationType === 'study_timer' ||
      task.verificationType === 'exercise_timer'
  );
  const needsReflection = Boolean(
    task.requiresReflection || task.verificationType === 'reflection'
  );

  const validTaskEvidence = evidence.filter(
    (e) => e.taskId === task.id && e.uploadStatus !== 'failed'
  );
  const hasPhotoEvidence = validTaskEvidence.some((e) => e.kind === 'photo');
  const hasScreenshotEvidence = validTaskEvidence.some((e) => e.kind === 'screenshot');
  const hasEvidence =
    validTaskEvidence.length > 0 &&
    (!needsPhoto || hasPhotoEvidence || hasScreenshotEvidence) &&
    (!needsScreenshot || hasScreenshotEvidence || hasPhotoEvidence);

  const timerTargetMinutes = needsTimer
    ? Math.max(1, task.requiredTimerMinutes || task.estimatedMinutes || 25)
    : 0;
  const timerTargetSeconds = timerTargetMinutes * 60;
  const timerLoggedSeconds = getTaskLoggedTimerSeconds(
    task,
    studySessions,
    exerciseSessions,
    focusSessions
  );
  const timerSatisfied = !needsTimer || timerLoggedSeconds >= timerTargetSeconds;

  const hasReflection = !needsReflection || task.reflectionText.trim().length >= 3;

  const missingRequirements: string[] = [];
  if (needsTimer && !timerSatisfied) {
    const remainingMins = Math.max(1, Math.ceil((timerTargetSeconds - timerLoggedSeconds) / 60));
    missingRequirements.push(`Log ${remainingMins}m more active timer time`);
  }
  if (needsPhoto && !hasEvidence) {
    missingRequirements.push('Submit photo evidence');
  } else if (needsScreenshot && !hasEvidence) {
    missingRequirements.push('Submit screenshot evidence');
  }
  if (needsReflection && !hasReflection) {
    missingRequirements.push('Write completion reflection');
  }

  const allSatisfied = missingRequirements.length === 0;

  let status: VerificationStatus;
  if (task.state === 'completed' && allSatisfied) {
    status = 'completed';
  } else if ((needsEvidence || needsTimer || needsReflection) && allSatisfied) {
    status = 'requirements_satisfied';
  } else if (needsEvidence && validTaskEvidence.length > 0) {
    status = 'evidence_submitted';
  } else if (needsEvidence && (timerLoggedSeconds > 0 || task.state === 'in_progress' || task.state === 'waiting')) {
    status = 'awaiting_evidence';
  } else if (timerLoggedSeconds > 0 || task.state === 'in_progress' || task.reflectionText.trim().length > 0) {
    status = 'in_progress';
  } else {
    status = 'not_started';
  }

  return {
    status,
    statusLabel: formatVerificationStatusLabel(status),
    needsPhoto,
    needsScreenshot,
    needsEvidence,
    hasPhotoEvidence,
    hasScreenshotEvidence,
    hasEvidence,
    evidenceCount: validTaskEvidence.length,
    needsTimer,
    timerTargetSeconds,
    timerLoggedSeconds,
    timerSatisfied,
    needsReflection,
    hasReflection,
    allSatisfied,
    missingRequirements,
  };
}

/**
 * Transitions a Pomodoro timer cleanly between focus and break phases.
 * Break durations are strictly isolated from active focus/study duration.
 */
export function transitionPomodoroPhase(
  timer: ActiveTimerState,
  nowMs: number
): { nextTimer: ActiveTimerState; completedFocusSeconds: number } {
  const focusSecs = timer.focusSeconds || timer.targetSeconds;
  if (timer.phase === 'focus') {
    const completedFocusSeconds = calculateTimerElapsedSeconds(timer, nowMs);
    return {
      completedFocusSeconds,
      nextTimer: {
        ...timer,
        phase: 'break',
        status: 'running',
        startedAtMs: nowMs,
        accumulatedActiveMs: 0,
        accumulatedPausedMs: 0,
        pausedAtMs: null,
        lastResumedAtMs: nowMs,
        focusSeconds: focusSecs,
        targetSeconds: Math.max(60, timer.breakSeconds || 300),
        completedFocusCycles: (timer.completedFocusCycles || 0) + 1,
      },
    };
  }
  return {
    completedFocusSeconds: 0,
    nextTimer: {
      ...timer,
      phase: 'focus',
      status: 'running',
      startedAtMs: nowMs,
      accumulatedActiveMs: 0,
      accumulatedPausedMs: 0,
      pausedAtMs: null,
      lastResumedAtMs: nowMs,
      focusSeconds: focusSecs,
      targetSeconds: focusSecs,
    },
  };
}

export function isHabitScheduledOnDate(habit: Habit, dateStr: string): boolean {
  if (habit.startDate && dateStr < habit.startDate) return false;
  if (habit.endDate && dateStr > habit.endDate) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dow = new Date(y, m - 1, d).getDay();
  if (habit.recurrence === 'daily') return true;
  if (habit.recurrence === 'weekdays') return dow >= 1 && dow <= 5;
  if (habit.recurrence === 'custom' && habit.weekdays.length > 0) {
    return habit.weekdays.includes(dow);
  }
  return true;
}

export interface HabitStreakSummary {
  currentStreak: number;
  longestStreak: number;
  completionRatePct: number;
  completedToday: boolean;
}

export function calculateHabitStreaks(
  habit: Habit,
  logs: HabitLog[],
  todayStr: string
): HabitStreakSummary {
  const completedDates = new Set(
    logs.filter((l) => l.habitId === habit.id && l.completed).map((l) => l.date)
  );
  const completedToday = completedDates.has(todayStr);

  if (habit.recurrence === 'weekly') {
    // Evaluate consecutive weeks meeting targetPerWeek
    const target = Math.max(1, habit.targetPerWeek || 3);
    let currentStreak = 0;
    let longestStreak = 0;
    let running = 0;

    for (let w = 0; w < 26; w += 1) {
      const weekRef = addDays(todayStr, -w * 7);
      const weekDates = getWeekDates(weekRef, 'monday');
      const count = weekDates.filter((d) => completedDates.has(d)).length;
      if (count >= target) {
        running += 1;
        if (w === 0 || currentStreak > 0) {
          currentStreak = running;
        }
        longestStreak = Math.max(longestStreak, running);
      } else if (w === 0) {
        // Current week still in progress; check prior weeks
        running = 0;
      } else {
        break;
      }
    }

    const last30 = Array.from({ length: 30 }, (_, i) => addDays(todayStr, -i));
    const hits = last30.filter((d) => completedDates.has(d)).length;
    const expected = Math.max(1, Math.round((30 / 7) * target));
    const completionRatePct = Math.min(100, Math.round((hits / expected) * 100));

    return { currentStreak, longestStreak, completionRatePct, completedToday };
  }

  // Daily, weekdays, or custom weekday habits
  let currentStreak = 0;
  let longestStreak = 0;
  let running = 0;

  // Walk backwards from today for current streak (allowing today to be pending if yesterday was done)
  let cursor = todayStr;
  let streakBroken = false;
  for (let i = 0; i < 180; i += 1) {
    const scheduled = isHabitScheduledOnDate(habit, cursor);
    if (scheduled) {
      if (completedDates.has(cursor)) {
        currentStreak += 1;
      } else if (i === 0) {
        // Today not checked off yet does not break yesterday's active streak
      } else {
        streakBroken = true;
      }
    }
    if (streakBroken) break;
    cursor = addDays(cursor, -1);
  }

  // Compute longest streak over 180-day window forward
  for (let i = 179; i >= 0; i -= 1) {
    const day = addDays(todayStr, -i);
    if (!isHabitScheduledOnDate(habit, day)) continue;
    if (completedDates.has(day)) {
      running += 1;
      longestStreak = Math.max(longestStreak, running);
    } else {
      running = 0;
    }
  }

  let scheduledCount = 0;
  let completedCount = 0;
  for (let i = 0; i < 30; i += 1) {
    const day = addDays(todayStr, -i);
    if (isHabitScheduledOnDate(habit, day)) {
      scheduledCount += 1;
      if (completedDates.has(day)) completedCount += 1;
    }
  }
  const completionRatePct =
    scheduledCount === 0 ? 0 : Math.round((completedCount / scheduledCount) * 100);

  return { currentStreak, longestStreak, completionRatePct, completedToday };
}

export interface WeeklyGoalProgress {
  goal: WeeklyGoal;
  actualHours: number;
  remainingHours: number;
  completionPct: number;
}

export interface WeeklyOverviewMetrics {
  weekDates: string[];
  days: DayBreakdown[];
  totalStudyHours: number;
  totalExerciseHours: number;
  combinedHours: number;
  totalStudySessions: number;
  totalExerciseSessions: number;
  avgDailyStudyMinutes: number;
  avgDailyExerciseMinutes: number;
  completedTasks: number;
  totalScheduledTasks: number;
  weeklyCompletionPct: number;
  prevWeekStudyHours: number;
  prevWeekExerciseHours: number;
  studyDeltaPct: number;
  exerciseDeltaPct: number;
  goalProgress: WeeklyGoalProgress[];
}

/**
 * Computes all Weekly Overview metrics exclusively from actual saved sessions & tasks.
 * Never uses estimated task duration as actual activity time.
 */
export function calculateWeeklyOverview(
  studySessions: StudySession[],
  exerciseSessions: ExerciseSession[],
  tasks: Task[],
  weeklyGoals: WeeklyGoal[],
  weekDates: string[],
  prevWeekDates: string[]
): WeeklyOverviewMetrics {
  const weekSet = new Set(weekDates);
  const prevSet = new Set(prevWeekDates);

  const validStudy = studySessions.filter((s) => s.sessionStatus !== 'cancelled');
  const validExercise = exerciseSessions.filter((e) => e.sessionStatus !== 'cancelled');

  const days: DayBreakdown[] = weekDates.map((date) => {
    const dayStudy = validStudy.filter((s) => s.date === date);
    const dayEx = validExercise.filter((e) => e.date === date);
    const dayTasksDone = tasks.filter(
      (t) => t.scheduledDate === date && t.state === 'completed'
    ).length;

    const studyMinutes = Math.round(
      dayStudy.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
    );
    const exerciseMinutes = Math.round(
      dayEx.reduce((acc, e) => acc + e.durationSeconds, 0) / 60
    );

    return {
      date,
      label: formatShortDay(date),
      studyMinutes,
      exerciseMinutes,
      combinedMinutes: studyMinutes + exerciseMinutes,
      studySessions: dayStudy.length,
      exerciseSessions: dayEx.length,
      completedTasks: dayTasksDone,
    };
  });

  const totalStudySeconds = validStudy
    .filter((s) => weekSet.has(s.date))
    .reduce((acc, s) => acc + s.durationSeconds, 0);
  const totalExerciseSeconds = validExercise
    .filter((e) => weekSet.has(e.date))
    .reduce((acc, e) => acc + e.durationSeconds, 0);

  const totalStudyHours = Number((totalStudySeconds / 3600).toFixed(2));
  const totalExerciseHours = Number((totalExerciseSeconds / 3600).toFixed(2));
  const combinedHours = Number(
    ((totalStudySeconds + totalExerciseSeconds) / 3600).toFixed(2)
  );

  const totalStudySessions = validStudy.filter((s) => weekSet.has(s.date)).length;
  const totalExerciseSessions = validExercise.filter((e) =>
    weekSet.has(e.date)
  ).length;

  const avgDailyStudyMinutes = Math.round(totalStudySeconds / 60 / 7);
  const avgDailyExerciseMinutes = Math.round(totalExerciseSeconds / 60 / 7);

  const weekTasks = tasks.filter((t) => weekSet.has(t.scheduledDate));
  const completedTasks = weekTasks.filter((t) => t.state === 'completed').length;
  const weeklyCompletionPct =
    weekTasks.length === 0
      ? 0
      : Math.round((completedTasks / weekTasks.length) * 100);

  const prevStudySeconds = validStudy
    .filter((s) => prevSet.has(s.date))
    .reduce((acc, s) => acc + s.durationSeconds, 0);
  const prevExerciseSeconds = validExercise
    .filter((e) => prevSet.has(e.date))
    .reduce((acc, e) => acc + e.durationSeconds, 0);

  const prevWeekStudyHours = Number((prevStudySeconds / 3600).toFixed(2));
  const prevWeekExerciseHours = Number((prevExerciseSeconds / 3600).toFixed(2));

  const studyDeltaPct =
    prevStudySeconds === 0
      ? totalStudySeconds > 0
        ? 100
        : 0
      : Math.round(((totalStudySeconds - prevStudySeconds) / prevStudySeconds) * 100);

  const exerciseDeltaPct =
    prevExerciseSeconds === 0
      ? totalExerciseSeconds > 0
        ? 100
        : 0
      : Math.round(
          ((totalExerciseSeconds - prevExerciseSeconds) / prevExerciseSeconds) * 100
        );

  const goalProgress: WeeklyGoalProgress[] = weeklyGoals.map((goal) => {
    let actualHours = 0;
    if (goal.metricType === 'study') {
      actualHours = totalStudyHours;
    } else if (goal.metricType === 'exercise') {
      actualHours = totalExerciseHours;
    } else if (goal.metricType === 'reading' || goal.metricType === 'language') {
      const cat = goal.metricType === 'reading' ? 'Reading' : 'Language learning';
      const matching = validStudy.filter(
        (s) =>
          weekSet.has(s.date) &&
          (s.subjectName.toLowerCase().includes(cat.toLowerCase()) ||
            s.taskTitle.toLowerCase().includes(goal.metricType))
      );
      actualHours = Number(
        (matching.reduce((acc, s) => acc + s.durationSeconds, 0) / 3600).toFixed(2)
      );
    } else if (goal.metricType === 'tasks') {
      actualHours = completedTasks;
    } else {
      actualHours = combinedHours;
    }

    const remainingHours = Math.max(
      0,
      Number((goal.targetHours - actualHours).toFixed(2))
    );
    const completionPct =
      goal.targetHours <= 0
        ? 0
        : Math.min(100, Math.round((actualHours / goal.targetHours) * 100));

    return {
      goal,
      actualHours,
      remainingHours,
      completionPct,
    };
  });

  return {
    weekDates,
    days,
    totalStudyHours,
    totalExerciseHours,
    combinedHours,
    totalStudySessions,
    totalExerciseSessions,
    avgDailyStudyMinutes,
    avgDailyExerciseMinutes,
    completedTasks,
    totalScheduledTasks: weekTasks.length,
    weeklyCompletionPct,
    prevWeekStudyHours,
    prevWeekExerciseHours,
    studyDeltaPct,
    exerciseDeltaPct,
    goalProgress,
  };
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9 * 60;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = String(Math.floor(clamped / 60)).padStart(2, '0');
  const m = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export interface SuggestedSlot {
  taskId: string;
  taskTitle: string;
  suggestedDate: string;
  suggestedStartTime: string;
  durationMinutes: number;
  reason: string;
}

const PRIORITY_WEIGHT: Record<Task['priority'], number> = {
  critical: 4,
  high: 3,
  medium: 2,
  low: 1,
};

/**
 * Generates a non-overlapping schedule for unscheduled or overdue tasks without deleting existing tasks.
 */
export function autoScheduleTasks(
  tasks: Task[],
  dateStr: string,
  startHHMM = '08:00',
  endHHMM = '21:00',
  breakMinutes = 10
): SuggestedSlot[] {
  const startMin = timeToMinutes(startHHMM);
  const endMin = timeToMinutes(endHHMM);

  const dayTasks = tasks.filter(
    (t) => t.scheduledDate === dateStr && t.state !== 'completed'
  );

  // Occupied intervals from tasks that already have a valid startTime and are not overdue
  const occupied: Array<{ start: number; end: number }> = dayTasks
    .filter((t) => t.startTime && t.state !== 'overdue')
    .map((t) => {
      const s = timeToMinutes(t.startTime!);
      return { start: s, end: s + Math.max(15, t.estimatedMinutes) };
    })
    .sort((a, b) => a.start - b.start);

  const toSchedule = dayTasks
    .filter((t) => !t.startTime || t.state === 'overdue')
    .sort((a, b) => {
      const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (pDiff !== 0) return pDiff;
      return (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31');
    });

  const suggestions: SuggestedSlot[] = [];

  for (const task of toSchedule) {
    const duration = Math.max(15, task.estimatedMinutes || 30);
    let cursor = startMin;
    let placed = false;

    for (const block of occupied) {
      if (cursor + duration <= block.start) {
        placed = true;
        break;
      }
      if (cursor < block.end + breakMinutes) {
        cursor = block.end + breakMinutes;
      }
    }

    if (!placed && cursor + duration <= endMin) {
      placed = true;
    }

    if (placed && cursor + duration <= endMin) {
      occupied.push({ start: cursor, end: cursor + duration });
      occupied.sort((a, b) => a.start - b.start);
      suggestions.push({
        taskId: task.id,
        taskTitle: task.title,
        suggestedDate: dateStr,
        suggestedStartTime: minutesToTime(cursor),
        durationMinutes: duration,
        reason: `Priority ${task.priority} slot with ${breakMinutes}m recovery buffer`,
      });
    } else {
      // Suggest tomorrow morning
      const tomorrow = addDays(dateStr, 1);
      suggestions.push({
        taskId: task.id,
        taskTitle: task.title,
        suggestedDate: tomorrow,
        suggestedStartTime: startHHMM,
        durationMinutes: duration,
        reason: 'Today is full — moved to next morning availability',
      });
    }
  }

  return suggestions;
}

export interface FocusLockStatus {
  lockActive: boolean;
  requirementsSatisfied: boolean;
  remainingUnlockTasks: Task[];
  emergencyCooldownRemainingMinutes: number;
  statusLabel: 'Unlocked' | 'Locked' | 'Standby' | 'Emergency Override Active';
}

export function evaluateFocusLockStatus(
  config: FocusLockConfig,
  tasks: Task[],
  todayStr: string,
  nowMs = Date.now()
): FocusLockStatus {
  const unlockTasks = tasks.filter(
    (t) => t.scheduledDate === todayStr && (t.requireForFocusUnlock || t.isRequired)
  );
  const remainingUnlockTasks = unlockTasks.filter((t) => t.state !== 'completed');
  const requirementsSatisfied =
    unlockTasks.length > 0 && remainingUnlockTasks.length === 0;

  let emergencyActive = false;
  let emergencyCooldownRemainingMinutes = 0;

  if (config.lastEmergencyUnlockAt) {
    const unlockMs = new Date(config.lastEmergencyUnlockAt).getTime();
    const breakWindowMs = Math.max(5, config.breakMinutesAllowed) * 60_000;
    const cooldownMs = Math.max(0, config.emergencyCooldownMinutes) * 60_000;
    const elapsed = nowMs - unlockMs;
    if (elapsed >= 0 && elapsed < breakWindowMs) {
      emergencyActive = true;
    }
    if (elapsed >= 0 && elapsed < cooldownMs) {
      emergencyCooldownRemainingMinutes = Math.ceil((cooldownMs - elapsed) / 60_000);
    }
  }

  if (!config.isEnabled) {
    return {
      lockActive: false,
      requirementsSatisfied,
      remainingUnlockTasks,
      emergencyCooldownRemainingMinutes,
      statusLabel: requirementsSatisfied ? 'Unlocked' : 'Standby',
    };
  }

  if (requirementsSatisfied) {
    return {
      lockActive: false,
      requirementsSatisfied: true,
      remainingUnlockTasks: [],
      emergencyCooldownRemainingMinutes,
      statusLabel: 'Unlocked',
    };
  }

  if (emergencyActive) {
    return {
      lockActive: false,
      requirementsSatisfied: false,
      remainingUnlockTasks,
      emergencyCooldownRemainingMinutes,
      statusLabel: 'Emergency Override Active',
    };
  }

  return {
    lockActive: true,
    requirementsSatisfied: false,
    remainingUnlockTasks,
    emergencyCooldownRemainingMinutes,
    statusLabel: 'Locked',
  };
}

export function getSubtaskProgress(task: Pick<Task, 'subtasks'>): {
  completed: number;
  total: number;
  pct: number;
} {
  const list = Array.isArray(task.subtasks) ? task.subtasks : [];
  const total = list.length;
  if (total === 0) return { completed: 0, total: 0, pct: 0 };
  const completed = list.filter((s) => s.completed).length;
  return {
    completed,
    total,
    pct: Math.round((completed / total) * 100),
  };
}

export interface MonthGridCell {
  date: string;
  inMonth: boolean;
}

export function getMonthGridDates(
  yearMonth: string,
  firstDayOfWeek: 'monday' | 'sunday' = 'monday'
): MonthGridCell[] {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIdx = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  const firstOfMonth = new Date(year, monthIdx, 1);
  const lastOfMonth = new Date(year, monthIdx + 1, 0);

  const firstDow = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const leadDays =
    firstDayOfWeek === 'monday' ? (firstDow === 0 ? 6 : firstDow - 1) : firstDow;

  const startDate = new Date(year, monthIdx, 1 - leadDays);
  const totalDaysInMonth = lastOfMonth.getDate();
  const totalCells = Math.ceil((leadDays + totalDaysInMonth) / 7) * 7;

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dt = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + i
    );
    cells.push({
      date: toDateKey(dt),
      inMonth: dt.getMonth() === monthIdx && dt.getFullYear() === year,
    });
  }
  return cells;
}

export type AnalyticsTimeframe = '7d' | '30d' | '90d' | 'year' | 'custom';

export interface AnalyticsSubjectSlice {
  subjectName: string;
  minutes: number;
  pct: number;
}

export interface AnalyticsSummary {
  startDate: string;
  endDate: string;
  dayCount: number;
  totalStudyMinutes: number;
  totalExerciseMinutes: number;
  totalFocusMinutes: number;
  totalCompletedTasks: number;
  totalPlannedMinutes: number;
  totalActualMinutes: number;
  subjectBreakdown: AnalyticsSubjectSlice[];
  dailySeries: DayBreakdown[];
}

export function calculateAnalyticsSummary(
  bundle: Pick<
    DashboardBundle,
    'studySessions' | 'exerciseSessions' | 'focusSessions' | 'tasks'
  >,
  timeframe: AnalyticsTimeframe,
  customStart: string,
  customEnd: string,
  todayStr: string
): AnalyticsSummary {
  let startDate = todayStr;
  let endDate = todayStr;

  if (timeframe === '7d') {
    startDate = addDays(todayStr, -6);
  } else if (timeframe === '30d') {
    startDate = addDays(todayStr, -29);
  } else if (timeframe === '90d') {
    startDate = addDays(todayStr, -89);
  } else if (timeframe === 'year') {
    startDate = addDays(todayStr, -363);
  } else {
    startDate = customStart || addDays(todayStr, -13);
    endDate = customEnd || todayStr;
    if (startDate > endDate) {
      const tmp = startDate;
      startDate = endDate;
      endDate = tmp;
    }
  }

  const inRange = (d: string) => d >= startDate && d <= endDate;

  const validStudy = bundle.studySessions.filter(
    (s) => s.sessionStatus !== 'cancelled' && inRange(s.date)
  );
  const validExercise = bundle.exerciseSessions.filter(
    (e) => e.sessionStatus !== 'cancelled' && inRange(e.date)
  );
  const validFocus = bundle.focusSessions.filter((f) => inRange(f.date));
  const rangeTasks = bundle.tasks.filter((t) => inRange(t.scheduledDate));

  const totalStudyMinutes = Math.round(
    validStudy.reduce((acc, s) => acc + Math.max(0, s.durationSeconds), 0) / 60
  );
  const totalExerciseMinutes = Math.round(
    validExercise.reduce((acc, e) => acc + Math.max(0, e.durationSeconds), 0) / 60
  );
  const totalFocusMinutes = Math.round(
    validFocus.reduce((acc, f) => acc + Math.max(0, f.actualFocusSeconds), 0) / 60
  );
  const totalCompletedTasks = rangeTasks.filter((t) => t.state === 'completed').length;
  const totalPlannedMinutes = rangeTasks
    .filter((t) => t.state !== 'skipped')
    .reduce((acc, t) => acc + Math.max(0, t.estimatedMinutes), 0);
  const totalActualMinutes = totalStudyMinutes + totalExerciseMinutes;

  const subjectMap = new Map<string, number>();
  for (const s of validStudy) {
    const label = s.subjectName?.trim() || 'General Study';
    subjectMap.set(label, (subjectMap.get(label) || 0) + Math.max(0, s.durationSeconds));
  }
  const totalSubjectSecs = Array.from(subjectMap.values()).reduce((a, b) => a + b, 0);
  const subjectBreakdown: AnalyticsSubjectSlice[] = Array.from(subjectMap.entries())
    .map(([subjectName, secs]) => ({
      subjectName,
      minutes: Math.round(secs / 60),
      pct: totalSubjectSecs > 0 ? Math.round((secs / totalSubjectSecs) * 100) : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  // Build daily series capped reasonably for chart legibility when range > 31d (still includes last 30d or full range <= 31d)
  const dates: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (cursor <= endDate && guard < 370) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }

  const dailySeries: DayBreakdown[] = dates.map((date) => {
    const dayStudy = validStudy.filter((s) => s.date === date);
    const dayEx = validExercise.filter((e) => e.date === date);
    const completedTasks = rangeTasks.filter(
      (t) => t.scheduledDate === date && t.state === 'completed'
    ).length;
    const studyMinutes = Math.round(
      dayStudy.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
    );
    const exerciseMinutes = Math.round(
      dayEx.reduce((acc, e) => acc + e.durationSeconds, 0) / 60
    );
    return {
      date,
      label: date.slice(5),
      studyMinutes,
      exerciseMinutes,
      combinedMinutes: studyMinutes + exerciseMinutes,
      studySessions: dayStudy.length,
      exerciseSessions: dayEx.length,
      completedTasks,
    };
  });

  return {
    startDate,
    endDate,
    dayCount: dates.length,
    totalStudyMinutes,
    totalExerciseMinutes,
    totalFocusMinutes,
    totalCompletedTasks,
    totalPlannedMinutes,
    totalActualMinutes,
    subjectBreakdown,
    dailySeries,
  };
}

