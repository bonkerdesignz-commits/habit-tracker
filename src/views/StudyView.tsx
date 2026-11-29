import React, { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Pause,
  Play,
  Plus,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type {
  ActiveTimerState,
  DashboardBundle,
  Exam,
  StudyTopic,
} from '../types/focuslock';
import {
  addDays,
  calculateTimerElapsedSeconds,
  calculateTimerPausedSeconds,
  formatClockSeconds,
  formatDurationMinutes,
  toDateKey,
} from '../utils/logic';

interface StudyViewProps {
  bundle: DashboardBundle;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  onStartStudyTimer: (opts: {
    minutes: number;
    subjectId: string | null;
    subjectName: string;
    chapterId: string | null;
    chapterTitle: string;
    topicId?: string | null;
    topicTitle?: string;
    taskId: string | null;
    taskTitle: string;
    soundEnabled?: boolean;
  }) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onSaveStudySession: (payload: {
    subjectId: string | null;
    subjectName: string;
    chapterId: string | null;
    chapterTitle: string;
    topicId?: string | null;
    topicTitle?: string;
    taskId: string | null;
    taskTitle: string;
    durationSeconds: number;
    pausedDurationSeconds: number;
    sessionStatus: 'completed' | 'cancelled';
    startedAt: string;
    endedAt: string;
    journalStudied: string;
    journalCompletedChapter: string;
    journalLearned: string;
    journalNeedsRevision: string;
    clientSessionKey: string;
  }) => Promise<void>;
  onAddSubject: (name: string, color: string) => Promise<void>;
  onAddChapter: (subjectId: string, title: string, notes: string) => Promise<void>;
  onAddTopic: (chapterId: string, title: string, intervalDays: number) => Promise<void>;
  onUpdateTopicStatus: (
    topicId: string,
    status: StudyTopic['status'],
    intervalDays: number
  ) => Promise<void>;
  onAddExam: (payload: {
    name: string;
    subjectId: string;
    subjectName: string;
    examDate: string;
    syllabusSummary: string;
    priority: string;
  }) => Promise<void>;
  onUpdateExam: (id: string, payload: Partial<Exam>) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  onAddHomework: (payload: { title: string; subjectName: string; dueDate: string }) => Promise<void>;
  onToggleHomework: (id: string, completed: boolean, submitted: boolean) => Promise<void>;
}

const PRESETS = [5, 10, 15, 25, 30, 45, 60];

export const StudyView: React.FC<StudyViewProps> = ({
  bundle,
  activeTimer,
  nowMs,
  onStartStudyTimer,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onSaveStudySession,
  onAddSubject,
  onAddChapter,
  onAddTopic,
  onUpdateTopicStatus,
  onAddExam,
  onUpdateExam,
  onDeleteExam,
  onAddHomework,
  onToggleHomework,
}) => {
  const [tab, setTab] = useState<'timer' | 'syllabus' | 'exams' | 'journal'>('timer');
  const [jSearch, setJSearch] = useState('');
  const [jSubjectFilter, setJSubjectFilter] = useState('all');
  const [jDateScope, setJDateScope] = useState<'all' | 'today' | '7d'>('all');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    bundle.subjects[0]?.id || ''
  );
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    bundle.subjects[0]?.chapters[0]?.id || ''
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [customMinutes, setCustomMinutes] = useState<number>(25);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Study journal form on finish
  const [journalPromptOpen, setJournalPromptOpen] = useState(false);
  const [pendingFinishSeconds, setPendingFinishSeconds] = useState(0);
  const [pendingPausedSeconds, setPendingPausedSeconds] = useState(0);
  const [pendingClientKey, setPendingClientKey] = useState('');
  const [jStudied, setJStudied] = useState('');
  const [jChapter, setJChapter] = useState('');
  const [jLearned, setJLearned] = useState('');
  const [jRevision, setJRevision] = useState('');

  // Quick creation states
  const [newSubName, setNewSubName] = useState('');
  const [newChapTitle, setNewChapTitle] = useState('');
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicInterval, setNewTopicInterval] = useState(3);
  const [examName, setExamName] = useState('');
  const [examDate, setExamDate] = useState(toDateKey(new Date()));
  const [examSyllabus, setExamSyllabus] = useState('');
  const [hwTitle, setHwTitle] = useState('');
  const [hwDue, setHwDue] = useState(toDateKey(new Date()));

  const selectedSubject =
    bundle.subjects.find((s) => s.id === selectedSubjectId) || bundle.subjects[0] || null;
  const selectedChapter =
    selectedSubject?.chapters.find((c) => c.id === selectedChapterId) ||
    selectedSubject?.chapters[0] ||
    null;
  const selectedTopic =
    selectedChapter?.topics.find((t) => t.id === selectedTopicId) || null;

  const linkableTasks = bundle.tasks.filter((t) => t.state !== 'completed');
  const selectedTask = linkableTasks.find((t) => t.id === selectedTaskId) || null;

  const isStudyTimer =
    activeTimer?.kind === 'study' || activeTimer?.kind === 'task';
  const elapsedSeconds =
    isStudyTimer && activeTimer ? calculateTimerElapsedSeconds(activeTimer, nowMs) : 0;
  const pausedSeconds =
    isStudyTimer && activeTimer ? calculateTimerPausedSeconds(activeTimer, nowMs) : 0;
  const remainingSeconds =
    isStudyTimer && activeTimer
      ? Math.max(0, activeTimer.targetSeconds - elapsedSeconds)
      : customMinutes * 60;
  const progressPct =
    isStudyTimer && activeTimer
      ? Math.min(
          100,
          Math.round((elapsedSeconds / Math.max(1, activeTimer.targetSeconds)) * 100)
        )
      : 0;

  const todayStr = toDateKey(new Date());
  const todayStudyMinutes = Math.round(
    bundle.studySessions
      .filter((s) => s.date === todayStr && s.sessionStatus !== 'cancelled')
      .reduce((acc, s) => acc + s.durationSeconds, 0) / 60
  );

  const handleEndAndJournal = () => {
    if (!isStudyTimer || !activeTimer) return;
    const now = Date.now();
    const activeElapsed = Math.max(1, calculateTimerElapsedSeconds(activeTimer, now));
    const pausedElapsed = calculateTimerPausedSeconds(activeTimer, now);
    setPendingFinishSeconds(activeElapsed);
    setPendingPausedSeconds(pausedElapsed);
    setPendingClientKey(activeTimer.id);
    setJChapter(activeTimer.chapterTitle || '');
    setJournalPromptOpen(true);
  };

  const handleConfirmSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTimer) return;
    await onSaveStudySession({
      subjectId: activeTimer.subjectId,
      subjectName: activeTimer.subjectName || 'General Study',
      chapterId: activeTimer.chapterId,
      chapterTitle: activeTimer.chapterTitle,
      topicId: activeTimer.topicId || null,
      topicTitle: activeTimer.topicTitle || '',
      taskId: activeTimer.taskId,
      taskTitle: activeTimer.taskTitle,
      durationSeconds: pendingFinishSeconds,
      pausedDurationSeconds: pendingPausedSeconds,
      sessionStatus: 'completed',
      startedAt: new Date(activeTimer.startedAtMs).toISOString(),
      endedAt: new Date().toISOString(),
      journalStudied: jStudied,
      journalCompletedChapter: jChapter,
      journalLearned: jLearned,
      journalNeedsRevision: jRevision,
      clientSessionKey: pendingClientKey,
    });
    setJournalPromptOpen(false);
    setJStudied('');
    setJLearned('');
    setJRevision('');
    onResetTimer();
  };

  const revisionDueTopics = bundle.subjects.flatMap((s) =>
    s.chapters.flatMap((c) =>
      c.topics
        .filter(
          (t) =>
            t.status === 'needs_revision' ||
            (t.nextRevisionDate && t.nextRevisionDate <= todayStr)
        )
        .map((t) => ({ subject: s, chapter: c, topic: t }))
    )
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Study, Exams & Syllabus
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Active study timer linked to subjects, chapters, topics, and missions with persistent state and journal logs.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-x-auto max-w-full">
          {(
            [
              ['timer', 'Study Timer'],
              ['syllabus', 'Subjects & Syllabus'],
              ['exams', 'Exams & Homework'],
              ['journal', 'Session History'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap ${
                tab === id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'timer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {isStudyTimer && activeTimer
                  ? `${activeTimer.kind === 'task' ? 'Mission Timer' : 'Study Timer'} · ${
                      activeTimer.status === 'paused' ? 'Paused' : 'Running'
                    }`
                  : 'Active Study Timer (Paused time excluded)'}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setSoundEnabled((s) => !s)}
                  aria-label="Toggle completion sound"
                  className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-indigo-500" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  {soundEnabled ? 'Sound On' : 'Muted'}
                </button>
                <span className="font-mono text-xs text-indigo-500 tabular-nums">
                  Today: {formatDurationMinutes(todayStudyMinutes)}
                </span>
              </div>
            </div>

            <div className="mt-6 text-center">
              <div
                data-testid="study-timer-countdown"
                className="font-mono text-5xl sm:text-6xl font-bold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50"
              >
                {formatClockSeconds(remainingSeconds)}
              </div>
              <div className="mt-2 font-mono text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                Active: {formatClockSeconds(elapsedSeconds)} · Paused: {formatClockSeconds(pausedSeconds)} · {progressPct}%
              </div>
              {isStudyTimer && activeTimer && (
                <p className="mt-2 text-sm font-medium text-indigo-500">
                  {activeTimer.subjectName || 'Study Session'}
                  {activeTimer.chapterTitle ? ` · ${activeTimer.chapterTitle}` : ''}
                  {activeTimer.topicTitle ? ` · ${activeTimer.topicTitle}` : ''}
                  {activeTimer.taskTitle ? ` · Task: ${activeTimer.taskTitle}` : ''}
                </p>
              )}
            </div>

            <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {!isStudyTimer && (
              <div className="mt-6 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="study-sub-sel" className="block text-xs font-medium text-zinc-500">
                      Subject
                    </label>
                    <select
                      id="study-sub-sel"
                      value={selectedSubject?.id || ''}
                      onChange={(e) => {
                        setSelectedSubjectId(e.target.value);
                        const sub = bundle.subjects.find((s) => s.id === e.target.value);
                        setSelectedChapterId(sub?.chapters[0]?.id || '');
                        setSelectedTopicId('');
                      }}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                    >
                      {bundle.subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="study-chap-sel" className="block text-xs font-medium text-zinc-500">
                      Chapter
                    </label>
                    <select
                      id="study-chap-sel"
                      value={selectedChapter?.id || ''}
                      onChange={(e) => {
                        setSelectedChapterId(e.target.value);
                        setSelectedTopicId('');
                      }}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                    >
                      <option value="">General Chapter</option>
                      {(selectedSubject?.chapters || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="study-topic-sel" className="block text-xs font-medium text-zinc-500">
                      Topic (Optional)
                    </label>
                    <select
                      id="study-topic-sel"
                      value={selectedTopic?.id || ''}
                      onChange={(e) => setSelectedTopicId(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                    >
                      <option value="">Any / General Topic</option>
                      {(selectedChapter?.topics || []).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="study-task-sel" className="block text-xs font-medium text-zinc-500">
                      Link Mission / Task (Optional)
                    </label>
                    <select
                      id="study-task-sel"
                      value={selectedTaskId}
                      onChange={(e) => setSelectedTaskId(e.target.value)}
                      className="mt-1 w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                    >
                      <option value="">Unlinked Study Session</option>
                      {linkableTasks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCustomMinutes(m)}
                      className={`min-h-[38px] rounded-xl border px-3 text-xs font-mono font-medium tabular-nums ${
                        customMinutes === m
                          ? 'border-indigo-500 bg-indigo-500/15 text-indigo-500'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={customMinutes}
                    onChange={(e) => setCustomMinutes(Math.max(1, Number(e.target.value)))}
                    aria-label="Custom study duration in minutes"
                    className="w-20 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {!isStudyTimer ? (
                <button
                  type="button"
                  onClick={() =>
                    onStartStudyTimer({
                      minutes: customMinutes,
                      subjectId: selectedSubject?.id || null,
                      subjectName: selectedSubject?.name || 'General Study',
                      chapterId: selectedChapter?.id || null,
                      chapterTitle: selectedChapter?.title || '',
                      topicId: selectedTopic?.id || null,
                      topicTitle: selectedTopic?.title || '',
                      taskId: selectedTask?.id || null,
                      taskTitle: selectedTask?.title || '',
                      soundEnabled,
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  <Play className="h-4 w-4" />
                  Start Study Session
                </button>
              ) : (
                <>
                  {activeTimer?.status === 'running' ? (
                    <button
                      type="button"
                      onClick={onPauseTimer}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-5 py-2.5 text-sm font-medium"
                    >
                      <Pause className="h-4 w-4" />
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onResumeTimer}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white"
                    >
                      <Play className="h-4 w-4" />
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleEndAndJournal}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
                  >
                    <Square className="h-4 w-4" />
                    Finish & Save Session
                  </button>
                  <button
                    type="button"
                    onClick={onResetTimer}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-500 hover:text-red-500"
                  >
                    <XCircle className="h-4 w-4" />
                    Cancel
                  </button>
                </>
              )}
            </div>

            {journalPromptOpen && (
              <form
                onSubmit={handleConfirmSaveSession}
                className="mt-6 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold">
                    Study Journal ({formatClockSeconds(pendingFinishSeconds)} active)
                  </h4>
                  <span className="font-mono text-xs text-zinc-500">
                    Paused: {formatClockSeconds(pendingPausedSeconds)}
                  </span>
                </div>
                <input
                  type="text"
                  placeholder="What did you study?"
                  value={jStudied}
                  onChange={(e) => setJStudied(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm"
                />
                <input
                  type="text"
                  placeholder="Which chapter did you complete?"
                  value={jChapter}
                  onChange={(e) => setJChapter(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm"
                />
                <input
                  type="text"
                  placeholder="What did you learn?"
                  value={jLearned}
                  onChange={(e) => setJLearned(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm"
                />
                <input
                  type="text"
                  placeholder="What needs revision?"
                  value={jRevision}
                  onChange={(e) => setJRevision(e.target.value)}
                  className="w-full min-h-[38px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setJournalPromptOpen(false)}
                    className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-zinc-500"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="min-h-[38px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white"
                  >
                    Save Study Session
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Revision Due Queue & Subject Totals */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5">
              <div className="flex items-center gap-2 mb-3">
                <CalendarClock className="h-4 w-4 text-indigo-500" />
                <h3 className="text-sm font-semibold">Spaced-Repetition Revisions Due</h3>
              </div>
              {revisionDueTopics.length === 0 ? (
                <p className="text-xs text-zinc-500">All revision intervals are up to date.</p>
              ) : (
                <div className="space-y-2">
                  {revisionDueTopics.map(({ subject, chapter, topic }) => (
                    <div
                      key={topic.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{topic.title}</div>
                        <div className="text-xs text-zinc-500 truncate">
                          {subject.name} · {chapter.title} · Interval {topic.revisionIntervalDays}d
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateTopicStatus(
                            topic.id,
                            'completed',
                            Math.min(30, topic.revisionIntervalDays * 2)
                          )
                        }
                        className="min-h-[32px] rounded-lg bg-emerald-500/15 px-2.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap"
                      >
                        Mark Revised
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5">
              <h3 className="text-sm font-semibold mb-3">Subject Progress</h3>
              <div className="space-y-3">
                {bundle.subjects.map((s) => {
                  const allTopics = s.chapters.flatMap((c) => c.topics);
                  const done = allTopics.filter((t) => t.status === 'completed').length;
                  const pct = allTopics.length ? Math.round((done / allTopics.length) * 100) : 0;
                  const mins = Math.round(
                    bundle.studySessions
                      .filter((ss) => ss.subjectId === s.id && ss.sessionStatus !== 'cancelled')
                      .reduce((a, b) => a + b.durationSeconds, 0) / 60
                  );
                  return (
                    <div key={s.id}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{s.name}</span>
                        <span className="font-mono text-zinc-500 tabular-nums">
                          {formatDurationMinutes(mins)} · {pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'syllabus' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="New subject name (e.g. Physics)"
              className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] px-3.5 text-sm"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newSubName.trim()) return;
                await onAddSubject(newSubName.trim(), '#6366F1');
                setNewSubName('');
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Subject
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {bundle.subjects.map((sub) => (
              <div
                key={sub.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-indigo-500" />
                    <h3 className="text-base font-semibold">{sub.name}</h3>
                  </div>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {sub.chapters.length} chapters
                  </span>
                </div>

                {sub.chapters.map((ch) => (
                  <div
                    key={ch.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5"
                  >
                    <div className="text-sm font-medium">{ch.title}</div>
                    {ch.notes && <p className="text-xs text-zinc-500">{ch.notes}</p>}
                    <div className="space-y-1.5">
                      {ch.topics.map((tp) => (
                        <div key={tp.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">{tp.title}</span>
                          <select
                            value={tp.status}
                            aria-label={`Status for topic ${tp.title}`}
                            onChange={(e) =>
                              onUpdateTopicStatus(
                                tp.id,
                                e.target.value as StudyTopic['status'],
                                tp.revisionIntervalDays
                              )
                            }
                            className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2 py-1 text-xs"
                          >
                            <option value="not_started">Not started</option>
                            <option value="learning">Learning</option>
                            <option value="completed">Completed</option>
                            <option value="needs_revision">Needs revision</option>
                          </select>
                        </div>
                      ))}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Add topic..."
                        value={selectedChapterId === ch.id ? newTopicTitle : ''}
                        onFocus={() => setSelectedChapterId(ch.id)}
                        onChange={(e) => {
                          setSelectedChapterId(ch.id);
                          setNewTopicTitle(e.target.value);
                        }}
                        className="flex-1 min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={newTopicInterval}
                        onChange={(e) => setNewTopicInterval(Number(e.target.value))}
                        title="Revision interval days"
                        className="w-14 min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs font-mono"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (!newTopicTitle.trim()) return;
                          await onAddTopic(ch.id, newTopicTitle.trim(), newTopicInterval);
                          setNewTopicTitle('');
                        }}
                        className="min-h-[34px] rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 text-xs font-medium text-white dark:text-zinc-900"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                ))}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Add chapter..."
                    value={selectedSubjectId === sub.id ? newChapTitle : ''}
                    onFocus={() => setSelectedSubjectId(sub.id)}
                    onChange={(e) => {
                      setSelectedSubjectId(sub.id);
                      setNewChapTitle(e.target.value);
                    }}
                    className="flex-1 min-h-[36px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newChapTitle.trim()) return;
                      await onAddChapter(sub.id, newChapTitle.trim(), '');
                      setNewChapTitle('');
                    }}
                    className="min-h-[36px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium"
                  >
                    + Chapter
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'exams' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4">
            <h3 className="text-base font-semibold">Exam Countdown Tracker</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Exam name"
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <input
                type="text"
                placeholder="Syllabus scope"
                value={examSyllabus}
                onChange={(e) => setExamSyllabus(e.target.value)}
                className="sm:col-span-2 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!examName.trim()) return;
                  await onAddExam({
                    name: examName.trim(),
                    subjectId: selectedSubject?.id || '',
                    subjectName: selectedSubject?.name || 'General',
                    examDate,
                    syllabusSummary: examSyllabus,
                    priority: 'high',
                  });
                  setExamName('');
                  setExamSyllabus('');
                }}
                className="sm:col-span-2 min-h-[38px] rounded-xl bg-[var(--accent)] text-xs font-medium text-white"
              >
                Add Exam
              </button>
            </div>

            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {bundle.exams.map((ex) => {
                const daysLeft = Math.ceil(
                  (new Date(ex.examDate).getTime() - new Date(todayStr).getTime()) / 86_400_000
                );
                return (
                  <div key={ex.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-medium">{ex.name}</div>
                      <div className="text-xs text-zinc-500">
                        {ex.subjectName} · {ex.examDate} · {ex.syllabusSummary}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={ex.prepStatus}
                        aria-label={`Prep status for ${ex.name}`}
                        onChange={(e) =>
                          onUpdateExam(ex.id, {
                            prepStatus: e.target.value as Exam['prepStatus'],
                          })
                        }
                        className="min-h-[32px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2 text-xs"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="revision">Revision</option>
                        <option value="ready">Exam Ready</option>
                      </select>
                      <span className="font-mono text-sm font-bold text-amber-500 tabular-nums">
                        {daysLeft >= 0 ? `${daysLeft}d left` : 'Past'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteExam(ex.id)}
                        aria-label={`Delete exam ${ex.name}`}
                        className="p-1.5 text-zinc-400 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4">
            <h3 className="text-base font-semibold">Homework Tracker</h3>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Homework assignment"
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                className="flex-1 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <input
                type="date"
                value={hwDue}
                onChange={(e) => setHwDue(e.target.value)}
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!hwTitle.trim()) return;
                  await onAddHomework({
                    title: hwTitle.trim(),
                    subjectName: selectedSubject?.name || 'General',
                    dueDate: hwDue,
                  });
                  setHwTitle('');
                }}
                className="min-h-[38px] rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white"
              >
                Add
              </button>
            </div>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {bundle.homework.map((hw) => (
                <div key={hw.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div
                      className={`text-sm font-medium ${
                        hw.completed ? 'line-through text-zinc-400' : ''
                      }`}
                    >
                      {hw.title}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {hw.subjectName} · Due {hw.dueDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleHomework(hw.id, !hw.completed, hw.submitted)}
                      className="min-h-[32px] rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 text-xs"
                    >
                      {hw.completed ? 'Completed' : 'Mark Done'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleHomework(hw.id, true, !hw.submitted)}
                      className={`min-h-[32px] rounded-lg px-2.5 text-xs ${
                        hw.submitted
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'border border-zinc-200 dark:border-zinc-700 text-zinc-500'
                      }`}
                    >
                      {hw.submitted ? 'Submitted' : 'Submit'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'journal' && (() => {
        const weekCutoff = addDays(todayStr, -6);
        const filteredSessions = bundle.studySessions.filter((ss) => {
          if (jSubjectFilter !== 'all' && ss.subjectName !== jSubjectFilter) return false;
          if (jDateScope === 'today' && ss.date !== todayStr) return false;
          if (jDateScope === '7d' && ss.date < weekCutoff) return false;
          if (jSearch.trim()) {
            const q = jSearch.toLowerCase();
            const hay = `${ss.subjectName} ${ss.chapterTitle} ${ss.topicTitle || ''} ${ss.taskTitle} ${ss.journalStudied} ${ss.journalLearned}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });
        const totalFilteredMins = Math.round(
          filteredSessions.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
        );
        const subjectChoices = Array.from(new Set(bundle.studySessions.map((s) => s.subjectName))).filter(Boolean);

        return (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <input
                  type="text"
                  value={jSearch}
                  onChange={(e) => setJSearch(e.target.value)}
                  placeholder="Search study logs..."
                  aria-label="Search study logs"
                  className="min-w-[180px] flex-1 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                />
                <select
                  value={jSubjectFilter}
                  onChange={(e) => setJSubjectFilter(e.target.value)}
                  aria-label="Filter study logs by subject"
                  className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                >
                  <option value="all">All Subjects</option>
                  {subjectChoices.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
                <select
                  value={jDateScope}
                  onChange={(e) => setJDateScope(e.target.value as 'all' | 'today' | '7d')}
                  aria-label="Filter study logs by date range"
                  className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                </select>
              </div>
              <span className="font-mono text-xs font-semibold text-indigo-500 tabular-nums shrink-0">
                {filteredSessions.length} sessions · {formatDurationMinutes(totalFilteredMins)}
              </span>
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] divide-y divide-zinc-200 dark:divide-zinc-800">
              {filteredSessions.length === 0 ? (
                <p className="p-6 text-center text-xs text-zinc-500">
                  No study sessions match the selected filters.
                </p>
              ) : (
                filteredSessions.map((ss) => (
                  <div
                    key={ss.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-sm font-medium">
                        {ss.subjectName}
                        {ss.chapterTitle ? ` · ${ss.chapterTitle}` : ''}
                        {ss.topicTitle ? ` · ${ss.topicTitle}` : ''}
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                        {ss.journalStudied || ss.journalLearned || ss.taskTitle || 'Recorded study block'}
                        {ss.pausedDurationSeconds && ss.pausedDurationSeconds > 0
                          ? ` · Paused ${formatClockSeconds(ss.pausedDurationSeconds)}`
                          : ''}
                      </p>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums text-zinc-500">
                      <div className="text-sm font-semibold text-indigo-500">
                        {formatClockSeconds(ss.durationSeconds)}
                      </div>
                      <div>{ss.date}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
