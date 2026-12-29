import type {
  AppSettings,
  CheckInEntry,
  CheckInKind,
  CheckInStatusInfo,
  DeliveryChannel,
  MoodPreset,
} from '../types';

const SETTINGS_KEY = 'sellem_settings_v1';
const HISTORY_KEY = 'sellem_history_v1';

// Legacy keys from the original "fais-signe" build, migrated once on read so
// existing users keep their settings and history.
const LEGACY_SETTINGS_KEY = 'fais_signe_settings_v1';
const LEGACY_HISTORY_KEY = 'fais_signe_history_v1';

function readKey(current: string, legacy: string): string | null {
  try {
    const fresh = localStorage.getItem(current);
    if (fresh !== null) return fresh;
    const old = localStorage.getItem(legacy);
    if (old !== null) {
      localStorage.setItem(current, old);
      return old;
    }
    return null;
  } catch {
    return null;
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  personName: 'el 7ajj',
  greetingLabel: 'Aslema',
  scheduleMode: 'daily',
  dailyDeadline: '12:00',
  delayHours: 24,
  whatsappMode: 'picker',
  whatsappGroupUrl: '',
  whatsappPhone: '',
  autoOpenWhatsApp: false,
  familyEmails: '',
  emergencyPhone: '',
  soundEnabled: true,
  simpleMode: false,
  reminderEnabled: false,
  alertEnabled: false,
  apiSecret: '',
};

export const QUICK_EMOJIS = [
  '😊',
  '❤️',
  '🤲',
  '👍',
  '☀️',
  '☕',
  '🌹',
  '🙏',
  '📞',
  '🎉',
];

export const MOOD_PRESETS: MoodPreset[] = [
  {
    id: 'fine',
    label: 'Labes, el hamdoulillah',
    message: 'Labes, el hamdoulillah. Tout va très bien aujourd’hui.',
  },
  {
    id: 'great',
    label: 'Sbah el khir, en forme',
    message: 'Sbah el khir ! Je suis bien réveillé et en forme.',
  },
  {
    id: 'later',
    label: 'J’appelle plus tard',
    message: 'Tout va bien, je vous appelle un peu plus tard.',
  },
  {
    id: 'callback',
    label: 'Rappelez-moi',
    message: 'Tout va bien, mais appelez-moi quand vous avez un moment.',
    isCallback: true,
  },
];

export function getDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatTimeFr(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}h${m}`;
}

export function formatFullDateFr(date: Date): string {
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function capitalizeFirst(str: string): string {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatDurationFr(ms: number): string {
  const abs = Math.abs(ms);
  const totalMinutes = Math.max(1, Math.floor(abs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days} j ${hours} h` : `${days} j`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours} h ${String(minutes).padStart(2, '0')}` : `${hours} h`;
  }
  return `${minutes} min`;
}

export function loadSettings(): AppSettings {
  try {
    const raw = readKey(SETTINGS_KEY, LEGACY_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      personName: parsed.personName === 'Baba' ? 'el 7ajj' : (parsed.personName ?? DEFAULT_SETTINGS.personName),
      delayHours: Math.min(168, Math.max(12, Number(parsed.delayHours) || 24)),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadHistory(): CheckInEntry[] {
  try {
    const raw = readKey(HISTORY_KEY, LEGACY_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CheckInEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(entries: CheckInEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, 120)));
  } catch {
    // Ignore storage quota errors silently
  }
}

const CONFIG_STRING_KEYS = [
  'personName',
  'greetingLabel',
  'dailyDeadline',
  'whatsappGroupUrl',
  'whatsappPhone',
  'familyEmails',
  'emergencyPhone',
  'apiSecret',
] as const;

const CONFIG_BOOL_KEYS = [
  'autoOpenWhatsApp',
  'soundEnabled',
  'simpleMode',
  'reminderEnabled',
  'alertEnabled',
] as const;

/**
 * Whitelist + type-check an incoming shared config. Unknown keys are dropped
 * and values are coerced/clamped, so a crafted ?cfg= link can only ever set
 * fields this app expects (never arbitrary data into localStorage).
 */
export function sanitizeConfigPayload(raw: unknown): Partial<AppSettings> {
  const out: Partial<AppSettings> = {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out;
  const data = raw as Record<string, unknown>;

  for (const key of CONFIG_STRING_KEYS) {
    const value = data[key];
    if (typeof value === 'string') {
      out[key] = value.slice(0, 300) as AppSettings[typeof key];
    }
  }

  for (const key of CONFIG_BOOL_KEYS) {
    const value = data[key];
    if (typeof value === 'boolean') {
      out[key] = value;
    }
  }

  if (data.scheduleMode === 'daily' || data.scheduleMode === 'delay') {
    out.scheduleMode = data.scheduleMode;
  }
  if (
    data.whatsappMode === 'picker' ||
    data.whatsappMode === 'group' ||
    data.whatsappMode === 'contact'
  ) {
    out.whatsappMode = data.whatsappMode;
  }

  const delay = Number(data.delayHours);
  if (Number.isFinite(delay)) {
    out.delayHours = Math.min(168, Math.max(12, Math.round(delay)));
  }

  return out;
}

export function applyConfigFromUrl(): AppSettings | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('cfg');
    if (!encoded) return null;

    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const binary = atob(padded + '='.repeat(padLen));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const data = sanitizeConfigPayload(JSON.parse(json));

    if (Object.keys(data).length === 0) {
      // Nothing valid inside: clean the URL but leave settings untouched.
      const emptyUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, document.title, emptyUrl);
      return null;
    }

    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...loadSettings(),
      ...data,
      delayHours: Math.min(168, Math.max(12, Number(data.delayHours) || 24)),
    };
    saveSettings(merged);

    // Clean query string so bookmarking/refreshing stays tidy
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, document.title, cleanUrl);
    return merged;
  } catch {
    return null;
  }
}

export function buildShareConfigUrl(settings: AppSettings): string {
  const payload: Partial<AppSettings> = {
    personName: settings.personName,
    greetingLabel: settings.greetingLabel,
    scheduleMode: settings.scheduleMode,
    dailyDeadline: settings.dailyDeadline,
    delayHours: settings.delayHours,
    whatsappMode: settings.whatsappMode,
    whatsappGroupUrl: settings.whatsappGroupUrl,
    whatsappPhone: settings.whatsappPhone,
    autoOpenWhatsApp: settings.autoOpenWhatsApp,
    familyEmails: settings.familyEmails,
    emergencyPhone: settings.emergencyPhone,
    soundEnabled: settings.soundEnabled,
    alertEnabled: settings.alertEnabled,
    apiSecret: settings.apiSecret,
    simpleMode: true,
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?cfg=${encoded}`;
}

