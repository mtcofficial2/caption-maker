<script lang="ts">
  import { asset } from '$app/paths';
  import { account } from '#lib/account/account.svelte.js';
  import { authProviders } from '#lib/account/providers.js';

  let dialog = $state<HTMLDialogElement | null>(null);
  let url = $state('');
  let anonKey = $state('');
  let email = $state('');
  let copied = $state(false);
  let busy = $state(false);

  function open() {
    copied = false;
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

<dialog bind:this={dialog} aria-labelledby="account-title">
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
    <p>Enter your email. The link signs you in on this device, and the first time it creates the account. Work already stored here is copied to the account instead of being replaced.</p>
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
    {#if authProviders.google}
      <div class="button-row">
        <button type="button" class="ghost" disabled={busy} onclick={() => run(() => account.signInWithProvider('google'))}>Continue with Google</button>
      </div>
    {/if}
    {#if account.manualProject}
      <div class="button-row">
        <button type="button" class="ghost" disabled={busy} onclick={() => run(() => account.changeProject())}>Use a different project</button>
      </div>
    {/if}
  {/if}
</dialog>
