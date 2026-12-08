import { friendlyAuth, loadConfig, parseAccountConfig, saveConfig, clearConfig } from '#lib/account/config.js';
import { onNudge } from '#lib/account/nudge.js';
import { accountClient, resetAccountClient, syncAccount } from '#lib/account/sync.js';

class AccountModel {
  email = $state<string | null>(null);
  configured = $state(false);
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
    this.message = 'Project saved on this device. Create an account or sign in.';
    await this.start();
  }

  async signIn(email: string, password: string) {
    if (!checkPassword(email, password, (text) => (this.message = text))) return;
    const client = accountClient();
    if (!client) return;
    this.message = '';
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error) this.message = friendlyAuth(error.message);
  }

  async signUp(email: string, password: string) {
    if (!checkPassword(email, password, (text) => (this.message = text))) return;
    const client = accountClient();
    if (!client) return;
    this.message = '';
    const { data, error } = await client.auth.signUp({ email: email.trim(), password });
    if (error) {
      this.message = friendlyAuth(error.message);
      return;
    }
    if (!data.session) this.message = 'Check your email to confirm the account, then sign in.';
  }

  async signOut() {
    const client = accountClient();
    if (client) await client.auth.signOut();
    this.email = null;
    this.syncState = 'idle';
    this.message = 'Signed out. Designs remain on this device and on the account.';
  }

  async changeProject() {
    const client = accountClient();
    if (client) await client.auth.signOut();
    clearConfig();
    resetAccountClient();
    this.configured = false;
    this.email = null;
    this.syncState = 'idle';
    this.message = '';
    this.stopListener?.();
    this.stopListener = null;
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
        this.message = 'Designs on this device match your account.';
      } while (this.again);
    } finally {
      this.syncing = false;
    }
  }
}

function checkPassword(email: string, password: string, report: (text: string) => void): boolean {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    report('Enter a valid email address.');
    return false;
  }
  if (password.length < 8) {
    report('Use at least 8 characters for the password.');
    return false;
  }
  return true;
}

export const account = new AccountModel();
