import React from 'react';
import { CheckCircle2, Clock, PauseCircle, X } from 'lucide-react';
import type { CompletedSessionSummary } from '../types/focuslock';
import { formatClockSeconds } from '../utils/logic';

interface SessionSummaryModalProps {
  summary: CompletedSessionSummary | null;
  onClose: () => void;
}

const KIND_LABELS: Record<CompletedSessionSummary['kind'], string> = {
  study: 'Study Session Logged',
  exercise: 'Exercise Session Logged',
  pomodoro: 'Pomodoro Focus Logged',
  task: 'Mission Timer Logged',
};

export const SessionSummaryModal: React.FC<SessionSummaryModalProps> = ({
  summary,
  onClose,
}) => {
  if (!summary) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-summary-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-6 w-6 text-emerald-500 shrink-0" />
            <div>
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {KIND_LABELS[summary.kind]}
              </p>
              <h3
                id="session-summary-title"
                className="text-lg font-semibold text-zinc-900 dark:text-zinc-50"
              >
                {summary.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session summary"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {summary.subtitle && (
          <p className="text-sm text-zinc-600 dark:text-zinc-300">{summary.subtitle}</p>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
              Active Time
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {formatClockSeconds(summary.activeSeconds)}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              <PauseCircle className="h-3.5 w-3.5 text-amber-500" />
              Paused Time
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
              {formatClockSeconds(summary.pausedSeconds)}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3.5 text-xs text-zinc-500 dark:text-zinc-400 space-y-1 font-mono tabular-nums">
          <div className="flex justify-between">
            <span>Started</span>
            <span className="text-zinc-800 dark:text-zinc-200">
              {new Date(summary.startedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Completed</span>
            <span className="text-zinc-800 dark:text-zinc-200">
              {new Date(summary.endedAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
        </div>

        {summary.taskVerificationMessage && (
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs text-indigo-700 dark:text-indigo-300">
            {summary.taskVerificationMessage}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-[var(--accent)] px-4 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          Done
        </button>
      </div>
    </div>
  );
};
