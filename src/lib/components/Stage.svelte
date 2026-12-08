<script lang="ts">
  import { ensureFonts } from '#lib/catalog/fonts.js';
  import { imageAssetId, type EditorSession } from '#lib/editor/session.svelte.js';
  import { canvasToPng, renderDesign } from '#lib/render/paint.js';

  let { session }: { session: EditorSession } = $props();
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
    const fit = () => {
      if (cancel) return;
      if (!(studio instanceof HTMLElement) || doc.kind !== 'caption-card') {
        fitted = '100%';
        if (studio instanceof HTMLElement) studio.style.removeProperty('max-width');
        return;
      }
      const viewport = document.documentElement.clientWidth;
      const controls = studio.parentElement?.querySelector('.controls');
      if (!(controls instanceof HTMLElement)) return;
      const anchor = controls.getBoundingClientRect().right;
      if (anchor < 80) return;
      const width = Math.max(160, Math.min(logical, Math.floor(viewport - anchor - 124)));
      fitted = `${width}px`;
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
</section>
