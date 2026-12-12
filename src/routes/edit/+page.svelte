<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { createDocument } from '#lib/catalog/starters.js';
  import { createId, nowIso } from '#lib/document/id.js';
  import { parseDesignFile } from '#lib/document/migrate.js';
  import Confirm from '#lib/components/Confirm.svelte';
  import Inspector from '#lib/components/Inspector.svelte';
  import Stage from '#lib/components/Stage.svelte';
  import VideoStage from '#lib/components/VideoStage.svelte';
  import { blockAccidentalAdjust } from '#lib/editor/adjust.js';
  import { account } from '#lib/account/account.svelte.js';
  import { blockText, imageAssetId, EditorSession } from '#lib/editor/session.svelte.js';
  import { db, storageMessage } from '#lib/persist/db.js';
  import { importLegacyTemplates } from '#lib/persist/legacy.js';
import { getProject, listTemplates, putAsset, saveVideoTemplate } from '#lib/persist/projects.js';
import type { UserTemplate } from '#lib/document/types.js';
import { sheetDrag, tap } from '#lib/motion/motion.js';
import { captureVideoTemplate, defaultTemplateName } from '#lib/video/template.js';

  let session = $state<EditorSession | null>(null);
  let templates = $state<UserTemplate[]>([]);
  let problem = $state('');
  let confirmBox = $state<Confirm | null>(null);
  let stage = $state<{ download: () => void | Promise<void>; setLogo?: (blob: Blob | null) => Promise<void> } | null>(null);
  let settingsDialog = $state<HTMLDialogElement | null>(null);
  let settingsButton = $state<HTMLButtonElement | null>(null);
  let settingsOpen = $state(false);
  let headlineBox = $state<HTMLTextAreaElement | null>(null);
  let saveDialog = $state<HTMLDialogElement | null>(null);
  let pickerDialog = $state<HTMLDialogElement | null>(null);
  let templateName = $state('');
  let includeHeadline = $state(false);
  let toast = $state('');
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  const videoTemplates = $derived(templates.filter((item) => item.kind === 'video'));

  async function refreshTemplates() {
    templates = await listTemplates();
  }

  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!session || !(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        session.undo();
      } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault();
        session.redo();
      }
    };
    window.addEventListener('keydown', onKey);
    const flush = () => {
      void session?.flush();
    };
    window.addEventListener('pagehide', flush);
    void (async () => {
      try {
        await importLegacyTemplates();
        await refreshTemplates();
        const id = page.url.searchParams.get('id');
        if (!id) {
          problem = 'This design could not be found.';
          return;
        }
        const doc = await getProject(id);
        if (!doc) {
          problem = 'This design is not on this device.';
          return;
        }
        session = new EditorSession(doc);
      } catch (error) {
        problem = storageMessage(error);
      }
    })();
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', flush);
      void session?.flush();
    };
  });

  $effect(() => {
    const current = session;
    if (!current) return;
    void current.loadImage(imageAssetId(current.doc));
  });

  $effect(() => {
    const revision = account.revision;
    const current = session;
    if (!current || revision === 0) return;
    const id = current.doc.id;
    void (async () => {
      const fresh = await getProject(id);
      if (fresh) current.adopt(fresh);
      await refreshTemplates();
    })();
  });

  async function ask(message: string, label = 'Continue') {
    return (await confirmBox?.ask(message, label)) ?? false;
  }

  async function resetDesign() {
    if (!session) return;
    if (session.headline() && !(await ask('Restore the template and clear the headline?', 'Restore'))) return;
    const template = templates.find((item) => item.id === session?.doc.templateId);
    session.resetTo(template ? template.document : createDocument(session.doc.kind));
  }

  function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadJson() {
    if (!session) return;
    await session.flush();
    const doc = structuredClone($state.snapshot(session.doc));
    const assets: { id: string; dataUrl: string }[] = [];
    const assetId = imageAssetId(doc);
    if (assetId) {
      const record = await db.assets.get(assetId);
      if (record) {
        const dataUrl = await new Promise<string>((resolveUrl, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolveUrl(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(record.blob);
        });
        assets.push({ id: assetId, dataUrl });
      }
    }
    const blob = new Blob([JSON.stringify({ schemaVersion: 1, document: doc, assets }, null, 2)], {
      type: 'application/json'
    });
    downloadBlob(blob, `${doc.name || 'design'}.chameleon.json`);
    session.exportState = 'Design file downloaded.';
  }

  $effect(() => {
    const text = session ? blockText(session.doc, 'headline') : '';
    const box = headlineBox;
    if (!box) return;
    text;
    box.style.height = 'auto';
    box.style.height = `${box.scrollHeight}px`;
  });

  function showToast(message: string) {
    toast = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast = '';
    }, 3200);
  }

  function openSaveTemplate() {
    if (!session || session.doc.kind !== 'video') return;
    templateName = defaultTemplateName(session.doc);
    includeHeadline = false;
    saveDialog?.showModal();
  }

  async function confirmSaveTemplate() {
    if (!session) return;
    try {
      const clip = await db.clips.get(session.doc.id);
      if (clip?.logo) {
        const id = session.doc.video?.logoAssetId || createId('ast');
        await putAsset({ id, blob: clip.logo, type: clip.logo.type || 'image/png', createdAt: nowIso() });
        if (session.doc.video?.logoAssetId !== id) session.setVideo('logoAssetId', id);
      }
      await session.flush();
      const captured = captureVideoTemplate($state.snapshot(session.doc), { includeHeadline });
      const saved = await saveVideoTemplate(captured, templateName);
      session.doc.templateId = saved.id;
      await session.flush();
      await refreshTemplates();
      saveDialog?.close();
      void tap('medium');
      showToast(`“${saved.name}” saved. Use it on any other video.`);
    } catch (error) {
      session.notice = storageMessage(error);
    }
  }

  async function appliedTemplate(template: UserTemplate) {
    const logoId = template.document.video?.logoAssetId;
    const asset = logoId ? await db.assets.get(logoId) : undefined;
    await stage?.setLogo?.(asset?.blob ?? null);
    showToast(`“${template.name}” applied. Your video and trim are unchanged.`);
  }

  async function chooseTemplate(template: UserTemplate) {
    if (!session) return;
    session.applyVideoTemplate(template.document, template.id);
    void tap('medium');
    await appliedTemplate(template);
    await session.flush();
    pickerDialog?.close();
  }

  function openTemplatePicker() {
    pickerDialog?.showModal();
  }

  function openSettings() {
    settingsOpen = true;
    void tap('light');
    settingsDialog?.showModal();
  }

  function closeSettings() {
    settingsDialog?.close();
  }

  function onSettingsClose() {
    settingsOpen = false;
    settingsButton?.focus();
  }

  function onSettingsClick(event: MouseEvent) {
    if (event.target === settingsDialog) settingsDialog?.close();
  }

  async function importJson(file: File | null) {
    if (!session || !file) return;
    const parsed = parseDesignFile(await file.text());
    if (!parsed.ok) {
      session.notice = parsed.error;
      return;
    }
    if (session.headline() && !(await ask('Replace the open design with this file?', 'Replace'))) return;
    try {
      for (const asset of parsed.file.assets ?? []) {
        const blob = await (await fetch(asset.dataUrl)).blob();
        await db.assets.put({ id: asset.id, blob, type: blob.type || 'image/png', createdAt: nowIso() });
      }
    } catch (error) {
      session.notice = storageMessage(error);
      return;
    }
    session.replaceWithFile(parsed.file.document);
    await session.flush();
  }
