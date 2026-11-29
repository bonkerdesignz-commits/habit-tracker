import React, { useState } from 'react';
import type { DayBreakdown } from '../types/focuslock';
import { addDays, formatDurationMinutes } from '../utils/logic';

export const DailyRingGauge: React.FC<{
  percentage: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}> = ({ percentage, size = 148, strokeWidth = 11, label = 'Complete' }) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-zinc-200 dark:text-zinc-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--accent)"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-300"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-mono text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 tabular-nums">
          {clamped}%
        </span>
        <span className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{label}</span>
      </div>
    </div>
  );
};

export const StudyExerciseBarChart: React.FC<{
  days: DayBreakdown[];
  mode?: 'stacked' | 'study' | 'exercise' | 'grouped';
  onSelectDate?: (date: string) => void;
  selectedDate?: string | null;
}> = ({ days, mode = 'grouped', onSelectDate, selectedDate }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxMinutes = Math.max(
    60,
    ...days.map((d) => {
      if (mode === 'study') return d.studyMinutes;
      if (mode === 'exercise') return d.exerciseMinutes;
      if (mode === 'stacked') return d.combinedMinutes;
      return Math.max(d.studyMinutes, d.exerciseMinutes);
    })
  );

  return (
    <div className="w-full">
      <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-52 pt-6 pb-2">
        {days.map((day, idx) => {
          const studyH = Math.round((day.studyMinutes / maxMinutes) * 144);
          const exH = Math.round((day.exerciseMinutes / maxMinutes) * 144);
          const isSelected = selectedDate === day.date;
          const isHovered = hoveredIdx === idx;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onSelectDate?.(day.date)}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              aria-label={`${day.label} ${day.date}: Study ${day.studyMinutes}m, Exercise ${day.exerciseMinutes}m`}
              className={`group relative flex flex-col items-center justify-end h-full rounded-xl px-1 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                isSelected
                  ? 'bg-zinc-100 dark:bg-zinc-800/80'
                  : 'hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40'
              }`}
            >
              {isHovered && (
                <div className="pointer-events-none absolute -top-2 z-20 whitespace-nowrap rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1 text-[11px] shadow-md font-mono tabular-nums text-zinc-900 dark:text-zinc-100">
                  {formatDurationMinutes(day.studyMinutes)} study · {formatDurationMinutes(day.exerciseMinutes)} ex
                </div>
              )}

              <div className="flex items-end justify-center gap-1 w-full h-36">
                {mode === 'stacked' ? (
                  <div className="w-6 sm:w-8 flex flex-col-reverse justify-start overflow-hidden rounded-t-md bg-zinc-100 dark:bg-zinc-800/60 h-full">
                    <div
                      style={{ height: `${studyH}px` }}
                      className="w-full bg-indigo-500 transition-all duration-300"
                    />
                    <div
                      style={{ height: `${exH}px` }}
                      className="w-full bg-emerald-500 transition-all duration-300"
                    />
                  </div>
                ) : (
                  <>
                    {mode !== 'exercise' && (
                      <div
                        style={{ height: `${Math.max(day.studyMinutes > 0 ? 4 : 0, studyH)}px` }}
                        className="w-2.5 sm:w-3.5 rounded-t-sm bg-indigo-500 transition-all duration-300"
                      />
                    )}
                    {mode !== 'study' && (
                      <div
                        style={{ height: `${Math.max(day.exerciseMinutes > 0 ? 4 : 0, exH)}px` }}
                        className="w-2.5 sm:w-3.5 rounded-t-sm bg-emerald-500 transition-all duration-300"
                      />
                    )}
                  </>
                )}
              </div>

              <span className="mt-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {day.label}
              </span>
              <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                {day.date.slice(5)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-zinc-500 dark:text-zinc-400">
        {mode !== 'exercise' && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-indigo-500" />
            Study Time
          </span>
        )}
        {mode !== 'study' && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Exercise Time
          </span>
        )}
        <span className="ml-auto text-[11px] text-zinc-400 dark:text-zinc-500">
          Click any day to inspect saved sessions
        </span>
      </div>
    </div>
  );
};

export const ActivityHeatmap: React.FC<{
  todayStr: string;
  minutesByDate: Record<string, number>;
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
  weeks?: number;
}> = ({ todayStr, minutesByDate, selectedDate, onSelectDate, weeks = 12 }) => {
  const safeWeeks = Math.max(4, Math.min(52, weeks));
  const totalDays = safeWeeks * 7;
  const startDate = addDays(todayStr, -(totalDays - 1));
  const cells = Array.from({ length: totalDays }, (_, i) => {
    const date = addDays(startDate, i);
    const mins = minutesByDate[date] || 0;
    return { date, mins };
  });

  const getLevelClass = (mins: number) => {
    if (mins <= 0) return 'bg-zinc-200/70 dark:bg-zinc-800/80';
    if (mins < 30) return 'bg-emerald-500/30';
    if (mins < 60) return 'bg-emerald-500/55';
    if (mins < 110) return 'bg-emerald-500/80';
    return 'bg-emerald-500';
  };

  return (
    <div className="w-full overflow-x-auto">
      <div
        className={`grid grid-flow-col grid-rows-7 ${
          safeWeeks > 20 ? 'gap-[2px] min-w-[480px]' : 'gap-1 min-w-[360px]'
        }`}
      >
        {cells.map((c) => (
          <button
            key={c.date}
            type="button"
            onClick={() => onSelectDate(c.date)}
            title={`${c.date}: ${formatDurationMinutes(c.mins)}`}
            aria-label={`${c.date}: ${c.mins} active minutes`}
            className={`${
              safeWeeks > 20 ? 'w-full aspect-square max-w-[13px]' : 'h-4 w-4 sm:h-5 sm:w-5'
            } rounded-[2px] transition-transform hover:scale-110 ${getLevelClass(
              c.mins
            )} ${selectedDate === c.date ? 'ring-2 ring-[var(--accent)] ring-offset-1 dark:ring-offset-zinc-900' : ''}`}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span>Last {safeWeeks} weeks (click any square to inspect)</span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          <span className="h-3 w-3 rounded-[3px] bg-zinc-200/70 dark:bg-zinc-800/80" />
          <span className="h-3 w-3 rounded-[3px] bg-emerald-500/30" />
          <span className="h-3 w-3 rounded-[3px] bg-emerald-500/55" />
          <span className="h-3 w-3 rounded-[3px] bg-emerald-500/80" />
          <span className="h-3 w-3 rounded-[3px] bg-emerald-500" />
          <span>More</span>
        </div>
      </div>
    </div>
  );
};
