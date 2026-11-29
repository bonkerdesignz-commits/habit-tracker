import React, { useEffect, useRef, useState } from 'react';
import { Bell, Camera, Download, LogOut, Moon, Server, Share2, Sun, Trash2, UserCheck } from 'lucide-react';
import type { DashboardBundle, UserSettings } from '../types/focuslock';
import {
  apiRequest,
  getRemoteServerUrl,
  setRemoteServerUrl,
} from '../services/api';
import {
  isNativeMobile,
  requestMobileNotificationPermissions,
  shareContentNative,
} from '../services/nativeBridge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { PWAInstallButton } from '../components/PWAInstallButton';

const ACCENT_SWATCHES = [
  { name: 'Cobalt', hex: '#3B82F6' },
  { name: 'Indigo', hex: '#6366F1' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Amber', hex: '#D97706' },
  { name: 'Slate Teal', hex: '#0D9488' },
  { name: 'Crimson', hex: '#E11D48' },
];

interface SettingsViewProps {
  bundle: DashboardBundle;
  isSignedInAccount: boolean;
  onUpdateSettings: (payload: Partial<UserSettings>) => Promise<void>;
  onAuthSuccess: (token: string, bundle: DashboardBundle) => void;
  onLogout: () => void;
  onDeleteEvidence: (id: string) => Promise<void>;
  onDeleteAccount: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  bundle,
  isSignedInAccount,
  onUpdateSettings,
  onAuthSuccess,
  onLogout,
  onDeleteEvidence,
  onDeleteAccount,
}) => {
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'recover'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  const [profileName, setProfileName] = useState(bundle.settings.displayName);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [notifStatusMsg, setNotifStatusMsg] = useState<string | null>(null);
  const [remoteUrlInput, setRemoteUrlInput] = useState('');
  const [remoteSavedMsg, setRemoteSavedMsg] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const nativeMobile = isNativeMobile();

  useEffect(() => {
    if (nativeMobile) {
      getRemoteServerUrl().then((url) => {
        if (url) setRemoteUrlInput(url);
      });
    }
  }, [nativeMobile]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthMsg(null);
    try {
      if (authMode === 'login') {
        const res = await apiRequest<{ token: string; bundle: DashboardBundle }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          }
        );
        onAuthSuccess(res.token, res.bundle);
        setAuthMsg('Signed in successfully.');
      } else if (authMode === 'register') {
        const res = await apiRequest<{ token: string; bundle: DashboardBundle }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({ email, password, displayName: displayNameInput }),
          }
        );
        onAuthSuccess(res.token, res.bundle);
        setAuthMsg('Account registered and active.');
      } else if (authMode === 'recover') {
        if (!issuedRecoveryCode) {
          const res = await apiRequest<{ message: string; recoveryCode: string }>(
            '/api/auth/recover',
            {
              method: 'POST',
              body: JSON.stringify({ email }),
            }
          );
          setIssuedRecoveryCode(res.recoveryCode);
          setAuthMsg(`${res.message} Recovery Code: ${res.recoveryCode}`);
        } else {
          await apiRequest('/api/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ email, code: recoveryCode, newPassword: password }),
          });
          setIssuedRecoveryCode(null);
          setAuthMode('login');
          setAuthMsg('Password reset complete. You can now log in.');
        }
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  const handleExport = async () => {
    const data = await apiRequest<DashboardBundle>('/api/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `focuslock-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const requestNotifications = async () => {
    const res = await requestMobileNotificationPermissions();
    setNotifStatusMsg(res.message);
  };

  const handleShareBackupSummary = async () => {
    const studyHours = (
      bundle.studySessions.reduce((sum, s) => sum + s.durationSeconds, 0) / 3600
    ).toFixed(1);
    const exerciseHours = (
      bundle.exerciseSessions.reduce((sum, e) => sum + e.durationSeconds, 0) / 3600
    ).toFixed(1);
    const completedTasks = bundle.tasks.filter((t) => t.state === 'completed').length;
    await shareContentNative(
      'FOCUSLOCK Progress Summary',
      `Completed Missions: ${completedTasks}/${bundle.tasks.length}\nTotal Study: ${studyHours}h\nTotal Exercise: ${exerciseHours}h\nHabits Tracked: ${bundle.habits.length}`
    );
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-200 dark:border-zinc-800 pb-5">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
          Account & Settings
        </h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Manage your profile, theme, accent color, notification rules, evidence storage, and data backups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Account & Auth */}
        <section className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Workspace Account</h3>
            {isSignedInAccount && (
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium"
              >
                <LogOut className="h-3.5 w-3.5" />
                Log Out
              </button>
            )}
          </div>

          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-900/70 p-3.5 text-xs space-y-1">
            <div className="flex items-center gap-2 font-medium text-zinc-900 dark:text-zinc-100">
              <UserCheck className="h-4 w-4 text-emerald-500" />
              <span>
                {bundle.user.displayName} ({bundle.user.email})
              </span>
            </div>
            <p className="text-zinc-500">
              {isSignedInAccount
                ? 'Private isolated user workspace active.'
                : 'Default persistent workspace active. Register or sign in below for isolated multi-user storage.'}
            </p>
          </div>

          {/* Profile Editing & Avatar */}
          <div className="flex items-center gap-3">
            {bundle.settings.profilePictureUrl ? (
              <img
                src={bundle.settings.profilePictureUrl}
                alt={bundle.user.displayName}
                className="h-12 w-12 rounded-full object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
              />
            ) : (
              <div className="h-12 w-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center font-bold text-base shrink-0">
                {(bundle.user.displayName || 'U').slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="min-h-[34px] inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 text-xs font-medium"
              >
                <Camera className="h-3.5 w-3.5" />
                Upload Photo
              </button>
              {bundle.settings.profilePictureUrl && (
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ profilePictureUrl: null })}
                  className="min-h-[34px] rounded-xl border border-zinc-200 dark:border-zinc-700 px-3 text-xs text-zinc-500 hover:text-red-500"
                >
                  Remove
                </button>
              )}
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  setAvatarError(null);
                  if (!file) return;
                  if (file.size > 1_200_000) {
                    setAvatarError('Profile image must be under 1.2 MB.');
                    return;
                  }
                  const reader = new FileReader();
                  reader.onload = async () => {
                    if (typeof reader.result === 'string') {
                      await onUpdateSettings({ profilePictureUrl: reader.result });
                    }
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </div>
          </div>
          {avatarError && <p className="text-xs text-red-500">{avatarError}</p>}

          <div className="flex gap-2">
            <input
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              aria-label="Display Name"
              className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
            />
            <button
              type="button"
              onClick={() => onUpdateSettings({ displayName: profileName })}
              className="min-h-[40px] rounded-xl bg-zinc-900 dark:bg-zinc-100 px-4 text-xs font-medium text-white dark:text-zinc-900"
            >
              Update Profile
            </button>
          </div>

          <PWAInstallButton />

          {!isSignedInAccount && (
            <form onSubmit={handleAuthSubmit} className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
              <div className="flex gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
                {(
                  [
                    ['login', 'Sign In'],
                    ['register', 'Register'],
                    ['recover', 'Reset Password'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setAuthMode(m);
                      setAuthError(null);
                      setAuthMsg(null);
                    }}
                    className={`flex-1 min-h-[34px] rounded-lg text-xs font-medium ${
                      authMode === m
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-sm'
                        : 'text-zinc-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {authError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-2.5 text-xs text-red-500">
                  {authError}
                </div>
              )}
              {authMsg && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-xs text-emerald-500">
                  {authMsg}
                </div>
              )}

              {authMode === 'register' && (
                <input
                  type="text"
                  placeholder="Full Name"
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                />
              )}
              <input
                type="email"
                required
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
              />
              {authMode === 'recover' && issuedRecoveryCode && (
                <input
                  type="text"
                  required
                  placeholder="6-digit recovery code"
                  value={recoveryCode}
                  onChange={(e) => setRecoveryCode(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm font-mono"
                />
              )}
              {(authMode !== 'recover' || issuedRecoveryCode) && (
                <input
                  type="password"
                  required
                  placeholder={authMode === 'recover' ? 'New password (6+ chars)' : 'Password (6+ chars)'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-sm"
                />
              )}
              <button
                type="submit"
                className="w-full min-h-[42px] rounded-xl bg-[var(--accent)] text-sm font-medium text-white"
              >
                {authMode === 'login'
                  ? 'Sign In'
                  : authMode === 'register'
                    ? 'Create Account'
                    : issuedRecoveryCode
                      ? 'Confirm New Password'
                      : 'Request Recovery Code'}
              </button>
            </form>
          )}
        </section>

        {/* Appearance & Preferences */}
        <section className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-5">
          <h3 className="text-base font-semibold">Appearance & Scheduling Preferences</h3>

          <div className="flex items-center justify-between">
            <span className="text-sm">Color Mode</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium ${
                  bundle.settings.theme === 'dark'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-zinc-200 dark:border-zinc-700'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-medium ${
                  bundle.settings.theme === 'light'
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-zinc-200 dark:border-zinc-700'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
            </div>
          </div>

          <div>
            <div className="text-sm mb-2">Accent Color</div>
            <div className="flex flex-wrap gap-2">
              {ACCENT_SWATCHES.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  onClick={() => onUpdateSettings({ accentColor: sw.hex })}
                  className={`min-h-[36px] inline-flex items-center gap-2 rounded-xl border px-3 text-xs font-medium ${
                    bundle.settings.accentColor === sw.hex
                      ? 'border-zinc-900 dark:border-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: sw.hex }} />
                  {sw.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div>
              <label className="block text-xs text-zinc-500">First Day of Week</label>
              <select
                value={bundle.settings.firstDayOfWeek}
                onChange={(e) =>
                  onUpdateSettings({ firstDayOfWeek: e.target.value as 'monday' | 'sunday' })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              >
                <option value="monday">Monday</option>
                <option value="sunday">Sunday</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-500">Default Study Timer (m)</label>
              <input
                type="number"
                min={5}
                max={120}
                value={bundle.settings.defaultStudyMinutes}
                onChange={(e) =>
                  onUpdateSettings({ defaultStudyMinutes: Number(e.target.value) })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500">Daily Start Window</label>
              <input
                type="time"
                value={bundle.settings.dailyAvailabilityStart}
                onChange={(e) =>
                  onUpdateSettings({ dailyAvailabilityStart: e.target.value })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500">Daily End Window</label>
              <input
                type="time"
                value={bundle.settings.dailyAvailabilityEnd}
                onChange={(e) =>
                  onUpdateSettings({ dailyAvailabilityEnd: e.target.value })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500">Weekly Study Target (h)</label>
              <input
                type="number"
                min={1}
                max={80}
                step={0.5}
                value={bundle.settings.weeklyStudyTargetHours ?? 15}
                onChange={(e) =>
                  onUpdateSettings({ weeklyStudyTargetHours: Number(e.target.value) })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500">Weekly Exercise Target (h)</label>
              <input
                type="number"
                min={0.5}
                max={40}
                step={0.5}
                value={bundle.settings.weeklyExerciseTargetHours ?? 4.5}
                onChange={(e) =>
                  onUpdateSettings({ weeklyExerciseTargetHours: Number(e.target.value) })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500">Quiet Hours Start</label>
              <input
                type="time"
                value={bundle.settings.quietHoursStart || '22:30'}
                onChange={(e) =>
                  onUpdateSettings({ quietHoursStart: e.target.value })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500">Quiet Hours End</label>
              <input
                type="time"
                value={bundle.settings.quietHoursEnd || '07:00'}
                onChange={(e) =>
                  onUpdateSettings({ quietHoursEnd: e.target.value })
                }
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-zinc-500">Timezone</label>
              <select
                value={bundle.settings.timezone || 'UTC'}
                onChange={(e) => onUpdateSettings({ timezone: e.target.value })}
                aria-label="User Timezone"
                className="mt-1 w-full min-h-[38px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
              >
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York (EST/EDT)</option>
                <option value="America/Chicago">America/Chicago (CST/CDT)</option>
                <option value="America/Los_Angeles">America/Los_Angeles (PST/PDT)</option>
                <option value="Europe/London">Europe/London (GMT/BST)</option>
                <option value="Europe/Berlin">Europe/Berlin (CET)</option>
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              Export All Data (JSON)
            </button>
            <button
              type="button"
              onClick={handleShareBackupSummary}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 text-xs font-medium"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share Summary
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteAccount(true)}
              className="min-h-[40px] inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 text-xs font-medium text-red-600 dark:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isSignedInAccount ? 'Delete Account & Data' : 'Reset Demo Workspace'}
            </button>
          </div>
        </section>
      </div>

      {nativeMobile && (
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-[var(--accent)]" />
            <h3 className="text-base font-semibold">Mobile Server Sync (Optional)</h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            By default, FOCUSLOCK runs independently offline using on-device storage. Enter your hosted FOCUSLOCK server URL below to sync SQLite accounts and enable server-side FOCUS AI.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              placeholder="https://your-focuslock-server.example.com"
              value={remoteUrlInput}
              onChange={(e) => setRemoteUrlInput(e.target.value)}
              aria-label="Remote Server URL"
              className="flex-1 min-h-[40px] rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 px-3 text-xs"
            />
            <button
              type="button"
              onClick={async () => {
                await setRemoteServerUrl(remoteUrlInput || null);
                setRemoteSavedMsg(
                  remoteUrlInput.trim()
                    ? 'Remote server URL saved. Reload or tap Retry if syncing.'
                    : 'Cleared remote URL — standalone on-device mode active.'
                );
              }}
              className="min-h-[40px] rounded-xl bg-[var(--accent)] px-4 text-xs font-medium text-white"
            >
              Save Server URL
            </button>
          </div>
          {remoteSavedMsg && (
            <p className="text-xs text-emerald-500">{remoteSavedMsg}</p>
          )}
        </section>
      )}

      {/* Notifications & Evidence Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--accent)]" />
              <h3 className="text-base font-semibold">Notification Preferences</h3>
            </div>
            <button
              type="button"
              onClick={requestNotifications}
              className="text-xs font-medium text-[var(--accent)] hover:underline"
            >
              {nativeMobile ? 'Enable Push & Local Alerts' : 'Enable Browser Alerts'}
            </button>
          </div>
          {notifStatusMsg && (
            <p className="text-xs text-emerald-500">{notifStatusMsg}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {(
              [
                ['upcomingTasks', 'Upcoming tasks'],
                ['studyReminders', 'Study sessions'],
                ['exerciseReminders', 'Exercise reminders'],
                ['habitReminders', 'Habit reminders'],
                ['revisionReminders', 'Revision reminders'],
                ['examCountdowns', 'Exam countdowns'],
                ['missedTasks', 'Missed task alerts'],
                ['focusSessions', 'Focus timer completion'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 px-3 py-2.5 cursor-pointer"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={bundle.settings.notifications[key]}
                  onChange={(e) =>
                    onUpdateSettings({
                      notifications: {
                        ...bundle.settings.notifications,
                        [key]: e.target.checked,
                      },
                    })
                  }
                />
              </label>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131519] p-6 space-y-4">
          <h3 className="text-base font-semibold">
            Proof Mode Evidence Storage ({bundle.evidence.length})
          </h3>
          {bundle.evidence.length === 0 ? (
            <p className="text-xs text-zinc-500">No uploaded evidence files yet.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {bundle.evidence.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={ev.fileUrl}
                      alt={ev.fileName}
                      referrerPolicy="no-referrer"
                      className="h-10 w-10 rounded-lg object-cover bg-zinc-100 dark:bg-zinc-900"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">{ev.fileName}</div>
                      <div className="text-[11px] text-zinc-500">
                        {new Date(ev.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEvidence(ev.id)}
                    aria-label={`Delete evidence ${ev.fileName}`}
                    className="p-1.5 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmDeleteAccount}
        title={isSignedInAccount ? 'Delete Account & All Data?' : 'Reset Workspace Data?'}
        description={
          isSignedInAccount
            ? 'This permanently deletes your FOCUSLOCK account, tasks, study sessions, exercise logs, and uploaded evidence.'
            : 'This resets the local demo workspace back to its initial seed state.'
        }
        confirmLabel={isSignedInAccount ? 'Delete Permanently' : 'Reset Workspace'}
        destructive
        onCancel={() => setConfirmDeleteAccount(false)}
        onConfirm={async () => {
          setConfirmDeleteAccount(false);
          await onDeleteAccount();
        }}
      />
    </div>
  );
};