export function computeStatus(
  settings: AppSettings,
  history: CheckInEntry[],
  now: Date
): CheckInStatusInfo {
  const todayKey = getDateKey(now);
  const sorted = [...history].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const lastCheckIn = sorted[0] ?? null;
  const todayCheckIn = sorted.find((e) => e.dateKey === todayKey) ?? null;

  if (settings.scheduleMode === 'delay') {
    const delayMs = settings.delayHours * 3600 * 1000;
    if (!lastCheckIn) {
      return {
        state: 'pending',
        checkedInToday: false,
        lastCheckIn: null,
        todayCheckIn: null,
        nextDeadline: new Date(now.getTime() + delayMs),
        msRemaining: delayMs,
        label: 'En attente de votre premier signe',
        detail: `Appuyez sur le bouton pour démarrer le délai de ${settings.delayHours} h.`,
      };
    }

    const lastDate = new Date(lastCheckIn.timestamp);
    const nextDeadline = new Date(lastDate.getTime() + delayMs);
    const msRemaining = nextDeadline.getTime() - now.getTime();
    const checkedInToday = !!todayCheckIn;

    if (msRemaining <= 0) {
      return {
        state: 'overdue',
        checkedInToday,
        lastCheckIn,
        todayCheckIn,
        nextDeadline,
        msRemaining,
        label: 'Temps dépassé — faites signe',
        detail: `Dernier signe le ${formatFullDateFr(lastDate)} à ${formatTimeFr(lastDate)}.`,
      };
    }

    if (msRemaining <= 2 * 3600 * 1000) {
      return {
        state: 'soon',
        checkedInToday,
        lastCheckIn,
        todayCheckIn,
        nextDeadline,
        msRemaining,
        label: `Signe attendu dans ${formatDurationFr(msRemaining)}`,
        detail: `Avant ${formatTimeFr(nextDeadline)} pour rassurer la famille.`,
      };
    }

    return {
      state: 'ok',
      // The last sign-in may be from a previous day: only claim "today" when
      // an entry actually exists for the current date (prevents a null
      // activeEntry crash in the confirmed view).
      checkedInToday: !!todayCheckIn,
      lastCheckIn,
      todayCheckIn,
      nextDeadline,
      msRemaining,
      label: `Tout est bon · Signe fait à ${formatTimeFr(lastDate)}`,
      detail: `Prochain signe dans ${formatDurationFr(msRemaining)} (${formatTimeFr(nextDeadline)}).`,
    };
  }

  // Daily deadline mode (default)
  const [hStr, mStr] = settings.dailyDeadline.split(':');
  const dlHour = Math.min(23, Math.max(0, Number(hStr) || 12));
  const dlMinute = Math.min(59, Math.max(0, Number(mStr) || 0));

  const todayDeadline = new Date(now);
  todayDeadline.setHours(dlHour, dlMinute, 0, 0);

  if (todayCheckIn) {
    const tomorrowDeadline = new Date(todayDeadline);
    tomorrowDeadline.setDate(tomorrowDeadline.getDate() + 1);
    const timeDone = formatTimeFr(new Date(todayCheckIn.timestamp));
    return {
      state: 'ok',
      checkedInToday: true,
      lastCheckIn,
      todayCheckIn,
      nextDeadline: tomorrowDeadline,
      msRemaining: tomorrowDeadline.getTime() - now.getTime(),
      label: `Signe fait aujourd’hui à ${timeDone}`,
      detail: `Prochain signe demain avant ${formatTimeFr(tomorrowDeadline)}.`,
    };
  }

  const msRemaining = todayDeadline.getTime() - now.getTime();
  if (msRemaining <= 0) {
    return {
      state: 'overdue',
      checkedInToday: false,
      lastCheckIn,
      todayCheckIn: null,
      nextDeadline: todayDeadline,
      msRemaining,
      label: `Heure limite dépassée (${formatTimeFr(todayDeadline)})`,
      detail: `En retard de ${formatDurationFr(msRemaining)}. Appuyez vite pour rassurer la famille.`,
    };
  }

  if (msRemaining <= 2 * 3600 * 1000) {
    return {
      state: 'soon',
      checkedInToday: false,
      lastCheckIn,
      todayCheckIn: null,
      nextDeadline: todayDeadline,
      msRemaining,
      label: `Signe à faire avant ${formatTimeFr(todayDeadline)}`,
      detail: `Il reste ${formatDurationFr(msRemaining)} avant le rappel familial.`,
    };
  }

  return {
    state: 'pending',
    checkedInToday: false,
    lastCheckIn,
    todayCheckIn: null,
    nextDeadline: todayDeadline,
    msRemaining,
    label: `Aucun signe aujourd’hui`,
    detail: `À faire avant ${formatTimeFr(todayDeadline)} (dans ${formatDurationFr(msRemaining)}).`,
  };
}

