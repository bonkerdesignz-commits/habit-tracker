export type NavSection =
  | 'mission-control'
  | 'tasks'
  | 'planner'
  | 'study'
  | 'exams'
  | 'exercise'
  | 'habits'
  | 'activity'
  | 'goals'
  | 'my-life'
  | 'analytics'
  | 'focus-lock'
  | 'ai'
  | 'settings';

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export type TaskState =
  | 'not_started'
  | 'in_progress'
  | 'waiting'
  | 'completed'
  | 'overdue'
  | 'rescheduled'
  | 'skipped';

export type VerificationType =
  | 'manual'
  | 'photo'
  | 'screenshot'
  | 'reflection'
  | 'study_timer'
  | 'exercise_timer';

export type VerificationStatus =
  | 'not_started'
  | 'in_progress'
  | 'awaiting_evidence'
  | 'evidence_submitted'
  | 'requirements_satisfied'
  | 'completed';

export interface TaskSubtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  deadline: string | null;
  scheduledDate: string; // YYYY-MM-DD
  startTime: string | null; // HH:MM
  estimatedMinutes: number;
  recurrence: 'none' | 'daily' | 'weekdays' | 'weekly';
  notes: string;
  subtasks?: TaskSubtask[];
  verificationType: VerificationType;
  requiresPhoto: boolean;
  requiresScreenshot: boolean;
  requiresTimer: boolean;
  requiredTimerMinutes: number;
  requiresReflection: boolean;
  verificationStatus: VerificationStatus;
  isRequired: boolean; // false = optional
  requireForFocusUnlock: boolean;
  state: TaskState;
  weight: number;
  sortOrder: number;
  subjectId: string | null;
  chapterId: string | null;
  reflectionText: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudyTopic {
  id: string;
  chapterId: string;
  title: string;
  status: 'not_started' | 'learning' | 'completed' | 'needs_revision';
  nextRevisionDate: string | null;
  revisionIntervalDays: number;
}

export interface StudyChapter {
  id: string;
  subjectId: string;
  title: string;
  notes: string;
  topics: StudyTopic[];
}

export interface StudySubject {
  id: string;
  userId: string;
  name: string;
  color: string;
  chapters: StudyChapter[];
}

export interface Exam {
  id: string;
  userId: string;
  name: string;
  subjectId: string;
  subjectName: string;
  examDate: string; // YYYY-MM-DD
  syllabusSummary: string;
  priority: TaskPriority;
  prepStatus: 'not_started' | 'in_progress' | 'revision' | 'ready';
}

export interface HomeworkItem {
  id: string;
  userId: string;
  title: string;
  subjectName: string;
  dueDate: string;
  completed: boolean;
  submitted: boolean;
}

export interface StudySession {
  id: string;
  userId: string;
  subjectId: string | null;
  subjectName: string;
  chapterId: string | null;
  chapterTitle: string;
  topicId?: string | null;
  topicTitle?: string;
  taskId: string | null;
  taskTitle: string;
  durationSeconds: number;
  pausedDurationSeconds?: number;
  sessionStatus?: 'completed' | 'cancelled';
  date: string; // YYYY-MM-DD
  startedAt: string;
  endedAt: string;
  journalStudied: string;
  journalCompletedChapter: string;
  journalLearned: string;
  journalNeedsRevision: string;
  clientSessionKey: string;
}

export interface ExerciseSession {
  id: string;
  userId: string;
  taskId?: string | null;
  taskTitle?: string;
  category: string;
  durationSeconds: number;
  pausedDurationSeconds?: number;
  sessionStatus?: 'completed' | 'cancelled';
  date: string; // YYYY-MM-DD
  startedAt: string;
  endedAt: string;
  notes: string;
  intensity: 'light' | 'moderate' | 'vigorous';
  clientSessionKey: string;
}

export interface FocusSession {
  id: string;
  userId: string;
  taskId?: string | null;
  mode: '25/5' | '50/10' | '45/15' | 'custom';
  focusMinutes: number;
  breakMinutes: number;
  actualFocusSeconds: number;
  pausedDurationSeconds?: number;
  date: string;
  startedAt: string;
  endedAt: string;
  label: string;
  clientSessionKey: string;
}

export interface Habit {
  id: string;
  userId: string;
  name: string;
  description?: string;
  category: string;
  recurrence: 'daily' | 'weekdays' | 'weekly' | 'custom';
  weekdays: number[]; // 0=Sun..6=Sat
  verificationType: VerificationType;
  targetPerWeek: number;
  startDate?: string | null;
  endDate?: string | null;
  reminderTime?: string | null;
  createdAt: string;
}

export interface HabitLog {
  id: string;
  habitId: string;
  userId: string;
  date: string; // YYYY-MM-DD
  completed: boolean;
  note: string;
}

export interface WeeklyGoal {
  id: string;
  userId: string;
  title: string;
  metricType: 'study' | 'exercise' | 'reading' | 'language' | 'tasks' | 'custom';
  targetHours: number;
  categoryFilter: string | null;
}

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface PersonalGoal {
  id: string;
  userId: string;
  title: string;
  horizon: 'daily' | 'weekly' | 'monthly' | 'yearly' | 'long_term';
  category: string;
  targetDate: string;
  progressPct: number;
  milestones: GoalMilestone[];
  completed: boolean;
}

