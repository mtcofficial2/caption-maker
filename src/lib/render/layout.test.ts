import { describe, expect, it } from 'vitest';
import { createCaptionCard } from '#lib/catalog/starters.js';
import { measureCard } from '#lib/render/layout.js';
import { balanceLines, fitWrapped, wrapLines, type Measurer } from '#lib/render/measure.js';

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

  it('shrinks, then ends the last line with an ellipsis', () => {
    const fitted = fitWrapped(new FakeMeasurer(), 'one two three four five six seven eight', 30, {
      weight: 700,
      family: 'sans',
      size: 12,
      min: 12,
      trackEm: 0,
      maxLines: 2,
      leading: 1
    });
    expect(fitted.lines).toHaveLength(2);
    expect(fitted.lines[1]?.endsWith('…')).toBe(true);
  });
});

describe('measureCard', () => {
  it('gives an empty headline one line of height', () => {
    const doc = createCaptionCard();
    const card = measureCard(doc, new FakeMeasurer());
    expect(card.headLines).toEqual(['']);
    expect(card.height).toBe(card.mastH + card.headH + card.footH);
    expect(card.width).toBe(1000);
    expect(card.height).toBeGreaterThan(0);
  });

  it('caps a long headline at 8 lines and marks the cut', () => {
    const doc = createCaptionCard();
    const head = doc.blocks.find((block) => block.role === 'headline');
    if (!head || typeof head.font.size !== 'number') throw new Error('missing headline');
    head.font.size = 200;
    head.text = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ');
    const card = measureCard(doc, new FakeMeasurer());
    expect(card.headLines).toHaveLength(8);
    expect(card.headLines[7]?.endsWith('…')).toBe(true);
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
