<script lang="ts">
  import { FONT_GROUPS, FONTS, fontStack } from '#lib/catalog/fonts.js';
  import { CARD_HEADLINE, CARD_PUBLICATION, CARD_WIDTHS, PALETTES, PHOTO_HEADLINE, PHOTO_PUBLICATION, ASPECTS } from '#lib/catalog/presets.js';
  import SocialMark from '#lib/components/SocialMark.svelte';
  import { SOCIALS, VIDEO_ASPECTS } from '#lib/video/settings.js';
  import { SOCIAL_LABELS } from '#lib/video/icons.js';
  import { createId, nowIso } from '#lib/document/id.js';
  import { normalizeHex } from '#lib/document/color.js';
  import type { BlockRole, DesignDocument, UserTemplate } from '#lib/document/types.js';
  import { blockText, type EditorSession } from '#lib/editor/session.svelte.js';
  import { storageMessage } from '#lib/persist/db.js';
  import { deleteTemplate, duplicateTemplate, putAsset, renameTemplate, saveTemplateFrom } from '#lib/persist/projects.js';

  let {
    session,
    templates,
    onchange,
    ask,
    onsavevideo,
    onapplied
  }: {
    session: EditorSession;
    templates: UserTemplate[];
    onchange: () => void | Promise<void>;
    ask: (message: string, label?: string) => Promise<boolean>;
    onsavevideo?: () => void;
    onapplied?: (template: UserTemplate) => void;
  } = $props();

  const kindTemplates = $derived(templates.filter((item) => item.kind === session.doc.kind));
  const headlineRange = $derived(session.doc.kind === 'caption-card' ? CARD_HEADLINE : PHOTO_HEADLINE);
  const publicationRange = $derived(session.doc.kind === 'caption-card' ? CARD_PUBLICATION : PHOTO_PUBLICATION);
  const video = $derived(session.doc.video);
  const color = $derived(session.doc.blocks.find((block) => block.role === 'masthead')?.fill ?? '#0750ad');
  const headlineSize = $derived.by(() => {
    const size = session.doc.blocks.find((block) => block.role === 'headline')?.font.size;
    return typeof size === 'number' ? size : headlineRange.value;
  });
  const publicationSize = $derived.by(() => {
    const size = session.doc.blocks.find((block) => block.role === 'masthead')?.font.size;
    return typeof size === 'number' ? size : publicationRange.value;
  });
  const selectedUser = $derived(kindTemplates.find((item) => item.id === session.doc.templateId) ?? null);
  let templateName = $state('');
  let hexText = $state('#0750AD');

  $effect(() => {
    templateName = selectedUser?.name ?? '';
  });

  $effect(() => {
    hexText = color.toUpperCase();
  });

  function familyOf(role: BlockRole) {
    return session.doc.blocks.find((block) => block.role === role)?.font.family ?? (role === 'headline' ? 'serif' : 'sans');
  }

  function fill(value: number, min: number, max: number) {
    return `${((value - min) / (max - min)) * 100}%`;
  }

  function onHex(value: string) {
    const next = normalizeHex(value);
    if (next) session.setBrandColor(next);
  }

  async function saveTemplate(name: string) {
    try {
      const saved = await saveTemplateFrom($state.snapshot(session.doc), name);
      session.doc.templateId = saved.id;
      session.notice = `“${saved.name}” is saved. A new design from it starts with an empty headline.`;
      await session.flush();
      await onchange();
    } catch (error) {
      session.notice = storageMessage(error);
    }
  }

  async function rename(name: string) {
    if (!selectedUser) {
      session.notice = 'Save the template first, then you can rename it.';
      return;
    }
    try {
      await renameTemplate(selectedUser.id, name);
      session.notice = `Renamed to “${name.trim() || selectedUser.name}”.`;
      await onchange();
    } catch (error) {
      session.notice = storageMessage(error);
    }
  }

  async function duplicate() {
    if (!selectedUser) return;
    try {
      const copy = await duplicateTemplate(selectedUser.id);
      session.notice = copy ? `“${copy.name}” was duplicated.` : 'That template could not be duplicated.';
      await onchange();
    } catch (error) {
      session.notice = storageMessage(error);
    }
  }

  async function remove(template: UserTemplate) {
    const ok = await ask(`Remove “${template.name}”? This cannot be undone.`, 'Remove');
    if (!ok) return;
    try {
      await deleteTemplate(template.id);
      if (session.doc.templateId === template.id) session.doc.templateId = session.doc.starterId;
      session.notice = `“${template.name}” was removed.`;
      await session.flush();
      await onchange();
    } catch (error) {
      session.notice = storageMessage(error);
    }
  }

  async function addPhoto(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      session.notice = 'Choose an image file.';
      return;
    }
    session.notice = 'Adding photo…';
    try {
      const preview = await createImageBitmap(file);
      preview.close();
      const id = createId('ast');
      await putAsset({ id, blob: file, type: file.type || 'image/*', createdAt: nowIso() });
      session.setAsset(id);
      session.notice = 'Photo added.';
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'QuotaExceededError' ? storageMessage(error) : 'That image could not be opened. Choose a different one.';
      if (error instanceof Error && /quota/i.test(error.name + error.message)) session.notice = storageMessage(error);
      else session.notice = message;
    }
  }

  function apply(source: DesignDocument, templateId: string, name: string) {
    if (session.doc.kind === 'video' && source.kind === 'video') {
      session.applyVideoTemplate(source, templateId);
      const template = templates.find((item) => item.id === templateId);
      session.notice = `“${name}” applied. Your video and trim are unchanged.`;
      if (template) onapplied?.(template);
      return;
    }
    session.applyDocument(source, templateId);
    session.notice = `“${name}” is selected. The headline is empty.`;
  }
