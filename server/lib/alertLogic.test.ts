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
} from './alertLogic.js';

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
    // Configured long before every scenario's "now" (2026-06-08 UTC).
    firstSeenAt: '2026-06-08T00:00:00.000Z',
    updatedAt: '2026-06-08T00:00:00.000Z',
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
  const signToday = (h: number, m = 0) =>
    new Date(localUtc(2026, 5, 10, h, m)).toISOString();
  const signYesterday = (h: number, m = 0) =>
    new Date(localUtc(2026, 5, 9, h, m)).toISOString();

  it('alerts a device configured before the deadline that never pressed', () => {
    // Configured on the 8th, still no sign on the 10th at 23:00 → overdue.
    const now = localUtc(2026, 5, 10, 23, 0);
    expect(isOverdue(state(), now)).toBe(true);
  });

  it('does not alert a device configured AFTER the deadline passed', () => {
    // firstSeenAt is 2026-06-08 12:00 local; evaluating the 08-08 12:00
    // deadline at 11:00 local would be before firstSeen → no alert yet.
    const now = localUtc(2026, 5, 8, 11, 0);
    expect(
      isOverdue(state({ firstSeenAt: new Date(localUtc(2026, 5, 8, 11, 30)).toISOString() }), now)
    ).toBe(false);
  });

  it('alerts once the first deadline after configuration passes', () => {
    const now = localUtc(2026, 5, 8, 13, 0); // after 12:00 on the 8th
    const configuredAt = new Date(localUtc(2026, 5, 8, 9, 0)).toISOString();
    expect(isOverdue(state({ firstSeenAt: configuredAt }), now)).toBe(true);
  });

  it('is not overdue before the deadline when yesterday has a sign', () => {
    const now = localUtc(2026, 5, 10, 11, 0); // 11:00 local, deadline 12:00
    expect(isOverdue(state({ lastCheckInAt: signYesterday(9, 0) }), now)).toBe(
      false
    );
  });

  it('is overdue after the deadline when only yesterday has a sign', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(isOverdue(state({ lastCheckInAt: signYesterday(9, 0) }), now)).toBe(
      true
    );
  });

  it('is not overdue when a sign was made today before the deadline', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(isOverdue(state({ lastCheckInAt: signToday(9, 0) }), now)).toBe(false);
  });

  it('is overdue when the only sign is two days old', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    const sign = new Date(localUtc(2026, 5, 8, 9, 0)).toISOString();
    expect(isOverdue(state({ lastCheckInAt: sign }), now)).toBe(true);
  });

  it('is not overdue when a sign was made today but AFTER the deadline', () => {
    // Late sign at 13:00 for a 12:00 deadline: today is recovered.
    const now = localUtc(2026, 5, 10, 13, 30);
    expect(isOverdue(state({ lastCheckInAt: signToday(13, 0) }), now)).toBe(false);
  });

  it('evaluates yesterday\'s deadline when the tick runs before today\'s', () => {
    // Tick at 11:00 local: today's 12:00 deadline has not passed yet, so the
    // deadline under evaluation is yesterday's.
    const now = localUtc(2026, 5, 10, 11, 0);
    expect(isOverdue(state({ lastCheckInAt: signYesterday(9, 0) }), now)).toBe(
      false
    );
    const twoDaysAgo = new Date(localUtc(2026, 5, 8, 9, 0)).toISOString();
    expect(isOverdue(state({ lastCheckInAt: twoDaysAgo }), now)).toBe(true);
  });

  it('stays correct on a late-night tick for UTC+2 (France, summer)', () => {
    // Tick at 22:30 local on the 10th, deadline 20:00, no sign on the 10th.
    const frOffset = -120;
    const now = Date.UTC(2026, 5, 10, 20, 30); // 22:30 local (UTC+2)
    const sign = new Date(Date.UTC(2026, 5, 9, 9, 0)).toISOString();
    expect(
      isOverdue(state({ timezoneOffsetMin: frOffset, lastCheckInAt: sign }), now)
    ).toBe(true);
    // Same tick with a sign on the 10th → fine.
    const todaySign = new Date(Date.UTC(2026, 5, 10, 9, 0)).toISOString();
    expect(
      isOverdue(
        state({ timezoneOffsetMin: frOffset, lastCheckInAt: todaySign }),
        now
      )
    ).toBe(false);
  });
});

describe('isOverdue — delay mode', () => {
  const s = state({ scheduleMode: 'delay', delayHours: 24 });

  it('anchors on firstSeenAt when no sign exists yet', () => {
    // Configured on the 8th, still nothing on the 10th → past 24 h → overdue.
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(isOverdue(s, now)).toBe(true);
    // Configured 3 h ago and never pressed → inside the window, no alert.
    const recent = new Date(localUtc(2026, 5, 10, 10, 0)).toISOString();
    expect(isOverdue({ ...s, firstSeenAt: recent }, now)).toBe(false);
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
  const missedSign = new Date(localUtc(2026, 5, 9, 9, 0)).toISOString();

  it('returns the local date key when overdue and not yet alerted', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(alertDueOn(state({ lastCheckInAt: missedSign }), now)).toBe(
      '2026-06-10'
    );
  });

  it('never alerts before the device is configured', () => {
    // firstSeenAt in the future relative to the tick → nothing to compare to.
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(
      alertDueOn(
        state({ firstSeenAt: new Date(localUtc(2026, 5, 12, 0, 0)).toISOString() }),
        now
      )
    ).toBeNull();
  });

  it('alerts a configured device that has never pressed the button', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(alertDueOn(state(), now)).toBe('2026-06-10');
  });

  it('returns null when already alerted for that deadline', () => {
    const now = localUtc(2026, 5, 10, 13, 0);
    expect(
      alertDueOn(state({ lastCheckInAt: missedSign, lastAlertAt: '2026-06-10' }), now)
    ).toBeNull();
  });

  it('allows a new alert the next day', () => {
    const now = localUtc(2026, 5, 11, 13, 0);
    expect(
      alertDueOn(state({ lastCheckInAt: missedSign, lastAlertAt: '2026-06-10' }), now)
    ).toBe('2026-06-11');
  });

  it('returns null when everything is fine', () => {
    // Tick before today's deadline → the evaluated deadline is yesterday's,
    // which has a sign → nothing to alert.
    const now = localUtc(2026, 5, 10, 9, 0);
    const yesterdaySign = new Date(localUtc(2026, 5, 9, 20, 0)).toISOString();
    expect(alertDueOn(state({ lastCheckInAt: yesterdaySign }), now)).toBeNull();
  });

  it('still reports yesterday\'s miss even after a fresh sign today', () => {
    // Signed today at 08:00 but nothing on the 9th → the 9th is genuinely
    // missed and the family should hear about it once.
    const now = localUtc(2026, 5, 10, 9, 0);
    const todaySign = new Date(localUtc(2026, 5, 10, 8, 0)).toISOString();
    expect(alertDueOn(state({ lastCheckInAt: todaySign }), now)).toBe(
      '2026-06-09'
    );
  });

  it('keys the alert on the missed deadline, not on the tick date', () => {
    // Tick on the 11th at 09:00 (before the 12:00 deadline): the deadline
    // evaluated is the 10th's → the alert is keyed to the 10th.
    const now = localUtc(2026, 5, 11, 9, 0);
    expect(alertDueOn(state({ lastCheckInAt: missedSign }), now)).toBe(
      '2026-06-10'
    );
    // Already alerted for the 10th → no duplicate, even a day later.
    expect(
      alertDueOn(state({ lastCheckInAt: missedSign, lastAlertAt: '2026-06-10' }), now)
    ).toBeNull();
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
