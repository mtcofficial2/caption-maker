import { fontStack } from '#lib/catalog/fonts.js';
import { FOOTER_TYPE, HEADLINE_TYPE, PUBLICATION_TYPE } from '#lib/catalog/presets.js';
import type { DesignDocument, TextBlock } from '#lib/document/types.js';
import { CAPTION_SCALE_MAX, CAPTION_SCALE_MIN, TEXT_SCALE_MAX, TEXT_SCALE_MIN } from '#lib/editor/pinch.js';
import { clamp, fitWrapped, wrapLines, type FittedText, type Measurer } from '#lib/render/measure.js';

export type CardLayout = {
  width: number;
  height: number;
  inset: number;
  mast: FittedText;
  foot: FittedText;
  headLines: string[];
  headSize: number;
  headTracking: number;
  headLine: number;
  headPadTop: number;
  mastH: number;
  headH: number;
  footH: number;
  radius: number;
};

export function blockByRole(doc: DesignDocument, role: TextBlock['role']): TextBlock | undefined {
  return doc.blocks.find((block) => block.role === role);
}

export function cardWidthOf(doc: DesignDocument): number {
  if (doc.kind === 'caption-card') return doc.canvas.width;
  return Math.max(80, Math.round((doc.canvas.width * doc.overlay.widthPercent) / 100));
}

function bounded(value: number | undefined, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  return Math.max(min, Math.min(max, value));
}

/** Scales every card measurement by the same factor so the rectangle does not change shape. */
export function scaleCard(card: CardLayout, scale: number): CardLayout {
  if (!(scale > 0) || scale === 1) return card;
  const n = (value: number) => value * scale;
  const mastH = n(card.mastH);
  const headH = n(card.headH);
  const footH = n(card.footH);
  return {
    ...card,
    width: n(card.width),
    inset: n(card.inset),
    radius: n(card.radius),
    mast: { ...card.mast, size: n(card.mast.size), tracking: n(card.mast.tracking), lineHeight: n(card.mast.lineHeight) },
    foot: { ...card.foot, size: n(card.foot.size), tracking: n(card.foot.tracking), lineHeight: n(card.foot.lineHeight) },
    headSize: n(card.headSize),
    headTracking: n(card.headTracking),
    headLine: n(card.headLine),
    headPadTop: n(card.headPadTop),
    mastH,
    headH,
    footH,
    height: mastH + headH + footH
  };
}

export function cardRoom(doc: DesignDocument): number | null {
  if (doc.canvas.mode !== 'fixed' || !doc.canvas.height) return null;
  const top =
    doc.kind === 'video' && doc.video
      ? Math.max(0, doc.video.captionY * doc.canvas.height - doc.canvas.height * 0.18)
      : (doc.canvas.height * doc.overlay.topPercent) / 100;
  const bottom = Math.round(doc.canvas.width * 0.08);
  return Math.max(48, doc.canvas.height - top - bottom);
}

