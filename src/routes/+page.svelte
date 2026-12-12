<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { STARTERS, createDocument, projectFromTemplate } from '#lib/catalog/starters.js';
import { tap } from '#lib/motion/motion.js';
import { projectFromVideoTemplate, templateSummary } from '#lib/video/template.js';
  import type { DesignDocument, UserTemplate } from '#lib/document/types.js';
  import Confirm from '#lib/components/Confirm.svelte';
  import { storageMessage } from '#lib/persist/db.js';
  import { importLegacyTemplates } from '#lib/persist/legacy.js';
  import { hydratePreferences, loadPreferences, rememberProject } from '#lib/persist/preferences.js';
  import { account } from '#lib/account/account.svelte.js';
  import { deleteProject, deleteTemplate, listProjects, listTemplates, putProject, renameTemplate } from '#lib/persist/projects.js';

  let projects = $state<DesignDocument[]>([]);
  let templates = $state<UserTemplate[]>([]);
  let problem = $state('');
  let ready = $state(false);
  let confirmBox = $state<Confirm | null>(null);
  let lastId = $state<string | null>(null);
  let renameTarget = $state<UserTemplate | null>(null);
  let renameValue = $state('');
  let renameDialog = $state<HTMLDialogElement | null>(null);
  const videoTemplates = $derived(templates.filter((item) => item.kind === 'video'));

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

  async function useVideoTemplate(template: UserTemplate) {
    try {
      await openProject(projectFromVideoTemplate($state.snapshot(template)));
    } catch (error) {
      problem = storageMessage(error);
    }
  }

  function startRename(template: UserTemplate) {
    renameTarget = template;
    renameValue = template.name;
    renameDialog?.showModal();
  }

  async function confirmRename() {
    if (!renameTarget) return;
    try {
      await renameTemplate(renameTarget.id, renameValue);
      templates = await listTemplates();
      renameDialog?.close();
    } catch (error) {
      problem = storageMessage(error);
    }
  }

  async function removeTemplate(template: UserTemplate) {
    const ok = await confirmBox?.ask(`Remove the template “${template.name}”?`, 'Remove');
    if (!ok) return;
    try {
      await deleteTemplate(template.id);
      templates = templates.filter((item) => item.id !== template.id);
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
  let tab = $state<'home' | 'studio' | 'designs' | 'account'>('home');
  const featured = $derived(STARTERS.filter((starter) => starter.kind === 'photo-graphic' || starter.kind === 'video'));

  function ago(iso: string) {
    const then = Date.parse(iso);
    if (!Number.isFinite(then)) return '';
    const minutes = Math.round((Date.now() - then) / 60000);
    if (minutes < 60) return minutes <= 1 ? 'Just now' : `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 36) return hours <= 1 ? '1h ago' : `${hours}h ago`;
    const days = Math.round(hours / 24);
    return days === 1 ? 'Yesterday' : `${days}d ago`;
  }

  function aspectOf(doc: DesignDocument) {
    return doc.canvas.aspectRatio || (doc.kind === 'caption-card' ? 'Card' : '');
  }

  function openTab(next: typeof tab) {
    void tap('light');
    if (next === 'studio') {
      if (continueProject) void goto(`${resolve('/edit')}?id=${encodeURIComponent(continueProject.id)}`);
      else tab = 'home';
      return;
    }
    if (next === 'account') {
      document.querySelector<HTMLButtonElement>('button.account')?.click();
      return;
    }
    tab = next;
  }
</script>

<main class="shell home-screen" id="main">
  <header class="intro">
    <h2>Create a post</h2>
    <p>Choose a format to start designing</p>
  </header>

  {#if problem}
    <p class="hint status-error" role="alert">{problem}</p>
  {/if}

  {#if tab === 'home'}
  <div class="format-grid">
    {#each featured as starter (starter.id)}
      <button type="button" class="format-card" onclick={() => openProject(createDocument(starter.kind))}>
        <span class="format-icon" aria-hidden="true">{starter.kind === 'video' ? '▶' : '▣'}</span>
        {#if starter.kind === 'video'}<span class="new-badge">New</span>{/if}
        <strong>{starter.kind === 'video' ? 'Video Post' : 'Photo Graphic'}</strong>
        <span>{starter.kind === 'video' ? 'Newsroom frame, trim & export MP4' : 'Caption cards for any photo'}</span>
      </button>
    {/each}
  </div>
  <p class="hint"><button type="button" class="texty" onclick={() => openProject(createDocument('caption-card'))}>Text card</button></p>
  {/if}

  {#if tab === 'home' || tab === 'designs'}
  {#if projects.length}
    <section class="stack" aria-labelledby="recent-label">
      <div class="section-head">
        <h2 id="recent-label">Recent Designs</h2>
        {#if tab === 'home'}<button type="button" class="texty" onclick={() => (tab = 'designs')}>See all</button>{/if}
      </div>
      <div class="recent-grid">
        {#each (tab === 'home' ? projects.slice(0, 4) : projects.slice(0, 12)) as project (project.id)}
          <div class="recent-card">
            <a href="{resolve('/edit')}?id={encodeURIComponent(project.id)}">
              <span class="recent-shot" class:card={project.kind === 'caption-card'} class:photo={project.kind === 'photo-graphic'} class:video={project.kind === 'video'}>
                {#if aspectOf(project)}<span class="aspect-badge">{aspectOf(project)}</span>{/if}
              </span>
              <span class="recent-copy">
                <strong>{project.name}</strong>
                <span>{ago(project.updatedAt)}</span>
              </span>
              <span class="resume">Resume</span>
            </a>
            {#if tab === 'designs'}
              <button type="button" class="texty" aria-label={`Remove ${project.name}`} onclick={() => removeProject(project)}>Remove</button>
            {/if}
          </div>
        {/each}
      </div>
    </section>
  {/if}
  {/if}

  {#if (tab === 'home' || tab === 'designs') && videoTemplates.length}
  <section class="stack" aria-labelledby="my-templates-label">
    <div class="section-head">
      <h2 id="my-templates-label">My Templates</h2>
    </div>
    <div class="list">
      {#each videoTemplates as template (template.id)}
        <article class="template-card">
          <div class="item-copy">
            <strong>{template.name}</strong>
            <span>{templateSummary(template)}</span>
          </div>
          <div class="button-row">
            <button type="button" class="primary" onclick={() => useVideoTemplate(template)}>Use on Video</button>
            <button type="button" class="ghost" onclick={() => startRename(template)}>Rename</button>
            <button type="button" class="ghost" onclick={() => removeTemplate(template)}>Delete</button>
          </div>
        </article>
      {/each}
    </div>
  </section>
  {/if}

  {#if tab === 'designs' && (ready || templates.length)}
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

  <nav class="app-tabs" aria-label="Sections">
    <span class="tab-pill" style:--tab={tab === 'home' ? 0 : tab === 'studio' ? 1 : tab === 'designs' ? 2 : 3} aria-hidden="true"></span>
    <button type="button" class:on={tab === 'home'} onclick={() => openTab('home')}>Home</button>
    <button type="button" class:on={tab === 'studio'} onclick={() => openTab('studio')}>Studio</button>
    <button type="button" class:on={tab === 'designs'} onclick={() => openTab('designs')}>Designs</button>
    <button type="button" class:on={tab === 'account'} onclick={() => openTab('account')}>Account</button>
  </nav>
</main>

<Confirm bind:this={confirmBox} />

<dialog bind:this={renameDialog} aria-labelledby="rename-template-title">
  <form
    method="dialog"
    onsubmit={(event) => {
      event.preventDefault();
      void confirmRename();
    }}
  >
    <h2 id="rename-template-title">Rename template</h2>
    <div class="field">
      <label for="renameTemplate">Name</label>
      <input id="renameTemplate" type="text" maxlength="40" bind:value={renameValue} required />
    </div>
    <div class="button-row">
      <button type="button" class="ghost" onclick={() => renameDialog?.close()}>Cancel</button>
      <button type="submit" class="primary">Save</button>
    </div>
  </form>
</dialog>
