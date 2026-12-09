import { CARD_HEADLINE, CARD_PUBLICATION, FOOTER_TYPE, HEADLINE_TYPE, heightForAspect, PHOTO_HEADLINE, PHOTO_PUBLICATION, PUBLICATION_TYPE } from '#lib/catalog/presets.js';
import { createId, nowIso } from '#lib/document/id.js';
import type { DesignDocument, Kind, TextBlock, UserTemplate } from '#lib/document/types.js';
import { defaultVideoSettings } from '#lib/video/settings.js';

const BRAND = 'CHAMELEON NEWS';
const FOOTER = 'Read the full story on Chameleon News';
const BLUE = '#0750ad';

function textBlock(block: TextBlock): TextBlock {
  return block;
}

function base(kind: Kind, name: string): Pick<DesignDocument, 'schemaVersion' | 'id' | 'name' | 'kind' | 'createdAt' | 'updatedAt'> {
  const stamp = nowIso();
  return {
    schemaVersion: 1,
    id: createId('prj'),
    name,
    kind,
    createdAt: stamp,
    updatedAt: stamp
  };
}

export function createCaptionCard(): DesignDocument {
  return {
    ...base('caption-card', 'Untitled caption'),
    starterId: 'caption-card',
    templateId: 'chameleon-news',
    showFooter: true,
    canvas: {
      mode: 'content-height',
      width: 1000,
      height: null,
      aspectRatio: null,
      background: { type: 'transparent' }
    },
    overlay: { widthPercent: 100, topPercent: 0, radius: 16, shadow: null },
    export: { format: 'png', pixelRatio: 2, filename: 'chameleon-caption.png' },
    blocks: [
      textBlock({
        id: 'mast',
        role: 'masthead',
        text: BRAND,
        align: 'center',
        color: '#ffffff',
        fill: BLUE,
        font: { family: 'sans', weight: 700, size: CARD_PUBLICATION.value, min: 18, trackingEm: PUBLICATION_TYPE.trackingEm, leading: PUBLICATION_TYPE.leading, maxLines: 2 }
      }),
      textBlock({
        id: 'head',
        role: 'headline',
        text: '',
        align: 'left',
        color: '#161310',
        fill: '#ffffff',
        font: { family: 'serif', weight: 700, size: CARD_HEADLINE.value, min: 24, trackingEm: HEADLINE_TYPE.trackingEm, leading: HEADLINE_TYPE.leading, maxLines: 8 }
      }),
      textBlock({
        id: 'foot',
        role: 'footer',
        text: FOOTER,
        align: 'center',
        color: '#ffffff',
        fill: BLUE,
        font: { family: 'sans', weight: 600, size: 'auto', min: 15, trackingEm: FOOTER_TYPE.trackingEm, leading: FOOTER_TYPE.leading, maxLines: 2 }
      })
    ]
  };
}

export function createPhotoGraphic(): DesignDocument {
  return {
    ...base('photo-graphic', 'Untitled graphic'),
    starterId: 'photo-graphic',
    templateId: 'photo-graphic',
    showFooter: true,
    canvas: {
      mode: 'fixed',
      width: 1080,
      height: heightForAspect('9/16'),
      aspectRatio: '9/16',
      background: {
        type: 'image',
        assetId: null,
        fit: 'cover',
        focus: { x: 0.5, y: 0.5 },
        fallback: '#242424',
        scrim: true
      }
    },
    overlay: {
      widthPercent: 82,
      topPercent: 5,
      radius: 20,
      shadow: { color: 'rgba(0,0,0,0.28)', blur: 24, offsetY: 8 }
    },
    export: { format: 'png', pixelRatio: 1, filename: 'chameleon-news-caption.png' },
    blocks: [
      textBlock({
        id: 'mast',
        role: 'masthead',
        text: BRAND,
        align: 'center',
        color: '#ffffff',
        fill: BLUE,
        font: { family: 'sans', weight: 700, size: PHOTO_PUBLICATION.value, min: 22, trackingEm: PUBLICATION_TYPE.trackingEm, leading: PUBLICATION_TYPE.leading, maxLines: 2 }
      }),
      textBlock({
        id: 'head',
        role: 'headline',
        text: '',
        align: 'left',
        color: '#161310',
        fill: '#ffffff',
        font: { family: 'serif', weight: 700, size: PHOTO_HEADLINE.value, min: PHOTO_HEADLINE.min, trackingEm: HEADLINE_TYPE.trackingEm, leading: HEADLINE_TYPE.leading, maxLines: 8 }
      }),
      textBlock({
        id: 'foot',
        role: 'footer',
        text: FOOTER,
        align: 'center',
        color: '#ffffff',
        fill: BLUE,
        font: { family: 'sans', weight: 600, size: 'auto', min: 15, trackingEm: FOOTER_TYPE.trackingEm, leading: FOOTER_TYPE.leading, maxLines: 2 }
      }),
      textBlock({
        id: 'tag',
        role: 'tagline',
        text: 'NEWS-STYLE GRAPHIC • Verify claims before sharing',
        align: 'center',
        color: 'rgba(255,255,255,0.9)',
        fill: 'transparent',
        font: { family: 'sans', weight: 400, size: 'auto', min: 14, trackingEm: 0, leading: 1.2, maxLines: 2 }
      })
    ]
  };
}

