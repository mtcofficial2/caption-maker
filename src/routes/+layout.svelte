<script lang="ts">
  import { resolve } from '$app/paths';
  import { page, updated } from '$app/state';
  import { onMount } from 'svelte';
  import { registerSW } from 'virtual:pwa-register';
  import { fade } from 'svelte/transition';
  import { account } from '#lib/account/account.svelte.js';
  import Account from '#lib/components/Account.svelte';
  import { installConsole } from '#lib/log.js';
  import { reloadOnceForStaleModule } from '#lib/pwa/stale.js';
  import '../app.css';

  let { children } = $props();
  let canInstall = $state(false);
  let updateReady = $state(false);
  let applyUpdate: ((reload?: boolean) => Promise<void>) | null = null;
  let promptEvent: (Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> }) | null = null;
  const editing = $derived(page.url.pathname.includes('/edit'));

  onMount(() => {
    installConsole();
    const onPreloadError = (event: Event) => {
      event.preventDefault();
      reloadOnceForStaleModule((event as Event & { payload?: unknown }).payload ?? event);
    };
    window.addEventListener('vite:preloadError', onPreloadError);
    void account.start();
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    const onPrompt = (event: Event) => {
      event.preventDefault();
      promptEvent = event as Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> };
      canInstall = !standalone;
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', () => {
      canInstall = false;
    });
    const refresh = registerSW({
      onNeedRefresh() {
        updateReady = true;
      },
      onRegisteredSW(_url, registration) {
        void dropLegacyCache();
        if (!registration) return;
        window.setInterval(() => {
          void registration.update();
        }, 60_000);
      }
    });
    applyUpdate = refresh as (reload?: boolean) => Promise<void>;
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('vite:preloadError', onPreloadError);
    };
  });

  async function dropLegacyCache() {
    if (!('caches' in window)) return;
    const keys = await caches.keys();
    const replaced = keys.some((key) => key.startsWith('workbox-'));
    if (!replaced) return;
    await Promise.all(keys.filter((key) => key.startsWith('chameleon-caption-')).map((key) => caches.delete(key)));
  }

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    promptEvent = null;
    canInstall = false;
  }
</script>

<svelte:head>
  <title>Chameleon Caption Maker</title>
</svelte:head>

<a class="skip" href="#main">Skip to content</a>
<header class="site-header" class:editing>
  {#if editing}
    <a class="back" href={resolve('/')} aria-label="Back">←</a>
  {/if}
  <a class="brand" href={resolve('/')}>
    <span class="mark" aria-hidden="true">C</span>
    <span>
      <h1>Chameleon Caption Studio</h1>
    </span>
  </a>
  <div class="header-actions">
    {#if canInstall}
      <button type="button" class="install" onclick={install}>Install app</button>
    {/if}
    <p
      class="pill"
      role="status"
      data-state={account.email ? (account.syncState === 'syncing' ? 'syncing' : account.syncState === 'error' ? 'error' : 'synced') : 'local'}
    >
      <span class="status-dot" aria-hidden="true"></span>
      <span class="pill-text">
        {#if account.email && account.syncState === 'syncing'}
          Syncing…
        {:else if account.email && account.syncState === 'error'}
          Not synced
        {:else if account.email}
          Synced
        {:else}
          Saved on this device
        {/if}
      </span>
    </p>
    <Account />
  </div>
</header>

{#if updateReady || updated.current}
  <div class="update-banner" role="status">
    <p>Update ready, tap to refresh.</p>
    <button
      type="button"
      class="primary"
      onclick={() => {
        if (applyUpdate) void applyUpdate(true);
        else location.reload();
      }}>Refresh</button>
  </div>
{/if}

{#key page.url.pathname}
  <div class="view-pane" in:fade={{ duration: 220 }}>
    {@render children()}
  </div>
{/key}
