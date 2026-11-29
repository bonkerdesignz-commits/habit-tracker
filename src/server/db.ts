import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ActiveTimerState,
  CalendarEvent,
  Challenge,
  DashboardBundle,
  DistractionEntry,
  EvidenceFile,
  Exam,
  ExerciseSession,
  FocusLockConfig,
  FocusSession,
  Habit,
  HabitLog,
  HomeworkItem,
  JournalEntry,
  LifeEntry,
  PersonalGoal,
  StudyChapter,
  StudySession,
  StudySubject,
  StudyTopic,
  Task,
  TaskSubtask,
  UserSettings,
  WeeklyGoal,
} from '../types/focuslock.ts';
import { addDays, evaluateTaskVerification, toDateKey } from '../utils/logic.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'focuslock.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    recovery_code_hash TEXT,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL,
    theme TEXT NOT NULL DEFAULT 'dark',
    accent_color TEXT NOT NULL DEFAULT '#3B82F6',
    first_day_of_week TEXT NOT NULL DEFAULT 'monday',
    default_study_minutes INTEGER NOT NULL DEFAULT 30,
    default_pomodoro_focus INTEGER NOT NULL DEFAULT 25,
    default_pomodoro_break INTEGER NOT NULL DEFAULT 5,
    daily_availability_start TEXT NOT NULL DEFAULT '08:00',
    daily_availability_end TEXT NOT NULL DEFAULT '21:30',
    notifications_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Studying',
    priority TEXT NOT NULL DEFAULT 'medium',
    deadline TEXT,
    scheduled_date TEXT NOT NULL,
    start_time TEXT,
    estimated_minutes INTEGER NOT NULL DEFAULT 30,
    recurrence TEXT NOT NULL DEFAULT 'none',
    notes TEXT NOT NULL DEFAULT '',
    verification_type TEXT NOT NULL DEFAULT 'manual',
    requires_photo INTEGER NOT NULL DEFAULT 0,
    requires_timer INTEGER NOT NULL DEFAULT 0,
    required_timer_minutes INTEGER NOT NULL DEFAULT 0,
    is_required INTEGER NOT NULL DEFAULT 1,
    require_for_focus_unlock INTEGER NOT NULL DEFAULT 1,
    state TEXT NOT NULL DEFAULT 'not_started',
    weight INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    subject_id TEXT,
    chapter_id TEXT,
    reflection_text TEXT NOT NULL DEFAULT '',
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS study_subjects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#6366F1'
  );

  CREATE TABLE IF NOT EXISTS study_chapters (
    id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL REFERENCES study_subjects(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS study_topics (
    id TEXT PRIMARY KEY,
    chapter_id TEXT NOT NULL REFERENCES study_chapters(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'not_started',
    next_revision_date TEXT,
    revision_interval_days INTEGER NOT NULL DEFAULT 3
  );

  CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    subject_id TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    exam_date TEXT NOT NULL,
    syllabus_summary TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL DEFAULT 'high',
    prep_status TEXT NOT NULL DEFAULT 'in_progress'
  );

  CREATE TABLE IF NOT EXISTS homework (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    subject_name TEXT NOT NULL,
    due_date TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    submitted INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS study_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id TEXT,
    subject_name TEXT NOT NULL DEFAULT '',
    chapter_id TEXT,
    chapter_title TEXT NOT NULL DEFAULT '',
    task_id TEXT,
    task_title TEXT NOT NULL DEFAULT '',
    duration_seconds INTEGER NOT NULL,
    date TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    journal_studied TEXT NOT NULL DEFAULT '',
    journal_completed_chapter TEXT NOT NULL DEFAULT '',
    journal_learned TEXT NOT NULL DEFAULT '',
    journal_needs_revision TEXT NOT NULL DEFAULT '',
    client_session_key TEXT NOT NULL,
    UNIQUE(user_id, client_session_key)
  );

  CREATE TABLE IF NOT EXISTS exercise_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL,
    date TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    intensity TEXT NOT NULL DEFAULT 'moderate',
    client_session_key TEXT NOT NULL,
    UNIQUE(user_id, client_session_key)
  );

  CREATE TABLE IF NOT EXISTS focus_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mode TEXT NOT NULL DEFAULT '25/5',
    focus_minutes INTEGER NOT NULL DEFAULT 25,
    break_minutes INTEGER NOT NULL DEFAULT 5,
    actual_focus_seconds INTEGER NOT NULL,
    date TEXT NOT NULL,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    client_session_key TEXT NOT NULL,
    UNIQUE(user_id, client_session_key)
  );

  CREATE TABLE IF NOT EXISTS habits (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Personal',
    recurrence TEXT NOT NULL DEFAULT 'daily',
    weekdays_json TEXT NOT NULL DEFAULT '[0,1,2,3,4,5,6]',
    verification_type TEXT NOT NULL DEFAULT 'manual',
    target_per_week INTEGER NOT NULL DEFAULT 7,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS habit_logs (
    id TEXT PRIMARY KEY,
    habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 1,
    note TEXT NOT NULL DEFAULT '',
    UNIQUE(habit_id, date)
  );

  CREATE TABLE IF NOT EXISTS weekly_goals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    metric_type TEXT NOT NULL,
    target_hours REAL NOT NULL,
    category_filter TEXT
  );

  CREATE TABLE IF NOT EXISTS personal_goals (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    horizon TEXT NOT NULL DEFAULT 'monthly',
    category TEXT NOT NULL DEFAULT 'Learning',
    target_date TEXT NOT NULL,
    progress_pct INTEGER NOT NULL DEFAULT 0,
    milestones_json TEXT NOT NULL DEFAULT '[]',
    completed INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS challenges (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    duration_days INTEGER NOT NULL DEFAULT 30,
    start_date TEXT NOT NULL,
    completed_days_json TEXT NOT NULL DEFAULT '[]',
    category TEXT NOT NULL DEFAULT 'Discipline'
  );

  CREATE TABLE IF NOT EXISTS life_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category_group TEXT NOT NULL,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    duration_minutes INTEGER NOT NULL DEFAULT 0,
    date TEXT NOT NULL,
    is_milestone INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS evidence_files (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    task_id TEXT,
    habit_id TEXT,
    file_url TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_name TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'photo',
    ai_analysis TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS focus_lock_configs (
    id TEXT PRIMARY KEY,
    user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    mode TEXT NOT NULL DEFAULT 'daily',
    schedule_start TEXT NOT NULL DEFAULT '07:00',
    schedule_end TEXT NOT NULL DEFAULT '22:00',
    blocked_apps_json TEXT NOT NULL DEFAULT '["Instagram","YouTube","TikTok","Reddit","Snapchat"]',
    essential_apps_json TEXT NOT NULL DEFAULT '["Phone","Messages","Maps","Camera","Calculator"]',
    break_minutes_allowed INTEGER NOT NULL DEFAULT 10,
    emergency_cooldown_minutes INTEGER NOT NULL DEFAULT 60,
    last_emergency_unlock_at TEXT,
    last_emergency_reason TEXT
  );

  CREATE TABLE IF NOT EXISTS distraction_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    app_name TEXT NOT NULL,
    date TEXT NOT NULL,
    minutes_spent INTEGER NOT NULL DEFAULT 0,
    daily_limit_minutes INTEGER NOT NULL DEFAULT 30,
    focus_interruptions INTEGER NOT NULL DEFAULT 0,
    UNIQUE(user_id, app_name, date)
  );

  CREATE TABLE IF NOT EXISTS ai_plans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    prompt TEXT NOT NULL,
    response_text TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS active_timers (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    current_task_id TEXT,
    timer_type TEXT NOT NULL,
    start_timestamp INTEGER NOT NULL,
    paused_timestamp INTEGER,
    accumulated_active_duration INTEGER NOT NULL DEFAULT 0,
    accumulated_paused_duration INTEGER NOT NULL DEFAULT 0,
    target_duration INTEGER NOT NULL DEFAULT 1500,
    current_status TEXT NOT NULL DEFAULT 'running',
    payload_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    mood TEXT NOT NULL DEFAULT 'focused',
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS calendar_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Personal',
    recurring TEXT NOT NULL DEFAULT 'none',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
`);

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('tasks', 'requires_screenshot', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('tasks', 'requires_reflection', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('tasks', 'subtasks_json', "TEXT NOT NULL DEFAULT '[]'");
ensureColumn('study_sessions', 'topic_id', 'TEXT');
ensureColumn('study_sessions', 'topic_title', "TEXT NOT NULL DEFAULT ''");
ensureColumn('study_sessions', 'paused_duration_seconds', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('study_sessions', 'session_status', "TEXT NOT NULL DEFAULT 'completed'");
ensureColumn('exercise_sessions', 'task_id', 'TEXT');
ensureColumn('exercise_sessions', 'task_title', "TEXT NOT NULL DEFAULT ''");
ensureColumn('exercise_sessions', 'paused_duration_seconds', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('exercise_sessions', 'session_status', "TEXT NOT NULL DEFAULT 'completed'");
ensureColumn('focus_sessions', 'task_id', 'TEXT');
ensureColumn('focus_sessions', 'paused_duration_seconds', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('evidence_files', 'upload_status', "TEXT NOT NULL DEFAULT 'uploaded'");
ensureColumn('habits', 'description', "TEXT NOT NULL DEFAULT ''");
ensureColumn('habits', 'start_date', 'TEXT');
ensureColumn('habits', 'end_date', 'TEXT');
ensureColumn('habits', 'reminder_time', 'TEXT');
ensureColumn('distraction_entries', 'category', "TEXT NOT NULL DEFAULT 'Social Media'");
ensureColumn('distraction_entries', 'notes', "TEXT NOT NULL DEFAULT ''");
ensureColumn('user_settings', 'profile_picture_url', 'TEXT');
ensureColumn('user_settings', 'timezone', "TEXT NOT NULL DEFAULT 'UTC'");
ensureColumn('user_settings', 'weekly_study_target_hours', 'REAL NOT NULL DEFAULT 15');
ensureColumn('user_settings', 'weekly_exercise_target_hours', 'REAL NOT NULL DEFAULT 4.5');
ensureColumn('user_settings', 'quiet_hours_start', "TEXT NOT NULL DEFAULT '22:30'");
ensureColumn('user_settings', 'quiet_hours_end', "TEXT NOT NULL DEFAULT '07:00'");

export const DEFAULT_DEMO_USER_ID = 'demo-workspace';

export function defaultNotificationsJson(): string {
  return JSON.stringify({
    upcomingTasks: true,
    studyReminders: true,
    exerciseReminders: true,
    habitReminders: true,
    revisionReminders: true,
    examCountdowns: true,
    missedTasks: true,
    focusSessions: true,
  });
}

export function ensureDemoWorkspace(): void {
  const existing = db
    .prepare('SELECT id FROM users WHERE id = ?')
    .get(DEFAULT_DEMO_USER_ID) as { id: string } | undefined;
  if (existing) return;

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync('focuslock-demo-workspace', salt, 64).toString('hex');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, email, display_name, password_hash, password_salt, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`
  ).run(DEFAULT_DEMO_USER_ID, 'workspace@focuslock.app', 'Alex Rivera', hash, salt, now);

  seedWorkspaceForUser(DEFAULT_DEMO_USER_ID, 'Alex Rivera', 'workspace@focuslock.app');
}

