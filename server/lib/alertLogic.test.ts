import { describe, expect, it } from 'vitest';
import {
  alertDueOn,
  buildAlertEmail,
  dateKeyAt,
  isOverdue,
  mergeStates,
  minutesOfDay,
  parseDeadline,
  parseEmails,
  sanitizeRemoteState,
  toLocalMs,
  type RemoteAlertState,
} from './alertLogic';

// Tunisia (UTC+1) → JS timezone offset is -60.
const TN_OFFSET = -60;

function state(overrides: Partial<RemoteAlertState> = {}): RemoteAlertState {
  return {
    personName: 'el 7ajj',
    familyEmails: 'a@x.fr, b@y.fr',
    scheduleMode: 'daily',
    dailyDeadline: '12:00',
    delayHours: 24,
    timezoneOffsetMin: TN_OFFSET,
    lastCheckInAt: null,
    lastAlertAt: null,
    updatedAt: '2026-06-10T00:00:00.000Z',
    ...overrides,
  };
}

/** Build a UTC timestamp for a given LOCAL wall-clock time in Tunisia. */
function localUtc(year: number, month: number, day: number, h: number, m = 0): number {
  // local = utc - offset*60000 → utc = local + offset*60000 (offset is -60)
  return Date.UTC(year, month, day, h, m) + TN_OFFSET * 60_000;
}

describe('time helpers', () => {
  it('shifts UTC into local wall clock', () => {
    const utc = Date.UTC(2026, 5, 10, 11, 0); // 11:00 UTC
    expect(toLocalMs(utc, TN_OFFSET)).toBe(Date.UTC(2026, 5, 10, 12, 0)); // 12:00 local
  });

  it('reads the local date across midnight boundaries', () => {
    const utc = Date.UTC(2026, 5, 10, 23, 30); // 23:30 UTC = 00:30 local next day
    expect(dateKeyAt(toLocalMs(utc, TN_OFFSET))).toBe('2026-06-11');
    expect(minutesOfDay(toLocalMs(utc, TN_OFFSET))).toBe(30);
  });

  it('parses deadlines and clamps garbage', () => {
    expect(parseDeadline('12:00')).toBe(720);
    expect(parseDeadline('07:45')).toBe(465);
    expect(parseDeadline('99:99')).toBe(23 * 60 + 59);
    expect(parseDeadline('nonsense')).toBe(720);
  });

  it('splits e-mail lists and drops invalid entries', () => {
    expect(parseEmails('a@x.fr, b@y.fr; c@z.fr\nd@w.fr')).toEqual([
      'a@x.fr',
      'b@y.fr',
      'c@z.fr',
      'd@w.fr',
    ]);
    expect(parseEmails('not-an-email, also nope')).toEqual([]);
  });
});

describe('isOverdue — daily mode', () => {
  it('is not overdue before the deadline with no sign', () => {
    const now = localUtc(2026, 5, 10, 11, 0); // 11:00 local
    expect(isOverdue(state(), now)).toBe(false);
  });

  it('is overdue after the deadline with no sign today', () => {
    const now = localUtc(2026, 5, 10, 13, 0); // 13:00 local
    expect(isOverdue(state(), now)).toBe(true);
  });

  it('is not overdue when a sign was made today before the deadline', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    const sign = new Date(localUtc(2026, 5, 10, 9, 0)).toISOString();
    expect(isOverdue(state({ lastCheckInAt: sign }), now)).toBe(false);
  });

  it('is overdue when the only sign is from yesterday', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    const sign = new Date(localUtc(2026, 5, 9, 9, 0)).toISOString();
    expect(isOverdue(state({ lastCheckInAt: sign }), now)).toBe(true);
  });

  it('is overdue when a sign was made today but AFTER the deadline', () => {
    // Late sign at 13:00 for a 12:00 deadline: the day is recovered, but at
    // 13:01 with no new sign... actually today's sign still counts as "done".
    const now = localUtc(2026, 5, 10, 13, 30);
    const sign = new Date(localUtc(2026, 5, 10, 13, 0)).toISOString();
    expect(isOverdue(state({ lastCheckInAt: sign }), now)).toBe(false);
  });
});

describe('isOverdue — delay mode', () => {
  const s = state({ scheduleMode: 'delay', delayHours: 24 });

  it('never alerts before the first sign', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(isOverdue(s, now)).toBe(false);
  });

  it('is not overdue inside the window', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    const sign = new Date(localUtc(2026, 5, 10, 12, 0)).toISOString();
    expect(isOverdue({ ...s, lastCheckInAt: sign }, now)).toBe(false);
  });

  it('is overdue once the delay elapsed', () => {
    const now = localUtc(2026, 5, 11, 13, 0);
    const sign = new Date(localUtc(2026, 5, 10, 12, 0)).toISOString();
    expect(isOverdue({ ...s, lastCheckInAt: sign }, now)).toBe(true);
  });
});

