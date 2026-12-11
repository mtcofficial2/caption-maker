import { describe, expect, it } from 'vitest';
import { createVideo } from '#lib/catalog/starters.js';
import { validateDesign } from '#lib/document/validate.js';
import { SOCIAL_GLYPHS } from '#lib/video/icons.js';
import { chromeLayout, clampTrim, defaultVideoSettings, exportBitrate, exportFrameSize, formatClock, formatDateChip, headerBottom, placeCaption, readVideoSettings, resolvedDate, snapCaption, SOCIALS, videoOutputSize } from '#lib/video/settings.js';

describe('videoOutputSize', () => {
  it('exports 1080-wide frames with even heights', () => {
    expect(videoOutputSize('9/16')).toEqual({ width: 1080, height: 1920 });
    expect(videoOutputSize('4/5')).toEqual({ width: 1080, height: 1350 });
    expect(videoOutputSize('1/1')).toEqual({ width: 1080, height: 1080 });
    expect(videoOutputSize('nope').height % 2).toBe(0);
  });

  it('offers 720p and never goes past 1080p', () => {
    expect(videoOutputSize('9/16', '720')).toEqual({ width: 720, height: 1280 });
    expect(videoOutputSize('4/5', '720')).toEqual({ width: 720, height: 900 });
    expect(videoOutputSize('1/1', '720')).toEqual({ width: 720, height: 720 });
    expect(Math.max(videoOutputSize('9/16', '1080').width, videoOutputSize('9/16', '1080').height)).toBeLessThanOrEqual(1920);
  });
});

describe('exportFrameSize', () => {
  it('keeps a 360p source at full 1080p so the caption is not drawn small', () => {
    expect(exportFrameSize({ aspect: '9/16', quality: '1080', sourceWidth: 360, sourceHeight: 640, fit: 'cover' })).toEqual({
      width: 1080,
      height: 1920,
      limitedBySource: false
    });
    expect(exportFrameSize({ aspect: '9/16', quality: '1080', sourceWidth: 640, sourceHeight: 360, fit: 'contain' })).toEqual({
      width: 1080,
      height: 1920,
      limitedBySource: false
    });
    expect(exportFrameSize({ aspect: '4/5', quality: '1080', sourceWidth: 360, sourceHeight: 640, fit: 'cover' })).toEqual({
      width: 1080,
      height: 1350,
      limitedBySource: false
    });
    expect(exportFrameSize({ aspect: '1/1', quality: '1080', sourceWidth: 360, sourceHeight: 640, fit: 'cover' })).toEqual({
      width: 1080,
      height: 1080,
      limitedBySource: false
    });
    expect(exportFrameSize({ aspect: '9/16', quality: '1080', sourceWidth: 2160, sourceHeight: 3840, fit: 'cover' })).toEqual({
      width: 1080,
      height: 1920,
      limitedBySource: false
    });
    const optional = exportFrameSize({ aspect: '9/16', quality: '720', sourceWidth: 360, sourceHeight: 640, fit: 'contain' });
    expect(optional).toEqual({ width: 720, height: 1280, limitedBySource: false });
    expect(exportBitrate(1080, 1920)).toBe(10_000_000);
    expect(exportBitrate(1080, 1350)).toBeGreaterThanOrEqual(8_000_000);
    expect(exportBitrate(1080, 1080)).toBeGreaterThanOrEqual(8_000_000);
    expect(exportBitrate(720, 1280)).toBeGreaterThanOrEqual(6_000_000);
    expect(defaultVideoSettings(new Date('2026-12-09T00:00:00Z')).exportQuality).toBe('1080');
  });
});

describe('chromeLayout', () => {
  it('keeps the brand and date inside the safe margin and the frame inset', () => {
    const layout = chromeLayout(1080, 1920);
    expect(layout.brand.x).toBe(layout.margin);
    expect(layout.date.x + layout.date.w).toBe(1080 - layout.margin);
    expect(layout.frame.x).toBeGreaterThan(0);
    expect(layout.frame.x + layout.frame.w).toBeLessThan(1080);
    expect(layout.gradientTop).toBeGreaterThan(1920 / 2);
    expect(layout.frame.gap).toBeGreaterThan(40);
    expect(layout.style).toBe('newsroom');
    expect(layout.frame.stroke).toBe(6);
    expect(layout.brand.h).toBeGreaterThan(1080 * 0.09);
  });
});

describe('formatDateChip', () => {
  it('stacks a calendar date for the badge', () => {
    expect(formatDateChip('2026-12-07')).toEqual({ day: '07', month: 'DEC', year: '2026' });
    expect(formatDateChip('07/12/2026')).toBeNull();
  });
});

describe('clampTrim', () => {
  it('keeps a short selection and caps a long one', () => {
    expect(clampTrim(1, 6, 20)).toEqual({ start: 1, end: 6, limited: false });
    expect(clampTrim(0, 0, 120).limited).toBe(false);
    expect(clampTrim(0, 0, 200).limited).toBe(true);
    expect(clampTrim(0, 0, 200).end).toBe(180);
  });
});

