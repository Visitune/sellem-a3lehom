import { describe, expect, it } from 'vitest';
import { stateUrlFromToken } from './blobStore.js';

describe('stateUrlFromToken', () => {
  it('derives the deterministic public URL of the state file', () => {
    expect(
      stateUrlFromToken('vercel_blob_rw_HpouAPxwov76ZQs7_S3cr3tValue')
    ).toBe(
      'https://HpouAPxwov76ZQs7.public.blob.vercel-storage.com/sellem-state/state.json'
    );
  });

  it('returns null for a token it cannot parse', () => {
    expect(stateUrlFromToken('')).toBeNull();
    expect(stateUrlFromToken('some_other_token_format')).toBeNull();
    expect(stateUrlFromToken('vercel_blob_rw_nostoreid')).toBeNull();
  });
});