</script>

{#snippet fontSelect(role: BlockRole, id: string, label: string)}
  <label class="sublabel" for={id}>{label}</label>
  <select
    {id}
    class="font-select"
    style:font-family={fontStack(familyOf(role))}
    value={familyOf(role)}
    onchange={(event) => session.setFamily(role, event.currentTarget.value)}
  >
    {#each FONT_GROUPS as group (group)}
      <optgroup label={group}>
        {#each FONTS.filter((font) => font.group === group) as font (font.id)}
          <option value={font.id} style:font-family={font.css}>{font.name}</option>
        {/each}
      </optgroup>
    {/each}
  </select>
{/snippet}

{#snippet percentSlider(id: string, label: string, scale: number, min: number, max: number, apply: (percent: number) => void)}
  {@const percent = Math.round(scale * 100)}
  <div class="label-row">
    <label for={id}>{label}</label>
    <span>{percent}%</span>
  </div>
  <input
    {id}
    type="range"
    {min}
    {max}
    value={percent}
    style:--fill={fill(percent, min, max)}
    aria-valuetext="{percent} percent"
    oninput={(event) => apply(Number(event.currentTarget.value))}
  />
{/snippet}

{#snippet sizeSlider(id: string, label: string, value: number, min: number, max: number, role: 'masthead' | 'headline')}
  <div class="label-row">
    <label for={id}>{label}</label>
    <span>{value} px</span>
  </div>
  <input
    {id}
    type="range"
    {min}
    {max}
    {value}
    style:--fill={fill(value, min, max)}
    aria-valuetext="{value} pixels"
    oninput={(event) => session.setTextSize(role, Number(event.currentTarget.value))}
  />
{/snippet}

<section class="panel controls" aria-label="Design settings">
  <div class="toolbar">
    <p class="meta save-state" data-state={session.saveState} aria-live="polite">
      {#if session.saveState === 'saving'}Saving…{:else if session.saveState === 'error'}Not saved on this device{:else}Saved on this device{/if}
    </p>
    <div class="button-row">
      <button type="button" class="ghost" onclick={() => session.undo()} disabled={!session.canUndo} aria-keyshortcuts="Control+Z">Undo</button>
      <button type="button" class="ghost" onclick={() => session.redo()} disabled={!session.canRedo} aria-keyshortcuts="Control+Shift+Z">Redo</button>
    </div>
  </div>

  <details class="section" open>
    <summary>Text</summary>
    <label class="check footer-toggle" for="showFooter">
      <input
        id="showFooter"
        type="checkbox"
        checked={session.doc.showFooter !== false}
        onchange={(event) => session.setShowFooter(event.currentTarget.checked)}
      />
      Show footer
    </label>
    <div class="field">
      <label for="projectName">Name</label>
      <input id="projectName" type="text" maxlength="80" value={session.doc.name} oninput={(event) => session.setName(event.currentTarget.value)} />
    </div>
    <div class="field">
      <label for="brand">Publication <span class="rank">H1</span></label>
      <input id="brand" type="text" maxlength="80" autocomplete="off" value={blockText(session.doc, 'masthead')} oninput={(event) => session.setText('masthead', event.currentTarget.value)} />
    </div>
    <div class="field">
      <label for="settingsHeadline">Headline <span class="rank">H2</span></label>
      <textarea id="settingsHeadline" maxlength="2000" placeholder="Type the headline" value={blockText(session.doc, 'headline')} oninput={(event) => session.setText('headline', event.currentTarget.value)}></textarea>
    </div>
    {#if session.doc.showFooter !== false}
      <div class="field">
        <label for="footer">Footer</label>
        <input id="footer" type="text" maxlength="140" value={blockText(session.doc, 'footer')} oninput={(event) => session.setText('footer', event.currentTarget.value)} />
      </div>
    {/if}
    {#if session.doc.kind !== 'caption-card'}
      <div class="field">
        <label for="tagline">Bottom line</label>
        <input id="tagline" type="text" maxlength="180" value={blockText(session.doc, 'tagline')} oninput={(event) => session.setText('tagline', event.currentTarget.value)} />
      </div>
    {/if}
  </details>

  <details class="section">
    <summary>Typography</summary>
    <div class="font-pills" role="group" aria-label="Headline font">
      {#each [['sans', 'Figtree'], ['newsreader', 'Newsreader'], ['oxygen', 'Oxygen']] as face (face[0])}
        <button type="button" class:on={familyOf('headline') === face[0]} onclick={() => session.setFamily('headline', face[0])}>{face[1]}</button>
      {/each}
    </div>
    <div class="field">
      {@render percentSlider('captionSize', 'Caption size', session.doc.overlay.captionScale ?? 1, 45, 125, (percent) => session.setCaptionScale(percent / 100))}
    </div>
    <div class="field">
      {@render percentSlider('publisherScale', 'Publisher size', session.doc.overlay.publisherScale ?? 1, 50, 130, (percent) => session.setTextScale('publisher', percent / 100))}
    </div>
    <div class="field">
      {@render percentSlider('headlineScale', 'Headline size', session.doc.overlay.headlineScale ?? 1, 50, 130, (percent) => session.setTextScale('headline', percent / 100))}
    </div>
    <div class="field">
      {@render percentSlider('footerScale', 'Footer size', session.doc.overlay.footerScale ?? 1, 50, 130, (percent) => session.setTextScale('footer', percent / 100))}
    </div>
    <div class="button-row">
      <button type="button" class="ghost" onclick={() => session.resetSizes()}>Reset sizes</button>
    </div>
    <div class="field">
      {@render sizeSlider('publicationSize', 'Publication size', publicationSize, publicationRange.min, publicationRange.max, 'masthead')}
    </div>
    <div class="field">
      {@render sizeSlider('headlineSize', 'Headline size', headlineSize, headlineRange.min, headlineRange.max, 'headline')}
    </div>
    <div class="field">
      {@render fontSelect('masthead', 'brandFont', 'Publication font')}
    </div>
    <div class="field">
      {@render fontSelect('headline', 'headlineFont', 'Headline font')}
    </div>
    {#if session.doc.showFooter !== false}
      <div class="field">
        {@render fontSelect('footer', 'footerFont', 'Footer font')}
      </div>
    {/if}
  </details>

  <details class="section">
    <summary>Templates</summary>
    <div class="field">
      <span class="field-label" id="templateLabel">Template</span>
      <div class="list" role="list" aria-labelledby="templateLabel">
        {#each kindTemplates as template (template.id)}
          <div class="row">
            <button
              type="button"
              class="template row-main"
              aria-pressed={session.doc.templateId === template.id}
              onclick={() => apply(template.document, template.id, template.name)}
            >
              <span class="template-swatch" style:background={template.document.blocks.find((block) => block.role === 'masthead')?.fill ?? '#0750ad'}></span>
              <span class="item-copy">
                <strong class="template-name">{template.name}</strong>
                <span class="template-meta">{blockText(template.document, 'masthead')} · {blockText(template.document, 'footer')}</span>
              </span>
            </button>
            <button type="button" class="texty" aria-label={`Remove ${template.name}`} onclick={() => remove(template)}>Remove</button>
          </div>
        {:else}
          <p class="hint">No saved templates of this kind yet.</p>
        {/each}
      </div>
    </div>
    <div class="field">
      <label for="templateName">Template name</label>
      <input id="templateName" type="text" maxlength="40" bind:value={templateName} placeholder="Template name" />
      <div class="button-row">
        {#if session.doc.kind === 'video' && onsavevideo}
          <button type="button" class="ghost" onclick={() => onsavevideo?.()}>Save as template</button>
        {:else}
          <button type="button" class="ghost" onclick={() => saveTemplate(templateName)}>Save template</button>
        {/if}
        <button type="button" class="ghost" disabled={!selectedUser} onclick={() => rename(templateName)}>Rename</button>
        <button type="button" class="ghost" disabled={!selectedUser} onclick={() => duplicate()}>Duplicate</button>
      </div>
      <p class="hint" aria-live="polite">{session.notice}</p>
    </div>
  </details>

  <details class="section">
    <summary>Colour</summary>
    <div class="field">
      <label for="barColor">Bar colour</label>
      <div class="color-line">
        <input id="barColor" type="color" value={color} oninput={(event) => session.setBrandColor(event.currentTarget.value)} />
        <input class="hex" bind:value={hexText} maxlength="7" spellcheck="false" aria-label="Hex colour" oninput={() => onHex(hexText)} />
        <div class="swatches">
          {#each PALETTES as swatch (swatch.id)}
            <button type="button" class="swatch" style:background={swatch.value} aria-label={swatch.name} aria-pressed={color === swatch.value} onclick={() => session.setBrandColor(swatch.value)}></button>
          {/each}
        </div>
      </div>
    </div>
  </details>

  <details class="section">
    <summary>Layout</summary>
    {#if session.doc.kind === 'caption-card'}
      <div class="field">
        <div class="label-row">
          <label for="cardWidth">Width</label>
          <span>{session.doc.canvas.width} px</span>
        </div>
        <input
          id="cardWidth"
          type="range"
          min="640"
          max="1080"
          value={session.doc.canvas.width}
          style:--fill={fill(session.doc.canvas.width, 640, 1080)}
          aria-valuetext="{session.doc.canvas.width} pixels"
          oninput={(event) => session.setCardWidth(Number(event.currentTarget.value))}
        />
      </div>
      <div class="segment" role="group" aria-label="Width presets">
        {#each CARD_WIDTHS as preset (preset.id)}
          <button type="button" aria-pressed={session.doc.canvas.width === preset.width} onclick={() => session.setCardWidth(preset.width)}>{preset.label}</button>
        {/each}
      </div>
    {:else}
      <div class="field">
        <label for="aspect">Canvas size</label>
        <select id="aspect" value={session.doc.canvas.aspectRatio} onchange={(event) => session.setAspect(event.currentTarget.value)}>
          {#each session.doc.kind === 'video' ? VIDEO_ASPECTS.map((id) => ({ id, label: id })) : ASPECTS as aspect (aspect.id)}
            <option value={aspect.id}>{aspect.label}</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <div class="label-row">
          <label for="widthPercent">Caption width</label>
          <span>{session.doc.overlay.widthPercent}%</span>
        </div>
        <input id="widthPercent" type="range" min="40" max="100" value={session.doc.overlay.widthPercent} style:--fill={fill(session.doc.overlay.widthPercent, 40, 100)} aria-valuetext="{session.doc.overlay.widthPercent} percent" oninput={(event) => session.setWidthPercent(Number(event.currentTarget.value))} />
      </div>
      <div class="field">
        <div class="label-row">
          <label for="topPercent">Caption position</label>
          <span>{session.doc.overlay.topPercent}%</span>
        </div>
        <input id="topPercent" type="range" min={session.doc.kind === 'video' ? 8 : 2} max={session.doc.kind === 'video' ? 78 : 45} value={session.doc.overlay.topPercent} style:--fill={fill(session.doc.overlay.topPercent, session.doc.kind === 'video' ? 8 : 2, session.doc.kind === 'video' ? 78 : 45)} aria-valuetext="{session.doc.overlay.topPercent} percent" oninput={(event) => session.setTopPercent(Number(event.currentTarget.value))} />
      </div>
    {/if}
    <div class="field">
      <div class="label-row">
        <label for="radius">Corners</label>
        <span>{session.doc.overlay.radius} px</span>
      </div>
      <input id="radius" type="range" min="0" max="36" value={session.doc.overlay.radius} style:--fill={fill(session.doc.overlay.radius, 0, 36)} aria-valuetext="{session.doc.overlay.radius} pixels" oninput={(event) => session.setRadius(Number(event.currentTarget.value))} />
    </div>
  </details>

  {#if session.doc.kind === 'video' && video}
    <details class="section" open>
      <summary>Video Frame & Socials</summary>
      <div class="field">
        <label for="exportQuality">Export quality</label>
        <select
          id="exportQuality"
          value={video.exportQuality}
          onchange={(event) => session.setVideo('exportQuality', event.currentTarget.value === '720' ? '720' : '1080')}
        >
          <option value="1080">1080p</option>
          <option value="720">720p</option>
        </select>
        <p class="hint">1080p is the default and the maximum. 720p is optional. A smaller source stays at its own size.</p>
      </div>
      <div class="field">
        <label for="frameStyle">Frame</label>
        <select id="frameStyle" value={video.frame} onchange={(event) => session.setVideo('frame', event.currentTarget.value === 'minimal' ? 'minimal' : 'newsroom')}>
          <option value="newsroom">Newsroom</option>
          <option value="minimal">Minimal</option>
        </select>
      </div>
      <label class="check"><input type="checkbox" checked={video.showBrand} onchange={(event) => session.setVideo('showBrand', event.currentTarget.checked)} /> Brand mark</label>
      <div class="field">
        <label for="brandName">Brand name</label>
        <input id="brandName" type="text" maxlength="40" value={video.brandName} oninput={(event) => session.setVideo('brandName', event.currentTarget.value)} />
      </div>
      <label class="check"><input type="checkbox" checked={video.showDate} onchange={(event) => session.setVideo('showDate', event.currentTarget.checked)} /> Date badge</label>
      <label class="check">
        <input type="checkbox" checked={video.autoDate !== false} onchange={(event) => session.setAutoDate(event.currentTarget.checked)} />
        Automatic date (today)
      </label>
      {#if video.autoDate === false}
        <div class="field">
          <label for="videoDate">Date</label>
          <input id="videoDate" type="date" value={video.date} oninput={(event) => session.setManualDate(event.currentTarget.value)} />
        </div>
      {/if}
      <div class="field">
        <label for="dateStrip">Date strip</label>
        <input id="dateStrip" type="color" value={video.dateStrip} oninput={(event) => session.setVideo('dateStrip', event.currentTarget.value)} />
      </div>
      <div class="field">
        <label for="dateInk">Date text</label>
        <input id="dateInk" type="color" value={video.dateInk} oninput={(event) => session.setVideo('dateInk', event.currentTarget.value)} />
      </div>
      <label class="check"><input type="checkbox" checked={video.showFrame} onchange={(event) => session.setVideo('showFrame', event.currentTarget.checked)} /> Frame</label>
      <div class="field">
        <div class="label-row">
          <label for="gradient">Shade</label>
          <span>{video.gradient}%</span>
        </div>
        <input id="gradient" type="range" min="0" max="100" value={video.gradient} style:--fill={fill(video.gradient, 0, 100)} oninput={(event) => session.setVideo('gradient', Number(event.currentTarget.value))} />
      </div>
      <label class="check"><input type="checkbox" checked={video.showBug} onchange={(event) => session.setVideo('showBug', event.currentTarget.checked)} /> Footer mark</label>
      <div class="field">
        <label for="bugText">Footer mark</label>
        <input id="bugText" type="text" maxlength="40" value={video.footerText} oninput={(event) => session.setVideo('footerText', event.currentTarget.value)} />
      </div>
      <div class="field">
        <span class="field-label">Social marks</span>
        {#each SOCIALS as id (id)}
          <label class="check social-choice">
            <input type="checkbox" checked={video.socials[id]} onchange={(event) => session.setSocial(id, event.currentTarget.checked)} />
            <SocialMark {id} />
            {SOCIAL_LABELS[id]}
          </label>
        {/each}
      </div>
      {#if session.doc.canvas.background.type === 'video'}
        <div class="field">
          <label for="videoFit">Video display</label>
          <select id="videoFit" value={session.doc.canvas.background.fit} onchange={(event) => session.setFit(event.currentTarget.value === 'contain' ? 'contain' : 'cover')}>
            <option value="cover">Fill frame</option>
            <option value="contain">Show the full video</option>
          </select>
        </div>
      {/if}
      <button type="button" class="ghost" onclick={() => session.setCaption(0.5, 0.7)}>Reset position</button>
      <p class="hint">Trim the clip under the preview. Export keeps at most 3 minutes of the selection. The video file stays on this device.</p>
    </details>
  {/if}

  {#if session.doc.kind === 'photo-graphic' && session.doc.canvas.background.type === 'image'}
    <details class="section">
      <summary>Photo</summary>
      <div class="field">
        <label for="photo">Background photo</label>
        <input id="photo" type="file" accept="image/*" onchange={(event) => { void addPhoto(event.currentTarget.files?.[0] ?? null); event.currentTarget.value = ''; }} />
        <p class="hint">The photo stays on this device.</p>
      </div>
      <div class="field">
        <label for="fit">Photo display</label>
        <select id="fit" value={session.doc.canvas.background.fit} onchange={(event) => session.setFit(event.currentTarget.value === 'contain' ? 'contain' : 'cover')}>
          <option value="cover">Fill frame</option>
          <option value="contain">Show the full photo</option>
        </select>
      </div>
      <button type="button" class="ghost" onclick={() => session.setAsset(null)} disabled={!session.doc.canvas.background.assetId}>Remove photo</button>
    </details>
  {/if}
</section>
