import React, { useRef, useState } from 'react';
import { CalendarPlus, FileImage, ListChecks, Send, Sparkles, TrendingUp } from 'lucide-react';
import { apiRequest } from '../services/api';
import { timeToMinutes, toDateKey } from '../utils/logic';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface AiAssistantViewProps {
  onCreateTasksFromPlan: (
    tasks: Array<{
      title: string;
      category: string;
      estimatedMinutes: number;
      priority: 'low' | 'medium' | 'high' | 'critical';
      verificationType: string;
      scheduledDate: string;
      startTime?: string;
    }>
  ) => Promise<void>;
}

const QUICK_PROMPTS = [
  'What should I do next?',
  'How much did I study this week?',
  'Which subjects need revision?',
  'What tasks are unfinished?',
  'How am I progressing toward my goals?',
];

export const AiAssistantView: React.FC<AiAssistantViewProps> = ({
  onCreateTasksFromPlan,
}) => {
  const [messages, setMessages] = useState<
    Array<{ role: 'user' | 'assistant'; text: string; model?: string }>
  >([]);
  const [input, setInput] = useState('');
  const [fastMode, setFastMode] = useState(false);
  const [includeContext, setIncludeContext] = useState(true);
  const [chatLoading, setChatLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Daily Plan
  const [availHours, setAvailHours] = useState(6);
  const [focusGoal, setFocusGoal] = useState('');
  const [planResult, setPlanResult] = useState<{
    summary: string;
    blocks: Array<{ startTime: string; endTime: string; title: string; category: string; rationale: string }>;
  } | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [confirmApplyPlan, setConfirmApplyPlan] = useState(false);

  // Task Breakdown
  const [breakdownInput, setBreakdownInput] = useState('');
  const [breakdownResult, setBreakdownResult] = useState<{
    overview: string;
    subtasks: Array<{
      title: string;
      category: string;
      estimatedMinutes: number;
      priority: 'low' | 'medium' | 'high' | 'critical';
      verificationType: string;
    }>;
  } | null>(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);

  // Weekly Review
  const [weeklyReport, setWeeklyReport] = useState<string | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);

  // Image Understanding
  const [imgAnalysis, setImgAnalysis] = useState<string | null>(null);
  const [imgLoading, setImgLoading] = useState(false);
  const imgInputRef = useRef<HTMLInputElement | null>(null);

  const sendMessage = async (text: string) => {
    if (!text.trim()) return;
    setError(null);
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setChatLoading(true);
    try {
      const res = await apiRequest<{ reply: string; modelUsed: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text, fastMode, includeContext }),
      });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.reply, model: res.modelUsed },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'FOCUS AI could not respond.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleAnalyzeUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      setImgLoading(true);
      setError(null);
      try {
        const res = await apiRequest<{ summary: string }>('/api/ai/analyze-image', {
          method: 'POST',
          body: JSON.stringify({
            dataUrl: reader.result,
            taskTitle: file.name,
          }),
        });
        setImgAnalysis(res.summary);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Image analysis failed.');
      } finally {
        setImgLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            FOCUS AI Assistant
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Grounded strictly in your saved FOCUSLOCK sessions, missions, habits, and syllabus data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeContext}
              onChange={(e) => setIncludeContext(e.target.checked)}
            />
            Share Workspace Stats with FOCUS AI
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={fastMode}
              onChange={(e) => setFastMode(e.target.checked)}
            />
            Fast Lite Mode (gemini-3.1-flash-lite)
          </label>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Chat Column */}
        <section className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 flex flex-col min-h-[480px]">
          <div className="flex flex-wrap gap-1.5 pb-3 border-b border-zinc-200 dark:border-zinc-800">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                className="min-h-[30px] rounded-lg border border-zinc-200 dark:border-zinc-800 px-2.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto py-4 space-y-3">
            {messages.length === 0 ? (
              <div className="py-12 text-center text-sm text-zinc-500">
                Ask FOCUS AI about your weekly study hours, revision queue, unfinished tasks, or next best action.
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-3.5 text-sm whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'ml-8 bg-[var(--accent)] text-white'
                      : 'mr-8 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {m.text}
                  {m.model && (
                    <div className="mt-1.5 text-[10px] opacity-60 font-mono">{m.model}</div>
                  )}
                </div>
              ))
            )}
            {chatLoading && (
              <div className="mr-8 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs text-zinc-500">
                Analyzing your workspace records...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask FOCUS AI..."
              className="flex-1 min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3.5 text-sm"
            />
            <button
              type="submit"
              disabled={chatLoading}
              aria-label="Send message to FOCUS AI"
              className="min-h-[42px] min-w-[44px] flex items-center justify-center rounded-xl bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* Specialized AI Tools Column */}
        <div className="lg:col-span-5 space-y-5">
          {/* Task Breakdown */}
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold">AI Task Breakdown</h3>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder='e.g. "Prepare for my science exam"'
                value={breakdownInput}
                onChange={(e) => setBreakdownInput(e.target.value)}
                className="flex-1 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <button
                type="button"
                disabled={breakdownLoading}
                onClick={async () => {
                  if (!breakdownInput.trim()) return;
                  setBreakdownLoading(true);
                  setError(null);
                  try {
                    const res = await apiRequest<typeof breakdownResult>('/api/ai/task-breakdown', {
                      method: 'POST',
                      body: JSON.stringify({
                        goalTitle: breakdownInput.trim(),
                        targetDate: toDateKey(new Date()),
                      }),
                    });
                    setBreakdownResult(res);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Breakdown failed.');
                  } finally {
                    setBreakdownLoading(false);
                  }
                }}
                className="min-h-[38px] rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white whitespace-nowrap"
              >
                {breakdownLoading ? 'Splitting...' : 'Break Down'}
              </button>
            </div>
            {breakdownResult && (
              <div className="space-y-2 pt-2">
                <p className="text-xs text-zinc-500">{breakdownResult.overview}</p>
                {breakdownResult.subtasks.map((st, i) => (
                  <div key={i} className="text-xs flex justify-between border-b border-zinc-200 dark:border-zinc-800 py-1.5">
                    <span>{st.title}</span>
                    <span className="font-mono text-zinc-500">{st.estimatedMinutes}m</span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={async () => {
                    const todayStr = toDateKey(new Date());
                    await onCreateTasksFromPlan(
                      breakdownResult.subtasks.map((s) => ({
                        ...s,
                        scheduledDate: todayStr,
                      }))
                    );
                    setBreakdownResult(null);
                    setBreakdownInput('');
                  }}
                  className="w-full min-h-[36px] rounded-xl bg-emerald-600 text-xs font-medium text-white"
                >
                  Add {breakdownResult.subtasks.length} Missions to Today
                </button>
              </div>
            )}
          </section>

          {/* Daily Planning */}
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-sm font-semibold">AI Daily Planning</h3>
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={16}
                value={availHours}
                onChange={(e) => setAvailHours(Number(e.target.value))}
                className="w-20 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs font-mono"
              />
              <input
                type="text"
                placeholder="Focus priority (optional)"
                value={focusGoal}
                onChange={(e) => setFocusGoal(e.target.value)}
                className="flex-1 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
              <button
                type="button"
                disabled={planLoading}
                onClick={async () => {
                  setPlanLoading(true);
                  setError(null);
                  try {
                    const res = await apiRequest<typeof planResult>('/api/ai/daily-plan', {
                      method: 'POST',
                      body: JSON.stringify({ availableHours: availHours, focusGoal, includeContext }),
                    });
                    setPlanResult(res);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Daily plan failed.');
                  } finally {
                    setPlanLoading(false);
                  }
                }}
                className="min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium whitespace-nowrap"
              >
                {planLoading ? 'Planning...' : 'Generate Plan'}
              </button>
            </div>
            {planResult && (
              <div className="space-y-2 pt-1 text-xs">
                <p className="text-zinc-500">{planResult.summary}</p>
                {planResult.blocks.map((b, i) => (
                  <div key={i} className="rounded-lg bg-zinc-50 dark:bg-zinc-900 p-2">
                    <span className="font-mono text-[var(--accent)]">
                      {b.startTime}–{b.endTime}
                    </span>{' '}
                    <span className="font-medium">{b.title}</span>
                  </div>
                ))}
                {planResult.blocks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmApplyPlan(true)}
                    className="w-full min-h-[36px] rounded-xl bg-emerald-600 text-xs font-medium text-white"
                  >
                    Apply {planResult.blocks.length} Blocks to Today&apos;s Schedule
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Weekly Review & Image Understanding */}
          <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-500" />
                <h3 className="text-sm font-semibold">AI Weekly Review & Image Analyzer</h3>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={reviewLoading}
                onClick={async () => {
                  setReviewLoading(true);
                  setError(null);
                  try {
                    const res = await apiRequest<{ report: string }>('/api/ai/weekly-review', {
                      method: 'POST',
                    });
                    setWeeklyReport(res.report);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Weekly review failed.');
                  } finally {
                    setReviewLoading(false);
                  }
                }}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 px-3.5 text-xs font-medium text-white dark:text-zinc-900"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {reviewLoading ? 'Generating...' : 'Generate Weekly Report'}
              </button>

              <button
                type="button"
                disabled={imgLoading}
                onClick={() => imgInputRef.current?.click()}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3.5 text-xs font-medium"
              >
                <FileImage className="h-3.5 w-3.5" />
                {imgLoading ? 'Analyzing...' : 'Analyze Uploaded Photo'}
              </button>
              <input
                ref={imgInputRef}
                type="file"
                accept="image/*"
                onChange={handleAnalyzeUpload}
                className="hidden"
              />
            </div>

            {weeklyReport && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3 text-xs whitespace-pre-wrap leading-relaxed">
                {weeklyReport}
              </div>
            )}
            {imgAnalysis && (
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3 text-xs whitespace-pre-wrap leading-relaxed">
                {imgAnalysis}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmApplyPlan}
        title="Apply AI Plan to Schedule?"
        description={`Create ${planResult?.blocks.length || 0} scheduled mission(s) for today from this AI daily plan?`}
        confirmLabel="Apply Plan"
        onCancel={() => setConfirmApplyPlan(false)}
        onConfirm={async () => {
          if (!planResult) return;
          const todayStr = toDateKey(new Date());
          setConfirmApplyPlan(false);
          await onCreateTasksFromPlan(
            planResult.blocks.map((b) => {
              const startMin = timeToMinutes(b.startTime || '09:00');
              const endMin = timeToMinutes(b.endTime || '09:30');
              const dur = Math.max(15, Math.min(240, endMin > startMin ? endMin - startMin : 45));
              return {
                title: b.title,
                category: b.category || 'Studying',
                estimatedMinutes: dur,
                priority: 'medium',
                verificationType: 'manual',
                scheduledDate: todayStr,
                startTime: b.startTime,
              };
            })
          );
        }}
      />
    </div>
  );
};