export function createVideo(): DesignDocument {
  return {
    ...base('video', 'Untitled video'),
    starterId: 'video',
    templateId: 'video',
    showFooter: true,
    canvas: {
      mode: 'fixed',
      width: 1080,
      height: heightForAspect('9/16'),
      aspectRatio: '9/16',
      background: {
        type: 'video',
        fit: 'cover',
        focus: { x: 0.5, y: 0.5 },
        fallback: '#101216'
      }
    },
    overlay: {
      widthPercent: 86,
      topPercent: 62,
      radius: 18,
      shadow: null
    },
    export: { format: 'mp4', pixelRatio: 1, filename: 'chameleon-video.mp4' },
    video: defaultVideoSettings(),
    blocks: [
      textBlock({
        id: 'mast',
        role: 'masthead',
        text: BRAND,
        align: 'center',
        color: '#ffffff',
        fill: BLUE,
        font: { family: 'sans', weight: 700, size: PHOTO_PUBLICATION.value, min: 22, trackingEm: PUBLICATION_TYPE.trackingEm, leading: PUBLICATION_TYPE.leading, maxLines: 2 }
      }),
      textBlock({
        id: 'head',
        role: 'headline',
        text: '',
        align: 'left',
        color: '#161310',
        fill: '#ffffff',
        font: { family: 'serif', weight: 700, size: PHOTO_HEADLINE.value, min: PHOTO_HEADLINE.min, trackingEm: HEADLINE_TYPE.trackingEm, leading: HEADLINE_TYPE.leading, maxLines: 6 }
      }),
      textBlock({
        id: 'foot',
        role: 'footer',
        text: FOOTER,
        align: 'center',
        color: '#ffffff',
        fill: BLUE,
        font: { family: 'sans', weight: 600, size: 'auto', min: 15, trackingEm: FOOTER_TYPE.trackingEm, leading: FOOTER_TYPE.leading, maxLines: 2 }
      }),
      textBlock({
        id: 'tag',
        role: 'tagline',
        text: '',
        align: 'center',
        color: 'rgba(255,255,255,0.9)',
        fill: 'transparent',
        font: { family: 'sans', weight: 400, size: 'auto', min: 14, trackingEm: 0, leading: 1.2, maxLines: 2 }
      })
    ]
  };
}

export function createDocument(kind: Kind): DesignDocument {
  if (kind === 'photo-graphic') return createPhotoGraphic();
  if (kind === 'video') return createVideo();
  return createCaptionCard();
}

export const STARTERS = [
  {
    id: 'caption-card',
    kind: 'caption-card' as const,
    name: 'Text card',
    detail: 'A transparent headline card for video. Only the card is in the file.'
  },
  {
    id: 'photo-graphic',
    kind: 'photo-graphic' as const,
    name: 'Photo graphic',
    detail: 'A full-frame graphic with a photo behind the caption. An independent layout, not an official news page.'
  },
  {
    id: 'video',
    kind: 'video' as const,
    name: 'Video',
    detail: 'Your caption card on a vertical video. The video stays on this device.'
  }
];

export function projectFromTemplate(template: UserTemplate): DesignDocument {
  const doc = JSON.parse(JSON.stringify(template.document)) as DesignDocument;
  const stamp = nowIso();
  doc.id = createId('prj');
  doc.name = template.name;
  doc.templateId = template.id;
  doc.createdAt = stamp;
  doc.updatedAt = stamp;
  const headline = doc.blocks.find((block) => block.role === 'headline');
  if (headline) headline.text = '';
  if (doc.canvas.background.type === 'image') doc.canvas.background.assetId = null;
  return doc;
}
