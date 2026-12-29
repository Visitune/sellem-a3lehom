/**
 * Pure alert logic shared by the serverless endpoints.
 * No I/O here: everything is unit-testable without a Blob store or Resend.
 */

export interface RemoteAlertState {
  personName: string;
  familyEmails: string;
  scheduleMode: 'daily' | 'delay';
  dailyDeadline: string; // "HH:MM" in the family's local time
  delayHours: number; // 12..168
  timezoneOffsetMin: number; // JS getTimezoneOffset(): UTC − local, in minutes
  lastCheckInAt: string | null; // ISO
  lastAlertAt: string | null; // local YYYY-MM-DD of the last sent alert
  updatedAt: string; // ISO
}

export interface AlertEmail {
  subject: string;
  text: string;
}

const EMAIL_SPLIT = /[,;\s]+/;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEADLINE_RE = /^(\d{1,2}):(\d{2})$/;

export function parseEmails(raw: string): string[] {
  return (raw ?? '')
    .split(EMAIL_SPLIT)
    .map((e) => e.trim())
    .filter((e) => e.includes('@') && e.includes('.'));
}

/** Parse "HH:MM" into minutes-of-day; falls back to 12:00. */
export function parseDeadline(raw: string): number {
  const m = DEADLINE_RE.exec(raw ?? '');
  if (!m) return 12 * 60;
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return h * 60 + min;
}

/** Shift a UTC timestamp into the family's local wall clock (as a fake-UTC ms). */
export function toLocalMs(utcMs: number, timezoneOffsetMin: number): number {
  return utcMs - timezoneOffsetMin * 60_000;
}

