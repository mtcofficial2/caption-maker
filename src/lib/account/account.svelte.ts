import { friendlyAuth, hasSavedConfig, isEmail, loadConfig, parseAccountConfig, saveConfig, clearConfig } from '#lib/account/config.js';
import { onNudge } from '#lib/account/nudge.js';
import type { OAuthProviderName } from '#lib/account/providers.js';
import { authProviders } from '#lib/account/providers.js';
import { authCallbackUrlHere } from '#lib/account/redirect.js';
import { accountClient, resetAccountClient, syncAccount } from '#lib/account/sync.js';
import { hydratePreferences } from '#lib/persist/preferences.js';

class AccountModel {
  email = $state<string | null>(null);
  configured = $state(false);
  manualProject = $state(false);
  syncState = $state<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  message = $state('');
  revision = $state(0);

  private syncing = false;
  private again = false;
  private stopListener: (() => void) | null = null;

  constructor() {
    onNudge(() => {
      void this.sync();
    });
  }

  async start() {
    await hydratePreferences();
    this.manualProject = hasSavedConfig();
    this.configured = loadConfig() !== null;
    const client = accountClient();
    this.stopListener?.();
    this.stopListener = null;
    if (!client) {
      this.email = null;
      return;
    }
    const { data } = client.auth.onAuthStateChange((event, session) => {
      this.email = session?.user.email ?? null;
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session) {
        setTimeout(() => {
          void this.sync();
        }, 0);
      }
      if (event === 'SIGNED_OUT') {
        this.email = null;
        this.syncState = 'idle';
      }
    });
    this.stopListener = () => data.subscription.unsubscribe();
  }

  async connect(url: string, anonKey: string) {
    const parsed = parseAccountConfig(url, anonKey);
    if (!parsed.ok) {
      this.message = parsed.error;
      return;
    }
    saveConfig(parsed.config);
    resetAccountClient();
    this.configured = true;
    this.manualProject = true;
    this.message = 'Project saved on this device. Enter your email to get a sign-in link.';
    await this.start();
  }

  async sendMagicLink(email: string) {
    if (!isEmail(email)) {
      this.message = 'Enter a valid email address.';
      return;
    }
    const client = accountClient();
    if (!client) {
      this.message = 'Add the Supabase project before signing in.';
      return;
    }
    this.message = '';
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: authCallbackUrlHere(),
        shouldCreateUser: true
      }
    });
    if (error) {
      this.message = friendlyAuth(error.message);
      return;
    }
    this.message = 'Check your email for a sign-in link, and open it in this browser.';
  }

  async signInWithProvider(provider: OAuthProviderName) {
    if (!authProviders[provider]) {
      this.message = 'That sign-in method is not turned on.';
      return;
    }
    const client = accountClient();
    if (!client) {
      this.message = 'Add the Supabase project before signing in.';
      return;
    }
    this.message = '';
    const { error } = await client.auth.signInWithOAuth({
      provider,
      options: { redirectTo: authCallbackUrlHere() }
    });
    if (error) this.message = friendlyAuth(error.message);
  }

  async signOut() {
    const client = accountClient();
    try {
      if (client) await client.auth.signOut({ scope: 'local' });
    } finally {
      this.email = null;
      this.syncState = 'idle';
      this.message = 'Signed out on this device. Designs stay here and on the account.';
    }
  }

  async changeProject() {
    const client = accountClient();
    if (client) await client.auth.signOut({ scope: 'local' });
    clearConfig();
    resetAccountClient();
    this.configured = loadConfig() !== null;
    this.manualProject = false;
    this.email = null;
    this.syncState = 'idle';
    this.message = '';
    this.stopListener?.();
    this.stopListener = null;
    if (this.configured) await this.start();
  }

  async sync() {
    if (!this.email) return;
    if (this.syncing) {
      this.again = true;
      return;
    }
    this.syncing = true;
    this.syncState = 'syncing';
    try {
      do {
        this.again = false;
        const result = await syncAccount();
        if (!result.ok) {
          this.syncState = 'error';
          this.message = result.error;
          if (this.again) continue;
          return;
        }
        if (result.changed) this.revision += 1;
        this.syncState = 'synced';
        this.message = 'Designs and settings on this device match your account.';
      } while (this.again);
    } finally {
      this.syncing = false;
    }
  }
}

export const account = new AccountModel();
