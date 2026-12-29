import { get, list, put } from '@vercel/blob';
import type { RemoteAlertState } from './alertLogic.js';

const PREFIX = 'sellem-state/';
const STATE_FILE = 'state.json';

function token(): string {
  const t = process.env.BLOB_READ_WRITE_TOKEN;
  if (!t) throw new Error('BLOB_READ_WRITE_TOKEN is not set');
  return t;
}

function stateUrl(state: { url: string } | null): string | null {
  return state?.url ?? null;
}

/** Read the stored alert state, or null when none exists yet. */
export async function readState(): Promise<RemoteAlertState | null> {
  try {
    const found = await list({ prefix: PREFIX, limit: 1, token: token() });
    const url = stateUrl(found.blobs[0] ?? null);
    if (!url) return null;
    const res = await get(url, { access: 'public', useCache: false, token: token() });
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
    token: token(),
  });
}
