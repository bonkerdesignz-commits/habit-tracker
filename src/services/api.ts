import type { DashboardBundle } from '../types/focuslock';
import { getPref, isNativeMobile, setPref } from './nativeBridge';
import { handleLocalMobileRequest } from './mobileStore';

let inMemorySessionToken: string | null = null;
const REMOTE_SERVER_PREF_KEY = 'focuslock_remote_server_url';
let cachedRemoteServerUrl: string | null | undefined = undefined;

export function setApiSessionToken(token: string | null): void {
  inMemorySessionToken = token;
}

export function getApiSessionToken(): string | null {
  return inMemorySessionToken;
}

export async function getRemoteServerUrl(): Promise<string | null> {
  if (cachedRemoteServerUrl !== undefined) return cachedRemoteServerUrl;
  const val = await getPref(REMOTE_SERVER_PREF_KEY);
  cachedRemoteServerUrl = val ? val.replace(/\/+$/, '') : null;
  return cachedRemoteServerUrl;
}

export async function setRemoteServerUrl(url: string | null): Promise<void> {
  const cleaned = url ? url.trim().replace(/\/+$/, '') : null;
  cachedRemoteServerUrl = cleaned || null;
  await setPref(REMOTE_SERVER_PREF_KEY, cachedRemoteServerUrl);
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const native = isNativeMobile();
  const remoteBase = native ? await getRemoteServerUrl() : null;

  if (native && !remoteBase) {
    return handleLocalMobileRequest<T>(url, options);
  }

  const targetUrl = remoteBase && url.startsWith('/') ? `${remoteBase}${url}` : url;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (inMemorySessionToken) {
    headers.Authorization = `Bearer ${inMemorySessionToken}`;
  }

  const res = await fetch(targetUrl, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => ({}))
    : {};
  if (!res.ok) {
    if (res.status === 404 && !contentType.includes('application/json')) {
      throw new Error(
        'Backend API (/api) is unavailable on static hosting. Run the Node server (`npm run build && npm start`) or use the hosted app URL.'
      );
    }
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface BundleResponse {
  bundle: DashboardBundle;
  id?: string;
  duplicatePrevented?: boolean;
}

export interface EvidenceUploadPayload {
  taskId: string | null;
  dataUrl: string;
  fileName: string;
  kind: 'photo' | 'screenshot';
  runAiSummary: boolean;
  markComplete: boolean;
}

export async function uploadEvidenceWithProgress(
  payload: EvidenceUploadPayload,
  onProgress: (percent: number) => void
): Promise<BundleResponse> {
  const native = isNativeMobile();
  const remoteBase = native ? await getRemoteServerUrl() : null;

  if (native && !remoteBase) {
    onProgress(25);
    await new Promise((r) => setTimeout(r, 80));
    onProgress(65);
    const res = await handleLocalMobileRequest<BundleResponse>('/api/evidence', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    onProgress(100);
    return res;
  }

  const targetUrl = remoteBase ? `${remoteBase}/api/evidence` : '/api/evidence';

  return new Promise<BundleResponse>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', targetUrl, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (inMemorySessionToken) {
      xhr.setRequestHeader('Authorization', `Bearer ${inMemorySessionToken}`);
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(95, Math.max(5, Math.round((evt.loaded / evt.total) * 90)));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      onProgress(100);
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        parsed = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(parsed as unknown as BundleResponse);
      } else {
        reject(new Error((parsed.error as string) || `Upload failed (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading evidence. Check your connection and retry.'));
    };

    xhr.ontimeout = () => {
      reject(new Error('Evidence upload timed out. Please retry.'));
    };

    onProgress(5);
    xhr.send(JSON.stringify(payload));
  });
}

export async function syncActiveTimerToServer(
  timer: DashboardBundle['activeTimer']
): Promise<void> {
  try {
    if (timer) {
      await apiRequest('/api/timer', {
        method: 'PUT',
        body: JSON.stringify(timer),
      });
    } else {
      await apiRequest('/api/timer', {
        method: 'DELETE',
      });
    }
  } catch {
    // non-fatal sync fallback; local/Capacitor Prefs still persist activeTimer
  }
}
