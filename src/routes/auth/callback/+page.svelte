<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { account } from '#lib/account/account.svelte.js';
  import { friendlyGoogleError } from '#lib/account/google.js';

  let stalled = $state(false);
  let linkError = $state('');

  $effect(() => {
    if (account.email) void goto(resolve('/'));
  });

  onMount(() => {
    const query = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const raw = query.get('error_description') || hash.get('error_description') || query.get('error') || hash.get('error') || '';
    linkError = raw ? friendlyGoogleError(raw) : '';
    const timer = setTimeout(() => {
      stalled = true;
    }, 8000);
    return () => clearTimeout(timer);
  });
</script>

<svelte:head>
  <title>Sign in · Chameleon</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<main class="shell" id="main">
  <header class="intro">
    <p class="kicker">Account</p>
    {#if linkError}
      <h2>The link did not work</h2>
      <p>{linkError}</p>
      <p><a href={resolve('/')}>Back to the studio</a></p>
    {:else if stalled && !account.email}
      <h2>Still waiting for the sign-in</h2>
      <p>The link may have expired, or it was opened in a different browser. Request a new link from the studio and open it here.</p>
      <p><a href={resolve('/')}>Back to the studio</a></p>
    {:else}
      <h2>Signing you in</h2>
      <p>This page finishes the email link, then opens the studio. Designs already on this device stay here.</p>
    {/if}
  </header>
</main>
