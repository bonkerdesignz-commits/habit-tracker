import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Keyboard } from '@capacitor/keyboard';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { PushNotifications } from '@capacitor/push-notifications';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { DashboardBundle, FocusLockConfig } from '../types/focuslock';
import { toDateKey } from '../utils/logic';

interface FocusLockNativePlugin {
  syncPolicy(options: {
    isEnabled: boolean;
    lockActive: boolean;
    blockedApps: string[];
  }): Promise<{ synced: boolean }>;
  getPermissionsStatus(): Promise<{
    accessibilityEnabled: boolean;
    usageStatsGranted: boolean;
  }>;
  openAccessibilitySettings(): Promise<void>;
  openUsageAccessSettings(): Promise<void>;
}

const FocusLockPlugin = registerPlugin<FocusLockNativePlugin>('FocusLock');

export function isNativeMobile(): boolean {
  return Capacitor.isNativePlatform();
}

export function getNativePlatform(): 'android' | 'ios' | 'web' {
  const p = Capacitor.getPlatform();
  if (p === 'android' || p === 'ios') return p;
  return 'web';
}

export async function getPref(key: string): Promise<string | null> {
  if (isNativeMobile()) {
    const { value } = await Preferences.get({ key });
    return value;
  }
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setPref(key: string, value: string | null): Promise<void> {
  if (isNativeMobile()) {
    if (value === null) {
      await Preferences.remove({ key });
    } else {
      await Preferences.set({ key, value });
    }
    return;
  }
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // ignore storage quota errors
  }
}

export async function syncNativeTheme(theme: 'dark' | 'light'): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
    if (getNativePlatform() === 'android') {
      await StatusBar.setBackgroundColor({
        color: theme === 'dark' ? '#0B0C0E' : '#FAFAFA',
      });
    }
  } catch {
    // ignore if StatusBar unavailable
  }
}

export async function hideNativeSplash(): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    await SplashScreen.hide({ fadeOutDuration: 250 });
  } catch {
    // ignore
  }
}

export async function initNativeShell(opts: {
  onBackPress: () => boolean;
  onNetworkChange: (status: { connected: boolean; connectionType: string }) => void;
}): Promise<() => void> {
  const cleanups: Array<() => void> = [];

  try {
    const netStatus = await Network.getStatus();
    opts.onNetworkChange({
      connected: netStatus.connected,
      connectionType: netStatus.connectionType,
    });
    const netHandle = await Network.addListener('networkStatusChange', (status) => {
      opts.onNetworkChange({
        connected: status.connected,
        connectionType: status.connectionType,
      });
    });
    cleanups.push(() => {
      netHandle.remove().catch(() => {});
    });
  } catch {
    // fallback to browser online/offline listeners
    const onOnline = () => opts.onNetworkChange({ connected: true, connectionType: 'wifi' });
    const onOffline = () => opts.onNetworkChange({ connected: false, connectionType: 'none' });
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    cleanups.push(() => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    });
  }

  if (!isNativeMobile()) {
    return () => cleanups.forEach((fn) => fn());
  }

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
  } catch {
    // ignore
  }

  try {
    if (getNativePlatform() === 'android') {
      const backHandle = await CapApp.addListener('backButton', () => {
        const handled = opts.onBackPress();
        if (!handled) {
          CapApp.exitApp().catch(() => {});
        }
      });
      cleanups.push(() => {
        backHandle.remove().catch(() => {});
      });
    }
  } catch {
    // ignore
  }

  try {
    const kbShow = await Keyboard.addListener('keyboardWillShow', () => {
      document.body.classList.add('keyboard-open');
    });
    const kbHide = await Keyboard.addListener('keyboardWillHide', () => {
      document.body.classList.remove('keyboard-open');
    });
    cleanups.push(() => {
      kbShow.remove().catch(() => {});
      kbHide.remove().catch(() => {});
    });
  } catch {
    // ignore
  }

  return () => cleanups.forEach((fn) => fn());
}

export async function requestMobileNotificationPermissions(): Promise<{
  localGranted: boolean;
  pushGranted: boolean;
  message: string;
}> {
  if (!isNativeMobile()) {
    if (!('Notification' in window)) {
      return {
        localGranted: false,
        pushGranted: false,
        message: 'Browser notifications are not supported in this browser.',
      };
    }
    const perm = await Notification.requestPermission();
    return {
      localGranted: perm === 'granted',
      pushGranted: perm === 'granted',
      message:
        perm === 'granted'
          ? 'Browser notification alerts enabled.'
          : 'Notification permission was denied.',
    };
  }

  let localGranted = false;
  let pushGranted = false;

  try {
    const localPerm = await LocalNotifications.requestPermissions();
    localGranted = localPerm.display === 'granted';
  } catch {
    localGranted = false;
  }

  try {
    const pushPerm = await PushNotifications.requestPermissions();
    pushGranted = pushPerm.receive === 'granted';
    if (pushGranted) {
      await PushNotifications.register();
    }
  } catch {
    pushGranted = false;
  }

  return {
    localGranted,
    pushGranted,
    message: localGranted
      ? 'Native mobile notifications enabled (local alerts and background schedules active).'
      : 'Enable notifications in device Settings to receive habit and timer reminders.',
  };
}

export async function sendNativeAlert(title: string, body: string): Promise<void> {
  if (isNativeMobile()) {
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() % 2147483000),
            title,
            body,
            schedule: { at: new Date(Date.now() + 300) },
          },
        ],
      });
      return;
    } catch {
      // fall through
    }
  }

  if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // ignore on platforms disallowing window Notification constructor
    }
  }
}

