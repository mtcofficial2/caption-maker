import { CARD_HEADLINE, CARD_PUBLICATION, HEADLINE_TYPE, heightForAspect, PHOTO_HEADLINE, PHOTO_PUBLICATION, PUBLICATION_TYPE } from '#lib/catalog/presets.js';
import { createDocument } from '#lib/catalog/starters.js';
import { FONT_STACK } from '#lib/catalog/fonts.js';
import { normalizeHex } from '#lib/document/color.js';
import type { DesignDocument, Fit, FontToken, SocialId, TextBlock, VideoSettings } from '#lib/document/types.js';
import { clampCaptionScale, clampScale, clampTextScale } from '#lib/editor/pinch.js';
import { defaultVideoSettings, localDateString } from '#lib/video/settings.js';
import { applyVideoLook } from '#lib/video/template.js';
import { db, storageMessage } from '#lib/persist/db.js';
import { rememberProject } from '#lib/persist/preferences.js';
import { putProject } from '#lib/persist/projects.js';

const HISTORY_LIMIT = 50;

function snap(doc: DesignDocument): DesignDocument {
  return structuredClone($state.snapshot(doc));
}

export function blockText(doc: DesignDocument, role: TextBlock['role']): string {
  return doc.blocks.find((block) => block.role === role)?.text ?? '';
}

export function imageAssetId(doc: DesignDocument): string | null {
  return doc.canvas.background.type === 'image' ? doc.canvas.background.assetId : null;
}

export class EditorSession {
  doc = $state<DesignDocument>(null!);
  notice = $state('');
  saveState = $state<'saved' | 'saving' | 'error'>('saved');
  exportState = $state('');
  bitmap = $state<ImageBitmap | null>(null);
  bitmapFor = $state<string | null>(null);
  canUndo = $state(false);
  canRedo = $state(false);

  private past: DesignDocument[] = [];
  private future: DesignDocument[] = [];
  private lastKey = '';
  private lastAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private saveToken = 0;
  private imageToken = 0;
  private loadedRequest: string | null = null;

  constructor(doc: DesignDocument) {
    const mast = doc.blocks.find((block) => block.role === 'masthead');
    const head = doc.blocks.find((block) => block.role === 'headline');
    let repaired = false;
    if (mast && head) {
      const publication = doc.kind === 'caption-card' ? CARD_PUBLICATION.value : PHOTO_PUBLICATION.value;
      const headline = doc.kind === 'caption-card' ? CARD_HEADLINE.value : PHOTO_HEADLINE.value;
      const headSize = typeof head.font.size === 'number' ? head.font.size : headline;
      const mastSize = mast.font.size;
      const legacyCoupling =
        mast.font.trackingEm === 0.04 &&
        (mast.font.leading === 1.08 || mast.font.leading === 1.05) &&
        (mastSize === 'auto' || (typeof mastSize === 'number' && mastSize < 48));
      if (legacyCoupling) {
        mast.font.size = publication;
        mast.font.trackingEm = PUBLICATION_TYPE.trackingEm;
        mast.font.leading = PUBLICATION_TYPE.leading;
        if (headSize < 42) head.font.size = headline;
        head.font.trackingEm = HEADLINE_TYPE.trackingEm;
        head.font.leading = HEADLINE_TYPE.leading;
        repaired = true;
      }
    }
    this.doc = doc;
    if (repaired) this.scheduleSave();
  }

  headline() {
    return blockText(this.doc, 'headline');
  }

  commit(key: string, mutate: (draft: DesignDocument) => void) {
    const current = snap(this.doc);
    const next = structuredClone(current);
    mutate(next);
    next.updatedAt = new Date().toISOString();
    const now = Date.now();
    const coalesce = key === this.lastKey && now - this.lastAt < 500;
    if (!coalesce) {
      this.past.push(current);
      if (this.past.length > HISTORY_LIMIT) this.past.shift();
      this.future = [];
    }
    this.lastKey = key;
    this.lastAt = now;
    this.doc = next;
    this.canUndo = this.past.length > 0;
    this.canRedo = this.future.length > 0;
    this.scheduleSave();
  }

  undo() {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(snap(this.doc));
    this.doc = prev;
    this.lastKey = '';
    this.canUndo = this.past.length > 0;
    this.canRedo = true;
    this.scheduleSave();
  }

