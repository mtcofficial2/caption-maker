const KEY = 'chameleon.supabase.v1';

export type AccountConfig = {
  url: string;
  anonKey: string;
};

export function parseAccountConfig(url: string, anonKey: string): { ok: true; config: AccountConfig } | { ok: false; error: string } {
  const trimmedUrl = url.trim().replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    return { ok: false, error: 'Enter the project URL from Supabase, starting with https://.' };
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || (parsed.pathname !== '/' && parsed.pathname !== '')) {
    return { ok: false, error: 'Enter the project URL from Supabase, starting with https://.' };
  }
  const key = anonKey.trim();
  if (key.startsWith('sb_secret_') || jwtRole(key) === 'service_role') {
    return { ok: false, error: 'That is a secret key. Paste the anon or publishable key instead.' };
  }
  const publishable = key.startsWith('sb_publishable_') && key.length >= 24;
  if (!publishable && jwtRole(key) !== 'anon') {
    return { ok: false, error: 'Paste the anon or publishable key from Project Settings, API.' };
  }
  return { ok: true, config: { url: trimmedUrl, anonKey: key } };
}

export function loadConfig(): AccountConfig | null {
  const saved = readSaved();
  if (saved) return saved;
  const env = import.meta.env as Record<string, string | undefined>;
  const baked = parseAccountConfig(env.VITE_SUPABASE_URL ?? '', env.VITE_SUPABASE_ANON_KEY ?? '');
  return baked.ok ? baked.config : null;
}

export function saveConfig(config: AccountConfig) {
  localStorage.setItem(KEY, JSON.stringify(config));
}

export function clearConfig() {
  localStorage.removeItem(KEY);
}

export function hasSavedConfig(): boolean {
  return readSaved() !== null;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function friendlyAuth(message: string): string {
  const text = message.toLowerCase();
  if (text.includes('otp') || text.includes('expired') || text.includes('email link')) return 'That sign-in link has expired. Request a new one.';
  if (text.includes('rate') || text.includes('too many') || text.includes('once every')) return 'Too many emails were sent. Wait a minute and try again.';
  if (text.includes('signups not allowed') || text.includes('signup is disabled')) return 'New accounts are turned off. Enable the Email provider in Supabase.';
  if (text.includes('invalid login') || text.includes('invalid credentials')) return 'That email or password does not match.';
  if (text.includes('already registered') || text.includes('already been registered')) return 'An account with that email already exists. Sign in instead.';
  if (text.includes('email not confirmed')) return 'Confirm the email, then sign in.';
  if (text.includes('password')) return 'Use at least 8 characters for the password.';
  if (text.includes('failed to fetch') || text.includes('network')) return 'The account service could not be reached.';
  if (text.includes('invalid api key') || text.includes('jwt')) return 'The project URL or public key was rejected.';
  if (text.includes('relation') || text.includes('schema cache') || text.includes('does not exist')) {
    return 'The account storage is missing. Run the setup SQL in the Supabase SQL editor, then sync again.';
  }
  if (text.includes('row-level security') || text.includes('permission denied')) {
    return 'The account rejected the save. Run the setup SQL, then sync again.';
  }
  return 'The account could not be reached. Check the project URL and public key.';
}

function readSaved(): AccountConfig | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<AccountConfig> | null;
    if (!raw || typeof raw.url !== 'string' || typeof raw.anonKey !== 'string') return null;
    const parsed = parseAccountConfig(raw.url, raw.anonKey);
    return parsed.ok ? parsed.config : null;
  } catch {
    return null;
  }
}

function jwtRole(key: string): string | null {
  const parts = key.split('.');
  if (parts.length !== 3) return null;
  try {
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(padded)) as { role?: unknown };
    return typeof json.role === 'string' ? json.role : null;
  } catch {
    return null;
  }
}
