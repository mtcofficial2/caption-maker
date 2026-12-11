import { describe, expect, it } from 'vitest';
import { createVideo } from '#lib/catalog/starters.js';
import {
  applyVideoLook,
  captureVideoTemplate,
  projectFromVideoTemplate,
  upsertVideoTemplate,
  withRenamedTemplate,
  withoutTemplate
} from '#lib/video/template.js';

function editedVideo() {
  const doc = createVideo();
  doc.id = 'edit-1';
  doc.name = 'Council desk';
  const mast = doc.blocks.find((block) => block.role === 'masthead');
  const head = doc.blocks.find((block) => block.role === 'headline');
  const foot = doc.blocks.find((block) => block.role === 'footer');
  if (!mast || !head || !foot || !doc.video) throw new Error('missing video text');
  mast.text = 'CITY DESK';
  head.text = 'Waterfront plan approved';
  foot.text = 'Follow the desk';
  doc.video.frame = 'minimal';
  doc.video.brandName = 'City Desk';
  doc.video.footerText = 'City Desk';
  doc.video.socials.tiktok = false;
  doc.video.captionX = 0.42;
  doc.video.captionY = 0.63;
  doc.video.autoDate = true;
  doc.video.date = '2020-01-02';
  doc.video.trimStart = 3;
  doc.video.trimEnd = 9;
  doc.video.sourceDuration = 20;
  doc.video.logoAssetId = 'ast_logo';
  doc.canvas.aspectRatio = '4/5';
  doc.canvas.background = { type: 'video', fit: 'contain', focus: { x: 0.2, y: 0.8 }, fallback: '#101216' };
  doc.overlay.captionScale = 0.7;
  doc.overlay.publisherScale = 0.8;
  doc.overlay.headlineScale = 1.2;
  doc.overlay.footerScale = 0.6;
  return doc;
}

describe('video templates', () => {
  it('saves the look without the video file or its trim', () => {
    const saved = captureVideoTemplate(editedVideo(), { includeHeadline: false });
    expect(saved.video?.trimStart).toBe(0);
    expect(saved.video?.trimEnd).toBe(0);
    expect(saved.video?.sourceDuration).toBe(0);
    expect(saved.blocks.find((block) => block.role === 'headline')?.text).toBe('');
    expect(saved.blocks.find((block) => block.role === 'masthead')?.text).toBe('CITY DESK');
    expect(saved.blocks.find((block) => block.role === 'footer')?.text).toBe('Follow the desk');
    expect(saved.video?.frame).toBe('minimal');
    expect(saved.video?.socials.tiktok).toBe(false);
    expect(saved.video?.captionX).toBe(0.42);
    expect(saved.video?.logoAssetId).toBe('ast_logo');
    expect(saved.video?.autoDate).toBe(true);
    expect(saved.canvas.aspectRatio).toBe('4/5');
    expect(saved.canvas.background.type === 'video' && saved.canvas.background.fallback).toBe('#101216');
    expect(saved.overlay.captionScale).toBe(0.7);
    expect(saved.overlay.publisherScale).toBe(0.8);
    expect(saved.overlay.headlineScale).toBe(1.2);
    expect(saved.overlay.footerScale).toBe(0.6);
    expect(saved).not.toHaveProperty('blob');
  });

  it('keeps the headline only when that option is on', () => {
    const saved = captureVideoTemplate(editedVideo(), { includeHeadline: true });
    expect(saved.blocks.find((block) => block.role === 'headline')?.text).toBe('Waterfront plan approved');
  });

  it('applies the look to another video and leaves that video and trim alone', () => {
    const target = createVideo();
    target.id = 'other-video';
    target.name = 'Night market';
    target.export.filename = 'night-market.mp4';
    if (!target.video) throw new Error('missing video');
    target.video.trimStart = 1.25;
    target.video.trimEnd = 4.5;
    target.video.sourceDuration = 12;
    const headline = target.blocks.find((block) => block.role === 'headline');
    if (!headline) throw new Error('missing headline');
    headline.text = 'Keep this headline';
    const look = captureVideoTemplate(editedVideo(), { includeHeadline: false });
    const applied = applyVideoLook(target, look);
    expect(applied.id).toBe('other-video');
    expect(applied.name).toBe('Night market');
    expect(applied.export.filename).toBe('night-market.mp4');
    expect(applied.video?.trimStart).toBe(1.25);
    expect(applied.video?.trimEnd).toBe(4.5);
    expect(applied.video?.sourceDuration).toBe(12);
    expect(applied.blocks.find((block) => block.role === 'headline')?.text).toBe('Keep this headline');
    expect(applied.video?.frame).toBe('minimal');
    expect(applied.video?.captionX).toBe(0.42);
    expect(applied.video?.captionY).toBe(0.63);
    expect(applied.video?.logoAssetId).toBe('ast_logo');
    expect(applied.video?.autoDate).toBe(true);
    expect(applied.overlay.captionScale).toBe(0.7);
    expect(applied.overlay.publisherScale).toBe(0.8);
    expect(applied.overlay.headlineScale).toBe(1.2);
    expect(applied.overlay.footerScale).toBe(0.6);
    expect(applied.blocks.find((block) => block.role === 'masthead')?.text).toBe('CITY DESK');
    expect(applied.canvas.aspectRatio).toBe('4/5');
  });

  it('uses the saved headline when the template includes one', () => {
    const target = createVideo();
    const headline = target.blocks.find((block) => block.role === 'headline');
    if (!headline) throw new Error('missing headline');
    headline.text = 'Old line';
    const look = captureVideoTemplate(editedVideo(), { includeHeadline: true });
    const applied = applyVideoLook(target, look);
    expect(applied.blocks.find((block) => block.role === 'headline')?.text).toBe('Waterfront plan approved');
  });

  it('saves, renames, and deletes a template record', () => {
    const look = captureVideoTemplate(editedVideo(), { includeHeadline: false });
    const saved = upsertVideoTemplate([], look, 'Council desk', '2026-12-11T00:00:00.000Z', 'tpl_1');
    expect(saved.id).toBe('tpl_1');
    expect(saved.kind).toBe('video');
    expect(saved.document.video?.trimStart).toBe(0);
    const again = upsertVideoTemplate([saved], look, 'council desk', '2026-12-11T01:00:00.000Z', 'tpl_2');
    expect(again.id).toBe('tpl_1');
    expect(again.updatedAt).toBe('2026-12-11T01:00:00.000Z');
    const renamed = withRenamedTemplate(again, '  Night desk  ', '2026-12-11T02:00:00.000Z');
    expect(renamed.name).toBe('Night desk');
    expect(renamed.document.name).toBe('Night desk');
    const removed = withoutTemplate([renamed, { ...saved, id: 'tpl_other' }], renamed.id);
    expect(removed.map((item) => item.id)).toEqual(['tpl_other']);
    const fresh = projectFromVideoTemplate(renamed, '2026-12-11T03:00:00.000Z', 'prj_new');
    expect(fresh.id).toBe('prj_new');
    expect(fresh.templateId).toBe(renamed.id);
    expect(fresh.video?.trimStart).toBe(0);
    expect(fresh.video?.frame).toBe('minimal');
    expect(fresh).not.toHaveProperty('blob');
  });
});
