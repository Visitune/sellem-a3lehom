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

/** Read the stored alert state, or null when none exists yet. */
export async function readState(): Promise<RemoteAlertState | null> {
  const t = token();

  try {
    const direct = stateUrlFromToken(t);
    if (direct) {
      const res = await get(direct, { access: 'public', useCache: false, token: t });
      if (res) {
        const text = await new Response(res.stream).text();
        return JSON.parse(text) as RemoteAlertState;
      }
      // null → fall through to the list() fallback below
    }
  } catch (err) {
    if (err instanceof BlobNotFoundError) return null;
    if (err instanceof SyntaxError) return null;
    // Unexpected token format: fall back to listing below.
  }

  try {
    const found = await list({ prefix: PREFIX, limit: 1, token: t });
    const url = found.blobs[0]?.url;
    if (!url) return null;
    const res = await get(url, { access: 'public', useCache: false, token: t });
    if (!res) return null;
    const text = await new Response(res.stream).text();
    return JSON.parse(text) as RemoteAlertState;
  } catch (err) {
    if (err instanceof SyntaxError) return null;
    throw err;
  }
}

/** Overwrite the stored alert state (single JSON document). */
export async function writeState(state: RemoteAlertState): Promise<void> {
  await put(`${PREFIX}${STATE_FILE}`, JSON.stringify(state), {
    access: 'public',
    allowOverwrite: true,
    contentType: 'application/json',
    // Default is a 30-day CDN cache: a cron tick right after a write could
    // then read a stale state and send a duplicate alert.
    cacheControlSeconds: 0,
    token: token(),
  });
}
