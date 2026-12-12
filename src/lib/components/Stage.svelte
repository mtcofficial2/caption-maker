<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ensureFonts } from '#lib/catalog/fonts.js';
  import { pinchScale, pointerDistance, preventPinchZoom } from '#lib/editor/pinch.js';
  import { imageAssetId, type EditorSession } from '#lib/editor/session.svelte.js';
  import { canvasToPng, renderDesign } from '#lib/render/paint.js';

  let { session, children }: { session: EditorSession; children?: Snippet } = $props();
  let canvas = $state<HTMLCanvasElement | null>(null);
  let label = $state('Preparing preview…');
  let logicalWidth = $state(1000);
  let fitted = $state('100%');
  let cardBox = $state({ left: 0, top: 0, width: 0, height: 0, frameW: 1, frameH: 1 });
  let liveScale = $state<number | null>(null);
  let guides = $state<string[]>([]);
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { id: number; ox: number; oy: number; cx: number; cy: number } | null = null;
  let pinch: { dist: number; scale: number } | null = null;

  $effect(() => {
    if (!canvas) return;
    const doc = session.doc;
    const image = session.bitmapFor && session.bitmapFor === imageAssetId(doc) ? session.bitmap : null;
    const target = canvas;
    let cancel = false;
    const studio = target.closest('.studio');
    let logical = 1000;
    let logicalH = 1000;
    const fit = () => {
      if (cancel) return;
      const stacked = window.matchMedia('(max-width: 860px)').matches;
      if (!(studio instanceof HTMLElement)) {
        fitted = '100%';
        return;
      }
      if (doc.kind !== 'caption-card') {
        const viewportH = document.documentElement.clientHeight;
        const maxH = Math.max(220, stacked ? Math.min(viewportH * 0.62, viewportH - 220) : Math.min(viewportH * 0.74, viewportH - 180));
        const maxW = Math.max(160, studio.clientWidth - 48);
        const ratio = logical / Math.max(1, logicalH);
        let width = maxH * ratio;
        if (width > maxW) width = maxW;
        fitted = `${Math.round(width)}px`;
        studio.style.removeProperty('max-width');
        return;
      }
      if (stacked) {
        fitted = '100%';
        studio.style.removeProperty('max-width');
        return;
      }
      const checker = target.closest('.checker');
      if (!(checker instanceof HTMLElement)) return;
      const style = getComputedStyle(checker);
      const padX = (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
      const inner = Math.floor(checker.clientWidth - padX);
      if (inner < 80) return;
      fitted = `${Math.max(160, Math.min(logical, inner))}px`;
      const viewport = document.documentElement.clientWidth;
      const left = studio.getBoundingClientRect().left;
      const cap = `${Math.max(220, Math.floor(viewport - left - 12))}px`;
      if (studio.style.maxWidth !== cap) studio.style.maxWidth = cap;
    };
    void (async () => {
      await ensureFonts(doc);
      if (cancel) return;
      const result = renderDesign(target, doc, image);
      if (cancel) return;
      label = result.label;
      cardBox = {
        left: result.cardLeft,
        top: result.cardTop,
        width: result.cardWidth,
        height: result.cardHeight,
        frameW: result.logicalWidth,
        frameH: result.logicalHeight
      };
      logicalWidth = result.logicalWidth;
      logical = result.logicalWidth;
      logicalH = result.logicalHeight;
      fit();
      requestAnimationFrame(fit);
    })();
    const observer = new ResizeObserver(() => fit());
    if (studio) observer.observe(studio);
    window.addEventListener('resize', fit);
    return () => {
      cancel = true;
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  });

  function onPhotoDown(event: PointerEvent) {
    if (session.doc.kind !== 'photo-graphic') return;
    const node = event.currentTarget as HTMLElement;
    node.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.max(8, pointerDistance(a, b)), scale: session.doc.overlay.captionScale ?? 1 };
      drag = null;
      return;
    }
    const cx = session.doc.overlay.centerX ?? (cardBox.left + cardBox.width / 2) / Math.max(1, cardBox.frameW);
    const cy = session.doc.overlay.centerY ?? (cardBox.top + cardBox.height / 2) / Math.max(1, cardBox.frameH);
    drag = { id: event.pointerId, ox: event.clientX, oy: event.clientY, cx, cy };
  }

  function onPhotoMove(event: PointerEvent) {
    if (!pointers.has(event.pointerId) || !canvas) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const next = pinchScale(pinch.scale, pinch.dist, pointerDistance(a, b));
      liveScale = Math.round(next * 100);
      session.setCaptionScale(next);
      return;
    }
    if (!drag || event.pointerId !== drag.id) return;
    const rect = canvas.getBoundingClientRect();
    let x = drag.cx + (event.clientX - drag.ox) / rect.width;
    let y = drag.cy + (event.clientY - drag.oy) / rect.height;
    const names: string[] = [];
    if (Math.abs(x - 0.5) < 0.03) {
      x = 0.5;
      names.push('cx');
    }
    if (Math.abs(y - 0.5) < 0.03) {
      y = 0.5;
      names.push('cy');
    }
    guides = names;
    session.setCenter(x, y);
  }

  function onPhotoUp(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag?.id === event.pointerId) drag = null;
    if (pointers.size === 0) {
      guides = [];
      liveScale = null;
    }
  }

  let photoInput = $state<HTMLInputElement | null>(null);

  export function pickMedia() {
    photoInput?.click();
  }

  async function addPhoto(file: File | null) {
    if (!file) return;
    const { createId, nowIso } = await import('#lib/document/id.js');
    const { putAsset } = await import('#lib/persist/projects.js');
    const { storageMessage } = await import('#lib/persist/db.js');
    if (!file.type.startsWith('image/')) {
      session.notice = 'Choose an image file.';
      return;
    }
    try {
      const id = createId('ast');
      await putAsset({ id, blob: file, type: file.type || 'image/*', createdAt: nowIso() });
      session.setAsset(id);
      session.notice = 'Photo added.';
    } catch (error) {
      session.notice = storageMessage(error);
    }
  }

  export async function download() {
    if (!canvas) return;
    session.exportState = 'Preparing the PNG…';
    try {
      await session.flush();
      const doc = session.doc;
      const image = session.bitmapFor && session.bitmapFor === imageAssetId(doc) ? session.bitmap : null;
      await ensureFonts(doc);
      renderDesign(canvas, doc, image);
      const blob = await canvasToPng(canvas);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = doc.export.filename;
      link.click();
      URL.revokeObjectURL(url);
      session.exportState = 'PNG downloaded.';
    } catch {
      session.exportState = 'The PNG could not be created.';
    }
  }
