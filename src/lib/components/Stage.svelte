<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ensureFonts } from '#lib/catalog/fonts.js';
  import { imageAssetId, type EditorSession } from '#lib/editor/session.svelte.js';
  import { canvasToPng, renderDesign } from '#lib/render/paint.js';

  let { session, children }: { session: EditorSession; children?: Snippet } = $props();
  let canvas = $state<HTMLCanvasElement | null>(null);
  let label = $state('Preparing preview…');
  let logicalWidth = $state(1000);
  let fitted = $state('100%');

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
    <canvas
      bind:this={canvas}
      class="preview"
      style:width={fitted}
      style:max-width="100%"
      style:min-width="0"
      style:height="auto"
      style:--logical-w="{logicalWidth}px"
      aria-label="Design preview"
    ></canvas>
  </div>
  <p class="preview-note">
    {#if session.doc.kind === 'caption-card'}
      <span class="hint">Checkerboard is empty space. It is not in the file.</span>
      <span class="hint">Matches the download</span>
    {:else}
      <span class="hint">{session.doc.canvas.aspectRatio} · matches the download</span>
    {/if}
  </p>
  {@render children?.()}
</section>