export function buildCheckInMessage(
  settings: AppSettings,
  timestamp: Date,
  kind: CheckInKind,
  note: string,
  emojis: string[] = []
): string {
  const name = settings.personName.trim() || 'el 7ajj';
  const dateStr = formatFullDateFr(timestamp);
  const timeStr = formatTimeFr(timestamp);
  const emojiSuffix = emojis.length > 0 ? ` ${emojis.join('')}` : '';

  if (kind === 'false_alert') {
    return `Fausse alerte ! C'est ${name} — labes, tout va bien finalement (${dateStr} à ${timeStr}). ${note}${emojiSuffix}`.trim();
  }

  if (kind === 'callback') {
    return `Sellem a3lehom ! C'est ${name} (${dateStr} à ${timeStr}). ${note}${emojiSuffix}`.trim();
  }

  if (kind === 'resend') {
    return `Sellem a3lehom ! Encore un signe de ${name} (${dateStr} à ${timeStr}) : ${note}${emojiSuffix}`.trim();
  }

  return `Sellem a3lehom ! C'est ${name} (${dateStr} à ${timeStr}) : ${note}${emojiSuffix}`.trim();
}

export function buildAlertMessage(settings: AppSettings, status: CheckInStatusInfo): string {
  const name = settings.personName.trim() || 'el 7ajj';
  const lastInfo = status.lastCheckIn
    ? `Dernier signe enregistré le ${formatFullDateFr(new Date(status.lastCheckIn.timestamp))} à ${formatTimeFr(new Date(status.lastCheckIn.timestamp))}.`
    : 'Aucun signe enregistré aujourd’hui.';
  return `Alerte Sellem a3lehom : ${name} n'a pas encore appuyé sur le bouton aujourd'hui (${formatTimeFr(status.nextDeadline)} dépassé). ${lastInfo} Merci de prendre des nouvelles.`;
}

