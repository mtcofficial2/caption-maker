<script lang="ts">
  import type { SocialId } from '#lib/document/types.js';
  import { SOCIAL_GLYPHS, SOCIAL_LABELS } from '#lib/video/icons.js';

  let { id }: { id: SocialId } = $props();
  const layers = $derived(SOCIAL_GLYPHS[id]);
</script>

<svg class="social-mark" viewBox="0 0 24 24" role="img" aria-label={SOCIAL_LABELS[id]}>
  <circle cx="12" cy="12" r="11.6" fill="#ffffff" />
  {#each layers as layer, index (`${id}-${index}`)}
    <path
      d={layer.d}
      fill={layer.fill}
      transform={layer.dx || layer.dy ? `translate(${layer.dx ?? 0} ${layer.dy ?? 0})` : undefined}
      fill-rule={id === 'instagram' || id === 'youtube' ? 'evenodd' : 'nonzero'}
    />
  {/each}
</svg>
