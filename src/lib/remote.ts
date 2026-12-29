import type { AppSettings, CheckInEntry } from '../types';

/**
 * Best-effort sync of the "last sign-in" state to the serverless endpoint so
 * the Vercel cron can e-mail the family when the sign is overdue.
 * Never throws: a failed sync must not break the check-in itself.
 */

const PENDING_KEY = 'sellem_pending_checkin_v1';

interface PendingSync {
  lastCheckInAt: string | null;
}

function latestTimestamp(history: CheckInEntry[]): string | null {
  if (history.length === 0) return null;
  const sorted = [...history].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  return sorted[0].timestamp;
}

export function buildCheckinPayload(
  settings: AppSettings,
  history: CheckInEntry[]
): Record<string, unknown> {
  return {
    personName: settings.personName,
    familyEmails: settings.familyEmails,
    scheduleMode: settings.scheduleMode,
    dailyDeadline: settings.dailyDeadline,
    delayHours: settings.delayHours,
    timezoneOffsetMin: new Date().getTimezoneOffset(),
    lastCheckInAt: latestTimestamp(history),
  };
}

function storePending(lastCheckInAt: string | null): void {
  try {
    const payload: PendingSync = { lastCheckInAt };
    localStorage.setItem(PENDING_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors: the next check-in will retry anyway.
  }
}

export function clearPending(): void {
  try {
    localStorage.removeItem(PENDING_KEY);
  } catch {
    // Ignore
  }
}

/** Returns true when the server acknowledged the sync. */
export async function syncCheckin(
  settings: AppSettings,
  history: CheckInEntry[]
): Promise<boolean> {
  if (!settings.alertEnabled || !settings.apiSecret.trim()) {
    clearPending();
    return false;
  }

  const payload = buildCheckinPayload(settings, history);

  try {
    const res = await fetch('/api/checkin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-checkin-secret': settings.apiSecret.trim(),
      },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      clearPending();
      return true;
    }
    storePending((payload.lastCheckInAt as string | null) ?? null);
    return false;
  } catch {
    // Offline or endpoint not deployed: remember and retry later.
    storePending((payload.lastCheckInAt as string | null) ?? null);
    return false;
  }
}

/** Retry a previously failed sync (call on app start / back online). */
export async function retryPendingSync(
  settings: AppSettings,
  history: CheckInEntry[]
): Promise<void> {
  try {
    if (!localStorage.getItem(PENDING_KEY)) return;
  } catch {
    return;
  }
  await syncCheckin(settings, history);
}
