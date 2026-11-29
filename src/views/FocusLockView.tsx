import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Code2,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Square,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  ActiveTimerState,
  DashboardBundle,
  FocusSession,
} from '../types/focuslock';
import {
  calculateTimerElapsedSeconds,
  evaluateFocusLockStatus,
  formatClockSeconds,
  formatDurationMinutes,
  toDateKey,
} from '../utils/logic';

const SUPPORTED_APPS = [
  'Instagram',
  'YouTube',
  'TikTok',
  'Snapchat',
  'Reddit',
  'X / Twitter',
  'Discord',
  'Netflix',
  'Mobile Games',
];

interface FocusLockViewProps {
  bundle: DashboardBundle;
  activeTimer: ActiveTimerState | null;
  nowMs: number;
  onUpdateFocusLock: (payload: Record<string, unknown>) => Promise<void>;
  onEmergencyUnlock: (reason: string) => Promise<void>;
  onLogDistraction: (payload: {
    appName: string;
    minutesSpent: number;
    dailyLimitMinutes: number;
    focusInterruptions: number;
  }) => Promise<void>;
  onStartPomodoro: (opts: {
    mode: FocusSession['mode'];
    focusMinutes: number;
    breakMinutes: number;
    label: string;
  }) => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onResetTimer: () => void;
  onSaveFocusSession: (payload: {
    mode: FocusSession['mode'];
    focusMinutes: number;
    breakMinutes: number;
    actualFocusSeconds: number;
    startedAt: string;
    endedAt: string;
    label: string;
    clientSessionKey: string;
  }) => Promise<void>;
}

