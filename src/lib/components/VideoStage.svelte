<script lang="ts">
  import type { Snippet } from 'svelte';
  import { onMount } from 'svelte';
  import { ensureFonts } from '#lib/catalog/fonts.js';
  import { applyPreviewAudio, nextSound } from '#lib/video/preview-audio.js';
  import SocialMark from '#lib/components/SocialMark.svelte';
  import type { EditorSession } from '#lib/editor/session.svelte.js';
  import { db } from '#lib/persist/db.js';
  import { isStaleModuleError, reloadOnceForStaleModule } from '#lib/pwa/stale.js';
  import { drawFitted, paintVideoChrome, type IconSlot } from '#lib/video/chrome.js';
  import { pinchScale, pointerDistance, preventPinchZoom } from '#lib/editor/pinch.js';
  import { clampTrim, formatClock, headerBottom, MAX_EXPORT_SECONDS, snapCaption, videoOutputSize } from '#lib/video/settings.js';

  let { session, children }: { session: EditorSession; children?: Snippet } = $props();
  let canvas = $state<HTMLCanvasElement | null>(null);
  let video = $state<HTMLVideoElement | null>(null);
  let fitted = $state('100%');
  let hasClip = $state(false);
  let playing = $state(false);
  let busy = $state(false);
  let progress = $state(0);
  let exported = $state(false);
  let soundOn = $state(true);
  let objectUrl = '';
  let abort: AbortController | null = null;
  let raf = 0;
  let logo = $state<HTMLImageElement | null>(null);
  let logoUrl = '';
  let frames = $state<string[]>([]);
  let cardRect = $state({ left: 0, top: 0, width: 0, height: 0 });
  let icons = $state<IconSlot[]>([]);
  let guides = $state<string[]>([]);
  let liveScale = $state<number | null>(null);
  let nativeApp = $state(false);
  let pointers = new Map<number, { x: number; y: number }>();
  let drag: { id: number; ox: number; oy: number; cx: number; cy: number } | null = null;
  let pinch: { dist: number; scale: number } | null = null;

  const outputSize = $derived(videoOutputSize(session.doc.canvas.aspectRatio ?? '9/16'));
  const duration = $derived(video?.duration && Number.isFinite(video.duration) ? video.duration : session.doc.video?.sourceDuration || 0);
  const selection = $derived(clampTrim(session.doc.video?.trimStart ?? 0, session.doc.video?.trimEnd ?? 0, duration));
  const span = $derived(Math.max(0.1, selection.end - selection.start));
  const topGuide = $derived(
    (headerBottom(outputSize.width, outputSize.height, session.doc.video?.frame ?? 'newsroom') / outputSize.height) * 100
  );

  function fit() {
    const target = canvas;
    const studio = target?.closest('.studio');
    if (!(studio instanceof HTMLElement) || !target) return;
    const { width, height } = outputSize;
    const stacked = window.matchMedia('(max-width: 860px)').matches;
    const viewportH = document.documentElement.clientHeight;
    const maxH = Math.max(220, stacked ? Math.min(viewportH * 0.58, viewportH - 280) : Math.min(viewportH * 0.68, viewportH - 240));
    const maxW = Math.max(160, studio.clientWidth - 48);
    let display = maxH * (width / height);
    if (display > maxW) display = maxW;
    fitted = `${Math.round(display)}px`;
  }

  function paint() {
    const target = canvas;
    const source = video;
    if (!target || !source) return;
    const { width, height } = outputSize;
    const displayed = target.getBoundingClientRect().width;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
    const pixelW = Math.max(width, Math.round((displayed || 0) * dpr));
    const pixelH = Math.max(height, Math.round(pixelW * (height / width)));
    if (target.width !== pixelW) target.width = pixelW;
    if (target.height !== pixelH) target.height = pixelH;
    const context = target.getContext('2d');
    if (!context) return;
    context.setTransform(pixelW / width, 0, 0, pixelH / height, 0, 0);
    context.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in context) context.imageSmoothingQuality = 'high';
    const background = session.doc.canvas.background;
    context.fillStyle = background.type === 'video' ? background.fallback : '#101216';
    context.fillRect(0, 0, width, height);
    if (source.readyState >= 2 && source.videoWidth && background.type === 'video') {
      drawFitted(context, source, width, height, background.fit, background.focus);
    }
    const elapsed = source.paused || !source.src ? 1 : source.currentTime;
    const painted = paintVideoChrome(context, session.doc, width, height, elapsed, { logo, drawIcons: false });
    cardRect = painted.card;
    icons = painted.icons;
    context.setTransform(1, 0, 0, 1, 0, 0);
  }

  function loop() {
    cancelAnimationFrame(raf);
    paint();
    if (video && !video.paused && !video.ended) raf = requestAnimationFrame(loop);
  }

  function rememberLogo(blob: Blob | undefined) {
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    logoUrl = '';
    logo = null;
    if (!blob) return;
    const img = new Image();
    logoUrl = URL.createObjectURL(blob);
    img.onload = () => {
      logo = img;
      paint();
    };
    img.src = logoUrl;
  }

  function hear(element: HTMLVideoElement) {
    applyPreviewAudio(element, soundOn);
  }

  async function startPlayback(element: HTMLVideoElement) {
    hear(element);
    element.loop = true;
    try {
      await element.play();
      playing = true;
      loop();
      return true;
    } catch {
      playing = false;
      paint();
      return false;
    }
  }

  async function attach(blob: Blob) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(blob);
    hasClip = true;
    if (!video) return;
    video.src = objectUrl;
    await startPlayback(video);
    void buildStrip(blob);
  }

  async function buildStrip(blob: Blob) {
    const probe = document.createElement('video');
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = 'auto';
    const url = URL.createObjectURL(blob);
    probe.src = url;
    probe.setAttribute('style', 'position:fixed;width:2px;height:2px;opacity:0');
    document.body.appendChild(probe);
    try {
      await new Promise<void>((resolve, reject) => {
        probe.onloadeddata = () => resolve();
        probe.onerror = () => reject(new Error('strip'));
      });
      const length = probe.duration || 0;
      if (!length) return;
      const count = 6;
      const next: string[] = [];
      const sample = document.createElement('canvas');
      sample.width = 96;
      sample.height = 128;
      const context = sample.getContext('2d');
      if (!context) return;
      for (let index = 0; index < count; index += 1) {
        const time = (length * (index + 0.5)) / count;
        await new Promise<void>((resolve) => {
          const done = () => {
            probe.removeEventListener('seeked', done);
            resolve();
          };
          probe.addEventListener('seeked', done);
          probe.currentTime = Math.min(time, Math.max(0, length - 0.05));
        });
        context.drawImage(probe, 0, 0, sample.width, sample.height);
        next.push(sample.toDataURL('image/jpeg', 0.6));
      }
      frames = next;
    } catch {
      frames = [];
    } finally {
      probe.remove();
      URL.revokeObjectURL(url);
    }
  }

  function playUrl(url: string) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = '';
    hasClip = true;
    const element = video;
    if (!element) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      const done = (ok: boolean) => {
        element.removeEventListener('loadeddata', onData);
        element.removeEventListener('error', onError);
        window.clearTimeout(timer);
        resolve(ok);
      };
      const onData = () => done(element.videoWidth > 0);
      const onError = () => done(false);
      const timer = window.setTimeout(() => done(false), 8000);
      element.addEventListener('loadeddata', onData);
      element.addEventListener('error', onError);
      element.src = url;
    }).then(async (ok) => {
      if (!ok || !video) return false;
      await startPlayback(video);
      return true;
    });
  }

  async function rememberClip(path: string, logo: Blob | undefined) {
    await db.clips.put({
      projectId: session.doc.id,
      blob: new Blob(),
      type: 'video/mp4',
      duration: 0,
      logo,
      localPath: path
    });
  }

  async function pickNative() {
    try {
      const { pickDeviceVideo, deviceVideoUrl, transcodeDeviceVideo } = await import('#lib/native/export.js');
      const picked = await pickDeviceVideo();
      if (!picked.path) return;
      const previousLogo = await logoBlob();
      let path = picked.path;
      let opened = await playUrl(deviceVideoUrl(path));
      if (!opened) {
        const converted = await transcodeDeviceVideo();
        path = converted.path;
        opened = await playUrl(deviceVideoUrl(path));
      }
      if (!opened) return;
      await rememberClip(path, previousLogo);
      rememberLogo(previousLogo);
      session.exportState = 'Video stays on this device.';
    } catch (error) {
      console.error(error);
    }
  }

  async function logoBlob(): Promise<Blob | undefined> {
    const clip = await db.clips.get(session.doc.id);
    if (clip?.logo) return clip.logo;
    const id = session.doc.video?.logoAssetId;
    if (!id) return undefined;
    return (await db.assets.get(id))?.blob;
  }

  export async function setLogo(blob: Blob | null) {
    rememberLogo(blob ?? undefined);
    const clip = await db.clips.get(session.doc.id);
    if (!clip) return;
    await db.clips.put({ ...clip, logo: blob ?? undefined });
  }

  async function upload(file: File | null) {
    if (!file) return;
    try {
      const { Capacitor } = await import('@capacitor/core');
      if (Capacitor.isNativePlatform()) {
        await pickNative();
        return;
      }
      const { ensurePlayable } = await import('#lib/video/playable.js');
      const playable = await ensurePlayable(file);
      const previousLogo = await logoBlob();
      await db.clips.put({
        projectId: session.doc.id,
        blob: playable,
        type: playable.type || file.type || 'video/mp4',
        duration: 0,
        logo: previousLogo
      });
      rememberLogo(previousLogo);
      await attach(playable);
      session.exportState = 'Video stays on this device.';
    } catch (error) {
      console.error(error);
    }
  }

  async function uploadLogo(file: File | null) {
    if (!file) return;
    const { createId, nowIso } = await import('#lib/document/id.js');
    const { putAsset } = await import('#lib/persist/projects.js');
    const id = session.doc.video?.logoAssetId || createId('ast');
    await putAsset({ id, blob: file, type: file.type || 'image/png', createdAt: nowIso() });
    if (session.doc.video?.logoAssetId !== id) session.setVideo('logoAssetId', id);
    const previous = await db.clips.get(session.doc.id);
    if (previous) {
      await db.clips.put({ ...previous, logo: file });
    }
    rememberLogo(file);
  }

  function toggle() {
    if (!video?.src) return;
    if (video.paused) void startPlayback(video);
    else {
      video.pause();
      playing = false;
      paint();
    }
  }

  function toggleSound() {
    soundOn = nextSound(soundOn);
    if (video) hear(video);
  }

  function playSelection() {
    if (!video?.src) return;
    video.loop = false;
    const end = selection.end;
    const begin = () => {
      if (video) hear(video);
      void video?.play();
      const watch = () => {
        if (!video) return;
        if (video.currentTime >= end - 0.04) {
          video.pause();
          video.loop = true;
          return;
        }
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    };
    video.addEventListener('seeked', begin, { once: true });
    video.currentTime = selection.start;
  }

  function nudge(edge: 'start' | 'end', delta: number) {
    const start = session.doc.video?.trimStart ?? 0;
    const storedEnd = session.doc.video?.trimEnd ?? 0;
    const end = storedEnd > 0 ? storedEnd : duration;
    if (edge === 'start') session.setVideo('trimStart', Math.max(0, Math.min(start + delta, end - 0.1)));
    else session.setVideo('trimEnd', Math.max(start + 0.1, Math.min(duration || end, end + delta)));
  }

  function timeFromPointer(event: PointerEvent, track: HTMLElement) {
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    return ratio * (duration || 0);
  }

  function onHandle(edge: 'start' | 'end', event: PointerEvent) {
    const track = (event.currentTarget as HTMLElement).parentElement;
    if (!track) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const move = (ev: PointerEvent) => {
      const time = timeFromPointer(ev, track);
      const start = session.doc.video?.trimStart ?? 0;
      const storedEnd = session.doc.video?.trimEnd ?? 0;
      const end = storedEnd > 0 ? storedEnd : duration;
      if (edge === 'start') session.setVideo('trimStart', Math.max(0, Math.min(time, end - 0.1)));
      else session.setVideo('trimEnd', Math.max(start + 0.1, Math.min(duration || time, time)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  function onCaptionDown(event: PointerEvent) {
    const node = event.currentTarget as HTMLElement;
    node.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)), scale: session.doc.overlay.captionScale ?? 1 };
      drag = null;
      return;
    }
    drag = {
      id: event.pointerId,
      ox: event.clientX,
      oy: event.clientY,
      cx: session.doc.video?.captionX ?? 0.5,
      cy: session.doc.video?.captionY ?? 0.7
    };
  }

  function onCaptionMove(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.max(8, pointerDistance(a, b));
      const next = pinchScale(pinch.scale, pinch.dist, dist);
      liveScale = Math.round(next * 100);
      session.setCaptionScale(next);
      return;
    }
    if (!drag || event.pointerId !== drag.id || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const snapped = snapCaption(
      drag.cx + (event.clientX - drag.ox) / rect.width,
      drag.cy + (event.clientY - drag.oy) / rect.height,
      cardRect.width,
      cardRect.height,
      outputSize.width,
      outputSize.height,
      session.doc.video?.frame ?? 'newsroom'
    );
    guides = snapped.guides;
    session.setCaption(snapped.x, snapped.y);
  }

  function onCaptionUp(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag?.id === event.pointerId) drag = null;
    if (pointers.size === 0) {
      guides = [];
      liveScale = null;
    }
  }

  export async function download() {
    if (busy) return;
    const clip = await db.clips.get(session.doc.id);
    if (!clip?.blob?.size && !clip?.localPath) {
      session.exportState = 'Upload a video first.';
      return;
    }
    busy = true;
    exported = false;
    progress = 0;
    abort = new AbortController();
    session.exportState = 'Preparing the video…';
    try {
      await session.flush();
      const { exportVideo } = await import('#lib/video/export.js');
      const result = await exportVideo({
        doc: $state.snapshot(session.doc),
        file: clip.blob,
        logo: clip.logo,
        sourcePath: clip.localPath,
        known: video && video.videoWidth
          ? { width: video.videoWidth, height: video.videoHeight, duration: Number.isFinite(video.duration) ? video.duration : 0 }
          : undefined,
        signal: abort.signal,
        onProgress: (value) => {
          progress = value;
        }
      });
      if (result.delivered !== 'device') {
        const url = URL.createObjectURL(result.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = result.filename;
        link.click();
        URL.revokeObjectURL(url);
      }
      session.exportState = result.note;
      exported = true;
      const { tap } = await import('#lib/motion/motion.js');
      void tap('success');
    } catch (error) {
      if (isStaleModuleError(error)) {
        session.exportState = reloadOnceForStaleModule(error) === 'reload' ? 'Updating the app…' : 'This page is out of date. Refresh it, then download again.';
        return;
      }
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
    nativeApp = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
    const target = canvas;
    const studio = target?.closest('.studio');
    const observer = new ResizeObserver(() => fit());
    if (studio) observer.observe(studio);
    window.addEventListener('resize', fit);
    fit();
    void db.clips.get(session.doc.id).then(async (clip) => {
      if (clip?.localPath) {
        const { deviceVideoUrl } = await import('#lib/native/export.js');
        await playUrl(deviceVideoUrl(clip.localPath));
      } else if (clip?.blob?.size) void attach(clip.blob);
      else paint();
      if (clip?.logo) rememberLogo(clip.logo);
      else if (session.doc.video?.logoAssetId) {
        const asset = await db.assets.get(session.doc.video.logoAssetId);
        rememberLogo(asset?.blob);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', fit);
      abort?.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (logoUrl) URL.revokeObjectURL(logoUrl);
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
    let cancelPaint = false;
    void ensureFonts(session.doc).then(() => {
      if (!cancelPaint) {
        fit();
        paint();
      }
    });
    return () => {
      cancelPaint = true;
    };
  });
</script>

<section class="panel stage" aria-label="Video preview">
  <div class="stage-head">
    <h2>Preview</h2>
    <p class="meta">{outputSize.width} × {outputSize.height}</p>
  </div>
  <div class="checker frame">
    <video
      bind:this={video}
      class="video-source"
      playsinline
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
    <div class="video-screen" style:width={fitted}>
      <canvas bind:this={canvas} class="preview" aria-label="Video preview"></canvas>
      <div
        class="video-overlay"
        role="application"
        aria-label="Move and pinch the caption"
        use:preventPinchZoom
        onpointerdown={onCaptionDown}
        onpointermove={onCaptionMove}
        onpointerup={onCaptionUp}
        onpointercancel={onCaptionUp}
      >
        {#if liveScale !== null}<span class="scale-pill">{liveScale}%</span>{/if}
        {#each icons as icon (icon.id)}
          <span
            class="badge-slot"
            style:left="{(icon.cx - icon.r) / outputSize.width * 100}%"
            style:top="{(icon.cy - icon.r) / outputSize.height * 100}%"
            style:width="{icon.r * 2 / outputSize.width * 100}%"
          >
            <SocialMark id={icon.id} />
          </span>
        {/each}
        {#if guides.includes('cx') || guides.includes('left') || guides.includes('right')}
          <span class="snap-line vertical" style:left={guides.includes('left') ? '4%' : guides.includes('right') ? '96%' : '50%'}></span>
        {/if}
        {#if guides.includes('cy') || guides.includes('top') || guides.includes('bottom')}
          <span class="snap-line horizontal" style:top={guides.includes('top') ? `${topGuide}%` : guides.includes('bottom') ? '96%' : '50%'}></span>
        {/if}
        {#if cardRect.width > 0}
          <div
            class="caption-hit"
            role="button"
            tabindex="0"
            style:left="{cardRect.left / outputSize.width * 100}%"
            style:top="{cardRect.top / outputSize.height * 100}%"
            style:width="{cardRect.width / outputSize.width * 100}%"
            style:height="{cardRect.height / outputSize.height * 100}%"
            aria-label="Drag the caption"
          ></div>
        {/if}
      </div>
    </div>
  </div>
  <div class="trimmer" aria-label="Trim">
    <div class="trim-readout">
      <span>{formatClock(selection.start)}</span>
      <span>{formatClock(span)} selected</span>
      <span>{formatClock(selection.end)}</span>
    </div>
    <div class="trim-track">
      {#if frames.length}
        <div class="trim-film" aria-hidden="true">
          {#each frames as frame, index (`frame-${index}`)}
            <img src={frame} alt="" />
          {/each}
        </div>
      {/if}
      <div
        class="trim-window"
        style:left="{duration ? selection.start / duration * 100 : 0}%"
        style:right="{duration ? (1 - selection.end / duration) * 100 : 0}%"
      ></div>
      <button
        type="button"
        class="trim-handle start"
        style:left="{duration ? selection.start / duration * 100 : 0}%"
        aria-label="Trim start"
        onpointerdown={(event) => onHandle('start', event)}
      ></button>
      <button
        type="button"
        class="trim-handle end"
        style:left="{duration ? selection.end / duration * 100 : 100}%"
        aria-label="Trim end"
        onpointerdown={(event) => onHandle('end', event)}
      ></button>
    </div>
    <div class="trim-actions">
      <button type="button" class="ghost" onclick={() => nudge('start', -0.1)} aria-label="Start earlier">Start −</button>
      <button type="button" class="ghost" onclick={() => nudge('start', 0.1)} aria-label="Start later">Start +</button>
      <button type="button" class="ghost" onclick={playSelection} disabled={!hasClip}>Play selection</button>
      <button type="button" class="ghost" onclick={() => nudge('end', -0.1)} aria-label="End earlier">End −</button>
      <button type="button" class="ghost" onclick={() => nudge('end', 0.1)} aria-label="End later">End +</button>
    </div>
    <p class="hint">
      {#if selection.limited}
        This selection is longer than {formatClock(MAX_EXPORT_SECONDS)}. Export keeps the first {formatClock(MAX_EXPORT_SECONDS)}.
      {:else}
        Drag the handles to choose the part that exports. The caption can be dragged on the picture.
      {/if}
    </p>
  </div>
  <div class="video-tools">
    {#if nativeApp}
      <button type="button" class="file-btn" onclick={() => void pickNative()}>{hasClip ? 'Replace video' : 'Upload video'}</button>
    {:else}
      <label class="file-btn">
        {hasClip ? 'Replace video' : 'Upload video'}
        <input
          type="file"
          accept="video/*,.mp4,.mov,.m4v,.webm,.mkv"
          hidden
          onchange={(event) => {
            void upload(event.currentTarget.files?.[0] ?? null);
            event.currentTarget.value = '';
          }}
        />
      </label>
    {/if}
    <label class="file-btn">
      Logo
      <input
        type="file"
        accept="image/*"
        hidden
        onchange={(event) => {
          void uploadLogo(event.currentTarget.files?.[0] ?? null);
          event.currentTarget.value = '';
        }}
      />
    </label>
    <button type="button" class="ghost" onclick={toggle} disabled={!hasClip}>{playing ? 'Pause' : 'Play'}</button>
    <button
      type="button"
      class="ghost"
      aria-pressed={soundOn}
      aria-label={soundOn ? 'Mute preview' : 'Turn sound on'}
      onclick={toggleSound}
      disabled={!hasClip}
    >{soundOn ? 'Sound on' : 'Muted'}</button>
    {#if busy}
      <progress class="video-progress" value={progress} max="1">{Math.round(progress * 100)}%</progress>
      <button type="button" class="ghost" onclick={cancel}>Cancel</button>
    {:else if exported}
      <p class="export-done" role="status">Video ready</p>
    {/if}
  </div>
  <p class="preview-note">
    <span class="hint">Drag the caption anywhere. Pinch it, or use Caption width in Settings, to scale it.</span>
  </p>
  {@render children?.()}
</section>
