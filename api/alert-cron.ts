import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  alertDueOn,
  buildAlertEmail,
  parseEmails,
} from '../server/lib/alertLogic.js';
import { readStateSnapshot, writeState } from '../server/lib/blobStore.js';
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

  let snap;
  try {
    snap = await readStateSnapshot();
  } catch (err) {
    console.error('alert cron: storage read failed', err);
    res.status(500).json({ error: 'storage_failure' });
    return;
  }

  if (!snap) {
    res.status(200).json({ ok: true, skipped: 'no_state' });
    return;
  }

  const state = snap.state;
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

  // Claim the alert BEFORE sending, with a compare-and-swap on the ETag: a
  // concurrent tick (or a stale read) can no longer send a duplicate. If the
  // claim fails, someone else owns this alert → do not send.
  let claimEtag: string | null = null;
  try {
    claimEtag = await writeState(
      { ...state, lastAlertAt: dueOn, updatedAt: new Date().toISOString() },
      { ifMatch: snap.etag ?? undefined }
    );
  } catch (err) {
    console.error('alert cron: claim failed (already claimed?)', err);
    res.status(200).json({ ok: true, skipped: 'claim_conflict' });
    return;
  }

  const result = await sendAlertEmail(recipients, email);
  if (!result.ok) {
    console.error('alert cron: send failed', result.error);
    // Release the claim so the next tick retries the delivery.
    try {
      await writeState(
        { ...state, updatedAt: new Date().toISOString() },
        { ifMatch: claimEtag ?? undefined }
      );
    } catch (err) {
      console.error('alert cron: claim release failed', err);
    }
    res.status(500).json({ error: 'email_failure' });
    return;
  }

  res.status(200).json({ ok: true, alerted: dueOn, recipients: recipients.length });
}
