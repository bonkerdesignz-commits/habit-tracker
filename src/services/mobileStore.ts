import type {
  ActiveTimerState,
  CalendarEvent,
  Challenge,
  DashboardBundle,
  DistractionEntry,
  EvidenceFile,
  Exam,
  ExerciseSession,
  FocusSession,
  Habit,
  HomeworkItem,
  JournalEntry,
  LifeEntry,
  PersonalGoal,
  StudySession,
  StudySubject,
  StudyTopic,
  Task,
  TaskSubtask,
  UserSettings,
  WeeklyGoal,
} from '../types/focuslock';
import { addDays, evaluateTaskVerification, isSupportedEvidenceMime, toDateKey } from '../utils/logic';
import { getPref, setPref } from './nativeBridge';

const MOBILE_DB_KEY = 'focuslock_mobile_workspace_v1';

function createInitialMobileBundle(): DashboardBundle {
  const todayStr = toDateKey(new Date());
  const nowIso = new Date().toISOString();
  const userId = 'mobile-local-user';

  const subjects: StudySubject[] = [
    {
      id: 'sub-math',
      userId,
      name: 'Mathematics',
      color: '#6366F1',
      chapters: [
        {
          id: 'ch-math-1',
          subjectId: 'sub-math',
          title: 'Differential Equations & Integrals',
          notes: 'Focus on integrating factors and second-order linear equations.',
          topics: [
            {
              id: 'top-1',
              chapterId: 'ch-math-1',
              title: 'Separable Differential Equations',
              status: 'completed',
              nextRevisionDate: addDays(todayStr, 3),
              revisionIntervalDays: 5,
            },
            {
              id: 'top-2',
              chapterId: 'ch-math-1',
              title: 'Laplace Transforms',
              status: 'needs_revision',
              nextRevisionDate: todayStr,
              revisionIntervalDays: 2,
            },
          ],
        },
      ],
    },
    {
      id: 'sub-cs',
      userId,
      name: 'Computer Science',
      color: '#3B82F6',
      chapters: [
        {
          id: 'ch-cs-1',
          subjectId: 'sub-cs',
          title: 'Graph Algorithms & Dynamic Programming',
          notes: 'Review Dijkstra, Bellman-Ford, and DAG shortest paths.',
          topics: [
            {
              id: 'top-3',
              chapterId: 'ch-cs-1',
              title: 'Topological Sort & Kahn Algorithm',
              status: 'completed',
              nextRevisionDate: addDays(todayStr, 4),
              revisionIntervalDays: 7,
            },
            {
              id: 'top-4',
              chapterId: 'ch-cs-1',
              title: 'Knapsack & Memoization DP',
              status: 'learning',
              nextRevisionDate: addDays(todayStr, 1),
              revisionIntervalDays: 3,
            },
          ],
        },
      ],
    },
    {
      id: 'sub-bio',
      userId,
      name: 'Biology & Science',
      color: '#10B981',
      chapters: [
        {
          id: 'ch-bio-1',
          subjectId: 'sub-bio',
          title: 'Cellular Respiration & Metabolism',
          notes: 'ATP synthase proton gradient and Krebs cycle intermediates.',
          topics: [
            {
              id: 'top-5',
              chapterId: 'ch-bio-1',
              title: 'Glycolysis & Pyruvate Oxidation',
              status: 'completed',
              nextRevisionDate: addDays(todayStr, 2),
              revisionIntervalDays: 4,
            },
          ],
        },
      ],
    },
    {
      id: 'sub-lang',
      userId,
      name: 'Language Learning',
      color: '#F59E0B',
      chapters: [
        {
          id: 'ch-lang-1',
          subjectId: 'sub-lang',
          title: 'B2 Conversational Grammar & Reading',
          notes: 'Subjunctive mood and technical article comprehension.',
          topics: [
            {
              id: 'top-6',
              chapterId: 'ch-lang-1',
              title: 'Subjunctive Clauses Practice',
              status: 'learning',
              nextRevisionDate: todayStr,
              revisionIntervalDays: 2,
            },
          ],
        },
      ],
    },
  ];

  const tasks: Task[] = [
    {
      id: 'task-1',
      userId,
      title: 'Laplace Transform Practice Set',
      description: 'Solve 12 timed problems and verify notes for Calculus Final.',
      category: 'Studying',
      priority: 'high',
      deadline: addDays(todayStr, 2),
      scheduledDate: todayStr,
      startTime: '09:00',
      estimatedMinutes: 45,
      recurrence: 'none',
      notes: '',
      verificationType: 'study_timer',
      requiresPhoto: false,
      requiresScreenshot: false,
      requiresTimer: true,
      requiredTimerMinutes: 25,
      requiresReflection: false,
      verificationStatus: 'completed',
      isRequired: true,
      requireForFocusUnlock: true,
      state: 'completed',
      weight: 2,
      sortOrder: 1,
      subjectId: 'sub-math',
      chapterId: 'ch-math-1',
      reflectionText: '',
      completedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task-2',
      userId,
      title: 'Dynamic Programming Study Block',
      description: 'Complete 3 graph/DP exercises and log key takeaways.',
      category: 'Studying',
      priority: 'critical',
      deadline: addDays(todayStr, 2),
      scheduledDate: todayStr,
      startTime: '11:00',
      estimatedMinutes: 45,
      recurrence: 'none',
      notes: '',
      verificationType: 'study_timer',
      requiresPhoto: false,
      requiresScreenshot: false,
      requiresTimer: true,
      requiredTimerMinutes: 25,
      requiresReflection: false,
      verificationStatus: 'not_started',
      isRequired: true,
      requireForFocusUnlock: true,
      state: 'not_started',
      weight: 3,
      sortOrder: 2,
      subjectId: 'sub-cs',
      chapterId: 'ch-cs-1',
      reflectionText: '',
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task-3',
      userId,
      title: 'Outdoor Zone-2 Run / Conditioning',
      description: '30 minutes steady cardio; upload post-run watch or track photo.',
      category: 'Exercise',
      priority: 'high',
      deadline: addDays(todayStr, 2),
      scheduledDate: todayStr,
      startTime: '17:00',
      estimatedMinutes: 30,
      recurrence: 'none',
      notes: '',
      verificationType: 'photo',
      requiresPhoto: true,
      requiresScreenshot: false,
      requiresTimer: false,
      requiredTimerMinutes: 0,
      requiresReflection: false,
      verificationStatus: 'not_started',
      isRequired: true,
      requireForFocusUnlock: true,
      state: 'not_started',
      weight: 2,
      sortOrder: 3,
      subjectId: null,
      chapterId: null,
      reflectionText: '',
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task-4',
      userId,
      title: 'Evening Desk Reset & Chores',
      description: 'Clear workspace and prepare tomorrow study materials.',
      category: 'Household chores',
      priority: 'low',
      deadline: addDays(todayStr, 2),
      scheduledDate: todayStr,
      startTime: '20:00',
      estimatedMinutes: 20,
      recurrence: 'none',
      notes: '',
      verificationType: 'manual',
      requiresPhoto: false,
      requiresScreenshot: false,
      requiresTimer: false,
      requiredTimerMinutes: 0,
      requiresReflection: false,
      verificationStatus: 'not_started',
      isRequired: false,
      requireForFocusUnlock: false,
      state: 'not_started',
      weight: 1,
      sortOrder: 4,
      subjectId: null,
      chapterId: null,
      reflectionText: '',
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'task-5',
      userId,
      title: 'Biology Krebs Cycle Flashcards',
      description: 'Missed yesterday evening — ready for schedule repair.',
      category: 'Homework',
      priority: 'medium',
      deadline: todayStr,
      scheduledDate: addDays(todayStr, -1),
      startTime: '19:30',
      estimatedMinutes: 25,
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
      requireForFocusUnlock: false,
      state: 'overdue',
      weight: 1,
      sortOrder: 5,
      subjectId: 'sub-bio',
      chapterId: 'ch-bio-1',
      reflectionText: '',
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const studySessions: StudySession[] = [
    {
      id: 'ss-today-1',
      userId,
      subjectId: 'sub-math',
      subjectName: 'Mathematics',
      chapterId: 'ch-math-1',
      chapterTitle: 'Differential Equations & Integrals',
      taskId: 'task-1',
      taskTitle: 'Laplace Transform Practice Set',
      durationSeconds: 3300,
      date: todayStr,
      startedAt: nowIso,
      endedAt: nowIso,
      journalStudied: 'Completed timed Laplace transform problem set.',
      journalCompletedChapter: 'Differential Equations & Integrals',
      journalLearned: 'Convolution theorem simplifies inverse transforms.',
      journalNeedsRevision: 'Heaviside step shifts.',
      clientSessionKey: 'seed-ss-0',
    },
    {
      id: 'ss-prev-1',
      userId,
      subjectId: 'sub-cs',
      subjectName: 'Computer Science',
      chapterId: 'ch-cs-1',
      chapterTitle: 'Graph Algorithms & Dynamic Programming',
      taskId: null,
      taskTitle: 'DAG Shortest Path Review',
      durationSeconds: 5400,
      date: addDays(todayStr, -1),
      startedAt: nowIso,
      endedAt: nowIso,
      journalStudied: 'Topological sort + DP state transitions.',
      journalCompletedChapter: 'Graph Algorithms & Dynamic Programming',
      journalLearned: 'Space optimization via rolling 1D array.',
      journalNeedsRevision: 'Bitmask DP.',
      clientSessionKey: 'seed-ss-1',
    },
    {
      id: 'ss-prev-2',
      userId,
      subjectId: 'sub-bio',
      subjectName: 'Biology & Science',
      chapterId: 'ch-bio-1',
      chapterTitle: 'Cellular Respiration & Metabolism',
      taskId: null,
      taskTitle: 'Cellular Respiration Notes',
      durationSeconds: 3900,
      date: addDays(todayStr, -2),
      startedAt: nowIso,
      endedAt: nowIso,
      journalStudied: 'Glycolysis & ETC yield calculations.',
      journalCompletedChapter: 'Cellular Respiration & Metabolism',
      journalLearned: 'Chemiosmosis stoichiometry.',
      journalNeedsRevision: 'Fermentation pathways.',
      clientSessionKey: 'seed-ss-2',
    },
  ];

  const exerciseSessions: ExerciseSession[] = [
    {
      id: 'ex-prev-1',
      userId,
      category: 'Strength Training',
      durationSeconds: 2280,
      date: addDays(todayStr, -1),
      startedAt: nowIso,
      endedAt: nowIso,
      notes: 'Upper body push/pull + core stability.',
      intensity: 'vigorous',
      clientSessionKey: 'seed-ex-1',
    },
    {
      id: 'ex-prev-2',
      userId,
      category: 'Running',
      durationSeconds: 3000,
      date: addDays(todayStr, -2),
      startedAt: nowIso,
      endedAt: nowIso,
      notes: 'Steady 7km aerobic threshold run.',
      intensity: 'moderate',
      clientSessionKey: 'seed-ex-2',
    },
  ];

  const habits: Habit[] = [
    {
      id: 'hab-1',
      userId,
      name: 'Read 20 pages',
      category: 'Reading',
      recurrence: 'daily',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      verificationType: 'manual',
      targetPerWeek: 7,
      createdAt: nowIso,
    },
    {
      id: 'hab-2',
      userId,
      name: 'Exercise or Mobility',
      category: 'Fitness',
      recurrence: 'daily',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      verificationType: 'manual',
      targetPerWeek: 6,
      createdAt: nowIso,
    },
    {
      id: 'hab-3',
      userId,
      name: 'Practice Language 20m',
      category: 'Language learning',
      recurrence: 'weekdays',
      weekdays: [1, 2, 3, 4, 5],
      verificationType: 'manual',
      targetPerWeek: 5,
      createdAt: nowIso,
    },
    {
      id: 'hab-4',
      userId,
      name: 'Evening Journal Reflection',
      category: 'Personal Development',
      recurrence: 'daily',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      verificationType: 'reflection',
      targetPerWeek: 7,
      createdAt: nowIso,
    },
  ];

  const habitLogs = Array.from({ length: 7 }, (_, i) => ({
    id: `hl-${i}`,
    habitId: 'hab-1',
    userId,
    date: addDays(todayStr, -i),
    completed: true,
    note: '',
  }));

  return {
    user: {
      id: userId,
      email: 'alex.rivera@focuslock.app',
      displayName: 'Alex Rivera',
      isDemo: true,
    },
    tasks,
    subjects,
    exams: [
      {
        id: 'ex-1',
        userId,
        name: 'Applied Calculus Final',
        subjectId: 'sub-math',
        subjectName: 'Mathematics',
        examDate: addDays(todayStr, 11),
        syllabusSummary: 'Chapters 1-5: Integration, ODEs, Laplace Transforms',
        priority: 'critical',
        prepStatus: 'in_progress',
      },
      {
        id: 'ex-2',
        userId,
        name: 'Algorithms Midterm',
        subjectId: 'sub-cs',
        subjectName: 'Computer Science',
        examDate: addDays(todayStr, 18),
        syllabusSummary: 'Graphs, Shortest Paths, Dynamic Programming',
        priority: 'high',
        prepStatus: 'revision',
      },
    ],
    homework: [
      {
        id: 'hw-1',
        userId,
        title: 'ODE Problem Set #6',
        subjectName: 'Mathematics',
        dueDate: addDays(todayStr, 2),
        completed: false,
        submitted: false,
      },
      {
        id: 'hw-2',
        userId,
        title: 'DP Lab Implementation',
        subjectName: 'Computer Science',
        dueDate: addDays(todayStr, -1),
        completed: true,
        submitted: true,
      },
    ],
    studySessions,
    exerciseSessions,
    focusSessions: [],
    habits,
    habitLogs,
    weeklyGoals: [
      {
        id: 'wg-1',
        userId,
        title: 'Weekly Studying',
        metricType: 'study',
        targetHours: 16,
        categoryFilter: null,
      },
      {
        id: 'wg-2',
        userId,
        title: 'Weekly Exercise',
        metricType: 'exercise',
        targetHours: 4.5,
        categoryFilter: null,
      },
      {
        id: 'wg-3',
        userId,
        title: 'Language Practice',
        metricType: 'language',
        targetHours: 3,
        categoryFilter: 'Language Learning',
      },
    ],
    goals: [
      {
        id: 'g-1',
        userId,
        title: 'Master Applied Calculus & Algorithms',
        horizon: 'monthly',
        category: 'Studying',
        targetDate: addDays(todayStr, 20),
        progressPct: 60,
        milestones: [
          { id: 'm1', title: 'Finish ODE practice sheets', completed: true },
          { id: 'm2', title: 'Complete DP pattern drills', completed: true },
          { id: 'm3', title: 'Run 2 timed mock finals', completed: false },
        ],
        completed: false,
      },
      {
        id: 'g-2',
        userId,
        title: 'Run Sub-48m 10K Conditioning',
        horizon: 'yearly',
        category: 'Fitness',
        targetDate: addDays(todayStr, 90),
        progressPct: 45,
        milestones: [
          { id: 'm4', title: 'Consistent 3x/wk Zone-2 runs', completed: true },
          { id: 'm5', title: 'Weekly threshold intervals', completed: false },
        ],
        completed: false,
      },
    ],
    challenges: [
      {
        id: 'ch-1',
        userId,
        title: '30-Day Zero-Distraction Morning Protocol',
        durationDays: 30,
        startDate: addDays(todayStr, -6),
        completedDays: [
          addDays(todayStr, -6),
          addDays(todayStr, -5),
          addDays(todayStr, -4),
          addDays(todayStr, -3),
          addDays(todayStr, -2),
          addDays(todayStr, -1),
        ],
        category: 'Discipline',
      },
    ],
    lifeEntries: [
      {
        id: 'le-1',
        userId,
        categoryGroup: 'Learning',
        title: 'Completed Distributed Systems Paper Summary',
        notes: 'Captured Raft consensus invariants and leader election proofs.',
        durationMinutes: 65,
        date: addDays(todayStr, -2),
        isMilestone: true,
      },
      {
        id: 'le-2',
        userId,
        categoryGroup: 'Fitness',
        title: 'Consistent Zone-2 Base Building Week',
        notes: 'Average aerobic HR stayed cleanly at 142 bpm.',
        durationMinutes: 50,
        date: addDays(todayStr, -1),
        isMilestone: false,
      },
    ],
    journalEntries: [
      {
        id: 'je-1',
        userId,
        title: 'Morning Focus Protocol Check-In',
        date: todayStr,
        content: 'Completed Laplace transform block with zero social distractions.',
        mood: 'focused',
        tags: ['deep-work', 'calculus'],
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ],
    calendarEvents: [
      {
        id: 'ce-1',
        userId,
        title: 'Applied Calculus Office Hours',
        date: todayStr,
        startTime: '14:00',
        endTime: '15:00',
        category: 'Academic',
        recurring: 'weekly',
        notes: 'Bring Laplace transform boundary questions.',
        createdAt: nowIso,
      },
    ],
    evidence: [],
    focusLock: {
      id: 'fl-local',
      userId,
      isEnabled: true,
      mode: 'daily',
      scheduleStart: '07:00',
      scheduleEnd: '22:00',
      blockedApps: ['Instagram', 'YouTube', 'TikTok', 'Snapchat', 'Reddit'],
      essentialApps: ['Phone', 'Messages', 'Maps', 'Camera', 'Calculator'],
      breakMinutesAllowed: 10,
      emergencyCooldownMinutes: 30,
      lastEmergencyUnlockAt: null,
      lastEmergencyReason: null,
    },
    distractions: [
      {
        id: 'dis-1',
        userId,
        appName: 'YouTube',
        date: todayStr,
        minutesSpent: 18,
        dailyLimitMinutes: 30,
        focusInterruptions: 1,
      },
      {
        id: 'dis-2',
        userId,
        appName: 'Instagram',
        date: todayStr,
        minutesSpent: 12,
        dailyLimitMinutes: 20,
        focusInterruptions: 0,
      },
    ],
    settings: {
      userId,
      displayName: 'Alex Rivera',
      email: 'alex.rivera@focuslock.app',
      theme: 'dark',
      accentColor: '#3B82F6',
      firstDayOfWeek: 'monday',
      defaultStudyMinutes: 30,
      defaultPomodoroFocus: 25,
      defaultPomodoroBreak: 5,
      dailyAvailabilityStart: '08:00',
      dailyAvailabilityEnd: '21:30',
      notifications: {
        upcomingTasks: true,
        studyReminders: true,
        exerciseReminders: true,
        habitReminders: true,
        revisionReminders: true,
        examCountdowns: true,
        missedTasks: true,
        focusSessions: true,
      },
    },
  };
}

let cachedBundle: DashboardBundle | null = null;

async function readBundle(): Promise<DashboardBundle> {
  if (cachedBundle) return cachedBundle;
  const raw = await getPref(MOBILE_DB_KEY);
  if (raw) {
    try {
      cachedBundle = JSON.parse(raw) as DashboardBundle;
      return cachedBundle;
    } catch {
      // recreate clean bundle if corrupted
    }
  }
  const initial = createInitialMobileBundle();
  cachedBundle = initial;
  await setPref(MOBILE_DB_KEY, JSON.stringify(initial));
  return initial;
}

async function writeBundle(bundle: DashboardBundle): Promise<DashboardBundle> {
  bundle.tasks = bundle.tasks.map((t) => ({
    ...t,
    requiresScreenshot: Boolean(t.requiresScreenshot),
    requiresReflection: Boolean(t.requiresReflection),
    verificationStatus: evaluateTaskVerification(
      t,
      bundle.studySessions,
      bundle.exerciseSessions,
      bundle.evidence,
      bundle.focusSessions
    ).status,
  }));
  cachedBundle = bundle;
  await setPref(MOBILE_DB_KEY, JSON.stringify(bundle));
  return bundle;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export async function handleLocalMobileRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};
  const bundle = await readBundle();
  const nowIso = new Date().toISOString();
  const todayStr = toDateKey(new Date());

  // AI endpoints require remote server
  if (url.startsWith('/api/ai/')) {
    throw new Error(
      'FOCUS AI requires a connected FOCUSLOCK server URL in Settings -> Mobile Server Sync and an active internet connection.'
    );
  }

  if (url === '/api/dashboard' || url === '/api/export') {
    return structuredClone(bundle) as T;
  }

  if (url === '/api/account' && method === 'DELETE') {
    const fresh = createInitialMobileBundle();
    await writeBundle(fresh);
    return { ok: true } as T;
  }

  if (url === '/api/settings' && method === 'PATCH') {
    bundle.settings = {
      ...bundle.settings,
      ...(body as Partial<UserSettings>),
      notifications: {
        ...bundle.settings.notifications,
        ...((body.notifications as Partial<UserSettings['notifications']>) || {}),
      },
    };
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      bundle.user.displayName = body.displayName.trim();
      bundle.settings.displayName = body.displayName.trim();
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/timer') {
    if (method === 'PUT') {
      bundle.activeTimer = body as unknown as ActiveTimerState;
      await writeBundle(bundle);
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      bundle.activeTimer = null;
      await writeBundle(bundle);
      return { ok: true } as T;
    }
  }

  if (url === '/api/tasks' && method === 'POST') {
    const verificationType = (body.verificationType as Task['verificationType']) || 'manual';
    const requiresPhoto =
      body.requiresPhoto !== undefined ? Boolean(body.requiresPhoto) : verificationType === 'photo';
    const requiresScreenshot =
      body.requiresScreenshot !== undefined
        ? Boolean(body.requiresScreenshot)
        : verificationType === 'screenshot';
    const requiresTimer =
      body.requiresTimer !== undefined
        ? Boolean(body.requiresTimer)
        : verificationType === 'study_timer' || verificationType === 'exercise_timer';
    const requiresReflection =
      body.requiresReflection !== undefined
        ? Boolean(body.requiresReflection)
        : verificationType === 'reflection';

    const newTask: Task = {
      id: makeId('task'),
      userId: bundle.user.id,
      title: String(body.title || 'Untitled Mission').trim(),
      description: String(body.description || ''),
      category: String(body.category || 'Studying'),
      priority: (body.priority as Task['priority']) || 'medium',
      deadline: (body.deadline as string | null) ?? null,
      scheduledDate: String(body.scheduledDate || todayStr),
      startTime: (body.startTime as string | null) ?? null,
      estimatedMinutes: Number(body.estimatedMinutes || 30),
      recurrence: (body.recurrence as Task['recurrence']) || 'none',
      notes: String(body.notes || ''),
      subtasks: Array.isArray(body.subtasks) ? (body.subtasks as TaskSubtask[]) : [],
      verificationType,
      requiresPhoto,
      requiresScreenshot,
      requiresTimer,
      requiredTimerMinutes: requiresTimer ? Math.max(1, Number(body.requiredTimerMinutes || 25)) : 0,
      requiresReflection,
      verificationStatus: 'not_started',
      isRequired: body.isRequired !== false,
      requireForFocusUnlock: Boolean(body.requireForFocusUnlock),
      state: (body.state as Task['state']) || 'not_started',
      weight: Number(body.weight || 1),
      sortOrder: bundle.tasks.length + 1,
      subjectId: (body.subjectId as string | null) ?? null,
      chapterId: (body.chapterId as string | null) ?? null,
      reflectionText: String(body.reflectionText || ''),
      completedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    bundle.tasks.push(newTask);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: newTask.id } as T;
  }

  if (url === '/api/tasks/reorder' && method === 'POST') {
    const orderedIds = Array.isArray(body.orderedIds) ? (body.orderedIds as string[]) : [];
    orderedIds.forEach((id, idx) => {
      const t = bundle.tasks.find((item) => item.id === id);
      if (t) t.sortOrder = idx + 1;
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/tasks/') && url.endsWith('/duplicate') && method === 'POST') {
    const taskId = url.replace('/api/tasks/', '').replace('/duplicate', '');
    const current = bundle.tasks.find((t) => t.id === taskId);
    if (!current) throw new Error('Task not found.');
    const copy: Task = {
      ...structuredClone(current),
      id: makeId('task'),
      title: `${current.title} (Copy)`,
      state: 'not_started',
      verificationStatus: 'not_started',
      reflectionText: '',
      completedAt: null,
      subtasks: (current.subtasks || []).map((s) => ({ ...s, id: makeId('st'), completed: false })),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    bundle.tasks.push(copy);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: copy.id } as T;
  }

  if (url.startsWith('/api/tasks/')) {
    const taskId = url.replace('/api/tasks/', '');
    const idx = bundle.tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) throw new Error('Task not found.');
    if (method === 'DELETE') {
      bundle.tasks.splice(idx, 1);
      await writeBundle(bundle);
      return { bundle: structuredClone(bundle) } as T;
    }
    if (method === 'PATCH') {
      const current = bundle.tasks[idx];
      const nextState = (body.state as Task['state']) || current.state;
      const candidate: Task = {
        ...current,
        ...(body as Partial<Task>),
        state: nextState,
      };
      if (nextState === 'completed') {
        const ver = evaluateTaskVerification(
          candidate,
          bundle.studySessions,
          bundle.exerciseSessions,
          bundle.evidence,
          bundle.focusSessions
        );
        if (!ver.allSatisfied) {
          throw new Error(`Cannot mark completed yet: ${ver.missingRequirements.join(', ')}.`);
        }
      }
      bundle.tasks[idx] = {
        ...candidate,
        completedAt:
          nextState === 'completed'
            ? current.completedAt || nowIso
            : nextState !== current.state
              ? null
              : current.completedAt,
        updatedAt: nowIso,
      };
      await writeBundle(bundle);
      return { bundle: structuredClone(bundle) } as T;
    }
  }

  if (url === '/api/evidence' && method === 'POST') {
    const dataUrl = String(body.dataUrl || '');
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
    const mimeType = match ? match[1].toLowerCase() : 'image/jpeg';
    if (!isSupportedEvidenceMime(mimeType)) {
      throw new Error('Unsupported image format. Allowed formats: JPG, JPEG, PNG, WebP.');
    }

    const ev: EvidenceFile = {
      id: makeId('ev'),
      userId: bundle.user.id,
      taskId: (body.taskId as string | null) ?? null,
      habitId: (body.habitId as string | null) ?? null,
      fileUrl: dataUrl,
      mimeType,
      fileName: String(body.fileName || 'proof.jpg'),
      kind: body.kind === 'screenshot' ? 'screenshot' : 'photo',
      uploadStatus: 'uploaded',
      aiAnalysis: null,
      createdAt: nowIso,
    };
    bundle.evidence.unshift(ev);
    if (ev.taskId) {
      const t = bundle.tasks.find((item) => item.id === ev.taskId);
      if (t) {
        const ver = evaluateTaskVerification(
          t,
          bundle.studySessions,
          bundle.exerciseSessions,
          bundle.evidence,
          bundle.focusSessions
        );
        if (body.markComplete && ver.allSatisfied) {
          t.state = 'completed';
          t.completedAt = nowIso;
          t.updatedAt = nowIso;
        } else if (t.state === 'not_started') {
          t.state = 'in_progress';
          t.updatedAt = nowIso;
        }
      }
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: ev.id } as T;
  }

  if (url.startsWith('/api/evidence/') && method === 'DELETE') {
    const id = url.replace('/api/evidence/', '');
    bundle.evidence = bundle.evidence.filter((e) => e.id !== id);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/study/sessions' && method === 'POST') {
    const key = String(body.clientSessionKey || makeId('skey'));
    const existing = bundle.studySessions.find((s) => s.clientSessionKey === key);
    if (existing) {
      return { bundle: structuredClone(bundle), duplicatePrevented: true } as T;
    }
    const startedAt = String(body.startedAt || nowIso);
    const session: StudySession = {
      id: makeId('ss'),
      userId: bundle.user.id,
      subjectId: (body.subjectId as string | null) ?? null,
      subjectName: String(body.subjectName || 'General Study'),
      chapterId: (body.chapterId as string | null) ?? null,
      chapterTitle: String(body.chapterTitle || ''),
      topicId: (body.topicId as string | null) ?? null,
      topicTitle: String(body.topicTitle || ''),
      taskId: (body.taskId as string | null) ?? null,
      taskTitle: String(body.taskTitle || ''),
      durationSeconds: Number(body.durationSeconds || 0),
      pausedDurationSeconds: Number(body.pausedDurationSeconds || 0),
      sessionStatus: body.sessionStatus === 'cancelled' ? 'cancelled' : 'completed',
      date: String(body.date || startedAt.slice(0, 10) || todayStr),
      startedAt,
      endedAt: String(body.endedAt || nowIso),
      journalStudied: String(body.journalStudied || ''),
      journalCompletedChapter: String(body.journalCompletedChapter || ''),
      journalLearned: String(body.journalLearned || ''),
      journalNeedsRevision: String(body.journalNeedsRevision || ''),
      clientSessionKey: key,
    };
    bundle.studySessions.unshift(session);
    if (session.taskId && session.sessionStatus === 'completed') {
      const t = bundle.tasks.find((item) => item.id === session.taskId);
      if (t && t.state !== 'completed') {
        const ver = evaluateTaskVerification(
          t,
          bundle.studySessions,
          bundle.exerciseSessions,
          bundle.evidence,
          bundle.focusSessions
        );
        if (body.completeTask && ver.allSatisfied) {
          t.state = 'completed';
          t.completedAt = nowIso;
          t.updatedAt = nowIso;
        } else if (t.state === 'not_started') {
          t.state = 'in_progress';
          t.updatedAt = nowIso;
        }
      }
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: session.id } as T;
  }

  if (url === '/api/study/subjects' && method === 'POST') {
    bundle.subjects.push({
      id: makeId('sub'),
      userId: bundle.user.id,
      name: String(body.name || 'New Subject'),
      color: String(body.color || '#6366F1'),
      chapters: [],
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/study/chapters' && method === 'POST') {
    const sub = bundle.subjects.find((s) => s.id === body.subjectId);
    if (sub) {
      sub.chapters.push({
        id: makeId('ch'),
        subjectId: sub.id,
        title: String(body.title || 'New Chapter'),
        notes: String(body.notes || ''),
        topics: [],
      });
      await writeBundle(bundle);
    }
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/study/topics' && method === 'POST') {
    for (const sub of bundle.subjects) {
      const ch = sub.chapters.find((c) => c.id === body.chapterId);
      if (ch) {
        ch.topics.push({
          id: makeId('top'),
          chapterId: ch.id,
          title: String(body.title || 'New Topic'),
          status: 'not_started',
          nextRevisionDate: todayStr,
          revisionIntervalDays: 1,
        });
        break;
      }
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/study/topics/') && method === 'PATCH') {
    const topicId = url.replace('/api/study/topics/', '');
    for (const sub of bundle.subjects) {
      for (const ch of sub.chapters) {
        const top = ch.topics.find((t) => t.id === topicId);
        if (top) {
          if (body.markRevised) {
            const nextInterval = Math.min(30, (top.revisionIntervalDays || 1) * 2);
            top.revisionIntervalDays = nextInterval;
            top.nextRevisionDate = addDays(todayStr, nextInterval);
            top.status = 'completed';
          } else if (body.status) {
            top.status = body.status as StudyTopic['status'];
          }
        }
      }
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/study/exams' && method === 'POST') {
    bundle.exams.push({
      id: makeId('ex'),
      userId: bundle.user.id,
      name: String(body.name || 'Exam'),
      subjectId: String(body.subjectId || ''),
      subjectName: String(body.subjectName || ''),
      examDate: String(body.examDate || addDays(todayStr, 14)),
      syllabusSummary: String(body.syllabusSummary || ''),
      priority: (body.priority as Exam['priority']) || 'high',
      prepStatus: 'in_progress',
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/study/exams/') && method === 'PATCH') {
    const id = url.replace('/api/study/exams/', '');
    const ex = bundle.exams.find((e) => e.id === id);
    if (ex) Object.assign(ex, body as Partial<Exam>);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/study/exams/') && method === 'DELETE') {
    const id = url.replace('/api/study/exams/', '');
    bundle.exams = bundle.exams.filter((e) => e.id !== id);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/study/homework' && method === 'POST') {
    bundle.homework.push({
      id: makeId('hw'),
      userId: bundle.user.id,
      title: String(body.title || 'Assignment'),
      subjectName: String(body.subjectName || 'General'),
      dueDate: String(body.dueDate || addDays(todayStr, 3)),
      completed: false,
      submitted: false,
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/study/homework/') && method === 'PATCH') {
    const id = url.replace('/api/study/homework/', '');
    const hw = bundle.homework.find((h) => h.id === id);
    if (hw) Object.assign(hw, body as Partial<HomeworkItem>);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/exercise/sessions' && method === 'POST') {
    const key = String(body.clientSessionKey || makeId('exkey'));
    const existing = bundle.exerciseSessions.find((s) => s.clientSessionKey === key);
    if (existing) return { bundle: structuredClone(bundle), duplicatePrevented: true } as T;

    const startedAt = String(body.startedAt || nowIso);
    const session: ExerciseSession = {
      id: makeId('ex'),
      userId: bundle.user.id,
      taskId: (body.taskId as string | null) ?? null,
      taskTitle: String(body.taskTitle || ''),
      category: String(body.category || 'Walking'),
      durationSeconds: Number(body.durationSeconds || 0),
      pausedDurationSeconds: Number(body.pausedDurationSeconds || 0),
      sessionStatus: body.sessionStatus === 'cancelled' ? 'cancelled' : 'completed',
      date: String(body.date || startedAt.slice(0, 10) || todayStr),
      startedAt,
      endedAt: String(body.endedAt || nowIso),
      notes: String(body.notes || ''),
      intensity: (body.intensity as ExerciseSession['intensity']) || 'moderate',
      clientSessionKey: key,
    };
    bundle.exerciseSessions.unshift(session);
    if (session.taskId && session.sessionStatus === 'completed') {
      const t = bundle.tasks.find((item) => item.id === session.taskId);
      if (t && t.state !== 'completed') {
        const ver = evaluateTaskVerification(
          t,
          bundle.studySessions,
          bundle.exerciseSessions,
          bundle.evidence,
          bundle.focusSessions
        );
        if (body.completeTask && ver.allSatisfied) {
          t.state = 'completed';
          t.completedAt = nowIso;
          t.updatedAt = nowIso;
        } else if (t.state === 'not_started') {
          t.state = 'in_progress';
          t.updatedAt = nowIso;
        }
      }
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: session.id } as T;
  }

  if (url.startsWith('/api/exercise/sessions/') && method === 'DELETE') {
    const id = url.replace('/api/exercise/sessions/', '');
    bundle.exerciseSessions = bundle.exerciseSessions.filter((e) => e.id !== id);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/habits' && method === 'POST') {
    bundle.habits.push({
      id: makeId('hab'),
      userId: bundle.user.id,
      name: String(body.name || 'New Habit'),
      description: String(body.description || ''),
      category: String(body.category || 'Discipline'),
      recurrence: (body.recurrence as Habit['recurrence']) || 'daily',
      weekdays: Array.isArray(body.weekdays) ? (body.weekdays as number[]) : [0, 1, 2, 3, 4, 5, 6],
      verificationType: (body.verificationType as Habit['verificationType']) || 'manual',
      targetPerWeek: Number(body.targetPerWeek || 7),
      startDate: (body.startDate as string | null) ?? null,
      endDate: (body.endDate as string | null) ?? null,
      reminderTime: (body.reminderTime as string | null) ?? null,
      createdAt: nowIso,
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/habits/') && method === 'PATCH') {
    const habitId = url.replace('/api/habits/', '');
    const h = bundle.habits.find((item) => item.id === habitId);
    if (h) Object.assign(h, body as Partial<Habit>);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.endsWith('/toggle') && url.startsWith('/api/habits/') && method === 'POST') {
    const habitId = url.replace('/api/habits/', '').replace('/toggle', '');
    const date = String(body.date || todayStr);
    const idx = bundle.habitLogs.findIndex((l) => l.habitId === habitId && l.date === date);
    if (idx >= 0) {
      bundle.habitLogs[idx].completed = !bundle.habitLogs[idx].completed;
    } else {
      bundle.habitLogs.push({
        id: makeId('hl'),
        habitId,
        userId: bundle.user.id,
        date,
        completed: true,
        note: String(body.note || ''),
      });
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/habits/') && method === 'DELETE') {
    const id = url.replace('/api/habits/', '');
    bundle.habits = bundle.habits.filter((h) => h.id !== id);
    bundle.habitLogs = bundle.habitLogs.filter((l) => l.habitId !== id);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/goals/weekly' && method === 'POST') {
    bundle.weeklyGoals.push({
      id: makeId('wg'),
      userId: bundle.user.id,
      title: String(body.title || 'Weekly Target'),
      metricType: (body.metricType as WeeklyGoal['metricType']) || 'custom',
      targetHours: Number(body.targetHours || 5),
      categoryFilter: null,
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/goals/weekly/') && method === 'DELETE') {
    const id = url.replace('/api/goals/weekly/', '');
    bundle.weeklyGoals = bundle.weeklyGoals.filter((g) => g.id !== id);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/goals/personal' && method === 'POST') {
    bundle.goals.push({
      id: makeId('pg'),
      userId: bundle.user.id,
      title: String(body.title || 'Goal'),
      horizon: (body.horizon as PersonalGoal['horizon']) || 'monthly',
      category: String(body.category || 'Personal'),
      targetDate: String(body.targetDate || addDays(todayStr, 30)),
      progressPct: 0,
      milestones: Array.isArray(body.milestones)
        ? (body.milestones as PersonalGoal['milestones'])
        : [],
      completed: false,
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/goals/personal/')) {
    const id = url.replace('/api/goals/personal/', '');
    if (method === 'DELETE') {
      bundle.goals = bundle.goals.filter((g) => g.id !== id);
    } else if (method === 'PATCH') {
      const g = bundle.goals.find((item) => item.id === id);
      if (g) Object.assign(g, body as Partial<PersonalGoal>);
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/challenges' && method === 'POST') {
    bundle.challenges.push({
      id: makeId('ch'),
      userId: bundle.user.id,
      title: String(body.title || '30-Day Challenge'),
      durationDays: Number(body.durationDays || 30),
      startDate: todayStr,
      completedDays: [],
      category: String(body.category || 'Discipline'),
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/challenges/') && url.endsWith('/toggle-day') && method === 'POST') {
    const id = url.replace('/api/challenges/', '').replace('/toggle-day', '');
    const ch = bundle.challenges.find((c) => c.id === id);
    const date = String(body.date || todayStr);
    if (ch) {
      if (ch.completedDays.includes(date)) {
        ch.completedDays = ch.completedDays.filter((d) => d !== date);
      } else {
        ch.completedDays.push(date);
      }
    }
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/life' && method === 'POST') {
    bundle.lifeEntries.unshift({
      id: makeId('life'),
      userId: bundle.user.id,
      categoryGroup: String(body.categoryGroup || 'Learning'),
      title: String(body.title || 'Milestone'),
      notes: String(body.notes || ''),
      durationMinutes: Number(body.durationMinutes || 30),
      date: String(body.date || todayStr),
      isMilestone: Boolean(body.isMilestone),
    });
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url.startsWith('/api/life/') && method === 'DELETE') {
    const id = url.replace('/api/life/', '');
    bundle.lifeEntries = bundle.lifeEntries.filter((e) => e.id !== id);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/focus-lock' && method === 'PATCH') {
    bundle.focusLock = {
      ...bundle.focusLock,
      ...(body as Partial<DashboardBundle['focusLock']>),
    };
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/focus-lock/emergency-unlock' && method === 'POST') {
    const reason = String(body.reason || '').trim();
    if (reason.length < 5) {
      throw new Error('Provide a brief reason (5+ characters) for emergency override.');
    }
    bundle.focusLock.lastEmergencyUnlockAt = nowIso;
    bundle.focusLock.lastEmergencyReason = reason;
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/journal' && method === 'POST') {
    const entry: JournalEntry = {
      id: makeId('je'),
      userId: bundle.user.id,
      title: String(body.title || 'Daily Reflection'),
      date: String(body.date || todayStr),
      content: String(body.content || ''),
      mood: (body.mood as JournalEntry['mood']) || 'focused',
      tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    bundle.journalEntries = [entry, ...(bundle.journalEntries || [])];
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: entry.id } as T;
  }

  if (url.startsWith('/api/journal/')) {
    const id = url.replace('/api/journal/', '');
    const list = bundle.journalEntries || [];
    if (method === 'PATCH') {
      const target = list.find((j) => j.id === id);
      if (target) {
        Object.assign(target, body as Partial<JournalEntry>, { updatedAt: nowIso });
      }
      await writeBundle(bundle);
      return { bundle: structuredClone(bundle) } as T;
    }
    if (method === 'DELETE') {
      bundle.journalEntries = list.filter((j) => j.id !== id);
      await writeBundle(bundle);
      return { bundle: structuredClone(bundle) } as T;
    }
  }

  if (url === '/api/calendar-events' && method === 'POST') {
    const ev: CalendarEvent = {
      id: makeId('ce'),
      userId: bundle.user.id,
      title: String(body.title || 'Event'),
      date: String(body.date || todayStr),
      startTime: String(body.startTime || '09:00'),
      endTime: String(body.endTime || '10:00'),
      category: String(body.category || 'Personal'),
      recurring: (body.recurring as CalendarEvent['recurring']) || 'none',
      notes: String(body.notes || ''),
      createdAt: nowIso,
    };
    bundle.calendarEvents = [...(bundle.calendarEvents || []), ev];
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: ev.id } as T;
  }

  if (url.startsWith('/api/calendar-events/') && method === 'DELETE') {
    const id = url.replace('/api/calendar-events/', '');
    bundle.calendarEvents = (bundle.calendarEvents || []).filter((c) => c.id !== id);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/distractions' && method === 'POST') {
    const entry: DistractionEntry = {
      id: makeId('dis'),
      userId: bundle.user.id,
      appName: String(body.appName || 'YouTube'),
      category: String(body.category || 'Social Media'),
      notes: String(body.notes || ''),
      date: todayStr,
      minutesSpent: Number(body.minutesSpent || 0),
      dailyLimitMinutes: Number(body.dailyLimitMinutes || 30),
      focusInterruptions: Number(body.focusInterruptions || 0),
    };
    bundle.distractions.unshift(entry);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle) } as T;
  }

  if (url === '/api/focus/sessions' && method === 'POST') {
    const key = String(body.clientSessionKey || makeId('fkey'));
    const existing = bundle.focusSessions.find((s) => s.clientSessionKey === key);
    if (existing) return { bundle: structuredClone(bundle), duplicatePrevented: true } as T;

    const session: FocusSession = {
      id: makeId('fs'),
      userId: bundle.user.id,
      mode: (body.mode as FocusSession['mode']) || '25/5',
      focusMinutes: Number(body.focusMinutes || 25),
      breakMinutes: Number(body.breakMinutes || 5),
      actualFocusSeconds: Number(body.actualFocusSeconds || 0),
      date: todayStr,
      startedAt: String(body.startedAt || nowIso),
      endedAt: String(body.endedAt || nowIso),
      label: String(body.label || 'Deep Work Block'),
      clientSessionKey: key,
    };
    bundle.focusSessions.unshift(session);
    await writeBundle(bundle);
    return { bundle: structuredClone(bundle), id: session.id } as T;
  }

  if (url.startsWith('/api/auth/')) {
    throw new Error(
      'Multi-user cloud accounts require connecting a remote FOCUSLOCK server URL in Settings -> Mobile Server Sync. On-device storage is active locally.'
    );
  }

  throw new Error(`Unsupported offline route: ${method} ${url}`);
}
