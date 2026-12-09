<script lang="ts">
  import { goto } from '$app/navigation';
  import { asset, resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { STARTERS, createDocument, projectFromTemplate } from '#lib/catalog/starters.js';
  import type { DesignDocument, UserTemplate } from '#lib/document/types.js';
  import Confirm from '#lib/components/Confirm.svelte';
  import { storageMessage } from '#lib/persist/db.js';
  import { importLegacyTemplates } from '#lib/persist/legacy.js';
  import { hydratePreferences, loadPreferences, rememberProject } from '#lib/persist/preferences.js';
  import { account } from '#lib/account/account.svelte.js';
  import { deleteProject, listProjects, listTemplates, putProject } from '#lib/persist/projects.js';

  let projects = $state<DesignDocument[]>([]);
  let templates = $state<UserTemplate[]>([]);
  let problem = $state('');
  let ready = $state(false);
  let confirmBox = $state<Confirm | null>(null);
  let lastId = $state<string | null>(null);

  onMount(async () => {
    await hydratePreferences();
    lastId = loadPreferences().lastProjectId;
    try {
      await importLegacyTemplates();
      projects = await listProjects();
      templates = await listTemplates();
    } catch (error) {
      problem = storageMessage(error);
    } finally {
      ready = true;
    }
  });

  $effect(() => {
    const revision = account.revision;
    if (!ready || revision === 0) return;
    void reload();
  });

  async function reload() {
    try {
      await hydratePreferences();
      lastId = loadPreferences().lastProjectId;
      projects = await listProjects();
      templates = await listTemplates();
    } catch (error) {
      problem = storageMessage(error);
    }
  }

  async function openProject(doc: DesignDocument) {
    try {
      await putProject(doc);
      rememberProject(doc.id);
      await goto(`${resolve('/edit')}?id=${encodeURIComponent(doc.id)}`);
    } catch (error) {
      problem = storageMessage(error);
    }
  }

  async function removeProject(doc: DesignDocument) {
    const where = account.email ? 'your account and this device' : 'this device';
    const ok = await confirmBox?.ask(`Remove “${doc.name}” from ${where}?`, 'Remove');
    if (!ok) return;
    try {
      await deleteProject(doc.id);
      projects = projects.filter((item) => item.id !== doc.id);
    } catch (error) {
      problem = storageMessage(error);
    }
  }

  const continueProject = $derived(projects.find((item) => item.id === lastId) ?? projects[0] ?? null);
</script>

<main class="shell" id="main">
  <header class="intro">
    <p class="kicker">Studio</p>
    <h2>Start a design</h2>
    <p>Choose a format, write the words, and download a PNG or a video. Sign in to open the same designs on another device.</p>
  </header>

  {#if problem}
    <p class="hint status-error" role="alert">{problem}</p>
  {/if}

  <div class="choice-grid">
    {#each STARTERS as starter (starter.id)}
      <button type="button" class="choice" onclick={() => openProject(createDocument(starter.kind))}>
        <span class="preview-mini" class:card={starter.kind === 'caption-card'} class:photo={starter.kind === 'photo-graphic'} class:video={starter.kind === 'video'} aria-hidden="true"></span>
        <span class="choice-copy">
          <strong>{starter.name}</strong>
          <span>{starter.detail}</span>
        </span>
        <span class="choice-go">Create</span>
      </button>
    {/each}
  </div>

  {#if continueProject}
    <section class="stack" aria-labelledby="recent-label">
      <div class="section-head">
        <h2 id="recent-label">Recent</h2>
      </div>
      <div class="list">
        {#each projects.slice(0, 8) as project (project.id)}
          <div class="row">
            <a class="row-main" href="{resolve('/edit')}?id={encodeURIComponent(project.id)}">
              <span class="thumb" class:card={project.kind === 'caption-card'} class:photo={project.kind === 'photo-graphic'} class:video={project.kind === 'video'} aria-hidden="true"></span>
              <span class="item-copy">
                <strong>{project.name}</strong>
                <span>{project.kind === 'caption-card' ? 'Text card' : project.kind === 'video' ? 'Video' : 'Photo graphic'}</span>
              </span>
            </a>
            <button type="button" class="texty" aria-label={`Remove ${project.name}`} onclick={() => removeProject(project)}>Remove</button>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  {#if ready || templates.length}
  <section class="stack" aria-labelledby="template-label">
    <div class="section-head">
      <h2 id="template-label">Templates</h2>
    </div>
    {#if templates.length}
      <div class="list">
        {#each templates as template (template.id)}
          <button type="button" class="row-main" onclick={() => openProject(projectFromTemplate($state.snapshot(template)))}>
            <span class="template-swatch" style:background={template.document.blocks.find((block) => block.role === 'masthead')?.fill ?? '#0750ad'} aria-hidden="true"></span>
            <span class="item-copy">
              <strong>{template.name}</strong>
              <span>{template.kind === 'caption-card' ? 'Text card' : template.kind === 'video' ? 'Video' : 'Photo graphic'} · headline starts empty</span>
            </span>
          </button>
        {/each}
      </div>
    {:else if ready}
      <p class="hint empty-note">Templates you save appear here. The publication and footer stay filled, and the headline starts empty.</p>
    {/if}
  </section>
  {/if}

  <nav class="archive hint" aria-label="Earlier versions">
    Earlier versions
    <a href={asset('legacy/chameleon_caption_only_maker.html')}>Text card</a>
    <a href={asset('legacy/chameleon_news_caption_maker.html')}>Photo graphic</a>
  </nav>
</main>

<Confirm bind:this={confirmBox} />