  redo() {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(snap(this.doc));
    this.doc = next;
    this.lastKey = '';
    this.canUndo = true;
    this.canRedo = this.future.length > 0;
    this.scheduleSave();
  }

  setText(role: TextBlock['role'], value: string) {
    this.commit('text:' + role, (draft) => {
      const block = draft.blocks.find((item) => item.role === role);
      if (block) block.text = value;
    });
  }

  setName(value: string) {
    this.commit('name', (draft) => {
      draft.name = value.slice(0, 80);
    });
  }

  setBrandColor(value: string) {
    const hex = normalizeHex(value);
    if (!hex) return;
    this.commit('color', (draft) => {
      for (const block of draft.blocks) {
        if (block.role === 'masthead' || block.role === 'footer') block.fill = hex;
      }
    });
  }

  setShowFooter(visible: boolean) {
    this.commit('footer-visible', (draft) => {
      draft.showFooter = visible;
    });
  }

  adopt(source: DesignDocument) {
    const fresh = structuredClone($state.snapshot(source));
    if (fresh.id !== this.doc.id || fresh.updatedAt <= this.doc.updatedAt) return;
    this.past = [];
    this.future = [];
    this.lastKey = '';
    this.doc = fresh;
    this.canUndo = false;
    this.canRedo = false;
    this.notice = 'Brought in the newer copy from your account.';
  }

  setFamily(role: TextBlock['role'], family: string) {
    if (!Object.prototype.hasOwnProperty.call(FONT_STACK, family)) return;
    this.commit('font:' + role, (draft) => {
      const block = draft.blocks.find((item) => item.role === role);
      if (block) block.font.family = family as FontToken;
    });
  }

  setTextSize(role: 'masthead' | 'headline', value: number) {
    const size = Math.max(8, Math.min(240, Math.round(value)));
    this.commit('size:' + role, (draft) => {
      const block = draft.blocks.find((item) => item.role === role);
      if (block) block.font.size = size;
    });
  }

  setHeadlineSize(value: number) {
    this.setTextSize('headline', value);
  }

  setCardWidth(value: number) {
    this.commit('width', (draft) => {
      draft.canvas.width = value;
    });
  }

  setRadius(value: number) {
    this.commit('radius', (draft) => {
      draft.overlay.radius = value;
    });
  }

  setAspect(aspect: string) {
    this.commit('aspect', (draft) => {
      draft.canvas.aspectRatio = aspect;
      draft.canvas.height = heightForAspect(aspect, draft.canvas.width);
    });
  }

  setWidthPercent(value: number) {
    const next = clampScale(value);
    this.commit('cardWidth', (draft) => {
      draft.overlay.widthPercent = next;
    });
  }

  setCaptionScale(value: number) {
    const next = clampCaptionScale(value);
    this.commit('captionScale', (draft) => {
      draft.overlay.captionScale = next;
    });
  }

  setTextScale(role: 'publisher' | 'headline' | 'footer', value: number) {
    const next = clampTextScale(value);
    const key = role === 'publisher' ? 'publisherScale' : role === 'headline' ? 'headlineScale' : 'footerScale';
    this.commit(key, (draft) => {
      draft.overlay[key] = next;
    });
  }

  resetSizes() {
    this.commit('resetSizes', (draft) => {
      draft.overlay.captionScale = 1;
      draft.overlay.publisherScale = 1;
      draft.overlay.headlineScale = 1;
      draft.overlay.footerScale = 1;
    });
  }

  setCenter(x: number, y: number) {
    const cx = Math.max(0, Math.min(1, x));
    const cy = Math.max(0, Math.min(1, y));
    this.commit('center', (draft) => {
      if (draft.kind === 'video') {
        const video = draft.video ?? defaultVideoSettings();
        draft.video = { ...video, captionX: cx, captionY: cy };
        return;
      }
      draft.overlay.centerX = cx;
      draft.overlay.centerY = cy;
    });
  }

  setTopPercent(value: number) {
    this.commit('cardTop', (draft) => {
      draft.overlay.topPercent = value;
    });
  }

  setFit(fit: Fit) {
    this.commit('fit', (draft) => {
      if (draft.canvas.background.type === 'image' || draft.canvas.background.type === 'video') draft.canvas.background.fit = fit;
    });
  }

