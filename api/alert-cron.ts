import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  alertDueOn,
  buildAlertEmail,
  parseEmails,
} from '../server/lib/alertLogic.js';
import { readState, writeState } from '../server/lib/blobStore.js';
import { sendAlertEmail } from '../server/lib/resend.js';

/**
 * GET /api/alert-cron
 * Triggered by Vercel Cron (see vercel.json). Checks whether the daily sign
 * is overdue and emails the family through Resend — at most one alert per
 * family per local day.
 *
 * Auth: Vercel Cron automatically sends `Authorization: Bearer ${CRON_SECRET}`.
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers.authorization ?? '';
  if (!cronSecret || auth !== `Bearer ${cronSecret}`) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  const now = Date.now();

  let state;
  try {
    state = await readState();
  } catch (err) {
    console.error('alert cron: storage read failed', err);
    res.status(500).json({ error: 'storage_failure' });
    return;
  }

  if (!state) {
    res.status(200).json({ ok: true, skipped: 'no_state' });
    return;
  }

  const dueOn = alertDueOn(state, now);
  if (!dueOn) {
    res.status(200).json({ ok: true, skipped: 'not_due', lastAlertAt: state.lastAlertAt });
    return;
  }

  const email = buildAlertEmail(state, now);
  const recipients = parseEmails(state.familyEmails);
  if (!email || recipients.length === 0) {
    // No recipients configured: record the attempt anyway so we do not spam
    // the log on every tick, but do not mark the alert as sent.
    res.status(200).json({ ok: true, skipped: 'no_recipients' });
    return;
  }

  const result = await sendAlertEmail(recipients, email);
  if (!result.ok) {
    console.error('alert cron: send failed', result.error);
    res.status(500).json({ error: 'email_failure' });
    return;
  }

  // Mark as sent only after a successful delivery, so a transient failure
  // is retried on the next cron tick.
  try {
    await writeState({ ...state, lastAlertAt: dueOn, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('alert cron: storage write failed', err);
  }

  res.status(200).json({ ok: true, alerted: dueOn, recipients: recipients.length });
}
