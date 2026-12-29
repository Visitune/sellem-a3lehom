import { BlobNotFoundError, get, list, put } from '@vercel/blob';
import type { RemoteAlertState } from './alertLogic.js';

const PREFIX = 'sellem-state/';
const STATE_FILE = 'state.json';

function token(): string {
  const t = process.env.BLOB_READ_WRITE_TOKEN;
  if (!t) throw new Error('BLOB_READ_WRITE_TOKEN is not set');
  return t;
}

/**
 * Deterministic public URL of the state file, derived from the token
 * (`vercel_blob_rw_<storeId>_<secret>` → `<storeId>.public.blob…`).
 *
 * Reading by URL is strongly consistent, unlike `list()` which is eventually
 * consistent: a cron tick right after a check-in write could otherwise read a
 * stale state and send a duplicate alert.
 */
export function stateUrlFromToken(t: string): string | null {
  const m = /^vercel_blob_rw_([A-Za-z0-9]+)_/.exec(t);
  if (!m) return null;
  return `https://${m[1]}.public.blob.vercel-storage.com/${PREFIX}${STATE_FILE}`;
}

export interface StateSnapshot {
  state: RemoteAlertState;
  /** ETag of the read — used for compare-and-swap writes (`ifMatch`). */
  etag: string | null;
}

async function parseGet(
  res: Awaited<ReturnType<typeof get>>
): Promise<StateSnapshot | null> {
  if (!res || !res.stream) return null;
  const text = await new Response(res.stream).text();
  try {
    return { state: JSON.parse(text) as RemoteAlertState, etag: res.blob.etag ?? null };
  } catch {
    return null;
  }
}

/** Read the stored alert state with its ETag, or null when none exists yet. */
export async function readStateSnapshot(): Promise<StateSnapshot | null> {
  const t = token();

  try {
    const direct = stateUrlFromToken(t);
    if (direct) {
      const res = await get(direct, { access: 'public', useCache: false, token: t });
      const snap = await parseGet(res);
      if (snap) return snap;
      if (res === null) return null; // 404: no state yet
      // Corrupt content → fall through to the list() fallback below.
    }
  } catch (err) {
    if (err instanceof BlobNotFoundError) return null;
    // Unexpected error: fall back to listing below.
  }

  try {
    const found = await list({ prefix: PREFIX, limit: 1, token: t });
    const url = found.blobs[0]?.url;
    if (!url) return null;
    const res = await get(url, { access: 'public', useCache: false, token: t });
    const snap = await parseGet(res);
    if (snap && !snap.etag) snap.etag = found.blobs[0].etag ?? null;
    return snap;
  } catch (err) {
    if (err instanceof BlobNotFoundError) return null;
    throw err;
  }
}

/** Read the stored alert state, or null when none exists yet. */
export async function readState(): Promise<RemoteAlertState | null> {
  return (await readStateSnapshot())?.state ?? null;
}

/**
 * Overwrite the stored alert state (single JSON document).
 *
 * - `cacheControlMaxAge: 60` (the minimum allowed): the default is a 30-day
 *   CDN cache, which made reads intermittently stale — a cron tick right
 *   after a write could then miss `lastAlertAt` and send a duplicate alert.
 * - `ifMatch`: compare-and-swap. Pass the ETag from `readStateSnapshot()` to
 *   claim the state atomically; the write fails if someone changed it since.
 *
 * @returns the new ETag (for a subsequent conditional write).
 */
export async function writeState(
  state: RemoteAlertState,
  opts: { ifMatch?: string } = {}
): Promise<string | null> {
  const res = await put(`${PREFIX}${STATE_FILE}`, JSON.stringify(state), {
    access: 'public',
    // `ifMatch` implies allowOverwrite; passing both is invalid.
    ...(opts.ifMatch ? { ifMatch: opts.ifMatch } : { allowOverwrite: true }),
    contentType: 'application/json',
    cacheControlMaxAge: 60,
    token: token(),
  });
  return res.etag ?? null;
}