/** Local YYYY-MM-DD for a local-shifted timestamp (read via UTC getters). */
export function dateKeyAt(localMs: number): string {
  const d = new Date(localMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Minutes since local midnight for a local-shifted timestamp. */
export function minutesOfDay(localMs: number): number {
  const d = new Date(localMs);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function formatMinutes(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}h${m}`;
}

/**
 * Is the family's reassurance missing right now?
 * - daily: no sign today AND past the local deadline
 * - delay: last sign older than delayHours (a device that never started
 *   checking in yet does not raise alerts)
 */
export function isOverdue(state: RemoteAlertState, nowMs: number): boolean {
  const localNow = toLocalMs(nowMs, state.timezoneOffsetMin);
  const todayKey = dateKeyAt(localNow);
  const lastMs = state.lastCheckInAt ? Date.parse(state.lastCheckInAt) : null;

  if (state.scheduleMode === 'delay') {
    if (lastMs === null || !Number.isFinite(lastMs)) return false;
    return nowMs - lastMs > state.delayHours * 3_600_000;
  }

  if (lastMs !== null && Number.isFinite(lastMs)) {
    const lastKey = dateKeyAt(toLocalMs(lastMs, state.timezoneOffsetMin));
    if (lastKey === todayKey) return false;
  }

  return minutesOfDay(localNow) > parseDeadline(state.dailyDeadline);
}

/**
 * Returns the local date key an alert should be sent for, or null.
 * At most one alert per family per local day.
 */
export function alertDueOn(state: RemoteAlertState, nowMs: number): string | null {
  if (!isOverdue(state, nowMs)) return null;
  const todayKey = dateKeyAt(toLocalMs(nowMs, state.timezoneOffsetMin));
  if (state.lastAlertAt === todayKey) return null;
  return todayKey;
}

export function buildAlertEmail(
  state: RemoteAlertState,
  nowMs: number
): AlertEmail | null {
  const emails = parseEmails(state.familyEmails);
  if (emails.length === 0) return null;

  const name = state.personName.trim() || 'el 7ajj';
  const localNow = toLocalMs(nowMs, state.timezoneOffsetMin);
  const nowKey = dateKeyAt(localNow);
  const nowTime = formatMinutes(minutesOfDay(localNow));
  const lastMs = state.lastCheckInAt ? Date.parse(state.lastCheckInAt) : null;

  let lastInfo = 'Aucun signe n’a encore été enregistré.';
  if (lastMs !== null && Number.isFinite(lastMs)) {
    const localLast = toLocalMs(lastMs, state.timezoneOffsetMin);
    lastInfo = `Dernier signe le ${dateKeyAt(localLast)} à ${formatMinutes(minutesOfDay(localLast))}.`;
  }

  let reason: string;
  if (state.scheduleMode === 'delay') {
    reason = `${name} n’a pas fait signe depuis plus de ${state.delayHours} h (aujourd’hui ${nowKey}, ${nowTime}).`;
  } else {
    reason = `${name} n’a pas encore fait signe aujourd’hui (heure limite ${state.dailyDeadline} dépassée, ${nowTime}).`;
  }

  const subject = `Alerte Sellem a3lehom — ${name} n’a pas fait signe`;
  const text = [
    `Bonjour,`,
    ``,
    reason,
    lastInfo,
    ``,
    `Merci de prendre des nouvelles.`,
    ``,
    `— Alerte automatique « Sellem a3lehom » (${nowKey} à ${nowTime})`,
  ].join('\n');

  return { subject, text };
}

/** Whitelist + type-check the payload POSTed by the PWA. */
export function sanitizeRemoteState(raw: unknown): RemoteAlertState | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;

  const scheduleMode = d.scheduleMode === 'delay' ? 'delay' : d.scheduleMode === 'daily' ? 'daily' : null;
  if (!scheduleMode) return null;

  const deadline = typeof d.dailyDeadline === 'string' && DEADLINE_RE.test(d.dailyDeadline)
    ? d.dailyDeadline
    : '12:00';

  const delayHours = Number(d.delayHours);
  const timezoneOffsetMin = Number(d.timezoneOffsetMin);

  const lastCheckInAt =
    typeof d.lastCheckInAt === 'string' && Number.isFinite(Date.parse(d.lastCheckInAt))
      ? d.lastCheckInAt
      : null;

  return {
    personName: typeof d.personName === 'string' ? d.personName.slice(0, 100) : 'el 7ajj',
    familyEmails: typeof d.familyEmails === 'string' ? d.familyEmails.slice(0, 500) : '',
    scheduleMode,
    dailyDeadline: deadline,
    delayHours: Number.isFinite(delayHours)
      ? Math.min(168, Math.max(12, Math.round(delayHours)))
      : 24,
    timezoneOffsetMin: Number.isFinite(timezoneOffsetMin)
      ? Math.min(840, Math.max(-840, Math.round(timezoneOffsetMin)))
      : 0,
    lastCheckInAt,
    lastAlertAt:
      typeof d.lastAlertAt === 'string' && DATE_KEY_RE.test(d.lastAlertAt)
        ? d.lastAlertAt
        : null,
    updatedAt:
      typeof d.updatedAt === 'string' && Number.isFinite(Date.parse(d.updatedAt))
        ? d.updatedAt
        : new Date().toISOString(),
  };
}

/**
 * Merge an incoming client state with the stored one: the server owns
 * `lastAlertAt`, and a check-in timestamp never moves backwards.
 */
export function mergeStates(
  incoming: RemoteAlertState,
  existing: RemoteAlertState | null
): RemoteAlertState {
  if (!existing) return incoming;

  const incomingMs = incoming.lastCheckInAt ? Date.parse(incoming.lastCheckInAt) : null;
  const existingMs = existing.lastCheckInAt ? Date.parse(existing.lastCheckInAt) : null;
  const keepExisting =
    existingMs !== null &&
    (incomingMs === null || existingMs > incomingMs);

  return {
    ...incoming,
    lastCheckInAt: keepExisting ? existing.lastCheckInAt : incoming.lastCheckInAt,
    lastAlertAt: existing.lastAlertAt,
    updatedAt: new Date().toISOString(),
  };
}