export interface Challenge {
  id: string;
  userId: string;
  title: string;
  durationDays: number;
  startDate: string;
  completedDays: string[]; // YYYY-MM-DD[]
  category: string;
}

export interface LifeCategory {
  id: string;
  userId: string;
  name: string;
  groupName: 'Learning' | 'Fitness' | 'Personal Development' | 'Achievements' | string;
  metricLabel: string;
  entriesCount: number;
  totalMinutes: number;
}

export interface LifeEntry {
  id: string;
  userId: string;
  categoryGroup: string;
  title: string;
  notes: string;
  durationMinutes: number;
  date: string;
  isMilestone: boolean;
}

export interface JournalEntry {
  id: string;
  userId: string;
  title: string;
  date: string; // YYYY-MM-DD
  content: string;
  mood: 'focused' | 'energized' | 'calm' | 'stressed' | 'tired' | 'grateful';
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CalendarEvent {
  id: string;
  userId: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  category: string;
  recurring: 'none' | 'daily' | 'weekdays' | 'weekly';
  notes: string;
  createdAt: string;
}

export interface EvidenceFile {
  id: string;
  userId: string;
  taskId: string | null;
  habitId: string | null;
  fileUrl: string;
  mimeType: string;
  fileName: string;
  kind: 'photo' | 'screenshot';
  uploadStatus?: 'uploaded' | 'failed';
  aiAnalysis: string | null;
  createdAt: string;
}

export interface FocusLockConfig {
  id: string;
  userId: string;
  isEnabled: boolean;
  mode: 'manual' | 'daily' | 'scheduled';
  scheduleStart: string; // HH:MM
  scheduleEnd: string; // HH:MM
  blockedApps: string[];
  essentialApps: string[];
  breakMinutesAllowed: number;
  emergencyCooldownMinutes: number;
  lastEmergencyUnlockAt: string | null;
  lastEmergencyReason: string | null;
}

export interface DistractionEntry {
  id: string;
  userId: string;
  appName: string;
  category?: string;
  notes?: string;
  date: string;
  minutesSpent: number;
  dailyLimitMinutes: number;
  focusInterruptions: number;
}

export interface UserSettings {
  userId: string;
  displayName: string;
  email: string;
  profilePictureUrl?: string | null;
  timezone?: string;
  theme: 'dark' | 'light';
  accentColor: string;
  firstDayOfWeek: 'monday' | 'sunday';
  defaultStudyMinutes: number;
  defaultPomodoroFocus: number;
  defaultPomodoroBreak: number;
  weeklyStudyTargetHours?: number;
  weeklyExerciseTargetHours?: number;
  dailyAvailabilityStart: string;
  dailyAvailabilityEnd: string;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  notifications: {
    upcomingTasks: boolean;
    studyReminders: boolean;
    exerciseReminders: boolean;
    habitReminders: boolean;
    revisionReminders: boolean;
    examCountdowns: boolean;
    missedTasks: boolean;
    focusSessions: boolean;
  };
}

export interface ActiveTimerState {
  id: string;
  kind: 'study' | 'exercise' | 'pomodoro' | 'task';
  status: 'running' | 'paused';
  startedAtMs: number;
  accumulatedActiveMs: number;
  accumulatedPausedMs?: number;
  pausedAtMs?: number | null;
  lastResumedAtMs: number | null;
  targetSeconds: number;
  phase: 'focus' | 'break'; // for pomodoro
  focusSeconds?: number;
  breakSeconds: number;
  autoTransition?: boolean;
  completedFocusCycles?: number;
  soundEnabled?: boolean;
  subjectId: string | null;
  subjectName: string;
  chapterId: string | null;
  chapterTitle: string;
  topicId?: string | null;
  topicTitle?: string;
  taskId: string | null;
  taskTitle: string;
  exerciseCategory: string;
  intensity: 'light' | 'moderate' | 'vigorous';
  pomodoroMode: '25/5' | '50/10' | '45/15' | 'custom';
}

export interface CompletedSessionSummary {
  kind: 'study' | 'exercise' | 'pomodoro' | 'task';
  title: string;
  subtitle: string;
  activeSeconds: number;
  pausedSeconds: number;
  startedAt: string;
  endedAt: string;
  taskVerificationMessage?: string | null;
}

export interface DayBreakdown {
  date: string;
  label: string;
  studyMinutes: number;
  exerciseMinutes: number;
  combinedMinutes: number;
  studySessions: number;
  exerciseSessions: number;
  completedTasks: number;
}

export interface DashboardBundle {
  user: {
    id: string;
    email: string;
    displayName: string;
    isDemo: boolean;
  };
  tasks: Task[];
  subjects: StudySubject[];
  exams: Exam[];
  homework: HomeworkItem[];
  studySessions: StudySession[];
  exerciseSessions: ExerciseSession[];
  focusSessions: FocusSession[];
  habits: Habit[];
  habitLogs: HabitLog[];
  weeklyGoals: WeeklyGoal[];
  goals: PersonalGoal[];
  challenges: Challenge[];
  lifeEntries: LifeEntry[];
  journalEntries?: JournalEntry[];
  calendarEvents?: CalendarEvent[];
  evidence: EvidenceFile[];
  focusLock: FocusLockConfig;
  distractions: DistractionEntry[];
  settings: UserSettings;
  activeTimer?: ActiveTimerState | null;
}