export function sanitizePhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits.slice(1);
  if (digits.startsWith('00')) return digits.slice(2);
  // Tunisia: 8-digit local mobile/landline number
  if (/^\d{8}$/.test(digits)) return `216${digits}`;
  // France: 10-digit number starting with 0
  if (digits.startsWith('0') && digits.length === 10) return `33${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppUrl(settings: AppSettings, message: string): {
  url: string;
  needsPaste: boolean;
} {
  const encoded = encodeURIComponent(message);

  if (settings.whatsappMode === 'group' && settings.whatsappGroupUrl.trim()) {
    const raw = settings.whatsappGroupUrl.trim();
    const safeUrl = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
    return { url: safeUrl, needsPaste: true };
  }

  if (settings.whatsappMode === 'contact' && settings.whatsappPhone.trim()) {
    const clean = sanitizePhone(settings.whatsappPhone);
    if (clean.length >= 8) {
      return { url: `https://wa.me/${clean}?text=${encoded}`, needsPaste: false };
    }
  }

  return { url: `https://wa.me/?text=${encoded}`, needsPaste: false };
}

export function buildMailtoUrl(settings: AppSettings, subject: string, body: string): string {
  const emails = settings.familyEmails
    .split(/[,;\s]+/)
    .map((e) => e.trim())
    .filter((e) => e.includes('@'))
    .join(',');
  return `mailto:${emails}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function getLast7Days(history: CheckInEntry[], now: Date) {
  const days: Array<{ dateKey: string; dayShort: string; dayNum: number; entry: CheckInEntry | null; isToday: boolean }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = getDateKey(d);
    const entry = history.find((e) => e.dateKey === key) ?? null;
    days.push({
      dateKey: key,
      dayShort: d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''),
      dayNum: d.getDate(),
      entry,
      isToday: i === 0,
    });
  }
  return days;
}

export function formatChannelLabel(channel: DeliveryChannel): string {
  if (channel === 'whatsapp') return 'WhatsApp';
  if (channel === 'email') return 'E-mail';
  return 'Enregistré';
}

export function playConfirmationChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99]; // Warm C5-E5-G5 triad
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.08 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.6);
    });
  } catch {
    // Audio playback may be blocked silently
  }
}

export async function copyTextSafe(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
