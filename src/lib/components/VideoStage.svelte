<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { ensureFonts } from '#lib/catalog/fonts.js';
  import type { EditorSession } from '#lib/editor/session.svelte.js';
  import { db } from '#lib/persist/db.js';
  import { drawFitted, paintVideoChrome } from '#lib/video/chrome.js';
  import { videoOutputSize } from '#lib/video/settings.js';

  let { session, children }: { session: EditorSession; children?: Snippet } = $props();
  let canvas = $state<HTMLCanvasElement | null>(null);
  let video = $state<HTMLVideoElement | null>(null);
  let fitted = $state('100%');
  let hasClip = $state(false);
  let playing = $state(false);
  let busy = $state(false);
  let progress = $state(0);
  let objectUrl = '';
  let abort: AbortController | null = null;
  let raf = 0;

  function output() {
    return videoOutputSize(session.doc.canvas.aspectRatio ?? '9/16');
  }

  function fit() {
    const target = canvas;
    const studio = target?.closest('.studio');
    if (!(studio instanceof HTMLElement) || !target) return;
    const { width, height } = output();
    const stacked = window.matchMedia('(max-width: 860px)').matches;
    const viewportH = document.documentElement.clientHeight;
    const maxH = Math.max(220, stacked ? Math.min(viewportH * 0.62, viewportH - 220) : Math.min(viewportH * 0.74, viewportH - 180));
    const maxW = Math.max(160, studio.clientWidth - 48);
    let display = maxH * (width / height);
    if (display > maxW) display = maxW;
    fitted = `${Math.round(display)}px`;
  }

  function paint() {
    const target = canvas;
    const source = video;
    if (!target || !source) return;
    const { width, height } = output();
    if (target.width !== width) target.width = width;
    if (target.height !== height) target.height = height;
    const context = target.getContext('2d');
    if (!context) return;
    const background = session.doc.canvas.background;
    context.fillStyle = background.type === 'video' ? background.fallback : '#101216';
    context.fillRect(0, 0, width, height);
    if (source.readyState >= 2 && source.videoWidth && background.type === 'video') {
      drawFitted(context, source, width, height, background.fit, background.focus);
    }
    const elapsed = source.paused || !source.src ? 1 : source.currentTime;
    paintVideoChrome(context, session.doc, width, height, elapsed);
  }

  function loop() {
    cancelAnimationFrame(raf);
    paint();
    if (video && !video.paused && !video.ended) raf = requestAnimationFrame(loop);
  }

  async function attach(blob: Blob) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob);
    hasClip = true;
    if (!video) return;
    video.src = objectUrl;
    try {
      await video.play();
      playing = true;
      loop();
    } catch {
      playing = false;
      paint();
    }
  }

  async function upload(file: File | null) {
    if (!file) return;
    try {
      await db.clips.put({ projectId: session.doc.id, blob: file, type: file.type || 'video/mp4', duration: 0 });
      await attach(file);
      session.exportState = 'Video stays on this device.';
    } catch {
      session.exportState = 'The video could not be stored on this device.';
    }
  }

  function toggle() {
    if (!video?.src) return;
    if (video.paused) {
      void video.play();
      playing = true;
      loop();
    } else {
      video.pause();
      playing = false;
      paint();
    }
  }

  export async function download() {
    if (busy) return;
    const clip = await db.clips.get(session.doc.id);
    if (!clip) {
      session.exportState = 'Upload a video first.';
      return;
    }
    busy = true;
    progress = 0;
    abort = new AbortController();
    session.exportState = 'Preparing the video…';
    try {
      await session.flush();
      const { exportVideo } = await import('#lib/video/export.js');
      const result = await exportVideo({
        doc: $state.snapshot(session.doc),
        file: clip.blob,
        signal: abort.signal,
        onProgress: (value) => {
          progress = value;
        }
      });
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename;
      link.click();
      URL.revokeObjectURL(url);
      session.exportState = result.note;
    } catch (error) {
      session.exportState = error instanceof Error ? error.message : 'The video could not be created.';
    } finally {
      busy = false;
      abort = null;
    }
  }

  function cancel() {
    abort?.abort();
    session.exportState = 'Export cancelled.';
  }

  onMount(() => {
    const target = canvas;
    const studio = target?.closest('.studio');
    const observer = new ResizeObserver(() => fit());
    if (studio) observer.observe(studio);
    window.addEventListener('resize', fit);
    fit();
    void db.clips.get(session.doc.id).then((clip) => {
      if (clip) void attach(clip.blob);
      else paint();
    });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', fit);
      abort?.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  });

  $effect(() => {
    session.doc.updatedAt;
    session.doc.blocks;
    session.doc.overlay;
    session.doc.video;
    session.doc.canvas;
    const target = canvas;
    if (!target) return;
    let cancel = false;
    void ensureFonts(session.doc).then(() => {
      if (!cancel) {
        fit();
        paint();
      }
    });
    return () => {
      cancel = true;
    };
  });
</script>

<section class="panel stage" aria-label="Video preview">
  <div class="stage-head">
    <h2>Preview</h2>
    <p class="meta">{output().width} × {output().height}</p>
  </div>
  <div class="checker frame">
    <video
      bind:this={video}
      class="video-source"
      playsinline
      muted
      loop
      onloadedmetadata={() => {
        if (video) session.setVideo('sourceDuration', Number.isFinite(video.duration) ? video.duration : 0);
        paint();
      }}
      onplay={() => {
        playing = true;
        loop();
      }}
      onpause={() => {
        playing = false;
      }}
    ></video>
    <canvas bind:this={canvas} class="preview" style:width={fitted} style:max-width="100%" style:height="auto" aria-label="Video preview"></canvas>
  </div>
  <div class="video-tools">
    <label class="file-btn">
      {hasClip ? 'Replace video' : 'Upload video'}
      <input
        type="file"
        accept="video/mp4,video/webm,video/quicktime,.mp4,.mov,.webm"
        hidden
        onchange={(event) => {
          void upload(event.currentTarget.files?.[0] ?? null);
          event.currentTarget.value = '';
        }}
      />
    </label>
    <button type="button" class="ghost" onclick={toggle} disabled={!hasClip}>{playing ? 'Pause' : 'Play'}</button>
    {#if busy}
      <progress class="video-progress" value={progress} max="1">{Math.round(progress * 100)}%</progress>
      <button type="button" class="ghost" onclick={cancel}>Cancel</button>
    {/if}
  </div>
  <p class="preview-note">
    <span class="hint">The video stays on this device. The caption uses the same card as a photo graphic.</span>
  </p>
  {@render children?.()}
</section>
