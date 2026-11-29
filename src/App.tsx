import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Calendar,
  CheckSquare,
  Compass,
  Dumbbell,
  Flame,
  GraduationCap,
  LayoutDashboard,
  Lock,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type {
  ActiveTimerState,
  CompletedSessionSummary,
  DashboardBundle,
  NavSection,
  Task,
  TaskState,
  UserSettings,
  VerificationType,
  WeeklyGoal,
} from './types/focuslock';
import {
  apiRequest,
  setApiSessionToken,
  syncActiveTimerToServer,
  type BundleResponse,
} from './services/api';
import {
  calculateTimerElapsedSeconds,
  calculateTimerPausedSeconds,
  evaluateFocusLockStatus,
  evaluateTaskVerification,
  formatClockSeconds,
  toDateKey,
  transitionPomodoroPhase,
} from './utils/logic';
import {
  getPref,
  hideNativeSplash,
  initNativeShell,
  playCompletionChime,
  sendNativeAlert,
  setPref,
  syncNativeFocusLockPolicy,
  syncNativeTheme,
  syncScheduledReminders,
  triggerHaptic,
} from './services/nativeBridge';
import { TaskModal } from './components/TaskModal';
import { ProofModeModal } from './components/ProofModeModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { SessionSummaryModal } from './components/SessionSummaryModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { MissionControlView } from './views/MissionControlView';
import { TasksView } from './views/TasksView';
import { PlannerView } from './views/PlannerView';
import { StudyView } from './views/StudyView';
import { ExamsView } from './views/ExamsView';
import { ExerciseView } from './views/ExerciseView';
import { WeeklyOverviewView } from './views/WeeklyOverviewView';
import { HabitsView } from './views/HabitsView';
import { AnalyticsView, GoalsView, MyLifeView } from './views/GoalsAndLifeViews';
import { FocusLockView } from './views/FocusLockView';
import { AiAssistantView } from './views/AiAssistantView';
import { SettingsView } from './views/SettingsView';

const TIMER_STORAGE_KEY = 'focuslock_active_timer_v1';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'mission-control', label: 'Mission Control', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'planner', label: 'Weekly Planner', icon: Calendar },
  { id: 'study', label: 'Study', icon: BookOpen },
  { id: 'exams', label: 'Exams', icon: GraduationCap },
  { id: 'exercise', label: 'Exercise', icon: Dumbbell },
  { id: 'habits', label: 'Habits', icon: Flame },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'my-life', label: 'My Life', icon: Compass },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'focus-lock', label: 'Focus Lock', icon: Lock },
  { id: 'ai', label: 'AI Assistant', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_PRIMARY_TABS: Array<{
  id: NavSection;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'mission-control', shortLabel: 'Mission', icon: LayoutDashboard },
  { id: 'tasks', shortLabel: 'Tasks', icon: CheckSquare },
  { id: 'activity', shortLabel: 'Activity', icon: Activity },
  { id: 'focus-lock', shortLabel: 'Focus', icon: Lock },
];