describe('caption placement', () => {
  it('clamps the card inside the frame and snaps to the centre', () => {
    expect(placeCaption(1080, 1920, 400, 300, 0, 0).left).toBe(0);
    expect(placeCaption(1080, 1920, 400, 300, 1, 1).top).toBe(1920 - 300);
    const snapped = snapCaption(0.505, 0.2, 400, 200, 1080, 1920);
    expect(snapped.x).toBeCloseTo(0.5, 2);
    expect(snapped.guides).toContain('cx');
  });

  it('snaps the top of the card just under the logo and date', () => {
    const layout = chromeLayout(1080, 1920);
    const line = headerBottom(1080, 1920);
    expect(line).toBeGreaterThan(layout.date.y + layout.date.h);
    expect(line).toBeGreaterThan(layout.brand.y + layout.brand.h);
    const cardH = 220;
    const near = (line + cardH / 2) / 1920 + 0.004;
    const top = snapCaption(0.5, near, 640, cardH, 1080, 1920);
    expect(top.guides).toContain('top');
    expect(top.y * 1920 - cardH / 2).toBeCloseTo(line, 0);
  });
});

describe('social icons', () => {
  it('includes a drawn glyph for every network, including TikTok and WhatsApp', () => {
    expect(SOCIALS).toEqual(['facebook', 'tiktok', 'instagram', 'x', 'youtube', 'whatsapp']);
    for (const id of SOCIALS) expect(SOCIAL_GLYPHS[id][0]?.d.length).toBeGreaterThan(20);
    expect(SOCIAL_GLYPHS.facebook[0]?.fill).toBe('#0866FF');
    expect(SOCIAL_GLYPHS.instagram[0]?.fill).toBe('#FF0069');
    expect(SOCIAL_GLYPHS.youtube[0]?.fill).toBe('#FF0000');
    expect(SOCIAL_GLYPHS.whatsapp[0]?.fill).toBe('#25D366');
    expect(SOCIAL_GLYPHS.x[0]?.fill).toBe('#000000');
    expect(SOCIAL_GLYPHS.tiktok[0]?.fill).toBe('#000000');
    expect(formatClock(75.2)).toBe('01:15.2');
  });
});

describe('createVideo', () => {
  it('keeps the existing caption card and validates', () => {
    const doc = createVideo();
    expect(doc.blocks.map((block) => block.role)).toEqual(['masthead', 'headline', 'footer', 'tagline']);
    expect(doc.blocks.find((block) => block.role === 'headline')?.text).toBe('');
    expect(doc.canvas.background.type).toBe('video');
    const parsed = validateDesign(JSON.parse(JSON.stringify(doc)));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.doc.video?.showDate).toBe(true);
      expect(parsed.doc.export.format).toBe('mp4');
    }
  });
});

describe('readVideoSettings', () => {
  it('fills defaults and keeps explicit choices', () => {
    const today = new Date('2026-12-09T12:00:00Z');
    expect(readVideoSettings(null, today).date).toBe('2026-12-09');
    const read = readVideoSettings({ brandName: 'North Desk', showDate: false, socials: { x: false }, gradient: 20 }, today);
    expect(read.brandName).toBe('North Desk');
    expect(read.showDate).toBe(false);
    expect(read.socials.x).toBe(false);
    expect(read.socials.instagram).toBe(true);
    expect(read.gradient).toBe(20);
    expect(read.frame).toBe('newsroom');
    expect(read.socials.tiktok).toBe(true);
    expect(read.socials.whatsapp).toBe(true);
    const moved = readVideoSettings({ frame: 'minimal', captionX: 0.2, captionY: 0.3, dateStrip: '#112233' }, today);
    expect(moved.frame).toBe('minimal');
    expect(moved.captionX).toBe(0.2);
    expect(moved.dateStrip).toBe('#112233');
    expect(read.exportQuality).toBe('1080');
    expect(readVideoSettings({ exportQuality: '720' }, today).exportQuality).toBe('720');
    expect(readVideoSettings({ exportQuality: '2160' } as unknown as { exportQuality?: '1080' | '720' }, today).exportQuality).toBe('1080');
  });

  it('uses today when automatic date is on, even if a stale date is stored', () => {
    const today = new Date(2026, 11, 11, 15, 0, 0);
    const automatic = readVideoSettings({ date: '2020-01-02', autoDate: true }, today);
    expect(automatic.autoDate).toBe(true);
    expect(automatic.date).toBe('2020-01-02');
    expect(resolvedDate(automatic, today)).toBe('2026-12-11');
    const legacy = readVideoSettings({ date: '2020-01-02' }, today);
    expect(legacy.autoDate).toBe(true);
    expect(resolvedDate(legacy, today)).toBe('2026-12-11');
    const custom = readVideoSettings({ date: '2024-03-04', autoDate: false }, today);
    expect(resolvedDate(custom, today)).toBe('2024-03-04');
    expect(defaultVideoSettings(today).autoDate).toBe(true);
    expect(resolvedDate(defaultVideoSettings(today), today)).toBe('2026-12-11');
  });
});
