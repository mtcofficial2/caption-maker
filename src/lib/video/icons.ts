import { siFacebook, siInstagram, siTiktok, siWhatsapp, siX, siYoutube } from 'simple-icons';
import type { SimpleIcon } from 'simple-icons';
import type { SocialId } from '#lib/document/types.js';

export type GlyphLayer = { d: string; fill: string };

/** Official Simple Icons paths (CC0) drawn inside the white badge without stretching. */
export const SOCIAL_MARK_SCALE = 0.72;

const mark = (icon: SimpleIcon): GlyphLayer[] => [{ d: icon.path, fill: `#${icon.hex}` }];

export const SOCIAL_GLYPHS: Record<SocialId, GlyphLayer[]> = {
  facebook: mark(siFacebook),
  tiktok: mark(siTiktok),
  instagram: mark(siInstagram),
  x: mark(siX),
  youtube: mark(siYoutube),
  whatsapp: mark(siWhatsapp)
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
  context.translate(12, 12);
  context.scale(SOCIAL_MARK_SCALE, SOCIAL_MARK_SCALE);
  context.translate(-12, -12);
  for (const layer of SOCIAL_GLYPHS[id]) {
    context.fillStyle = layer.fill;
    context.fill(new Path2D(layer.d));
  }
  context.restore();
}