function adjustHexBrightness(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, ((num >> 16) & 255) - 20);
  const g = Math.max(0, ((num >> 8) & 255) - 20);
  const b = Math.max(0, (num & 255) - 20);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export default function App() {
  const [section, setSection] = useState<NavSection>('mission-control');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isSignedInAccount, setIsSignedInAccount] = useState(false);
  const [networkOnline, setNetworkOnline] = useState(true);

  // Modals
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskDefaultDate, setTaskDefaultDate] = useState<string | undefined>(undefined);
  const [proofTask, setProofTask] = useState<Task | null>(null);
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [completedSummary, setCompletedSummary] = useState<CompletedSessionSummary | null>(null);

  // Persistent Active Timer (rehydrated from both local storage / Preferences and SQLite backend)
  const [activeTimer, setActiveTimerState] = useState<ActiveTimerState | null>(() => {
    try {
      const raw = localStorage.getItem(TIMER_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ActiveTimerState) : null;
    } catch {
      return null;
    }
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerCompletedToast, setTimerCompletedToast] = useState<string | null>(null);
  const alertedTimerKeyRef = useRef<string | null>(null);
  const autoPhaseLockRef = useRef<boolean>(false);

  const persistActiveTimer = useCallback((nextTimer: ActiveTimerState | null, syncRemote = true) => {
    setActiveTimerState(nextTimer);
    setPref(TIMER_STORAGE_KEY, nextTimer ? JSON.stringify(nextTimer) : null).catch(() => {});
    if (syncRemote) {
      syncActiveTimerToServer(nextTimer).catch(() => {});
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const data = await apiRequest<DashboardBundle>('/api/dashboard');
      setBundle(data);

      // Reconcile persisted timer between Capacitor Preferences/localStorage and SQLite active_timers
      const rawPref = await getPref(TIMER_STORAGE_KEY);
      let localTimer: ActiveTimerState | null = null;
      try {
        localTimer = rawPref ? (JSON.parse(rawPref) as ActiveTimerState) : null;
      } catch {
        localTimer = null;
      }

      if (data.activeTimer && (!localTimer || data.activeTimer.startedAtMs >= localTimer.startedAtMs)) {
        setActiveTimerState(data.activeTimer);
        await setPref(TIMER_STORAGE_KEY, JSON.stringify(data.activeTimer));
      } else if (localTimer && !data.activeTimer) {
        setActiveTimerState(localTimer);
        syncActiveTimerToServer(localTimer).catch(() => {});
      } else if (localTimer) {
        setActiveTimerState(localTimer);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to load workspace.');
    } finally {
      setLoading(false);
      hideNativeSplash();
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  // Native shell listeners: Android hardware back button & network connectivity
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    initNativeShell({
      onBackPress: () => {
        if (completedSummary) {
          setCompletedSummary(null);
          return true;
        }
        if (taskModalOpen) {
          setTaskModalOpen(false);
          return true;
        }
        if (proofModalOpen) {
          setProofModalOpen(false);
          return true;
        }
        if (taskToDelete) {
          setTaskToDelete(null);
          return true;
        }
        if (mobileMoreOpen) {
          setMobileMoreOpen(false);
          return true;
        }
        if (section !== 'mission-control') {
          setSection('mission-control');
          return true;
        }
        return false;
      },
      onNetworkChange: ({ connected }) => {
        setNetworkOnline(connected);
      },
    }).then((fn) => {
      cleanup = fn;
    });
    return () => {
      cleanup?.();
    };
  }, [completedSummary, taskModalOpen, proofModalOpen, taskToDelete, mobileMoreOpen, section]);

  // Apply theme & accent color + native status bar + lock policy + reminders
  useEffect(() => {
    if (!bundle) return;
    const root = document.documentElement;
    if (bundle.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const accent = bundle.settings.accentColor || '#3B82F6';
    root.style.setProperty('--accent', accent);
    root.style.setProperty('--accent-hover', adjustHexBrightness(accent));
    root.style.setProperty('--accent-soft', `${accent}22`);

    syncNativeTheme(bundle.settings.theme);
    const lockStatus = evaluateFocusLockStatus(bundle.focusLock, bundle.tasks, toDateKey(new Date()));
    syncNativeFocusLockPolicy(bundle.focusLock, lockStatus.lockActive);
    syncScheduledReminders(bundle);
  }, [bundle]);

  // Tick timer every second only while running
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      const elapsed = calculateTimerElapsedSeconds(activeTimer, now);
      const alertKey = `${activeTimer.id}-${activeTimer.phase}-${activeTimer.completedFocusCycles || 0}`;

      if (elapsed >= activeTimer.targetSeconds) {
        if (activeTimer.kind === 'pomodoro' && activeTimer.autoTransition) {
          if (autoPhaseLockRef.current) return;
          autoPhaseLockRef.current = true;
          const prevPhase = activeTimer.phase;
          const { nextTimer, completedFocusSeconds } = transitionPomodoroPhase(activeTimer, now);
          const pausedSecs = calculateTimerPausedSeconds(activeTimer, now);

          if (activeTimer.soundEnabled !== false) playCompletionChime();
          triggerHaptic('success');
          if (bundle?.settings.notifications.focusSessions) {
            sendNativeAlert(
              prevPhase === 'focus' ? 'Pomodoro Focus Complete' : 'Break Complete',
              prevPhase === 'focus'
                ? 'Focus cycle logged. Break interval started.'
                : 'Break ended. Focus interval started.'
            );
          }

          persistActiveTimer(nextTimer);
          setTimerCompletedToast(
            prevPhase === 'focus'
              ? 'Focus interval complete! Saved focus cycle and transitioned to break.'
              : 'Break complete! Transitioned back to focus interval.'
          );

          if (prevPhase === 'focus' && completedFocusSeconds > 0) {
            apiRequest<BundleResponse>('/api/focus/sessions', {
              method: 'POST',
              body: JSON.stringify({
                taskId: activeTimer.taskId || null,
                mode: activeTimer.pomodoroMode,
                focusMinutes: Math.round((activeTimer.focusSeconds || activeTimer.targetSeconds) / 60),
                breakMinutes: Math.round(activeTimer.breakSeconds / 60),
                actualFocusSeconds: completedFocusSeconds,
                pausedDurationSeconds: pausedSecs,
                date: toDateKey(new Date()),
                startedAt: new Date(activeTimer.startedAtMs).toISOString(),
                endedAt: new Date(now).toISOString(),
                label: activeTimer.taskTitle || 'Focus Session',
                clientSessionKey: `${activeTimer.id}-c${activeTimer.completedFocusCycles || 0}`,
              }),
            })
              .then((res) => setBundle(res.bundle))
              .catch(() => {})
              .finally(() => {
                autoPhaseLockRef.current = false;
              });
          } else {
            autoPhaseLockRef.current = false;
          }
          return;
        }

        if (alertedTimerKeyRef.current !== alertKey) {
          alertedTimerKeyRef.current = alertKey;
          setTimerCompletedToast(
            `${activeTimer.kind.toUpperCase()} timer reached target (${formatClockSeconds(
              activeTimer.targetSeconds
            )}). Click Finish & Save to log your session.`
          );
          if (activeTimer.soundEnabled !== false) playCompletionChime();
          triggerHaptic('success');
          if (bundle?.settings.notifications.focusSessions) {
            sendNativeAlert(
              'FOCUSLOCK Timer Complete',
              'Your active session reached its target duration.'
            );
          }
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer, bundle?.settings.notifications.focusSessions, persistActiveTimer]);

  const computeVerificationUpdateNote = (nextBundle: DashboardBundle, taskId: string | null) => {
    if (!taskId) return null;
    const t = nextBundle.tasks.find((item) => item.id === taskId);
    if (!t) return null;
    const ev = evaluateTaskVerification(
      t,
      nextBundle.studySessions,
      nextBundle.exerciseSessions,
      nextBundle.evidence,
      nextBundle.focusSessions
    );
    if (ev.allSatisfied) {
      return `Mission "${t.title}" now has all verification requirements satisfied.`;
    }
    return `Mission "${t.title}" status: ${ev.statusLabel}. Remaining: ${ev.missingRequirements.join(', ')}.`;
  };

  const handleSaveTask = async (payload: Record<string, unknown>, existingId?: string) => {
    const res = existingId
      ? await apiRequest<BundleResponse>(`/api/tasks/${existingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      : await apiRequest<BundleResponse>('/api/tasks', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
    setBundle(res.bundle);
  };

  const handleToggleTaskComplete = async (task: Task) => {
    setErrorBanner(null);
    if (task.state !== 'completed' && bundle) {
      const evalResult = evaluateTaskVerification(
        task,
        bundle.studySessions,
        bundle.exerciseSessions,
        bundle.evidence,
        bundle.focusSessions
      );
      if (!evalResult.allSatisfied) {
        setErrorBanner(
          `Cannot complete "${task.title}" yet — ${evalResult.missingRequirements.join(' · ')}.`
        );
        if (!evalResult.hasEvidence && evalResult.timerSatisfied && evalResult.hasReflection) {
          setProofTask(task);
          setProofModalOpen(true);
        }
        return;
      }
    }
    const nextState: TaskState = task.state === 'completed' ? 'not_started' : 'completed';
    try {
      const res = await apiRequest<BundleResponse>(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ state: nextState }),
      });
      setBundle(res.bundle);
      triggerHaptic(nextState === 'completed' ? 'success' : 'light');
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to update task state.');
    }
  };

  const handleUpdateTaskState = async (taskId: string, state: TaskState) => {
    setErrorBanner(null);
    try {
      const res = await apiRequest<BundleResponse>(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ state }),
      });
      setBundle(res.bundle);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to update task state.');
    }
  };

  const handleSaveReflection = async (taskId: string, reflectionText: string) => {
    setErrorBanner(null);
    const res = await apiRequest<BundleResponse>(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ reflectionText }),
    });
    setBundle(res.bundle);
  };

  const handleRescheduleTask = async (taskId: string, newDate: string) => {
    const res = await apiRequest<BundleResponse>(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ scheduledDate: newDate, state: 'rescheduled' }),
    });
    setBundle(res.bundle);
  };

  const handleReorderTask = async (taskId: string, direction: 'up' | 'down') => {
    if (!bundle) return;
    const todayStr = toDateKey(new Date());
    const todays = bundle.tasks
      .filter((t) => t.scheduledDate === todayStr)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = todays.findIndex((t) => t.id === taskId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= todays.length) return;
    const copy = [...todays];
    const [moved] = copy.splice(idx, 1);
    copy.splice(swapIdx, 0, moved);
    const res = await apiRequest<BundleResponse>('/api/tasks/reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds: copy.map((t) => t.id) }),
    });
    setBundle(res.bundle);
  };

  const startStudyTimer = (opts: {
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
    kind?: 'study' | 'task';
  }) => {
    const now = Date.now();
    setNowMs(now);
    setTimerCompletedToast(null);
    alertedTimerKeyRef.current = null;
    persistActiveTimer({
      id: `${opts.kind === 'task' ? 'tk' : 'st'}-${now}-${Math.random().toString(36).slice(2, 7)}`,
      kind: opts.kind || 'study',
      status: 'running',
      startedAtMs: now,
      accumulatedActiveMs: 0,
      accumulatedPausedMs: 0,
      pausedAtMs: null,
      lastResumedAtMs: now,
      targetSeconds: opts.minutes * 60,
      phase: 'focus',
      breakSeconds: 0,
      soundEnabled: opts.soundEnabled !== false,
      subjectId: opts.subjectId,
      subjectName: opts.subjectName,
      chapterId: opts.chapterId,
      chapterTitle: opts.chapterTitle,
      topicId: opts.topicId || null,
      topicTitle: opts.topicTitle || '',
      taskId: opts.taskId,
      taskTitle: opts.taskTitle,
      exerciseCategory: '',
      intensity: 'moderate',
      pomodoroMode: '25/5',
    });
  };

  const startExerciseTimer = (opts: {
    category: string;
    minutes: number;
    intensity: 'light' | 'moderate' | 'vigorous';
    taskId?: string | null;
    taskTitle?: string;
    soundEnabled?: boolean;
  }) => {
    const now = Date.now();
    setNowMs(now);
    setTimerCompletedToast(null);
    alertedTimerKeyRef.current = null;
    persistActiveTimer({
      id: `ex-${now}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'exercise',
      status: 'running',
      startedAtMs: now,
      accumulatedActiveMs: 0,
      accumulatedPausedMs: 0,
      pausedAtMs: null,
      lastResumedAtMs: now,
      targetSeconds: opts.minutes * 60,
      phase: 'focus',
      breakSeconds: 0,
      soundEnabled: opts.soundEnabled !== false,
      subjectId: null,
      subjectName: '',
      chapterId: null,
      chapterTitle: '',
      taskId: opts.taskId || null,
      taskTitle: opts.taskTitle || '',
      exerciseCategory: opts.category,
      intensity: opts.intensity,
      pomodoroMode: '25/5',
    });
  };

  const startPomodoro = (opts: {
    mode: '25/5' | '50/10' | '45/15' | 'custom';
    focusMinutes: number;
    breakMinutes: number;
    label: string;
    taskId?: string | null;
    autoTransition?: boolean;
    soundEnabled?: boolean;
  }) => {
    const now = Date.now();
    setNowMs(now);
    setTimerCompletedToast(null);
    alertedTimerKeyRef.current = null;
    persistActiveTimer({
      id: `pm-${now}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'pomodoro',
      status: 'running',
      startedAtMs: now,
      accumulatedActiveMs: 0,
      accumulatedPausedMs: 0,
      pausedAtMs: null,
      lastResumedAtMs: now,
      targetSeconds: opts.focusMinutes * 60,
      focusSeconds: opts.focusMinutes * 60,
      phase: 'focus',
      breakSeconds: opts.breakMinutes * 60,
      autoTransition: opts.autoTransition !== false,
      completedFocusCycles: 0,
      soundEnabled: opts.soundEnabled !== false,
      subjectId: null,
      subjectName: '',
      chapterId: null,
      chapterTitle: '',
      taskId: opts.taskId || null,
      taskTitle: opts.label,
      exerciseCategory: '',
      intensity: 'moderate',
      pomodoroMode: opts.mode,
    });
  };

  const pauseTimer = () => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    const now = Date.now();
    const extra = activeTimer.lastResumedAtMs ? Math.max(0, now - activeTimer.lastResumedAtMs) : 0;
    setNowMs(now);
    persistActiveTimer({
      ...activeTimer,
      status: 'paused',
      accumulatedActiveMs: activeTimer.accumulatedActiveMs + extra,
      pausedAtMs: now,
      lastResumedAtMs: null,
    });
  };

  const resumeTimer = () => {
    if (!activeTimer || activeTimer.status !== 'paused') return;
    const now = Date.now();
    const extraPaused = activeTimer.pausedAtMs ? Math.max(0, now - activeTimer.pausedAtMs) : 0;
    setNowMs(now);
    persistActiveTimer({
      ...activeTimer,
      status: 'running',
      accumulatedPausedMs: (activeTimer.accumulatedPausedMs || 0) + extraPaused,
      pausedAtMs: null,
      lastResumedAtMs: now,
    });
  };

  const resetTimer = () => {
    alertedTimerKeyRef.current = null;
    setTimerCompletedToast(null);
    persistActiveTimer(null);
  };

  const skipPomodoroPhase = async () => {
    if (!activeTimer || activeTimer.kind !== 'pomodoro') return;
    const now = Date.now();
    const prevPhase = activeTimer.phase;
    const pausedSecs = calculateTimerPausedSeconds(activeTimer, now);
    const { nextTimer, completedFocusSeconds } = transitionPomodoroPhase(activeTimer, now);
    setNowMs(now);
    persistActiveTimer(nextTimer);

    if (prevPhase === 'focus' && completedFocusSeconds >= 10) {
      const res = await apiRequest<BundleResponse>('/api/focus/sessions', {
        method: 'POST',
        body: JSON.stringify({
          taskId: activeTimer.taskId || null,
          mode: activeTimer.pomodoroMode,
          focusMinutes: Math.round((activeTimer.focusSeconds || activeTimer.targetSeconds) / 60),
          breakMinutes: Math.round(activeTimer.breakSeconds / 60),
          actualFocusSeconds: completedFocusSeconds,
          pausedDurationSeconds: pausedSecs,
          date: toDateKey(new Date()),
          startedAt: new Date(activeTimer.startedAtMs).toISOString(),
          endedAt: new Date(now).toISOString(),
          label: activeTimer.taskTitle || 'Focus Session',
          clientSessionKey: `${activeTimer.id}-c${activeTimer.completedFocusCycles || 0}`,
        }),
      });
      setBundle(res.bundle);
    }
  };

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  if (loading && !bundle) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#0B0C0E] p-6">
        <div className="w-full max-w-md space-y-4">
          <div className="h-7 w-40 rounded-lg bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
          <div className="h-32 w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
          <div className="h-48 w-full rounded-2xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!bundle) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#0B0C0E] p-6">
        <div className="max-w-md text-center space-y-4">
          <h1 className="text-xl font-bold">Unable to load FOCUSLOCK</h1>
          <p className="text-sm text-zinc-500">{errorBanner}</p>
          <button
            type="button"
            onClick={loadDashboard}
            className="min-h-[44px] rounded-xl bg-[var(--accent)] px-5 text-sm font-medium text-white"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-zinc-50 text-zinc-900 dark:bg-[#0B0C0E] dark:text-zinc-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#101216] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[244px]'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-zinc-200 dark:border-zinc-800/80">
          {!sidebarCollapsed && (
            <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
              FOCUSLOCK
            </span>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav aria-label="Primary Navigation" className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                title={item.label}
                className={`w-full min-h-[40px] flex items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-[52px] lg:h-16 flex items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800/80 bg-white/90 dark:bg-[#0B0C0E]/90 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="lg:hidden font-display text-base font-bold tracking-tight whitespace-nowrap">
              FOCUSLOCK
            </span>
            <span className="hidden lg:inline text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {currentNavMeta.label}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {activeTimer && (
              <button
                type="button"
                data-testid="header-active-timer"
                onClick={() =>
                  setSection(
                    activeTimer.kind === 'exercise'
                      ? 'exercise'
                      : activeTimer.kind === 'pomodoro'
                        ? 'focus-lock'
                        : 'study'
                  )
                }
                className="min-h-[34px] rounded-lg border border-zinc-200 dark:border-zinc-700 px-2.5 font-mono text-xs tabular-nums text-[var(--accent)]"
              >
                {activeTimer.status === 'paused' ? 'PAUSED ' : ''}
                {formatClockSeconds(
                  Math.max(0, activeTimer.targetSeconds - calculateTimerElapsedSeconds(activeTimer, nowMs))
                )}
              </button>
            )}
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setTaskDefaultDate(undefined);
                setTaskModalOpen(true);
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              New Mission
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-10">
          {!networkOnline && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-600 dark:text-amber-300">
              <span>
                Offline mode active — changes are saved locally on your device and remote AI/cloud sync will resume when connected.
              </span>
            </div>
          )}

          {errorBanner && (
            <div
              data-testid="app-error-banner"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400"
            >
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error"
                className="p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {timerCompletedToast && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-300">
              <span>{timerCompletedToast}</span>
              <button
                type="button"
                onClick={() => setTimerCompletedToast(null)}
                className="text-xs font-medium underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {section === 'mission-control' && (
            <MissionControlView
              bundle={bundle}
              activeTimer={activeTimer}
              nowMs={nowMs}
              onNavigate={setSection}
              onNewTask={() => {
                setEditingTask(null);
                setTaskDefaultDate(undefined);
                setTaskModalOpen(true);
              }}
              onEditTask={(t) => {
                setEditingTask(t);
                setTaskModalOpen(true);
              }}
              onDeleteTask={(t) => setTaskToDelete(t)}
              onToggleTaskComplete={handleToggleTaskComplete}
              onRescheduleTask={handleRescheduleTask}
              onReorderTask={handleReorderTask}
              onOpenProofMode={(t) => {
                setProofTask(t);
                setProofModalOpen(true);
              }}
              onStartTaskTimer={(t) => {
                const isExercise =
                  t.verificationType === 'exercise_timer' ||
                  t.category.toLowerCase().includes('exercise');
                const isStudy =
                  t.verificationType === 'study_timer' ||
                  ['studying', 'homework', 'schoolwork', 'reading', 'language learning'].includes(
                    t.category.toLowerCase()
                  );
                const mins = t.requiredTimerMinutes || t.estimatedMinutes || 25;
                if (isExercise) {
                  startExerciseTimer({
                    category: t.title,
                    minutes: mins,
                    intensity: 'moderate',
                    taskId: t.id,
                    taskTitle: t.title,
                  });
                  setSection('exercise');
                } else {
                  const sub = bundle.subjects.find((s) => s.id === t.subjectId);
                  startStudyTimer({
                    minutes: mins,
                    subjectId: t.subjectId,
                    subjectName: sub?.name || t.category,
                    chapterId: t.chapterId,
                    chapterTitle: '',
                    taskId: t.id,
                    taskTitle: t.title,
                    kind: isStudy ? 'study' : 'task',
                  });
                  setSection('study');
                }
              }}
              onSaveReflection={handleSaveReflection}
              onToggleHabitToday={async (habitId) => {
                const res = await apiRequest<BundleResponse>(`/api/habits/${habitId}/toggle`, {
                  method: 'POST',
                  body: JSON.stringify({ date: toDateKey(new Date()) }),
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'tasks' && (
            <TasksView
              bundle={bundle}
              onNewTask={() => {
                setEditingTask(null);
                setTaskDefaultDate(undefined);
                setTaskModalOpen(true);
              }}
              onEditTask={(t) => {
                setEditingTask(t);
                setTaskModalOpen(true);
              }}
              onDeleteTask={(t) => setTaskToDelete(t)}
              onDuplicateTask={async (taskId) => {
                const res = await apiRequest<BundleResponse>(`/api/tasks/${taskId}/duplicate`, {
                  method: 'POST',
                });
                setBundle(res.bundle);
              }}
              onUpdateTaskSubtasks={async (taskId, subtasks) => {
                setBundle((prev) =>
                  prev
                    ? {
                        ...prev,
                        tasks: prev.tasks.map((item) =>
                          item.id === taskId ? { ...item, subtasks } : item
                        ),
                      }
                    : prev
                );
                try {
                  const res = await apiRequest<BundleResponse>(`/api/tasks/${taskId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ subtasks }),
                  });
                  setBundle(res.bundle);
                } catch (err) {
                  await loadDashboard();
                  setErrorBanner(
                    err instanceof Error ? err.message : 'Failed to update subtasks.'
                  );
                }
              }}
              onToggleTaskComplete={handleToggleTaskComplete}
              onUpdateTaskState={handleUpdateTaskState}
              onRescheduleTask={handleRescheduleTask}
              onOpenProofMode={(t) => {
                setProofTask(t);
                setProofModalOpen(true);
              }}
              onStartTaskTimer={(t) => {
                const isExercise =
                  t.verificationType === 'exercise_timer' ||
                  t.category.toLowerCase().includes('exercise');
                const mins = t.requiredTimerMinutes || t.estimatedMinutes || 25;
                if (isExercise) {
                  startExerciseTimer({
                    category: t.title,
                    minutes: mins,
                    intensity: 'moderate',
                    taskId: t.id,
                    taskTitle: t.title,
                  });
                  setSection('exercise');
                } else {
                  const sub = bundle.subjects.find((s) => s.id === t.subjectId);
                  startStudyTimer({
                    minutes: mins,
                    subjectId: t.subjectId,
                    subjectName: sub?.name || t.category,
                    chapterId: t.chapterId,
                    chapterTitle: '',
                    taskId: t.id,
                    taskTitle: t.title,
                    kind: 'task',
                  });
                  setSection('study');
                }
              }}
              onSaveReflection={handleSaveReflection}
              onDeleteEvidence={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/evidence/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
              onCreateTaskDirect={(payload) => handleSaveTask(payload)}
            />
          )}

          {section === 'planner' && (
            <PlannerView
              bundle={bundle}
              onApplySchedule={async (updates) => {
                let latest = bundle;
                for (const u of updates) {
                  const res = await apiRequest<BundleResponse>(`/api/tasks/${u.taskId}`, {
                    method: 'PATCH',
                    body: JSON.stringify({
                      scheduledDate: u.scheduledDate,
                      startTime: u.startTime,
                      state: 'rescheduled',
                    }),
                  });
                  latest = res.bundle;
                }
                setBundle(latest);
              }}
              onNewTaskForDate={(date) => {
                setEditingTask(null);
                setTaskDefaultDate(date);
                setTaskModalOpen(true);
              }}
              onAddCalendarEvent={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/calendar-events', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteCalendarEvent={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/calendar-events/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'study' && (
            <StudyView
              bundle={bundle}
              activeTimer={activeTimer}
              nowMs={nowMs}
              onStartStudyTimer={startStudyTimer}
              onPauseTimer={pauseTimer}
              onResumeTimer={resumeTimer}
              onResetTimer={resetTimer}
              onSaveStudySession={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/study/sessions', {
                  method: 'POST',
                  body: JSON.stringify({ ...payload, date: toDateKey(new Date()) }),
                });
                setBundle(res.bundle);
                setCompletedSummary({
                  kind: activeTimer?.kind === 'task' ? 'task' : 'study',
                  title: payload.taskTitle || payload.subjectName || 'Study Session',
                  subtitle: [payload.subjectName, payload.chapterTitle, payload.topicTitle]
                    .filter(Boolean)
                    .join(' · '),
                  activeSeconds: payload.durationSeconds,
                  pausedSeconds: payload.pausedDurationSeconds,
                  startedAt: payload.startedAt,
                  endedAt: payload.endedAt,
                  taskVerificationMessage: computeVerificationUpdateNote(
                    res.bundle,
                    payload.taskId
                  ),
                });
              }}
              onAddSubject={async (name, color) => {
                const res = await apiRequest<BundleResponse>('/api/study/subjects', {
                  method: 'POST',
                  body: JSON.stringify({ name, color }),
                });
                setBundle(res.bundle);
              }}
              onAddChapter={async (subjectId, title, notes) => {
                const res = await apiRequest<BundleResponse>('/api/study/chapters', {
                  method: 'POST',
                  body: JSON.stringify({ subjectId, title, notes }),
                });
                setBundle(res.bundle);
              }}
              onAddTopic={async (chapterId, title, intervalDays) => {
                const res = await apiRequest<BundleResponse>('/api/study/topics', {
                  method: 'POST',
                  body: JSON.stringify({
                    chapterId,
                    title,
                    revisionIntervalDays: intervalDays,
                    nextRevisionDate: toDateKey(new Date()),
                  }),
                });
                setBundle(res.bundle);
              }}
              onUpdateTopicStatus={async (topicId, status, intervalDays) => {
                const nextRev = new Date();
                nextRev.setDate(nextRev.getDate() + intervalDays);
                const res = await apiRequest<BundleResponse>(`/api/study/topics/${topicId}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    status,
                    revisionIntervalDays: intervalDays,
                    nextRevisionDate: toDateKey(nextRev),
                  }),
                });
                setBundle(res.bundle);
              }}
              onAddExam={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/study/exams', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onUpdateExam={async (id, payload) => {
                const res = await apiRequest<BundleResponse>(`/api/study/exams/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteExam={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/study/exams/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
              onAddHomework={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/study/homework', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onToggleHomework={async (id, completed, submitted) => {
                const res = await apiRequest<BundleResponse>(`/api/study/homework/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ completed, submitted }),
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'exams' && (
            <ExamsView
              bundle={bundle}
              onAddExam={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/study/exams', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onUpdateExam={async (id, payload) => {
                const res = await apiRequest<BundleResponse>(`/api/study/exams/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteExam={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/study/exams/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
              onAddHomework={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/study/homework', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onToggleHomework={async (id, completed, submitted) => {
                const res = await apiRequest<BundleResponse>(`/api/study/homework/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({ completed, submitted }),
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'exercise' && (
            <ExerciseView
              bundle={bundle}
              activeTimer={activeTimer}
              nowMs={nowMs}
              onStartExerciseTimer={startExerciseTimer}
              onPauseTimer={pauseTimer}
              onResumeTimer={resumeTimer}
              onResetTimer={resetTimer}
              onSaveExerciseSession={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/exercise/sessions', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
                if (!payload.clientSessionKey.startsWith('manual-ex-')) {
                  setCompletedSummary({
                    kind: 'exercise',
                    title: payload.category,
                    subtitle: `${payload.intensity} intensity${
                      payload.taskTitle ? ` · ${payload.taskTitle}` : ''
                    }`,
                    activeSeconds: payload.durationSeconds,
                    pausedSeconds: payload.pausedDurationSeconds,
                    startedAt: payload.startedAt,
                    endedAt: payload.endedAt,
                    taskVerificationMessage: computeVerificationUpdateNote(
                      res.bundle,
                      payload.taskId || null
                    ),
                  });
                }
              }}
              onDeleteExerciseSession={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/exercise/sessions/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'habits' && (
            <HabitsView
              bundle={bundle}
              onAddHabit={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/habits', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onEditHabit={async (id, payload) => {
                const res = await apiRequest<BundleResponse>(`/api/habits/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteHabit={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/habits/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
              onToggleHabitDate={async (habitId, date) => {
                const res = await apiRequest<BundleResponse>(`/api/habits/${habitId}/toggle`, {
                  method: 'POST',
                  body: JSON.stringify({ date }),
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'activity' && (
            <WeeklyOverviewView
              bundle={bundle}
              onAddWeeklyGoal={async (payload: {
                title: string;
                metricType: WeeklyGoal['metricType'];
                targetHours: number;
              }) => {
                const res = await apiRequest<BundleResponse>('/api/goals/weekly', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteWeeklyGoal={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/goals/weekly/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'goals' && (
            <GoalsView
              bundle={bundle}
              onAddGoal={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/goals/personal', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onUpdateGoal={async (id, payload) => {
                const res = await apiRequest<BundleResponse>(`/api/goals/personal/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteGoal={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/goals/personal/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
              onAddChallenge={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/challenges', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onToggleChallengeDay={async (id, date) => {
                const res = await apiRequest<BundleResponse>(`/api/challenges/${id}/toggle-day`, {
                  method: 'POST',
                  body: JSON.stringify({ date }),
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'my-life' && (
            <MyLifeView
              bundle={bundle}
              onAddLifeEntry={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/life', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteLifeEntry={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/life/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
              onAddJournalEntry={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/journal', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onUpdateJournalEntry={async (id, payload) => {
                const res = await apiRequest<BundleResponse>(`/api/journal/${id}`, {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onDeleteJournalEntry={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/journal/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
            />
          )}

          {section === 'analytics' && <AnalyticsView bundle={bundle} />}

          {section === 'focus-lock' && (
            <FocusLockView
              bundle={bundle}
              activeTimer={activeTimer}
              nowMs={nowMs}
              onUpdateFocusLock={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/focus-lock', {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onEmergencyUnlock={async (reason) => {
                const res = await apiRequest<BundleResponse>('/api/focus-lock/emergency-unlock', {
                  method: 'POST',
                  body: JSON.stringify({ reason }),
                });
                setBundle(res.bundle);
              }}
              onLogDistraction={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/distractions', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onStartPomodoro={startPomodoro}
              onPauseTimer={pauseTimer}
              onResumeTimer={resumeTimer}
              onResetTimer={resetTimer}
              onSkipPomodoroPhase={skipPomodoroPhase}
              onSaveFocusSession={async (payload) => {
                const res = await apiRequest<BundleResponse>('/api/focus/sessions', {
                  method: 'POST',
                  body: JSON.stringify({ ...payload, date: toDateKey(new Date()) }),
                });
                setBundle(res.bundle);
                setCompletedSummary({
                  kind: 'pomodoro',
                  title: payload.label,
                  subtitle: `Mode ${payload.mode}`,
                  activeSeconds: payload.actualFocusSeconds,
                  pausedSeconds: payload.pausedDurationSeconds,
                  startedAt: payload.startedAt,
                  endedAt: payload.endedAt,
                  taskVerificationMessage: computeVerificationUpdateNote(
                    res.bundle,
                    payload.taskId || null
                  ),
                });
              }}
            />
          )}

          {section === 'ai' && (
            <AiAssistantView
              onCreateTasksFromPlan={async (tasks) => {
                let latest = bundle;
                for (const t of tasks) {
                  const res = await apiRequest<BundleResponse>('/api/tasks', {
                    method: 'POST',
                    body: JSON.stringify({
                      title: t.title,
                      category: t.category,
                      estimatedMinutes: t.estimatedMinutes,
                      priority: t.priority,
                      verificationType: t.verificationType as VerificationType,
                      scheduledDate: t.scheduledDate,
                      startTime: t.startTime || null,
                    }),
                  });
                  latest = res.bundle;
                }
                setBundle(latest);
                setSection('mission-control');
              }}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              bundle={bundle}
              isSignedInAccount={isSignedInAccount}
              onUpdateSettings={async (payload: Partial<UserSettings>) => {
                const res = await apiRequest<BundleResponse>('/api/settings', {
                  method: 'PATCH',
                  body: JSON.stringify(payload),
                });
                setBundle(res.bundle);
              }}
              onAuthSuccess={(token, newBundle) => {
                setApiSessionToken(token);
                setIsSignedInAccount(true);
                setBundle(newBundle);
              }}
              onLogout={() => {
                setApiSessionToken(null);
                setIsSignedInAccount(false);
                loadDashboard();
              }}
              onDeleteEvidence={async (id) => {
                const res = await apiRequest<BundleResponse>(`/api/evidence/${id}`, {
                  method: 'DELETE',
                });
                setBundle(res.bundle);
              }}
              onDeleteAccount={async () => {
                await apiRequest('/api/account', { method: 'DELETE' });
                setApiSessionToken(null);
                setIsSignedInAccount(false);
                await loadDashboard();
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[58px] pb-safe bg-white/95 dark:bg-[#101216]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-5 items-center"
      >
        {MOBILE_PRIMARY_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSection(tab.id);
                setMobileMoreOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[var(--accent)]' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{tab.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen(true)}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-zinc-500 dark:text-zinc-400"
        >
          <Menu className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" Bottom Sheet */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="All FOCUSLOCK sections"
        >
          <div className="w-full rounded-t-3xl border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-5 pb-8 max-h-[80vh] overflow-y-auto">
            <div className="w-10 h-1.5 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-4" />
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm font-semibold">All Sections</span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close navigation menu"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSection(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`min-h-[68px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-xs font-medium ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    <span className="text-center leading-tight">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <TaskModal
        open={taskModalOpen}
        initialTask={editingTask}
        subjects={bundle.subjects}
        defaultDate={taskDefaultDate}
        onClose={() => setTaskModalOpen(false)}
        onSave={handleSaveTask}
      />

      <ProofModeModal
        open={proofModalOpen}
        task={proofTask}
        existingEvidence={bundle.evidence}
        studySessions={bundle.studySessions}
        exerciseSessions={bundle.exerciseSessions}
        focusSessions={bundle.focusSessions}
        onClose={() => setProofModalOpen(false)}
        onBundleUpdated={(updated) => setBundle(updated)}
      />

      <SessionSummaryModal
        summary={completedSummary}
        onClose={() => setCompletedSummary(null)}
      />

      <ConfirmDialog
        open={Boolean(taskToDelete)}
        title="Delete Mission?"
        description={`Remove "${taskToDelete?.title || ''}" from your schedule?`}
        confirmLabel="Delete Mission"
        destructive
        onCancel={() => setTaskToDelete(null)}
        onConfirm={async () => {
          if (!taskToDelete) return;
          const id = taskToDelete.id;
          setTaskToDelete(null);
          const res = await apiRequest<BundleResponse>(`/api/tasks/${id}`, {
            method: 'DELETE',
          });
          setBundle(res.bundle);
        }}
      />
    </div>
  );
}
