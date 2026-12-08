import { describe, expect, it } from 'vitest';
import { parseAccountConfig } from '#lib/account/config.js';

function jwt(role: string): string {
  const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  return `${encode({ alg: 'none' })}.${encode({ role })}.sig`;
}

describe('parseAccountConfig', () => {
  it('accepts an https project URL and an anon key', () => {
    const result = parseAccountConfig('https://example.supabase.co/', jwt('anon'));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.config.url).toBe('https://example.supabase.co');
  });

  it('accepts a publishable key', () => {
    const result = parseAccountConfig('https://example.supabase.co', 'sb_publishable_abcdefghijklmnopqrstuvwxyz');
    expect(result.ok).toBe(true);
  });

  it('rejects a secret key', () => {
    expect(parseAccountConfig('https://example.supabase.co', jwt('service_role')).ok).toBe(false);
    expect(parseAccountConfig('https://example.supabase.co', 'sb_secret_abcdefghijklmnopqrstuvwxyz').ok).toBe(false);
  });

  it('rejects a URL that is not https', () => {
    expect(parseAccountConfig('http://example.supabase.co', jwt('anon')).ok).toBe(false);
  });
});
