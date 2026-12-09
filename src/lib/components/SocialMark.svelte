<script lang="ts">
  import type { SocialId } from '#lib/document/types.js';
  import { SOCIAL_GLYPHS, SOCIAL_LABELS, SOCIAL_MARK_SCALE } from '#lib/video/icons.js';

  let { id }: { id: SocialId } = $props();
  const layers = $derived(SOCIAL_GLYPHS[id]);
</script>

<svg class="social-mark" viewBox="0 0 24 24" role="img" aria-label={SOCIAL_LABELS[id]}>
  <circle cx="12" cy="12" r="12" fill="#ffffff" />
  <g transform="translate(12 12) scale({SOCIAL_MARK_SCALE}) translate(-12 -12)">
    {#each layers as layer, index (`${id}-${index}`)}
      <path d={layer.d} fill={layer.fill} />
    {/each}
  </g>
</svg>
