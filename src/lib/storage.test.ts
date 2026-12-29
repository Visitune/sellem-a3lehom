import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyConfigFromUrl,
  buildAlertMessage,
  buildCheckInMessage,
  buildMailtoUrl,
  buildShareConfigUrl,
  buildWhatsAppUrl,
  computeStatus,
  DEFAULT_SETTINGS,
  getDateKey,
  loadHistory,
  loadSettings,
  sanitizeConfigPayload,
  sanitizePhone,
  saveHistory,
  saveSettings,
} from './storage';
import type { AppSettings, CheckInEntry, CheckInKind } from '../types';

const SETTINGS_KEY = 'sellem_settings_v1';
const HISTORY_KEY = 'sellem_history_v1';
const LEGACY_SETTINGS_KEY = 'fais_signe_settings_v1';
const LEGACY_HISTORY_KEY = 'fais_signe_history_v1';

function entry(
  iso: string,
  kind: CheckInKind = 'daily',
  dateKey?: string
): CheckInEntry {
  const d = new Date(iso);
  return {
    id: `id-${iso}`,
    timestamp: iso,
    dateKey: dateKey ?? getDateKey(d),
    kind,
    channel: 'local',
    note: 'note',
  };
}

function settings(overrides: Partial<AppSettings> = {}): AppSettings {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

beforeEach(() => {
  localStorage.clear();
});

describe('getDateKey', () => {
  it('formats a local YYYY-MM-DD key', () => {
    expect(getDateKey(new Date(2026, 0, 5, 15, 30))).toBe('2026-01-05');
    expect(getDateKey(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });
});

describe('computeStatus — daily deadline mode', () => {
  const s = settings({ scheduleMode: 'daily', dailyDeadline: '12:00' });

  it('is pending when the day has barely started', () => {
    const now = new Date(2026, 5, 10, 8, 0);
    const status = computeStatus(s, [], now);
    expect(status.state).toBe('pending');
    expect(status.checkedInToday).toBe(false);
    expect(status.msRemaining).toBe(4 * 3600 * 1000);
  });

  it('is soon within the last 2 hours', () => {
    const now = new Date(2026, 5, 10, 11, 0);
    expect(computeStatus(s, [], now).state).toBe('soon');
  });

  it('is overdue after the deadline with no sign', () => {
    const now = new Date(2026, 5, 10, 13, 0);
    const status = computeStatus(s, [], now);
    expect(status.state).toBe('overdue');
    expect(status.msRemaining).toBeLessThan(0);
  });

  it('is ok once a sign exists today, and rolls the deadline to tomorrow', () => {
    const now = new Date(2026, 5, 10, 13, 0);
    const today = entry(new Date(2026, 5, 10, 9, 15).toISOString());
    const status = computeStatus(s, [today], now);
    expect(status.state).toBe('ok');
    expect(status.checkedInToday).toBe(true);
    expect(getDateKey(status.nextDeadline)).toBe('2026-06-11');
  });

  it('stays overdue when the only sign is from yesterday', () => {
    const now = new Date(2026, 5, 10, 13, 0);
    const yesterday = entry(new Date(2026, 5, 9, 9, 0).toISOString());
    const status = computeStatus(s, [yesterday], now);
    expect(status.state).toBe('overdue');
    // Regression: must NOT claim a check-in happened today.
    expect(status.checkedInToday).toBe(false);
    expect(status.todayCheckIn).toBeNull();
  });

  it('clamps a malformed deadline to a sane time', () => {
    const now = new Date(2026, 5, 10, 13, 0);
    const broken = settings({ dailyDeadline: '99:99' });
    const status = computeStatus(broken, [], now);
    // Clamped to 23:59 → still pending/soon, never throwing.
    expect(['pending', 'soon']).toContain(status.state);
  });
});

describe('computeStatus — delay mode', () => {
  const s = settings({ scheduleMode: 'delay', delayHours: 24 });

  it('starts pending with the full delay remaining', () => {
    const now = new Date(2026, 5, 10, 8, 0);
    const status = computeStatus(s, [], now);
    expect(status.state).toBe('pending');
    expect(status.msRemaining).toBe(24 * 3600 * 1000);
  });

  it('is ok inside the delay window', () => {
    const now = new Date(2026, 5, 10, 8, 0);
    const last = entry(new Date(2026, 5, 10, 7, 0).toISOString());
    expect(computeStatus(s, [last], now).state).toBe('ok');
  });

  it('is overdue once the delay has elapsed', () => {
    const now = new Date(2026, 5, 11, 8, 0);
    const last = entry(new Date(2026, 5, 10, 7, 0).toISOString());
    expect(computeStatus(s, [last], now).state).toBe('overdue');
  });

  it('does not report "checked in today" when the last sign was yesterday (crash regression)', () => {
    const now = new Date(2026, 5, 10, 4, 0); // 21 h after the sign → inside the 24 h window
    const yesterday = entry(new Date(2026, 5, 9, 7, 0).toISOString());
    const status = computeStatus(s, [yesterday], now);
    // Inside the 24 h window → ok, but nothing recorded today.
    expect(status.state).toBe('ok');
    expect(status.checkedInToday).toBe(false);
    expect(status.todayCheckIn).toBeNull();
    expect(status.lastCheckIn?.id).toBe(yesterday.id);
  });
});

describe('sanitizePhone', () => {
  it('converts an 8-digit Tunisian number to international', () => {
    expect(sanitizePhone('20 123 456')).toBe('21620123456');
  });

  it('converts a 10-digit French number to international', () => {
    expect(sanitizePhone('06 12 34 56 78')).toBe('33612345678');
  });

  it('keeps an explicit + international prefix', () => {
    expect(sanitizePhone('+216 98 765 432')).toBe('21698765432');
  });

  it('strips a 00 prefix', () => {
    expect(sanitizePhone('0033612345678')).toBe('33612345678');
  });

  it('removes formatting characters', () => {
    expect(sanitizePhone('(216) 20-123-456')).toBe('21620123456');
  });
});

describe('buildWhatsAppUrl', () => {
  const message = 'Bonjour';

  it('falls back to the generic picker when nothing is configured', () => {
    const { url, needsPaste } = buildWhatsAppUrl(settings(), message);
    expect(url).toBe(`https://wa.me/?text=${encodeURIComponent(message)}`);
    expect(needsPaste).toBe(false);
  });

  it('builds a direct contact link with the sanitized number', () => {
    const s = settings({ whatsappMode: 'contact', whatsappPhone: '20123456' });
    const { url, needsPaste } = buildWhatsAppUrl(s, message);
    expect(url).toBe(`https://wa.me/21620123456?text=${encodeURIComponent(message)}`);
    expect(needsPaste).toBe(false);
  });

  it('uses the group URL and flags a manual paste (no pre-filled text possible)', () => {
    const s = settings({
      whatsappMode: 'group',
      whatsappGroupUrl: 'https://chat.whatsapp.com/AbC',
    });
    const { url, needsPaste } = buildWhatsAppUrl(s, message);
    expect(url).toBe('https://chat.whatsapp.com/AbC');
    expect(needsPaste).toBe(true);
  });

  it('adds https:// to a group URL given without a scheme', () => {
    const s = settings({ whatsappMode: 'group', whatsappGroupUrl: 'chat.whatsapp.com/AbC' });
    expect(buildWhatsAppUrl(s, message).url).toBe('https://chat.whatsapp.com/AbC');
  });
});

describe('buildCheckInMessage', () => {
  const s = settings({ personName: 'el 7ajj' });
  const ts = new Date(2026, 5, 10, 9, 30);

  it('builds the daily message', () => {
    const msg = buildCheckInMessage(s, ts, 'daily', 'Tout va bien');
    expect(msg).toContain('Sellem a3lehom');
    expect(msg).toContain('el 7ajj');
    expect(msg).toContain('Tout va bien');
  });

  it('builds the false-alert message when overdue', () => {
    const msg = buildCheckInMessage(s, ts, 'false_alert', '');
    expect(msg).toContain('Fausse alerte');
  });

  it('builds a resend message for a second sign the same day', () => {
    const msg = buildCheckInMessage(s, ts, 'resend', 'Encore là');
    expect(msg).toContain('Encore un signe');
  });

  it('appends selected emojis', () => {
    const msg = buildCheckInMessage(s, ts, 'daily', 'ok', ['👍', '❤️']);
    expect(msg.endsWith('👍❤️')).toBe(true);
  });
});

describe('buildMailtoUrl', () => {
  it('joins valid addresses and drops invalid ones', () => {
    const s = settings({ familyEmails: 'a@x.fr, pas-un-email, b@y.fr' });
    expect(buildMailtoUrl(s, 'sujet', 'corps')).toBe(
      `mailto:a@x.fr,b@y.fr?subject=${encodeURIComponent('sujet')}&body=${encodeURIComponent('corps')}`
    );
  });
});

describe('buildAlertMessage', () => {
  it('mentions the person and the missed deadline', () => {
    const s = settings({ personName: 'el 7ajj' });
    const now = new Date(2026, 5, 10, 13, 0);
    const status = computeStatus(s, [], now);
    const msg = buildAlertMessage(s, status);
    expect(msg).toContain('el 7ajj');
    expect(msg).toContain('12h00'); // the missed daily deadline
    expect(msg).toContain('prendre des nouvelles');
  });
});

describe('sanitizeConfigPayload', () => {
  it('drops unknown keys', () => {
    const out = sanitizeConfigPayload({ personName: 'x', evil: '<script>', __proto__: {} });
    expect(out).toEqual({ personName: 'x' });
  });

  it('rejects non-object payloads', () => {
    expect(sanitizeConfigPayload(null)).toEqual({});
    expect(sanitizeConfigPayload('string')).toEqual({});
    expect(sanitizeConfigPayload([1, 2])).toEqual({});
  });

  it('keeps only valid enum values', () => {
    const out = sanitizeConfigPayload({
      scheduleMode: 'weekly',
      whatsappMode: 'contact',
    });
    expect(out.scheduleMode).toBeUndefined();
    expect(out.whatsappMode).toBe('contact');
  });

  it('clamps delayHours into the allowed range', () => {
    expect(sanitizeConfigPayload({ delayHours: 5 }).delayHours).toBe(12);
    expect(sanitizeConfigPayload({ delayHours: 9999 }).delayHours).toBe(168);
    expect(sanitizeConfigPayload({ delayHours: 'NaN' }).delayHours).toBeUndefined();
  });

  it('coerces wrong types instead of trusting them', () => {
    const out = sanitizeConfigPayload({
      personName: { evil: true },
      soundEnabled: 'yes',
      simpleMode: true,
    });
    expect(out.personName).toBeUndefined();
    expect(out.soundEnabled).toBeUndefined();
    expect(out.simpleMode).toBe(true);
  });

  it('truncates over-long strings', () => {
    const out = sanitizeConfigPayload({ personName: 'a'.repeat(1000) });
    expect(out.personName?.length).toBe(300);
  });
});

describe('applyConfigFromUrl', () => {
  function setCfgParam(payload: unknown, encode = (s: string) => s) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    window.history.replaceState({}, '', `/?cfg=${encode(b64)}`);
  }

  it('returns null when no cfg parameter is present', () => {
    window.history.replaceState({}, '', '/');
    expect(applyConfigFromUrl()).toBeNull();
  });

  it('applies a valid config and cleans the URL', () => {
    setCfgParam({ personName: 'Mama', simpleMode: true, delayHours: 48 });
    const result = applyConfigFromUrl();
    expect(result?.personName).toBe('Mama');
    expect(result?.simpleMode).toBe(true);
    expect(result?.delayHours).toBe(48);
    expect(window.location.search).toBe('');
    expect(loadSettings().personName).toBe('Mama');
  });

  it('ignores an invalid base64/json payload without touching settings', () => {
    saveSettings(settings({ personName: 'original' }));
    window.history.replaceState({}, '', '/?cfg=%%%not-base64%%%');
    expect(applyConfigFromUrl()).toBeNull();
    expect(loadSettings().personName).toBe('original');
  });

  it('drops crafted payloads that contain only unknown keys', () => {
    saveSettings(settings({ personName: 'original' }));
    setCfgParam({ evil: 'payload', isAdmin: true });
    expect(applyConfigFromUrl()).toBeNull();
    expect(loadSettings().personName).toBe('original');
    expect((loadSettings() as unknown as Record<string, unknown>).isAdmin).toBeUndefined();
  });
});

describe('localStorage key migration', () => {
  it('reads legacy settings and migrates them to the new key', () => {
    localStorage.setItem(
      LEGACY_SETTINGS_KEY,
      JSON.stringify({ ...DEFAULT_SETTINGS, personName: 'legacy-person' })
    );
    expect(loadSettings().personName).toBe('legacy-person');
    expect(localStorage.getItem(SETTINGS_KEY)).toContain('legacy-person');
  });

  it('reads legacy history and migrates it to the new key', () => {
    const entries = [entry(new Date(2026, 5, 10).toISOString())];
    localStorage.setItem(LEGACY_HISTORY_KEY, JSON.stringify(entries));
    expect(loadHistory()).toHaveLength(1);
    expect(localStorage.getItem(HISTORY_KEY)).not.toBeNull();
  });

  it('prefers the new key when both exist', () => {
    localStorage.setItem(LEGACY_SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, personName: 'old' }));
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...DEFAULT_SETTINGS, personName: 'new' }));
    expect(loadSettings().personName).toBe('new');
  });

  it('caps stored history at 120 entries', () => {
    const many = Array.from({ length: 200 }, (_, i) =>
      entry(new Date(2026, 5, 10, 0, 0, i).toISOString())
    );
    saveHistory(many);
    expect(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')).toHaveLength(120);
  });

  it('returns defaults on corrupted JSON', () => {
    localStorage.setItem(SETTINGS_KEY, '{not json');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
    localStorage.setItem(HISTORY_KEY, '{not json');
    expect(loadHistory()).toEqual([]);
  });
});

describe('buildShareConfigUrl', () => {
  it('produces a link that round-trips through applyConfigFromUrl', () => {
    const s = settings({
      personName: 'Baba',
      simpleMode: false,
      familyEmails: 'a@x.fr',
      whatsappMode: 'contact',
      whatsappPhone: '20123456',
    });
    const url = new URL(buildShareConfigUrl(s));
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
    const applied = applyConfigFromUrl();
    expect(applied?.personName).toBe('Baba');
    expect(applied?.simpleMode).toBe(true); // share always forces simple mode
    expect(applied?.familyEmails).toBe('a@x.fr');
    expect(applied?.whatsappPhone).toBe('20123456');
  });
});