  setAutoDate(on: boolean) {
    this.commit('autoDate', (draft) => {
      const video = draft.video ?? defaultVideoSettings();
      draft.video = { ...video, autoDate: on, date: on ? video.date : localDateString() };
    });
  }

  setManualDate(value: string) {
    this.commit('manualDate', (draft) => {
      const video = draft.video ?? defaultVideoSettings();
      draft.video = { ...video, autoDate: false, date: value };
    });
  }

  setVideo<K extends keyof VideoSettings>(key: K, value: VideoSettings[K]) {
    this.commit('video:' + key, (draft) => {
      const video = draft.video ?? defaultVideoSettings();
      draft.video = { ...video, [key]: value };
    });
  }

  setSocial(id: SocialId, on: boolean) {
    this.commit('social:' + id, (draft) => {
      const video = draft.video ?? defaultVideoSettings();
      draft.video = { ...video, socials: { ...video.socials, [id]: on } };
    });
  }

  setCaption(x: number, y: number) {
    this.commit('caption-pos', (draft) => {
      const video = draft.video ?? defaultVideoSettings();
      draft.video = {
        ...video,
        captionX: Math.max(0, Math.min(1, x)),
        captionY: Math.max(0, Math.min(1, y))
      };
    });
  }

  setAsset(id: string | null) {
    this.commit('photo', (draft) => {
      if (draft.canvas.background.type === 'image') draft.canvas.background.assetId = id;
    });
  }

  applyVideoTemplate(source: DesignDocument, templateId: string) {
    this.commit('video-template', (draft) => {
      const next = applyVideoLook(draft, source);
      Object.assign(draft, next);
      draft.templateId = templateId;
    });
  }

  applyDocument(source: DesignDocument, templateId: string) {
    this.commit('template', (draft) => {
      const id = draft.id;
      const createdAt = draft.createdAt;
      const name = draft.name;
      const fresh = $state.snapshot(source);
      const headline = fresh.blocks.find((block) => block.role === 'headline');
      if (headline) headline.text = '';
      if (fresh.canvas.background.type === 'image') fresh.canvas.background.assetId = null;
      Object.assign(draft, fresh);
      draft.id = id;
      draft.createdAt = createdAt;
      draft.name = name;
      draft.templateId = templateId;
    });
  }

  resetTo(source: DesignDocument) {
    this.applyDocument(source, source.templateId ?? source.starterId);
    this.notice = 'Restored the template. The headline is empty.';
  }

  replaceWithFile(source: DesignDocument) {
    this.commit('import', (draft) => {
      const id = draft.id;
      const createdAt = draft.createdAt;
      const fresh = $state.snapshot(source);
      Object.assign(draft, fresh);
      draft.id = id;
      draft.createdAt = createdAt;
    });
    this.notice = 'Design file opened.';
  }

  async loadImage(id: string | null) {
    if (id === this.loadedRequest) return;
    this.loadedRequest = id;
    const token = ++this.imageToken;
    if (this.bitmap) this.bitmap.close();
    this.bitmap = null;
    this.bitmapFor = null;
    if (!id) return;
    try {
      const record = await db.assets.get(id);
      if (token !== this.imageToken) return;
      if (!record) {
        this.notice = 'The photo saved with this design is missing on this device.';
        return;
      }
      const bitmap = await createImageBitmap(record.blob);
      if (token !== this.imageToken) {
        bitmap.close();
        return;
      }
      this.bitmap = bitmap;
      this.bitmapFor = id;
    } catch {
      if (token === this.imageToken) this.notice = 'The photo could not be opened.';
    }
  }

  scheduleSave() {
    this.saveState = 'saving';
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      void this.persist();
    }, 400);
  }

  async flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.persist();
  }

  private async persist() {
    const token = ++this.saveToken;
    const copy = snap(this.doc);
    try {
      await putProject(copy);
      if (token !== this.saveToken) return;
      this.saveState = 'saved';
      rememberProject(copy.id);
    } catch (error) {
      if (token !== this.saveToken) return;
      this.saveState = 'error';
      this.notice = storageMessage(error);
    }
  }
}

export function starterFor(doc: DesignDocument): DesignDocument {
  return createDocument(doc.kind);
}
