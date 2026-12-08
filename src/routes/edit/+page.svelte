<script lang="ts">
  import { page } from '$app/state';
  import { resolve } from '$app/paths';
  import { onMount } from 'svelte';
  import { createDocument } from '#lib/catalog/starters.js';
  import { nowIso } from '#lib/document/id.js';
  import { parseDesignFile } from '#lib/document/migrate.js';
  import Confirm from '#lib/components/Confirm.svelte';
  import Inspector from '#lib/components/Inspector.svelte';
  import Stage from '#lib/components/Stage.svelte';
  import { account } from '#lib/account/account.svelte.js';
  import { imageAssetId, EditorSession } from '#lib/editor/session.svelte.js';
  import { db, storageMessage } from '#lib/persist/db.js';
  import { importLegacyTemplates } from '#lib/persist/legacy.js';
  import { getProject, listTemplates } from '#lib/persist/projects.js';
  import type { UserTemplate } from '#lib/document/types.js';

  let session = $state<EditorSession | null>(null);
  let templates = $state<UserTemplate[]>([]);
  let problem = $state('');
  let confirmBox = $state<Confirm | null>(null);
  let stage = $state<Stage | null>(null);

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
    <Inspector {session} {templates} onchange={refreshTemplates} {ask} />
    <div class="studio">
      <Stage bind:this={stage} {session}>
        <div class="stage-actions" role="toolbar" aria-label="Design file">
          <button type="button" class="ghost" onclick={resetDesign}>Reset</button>
          <button type="button" class="ghost" onclick={() => session?.setText('headline', '')}>Clear headline</button>
          <button type="button" class="ghost" onclick={downloadJson}>Download design</button>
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
        </div>
        <p class="hint export-note" aria-live="polite">{session.exportState}</p>
      </Stage>
    </div>
  </main>
  <div class="download-bar">
    <button type="button" class="primary" id="download" onclick={() => stage?.download()}>Download PNG</button>
  </div>
{:else}
  <main class="shell" id="main"><p class="hint quiet-state">Opening the design…</p></main>
{/if}

<Confirm bind:this={confirmBox} />
