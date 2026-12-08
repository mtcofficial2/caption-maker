export const PALETTES = [
  { id: 'chameleon-blue', name: 'Chameleon blue', value: '#0750ad' },
  { id: 'ink', name: 'Ink', value: '#10233f' },
  { id: 'crimson', name: 'Crimson', value: '#8d1d2c' },
  { id: 'forest', name: 'Forest', value: '#0f6a4c' },
  { id: 'black', name: 'Black', value: '#1a1a1a' }
] as const;

export const CARD_WIDTHS = [
  { id: 'compact', label: 'Compact', width: 760 },
  { id: 'wide', label: 'Wide', width: 1000 }
] as const;

export const ASPECTS = [
  { id: '9/16', label: 'Vertical 9:16', w: 9, h: 16 },
  { id: '4/5', label: 'Portrait 4:5', w: 4, h: 5 },
  { id: '3/4', label: 'Portrait 3:4', w: 3, h: 4 },
  { id: '1/1', label: 'Square 1:1', w: 1, h: 1 },
  { id: '16/9', label: 'Landscape 16:9', w: 16, h: 9 }
] as const;

export const FRAME_WIDTH = 1080;

export function heightForAspect(aspect: string, width = FRAME_WIDTH): number {
  const found = ASPECTS.find((item) => item.id === aspect) ?? ASPECTS[0];
  return Math.round((width * found.h) / found.w);
}

export const CARD_PUBLICATION = { min: 36, max: 96, value: 60 };
export const PHOTO_PUBLICATION = { min: 44, max: 132, value: 84 };
export const CARD_HEADLINE = { min: 26, max: 80, value: 48 };
export const PHOTO_HEADLINE = { min: 32, max: 108, value: 68 };

/** Shared manners. Size stays on each block so the two sliders move apart. */
export const PUBLICATION_TYPE = { trackingEm: 0.022, leading: 1.04, pad: 0.4 };
export const HEADLINE_TYPE = { trackingEm: -0.012, leading: 1.16, padTop: 0.7, padBot: 0.58 };
export const FOOTER_TYPE = { trackingEm: 0.04, leading: 1.22, pad: 0.52 };
