declare global {
  interface Window {
    EpiqueAdminDesktop?: {
      isNativeAdminDesktop?: () => boolean;
      setSystemTheme?: (theme: 'light' | 'dark') => void;
      startDrag?: () => void;
      startResize?: (dir: string) => void;
      minimize?: () => void;
      toggleMaximize?: () => void;
      close?: () => void;
      isMaximized?: () => boolean;
    };
  }
}

let inMemorySessionToken: string | null = null;

export function isNativeAdminDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.EpiqueAdminDesktop &&
      typeof window.EpiqueAdminDesktop.isNativeAdminDesktop === 'function' &&
      window.EpiqueAdminDesktop.isNativeAdminDesktop(),
  );
}

export function getAdminSessionToken(): string | null {
  return inMemorySessionToken;
}

export function clearAdminSessionToken(): void {
  inMemorySessionToken = null;
}

export async function verifyAdminUnlockStatus(): Promise<{
  unlocked: boolean;
  nativeHostAvailable: boolean;
}> {
  if (!inMemorySessionToken) {
    try {
      const probe = await fetch('/api/admin/status', { cache: 'no-store' });
      return {
        unlocked: false,
        nativeHostAvailable: probe.status === 200 || probe.status === 401,
      };
    } catch {
      return { unlocked: false, nativeHostAvailable: false };
    }
  }

  try {
    const res = await fetch('/api/admin/status', {
      headers: { Authorization: `Bearer ${inMemorySessionToken}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      inMemorySessionToken = null;
      return { unlocked: false, nativeHostAvailable: true };
    }
    const data = (await res.json()) as { unlocked?: boolean };
    return { unlocked: Boolean(data.unlocked), nativeHostAvailable: true };
  } catch {
    return { unlocked: false, nativeHostAvailable: false };
  }
}

export async function unlockAdminDesktop(password: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const res = await fetch('/api/admin/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const payload = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      token?: string;
      error?: string;
    };
    if (!res.ok || !payload.ok || !payload.token) {
      inMemorySessionToken = null;
      return {
        ok: false,
        error: payload.error || 'Incorrect admin password.',
      };
    }
    inMemorySessionToken = payload.token;
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach local admin security service. Launch via admin.exe.',
    };
  }
}

export async function lockAdminDesktop(): Promise<void> {
  const token = inMemorySessionToken;
  inMemorySessionToken = null;
  if (!token) return;
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // ignore network failure on lock
  }
}
