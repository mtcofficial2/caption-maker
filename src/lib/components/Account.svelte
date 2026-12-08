<script lang="ts">
  import { asset } from '$app/paths';
  import { account } from '#lib/account/account.svelte.js';

  let dialog = $state<HTMLDialogElement | null>(null);
  let url = $state('');
  let anonKey = $state('');
  let email = $state('');
  let password = $state('');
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

<button type="button" class="account" title={account.email ?? 'Sign in'} onclick={open}>{account.email ?? 'Sign in'}</button>

<dialog bind:this={dialog} aria-labelledby="account-title">
  <h2 id="account-title">{account.email ? 'Account' : 'Sign in'}</h2>
  {#if account.email}
    <p>{account.email}</p>
    <p class="hint" aria-live="polite">{account.message}</p>
    <div class="button-row">
      <button type="button" class="ghost" disabled={busy || account.syncState === 'syncing'} onclick={() => run(() => account.sync())}>Sync now</button>
      <button type="button" class="ghost" disabled={busy} onclick={() => run(() => account.signOut())}>Sign out</button>
      <button type="button" class="primary" onclick={close}>Close</button>
    </div>
  {:else if !account.configured}
    <p>Sign in with email to open the same designs, templates, and photos on another device.</p>
    <ol class="steps">
      <li>Create a free project at supabase.com.</li>
      <li>Open the SQL editor, paste the setup, and run it.</li>
      <li>In Authentication, add this site address. Turn off email confirmation if you want to sign in immediately.</li>
      <li>In Project Settings, API, copy the project URL and the anon or publishable key.</li>
    </ol>
    <div class="field">
      <label for="supabaseUrl">Project URL</label>
      <input id="supabaseUrl" type="url" autocomplete="off" bind:value={url} placeholder="https://your-project.supabase.co" />
    </div>
    <div class="field">
      <label for="supabaseKey">Public key</label>
      <input id="supabaseKey" type="password" autocomplete="off" bind:value={anonKey} placeholder="anon or publishable key" />
    </div>
    <p class="hint" aria-live="polite">{account.message}</p>
    <div class="button-row">
      <button type="button" class="ghost" onclick={copySql}>{copied ? 'Setup copied' : 'Copy setup SQL'}</button>
      <button type="button" class="primary" disabled={busy} onclick={() => run(() => account.connect(url, anonKey))}>Save project</button>
    </div>
  {:else}
    <p>Use the same email on each device. Designs stay on this device and are copied to the account.</p>
    <div class="field">
      <label for="accountEmail">Email</label>
      <input id="accountEmail" type="email" autocomplete="username" bind:value={email} />
    </div>
    <div class="field">
      <label for="accountPassword">Password</label>
      <input id="accountPassword" type="password" autocomplete="current-password" bind:value={password} />
    </div>
    <p class="hint" aria-live="polite">{account.message}</p>
    <div class="button-row">
      <button type="button" class="ghost" disabled={busy} onclick={() => run(() => account.signUp(email, password))}>Create account</button>
      <button type="button" class="primary" disabled={busy} onclick={() => run(() => account.signIn(email, password))}>Sign in</button>
    </div>
    <div class="button-row">
      <button type="button" class="ghost" disabled={busy} onclick={() => run(() => account.changeProject())}>Use a different project</button>
      <button type="button" class="ghost" onclick={close}>Close</button>
    </div>
  {/if}
</dialog>
