import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import {
  db,
  DEFAULT_DEMO_USER_ID,
  ensureDemoWorkspace,
  getDashboardBundle,
  seedWorkspaceForUser,
  UPLOADS_DIR,
} from './src/server/db.ts';
import {
  hashPassword,
  resolveWorkspaceUser,
  signSessionToken,
  verifyPassword,
  type AuthedRequest,
} from './src/server/auth.ts';
import {
  analyzeEvidenceImageWithGemini,
  generateAiDailyPlan,
  generateAiTaskBreakdown,
  generateAiWeeklyReview,
  runFocusAiChat,
} from './src/server/ai.ts';
import { toDateKey } from './src/utils/logic.ts';

ensureDemoWorkspace();

const app = express();
app.use(express.json({ limit: '12mb' }));

// Safe upload static serving with path confinement
app.get('/uploads/:filename', (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Evidence file not found' });
    return;
  }
  res.sendFile(resolved);
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

// ---------------- AUTHENTICATION & ACCOUNT ----------------

app.post('/api/auth/register', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const displayName = String(req.body?.displayName || '').trim() || 'Focus User';

  if (!email || !email.includes('@') || password.length < 6) {
    res.status(400).json({ error: 'Valid email and password (6+ characters) are required.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = crypto.randomUUID();
  const { hash, salt } = hashPassword(password);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO users (id, email, display_name, password_hash, password_salt, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`
  ).run(userId, email, displayName, hash, salt, now);

  seedWorkspaceForUser(userId, displayName, email);
  const token = signSessionToken(userId);
  res.status(201).json({ token, bundle: getDashboardBundle(userId) });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  const row = db
    .prepare('SELECT id, password_hash, password_salt FROM users WHERE email = ?')
    .get(email) as { id: string; password_hash: string; password_salt: string } | undefined;

  if (!row || !verifyPassword(password, row.password_hash, row.password_salt)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signSessionToken(row.id);
  res.json({ token, bundle: getDashboardBundle(row.id) });
});

app.post('/api/auth/recover', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const row = db
    .prepare('SELECT id FROM users WHERE email = ? AND is_demo = 0')
    .get(email) as { id: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'No registered account found for that email.' });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = crypto.createHash('sha256').update(code).digest('hex');
  db.prepare('UPDATE users SET recovery_code_hash = ? WHERE id = ?').run(codeHash, row.id);

  // In a single-container local deployment without SMTP configured, return the generated one-time recovery code directly to the initiating dialog
  res.json({
    message: 'One-time recovery code generated. Enter this code with your new password.',
    recoveryCode: code,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }

  const row = db
    .prepare('SELECT id, recovery_code_hash FROM users WHERE email = ? AND is_demo = 0')
    .get(email) as { id: string; recovery_code_hash: string | null } | undefined;

  if (!row || !row.recovery_code_hash) {
    res.status(400).json({ error: 'No active recovery request found.' });
    return;
  }

  const candidateHash = crypto.createHash('sha256').update(code).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(candidateHash), Buffer.from(row.recovery_code_hash))) {
    res.status(401).json({ error: 'Invalid recovery code.' });
    return;
  }

  const { hash, salt } = hashPassword(newPassword);
  db.prepare(
    'UPDATE users SET password_hash = ?, password_salt = ?, recovery_code_hash = NULL WHERE id = ?'
  ).run(hash, salt, row.id);

  res.json({ ok: true });
});

// ---------------- WORKSPACE ROUTES ----------------

app.get('/api/dashboard', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  res.json(getDashboardBundle(req.workspaceUserId!));
});

app.get('/api/export', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const bundle = getDashboardBundle(req.workspaceUserId!);
  res.setHeader('Content-Disposition', 'attachment; filename="focuslock-export.json"');
  res.json(bundle);
});

app.delete('/api/account', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  if (userId === DEFAULT_DEMO_USER_ID) {
    // Reset demo workspace cleanly instead of deleting the default workspace row
    db.prepare('DELETE FROM tasks WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM study_sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM exercise_sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM focus_sessions WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM habits WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM personal_goals WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM challenges WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM life_entries WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM evidence_files WHERE user_id = ?').run(userId);
    seedWorkspaceForUser(userId, 'Alex Rivera', 'workspace@focuslock.app');
    res.json({ reset: true, bundle: getDashboardBundle(userId) });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  res.json({ deleted: true });
});

// ---------------- TASKS ----------------

app.post('/api/tasks', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const verificationType = String(req.body?.verificationType || 'manual');
  const requiresPhoto =
    req.body?.requiresPhoto !== undefined
      ? Boolean(req.body.requiresPhoto)
      : verificationType === 'photo' || verificationType === 'screenshot';
  const requiresTimer =
    req.body?.requiresTimer !== undefined
      ? Boolean(req.body.requiresTimer)
      : verificationType === 'study_timer' || verificationType === 'exercise_timer';

  db.prepare(
    `INSERT INTO tasks
      (id, user_id, title, description, category, priority, deadline, scheduled_date, start_time,
       estimated_minutes, recurrence, notes, verification_type, requires_photo, requires_timer,
       required_timer_minutes, is_required, require_for_focus_unlock, state, weight, sort_order,
       subject_id, chapter_id, reflection_text, completed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', NULL, ?, ?)`
  ).run(
    id,
    userId,
    title,
    String(req.body?.description || ''),
    String(req.body?.category || 'Studying'),
    String(req.body?.priority || 'medium'),
    req.body?.deadline ? String(req.body.deadline) : null,
    String(req.body?.scheduledDate || toDateKey(new Date())),
    req.body?.startTime ? String(req.body.startTime) : null,
    Math.max(5, Number(req.body?.estimatedMinutes || 30)),
    String(req.body?.recurrence || 'none'),
    String(req.body?.notes || ''),
    verificationType,
    requiresPhoto ? 1 : 0,
    requiresTimer ? 1 : 0,
    Math.max(0, Number(req.body?.requiredTimerMinutes || 0)),
    req.body?.isRequired === false ? 0 : 1,
    req.body?.requireForFocusUnlock === false ? 0 : 1,
    String(req.body?.state || 'not_started'),
    Math.max(1, Number(req.body?.weight || 1)),
    Number(req.body?.sortOrder || 0),
    req.body?.subjectId ? String(req.body.subjectId) : null,
    req.body?.chapterId ? String(req.body.chapterId) : null,
    now,
    now
  );

  res.status(201).json({ id, bundle: getDashboardBundle(userId) });
});

app.patch('/api/tasks/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const taskId = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?')
    .get(taskId, userId) as Record<string, string | number | null> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }

  const nextState = req.body?.state !== undefined ? String(req.body.state) : String(existing.state);
  const nextRequiresPhoto =
    req.body?.requiresPhoto !== undefined ? Boolean(req.body.requiresPhoto) : Boolean(existing.requires_photo);

  // Enforce Proof Mode verification rule on server
  if (nextState === 'completed' && nextRequiresPhoto) {
    const ev = db
      .prepare('SELECT id FROM evidence_files WHERE task_id = ? AND user_id = ?')
      .get(taskId, userId);
    if (!ev) {
      res.status(400).json({
        error: 'Proof Mode requires photo or screenshot evidence before marking this mission complete.',
      });
      return;
    }
  }

  const nextRequiresTimer =
    req.body?.requiresTimer !== undefined ? Boolean(req.body.requiresTimer) : Boolean(existing.requires_timer);
  const minTimerSecs = Number(existing.required_timer_minutes ?? 0) * 60;
  if (nextState === 'completed' && nextRequiresTimer && minTimerSecs > 0 && req.body?.bypassTimerCheck !== true) {
    const logged = db
      .prepare('SELECT COALESCE(SUM(duration_seconds), 0) AS total FROM study_sessions WHERE task_id = ? AND user_id = ?')
      .get(taskId, userId) as { total: number };
    const focusLogged = db
      .prepare('SELECT COALESCE(SUM(actual_focus_seconds), 0) AS total FROM focus_sessions WHERE user_id = ? AND date = ?')
      .get(userId, String(existing.scheduled_date)) as { total: number };
    if ((logged?.total || 0) < minTimerSecs && (focusLogged?.total || 0) < minTimerSecs) {
      res.status(400).json({
        error: `Timer verification requires at least ${existing.required_timer_minutes} minutes of active timer time.`,
      });
      return;
    }
  }

  const now = new Date().toISOString();
  const completedAt =
    nextState === 'completed' ? String(existing.completed_at || now) : null;

  db.prepare(
    `UPDATE tasks SET
      title = ?, description = ?, category = ?, priority = ?, deadline = ?,
      scheduled_date = ?, start_time = ?, estimated_minutes = ?, recurrence = ?,
      notes = ?, verification_type = ?, requires_photo = ?, requires_timer = ?,
      required_timer_minutes = ?, is_required = ?, require_for_focus_unlock = ?,
      state = ?, weight = ?, sort_order = ?, subject_id = ?, chapter_id = ?,
      reflection_text = ?, completed_at = ?, updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    req.body?.title !== undefined ? String(req.body.title) : existing.title,
    req.body?.description !== undefined ? String(req.body.description) : existing.description,
    req.body?.category !== undefined ? String(req.body.category) : existing.category,
    req.body?.priority !== undefined ? String(req.body.priority) : existing.priority,
    req.body?.deadline !== undefined ? (req.body.deadline ? String(req.body.deadline) : null) : existing.deadline,
    req.body?.scheduledDate !== undefined ? String(req.body.scheduledDate) : existing.scheduled_date,
    req.body?.startTime !== undefined ? (req.body.startTime ? String(req.body.startTime) : null) : existing.start_time,
    req.body?.estimatedMinutes !== undefined ? Number(req.body.estimatedMinutes) : existing.estimated_minutes,
    req.body?.recurrence !== undefined ? String(req.body.recurrence) : existing.recurrence,
    req.body?.notes !== undefined ? String(req.body.notes) : existing.notes,
    req.body?.verificationType !== undefined ? String(req.body.verificationType) : existing.verification_type,
    nextRequiresPhoto ? 1 : 0,
    nextRequiresTimer ? 1 : 0,
    req.body?.requiredTimerMinutes !== undefined ? Number(req.body.requiredTimerMinutes) : existing.required_timer_minutes,
    req.body?.isRequired !== undefined ? (req.body.isRequired ? 1 : 0) : existing.is_required,
    req.body?.requireForFocusUnlock !== undefined ? (req.body.requireForFocusUnlock ? 1 : 0) : existing.require_for_focus_unlock,
    nextState,
    req.body?.weight !== undefined ? Number(req.body.weight) : existing.weight,
    req.body?.sortOrder !== undefined ? Number(req.body.sortOrder) : existing.sort_order,
    req.body?.subjectId !== undefined ? req.body.subjectId : existing.subject_id,
    req.body?.chapterId !== undefined ? req.body.chapterId : existing.chapter_id,
    req.body?.reflectionText !== undefined ? String(req.body.reflectionText) : existing.reflection_text,
    completedAt,
    now,
    taskId,
    userId
  );

  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/tasks/reorder', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
  const stmt = db.prepare('UPDATE tasks SET sort_order = ? WHERE id = ? AND user_id = ?');
  orderedIds.forEach((id: unknown, idx: number) => {
    stmt.run(idx, String(id), userId);
  });
  res.json({ bundle: getDashboardBundle(userId) });
});

app.delete('/api/tasks/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

// ---------------- STUDY, SYLLABUS, EXAMS, HOMEWORK ----------------

app.post('/api/study/subjects', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ error: 'Subject name is required.' });
    return;
  }
  db.prepare('INSERT INTO study_subjects (id, user_id, name, color) VALUES (?, ?, ?, ?)').run(
    crypto.randomUUID(),
    userId,
    name,
    String(req.body?.color || '#6366F1')
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/study/chapters', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const subjectId = String(req.body?.subjectId || '');
  const title = String(req.body?.title || '').trim();
  if (!subjectId || !title) {
    res.status(400).json({ error: 'Subject and chapter title are required.' });
    return;
  }
  db.prepare(
    'INSERT INTO study_chapters (id, subject_id, user_id, title, notes) VALUES (?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), subjectId, userId, title, String(req.body?.notes || ''));
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/study/topics', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const chapterId = String(req.body?.chapterId || '');
  const title = String(req.body?.title || '').trim();
  if (!chapterId || !title) {
    res.status(400).json({ error: 'Chapter and topic title are required.' });
    return;
  }
  db.prepare(
    `INSERT INTO study_topics (id, chapter_id, user_id, title, status, next_revision_date, revision_interval_days)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    chapterId,
    userId,
    title,
    String(req.body?.status || 'not_started'),
    req.body?.nextRevisionDate ? String(req.body.nextRevisionDate) : null,
    Math.max(1, Number(req.body?.revisionIntervalDays || 3))
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.patch('/api/study/topics/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM study_topics WHERE id = ? AND user_id = ?')
    .get(id, userId) as Record<string, string | number | null> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Topic not found.' });
    return;
  }
  db.prepare(
    'UPDATE study_topics SET status = ?, next_revision_date = ?, revision_interval_days = ? WHERE id = ? AND user_id = ?'
  ).run(
    req.body?.status !== undefined ? String(req.body.status) : existing.status,
    req.body?.nextRevisionDate !== undefined ? req.body.nextRevisionDate : existing.next_revision_date,
    req.body?.revisionIntervalDays !== undefined ? Number(req.body.revisionIntervalDays) : existing.revision_interval_days,
    id,
    userId
  );
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/study/exams', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const name = String(req.body?.name || '').trim();
  const examDate = String(req.body?.examDate || '');
  if (!name || !examDate) {
    res.status(400).json({ error: 'Exam name and date are required.' });
    return;
  }
  db.prepare(
    `INSERT INTO exams (id, user_id, name, subject_id, subject_name, exam_date, syllabus_summary, priority, prep_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    name,
    String(req.body?.subjectId || ''),
    String(req.body?.subjectName || 'General'),
    examDate,
    String(req.body?.syllabusSummary || ''),
    String(req.body?.priority || 'high'),
    String(req.body?.prepStatus || 'in_progress')
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.delete('/api/study/exams/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  db.prepare('DELETE FROM exams WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/study/homework', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Homework title is required.' });
    return;
  }
  db.prepare(
    'INSERT INTO homework (id, user_id, title, subject_name, due_date, completed, submitted) VALUES (?, ?, ?, ?, ?, 0, 0)'
  ).run(
    crypto.randomUUID(),
    userId,
    title,
    String(req.body?.subjectName || 'General'),
    String(req.body?.dueDate || toDateKey(new Date()))
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.patch('/api/study/homework/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM homework WHERE id = ? AND user_id = ?')
    .get(id, userId) as Record<string, string | number | null> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Homework not found.' });
    return;
  }
  db.prepare('UPDATE homework SET completed = ?, submitted = ? WHERE id = ? AND user_id = ?').run(
    req.body?.completed !== undefined ? (req.body.completed ? 1 : 0) : existing.completed,
    req.body?.submitted !== undefined ? (req.body.submitted ? 1 : 0) : existing.submitted,
    id,
    userId
  );
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/study/sessions', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const durationSeconds = Math.max(1, Math.round(Number(req.body?.durationSeconds || 0)));
  const clientSessionKey = String(req.body?.clientSessionKey || crypto.randomUUID());

  // Duplicate session prevention via unique (user_id, client_session_key)
  const existing = db
    .prepare('SELECT id FROM study_sessions WHERE user_id = ? AND client_session_key = ?')
    .get(userId, clientSessionKey);
  if (existing) {
    res.json({ duplicatePrevented: true, bundle: getDashboardBundle(userId) });
    return;
  }

  const now = new Date().toISOString();
  const date = String(req.body?.date || toDateKey(new Date()));

  db.prepare(
    `INSERT INTO study_sessions
      (id, user_id, subject_id, subject_name, chapter_id, chapter_title, task_id, task_title,
       duration_seconds, date, started_at, ended_at, journal_studied, journal_completed_chapter,
       journal_learned, journal_needs_revision, client_session_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    req.body?.subjectId ? String(req.body.subjectId) : null,
    String(req.body?.subjectName || 'General Study'),
    req.body?.chapterId ? String(req.body.chapterId) : null,
    String(req.body?.chapterTitle || ''),
    req.body?.taskId ? String(req.body.taskId) : null,
    String(req.body?.taskTitle || ''),
    durationSeconds,
    date,
    String(req.body?.startedAt || now),
    String(req.body?.endedAt || now),
    String(req.body?.journalStudied || ''),
    String(req.body?.journalCompletedChapter || ''),
    String(req.body?.journalLearned || ''),
    String(req.body?.journalNeedsRevision || ''),
    clientSessionKey
  );

  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

// ---------------- EXERCISE & POMODORO FOCUS ----------------

app.post('/api/exercise/sessions', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const durationSeconds = Math.max(1, Math.round(Number(req.body?.durationSeconds || 0)));
  const clientSessionKey = String(req.body?.clientSessionKey || crypto.randomUUID());

  const existing = db
    .prepare('SELECT id FROM exercise_sessions WHERE user_id = ? AND client_session_key = ?')
    .get(userId, clientSessionKey);
  if (existing) {
    res.json({ duplicatePrevented: true, bundle: getDashboardBundle(userId) });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO exercise_sessions
      (id, user_id, category, duration_seconds, date, started_at, ended_at, notes, intensity, client_session_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    String(req.body?.category || 'Walking'),
    durationSeconds,
    String(req.body?.date || toDateKey(new Date())),
    String(req.body?.startedAt || now),
    String(req.body?.endedAt || now),
    String(req.body?.notes || ''),
    String(req.body?.intensity || 'moderate'),
    clientSessionKey
  );

  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.delete('/api/exercise/sessions/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  db.prepare('DELETE FROM exercise_sessions WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/focus/sessions', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const actualFocusSeconds = Math.max(1, Math.round(Number(req.body?.actualFocusSeconds || 0)));
  const clientSessionKey = String(req.body?.clientSessionKey || crypto.randomUUID());

  const existing = db
    .prepare('SELECT id FROM focus_sessions WHERE user_id = ? AND client_session_key = ?')
    .get(userId, clientSessionKey);
  if (existing) {
    res.json({ duplicatePrevented: true, bundle: getDashboardBundle(userId) });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO focus_sessions
      (id, user_id, mode, focus_minutes, break_minutes, actual_focus_seconds, date, started_at, ended_at, label, client_session_key)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    String(req.body?.mode || '25/5'),
    Number(req.body?.focusMinutes || 25),
    Number(req.body?.breakMinutes || 5),
    actualFocusSeconds,
    String(req.body?.date || toDateKey(new Date())),
    String(req.body?.startedAt || now),
    String(req.body?.endedAt || now),
    String(req.body?.label || 'Focus Session'),
    clientSessionKey
  );

  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

// ---------------- HABITS ----------------

app.post('/api/habits', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const name = String(req.body?.name || '').trim();
  if (!name) {
    res.status(400).json({ error: 'Habit name is required.' });
    return;
  }
  db.prepare(
    `INSERT INTO habits (id, user_id, name, category, recurrence, weekdays_json, verification_type, target_per_week, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    name,
    String(req.body?.category || 'Personal'),
    String(req.body?.recurrence || 'daily'),
    JSON.stringify(Array.isArray(req.body?.weekdays) ? req.body.weekdays : [0, 1, 2, 3, 4, 5, 6]),
    String(req.body?.verificationType || 'manual'),
    Math.max(1, Math.min(7, Number(req.body?.targetPerWeek || 7))),
    new Date().toISOString()
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.delete('/api/habits/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  db.prepare('DELETE FROM habits WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/habits/:id/toggle', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const habitId = String(req.params.id);
  const date = String(req.body?.date || toDateKey(new Date()));
  const existing = db
    .prepare('SELECT id, completed FROM habit_logs WHERE habit_id = ? AND user_id = ? AND date = ?')
    .get(habitId, userId, date) as { id: string; completed: number } | undefined;

  if (existing) {
    db.prepare('UPDATE habit_logs SET completed = ?, note = ? WHERE id = ?').run(
      existing.completed ? 0 : 1,
      String(req.body?.note || ''),
      existing.id
    );
  } else {
    db.prepare(
      'INSERT INTO habit_logs (id, habit_id, user_id, date, completed, note) VALUES (?, ?, ?, ?, 1, ?)'
    ).run(crypto.randomUUID(), habitId, userId, date, String(req.body?.note || ''));
  }
  res.json({ bundle: getDashboardBundle(userId) });
});

// ---------------- GOALS, CHALLENGES, MY LIFE ----------------

app.post('/api/goals/weekly', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const title = String(req.body?.title || '').trim();
  const targetHours = Math.max(0.5, Number(req.body?.targetHours || 5));
  if (!title) {
    res.status(400).json({ error: 'Goal title is required.' });
    return;
  }
  db.prepare(
    'INSERT INTO weekly_goals (id, user_id, title, metric_type, target_hours, category_filter) VALUES (?, ?, ?, ?, ?, NULL)'
  ).run(crypto.randomUUID(), userId, title, String(req.body?.metricType || 'study'), targetHours);
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.delete('/api/goals/weekly/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  db.prepare('DELETE FROM weekly_goals WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/goals/personal', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Goal title is required.' });
    return;
  }
  const milestones = Array.isArray(req.body?.milestones)
    ? req.body.milestones.map((m: { title?: string }) => ({
        id: crypto.randomUUID(),
        title: String(m.title || 'Milestone'),
        completed: false,
      }))
    : [];
  db.prepare(
    `INSERT INTO personal_goals (id, user_id, title, horizon, category, target_date, progress_pct, milestones_json, completed)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0)`
  ).run(
    crypto.randomUUID(),
    userId,
    title,
    String(req.body?.horizon || 'monthly'),
    String(req.body?.category || 'Learning'),
    String(req.body?.targetDate || toDateKey(new Date())),
    JSON.stringify(milestones)
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.patch('/api/goals/personal/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const id = String(req.params.id);
  const existing = db
    .prepare('SELECT * FROM personal_goals WHERE id = ? AND user_id = ?')
    .get(id, userId) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Goal not found.' });
    return;
  }
  const milestones = req.body?.milestones ?? JSON.parse(String(existing.milestones_json || '[]'));
  const totalM = Array.isArray(milestones) ? milestones.length : 0;
  const doneM = Array.isArray(milestones)
    ? milestones.filter((m: { completed?: boolean }) => m.completed).length
    : 0;
  const computedPct =
    req.body?.progressPct !== undefined
      ? Number(req.body.progressPct)
      : totalM > 0
        ? Math.round((doneM / totalM) * 100)
        : Number(existing.progress_pct);

  const completed = req.body?.completed !== undefined ? (req.body.completed ? 1 : 0) : computedPct === 100 ? 1 : 0;

  db.prepare(
    'UPDATE personal_goals SET milestones_json = ?, progress_pct = ?, completed = ? WHERE id = ? AND user_id = ?'
  ).run(JSON.stringify(milestones), computedPct, completed, id, userId);

  res.json({ bundle: getDashboardBundle(userId) });
});

app.delete('/api/goals/personal/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  db.prepare('DELETE FROM personal_goals WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/challenges', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Challenge title is required.' });
    return;
  }
  db.prepare(
    'INSERT INTO challenges (id, user_id, title, duration_days, start_date, completed_days_json, category) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    crypto.randomUUID(),
    userId,
    title,
    Math.max(3, Number(req.body?.durationDays || 30)),
    String(req.body?.startDate || toDateKey(new Date())),
    '[]',
    String(req.body?.category || 'Discipline')
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/challenges/:id/toggle-day', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const id = String(req.params.id);
  const date = String(req.body?.date || toDateKey(new Date()));
  const row = db
    .prepare('SELECT completed_days_json FROM challenges WHERE id = ? AND user_id = ?')
    .get(id, userId) as { completed_days_json: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Challenge not found.' });
    return;
  }
  const days = new Set<string>(JSON.parse(row.completed_days_json || '[]'));
  if (days.has(date)) days.delete(date);
  else days.add(date);
  db.prepare('UPDATE challenges SET completed_days_json = ? WHERE id = ? AND user_id = ?').run(
    JSON.stringify(Array.from(days).sort()),
    id,
    userId
  );
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/life', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const title = String(req.body?.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Entry title is required.' });
    return;
  }
  db.prepare(
    `INSERT INTO life_entries (id, user_id, category_group, title, notes, duration_minutes, date, is_milestone)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    String(req.body?.categoryGroup || 'Learning'),
    title,
    String(req.body?.notes || ''),
    Math.max(0, Number(req.body?.durationMinutes || 0)),
    String(req.body?.date || toDateKey(new Date())),
    req.body?.isMilestone ? 1 : 0
  );
  res.status(201).json({ bundle: getDashboardBundle(userId) });
});

app.delete('/api/life/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  db.prepare('DELETE FROM life_entries WHERE id = ? AND user_id = ?').run(String(req.params.id), userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

// ---------------- PROOF MODE EVIDENCE ----------------

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

app.post('/api/evidence', resolveWorkspaceUser, async (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const dataUrl = String(req.body?.dataUrl || '');
  const taskId = req.body?.taskId ? String(req.body.taskId) : null;
  const habitId = req.body?.habitId ? String(req.body.habitId) : null;
  const kind = req.body?.kind === 'screenshot' ? 'screenshot' : 'photo';
  const originalName = path.basename(String(req.body?.fileName || 'proof.jpg'));
  const runAiSummary = Boolean(req.body?.runAiSummary);

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Invalid image format. Upload JPEG, PNG, WebP, or GIF.' });
    return;
  }

  const mimeType = match[1].toLowerCase();
  const ext = ALLOWED_IMAGE_MIME[mimeType];
  if (!ext) {
    res.status(400).json({ error: 'Unsupported image MIME type.' });
    return;
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 8 * 1024 * 1024) {
    res.status(400).json({ error: 'Evidence file exceeds 8 MB limit.' });
    return;
  }

  const storedName = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, storedName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Invalid storage path.' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);

  let aiAnalysis: string | null = null;
  if (runAiSummary && process.env.GEMINI_API_KEY) {
    try {
      const taskTitle = taskId
        ? String(
            (db.prepare('SELECT title FROM tasks WHERE id = ? AND user_id = ?').get(taskId, userId) as { title?: string } | undefined)?.title || 'Mission'
          )
        : 'Mission Evidence';
      const result = await analyzeEvidenceImageWithGemini(match[2], mimeType, taskTitle);
      aiAnalysis = result.summary;
    } catch (err) {
      aiAnalysis = err instanceof Error ? `AI note unavailable: ${err.message}` : null;
    }
  }

  const id = crypto.randomUUID();
  db.prepare(
    `INSERT INTO evidence_files (id, user_id, task_id, habit_id, file_url, mime_type, file_name, kind, ai_analysis, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    userId,
    taskId,
    habitId,
    `/uploads/${storedName}`,
    mimeType,
    originalName,
    kind,
    aiAnalysis,
    new Date().toISOString()
  );

  // If attached to a task, optionally complete it if markComplete=true
  if (taskId && req.body?.markComplete) {
    const now = new Date().toISOString();
    db.prepare('UPDATE tasks SET state = ?, completed_at = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
      'completed',
      now,
      now,
      taskId,
      userId
    );
  }

  res.status(201).json({ id, bundle: getDashboardBundle(userId) });
});

app.delete('/api/evidence/:id', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const id = String(req.params.id);
  const row = db
    .prepare('SELECT file_url FROM evidence_files WHERE id = ? AND user_id = ?')
    .get(id, userId) as { file_url: string } | undefined;
  if (!row) {
    res.status(404).json({ error: 'Evidence not found.' });
    return;
  }

  const fileName = path.basename(row.file_url);
  const fullPath = path.resolve(UPLOADS_DIR, fileName);
  if (fullPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }

  db.prepare('DELETE FROM evidence_files WHERE id = ? AND user_id = ?').run(id, userId);
  res.json({ bundle: getDashboardBundle(userId) });
});

// ---------------- FOCUS LOCK & DISTRACTIONS ----------------

app.patch('/api/focus-lock', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const current = getDashboardBundle(userId).focusLock;
  db.prepare(
    `UPDATE focus_lock_configs SET
      is_enabled = ?, mode = ?, schedule_start = ?, schedule_end = ?,
      blocked_apps_json = ?, essential_apps_json = ?, break_minutes_allowed = ?,
      emergency_cooldown_minutes = ?
     WHERE user_id = ?`
  ).run(
    req.body?.isEnabled !== undefined ? (req.body.isEnabled ? 1 : 0) : current.isEnabled ? 1 : 0,
    req.body?.mode !== undefined ? String(req.body.mode) : current.mode,
    req.body?.scheduleStart !== undefined ? String(req.body.scheduleStart) : current.scheduleStart,
    req.body?.scheduleEnd !== undefined ? String(req.body.scheduleEnd) : current.scheduleEnd,
    JSON.stringify(Array.isArray(req.body?.blockedApps) ? req.body.blockedApps : current.blockedApps),
    JSON.stringify(Array.isArray(req.body?.essentialApps) ? req.body.essentialApps : current.essentialApps),
    req.body?.breakMinutesAllowed !== undefined ? Number(req.body.breakMinutesAllowed) : current.breakMinutesAllowed,
    req.body?.emergencyCooldownMinutes !== undefined
      ? Number(req.body.emergencyCooldownMinutes)
      : current.emergencyCooldownMinutes,
    userId
  );
  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/focus-lock/emergency-unlock', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 4) {
    res.status(400).json({ error: 'Please state a clear unlock reason.' });
    return;
  }

  const current = getDashboardBundle(userId).focusLock;
  if (current.lastEmergencyUnlockAt) {
    const elapsedMin = (Date.now() - new Date(current.lastEmergencyUnlockAt).getTime()) / 60_000;
    if (elapsedMin < current.emergencyCooldownMinutes) {
      const wait = Math.ceil(current.emergencyCooldownMinutes - elapsedMin);
      res.status(429).json({
        error: `Emergency override cooldown active. Available again in ${wait} minutes.`,
      });
      return;
    }
  }

  db.prepare(
    'UPDATE focus_lock_configs SET last_emergency_unlock_at = ?, last_emergency_reason = ? WHERE user_id = ?'
  ).run(new Date().toISOString(), reason, userId);

  res.json({ bundle: getDashboardBundle(userId) });
});

app.post('/api/distractions', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const appName = String(req.body?.appName || '').trim();
  if (!appName) {
    res.status(400).json({ error: 'App name is required.' });
    return;
  }
  const date = String(req.body?.date || toDateKey(new Date()));
  const minutesSpent = Math.max(0, Number(req.body?.minutesSpent || 0));
  const dailyLimitMinutes = Math.max(5, Number(req.body?.dailyLimitMinutes || 30));
  const focusInterruptions = Math.max(0, Number(req.body?.focusInterruptions || 0));

  db.prepare(
    `INSERT INTO distraction_entries (id, user_id, app_name, date, minutes_spent, daily_limit_minutes, focus_interruptions)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, app_name, date) DO UPDATE SET
       minutes_spent = excluded.minutes_spent,
       daily_limit_minutes = excluded.daily_limit_minutes,
       focus_interruptions = excluded.focus_interruptions`
  ).run(crypto.randomUUID(), userId, appName, date, minutesSpent, dailyLimitMinutes, focusInterruptions);

  res.json({ bundle: getDashboardBundle(userId) });
});

// ---------------- SETTINGS ----------------

app.patch('/api/settings', resolveWorkspaceUser, (req: AuthedRequest, res) => {
  const userId = req.workspaceUserId!;
  const cur = getDashboardBundle(userId).settings;
  const displayName = req.body?.displayName !== undefined ? String(req.body.displayName).trim() || cur.displayName : cur.displayName;
  const notifications = req.body?.notifications ? { ...cur.notifications, ...req.body.notifications } : cur.notifications;

  db.prepare('UPDATE users SET display_name = ? WHERE id = ?').run(displayName, userId);
  db.prepare(
    `UPDATE user_settings SET
      display_name = ?, theme = ?, accent_color = ?, first_day_of_week = ?,
      default_study_minutes = ?, default_pomodoro_focus = ?, default_pomodoro_break = ?,
      daily_availability_start = ?, daily_availability_end = ?, notifications_json = ?
     WHERE user_id = ?`
  ).run(
    displayName,
    req.body?.theme === 'light' ? 'light' : req.body?.theme === 'dark' ? 'dark' : cur.theme,
    req.body?.accentColor ? String(req.body.accentColor) : cur.accentColor,
    req.body?.firstDayOfWeek === 'sunday' ? 'sunday' : req.body?.firstDayOfWeek === 'monday' ? 'monday' : cur.firstDayOfWeek,
    req.body?.defaultStudyMinutes !== undefined ? Number(req.body.defaultStudyMinutes) : cur.defaultStudyMinutes,
    req.body?.defaultPomodoroFocus !== undefined ? Number(req.body.defaultPomodoroFocus) : cur.defaultPomodoroFocus,
    req.body?.defaultPomodoroBreak !== undefined ? Number(req.body.defaultPomodoroBreak) : cur.defaultPomodoroBreak,
    req.body?.dailyAvailabilityStart ? String(req.body.dailyAvailabilityStart) : cur.dailyAvailabilityStart,
    req.body?.dailyAvailabilityEnd ? String(req.body.dailyAvailabilityEnd) : cur.dailyAvailabilityEnd,
    JSON.stringify(notifications),
    userId
  );

  res.json({ bundle: getDashboardBundle(userId) });
});

// ---------------- FOCUS AI (GEMINI SERVER-SIDE) ----------------

app.post('/api/ai/chat', resolveWorkspaceUser, async (req: AuthedRequest, res) => {
  try {
    const message = String(req.body?.message || '').trim();
    if (!message) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }
    const fastMode = Boolean(req.body?.fastMode);
    const result = await runFocusAiChat(req.workspaceUserId!, message, fastMode);
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'FOCUS AI failed to respond.',
    });
  }
});

app.post('/api/ai/daily-plan', resolveWorkspaceUser, async (req: AuthedRequest, res) => {
  try {
    const availableHours = Math.max(1, Math.min(16, Number(req.body?.availableHours || 6)));
    const focusGoal = String(req.body?.focusGoal || '');
    const result = await generateAiDailyPlan(req.workspaceUserId!, availableHours, focusGoal);
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Daily plan generation failed.',
    });
  }
});

app.post('/api/ai/task-breakdown', resolveWorkspaceUser, async (req: AuthedRequest, res) => {
  try {
    const goalTitle = String(req.body?.goalTitle || '').trim();
    if (!goalTitle) {
      res.status(400).json({ error: 'Goal or task description is required.' });
      return;
    }
    const targetDate = String(req.body?.targetDate || toDateKey(new Date()));
    const result = await generateAiTaskBreakdown(req.workspaceUserId!, goalTitle, targetDate);
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Task breakdown failed.',
    });
  }
});

app.post('/api/ai/weekly-review', resolveWorkspaceUser, async (req: AuthedRequest, res) => {
  try {
    const result = await generateAiWeeklyReview(req.workspaceUserId!);
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Weekly review generation failed.',
    });
  }
});

app.post('/api/ai/analyze-image', resolveWorkspaceUser, async (req: AuthedRequest, res) => {
  try {
    const dataUrl = String(req.body?.dataUrl || '');
    const taskTitle = String(req.body?.taskTitle || 'Productivity Evidence');
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'Valid base64 image data URL required.' });
      return;
    }
    const result = await analyzeEvidenceImageWithGemini(match[2], match[1], taskTitle);
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Image analysis failed.',
    });
  }
});

// ---------------- NATIVE ANDROID MODULE SOURCE VIEWER ----------------

app.get('/api/native-android', (_req, res) => {
  const dir = path.resolve(process.cwd(), 'native-android');
  if (!fs.existsSync(dir)) {
    res.json({ files: [] });
    return;
  }
  const names = fs.readdirSync(dir).sort();
  const files = names.map((name) => ({
    name,
    content: fs.readFileSync(path.join(dir, name), 'utf8'),
  }));
  res.json({ files });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`FOCUSLOCK server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
