import { describe, expect, it } from 'vitest';
import { heightForAspect } from '#lib/catalog/presets.js';
import { createCaptionCard, createPhotoGraphic, createVideo } from '#lib/catalog/starters.js';
import { cardRoom, measureCard } from '#lib/render/layout.js';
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
