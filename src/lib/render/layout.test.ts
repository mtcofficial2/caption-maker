import { describe, expect, it } from 'vitest';
import { heightForAspect } from '#lib/catalog/presets.js';
import { createCaptionCard, createPhotoGraphic, createVideo } from '#lib/catalog/starters.js';
import { validateDesign } from '#lib/document/validate.js';
import { cardRoom, measureCard, scaleCard } from '#lib/render/layout.js';
import { balanceLines, fitWrapped, wrapLines, type Measurer } from '#lib/render/measure.js';

const PUBLISHER = 'NKUSOMESA OKUKOLA EMITWALO ETANO DAILY NE SMART PHONE YO';

class FakeMeasurer implements Measurer {
  size = 10;

  setFont(_weight: number, size: number, _family?: string, _tracking?: number): void {
    this.size = size;
  }

  widthOf(text: string): number {
    return text.length * this.size * 0.5;
  }
}

describe('wrapLines', () => {
  const measurer = new FakeMeasurer();

  it('keeps an empty paragraph as a blank line', () => {
    measurer.setFont(400, 10, 'sans', 0);
    expect(wrapLines(measurer, '', 100)).toEqual(['']);
    expect(wrapLines(measurer, 'one\n\ntwo', 100)).toEqual(['one', '', 'two']);
  });

  it('breaks a token that is wider than the line', () => {
    measurer.setFont(400, 10, 'sans', 0);
    const lines = wrapLines(measurer, 'ABCDEFGHIJKL', 20);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('')).toBe('ABCDEFGHIJKL');
  });

  it('moves a short last word back onto the previous line', () => {
    measurer.setFont(400, 10, 'sans', 0);
    const balanced = balanceLines(measurer, ['alpha beta gamma', 'z'], 200);
    expect(balanced).toEqual(['alpha beta', 'gamma z']);
  });
});

describe('fitWrapped', () => {
  it('returns no lines for empty copy and still reports the starting size', () => {
    const fitted = fitWrapped(new FakeMeasurer(), '   ', 120, {
      weight: 700,
      family: 'sans',
      size: 24,
      min: 16,
      trackEm: 0,
      maxLines: 2,
      leading: 1.12
    });
    expect(fitted.lines).toEqual([]);
    expect(fitted.size).toBe(24);
  });

  it('shrinks toward the minimum and still keeps every word', () => {
    const fitted = fitWrapped(new FakeMeasurer(), 'one two three four five six seven eight', 80, {
      weight: 700,
      family: 'sans',
      size: 16,
      min: 8,
      trackEm: 0,
      maxLines: 3,
      leading: 1
    });
    expect(fitted.size).toBeLessThan(16);
    expect(fitted.lines.length).toBeLessThanOrEqual(3);
    expect(fitted.lines.join(' ')).toBe('one two three four five six seven eight');
    expect(fitted.lines.join('')).not.toContain('…');
  });

  it('wraps past the old line cap instead of cutting a word', () => {
    const fitted = fitWrapped(new FakeMeasurer(), 'one two three four five six seven eight', 30, {
      weight: 700,
      family: 'sans',
      size: 12,
      min: 12,
      trackEm: 0,
      maxLines: 2,
      leading: 1
    });
    expect(fitted.lines.length).toBeGreaterThan(2);
    expect(fitted.lines.join(' ')).toBe('one two three four five six seven eight');
    expect(fitted.lines.join('')).not.toContain('…');
  });
});