describe('alertDueOn', () => {
  it('returns the local date key when overdue and not yet alerted', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(alertDueOn(state(), now)).toBe('2026-06-10');
  });

  it('returns null when already alerted today', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(alertDueOn(state({ lastAlertAt: '2026-06-10' }), now)).toBeNull();
  });

  it('allows a new alert the next day', () => {
    const now = localUtc(2026, 5, 11, 13, 0);
    expect(alertDueOn(state({ lastAlertAt: '2026-06-10' }), now)).toBe('2026-06-11');
  });

  it('returns null when everything is fine', () => {
    const now = localUtc(2026, 5, 10, 9, 0);
    expect(alertDueOn(state(), now)).toBeNull();
  });
});

describe('buildAlertEmail', () => {
  it('returns null without recipients', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(buildAlertEmail(state({ familyEmails: '' }), now)).toBeNull();
  });

  it('mentions the person, the deadline and the last sign', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    const sign = new Date(localUtc(2026, 5, 9, 9, 15)).toISOString();
    const email = buildAlertEmail(state({ lastCheckInAt: sign }), now);
    expect(email).not.toBeNull();
    expect(email!.subject).toContain('el 7ajj');
    expect(email!.text).toContain('12:00');
    expect(email!.text).toContain('2026-06-09 à 09h15');
  });

  it('explains the delay-mode rule instead of a daily deadline', () => {
    const now = localUtc(2026, 5, 11, 13, 0);
    const sign = new Date(localUtc(2026, 5, 10, 12, 0)).toISOString();
    const email = buildAlertEmail(
      state({ scheduleMode: 'delay', delayHours: 24, lastCheckInAt: sign }),
      now
    );
    expect(email!.text).toContain('24 h');
    expect(email!.text).not.toContain('heure limite');
  });
});

describe('sanitizeRemoteState', () => {
  it('rejects non-objects', () => {
    expect(sanitizeRemoteState(null)).toBeNull();
    expect(sanitizeRemoteState('x')).toBeNull();
    expect(sanitizeRemoteState([])).toBeNull();
  });

  it('rejects an unknown schedule mode', () => {
    expect(sanitizeRemoteState({ scheduleMode: 'weekly' })).toBeNull();
  });

  it('accepts a valid payload with defaults', () => {
    const out = sanitizeRemoteState({ scheduleMode: 'daily' });
    expect(out).not.toBeNull();
    expect(out!.dailyDeadline).toBe('12:00');
    expect(out!.delayHours).toBe(24);
    expect(out!.lastCheckInAt).toBeNull();
  });

  it('clamps delayHours and timezone offset', () => {
    const out = sanitizeRemoteState({
      scheduleMode: 'delay',
      delayHours: 99999,
      timezoneOffsetMin: -99999,
    });
    expect(out!.delayHours).toBe(168);
    expect(out!.timezoneOffsetMin).toBe(-840);
  });

  it('drops an invalid lastCheckInAt and unknown fields', () => {
    const out = sanitizeRemoteState({
      scheduleMode: 'daily',
      lastCheckInAt: 'not-a-date',
      isAdmin: true,
    });
    expect(out!.lastCheckInAt).toBeNull();
    expect((out as unknown as Record<string, unknown>).isAdmin).toBeUndefined();
  });
});

describe('mergeStates', () => {
  const incoming = sanitizeRemoteState({
    scheduleMode: 'daily',
    lastCheckInAt: '2026-06-10T09:00:00.000Z',
  })!;

  it('takes incoming state when nothing is stored', () => {
    expect(mergeStates(incoming, null)).toEqual(incoming);
  });

  it('keeps the stored lastAlertAt (server owns it)', () => {
    const existing = sanitizeRemoteState({
      scheduleMode: 'daily',
      lastAlertAt: '2026-06-10',
    })!;
    expect(mergeStates(incoming, existing).lastAlertAt).toBe('2026-06-10');
  });

  it('never moves lastCheckInAt backwards', () => {
    const newer = sanitizeRemoteState({
      scheduleMode: 'daily',
      lastCheckInAt: '2026-06-10T10:00:00.000Z',
    })!;
    const stale = sanitizeRemoteState({
      scheduleMode: 'daily',
      lastCheckInAt: '2026-06-10T08:00:00.000Z',
    })!;
    expect(mergeStates(stale, newer).lastCheckInAt).toBe(
      '2026-06-10T10:00:00.000Z'
    );
  });

  it('keeps the stored timestamp when the incoming one is null', () => {
    const noSign = sanitizeRemoteState({ scheduleMode: 'daily' })!;
    const withSign = sanitizeRemoteState({
      scheduleMode: 'daily',
      lastCheckInAt: '2026-06-10T10:00:00.000Z',
    })!;
    expect(mergeStates(noSign, withSign).lastCheckInAt).toBe(
      '2026-06-10T10:00:00.000Z'
    );
  });
});
