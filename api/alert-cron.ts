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

  // Read → decide → claim. A stale read makes the conditional claim fail, so
  // wait for the Blob edge to catch up and retry with a fresh read: either
  // the state really was claimed by a concurrent tick (→ not due anymore) or
  // our ETag was outdated (→ retry succeeds). Never sends twice: the claim
  // happens BEFORE the send.
  const ATTEMPTS = 3;
  const RETRY_DELAY_MS = 2_000;
  let claimed = false;
  let claimEtag: string | null = null;
  let dueOn: string | null = null;
  let email: ReturnType<typeof buildAlertEmail> = null;
  let recipients: string[] = [];
  let state;
  let lastAlertAt: string | null = null;

  for (let attempt = 0; attempt < ATTEMPTS && !claimed; attempt++) {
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

    state = snap.state;
    lastAlertAt = state.lastAlertAt;
    dueOn = alertDueOn(state, now);
    if (!dueOn) break;

    email = buildAlertEmail(state, now);
    recipients = parseEmails(state.familyEmails);
    if (!email || recipients.length === 0) break;

    try {
      claimEtag = await writeState(
        { ...state, lastAlertAt: dueOn, updatedAt: new Date().toISOString() },
        { ifMatch: snap.etag ?? undefined }
      );
      claimed = true;
    } catch (err) {
      if (attempt < ATTEMPTS - 1) {
        // Likely a stale ETag: give the edge a moment, then re-read/re-claim.
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        continue;
      }
      console.error('alert cron: claim failed (already claimed?)', err);
      res.status(200).json({ ok: true, skipped: 'claim_conflict' });
      return;
    }
  }

  if (!dueOn) {
    res.status(200).json({ ok: true, skipped: 'not_due', lastAlertAt });
    return;
  }

  if (!email || recipients.length === 0) {
    // No recipients configured: record the attempt anyway so we do not spam
    // the log on every tick, but do not mark the alert as sent.
    res.status(200).json({ ok: true, skipped: 'no_recipients' });
    return;
  }

  if (!claimed || !state) {
    res.status(200).json({ ok: true, skipped: 'claim_conflict' });
    return;
  }

  const result = await sendAlertEmail(recipients, email);
  if (!result.ok) {
    console.error('alert cron: send failed', result.error);
    // Release the claim (conditional on our own claim's ETag, so a check-in
    // arriving in the meantime is not clobbered) so the next tick retries.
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
