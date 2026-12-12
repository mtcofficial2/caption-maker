import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { readAuthReturn } from '#lib/account/google.js';
import { accountClient } from '#lib/account/sync.js';
import { chameleon } from '#lib/native/plugin.js';

let seenUrl = '';

export async function completeAuthLink(raw: string): Promise<{ ok: boolean; message: string }> {
  if (!raw || raw === seenUrl) return { ok: false, message: '' };
  seenUrl = raw;
  const parsed = readAuthReturn(raw);
  try {
    await Browser.close();
  } catch {
    /* The custom tab is already gone. */
  }
  if (parsed.type === 'empty') return { ok: false, message: '' };
  if (parsed.type === 'error') return { ok: false, message: parsed.message };
  const client = accountClient();
  if (!client) return { ok: false, message: 'Add the Supabase project before signing in.' };
  if (parsed.type === 'code') {
    const { error } = await client.auth.exchangeCodeForSession(parsed.code);
    if (error) {
      const { friendlyGoogleError } = await import('#lib/account/google.js');
      return { ok: false, message: friendlyGoogleError(error.message) };
    }
    return { ok: true, message: '' };
  }
  const { error } = await client.auth.setSession({ access_token: parsed.accessToken, refresh_token: parsed.refreshToken });
  if (error) {
    const { friendlyGoogleError } = await import('#lib/account/google.js');
    return { ok: false, message: friendlyGoogleError(error.message) };
  }
  return { ok: true, message: '' };
}

export function installAuthHandoff(onResult: (result: { ok: boolean; message: string }) => void) {
  const opener = (raw: string) => {
    void completeAuthLink(raw).then((result) => {
      if (!result.ok && result.message) onResult({ ok: false, message: result.message });
      else if (result.ok) onResult(result);
    });
  };
  (window as Window & { __chameleonOpenAuth?: (raw: string) => void }).__chameleonOpenAuth = opener;
  void App.addListener('appUrlOpen', (event) => {
    if (!event.url.includes('auth/callback')) return;
    opener(event.url);
  });
}

export async function consumeAuthUrl(): Promise<string | null> {
  try {
    const result = await chameleon.consumeAuthUrl();
    return result.url || null;
  } catch (error) {
    console.error(error);
    return null;
  }
}

export async function openAuthBrowser(url: string) {
  await Browser.open({ url, presentationStyle: 'popover' });
}