export const FocusLockView: React.FC<FocusLockViewProps> = ({
  bundle,
  activeTimer,
  nowMs,
  onUpdateFocusLock,
  onEmergencyUnlock,
  onLogDistraction,
  onStartPomodoro,
  onPauseTimer,
  onResumeTimer,
  onResetTimer,
  onSaveFocusSession,
}) => {
  const [subTab, setSubTab] = useState<'lock' | 'pomodoro' | 'distractions' | 'native'>('lock');
  const todayStr = toDateKey(new Date());
  const lockStatus = evaluateFocusLockStatus(bundle.focusLock, bundle.tasks, todayStr, nowMs);

  // Emergency override modal
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);

  // Pomodoro controls
  const [pomoMode, setPomoMode] = useState<FocusSession['mode']>('25/5');
  const [pomoFocusMins, setPomoFocusMins] = useState(25);
  const [pomoBreakMins, setPomoBreakMins] = useState(5);
  const [pomoLabel, setPomoLabel] = useState('Deep Work Block');
  const [ambientOn, setAmbientOn] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseNodeRef = useRef<AudioNode | null>(null);

  // Distraction logging
  const [dApp, setDApp] = useState('YouTube');
  const [dMins, setDMins] = useState(15);
  const [dLimit, setDLimit] = useState(30);
  const [dInt, setDInt] = useState(0);

  // Native Android Kotlin files
  const [nativeFiles, setNativeFiles] = useState<Array<{ name: string; content: string }>>([]);
  const [selectedNativeIdx, setSelectedNativeIdx] = useState(0);

  useEffect(() => {
    if (subTab === 'native' && nativeFiles.length === 0) {
      fetch('/api/native-android')
        .then((r) => r.json())
        .then((data: { files?: Array<{ name: string; content: string }> }) => {
          setNativeFiles(data.files || []);
        })
        .catch(() => {});
    }
  }, [subTab, nativeFiles.length]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const toggleAmbientNoise = () => {
    if (ambientOn) {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
      setAmbientOn(false);
      return;
    }

    try {
      const ctx = new AudioContext();
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 1.5;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0.08;
      source.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      audioCtxRef.current = ctx;
      noiseNodeRef.current = source;
      setAmbientOn(true);
    } catch {
      setAmbientOn(false);
    }
  };

  const toggleBlockedApp = (appName: string) => {
    const current = new Set(bundle.focusLock.blockedApps);
    if (current.has(appName)) current.delete(appName);
    else current.add(appName);
    onUpdateFocusLock({ blockedApps: Array.from(current) });
  };

  const isPomo = activeTimer?.kind === 'pomodoro';
  const elapsedSecs = isPomo ? calculateTimerElapsedSeconds(activeTimer, nowMs) : 0;
  const remainingSecs = isPomo
    ? Math.max(0, activeTimer.targetSeconds - elapsedSecs)
    : pomoFocusMins * 60;

  return (
    <div className="space-y-6">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Focus Lock, Pomodoro & Digital Wellbeing
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Gate distracting applications behind daily mission completion, run focus intervals, and audit screen-time.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-x-auto max-w-full shrink-0">
          {(
            [
              ['lock', 'Focus Lock'],
              ['pomodoro', 'Pomodoro Timer'],
              ['distractions', 'Distraction Tracker'],
              ['native', 'Android & iOS Native'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                subTab === id
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                  : 'text-zinc-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'lock' && (
        <div className="space-y-6">
          {/* Status Banner */}
          <div
            className={`rounded-2xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              lockStatus.lockActive
                ? 'border-amber-500/30 bg-amber-500/10'
                : 'border-emerald-500/30 bg-emerald-500/10'
            }`}
          >
            <div className="flex items-start gap-3">
              {lockStatus.lockActive ? (
                <Lock className="h-6 w-6 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <Unlock className="h-6 w-6 text-emerald-500 shrink-0 mt-0.5" />
              )}
              <div>
                <h3 className="text-lg font-semibold">
                  Focus Lock Status: {lockStatus.statusLabel}
                </h3>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
                  {lockStatus.requirementsSatisfied
                    ? 'All required daily missions are complete. Restricted apps are unlocked.'
                    : `${lockStatus.remainingUnlockTasks.length} required mission(s) remaining before apps unlock automatically.`}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onUpdateFocusLock({ isEnabled: !bundle.focusLock.isEnabled })}
                className="min-h-[40px] rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#131519] px-4 text-xs font-medium"
              >
                {bundle.focusLock.isEnabled ? 'Disable Lock' : 'Enable Lock'}
              </button>
              {lockStatus.lockActive && (
                <button
                  type="button"
                  onClick={() => {
                    setOverrideError(null);
                    setOverrideOpen(true);
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-medium text-white hover:bg-amber-700"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Emergency Override
                </button>
              )}
            </div>
          </div>

          {/* Web Platform Honesty Notice */}
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-4 flex items-start gap-3">
            <Smartphone className="h-5 w-5 text-[var(--accent)] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              <strong className="text-zinc-900 dark:text-zinc-100">Platform Capability Note:</strong>{' '}
              Standard web browsers cannot terminate or block other installed OS applications. This web console configures your lock policy, tracks unlock missions, and synchronizes state with the{' '}
              <button
                type="button"
                onClick={() => setSubTab('native')}
                className="text-[var(--accent)] hover:underline font-medium"
              >
                Native Android AccessibilityService module
              </button>{' '}
              (and Apple FamilyControls / ManagedSettings on iOS). Essential dialer & emergency services are never locked.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* App Selection & Schedule */}
            <section className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold">Restricted Applications</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Selected apps remain restricted by the native companion until required missions complete.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {SUPPORTED_APPS.map((app) => {
                  const active = bundle.focusLock.blockedApps.includes(app);
                  return (
                    <button
                      key={app}
                      type="button"
                      onClick={() => toggleBlockedApp(app)}
                      className={`min-h-[42px] rounded-xl border px-3 text-xs font-medium text-left flex items-center justify-between transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <span className="truncate">{app}</span>
                      <span>{active ? 'Locked' : 'Allowed'}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div>
                  <label htmlFor="fl-mode" className="block text-xs text-zinc-500">
                    Lock Mode
                  </label>
                  <select
                    id="fl-mode"
                    value={bundle.focusLock.mode}
                    onChange={(e) => onUpdateFocusLock({ mode: e.target.value })}
                    className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                  >
                    <option value="daily">Daily until missions done</option>
                    <option value="scheduled">Scheduled window</option>
                    <option value="manual">Manual toggle</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fl-start" className="block text-xs text-zinc-500">
                    Schedule Start
                  </label>
                  <input
                    id="fl-start"
                    type="time"
                    value={bundle.focusLock.scheduleStart}
                    onChange={(e) => onUpdateFocusLock({ scheduleStart: e.target.value })}
                    className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="fl-end" className="block text-xs text-zinc-500">
                    Schedule End
                  </label>
                  <input
                    id="fl-end"
                    type="time"
                    value={bundle.focusLock.scheduleEnd}
                    onChange={(e) => onUpdateFocusLock({ scheduleEnd: e.target.value })}
                    className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
                  />
                </div>
              </div>

              <div className="text-xs text-zinc-500">
                Essential Apps Always Excluded:{' '}
                <span className="text-zinc-800 dark:text-zinc-200 font-medium">
                  {bundle.focusLock.essentialApps.join(', ')}
                </span>
              </div>
            </section>

            {/* Unlock Conditions */}
            <section className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                <h3 className="text-base font-semibold">Today&apos;s Unlock Conditions</h3>
              </div>
              {lockStatus.remainingUnlockTasks.length === 0 ? (
                <p className="text-sm text-emerald-500">
                  All required unlock missions for today are verified complete.
                </p>
              ) : (
                <div className="space-y-2">
                  {lockStatus.remainingUnlockTasks.map((t) => {
                    const verLabel: Record<string, string> = {
                      study_timer: 'Study Timer',
                      exercise_timer: 'Exercise Timer',
                      photo: 'Photo Proof',
                      screenshot: 'Screenshot Proof',
                      checkbox: 'Checkbox',
                      none: 'Standard',
                    };
                    return (
                      <div
                        key={t.id}
                        className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-medium truncate">{t.title}</span>
                        <span className="text-zinc-500 shrink-0">
                          {verLabel[t.verificationType] || t.verificationType}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {bundle.focusLock.lastEmergencyReason && (
                <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
                  Last emergency override: &ldquo;{bundle.focusLock.lastEmergencyReason}&rdquo;
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {subTab === 'pomodoro' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500">
                Focus & Break Timer (Breaks are never counted as study time)
              </span>
              <button
                type="button"
                onClick={toggleAmbientNoise}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 text-xs"
              >
                {ambientOn ? <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" /> : <VolumeX className="h-3.5 w-3.5" />}
                {ambientOn ? 'Ambient Brown Noise On' : 'Ambient Audio Off'}
              </button>
            </div>

            <div className="text-center">
              <div className="font-mono text-6xl font-bold tabular-nums">
                {formatClockSeconds(remainingSecs)}
              </div>
              <p className="mt-2 text-xs text-zinc-500">
                {isPomo && activeTimer
                  ? `${activeTimer.pomodoroMode} · ${activeTimer.taskTitle || 'Focus Interval'}`
                  : `Mode: ${pomoMode} (${pomoFocusMins}m focus / ${pomoBreakMins}m break)`}
              </p>
            </div>

            {!isPomo && (
              <div className="space-y-3">
                <div className="flex flex-wrap justify-center gap-2">
                  {(
                    [
                      ['25/5', 25, 5],
                      ['50/10', 50, 10],
                      ['45/15', 45, 15],
                      ['custom', pomoFocusMins, pomoBreakMins],
                    ] as const
                  ).map(([m, f, b]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setPomoMode(m);
                        if (m !== 'custom') {
                          setPomoFocusMins(f);
                          setPomoBreakMins(b);
                        }
                      }}
                      className={`min-h-[38px] rounded-xl border px-3.5 text-xs font-mono ${
                        pomoMode === m
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      {m === 'custom' ? 'Custom' : m}
                    </button>
                  ))}
                </div>
                {pomoMode === 'custom' && (
                  <div className="flex justify-center gap-3">
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={pomoFocusMins}
                      onChange={(e) => setPomoFocusMins(Number(e.target.value))}
                      aria-label="Custom focus minutes"
                      className="w-24 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs font-mono"
                    />
                    <input
                      type="number"
                      min={1}
                      max={45}
                      value={pomoBreakMins}
                      onChange={(e) => setPomoBreakMins(Number(e.target.value))}
                      aria-label="Custom break minutes"
                      className="w-24 min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs font-mono"
                    />
                  </div>
                )}
                <input
                  type="text"
                  value={pomoLabel}
                  onChange={(e) => setPomoLabel(e.target.value)}
                  placeholder="Session focus label"
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                />
              </div>
            )}

            <div className="flex justify-center gap-3">
              {!isPomo ? (
                <button
                  type="button"
                  onClick={() =>
                    onStartPomodoro({
                      mode: pomoMode,
                      focusMinutes: pomoFocusMins,
                      breakMinutes: pomoBreakMins,
                      label: pomoLabel,
                    })
                  }
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-6 text-sm font-medium text-white"
                >
                  <Play className="h-4 w-4" />
                  Start Focus Interval
                </button>
              ) : (
                <>
                  {activeTimer.status === 'running' ? (
                    <button
                      type="button"
                      onClick={onPauseTimer}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-5 text-sm font-medium"
                    >
                      <Pause className="h-4 w-4" />
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onResumeTimer}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-medium text-white"
                    >
                      <Play className="h-4 w-4" />
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const secs = Math.max(1, calculateTimerElapsedSeconds(activeTimer, Date.now()));
                      await onSaveFocusSession({
                        mode: activeTimer.pomodoroMode,
                        focusMinutes: Math.round(activeTimer.targetSeconds / 60),
                        breakMinutes: Math.round(activeTimer.breakSeconds / 60),
                        actualFocusSeconds: secs,
                        startedAt: new Date(activeTimer.startedAtMs).toISOString(),
                        endedAt: new Date().toISOString(),
                        label: activeTimer.taskTitle || 'Focus Session',
                        clientSessionKey: activeTimer.id,
                      });
                      onResetTimer();
                    }}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-medium text-white"
                  >
                    <Square className="h-4 w-4" />
                    Save Focus Block
                  </button>
                  <button
                    type="button"
                    onClick={onResetTimer}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 text-sm text-zinc-500"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-3">
            <h3 className="text-base font-semibold">Saved Focus Intervals</h3>
            <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {bundle.focusSessions.map((fs) => (
                <div key={fs.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-medium">{fs.label || 'Focus Session'}</div>
                    <div className="text-zinc-500">
                      {fs.date} · {fs.mode}
                    </div>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-[var(--accent)]">
                    {formatDurationMinutes(Math.round(fs.actualFocusSeconds / 60))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'distractions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4">
            <h3 className="text-base font-semibold">Digital Wellbeing & App Usage Limits</h3>
            <p className="text-xs text-zinc-500">
              On Android, `UsageStatsManager` supplies daily app foreground minutes after you grant Usage Access. Here you can inspect and log app usage goals.
            </p>
            <div className="space-y-3">
              {bundle.distractions.map((d) => {
                const pct = Math.min(100, Math.round((d.minutesSpent / Math.max(1, d.dailyLimitMinutes)) * 100));
                const over = d.minutesSpent > d.dailyLimitMinutes;
                return (
                  <div key={d.id} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">{d.appName}</span>
                      <span className={`font-mono tabular-nums ${over ? 'text-red-500 font-semibold' : 'text-zinc-500'}`}>
                        {d.minutesSpent}m / {d.dailyLimitMinutes}m limit · {d.focusInterruptions} interruptions
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-[var(--accent)]'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onLogDistraction({
                appName: dApp,
                minutesSpent: dMins,
                dailyLimitMinutes: dLimit,
                focusInterruptions: dInt,
              });
            }}
            className="lg:col-span-5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-3"
          >
            <h3 className="text-base font-semibold">Update App Limit / Usage</h3>
            <select
              value={dApp}
              onChange={(e) => setDApp(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
            >
              {SUPPORTED_APPS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-zinc-500">Spent (m)</label>
                <input
                  type="number"
                  min={0}
                  value={dMins}
                  onChange={(e) => setDMins(Number(e.target.value))}
                  className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500">Limit (m)</label>
                <input
                  type="number"
                  min={5}
                  value={dLimit}
                  onChange={(e) => setDLimit(Number(e.target.value))}
                  className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500">Interrupts</label>
                <input
                  type="number"
                  min={0}
                  value={dInt}
                  onChange={(e) => setDInt(Number(e.target.value))}
                  className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-2.5 text-xs font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-xl bg-[var(--accent)] text-sm font-medium text-white"
            >
              Save App Usage Entry
            </button>
          </form>
        </div>
      )}

      {subTab === 'native' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-2">
              <h3 className="text-base font-semibold">Android Native Architecture</h3>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                • <strong>Monitoring:</strong> <code>UsageStatsManager</code> with <code>PACKAGE_USAGE_STATS</code> reads foreground usage totals; it cannot block apps on its own.
              </p>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                • <strong>Blocking:</strong> <code>AccessibilityService</code> listens for <code>TYPE_WINDOW_STATE_CHANGED</code> and launches the FocusLock gate screen over restricted package launches while missions are incomplete.
              </p>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                • <strong>Enterprise Alternative:</strong> <code>DevicePolicyManager.setPackagesSuspended</code> applies only to managed Work Profile / Device Owner devices, not standard consumer installs.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-2">
              <h3 className="text-base font-semibold">iOS Screen Time Frameworks</h3>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                • <strong>Authorization:</strong> <code>FamilyControls</code> (<code>AuthorizationCenter.shared.requestAuthorization(for: .individual)</code>) requires Apple&apos;s Family Controls distribution entitlement.
              </p>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                • <strong>App Shielding:</strong> <code>ManagedSettingsStore.shield.applications</code> enforces native OS app shields selected via <code>FamilyActivityPicker</code>.
              </p>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                • <strong>Scheduling:</strong> <code>DeviceActivityMonitor</code> schedules lock intervals even when the main iOS app is suspended.
              </p>
            </div>
          </div>

          {nativeFiles.length > 0 && (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-[var(--accent)]" />
                  <h3 className="text-sm font-semibold">Included Native Android Kotlin Module (/native-android)</h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {nativeFiles.map((f, idx) => (
                    <button
                      key={f.name}
                      type="button"
                      onClick={() => setSelectedNativeIdx(idx)}
                      className={`min-h-[32px] rounded-lg px-2.5 text-xs font-mono ${
                        selectedNativeIdx === idx
                          ? 'bg-[var(--accent)] text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                      }`}
                    >
                      {f.name}
                    </button>
                  ))}
                </div>
              </div>
              <pre className="max-h-96 overflow-auto rounded-xl bg-zinc-950 p-4 text-xs font-mono text-zinc-200 leading-relaxed">
                {nativeFiles[selectedNativeIdx]?.content}
              </pre>
            </div>
          )}
        </div>
      )}

      {overrideOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4">
            <h3 className="text-base font-semibold">Emergency Override</h3>
            <p className="text-xs text-zinc-500">
              Grants a {bundle.focusLock.breakMinutesAllowed}-minute break window with a{' '}
              {bundle.focusLock.emergencyCooldownMinutes}-minute cooldown before another override can be requested.
            </p>
            {overrideError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 text-xs text-red-500">
                {overrideError}
              </div>
            )}
            <input
              type="text"
              placeholder="State reason for emergency unlock..."
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverrideOpen(false)}
                className="min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setOverrideError(null);
                  try {
                    await onEmergencyUnlock(overrideReason);
                    setOverrideOpen(false);
                    setOverrideReason('');
                  } catch (err) {
                    setOverrideError(err instanceof Error ? err.message : 'Override failed.');
                  }
                }}
                className="min-h-[40px] rounded-xl bg-amber-600 px-4 text-xs font-medium text-white"
              >
                Confirm Override
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