function composeCard(doc: DesignDocument, measurer: Measurer, mastSize: number, headSize: number, footSize: number): CardLayout {
  const width = cardWidthOf(doc);
  const mastBlock = blockByRole(doc, 'masthead');
  const headBlock = blockByRole(doc, 'headline');
  const footBlock = blockByRole(doc, 'footer');
  const inset = Math.min(Math.max(36, Math.round(width * 0.052)), Math.round(width * 0.11));
  const textWidth = width - inset * 2;
  const showFooter = doc.showFooter !== false;
  const mast = fitWrapped(measurer, mastBlock?.text ?? '', textWidth, {
    weight: mastBlock?.font.weight ?? 700,
    family: fontStack(mastBlock?.font.family),
    size: mastSize,
    min: mastSize,
    trackEm: PUBLICATION_TYPE.trackingEm,
    leading: PUBLICATION_TYPE.leading
  });
  const foot = showFooter
    ? fitWrapped(measurer, footBlock?.text ?? '', textWidth, {
        weight: footBlock?.font.weight ?? 600,
        family: fontStack(footBlock?.font.family),
        size: footSize,
        min: footSize,
        trackEm: FOOTER_TYPE.trackingEm,
        leading: FOOTER_TYPE.leading
      })
    : { lines: [] as string[], size: footSize, tracking: footSize * FOOTER_TYPE.trackingEm, lineHeight: Math.round(footSize * FOOTER_TYPE.leading) };
  const headTracking = HEADLINE_TYPE.trackingEm * headSize;
  const headLeading = HEADLINE_TYPE.leading;
  const headline = headBlock?.text ?? '';
  measurer.setFont(headBlock?.font.weight ?? 700, headSize, fontStack(headBlock?.font.family ?? 'serif'), headTracking);
  const headLines = headline ? wrapLines(measurer, headline, textWidth) : [''];
  const headLine = Math.round(headSize * headLeading);
  const mastPad = Math.round(mast.size * PUBLICATION_TYPE.pad);
  const footPad = Math.round(foot.size * FOOTER_TYPE.pad);
  const headPadTop = Math.round(headSize * HEADLINE_TYPE.padTop);
  const headPadBot = Math.round(headSize * HEADLINE_TYPE.padBot);
  const mastH = Math.max(mast.lines.length, 1) * mast.lineHeight + mastPad * 2;
  const headH = Math.max(headLines.length, 1) * headLine + headPadTop + headPadBot;
  const footH = showFooter ? Math.max(foot.lines.length, 1) * foot.lineHeight + footPad * 2 : 0;
  return {
    width,
    inset,
    mast,
    foot,
    headLines,
    headSize,
    headTracking,
    headLine,
    headPadTop,
    mastH,
    headH,
    footH,
    height: mastH + headH + footH,
    radius: doc.overlay.radius
  };
}

export function measureCard(doc: DesignDocument, measurer: Measurer): CardLayout {
  const width = cardWidthOf(doc);
  const mastBlock = blockByRole(doc, 'masthead');
  const headBlock = blockByRole(doc, 'headline');
  const footBlock = blockByRole(doc, 'footer');
  const publisher = bounded(doc.overlay.publisherScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX);
  const headline = bounded(doc.overlay.headlineScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX);
  const footer = bounded(doc.overlay.footerScale, TEXT_SCALE_MIN, TEXT_SCALE_MAX);
  const mastBase = typeof mastBlock?.font.size === 'number' ? mastBlock.font.size : clamp(Math.round(width * 0.06), 40, 68);
  const headBase = typeof headBlock?.font.size === 'number' ? headBlock.font.size : 48;
  const footBase = typeof footBlock?.font.size === 'number' ? footBlock.font.size : clamp(Math.round(width * 0.018), 15, 20);
  const mastPref = mastBase * publisher;
  const headPref = headBase * headline;
  const footPref = footBase * footer;
  const mastMin = Math.min(mastBlock?.font.min ?? 16, mastBase) * publisher;
  const headMin = Math.min(headBlock?.font.min ?? 20, headBase) * headline;
  const footMin = Math.min(footBlock?.font.min ?? 14, footBase) * footer;
  const at = (scale: number) =>
    composeCard(
      doc,
      measurer,
      Math.round(mastMin + (mastPref - mastMin) * scale),
      Math.round(headMin + (headPref - headMin) * scale),
      Math.round(footMin + (footPref - footMin) * scale)
    );
  const open = at(1);
  const room = cardRoom(doc);
  const caption = bounded(doc.overlay.captionScale, CAPTION_SCALE_MIN, CAPTION_SCALE_MAX);
  if (room === null || open.height <= room) return scaleCard(open, caption);
  const tight = at(0);
  if (tight.height > room) return scaleCard(tight, caption);
  let lo = 0;
  let hi = 1;
  let fitted = tight;
  for (let step = 0; step < 14; step += 1) {
    const mid = (lo + hi) / 2;
    const next = at(mid);
    if (next.height <= room) {
      fitted = next;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return scaleCard(fitted, caption);
}

export function frameSize(doc: DesignDocument, card: CardLayout): { width: number; height: number } {
  if (doc.canvas.mode === 'fixed') {
    return { width: doc.canvas.width, height: doc.canvas.height ?? card.height };
  }
  return { width: card.width, height: card.height };
}