export function seedWorkspaceForUser(
  userId: string,
  displayName: string,
  email: string
): void {
  const todayStr = toDateKey(new Date());
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT OR IGNORE INTO user_settings
      (user_id, display_name, email, theme, accent_color, first_day_of_week,
       default_study_minutes, default_pomodoro_focus, default_pomodoro_break,
       daily_availability_start, daily_availability_end, notifications_json)
     VALUES (?, ?, ?, 'dark', '#3B82F6', 'monday', 30, 25, 5, '08:00', '21:30', ?)`
  ).run(userId, displayName, email, defaultNotificationsJson());

  db.prepare(
    `INSERT OR IGNORE INTO focus_lock_configs
      (id, user_id, is_enabled, mode, schedule_start, schedule_end, blocked_apps_json, essential_apps_json)
     VALUES (?, ?, 1, 'daily', '07:00', '22:00', ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    JSON.stringify(['Instagram', 'YouTube', 'TikTok', 'Reddit', 'Snapchat']),
    JSON.stringify(['Phone', 'Messages', 'Maps', 'Camera', 'Calculator'])
  );

  // Only seed rich sample workspace for the default workspace or newly initialized demo
  if (userId !== DEFAULT_DEMO_USER_ID) {
    // New registered accounts start clean with sensible default weekly goals
    const defaultGoals = [
      { title: 'Weekly Study Target', metric: 'study', target: 15 },
      { title: 'Weekly Exercise Target', metric: 'exercise', target: 4 },
    ];
    for (const g of defaultGoals) {
      db.prepare(
        `INSERT INTO weekly_goals (id, user_id, title, metric_type, target_hours, category_filter)
         VALUES (?, ?, ?, ?, ?, NULL)`
      ).run(crypto.randomUUID(), userId, g.title, g.metric, g.target);
    }
    return;
  }

  // Subjects & Chapters & Topics
  const mathId = 'sub-math';
  const csId = 'sub-cs';
  const langId = 'sub-lang';
  const bioId = 'sub-bio';

  const subjects = [
    { id: mathId, name: 'Mathematics', color: '#6366F1' },
    { id: csId, name: 'Computer Science', color: '#3B82F6' },
    { id: langId, name: 'Language Learning', color: '#0EA5E9' },
    { id: bioId, name: 'Biology & Science', color: '#14B8A6' },
  ];
  for (const s of subjects) {
    db.prepare(
      `INSERT OR IGNORE INTO study_subjects (id, user_id, name, color) VALUES (?, ?, ?, ?)`
    ).run(s.id, userId, s.name, s.color);
  }

  const chMath1 = 'ch-math-1';
  const chCs1 = 'ch-cs-1';
  const chBio1 = 'ch-bio-1';
  const chLang1 = 'ch-lang-1';

  const chapters = [
    { id: chMath1, subjectId: mathId, title: 'Differential Equations & Integrals', notes: 'Focus on integrating factors and second-order linear equations.' },
    { id: chCs1, subjectId: csId, title: 'Graph Algorithms & Dynamic Programming', notes: 'Review Dijkstra, Bellman-Ford, and DAG shortest paths.' },
    { id: chBio1, subjectId: bioId, title: 'Cellular Respiration & Metabolism', notes: 'ATP synthase proton gradient and Krebs cycle intermediates.' },
    { id: chLang1, subjectId: langId, title: 'B2 Conversational Grammar & Reading', notes: 'Subjunctive mood and technical article comprehension.' },
  ];
  for (const c of chapters) {
    db.prepare(
      `INSERT OR IGNORE INTO study_chapters (id, subject_id, user_id, title, notes) VALUES (?, ?, ?, ?, ?)`
    ).run(c.id, c.subjectId, userId, c.title, c.notes);
  }

  const topics = [
    { id: 'top-1', chapterId: chMath1, title: 'Separable Differential Equations', status: 'completed', rev: addDays(todayStr, 3), interval: 5 },
    { id: 'top-2', chapterId: chMath1, title: 'Laplace Transforms', status: 'needs_revision', rev: todayStr, interval: 2 },
    { id: 'top-3', chapterId: chCs1, title: 'Topological Sort & Kahn Algorithm', status: 'completed', rev: addDays(todayStr, 4), interval: 7 },
    { id: 'top-4', chapterId: chCs1, title: 'Knapsack & Memoization DP', status: 'learning', rev: addDays(todayStr, 1), interval: 3 },
    { id: 'top-5', chapterId: chBio1, title: 'Glycolysis & Pyruvate Oxidation', status: 'completed', rev: addDays(todayStr, 2), interval: 4 },
    { id: 'top-6', chapterId: chLang1, title: 'Subjunctive Clauses Practice', status: 'learning', rev: todayStr, interval: 2 },
  ];
  for (const t of topics) {
    db.prepare(
      `INSERT OR IGNORE INTO study_topics (id, chapter_id, user_id, title, status, next_revision_date, revision_interval_days)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(t.id, t.chapterId, userId, t.title, t.status, t.rev, t.interval);
  }

  // Exams & Homework
  db.prepare(
    `INSERT OR IGNORE INTO exams (id, user_id, name, subject_id, subject_name, exam_date, syllabus_summary, priority, prep_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run('ex-1', userId, 'Applied Calculus Final', mathId, 'Mathematics', addDays(todayStr, 11), 'Chapters 1-5: Integration, ODEs, Laplace Transforms', 'critical', 'in_progress');
  db.prepare(
    `INSERT OR IGNORE INTO exams (id, user_id, name, subject_id, subject_name, exam_date, syllabus_summary, priority, prep_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run('ex-2', userId, 'Algorithms Midterm', csId, 'Computer Science', addDays(todayStr, 18), 'Graphs, Shortest Paths, Dynamic Programming', 'high', 'revision');

  db.prepare(
    `INSERT OR IGNORE INTO homework (id, user_id, title, subject_name, due_date, completed, submitted)
     VALUES (?, ?, ?, ?, ?, 0, 0)`
  ).run('hw-1', userId, 'ODE Problem Set #6', 'Mathematics', addDays(todayStr, 2));
  db.prepare(
    `INSERT OR IGNORE INTO homework (id, user_id, title, subject_name, due_date, completed, submitted)
     VALUES (?, ?, ?, ?, ?, 1, 1)`
  ).run('hw-2', userId, 'DP Lab Implementation', 'Computer Science', addDays(todayStr, -1));

  // Today's Tasks (including one completed, two pending required, one optional, one overdue from yesterday for recovery testing)
  const seedTasks: Array<{
    id: string;
    title: string;
    desc: string;
    cat: string;
    prio: string;
    date: string;
    time: string | null;
    est: number;
    verif: string;
    reqPhoto: number;
    reqTimer: number;
    timerMin: number;
    isReq: number;
    unlock: number;
    state: string;
    weight: number;
    order: number;
    subId: string | null;
    chapId: string | null;
    completedAt: string | null;
  }> = [
    {
      id: 'task-1',
      title: 'Laplace Transform Practice Set',
      desc: 'Solve 12 timed problems and verify notes for Calculus Final.',
      cat: 'Studying',
      prio: 'high',
      date: todayStr,
      time: '09:00',
      est: 45,
      verif: 'study_timer',
      reqPhoto: 0,
      reqTimer: 1,
      timerMin: 25,
      isReq: 1,
      unlock: 1,
      state: 'completed',
      weight: 2,
      order: 1,
      subId: mathId,
      chapId: chMath1,
      completedAt: nowIso,
    },
    {
      id: 'task-2',
      title: 'Dynamic Programming Study Block',
      desc: 'Complete 3 graph/DP exercises and log key takeaways.',
      cat: 'Studying',
      prio: 'critical',
      date: todayStr,
      time: '11:00',
      est: 45,
      verif: 'study_timer',
      reqPhoto: 0,
      reqTimer: 1,
      timerMin: 25,
      isReq: 1,
      unlock: 1,
      state: 'not_started',
      weight: 3,
      order: 2,
      subId: csId,
      chapId: chCs1,
      completedAt: null,
    },
    {
      id: 'task-3',
      title: 'Outdoor Zone-2 Run / Conditioning',
      desc: '30 minutes steady cardio; upload post-run watch or track photo.',
      cat: 'Exercise',
      prio: 'high',
      date: todayStr,
      time: '17:00',
      est: 30,
      verif: 'photo',
      reqPhoto: 1,
      reqTimer: 0,
      timerMin: 0,
      isReq: 1,
      unlock: 1,
      state: 'not_started',
      weight: 2,
      order: 3,
      subId: null,
      chapId: null,
      completedAt: null,
    },
    {
      id: 'task-4',
      title: 'Evening Desk Reset & Chores',
      desc: 'Clear workspace and prepare tomorrow study materials.',
      cat: 'Household chores',
      prio: 'low',
      date: todayStr,
      time: '20:00',
      est: 20,
      verif: 'manual',
      reqPhoto: 0,
      reqTimer: 0,
      timerMin: 0,
      isReq: 0,
      unlock: 0,
      state: 'not_started',
      weight: 1,
      order: 4,
      subId: null,
      chapId: null,
      completedAt: null,
    },
    {
      id: 'task-5',
      title: 'Biology Krebs Cycle Flashcards',
      desc: 'Missed yesterday evening — ready for schedule repair.',
      cat: 'Homework',
      prio: 'medium',
      date: addDays(todayStr, -1),
      time: '19:30',
      est: 25,
      verif: 'manual',
      reqPhoto: 0,
      reqTimer: 0,
      timerMin: 0,
      isReq: 1,
      unlock: 0,
      state: 'overdue',
      weight: 1,
      order: 5,
      subId: bioId,
      chapId: chBio1,
      completedAt: null,
    },
  ];

  for (const t of seedTasks) {
    db.prepare(
      `INSERT OR IGNORE INTO tasks
        (id, user_id, title, description, category, priority, deadline, scheduled_date, start_time,
         estimated_minutes, recurrence, notes, verification_type, requires_photo, requires_timer,
         required_timer_minutes, is_required, require_for_focus_unlock, state, weight, sort_order,
         subject_id, chapter_id, reflection_text, completed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)`
    ).run(
      t.id,
      userId,
      t.title,
      t.desc,
      t.cat,
      t.prio,
      addDays(todayStr, 2),
      t.date,
      t.time,
      t.est,
      t.verif,
      t.reqPhoto,
      t.reqTimer,
      t.timerMin,
      t.isReq,
      t.unlock,
      t.state,
      t.weight,
      t.order,
      t.subId,
      t.chapId,
      t.completedAt,
      nowIso,
      nowIso
    );
  }

  // Real saved Study Sessions across past 14 days (for accurate Weekly Overview & Historical comparison)
  const studySeedDays = [
    { offset: 0, subId: mathId, subName: 'Mathematics', chId: chMath1, chTitle: 'Differential Equations & Integrals', mins: 55, notes: 'Completed 12 Laplace transform proofs.' },
    { offset: -1, subId: csId, subName: 'Computer Science', chId: chCs1, chTitle: 'Graph Algorithms & Dynamic Programming', mins: 90, notes: 'Implemented Dijkstra and DAG relaxation.' },
    { offset: -2, subId: bioId, subName: 'Biology & Science', chId: chBio1, chTitle: 'Cellular Respiration & Metabolism', mins: 65, notes: 'Mapped electron transport chain steps.' },
    { offset: -3, subId: mathId, subName: 'Mathematics', chId: chMath1, chTitle: 'Differential Equations & Integrals', mins: 80, notes: 'Second-order homogeneous ODEs.' },
    { offset: -4, subId: langId, subName: 'Language Learning', chId: chLang1, chTitle: 'B2 Conversational Grammar & Reading', mins: 45, notes: 'Read two short essays and practiced grammar.' },
    { offset: -5, subId: csId, subName: 'Computer Science', chId: chCs1, chTitle: 'Graph Algorithms & Dynamic Programming', mins: 110, notes: 'Solved 4 medium DP problems.' },
    { offset: -7, subId: mathId, subName: 'Mathematics', chId: chMath1, chTitle: 'Differential Equations & Integrals', mins: 70, notes: 'Integration by parts review.' },
    { offset: -8, subId: csId, subName: 'Computer Science', chId: chCs1, chTitle: 'Graph Algorithms & Dynamic Programming', mins: 75, notes: 'BFS & DFS cycle detection.' },
    { offset: -10, subId: langId, subName: 'Language Learning', chId: chLang1, chTitle: 'B2 Conversational Grammar & Reading', mins: 50, notes: 'Listening drill + vocabulary cards.' },
  ];

  studySeedDays.forEach((s, idx) => {
    const d = addDays(todayStr, s.offset);
    db.prepare(
      `INSERT OR IGNORE INTO study_sessions
        (id, user_id, subject_id, subject_name, chapter_id, chapter_title, task_id, task_title,
         duration_seconds, date, started_at, ended_at, journal_studied, journal_completed_chapter,
         journal_learned, journal_needs_revision, client_session_key)
       VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `ss-${idx + 1}`,
      userId,
      s.subId,
      s.subName,
      s.chId,
      s.chTitle,
      `${s.subName} Focus Block`,
      s.mins * 60,
      d,
      `${d}T09:00:00.000Z`,
      `${d}T10:00:00.000Z`,
      s.notes,
      s.chTitle,
      s.notes,
      'Review edge cases in 3 days',
      `seed-study-${idx + 1}`
    );
  });

  // Real saved Exercise Sessions across past 14 days
  const exerciseSeedDays = [
    { offset: -1, cat: 'Running', mins: 38, intensity: 'moderate', notes: '6.2 km steady aerobic pace' },
    { offset: -2, cat: 'Gym', mins: 50, intensity: 'vigorous', notes: 'Upper body strength + core' },
    { offset: -4, cat: 'Walking', mins: 35, intensity: 'light', notes: 'Evening recovery walk' },
    { offset: -6, cat: 'Cycling', mins: 45, intensity: 'moderate', notes: '15 km stationary bike intervals' },
    { offset: -8, cat: 'Running', mins: 32, intensity: 'moderate', notes: '5 km tempo run' },
    { offset: -10, cat: 'Stretching', mins: 25, intensity: 'light', notes: 'Mobility & hamstring flow' },
  ];

  exerciseSeedDays.forEach((e, idx) => {
    const d = addDays(todayStr, e.offset);
    db.prepare(
      `INSERT OR IGNORE INTO exercise_sessions
        (id, user_id, category, duration_seconds, date, started_at, ended_at, notes, intensity, client_session_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `es-${idx + 1}`,
      userId,
      e.cat,
      e.mins * 60,
      d,
      `${d}T17:00:00.000Z`,
      `${d}T17:45:00.000Z`,
      e.notes,
      e.intensity,
      `seed-ex-${idx + 1}`
    );
  });

  // Focus Pomodoro Sessions
  db.prepare(
    `INSERT OR IGNORE INTO focus_sessions
      (id, user_id, mode, focus_minutes, break_minutes, actual_focus_seconds, date, started_at, ended_at, label, client_session_key)
     VALUES (?, ?, '50/10', 50, 10, 3000, ?, ?, ?, 'Deep Problem Solving', 'seed-focus-1')`
  ).run('fs-1', userId, todayStr, `${todayStr}T09:00:00.000Z`, `${todayStr}T09:50:00.000Z`);

  // Habits + Logs
  const seedHabits = [
    { id: 'hab-1', name: 'Read 20 pages', cat: 'Reading', rec: 'daily', verif: 'manual', target: 7 },
    { id: 'hab-2', name: 'Exercise or Mobility', cat: 'Fitness', rec: 'weekdays', verif: 'exercise_timer', target: 5 },
    { id: 'hab-3', name: 'Practice Language 20m', cat: 'Language', rec: 'daily', verif: 'study_timer', target: 7 },
    { id: 'hab-4', name: 'Evening Journal Reflection', cat: 'Personal', rec: 'daily', verif: 'reflection', target: 7 },
  ];
  for (const h of seedHabits) {
    db.prepare(
      `INSERT OR IGNORE INTO habits (id, user_id, name, category, recurrence, weekdays_json, verification_type, target_per_week, created_at)
       VALUES (?, ?, ?, ?, ?, '[0,1,2,3,4,5,6]', ?, ?, ?)`
    ).run(h.id, userId, h.name, h.cat, h.rec, h.verif, h.target, nowIso);
  }
  for (let dOff = 1; dOff <= 6; dOff += 1) {
    const d = addDays(todayStr, -dOff);
    db.prepare(
      `INSERT OR IGNORE INTO habit_logs (id, habit_id, user_id, date, completed, note) VALUES (?, 'hab-1', ?, ?, 1, '')`
    ).run(`hl-1-${dOff}`, userId, d);
    if (dOff !== 3) {
      db.prepare(
        `INSERT OR IGNORE INTO habit_logs (id, habit_id, user_id, date, completed, note) VALUES (?, 'hab-3', ?, ?, 1, '')`
      ).run(`hl-3-${dOff}`, userId, d);
    }
    if (dOff <= 4) {
      db.prepare(
        `INSERT OR IGNORE INTO habit_logs (id, habit_id, user_id, date, completed, note) VALUES (?, 'hab-2', ?, ?, 1, '')`
      ).run(`hl-2-${dOff}`, userId, d);
    }
  }
  db.prepare(
    `INSERT OR IGNORE INTO habit_logs (id, habit_id, user_id, date, completed, note) VALUES (?, 'hab-1', ?, ?, 1, 'Read Deep Work chapter 3')`
  ).run('hl-1-today', userId, todayStr);

  // Weekly Goals
  const wGoals = [
    { id: 'wg-1', title: 'Weekly Studying', metric: 'study', target: 16 },
    { id: 'wg-2', title: 'Weekly Exercise', metric: 'exercise', target: 4.5 },
    { id: 'wg-3', title: 'Language Practice', metric: 'language', target: 3 },
  ];
  for (const g of wGoals) {
    db.prepare(
      `INSERT OR IGNORE INTO weekly_goals (id, user_id, title, metric_type, target_hours, category_filter)
       VALUES (?, ?, ?, ?, ?, NULL)`
    ).run(g.id, userId, g.title, g.metric, g.target);
  }

  // Personal Goals & Challenges
  db.prepare(
    `INSERT OR IGNORE INTO personal_goals (id, user_id, title, horizon, category, target_date, progress_pct, milestones_json, completed)
     VALUES (?, ?, ?, 'monthly', 'Learning', ?, 67, ?, 0)`
  ).run(
    'pg-1',
    userId,
    'Master Applied Calculus & Graph Algorithms',
    addDays(todayStr, 20),
    JSON.stringify([
      { id: 'm1', title: 'Complete ODE problem sets 1–5', completed: true },
      { id: 'm2', title: 'Implement 6 core graph algorithms', completed: true },
      { id: 'm3', title: 'Pass two timed mock exams >= 85%', completed: false },
    ])
  );
  db.prepare(
    `INSERT OR IGNORE INTO personal_goals (id, user_id, title, horizon, category, target_date, progress_pct, milestones_json, completed)
     VALUES (?, ?, ?, 'yearly', 'Fitness', ?, 50, ?, 0)`
  ).run(
    'pg-2',
    userId,
    'Run 10K under 52 minutes consistently',
    addDays(todayStr, 90),
    JSON.stringify([
      { id: 'm4', title: 'Build 3-run weekly aerobic base', completed: true },
      { id: 'm5', title: 'Complete 10K tempo test', completed: false },
    ])
  );

  db.prepare(
    `INSERT OR IGNORE INTO challenges (id, user_id, title, duration_days, start_date, completed_days_json, category)
     VALUES (?, ?, ?, 30, ?, ?, 'Discipline')`
  ).run(
    'ch-1',
    userId,
    '30-Day Zero-Distraction Morning Protocol',
    addDays(todayStr, -6),
    JSON.stringify([
      addDays(todayStr, -6),
      addDays(todayStr, -5),
      addDays(todayStr, -4),
      addDays(todayStr, -3),
      addDays(todayStr, -2),
      addDays(todayStr, -1),
    ])
  );

  // My Life entries
  const lifeSeed = [
    { id: 'le-1', group: 'Learning', title: 'Completed Algorithms Graph Lab', notes: 'Implemented shortest path benchmarks', mins: 90, off: -1, mil: 1 },
    { id: 'le-2', group: 'Fitness', title: '6.2 km Morning Conditioning Run', notes: 'Consistent heart rate zone 2', mins: 38, off: -1, mil: 0 },
    { id: 'le-3', group: 'Personal Development', title: 'Weekly Systems & Clarity Review', notes: 'Audited distractions and trimmed morning friction', mins: 25, off: -2, mil: 0 },
    { id: 'le-4', group: 'Achievements', title: '6-Day Reading Streak Milestone', notes: 'Finished 140 pages across technical and philosophy books', mins: 120, off: 0, mil: 1 },
  ];
  for (const l of lifeSeed) {
    db.prepare(
      `INSERT OR IGNORE INTO life_entries (id, user_id, category_group, title, notes, duration_minutes, date, is_milestone)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(l.id, userId, l.group, l.title, l.notes, l.mins, addDays(todayStr, l.off), l.mil);
  }

  // Distraction Tracker entries (manual/companion-reported stats)
  const distractions = [
    { app: 'YouTube', cat: 'Video & Streaming', mins: 28, limit: 30, int: 1 },
    { app: 'Instagram', cat: 'Social Media', mins: 14, limit: 15, int: 2 },
    { app: 'Reddit', cat: 'Forums & News', mins: 18, limit: 20, int: 1 },
    { app: 'TikTok', cat: 'Social Media', mins: 0, limit: 10, int: 0 },
  ];
  distractions.forEach((d, idx) => {
    db.prepare(
      `INSERT OR IGNORE INTO distraction_entries (id, user_id, app_name, category, notes, date, minutes_spent, daily_limit_minutes, focus_interruptions)
       VALUES (?, ?, ?, ?, '', ?, ?, ?, ?)`
    ).run(`de-${idx + 1}`, userId, d.app, d.cat, todayStr, d.mins, d.limit, d.int);
  });

  // Private Journal demo seeds
  db.prepare(
    `INSERT OR IGNORE INTO journal_entries (id, user_id, title, date, content, mood, tags_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'je-1',
    userId,
    'Morning Focus Protocol Check-In',
    todayStr,
    'Locked social media until evening conditioning and ODE practice set finished. Zero interruptions during first 50m Laplace transform block.',
    'focused',
    JSON.stringify(['deep-work', 'calculus', 'routine']),
    nowIso,
    nowIso
  );
  db.prepare(
    `INSERT OR IGNORE INTO journal_entries (id, user_id, title, date, content, mood, tags_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'je-2',
    userId,
    'Weekly Energy & Recovery Observation',
    addDays(todayStr, -1),
    'Zone-2 aerobic sessions improved evening sleep quality and kept mental stamina steady for afternoon graph algorithm labs.',
    'energized',
    JSON.stringify(['fitness', 'recovery']),
    nowIso,
    nowIso
  );

  // Personal Calendar Events demo seeds
  db.prepare(
    `INSERT OR IGNORE INTO calendar_events (id, user_id, title, date, start_time, end_time, category, recurring, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'ce-1',
    userId,
    'Applied Calculus Office Hours',
    todayStr,
    '14:00',
    '15:00',
    'Academic',
    'weekly',
    'Bring Laplace transform boundary questions.',
    nowIso
  );
  db.prepare(
    `INSERT OR IGNORE INTO calendar_events (id, user_id, title, date, start_time, end_time, category, recurring, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    'ce-2',
    userId,
    'Algorithms Study Group Check-in',
    addDays(todayStr, 1),
    '16:00',
    '17:00',
    'Study Group',
    'none',
    'Compare DP memoization benchmarks.',
    nowIso
  );
}

export function getDashboardBundle(userId: string): DashboardBundle {
  const userRow = db
    .prepare('SELECT id, email, display_name, is_demo FROM users WHERE id = ?')
    .get(userId) as { id: string; email: string; display_name: string; is_demo: number } | undefined;

  if (!userRow) {
    throw new Error('User workspace not found');
  }

  const settingsRow = db
    .prepare('SELECT * FROM user_settings WHERE user_id = ?')
    .get(userId) as Record<string, unknown>;

  const settings: UserSettings = {
    userId,
    displayName: String(settingsRow?.display_name ?? userRow.display_name),
    email: String(settingsRow?.email ?? userRow.email),
    profilePictureUrl: settingsRow?.profile_picture_url ? String(settingsRow.profile_picture_url) : null,
    timezone: String(settingsRow?.timezone ?? 'UTC'),
    theme: (settingsRow?.theme === 'light' ? 'light' : 'dark'),
    accentColor: String(settingsRow?.accent_color ?? '#3B82F6'),
    firstDayOfWeek: settingsRow?.first_day_of_week === 'sunday' ? 'sunday' : 'monday',
    defaultStudyMinutes: Number(settingsRow?.default_study_minutes ?? 30),
    defaultPomodoroFocus: Number(settingsRow?.default_pomodoro_focus ?? 25),
    defaultPomodoroBreak: Number(settingsRow?.default_pomodoro_break ?? 5),
    weeklyStudyTargetHours: Number(settingsRow?.weekly_study_target_hours ?? 15),
    weeklyExerciseTargetHours: Number(settingsRow?.weekly_exercise_target_hours ?? 4.5),
    dailyAvailabilityStart: String(settingsRow?.daily_availability_start ?? '08:00'),
    dailyAvailabilityEnd: String(settingsRow?.daily_availability_end ?? '21:30'),
    quietHoursStart: String(settingsRow?.quiet_hours_start ?? '22:30'),
    quietHoursEnd: String(settingsRow?.quiet_hours_end ?? '07:00'),
    notifications: JSON.parse(String(settingsRow?.notifications_json ?? defaultNotificationsJson())),
  };

  const taskRows = db
    .prepare('SELECT * FROM tasks WHERE user_id = ? ORDER BY sort_order ASC, created_at DESC')
    .all(userId) as Array<Record<string, unknown>>;

  const rawTasks: Task[] = taskRows.map((r) => {
    let subtasks: TaskSubtask[] = [];
    try {
      const parsed = JSON.parse(String(r.subtasks_json ?? '[]'));
      if (Array.isArray(parsed)) subtasks = parsed;
    } catch {
      subtasks = [];
    }
    return {
      id: String(r.id),
      userId: String(r.user_id),
      title: String(r.title),
      description: String(r.description ?? ''),
      category: String(r.category),
      priority: r.priority as Task['priority'],
      deadline: r.deadline ? String(r.deadline) : null,
      scheduledDate: String(r.scheduled_date),
      startTime: r.start_time ? String(r.start_time) : null,
      estimatedMinutes: Number(r.estimated_minutes),
      recurrence: r.recurrence as Task['recurrence'],
      notes: String(r.notes ?? ''),
      subtasks,
      verificationType: r.verification_type as Task['verificationType'],
      requiresPhoto: Boolean(r.requires_photo),
      requiresScreenshot: Boolean(r.requires_screenshot),
      requiresTimer: Boolean(r.requires_timer),
      requiredTimerMinutes: Number(r.required_timer_minutes ?? 0),
      requiresReflection: Boolean(r.requires_reflection),
      verificationStatus: 'not_started',
      isRequired: Boolean(r.is_required),
      requireForFocusUnlock: Boolean(r.require_for_focus_unlock),
      state: r.state as Task['state'],
      weight: Number(r.weight ?? 1),
      sortOrder: Number(r.sort_order ?? 0),
      subjectId: r.subject_id ? String(r.subject_id) : null,
      chapterId: r.chapter_id ? String(r.chapter_id) : null,
      reflectionText: String(r.reflection_text ?? ''),
      completedAt: r.completed_at ? String(r.completed_at) : null,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });

  const subjectRows = db
    .prepare('SELECT * FROM study_subjects WHERE user_id = ?')
    .all(userId) as Array<Record<string, unknown>>;
  const chapterRows = db
    .prepare('SELECT * FROM study_chapters WHERE user_id = ?')
    .all(userId) as Array<Record<string, unknown>>;
  const topicRows = db
    .prepare('SELECT * FROM study_topics WHERE user_id = ?')
    .all(userId) as Array<Record<string, unknown>>;

  const subjects: StudySubject[] = subjectRows.map((s) => {
    const chs: StudyChapter[] = chapterRows
      .filter((c) => c.subject_id === s.id)
      .map((c) => {
        const tps: StudyTopic[] = topicRows
          .filter((t) => t.chapter_id === c.id)
          .map((t) => ({
            id: String(t.id),
            chapterId: String(t.chapter_id),
            title: String(t.title),
            status: t.status as StudyTopic['status'],
            nextRevisionDate: t.next_revision_date ? String(t.next_revision_date) : null,
            revisionIntervalDays: Number(t.revision_interval_days ?? 3),
          }));
        return {
          id: String(c.id),
          subjectId: String(c.subject_id),
          title: String(c.title),
          notes: String(c.notes ?? ''),
          topics: tps,
        };
      });
    return {
      id: String(s.id),
      userId: String(s.user_id),
      name: String(s.name),
      color: String(s.color),
      chapters: chs,
    };
  });

  const exams: Exam[] = (
    db.prepare('SELECT * FROM exams WHERE user_id = ? ORDER BY exam_date ASC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    subjectId: String(r.subject_id),
    subjectName: String(r.subject_name),
    examDate: String(r.exam_date),
    syllabusSummary: String(r.syllabus_summary ?? ''),
    priority: r.priority as Exam['priority'],
    prepStatus: r.prep_status as Exam['prepStatus'],
  }));

  const homework: HomeworkItem[] = (
    db.prepare('SELECT * FROM homework WHERE user_id = ? ORDER BY due_date ASC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    title: String(r.title),
    subjectName: String(r.subject_name),
    dueDate: String(r.due_date),
    completed: Boolean(r.completed),
    submitted: Boolean(r.submitted),
  }));

  const studySessions: StudySession[] = (
    db.prepare('SELECT * FROM study_sessions WHERE user_id = ? ORDER BY date DESC, ended_at DESC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    subjectId: r.subject_id ? String(r.subject_id) : null,
    subjectName: String(r.subject_name ?? ''),
    chapterId: r.chapter_id ? String(r.chapter_id) : null,
    chapterTitle: String(r.chapter_title ?? ''),
    topicId: r.topic_id ? String(r.topic_id) : null,
    topicTitle: String(r.topic_title ?? ''),
    taskId: r.task_id ? String(r.task_id) : null,
    taskTitle: String(r.task_title ?? ''),
    durationSeconds: Number(r.duration_seconds),
    pausedDurationSeconds: Number(r.paused_duration_seconds ?? 0),
    sessionStatus: (r.session_status === 'cancelled' ? 'cancelled' : 'completed'),
    date: String(r.date),
    startedAt: String(r.started_at),
    endedAt: String(r.ended_at),
    journalStudied: String(r.journal_studied ?? ''),
    journalCompletedChapter: String(r.journal_completed_chapter ?? ''),
    journalLearned: String(r.journal_learned ?? ''),
    journalNeedsRevision: String(r.journal_needs_revision ?? ''),
    clientSessionKey: String(r.client_session_key),
  }));

  const exerciseSessions: ExerciseSession[] = (
    db.prepare('SELECT * FROM exercise_sessions WHERE user_id = ? ORDER BY date DESC, ended_at DESC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    taskId: r.task_id ? String(r.task_id) : null,
    taskTitle: String(r.task_title ?? ''),
    category: String(r.category),
    durationSeconds: Number(r.duration_seconds),
    pausedDurationSeconds: Number(r.paused_duration_seconds ?? 0),
    sessionStatus: (r.session_status === 'cancelled' ? 'cancelled' : 'completed'),
    date: String(r.date),
    startedAt: String(r.started_at),
    endedAt: String(r.ended_at),
    notes: String(r.notes ?? ''),
    intensity: r.intensity as ExerciseSession['intensity'],
    clientSessionKey: String(r.client_session_key),
  }));

  const focusSessions: FocusSession[] = (
    db.prepare('SELECT * FROM focus_sessions WHERE user_id = ? ORDER BY date DESC, ended_at DESC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    taskId: r.task_id ? String(r.task_id) : null,
    mode: r.mode as FocusSession['mode'],
    focusMinutes: Number(r.focus_minutes),
    breakMinutes: Number(r.break_minutes),
    actualFocusSeconds: Number(r.actual_focus_seconds),
    pausedDurationSeconds: Number(r.paused_duration_seconds ?? 0),
    date: String(r.date),
    startedAt: String(r.started_at),
    endedAt: String(r.ended_at),
    label: String(r.label ?? ''),
    clientSessionKey: String(r.client_session_key),
  }));

  const habits: Habit[] = (
    db.prepare('SELECT * FROM habits WHERE user_id = ? ORDER BY created_at ASC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    name: String(r.name),
    description: String(r.description ?? ''),
    category: String(r.category),
    recurrence: r.recurrence as Habit['recurrence'],
    weekdays: JSON.parse(String(r.weekdays_json ?? '[0,1,2,3,4,5,6]')),
    verificationType: r.verification_type as Habit['verificationType'],
    targetPerWeek: Number(r.target_per_week ?? 7),
    startDate: r.start_date ? String(r.start_date) : null,
    endDate: r.end_date ? String(r.end_date) : null,
    reminderTime: r.reminder_time ? String(r.reminder_time) : null,
    createdAt: String(r.created_at),
  }));

  const habitLogs: HabitLog[] = (
    db.prepare('SELECT * FROM habit_logs WHERE user_id = ?').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    habitId: String(r.habit_id),
    userId: String(r.user_id),
    date: String(r.date),
    completed: Boolean(r.completed),
    note: String(r.note ?? ''),
  }));

  const weeklyGoals: WeeklyGoal[] = (
    db.prepare('SELECT * FROM weekly_goals WHERE user_id = ?').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    title: String(r.title),
    metricType: r.metric_type as WeeklyGoal['metricType'],
    targetHours: Number(r.target_hours),
    categoryFilter: r.category_filter ? String(r.category_filter) : null,
  }));

  const goals: PersonalGoal[] = (
    db.prepare('SELECT * FROM personal_goals WHERE user_id = ? ORDER BY target_date ASC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    title: String(r.title),
    horizon: r.horizon as PersonalGoal['horizon'],
    category: String(r.category),
    targetDate: String(r.target_date),
    progressPct: Number(r.progress_pct),
    milestones: JSON.parse(String(r.milestones_json ?? '[]')),
    completed: Boolean(r.completed),
  }));

  const challenges: Challenge[] = (
    db.prepare('SELECT * FROM challenges WHERE user_id = ?').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    title: String(r.title),
    durationDays: Number(r.duration_days),
    startDate: String(r.start_date),
    completedDays: JSON.parse(String(r.completed_days_json ?? '[]')),
    category: String(r.category),
  }));

  const lifeEntries: LifeEntry[] = (
    db.prepare('SELECT * FROM life_entries WHERE user_id = ? ORDER BY date DESC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    categoryGroup: String(r.category_group),
    title: String(r.title),
    notes: String(r.notes ?? ''),
    durationMinutes: Number(r.duration_minutes ?? 0),
    date: String(r.date),
    isMilestone: Boolean(r.is_milestone),
  }));

  const evidence: EvidenceFile[] = (
    db.prepare('SELECT * FROM evidence_files WHERE user_id = ? ORDER BY created_at DESC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    taskId: r.task_id ? String(r.task_id) : null,
    habitId: r.habit_id ? String(r.habit_id) : null,
    fileUrl: String(r.file_url),
    mimeType: String(r.mime_type),
    fileName: String(r.file_name),
    kind: r.kind as EvidenceFile['kind'],
    uploadStatus: r.upload_status === 'failed' ? 'failed' : 'uploaded',
    aiAnalysis: r.ai_analysis ? String(r.ai_analysis) : null,
    createdAt: String(r.created_at),
  }));

  const tasks: Task[] = rawTasks.map((t) => ({
    ...t,
    verificationStatus: evaluateTaskVerification(
      t,
      studySessions,
      exerciseSessions,
      evidence,
      focusSessions
    ).status,
  }));

  const flRow = db
    .prepare('SELECT * FROM focus_lock_configs WHERE user_id = ?')
    .get(userId) as Record<string, unknown>;

  const focusLock: FocusLockConfig = {
    id: String(flRow?.id ?? 'fl-default'),
    userId,
    isEnabled: Boolean(flRow?.is_enabled ?? 1),
    mode: (flRow?.mode as FocusLockConfig['mode']) ?? 'daily',
    scheduleStart: String(flRow?.schedule_start ?? '07:00'),
    scheduleEnd: String(flRow?.schedule_end ?? '22:00'),
    blockedApps: JSON.parse(String(flRow?.blocked_apps_json ?? '["Instagram","YouTube","TikTok"]')),
    essentialApps: JSON.parse(String(flRow?.essential_apps_json ?? '["Phone","Messages"]')),
    breakMinutesAllowed: Number(flRow?.break_minutes_allowed ?? 10),
    emergencyCooldownMinutes: Number(flRow?.emergency_cooldown_minutes ?? 60),
    lastEmergencyUnlockAt: flRow?.last_emergency_unlock_at ? String(flRow.last_emergency_unlock_at) : null,
    lastEmergencyReason: flRow?.last_emergency_reason ? String(flRow.last_emergency_reason) : null,
  };

  const distractions: DistractionEntry[] = (
    db.prepare('SELECT * FROM distraction_entries WHERE user_id = ? ORDER BY minutes_spent DESC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    appName: String(r.app_name),
    category: String(r.category ?? 'Social Media'),
    notes: String(r.notes ?? ''),
    date: String(r.date),
    minutesSpent: Number(r.minutes_spent),
    dailyLimitMinutes: Number(r.daily_limit_minutes),
    focusInterruptions: Number(r.focus_interruptions),
  }));

  const journalEntries: JournalEntry[] = (
    db.prepare('SELECT * FROM journal_entries WHERE user_id = ? ORDER BY date DESC, updated_at DESC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => {
    let tags: string[] = [];
    try {
      const parsed = JSON.parse(String(r.tags_json ?? '[]'));
      if (Array.isArray(parsed)) tags = parsed.map(String);
    } catch {
      tags = [];
    }
    return {
      id: String(r.id),
      userId: String(r.user_id),
      title: String(r.title),
      date: String(r.date),
      content: String(r.content ?? ''),
      mood: (r.mood as JournalEntry['mood']) || 'focused',
      tags,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
    };
  });

  const calendarEvents: CalendarEvent[] = (
    db.prepare('SELECT * FROM calendar_events WHERE user_id = ? ORDER BY date ASC, start_time ASC').all(userId) as Array<Record<string, unknown>>
  ).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    title: String(r.title),
    date: String(r.date),
    startTime: String(r.start_time),
    endTime: String(r.end_time),
    category: String(r.category ?? 'Personal'),
    recurring: (r.recurring as CalendarEvent['recurring']) || 'none',
    notes: String(r.notes ?? ''),
    createdAt: String(r.created_at),
  }));

  const timerRow = db
    .prepare('SELECT payload_json FROM active_timers WHERE user_id = ?')
    .get(userId) as { payload_json?: string } | undefined;
  let activeTimer: ActiveTimerState | null = null;
  if (timerRow?.payload_json) {
    try {
      activeTimer = JSON.parse(timerRow.payload_json) as ActiveTimerState;
    } catch {
      activeTimer = null;
    }
  }

  return {
    user: {
      id: userRow.id,
      email: userRow.email,
      displayName: userRow.display_name,
      isDemo: Boolean(userRow.is_demo),
    },
    tasks,
    subjects,
    exams,
    homework,
    studySessions,
    exerciseSessions,
    focusSessions,
    habits,
    habitLogs,
    weeklyGoals,
    goals,
    challenges,
    lifeEntries,
    journalEntries,
    calendarEvents,
    evidence,
    focusLock,
    distractions,
    settings,
    activeTimer,
  };
}
