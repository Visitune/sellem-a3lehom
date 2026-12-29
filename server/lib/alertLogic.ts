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
  firstSeenAt: string; // ISO of the first sync — lets us alert a device that
  // was configured but never pressed the button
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

/** Local midnight (as a local-shifted ms) for the day containing localMs. */
function startOfLocalDay(localMs: number): number {
  const d = new Date(localMs);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/**
 * Most recent deadline that has already passed, as a local-shifted ms plus
 * its local date key.
 *
 * Working from "the last deadline that passed" instead of "today's deadline"
 * means a single daily cron tick is correct whatever hour it runs at: a tick
 * before today's deadline still evaluates yesterday's deadline.
 */
export function mostRecentDeadline(
  state: RemoteAlertState,
  nowMs: number
): { localMs: number; dateKey: string } {
  const localNow = toLocalMs(nowMs, state.timezoneOffsetMin);
  const todayDeadline =
    startOfLocalDay(localNow) + parseDeadline(state.dailyDeadline) * 60_000;
  const dl = localNow >= todayDeadline ? todayDeadline : todayDeadline - 86_400_000;
  return { localMs: dl, dateKey: dateKeyAt(dl) };
}

export function formatMinutes(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}h${m}`;
}

/**
 * Is the family's reassurance missing right now?
 * - daily: no sign on the date of the last deadline that passed
 *   (works at any tick hour — see mostRecentDeadline). A device that was
 *   configured but never pressed the button alerts once that deadline passes.
 * - delay: last sign older than delayHours (measured from the first sync for
 *   a device that has not started checking in yet)
 */
export function isOverdue(state: RemoteAlertState, nowMs: number): boolean {
  const lastMs = state.lastCheckInAt ? Date.parse(state.lastCheckInAt) : null;
  const firstSeenMs = Date.parse(state.firstSeenAt);

  if (state.scheduleMode === 'delay') {
    // Anchor on the first sign, or on the moment the device was configured
    // when no sign exists yet.
    const anchorMs =
      lastMs !== null && Number.isFinite(lastMs)
        ? lastMs
        : Number.isFinite(firstSeenMs)
          ? firstSeenMs
          : null;
    if (anchorMs === null) return false;
    return nowMs - anchorMs > state.delayHours * 3_600_000;
  }

  const deadline = mostRecentDeadline(state, nowMs);

  if (lastMs !== null && Number.isFinite(lastMs)) {
    const lastKey = dateKeyAt(toLocalMs(lastMs, state.timezoneOffsetMin));
    return lastKey !== deadline.dateKey;
  }

  // No sign ever: only alert if the device was already configured when this
  // deadline passed (otherwise a fresh install would alert immediately).
  if (!Number.isFinite(firstSeenMs)) return false;
  return toLocalMs(firstSeenMs, state.timezoneOffsetMin) < deadline.localMs;
}

/**
 * Returns the local date key an alert should be sent for, or null.
 * At most one alert per missed deadline (daily) or per local day (delay).
 */
export function alertDueOn(state: RemoteAlertState, nowMs: number): string | null {
  if (!isOverdue(state, nowMs)) return null;
  const dueKey =
    state.scheduleMode === 'delay'
      ? dateKeyAt(toLocalMs(nowMs, state.timezoneOffsetMin))
      : mostRecentDeadline(state, nowMs).dateKey;
  if (state.lastAlertAt === dueKey) return null;
  return dueKey;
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
    const missed = mostRecentDeadline(state, nowMs);
    reason = `${name} n’a pas fait signe avant l’heure limite du ${missed.dateKey} (${state.dailyDeadline}).`;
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

  const firstSeenRaw =
    typeof d.firstSeenAt === 'string' && Number.isFinite(Date.parse(d.firstSeenAt))
      ? d.firstSeenAt
      : null;
  const nowIso = new Date().toISOString();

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
    firstSeenAt: firstSeenRaw ?? nowIso,
    updatedAt:
      typeof d.updatedAt === 'string' && Number.isFinite(Date.parse(d.updatedAt))
        ? d.updatedAt
        : nowIso,
  };
}

/**
 * Merge an incoming client state with the stored one: the server owns
 * `lastAlertAt` and `firstSeenAt`, and a check-in timestamp never moves
 * backwards.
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
    firstSeenAt: existing.firstSeenAt,
    updatedAt: new Date().toISOString(),
  };
}