describe('measureCard', () => {
  it('gives an empty headline one line of height', () => {
    const doc = createCaptionCard();
    const card = measureCard(doc, new FakeMeasurer());
    expect(card.headLines).toEqual(['']);
    expect(card.headH).toBeGreaterThan(0);
    expect(card.height).toBe(card.mastH + card.headH + card.footH);
    expect(card.width).toBe(1000);
  });

  it('keeps every word of a long headline', () => {
    const doc = createCaptionCard();
    const head = doc.blocks.find((block) => block.role === 'headline');
    if (!head || typeof head.font.size !== 'number') throw new Error('missing headline');
    head.font.size = 200;
    head.font.maxLines = 8;
    const copy = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    head.text = copy;
    const card = measureCard(doc, new FakeMeasurer());
    expect(card.headLines.length).toBeGreaterThan(8);
    expect(card.headLines.join(' ')).toBe(copy);
    expect(card.headLines.join('')).not.toContain('…');
  });

  it('shows the full publisher on a caption card and on a tight 4:5 video', () => {
    const cardDoc = createCaptionCard();
    const cardMast = cardDoc.blocks.find((block) => block.role === 'masthead');
    if (!cardMast || typeof cardMast.font.size !== 'number') throw new Error('missing publisher');
    cardMast.text = PUBLISHER;
    cardMast.font.size = 120;
    cardMast.font.maxLines = 2;
    const grown = measureCard(cardDoc, new FakeMeasurer());
    expect(grown.mast.lines.length).toBeGreaterThan(2);
    expect(grown.mast.lines.join(' ')).toBe(PUBLISHER);
    expect(grown.mast.size).toBe(cardMast.font.size);

    const video = createVideo();
    video.canvas.aspectRatio = '4/5';
    video.canvas.height = heightForAspect('4/5');
    const mast = video.blocks.find((block) => block.role === 'masthead');
    const head = video.blocks.find((block) => block.role === 'headline');
    const foot = video.blocks.find((block) => block.role === 'footer');
    if (!mast || !head || !foot || typeof mast.font.size !== 'number') throw new Error('missing video text');
    mast.text = PUBLISHER;
    mast.font.maxLines = 2;
    head.text = 'Markets open higher after a quiet night in the city';
    head.font.maxLines = 6;
    foot.text = 'Read the full story on Chameleon News and follow the desk for the next dispatch';
    foot.font.maxLines = 2;
    const card = measureCard(video, new FakeMeasurer());
    const room = cardRoom(video);
    expect(card.mast.lines.join(' ')).toBe(PUBLISHER);
    expect(card.headLines.join(' ')).toBe(head.text);
    expect(card.foot.lines.join(' ')).toBe(foot.text);
    expect([card.mast.lines, card.headLines, card.foot.lines].flat().join('')).not.toContain('…');
    expect(room).not.toBeNull();
    expect(card.height).toBeLessThanOrEqual(room ?? 0);
    expect(card.mast.size).toBeGreaterThanOrEqual(mast.font.min);
  });

  it('keeps a long publisher on a photo graphic without cutting it', () => {
    const doc = createPhotoGraphic();
    doc.canvas.aspectRatio = '4/5';
    doc.canvas.height = heightForAspect('4/5');
    doc.overlay.topPercent = 62;
    const mast = doc.blocks.find((block) => block.role === 'masthead');
    if (!mast) throw new Error('missing publisher');
    mast.text = PUBLISHER;
    mast.font.maxLines = 2;
    const card = measureCard(doc, new FakeMeasurer());
    expect(card.mast.lines.join(' ')).toBe(PUBLISHER);
    expect(card.mast.lines.join('')).not.toContain('…');
    expect(card.headH).toBeGreaterThan(0);
    expect(card.height).toBeLessThanOrEqual(cardRoom(doc) ?? 0);
  });

  it('sizes the publication and the headline separately', () => {
    const doc = createCaptionCard();
    const mast = doc.blocks.find((block) => block.role === 'masthead');
    const head = doc.blocks.find((block) => block.role === 'headline');
    if (!mast || !head) throw new Error('missing text');
    mast.font.size = 60;
    head.font.size = 48;
    const card = measureCard(doc, new FakeMeasurer());
    expect(card.mast.size).toBe(60);
    expect(card.headSize).toBe(48);
    expect(card.headSize).toBeGreaterThan(card.foot.size);
  });

  it('pinches the whole card down and keeps the same rectangle', () => {
    const doc = createCaptionCard();
    const base = measureCard(doc, new FakeMeasurer());
    doc.overlay.captionScale = 0.7;
    const small = measureCard(doc, new FakeMeasurer());
    expect(small.width).toBeCloseTo(base.width * 0.7, 5);
    expect(small.height).toBeCloseTo(base.height * 0.7, 5);
    expect(small.width / small.height).toBeCloseTo(base.width / base.height, 5);
    expect(small.mast.size).toBeCloseTo(base.mast.size * 0.7, 5);
    expect(small.headSize).toBeCloseTo(base.headSize * 0.7, 5);
    expect(small.foot.size).toBeCloseTo(base.foot.size * 0.7, 5);
    expect(small.radius).toBeCloseTo(base.radius * 0.7, 5);
    expect(small.mast.lineHeight).toBeCloseTo(base.mast.lineHeight * 0.7, 5);
    expect(small.mast.lines).toEqual(base.mast.lines);
    expect(small.headLines).toEqual(base.headLines);
  });

  it('grows the whole card when the pinch opens', () => {
    const doc = createCaptionCard();
    const base = measureCard(doc, new FakeMeasurer());
    const grown = scaleCard(base, 1.25);
    expect(grown.width / grown.height).toBeCloseTo(base.width / base.height, 5);
    expect(grown.width).toBeCloseTo(base.width * 1.25, 5);
    expect(grown.headSize).toBeGreaterThan(base.headSize);
  });

  it('shrinks publisher, headline, and footer text independently of the card width', () => {
    const doc = createCaptionCard();
    const base = measureCard(doc, new FakeMeasurer());
    doc.overlay.publisherScale = 0.5;
    const publisher = measureCard(doc, new FakeMeasurer());
    expect(publisher.width).toBe(base.width);
    expect(publisher.mast.size).toBeCloseTo(base.mast.size * 0.5, 5);
    expect(publisher.mast.lineHeight).toBeLessThan(base.mast.lineHeight);
    expect(publisher.headSize).toBe(base.headSize);
    expect(publisher.foot.size).toBe(base.foot.size);
    expect(publisher.mast.lines.join(' ')).toBe(base.mast.lines.join(' '));

    doc.overlay.publisherScale = 1;
    doc.overlay.headlineScale = 1.3;
    const headline = measureCard(doc, new FakeMeasurer());
    expect(headline.width).toBe(base.width);
    expect(headline.headSize).toBe(Math.round(base.headSize * 1.3));
    expect(headline.headLine).toBeGreaterThan(base.headLine);
    expect(headline.mast.size).toBe(base.mast.size);
    expect(headline.headLines).toEqual(['']);
    expect(headline.headH).toBeGreaterThan(0);

    doc.overlay.headlineScale = 1;
    doc.overlay.footerScale = 0.5;
    const footer = measureCard(doc, new FakeMeasurer());
    expect(footer.width).toBe(base.width);
    expect(footer.foot.size).toBeCloseTo(base.foot.size * 0.5, 5);
    expect(footer.foot.lineHeight).toBeLessThan(base.foot.lineHeight);
    expect(footer.headSize).toBe(base.headSize);
    expect(footer.mast.size).toBe(base.mast.size);
  });

  it('keeps the scales when a design is saved and opened again', () => {
    const doc = createCaptionCard();
    doc.overlay.captionScale = 0.7;
    doc.overlay.publisherScale = 0.8;
    doc.overlay.headlineScale = 1.1;
    doc.overlay.footerScale = 2;
    const parsed = validateDesign(JSON.parse(JSON.stringify(doc)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.doc.overlay.captionScale).toBe(0.7);
    expect(parsed.doc.overlay.publisherScale).toBe(0.8);
    expect(parsed.doc.overlay.headlineScale).toBe(1.1);
    expect(parsed.doc.overlay.footerScale).toBe(1.3);
    const card = measureCard(parsed.doc, new FakeMeasurer());
    const sections = structuredClone(parsed.doc);
    sections.overlay.captionScale = 1;
    const unscaled = measureCard(sections, new FakeMeasurer());
    expect(card.width).toBeCloseTo(unscaled.width * 0.7, 5);
    expect(card.height).toBeCloseTo(unscaled.height * 0.7, 5);
    expect(card.width / card.height).toBeCloseTo(unscaled.width / unscaled.height, 5);
    expect(card.mast.size).toBeCloseTo(unscaled.mast.size * 0.7, 5);
    expect(unscaled.width).toBe(1000);
    expect(unscaled.mast.size).toBeLessThan(measureCard(createCaptionCard(), new FakeMeasurer()).mast.size);
  });

  it('drops the footer band when the footer is hidden', () => {
    const doc = createCaptionCard();
    const shown = measureCard(doc, new FakeMeasurer());
    doc.showFooter = false;
    const hidden = measureCard(doc, new FakeMeasurer());
    expect(hidden.footH).toBe(0);
    expect(hidden.foot.lines).toEqual([]);
    expect(hidden.height).toBe(hidden.mastH + hidden.headH);
    expect(hidden.height).toBeLessThan(shown.height);
  });
});
