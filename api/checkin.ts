import type { VercelRequest, VercelResponse } from '@vercel/node';
import { mergeStates, sanitizeRemoteState } from '../server/lib/alertLogic.js';
import { readState, writeState } from '../server/lib/blobStore.js';

/**
 * POST /api/checkin
 * Called by the PWA after each check-in (or settings save) to sync the
 * "last sign-in" state the cron job reads. Protected by CHECKIN_SECRET.
 */
export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  const secret = process.env.CHECKIN_SECRET;
  const provided =
    typeof req.headers['x-checkin-secret'] === 'string'
      ? req.headers['x-checkin-secret']
      : '';
  if (!secret || provided !== secret) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }

  const incoming = sanitizeRemoteState(req.body);
  if (!incoming) {
    res.status(400).json({ error: 'invalid_payload' });
    return;
  }

  try {
    const existing = await readState();
    const merged = mergeStates(incoming, existing);
    await writeState(merged);
    res.status(200).json({ ok: true, lastCheckInAt: merged.lastCheckInAt });
  } catch (err) {
    console.error('checkin sync failed', err);
    res.status(500).json({ error: 'storage_failure' });
  }
}
