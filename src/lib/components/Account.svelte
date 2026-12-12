<script lang="ts">
  import { asset } from '$app/paths';
  import { account } from '#lib/account/account.svelte.js';
  import { authProviders } from '#lib/account/providers.js';
  import { sheetDrag, tap } from '#lib/motion/motion.js';

  let dialog = $state<HTMLDialogElement | null>(null);
  let url = $state('');
  let anonKey = $state('');
  let email = $state('');
  let copied = $state(false);
  let busy = $state(false);
  let googleBusy = $state(false);

  function open() {
    copied = false;
    void tap('light');
    dialog?.showModal();
  }

  function close() {
    dialog?.close();
  }

  async function copySql() {
    const response = await fetch(asset('account-schema.sql'));
    if (!response.ok) {
      account.message = 'The setup SQL could not be loaded.';
      return;
    }
    await navigator.clipboard.writeText(await response.text());
    copied = true;
  }

  async function run(task: () => Promise<void>) {
    busy = true;
    try {
      await task();
    } finally {
      busy = false;
    }
  }
</script>

<button type="button" class="account" class:account-mark={!!account.email} title={account.email ?? 'Sign in'} onclick={open}>{account.email ? account.email[0]?.toUpperCase() : 'Sign in'}</button>

<dialog bind:this={dialog} class="auth-sheet" use:sheetDrag aria-labelledby="account-title">
  <span class="sheet-handle" aria-hidden="true"></span>
  <h2 id="account-title">{account.email ? 'Account' : 'Sign in'}</h2>
  {#if account.email}
    <p>{account.email}</p>
    <p class="hint">Designs, templates, photos, and the last opened design follow this account. They also stay on this device when you are offline.</p>
    <p class="hint" aria-live="polite">{account.message}</p>
    <div class="button-row">
      <button type="button" class="ghost" disabled={busy || account.syncState === 'syncing'} onclick={() => run(() => account.sync())}>Sync now</button>
      <button type="button" class="ghost" disabled={busy} onclick={() => run(() => account.signOut())}>Sign out</button>
      <button type="button" class="primary" onclick={close}>Close</button>
    </div>
  {:else if !account.configured}
    <p>Sign in with email so designs and settings open on any device. The first sign-in keeps what is already saved here.</p>
    <ol class="steps">
      <li>Create a free project at supabase.com.</li>
      <li>Open the SQL editor, paste the setup, and run it.</li>
      <li>In Authentication, enable Email. Set the Site URL, and add this site’s /auth/callback address as a redirect URL.</li>
      <li>In Project Settings, API, copy the project URL and the anon or publishable key.</li>
    </ol>
    <form
      onsubmit={(event) => {
        event.preventDefault();
        void run(() => account.connect(url, anonKey));
      }}
    >
      <div class="field">
        <label for="supabaseUrl">Project URL</label>
        <input id="supabaseUrl" type="url" autocomplete="off" bind:value={url} placeholder="https://your-project.supabase.co" required />
      </div>
      <div class="field">
        <label for="supabaseKey">Public key</label>
        <input id="supabaseKey" type="password" autocomplete="off" bind:value={anonKey} placeholder="anon or publishable key" required />
      </div>
      <p class="hint" aria-live="polite">{account.message}</p>
      <div class="button-row">
        <button type="button" class="ghost" onclick={copySql}>{copied ? 'Setup copied' : 'Copy setup SQL'}</button>
        <button type="submit" class="primary" disabled={busy}>Save project</button>
      </div>
    </form>
  {:else}
    <p>Sign in to keep designs and templates with you. Work already stored on this device is copied to the account.</p>
    {#if authProviders.google}
      <button type="button" class="google" disabled={busy || googleBusy} onclick={() => { void tap('medium'); googleBusy = true; void account.signInWithProvider('google').finally(() => { googleBusy = false; }); }}>
        {#if googleBusy}
          <span class="spin" aria-hidden="true"></span>
          Connecting…
        {:else}
          <svg class="google-g" viewBox="0 0 18 18" aria-hidden="true">
            <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
            <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
            <path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.05l3.01-2.33z" />
            <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
          </svg>
          Continue with Google
        {/if}
      </button>
      <p class="or-line"><span>or continue with email</span></p>
    {/if}
    <form
      onsubmit={(event) => {
        event.preventDefault();
        void run(() => account.sendMagicLink(email));
      }}
    >
      <div class="field">
        <label for="accountEmail">Email</label>
        <input id="accountEmail" type="email" inputmode="email" autocomplete="email" bind:value={email} required />
      </div>
      <p class="hint" aria-live="polite">{account.message}</p>
      <div class="button-row">
        <button type="submit" class="primary" disabled={busy}>{busy ? 'Sending…' : 'Email me a sign-in link'}</button>
        <button type="button" class="ghost" onclick={close}>Close</button>
      </div>
    </form>
    {#if account.manualProject}
      <div class="button-row">
        <button type="button" class="ghost" disabled={busy} onclick={() => run(() => account.changeProject())}>Use a different project</button>
      </div>
    {/if}
  {/if}
</dialog>