</script>

<svelte:head>
  <title>{session ? session.doc.name : 'Editor'} · Chameleon</title>
</svelte:head>

{#if problem}
  <main class="shell" id="main">
    <p class="hint status-error" role="alert">{problem}</p>
    <p><a href={resolve('/')}>Back to the start</a></p>
  </main>
{:else if session}
  <main class="editor" id="main">
    <div class="studio">
      {#snippet desk()}
        <div class="headline-field">
          <label for="headline">Headline</label>
          <textarea
            id="headline"
            bind:this={headlineBox}
            rows="2"
            maxlength="2000"
            placeholder="Type the headline"
            value={session ? blockText(session.doc, 'headline') : ''}
            oninput={(event) => {
              session?.setText('headline', event.currentTarget.value);
              event.currentTarget.style.height = 'auto';
              event.currentTarget.style.height = `${event.currentTarget.scrollHeight}px`;
            }}
          ></textarea>
        </div>
        <div class="stage-actions" role="toolbar" aria-label="Design file">
          <button
            type="button"
            class="ghost settings-launch"
            bind:this={settingsButton}
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
            aria-controls="settings-panel"
            onclick={openSettings}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.2 7.2 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.22-1.14.54-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.61.22l2.39-.96c.49.4 1.04.72 1.63.94l.36 2.54c.05.24.26.42.5.42h3.84c.24 0 .45-.18.5-.42l.36-2.54c.59-.22 1.14-.54 1.63-.94l2.39.96c.22.09.48 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"
              />
            </svg>
            Settings
          </button>
          {#if session?.doc.kind === 'video'}
            <button type="button" class="ghost" onclick={openSaveTemplate}>Save as template</button>
            <button type="button" class="ghost" onclick={openTemplatePicker}>Templates</button>
          {/if}
          <details class="more-file">
            <summary>More</summary>
            <button type="button" class="ghost" onclick={resetDesign}>Reset</button>
            <button type="button" class="ghost" onclick={() => session?.setText('headline', '')}>Clear headline</button>
            <button type="button" class="ghost" onclick={downloadJson}>Download design</button>
          </details>
          <label class="file-btn">
            Open design
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onchange={(event) => {
                void importJson(event.currentTarget.files?.[0] ?? null);
                event.currentTarget.value = '';
              }}
            />
          </label>
          <div class="download-slot">
            <button type="button" class="primary" id="download" onclick={() => stage?.download()}>
              {session?.doc.kind === 'video' ? 'Download Video' : 'Download PNG'}
            </button>
          </div>
        </div>
        <p class="hint export-note" aria-live="polite">{session?.exportState ?? ''}</p>
        {#if toast}<p class="toast" role="status">{toast}</p>{/if}
      {/snippet}
      {#if session.doc.kind === 'video'}
        <VideoStage bind:this={stage} {session}>
          {@render desk()}
        </VideoStage>
      {:else}
        <Stage bind:this={stage} {session}>
          {@render desk()}
        </Stage>
      {/if}
    </div>
  </main>
  <dialog
    id="settings-panel"
    class="settings-drawer"
    use:sheetDrag
    bind:this={settingsDialog}
    aria-labelledby="settings-title"
    onclose={onSettingsClose}
    onclick={onSettingsClick}
  >
    <header class="settings-head">
      <span class="sheet-handle" aria-hidden="true"></span>
      <div>
        <h2 id="settings-title">Settings</h2>
      </div>
      <button type="button" class="primary" onclick={closeSettings}>Done</button>
    </header>
    <div class="settings-scroll" use:blockAccidentalAdjust>
      <Inspector {session} {templates} onchange={refreshTemplates} {ask} onsavevideo={openSaveTemplate} onapplied={(template) => void appliedTemplate(template)} />
    </div>
  </dialog>
{:else}
  <main class="shell" id="main"><p class="hint quiet-state">Opening the design…</p></main>
{/if}

<Confirm bind:this={confirmBox} />

<dialog bind:this={saveDialog} class="sheet" use:sheetDrag aria-labelledby="save-template-title">
  <span class="sheet-handle" aria-hidden="true"></span>
  <form
    method="dialog"
    onsubmit={(event) => {
      event.preventDefault();
      void confirmSaveTemplate();
    }}
  >
    <h2 id="save-template-title">Save as template</h2>
    <p>Reuse this look on other videos. The video file and trim stay with this edit.</p>
    <div class="field">
      <label for="videoTemplateName">Template name</label>
      <input id="videoTemplateName" type="text" maxlength="40" bind:value={templateName} required />
    </div>
    <label class="check">
      <input type="checkbox" bind:checked={includeHeadline} />
      Include the current headline
    </label>
    <p class="hint">Leave this off to type a new headline each time you use the template.</p>
    <div class="button-row">
      <button type="button" class="ghost" onclick={() => saveDialog?.close()}>Cancel</button>
      <button type="submit" class="primary">Save template</button>
    </div>
  </form>
</dialog>

<dialog bind:this={pickerDialog} class="sheet" use:sheetDrag aria-labelledby="template-picker-title">
  <span class="sheet-handle" aria-hidden="true"></span>
  <h2 id="template-picker-title">Templates</h2>
  <p>Apply a saved look. This video and its trim stay as they are.</p>
  {#if videoTemplates.length}
    <div class="list">
      {#each videoTemplates as template (template.id)}
        <button type="button" class="row-main" onclick={() => void chooseTemplate(template)}>
          <span class="template-swatch" style:background={template.document.blocks.find((block) => block.role === 'masthead')?.fill ?? '#0750ad'}></span>
          <span class="item-copy">
            <strong>{template.name}</strong>
            <span>{template.document.video?.frame === 'minimal' ? 'Minimal' : 'Newsroom'} · {template.document.canvas.aspectRatio ?? '9/16'}</span>
          </span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="hint">Save this edit as a template, then use it on any other video.</p>
  {/if}
  <div class="button-row">
    <button type="button" class="ghost" onclick={() => pickerDialog?.close()}>Close</button>
  </div>
</dialog>
