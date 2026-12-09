import type { SocialId } from '#lib/document/types.js';

export type GlyphLayer = { d: string; fill: string; dx?: number; dy?: number };

/** Original 24×24 drawings of the familiar marks. Not copied from a brand kit. */
export const SOCIAL_GLYPHS: Record<SocialId, GlyphLayer[]> = {
  facebook: [
    {
      fill: '#1877F2',
      d: 'M14.6 8.4h-2c-.35 0-.55.22-.55.64V10.4h2.55l-.35 2.35h-2.2V20h-2.55v-7.25H8v-2.35h1.9V9.1c0-1.95 1.15-3.35 3.35-3.35.75 0 1.5.08 2.05.2v2.45z'
    }
  ],
  tiktok: [
    { fill: '#25F4EE', dx: 1.15, dy: 0.35, d: 'M13.2 4.2c.15 2.15 1.45 3.45 3.6 3.65v2c-1.35-.05-2.55-.5-3.6-1.2v5.55c0 2.45-1.9 4.35-4.4 4.35S4.4 16.65 4.4 14.2 6.3 9.85 8.8 9.85c.35 0 .75.04 1.1.12v2.15c-.3-.16-.65-.26-1.05-.26-1.2 0-2.15.95-2.15 2.2s.95 2.2 2.15 2.2 2.15-.95 2.15-2.2V4.2h2.2z' },
    { fill: '#FE2C55', dx: -1.05, dy: -0.15, d: 'M13.2 4.2c.15 2.15 1.45 3.45 3.6 3.65v2c-1.35-.05-2.55-.5-3.6-1.2v5.55c0 2.45-1.9 4.35-4.4 4.35S4.4 16.65 4.4 14.2 6.3 9.85 8.8 9.85c.35 0 .75.04 1.1.12v2.15c-.3-.16-.65-.26-1.05-.26-1.2 0-2.15.95-2.15 2.2s.95 2.2 2.15 2.2 2.15-.95 2.15-2.2V4.2h2.2z' },
    { fill: '#111', d: 'M13.2 4.2c.15 2.15 1.45 3.45 3.6 3.65v2c-1.35-.05-2.55-.5-3.6-1.2v5.55c0 2.45-1.9 4.35-4.4 4.35S4.4 16.65 4.4 14.2 6.3 9.85 8.8 9.85c.35 0 .75.04 1.1.12v2.15c-.3-.16-.65-.26-1.05-.26-1.2 0-2.15.95-2.15 2.2s.95 2.2 2.15 2.2 2.15-.95 2.15-2.2V4.2h2.2z' }
  ],
  instagram: [
    {
      fill: '#111',
      d: 'M8 3.2h8A4.8 4.8 0 0 1 20.8 8v8a4.8 4.8 0 0 1-4.8 4.8H8A4.8 4.8 0 0 1 3.2 16V8A4.8 4.8 0 0 1 8 3.2zm4 3.5a5.3 5.3 0 1 0 .01 10.61A5.3 5.3 0 0 0 12 6.7zM17.35 6.15a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3z'
    }
  ],
  x: [
    {
      fill: '#111',
      d: 'M5.4 5.2h3.15l3.15 4.15 3.2-4.15h3.1l-4.7 6.05L18.3 18.8h-3.2l-3.35-4.4-3.4 4.4H5.2l4.95-6.35L5.4 5.2z'
    }
  ],
  youtube: [
    {
      fill: '#FF0033',
      d: 'M4.2 8.4c0-1.45 1.15-2.5 2.7-2.5h10.2c1.55 0 2.7 1.05 2.7 2.5v7.2c0 1.45-1.15 2.5-2.7 2.5H6.9c-1.55 0-2.7-1.05-2.7-2.5V8.4zm5.15 1.15v5.7l4.85-2.85-4.85-2.85z'
    }
  ],
  whatsapp: [
    {
      fill: '#128C7E',
      d: 'M12 3.6a8 8 0 0 0-6.9 12L4.4 20.2l4.7-1.05A8 8 0 1 0 12 3.6zm3.55 10.15c-.18.5-1.05.95-1.45.98-.38.05-.85.18-2.85-.62-2.4-1-3.95-3.4-4.07-3.55-.12-.18-.95-1.26-.95-2.4 0-1.15.6-1.7.82-1.94.2-.22.45-.28.6-.28h.42c.14 0 .32-.02.5.4.2.48.66 1.66.72 1.78.06.12.1.28.02.46-.08.18-.14.3-.28.48l-.2.24c-.1.12-.2.24-.08.46.12.24.55.95 1.32 1.68.95.86 1.72 1.12 1.96 1.24.22.1.36.08.5-.06.14-.16.58-.68.74-.92.16-.22.32-.18.52-.1.2.08 1.48.7 1.74.82.24.14.4.2.46.32.06.28-.02.78-.2 1.29z'
    }
  ]
};

export const SOCIAL_LABELS: Record<SocialId, string> = {
  facebook: 'Facebook',
  tiktok: 'TikTok',
  instagram: 'Instagram',
  x: 'X',
  youtube: 'YouTube',
  whatsapp: 'WhatsApp'
};

export function drawSocialBadge(context: CanvasRenderingContext2D, id: SocialId, cx: number, cy: number, radius: number) {
  context.save();
  context.shadowColor = 'rgba(0,0,0,0.35)';
  context.shadowBlur = radius * 0.35;
  context.shadowOffsetY = radius * 0.08;
  context.beginPath();
  context.arc(cx, cy, radius, 0, Math.PI * 2);
  context.fillStyle = '#ffffff';
  context.fill();
  context.shadowColor = 'transparent';
  context.translate(cx - radius, cy - radius);
  const scale = (radius * 2) / 24;
  context.scale(scale, scale);
  for (const layer of SOCIAL_GLYPHS[id]) {
    context.save();
    if (layer.dx || layer.dy) context.translate(layer.dx ?? 0, layer.dy ?? 0);
    context.fillStyle = layer.fill;
    context.fill(new Path2D(layer.d), id === 'instagram' || id === 'youtube' ? 'evenodd' : 'nonzero');
    context.restore();
  }
  context.restore();
}