export async function syncScheduledReminders(bundle: DashboardBundle): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }

    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle?: boolean };
    }> = [];
    const now = new Date();
    const todayStr = toDateKey(now);

    if (bundle.settings.notifications.upcomingTasks) {
      let idx = 100;
      for (const task of bundle.tasks) {
        if (task.scheduledDate === todayStr && task.startTime && task.state !== 'completed') {
          const [hh, mm] = task.startTime.split(':').map(Number);
          if (!Number.isNaN(hh) && !Number.isNaN(mm)) {
            const fireAt = new Date();
            fireAt.setHours(hh, mm, 0, 0);
            fireAt.setMinutes(fireAt.getMinutes() - 5);
            if (fireAt.getTime() > Date.now() + 5000) {
              notifications.push({
                id: idx++,
                title: `Upcoming Mission: ${task.title}`,
                body: `Starts at ${task.startTime} (${task.estimatedMinutes}m)`,
                schedule: { at: fireAt, allowWhileIdle: true },
              });
            }
          }
        }
      }
    }

    if (bundle.settings.notifications.habitReminders) {
      const evening = new Date();
      evening.setHours(20, 0, 0, 0);
      if (evening.getTime() <= Date.now()) {
        evening.setDate(evening.getDate() + 1);
      }
      notifications.push({
        id: 901,
        title: 'FOCUSLOCK Daily Habits Check-In',
        body: 'Protect your streak—verify your remaining daily habits before midnight.',
        schedule: { at: evening, allowWhileIdle: true },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
  } catch {
    // ignore if notification scheduling unsupported
  }
}

export async function shareContentNative(title: string, text: string): Promise<boolean> {
  if (isNativeMobile()) {
    try {
      await Share.share({
        title,
        text,
        dialogTitle: title,
      });
      return true;
    } catch {
      return false;
    }
  }

  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return true;
    } catch {
      return false;
    }
  }

  try {
    await navigator.clipboard.writeText(`${title}\n\n${text}`);
    return true;
  } catch {
    return false;
  }
}

export async function triggerHaptic(kind: 'light' | 'success' | 'warning' = 'light'): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    if (kind === 'light') {
      await Haptics.impact({ style: ImpactStyle.Light });
    } else if (kind === 'success') {
      await Haptics.notification({ type: NotificationType.Success });
    } else {
      await Haptics.notification({ type: NotificationType.Warning });
    }
  } catch {
    // ignore
  }
}

export async function syncNativeFocusLockPolicy(
  focusLock: FocusLockConfig,
  lockActive: boolean
): Promise<void> {
  if (getNativePlatform() !== 'android') return;
  try {
    await FocusLockPlugin.syncPolicy({
      isEnabled: focusLock.isEnabled,
      lockActive,
      blockedApps: focusLock.blockedApps,
    });
  } catch {
    // ignore if plugin unavailable
  }
}

export async function getAndroidLockPermissionsStatus(): Promise<{
  accessibilityEnabled: boolean;
  usageStatsGranted: boolean;
} | null> {
  if (getNativePlatform() !== 'android') return null;
  try {
    return await FocusLockPlugin.getPermissionsStatus();
  } catch {
    return null;
  }
}

export async function openAndroidAccessibilitySettings(): Promise<void> {
  if (getNativePlatform() !== 'android') return;
  await FocusLockPlugin.openAccessibilitySettings().catch(() => {});
}

export async function openAndroidUsageAccessSettings(): Promise<void> {
  if (getNativePlatform() !== 'android') return;
  await FocusLockPlugin.openUsageAccessSettings().catch(() => {});
}

export async function captureNativeCameraPhoto(
  mode: 'camera' | 'gallery'
): Promise<{ dataUrl: string; fileName: string; mimeType: string }> {
  const perms = await Camera.checkPermissions().catch(() => null);
  const needCamera = mode === 'camera' && perms?.camera !== 'granted';
  const needPhotos = mode === 'gallery' && perms?.photos !== 'granted';
  if (needCamera || needPhotos) {
    const requested = await Camera.requestPermissions({
      permissions: mode === 'camera' ? ['camera'] : ['photos'],
    });
    const granted = mode === 'camera' ? requested.camera === 'granted' : requested.photos !== 'denied';
    if (!granted) {
      throw new Error(
        mode === 'camera'
          ? 'Camera permission was denied. Enable camera access in device settings.'
          : 'Photo library permission was denied. Enable photo access in device settings.'
      );
    }
  }

  const photo = await Camera.getPhoto({
    quality: 88,
    allowEditing: false,
    resultType: CameraResultType.DataUrl,
    source: mode === 'camera' ? CameraSource.Camera : CameraSource.Photos,
    correctOrientation: true,
  });

  if (!photo.dataUrl) {
    throw new Error('No image was captured.');
  }
  const format = (photo.format || 'jpeg').toLowerCase();
  const mimeType =
    format === 'png'
      ? 'image/png'
      : format === 'webp'
        ? 'image/webp'
        : 'image/jpeg';
  const ext = format === 'png' ? 'png' : format === 'webp' ? 'webp' : 'jpg';
  return {
    dataUrl: photo.dataUrl,
    fileName: `${mode === 'camera' ? 'camera' : 'gallery'}_${Date.now()}.${ext}`,
    mimeType,
  };
}

export function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.12 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.36);
    });

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // ignore if browser blocks autoplay audio
  }
}
