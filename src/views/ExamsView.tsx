import React, { useState } from 'react';
import { BookOpen, CalendarClock, GraduationCap, Plus, Trash2 } from 'lucide-react';
import type { DashboardBundle, Exam, TaskPriority } from '../types/focuslock';
import { addDays, toDateKey } from '../utils/logic';

interface ExamsViewProps {
  bundle: DashboardBundle;
  onAddExam: (payload: {
    name: string;
    subjectId: string;
    subjectName: string;
    examDate: string;
    syllabusSummary: string;
    priority: TaskPriority;
  }) => Promise<void>;
  onUpdateExam: (id: string, payload: Partial<Exam>) => Promise<void>;
  onDeleteExam: (id: string) => Promise<void>;
  onAddHomework: (payload: { title: string; subjectName: string; dueDate: string }) => Promise<void>;
  onToggleHomework: (id: string, completed: boolean, submitted: boolean) => Promise<void>;
}

export const ExamsView: React.FC<ExamsViewProps> = ({
  bundle,
  onAddExam,
  onUpdateExam,
  onDeleteExam,
  onAddHomework,
  onToggleHomework,
}) => {
  const todayStr = toDateKey(new Date());
  const [name, setName] = useState('');
  const [subjectId, setSubjectId] = useState(bundle.subjects[0]?.id || '');
  const [examDate, setExamDate] = useState(addDays(todayStr, 14));
  const [syllabusSummary, setSyllabusSummary] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('high');

  const [hwTitle, setHwTitle] = useState('');
  const [hwSubject, setHwSubject] = useState(bundle.subjects[0]?.name || 'General');
  const [hwDue, setHwDue] = useState(addDays(todayStr, 3));

  const sortedExams = [...bundle.exams].sort((a, b) => a.examDate.localeCompare(b.examDate));
  const subjectById = new Map(bundle.subjects.map((s) => [s.id, s]));

  const dueTopics = bundle.subjects.flatMap((s) =>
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
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Exams, Readiness &amp; Revision Queue
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Track exam countdowns, syllabus scope, preparation status, homework deadlines, and due revision topics.
        </p>
      </div>

      {/* Add Exam Form */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const sub = subjectById.get(subjectId);
          await onAddExam({
            name: name.trim(),
            subjectId: sub?.id || '',
            subjectName: sub?.name || 'General',
            examDate,
            syllabusSummary: syllabusSummary.trim(),
            priority,
          });
          setName('');
          setSyllabusSummary('');
        }}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 grid grid-cols-1 sm:grid-cols-6 gap-3"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Exam title (e.g. Organic Chemistry Midterm)"
          className="sm:col-span-2 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
        />
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          aria-label="Exam subject"
          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
        >
          <option value="">General</option>
          {bundle.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={examDate}
          onChange={(e) => setExamDate(e.target.value)}
          aria-label="Exam date"
          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
          aria-label="Exam priority"
          className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
        >
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button
          type="submit"
          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-4 w-4" />
          Add Exam
        </button>
        <input
          type="text"
          value={syllabusSummary}
          onChange={(e) => setSyllabusSummary(e.target.value)}
          placeholder="Syllabus chapters / key exam topics..."
          className="sm:col-span-6 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
        />
      </form>

      {/* Exam Countdown Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sortedExams.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-8 text-center text-sm text-zinc-500">
            No upcoming exams scheduled yet. Add an exam above to start countdown tracking.
          </div>
        ) : (
          sortedExams.map((ex) => {
            const daysLeft = Math.ceil(
              (new Date(ex.examDate).getTime() - new Date(todayStr).getTime()) / 86_400_000
            );
            const subColor = subjectById.get(ex.subjectId)?.color || '#6366F1';
            return (
              <div
                key={ex.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-3 w-3 rounded-full shrink-0"
                        style={{ backgroundColor: subColor }}
                      />
                      <h3 className="text-base font-semibold truncate">{ex.name}</h3>
                    </div>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                        daysLeft <= 3 && daysLeft >= 0
                          ? 'text-red-500'
                          : daysLeft >= 0
                            ? 'text-amber-500'
                            : 'text-zinc-400'
                      }`}
                    >
                      {daysLeft >= 0 ? `${daysLeft}d left` : 'Past'}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500">
                    {ex.subjectName} · {ex.examDate} · <span className="capitalize">{ex.priority}</span>
                  </div>
                  {ex.syllabusSummary && (
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {ex.syllabusSummary}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <select
                    value={ex.prepStatus}
                    aria-label={`Prep status for ${ex.name}`}
                    onChange={(e) =>
                      onUpdateExam(ex.id, {
                        prepStatus: e.target.value as Exam['prepStatus'],
                      })
                    }
                    className="flex-1 min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
                  >
                    <option value="not_started">Not Started</option>
                    <option value="in_progress">In Progress</option>
                    <option value="revision">Revision</option>
                    <option value="ready">Exam Ready</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => onDeleteExam(ex.id)}
                    aria-label={`Delete exam ${ex.name}`}
                    className="p-2 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Homework & Revision Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-base font-semibold">Homework &amp; Assignment Deadlines</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Assignment title..."
              value={hwTitle}
              onChange={(e) => setHwTitle(e.target.value)}
              className="flex-1 min-w-[160px] min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
            />
            <input
              type="text"
              placeholder="Subject"
              value={hwSubject}
              onChange={(e) => setHwSubject(e.target.value)}
              className="w-28 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
            />
            <input
              type="date"
              value={hwDue}
              onChange={(e) => setHwDue(e.target.value)}
              className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                if (!hwTitle.trim()) return;
                await onAddHomework({
                  title: hwTitle.trim(),
                  subjectName: hwSubject.trim() || 'General',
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
              <div key={hw.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <div className={`text-sm font-medium ${hw.completed ? 'line-through text-zinc-400' : ''}`}>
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

        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-amber-500" />
            <h3 className="text-base font-semibold">Revision Queue ({dueTopics.length})</h3>
          </div>
          {dueTopics.length === 0 ? (
            <div className="py-6 text-center text-xs text-zinc-500">
              <GraduationCap className="h-6 w-6 mx-auto mb-2 opacity-40" />
              All spaced-repetition syllabus topics are caught up.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {dueTopics.map(({ subject, chapter, topic }) => (
                <div key={topic.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">{topic.title}</div>
                    <div className="text-xs text-zinc-500">
                      {subject.name} · {chapter.title} · Every {topic.revisionIntervalDays}d
                    </div>
                  </div>
                  <span className="font-mono text-xs text-amber-500">
                    {topic.nextRevisionDate || 'Due'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
