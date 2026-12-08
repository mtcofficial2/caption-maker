import { fontStack } from '#lib/catalog/fonts.js';
import { FOOTER_TYPE, HEADLINE_TYPE, PUBLICATION_TYPE } from '#lib/catalog/presets.js';
import type { DesignDocument, TextBlock } from '#lib/document/types.js';
import { clamp, fitWrapped, limitLines, wrapLines, type FittedText, type Measurer } from '#lib/render/measure.js';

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

export function measureCard(doc: DesignDocument, measurer: Measurer): CardLayout {
  const width = cardWidthOf(doc);
  const mastBlock = blockByRole(doc, 'masthead');
  const headBlock = blockByRole(doc, 'headline');
  const footBlock = blockByRole(doc, 'footer');
  const inset = Math.min(Math.max(36, Math.round(width * 0.052)), Math.round(width * 0.11));
  const textWidth = width - inset * 2;
  const mastSize = typeof mastBlock?.font.size === 'number' ? mastBlock.font.size : clamp(Math.round(width * 0.06), 40, 68);
  const headSize = typeof headBlock?.font.size === 'number' ? headBlock.font.size : 48;
  const footSize = typeof footBlock?.font.size === 'number' ? footBlock.font.size : clamp(Math.round(width * 0.018), 15, 20);
  const showFooter = doc.showFooter !== false;
  const mast = fitWrapped(measurer, mastBlock?.text ?? '', textWidth, {
    weight: mastBlock?.font.weight ?? 700,
    family: fontStack(mastBlock?.font.family),
    size: mastSize,
    min: mastSize,
    trackEm: PUBLICATION_TYPE.trackingEm,
    maxLines: mastBlock?.font.maxLines ?? 2,
    leading: PUBLICATION_TYPE.leading
  });
  const foot = showFooter
    ? fitWrapped(measurer, footBlock?.text ?? '', textWidth, {
        weight: footBlock?.font.weight ?? 600,
        family: fontStack(footBlock?.font.family),
        size: footBlock?.font.size === 'auto' || footBlock?.font.size === undefined ? footSize : footBlock.font.size,
        min: Math.min(footBlock?.font.min ?? 14, footSize),
        trackEm: FOOTER_TYPE.trackingEm,
        maxLines: footBlock?.font.maxLines ?? 2,
        leading: FOOTER_TYPE.leading
      })
    : { lines: [] as string[], size: footSize, tracking: footSize * FOOTER_TYPE.trackingEm, lineHeight: Math.round(footSize * FOOTER_TYPE.leading) };
  const headTracking = HEADLINE_TYPE.trackingEm * headSize;
  const headLeading = HEADLINE_TYPE.leading;
  measurer.setFont(
    headBlock?.font.weight ?? 700,
    headSize,
    fontStack(headBlock?.font.family ?? 'serif'),
    headTracking
  );
  const headline = headBlock?.text ?? '';
  let headLines = headline ? wrapLines(measurer, headline, textWidth) : [''];
  const maxLines = headBlock?.font.maxLines ?? 8;
  if (headLines.length > maxLines) headLines = limitLines(measurer, headLines, maxLines, textWidth);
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

export function frameSize(doc: DesignDocument, card: CardLayout): { width: number; height: number } {
  if (doc.canvas.mode === 'fixed') {
    return { width: doc.canvas.width, height: doc.canvas.height ?? card.height };
  }
  return { width: card.width, height: card.height };
}
