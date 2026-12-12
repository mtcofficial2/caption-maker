import { friendlyAuth } from '#lib/account/config.js';
import { authRedirectUrl } from '#lib/account/redirect.js';

/** Where Google should return. Native uses the app link. The website uses this origin and base path. */
export function googleAuthRedirect(pageHref: string, native: boolean): string {
  return authRedirectUrl(pageHref, native);
}

export type AuthReturn =
  | { type: 'code'; code: string }
  | { type: 'tokens'; accessToken: string; refreshToken: string }
  | { type: 'error'; message: string }
  | { type: 'empty' };

/** Read a PKCE code, an implicit-grant hash, or an error from a callback URL. */
export function readAuthReturn(href: string): AuthReturn {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return { type: 'empty' };
  }
  const hash = new URLSearchParams(url.hash.startsWith('#') ? url.hash.slice(1) : url.hash);
  const rawError = url.searchParams.get('error_description') || hash.get('error_description') || url.searchParams.get('error') || hash.get('error');
  if (rawError) return { type: 'error', message: friendlyGoogleError(rawError) };
  const code = url.searchParams.get('code');
  if (code) return { type: 'code', code };
  const accessToken = hash.get('access_token');
  const refreshToken = hash.get('refresh_token');
  if (accessToken && refreshToken) return { type: 'tokens', accessToken, refreshToken };
  return { type: 'empty' };
}

export function friendlyGoogleError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes('provider is not enabled') || text.includes('unsupported provider') || (text.includes('provider') && text.includes('not enabled'))) {
    return 'Google sign-in is not turned on yet. In Supabase, open Authentication → Providers and enable Google. Add the site callback and chameleon://auth/callback as redirect URLs.';
  }
  return friendlyAuth(message);
}