</script>

<section class="panel stage" aria-label="Preview">
  <div class="stage-head">
    <h2>Preview</h2>
    <p class="meta">{label}</p>
  </div>
  <div class="checker" class:transparent={session.doc.kind === 'caption-card'} class:frame={session.doc.kind === 'photo-graphic'}>
    <div class="video-screen" style:width={session.doc.kind === 'photo-graphic' ? fitted : '100%'}>
    <canvas
      bind:this={canvas}
      class="preview"
      style:width={session.doc.kind === 'photo-graphic' ? '100%' : fitted}
      style:max-width="100%"
      style:min-width="0"
      style:height="auto"
      style:--logical-w="{logicalWidth}px"
      aria-label="Design preview"
    ></canvas>
    {#if session.doc.kind === 'photo-graphic'}
      <div
        class="video-overlay"
        role="application"
        aria-label="Move and pinch the caption"
        use:preventPinchZoom
        onpointerdown={onPhotoDown}
        onpointermove={onPhotoMove}
        onpointerup={onPhotoUp}
        onpointercancel={onPhotoUp}
      >
        {#if liveScale !== null}<span class="scale-pill">{liveScale}%</span>{/if}
        {#if guides.includes('cx')}<span class="snap-line vertical" style:left="50%"></span>{/if}
        {#if guides.includes('cy')}<span class="snap-line horizontal" style:top="50%"></span>{/if}
      </div>
    {/if}
    </div>
  </div>
  <p class="preview-note">
    {#if session.doc.kind === 'caption-card'}
      <span class="hint">Checkerboard is empty space. It is not in the file.</span>
      <span class="hint">Matches the download</span>
    {:else}
      <span class="hint">{session.doc.canvas.aspectRatio} · matches the download</span>
    {/if}
  </p>
  <input
    bind:this={photoInput}
    type="file"
    accept="image/*"
    hidden
    onchange={(event) => {
      void addPhoto(event.currentTarget.files?.[0] ?? null);
      event.currentTarget.value = '';
    }}
  />
  {@render children?.()}
</section>
