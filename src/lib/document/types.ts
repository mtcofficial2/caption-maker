export const SCHEMA_VERSION = 1;

export type Kind = 'caption-card' | 'photo-graphic' | 'video';
export type FontToken =
  | 'sans'
  | 'serif'
  | 'newsreader'
  | 'fraunces'
  | 'source-serif'
  | 'playfair'
  | 'literata'
  | 'garamond'
  | 'bodoni'
  | 'cormorant'
  | 'lora'
  | 'crimson'
  | 'outfit'
  | 'manrope'
  | 'sora'
  | 'figtree'
  | 'oxygen'
  | 'space'
  | 'archivo'
  | 'oswald'
  | 'syne'
  | 'dm'
  | 'shoulders';
export type Align = 'left' | 'center' | 'right';
export type BlockRole = 'masthead' | 'headline' | 'footer' | 'tagline';
export type Fit = 'cover' | 'contain';

export type TextFont = {
  family: FontToken;
  weight: number;
  size: number | 'auto';
  min: number;
  trackingEm: number;
  leading: number;
  maxLines: number;
};

export type TextBlock = {
  id: string;
  role: BlockRole;
  text: string;
  align: Align;
  color: string;
  fill: string;
  font: TextFont;
};

export type ImageBackground = {
  type: 'image';
  assetId: string | null;
  fit: Fit;
  focus: { x: number; y: number };
  fallback: string;
  scrim: boolean;
};

export type VideoBackground = {
  type: 'video';
  fit: Fit;
  focus: { x: number; y: number };
  fallback: string;
};

export type Background = { type: 'transparent' } | { type: 'solid'; color: string } | ImageBackground | VideoBackground;

export type SocialId = 'facebook' | 'tiktok' | 'instagram' | 'x' | 'youtube' | 'whatsapp';
export type FrameStyle = 'newsroom' | 'minimal';

export type VideoSettings = {
  frame: FrameStyle;
  showBrand: boolean;
  brandName: string;
  showDate: boolean;
  /** When true, the badge uses today's local date instead of `date`. */
  autoDate: boolean;
  date: string;
  dateStrip: string;
  dateInk: string;
  showFrame: boolean;
  gradient: number;
  showBug: boolean;
  footerText: string;
  socials: Record<SocialId, boolean>;
  captionX: number;
  captionY: number;
  trimStart: number;
  trimEnd: number;
  sourceDuration: number;
  /** 1080 is the default and the maximum. 720 is the smaller optional export. */
  exportQuality: '1080' | '720';
  /** Logo image stored with the design, separate from the video file. */
  logoAssetId?: string | null;
};

export type Shadow = { color: string; blur: number; offsetY: number };

export type DesignDocument = {
  schemaVersion: 1;
  id: string;
  name: string;
  kind: Kind;
  starterId: string;
  templateId: string | null;
  createdAt: string;
  updatedAt: string;
  showFooter?: boolean;
  canvas: {
    mode: 'content-height' | 'fixed';
    width: number;
    height: number | null;
    aspectRatio: string | null;
    background: Background;
  };
  overlay: {
    widthPercent: number;
    topPercent: number;
    centerX?: number;
    centerY?: number;
    /** Uniform scale of the whole caption card. 1 is the designed size. */
    captionScale?: number;
    /** Publisher text only. Does not change the card width. */
    publisherScale?: number;
    /** Headline text only. Does not change the card width. */
    headlineScale?: number;
    /** Footer text only. Does not change the card width. */
    footerScale?: number;
    radius: number;
    shadow: Shadow | null;
  };
  export: {
    format: 'png' | 'mp4';
    pixelRatio: number;
    filename: string;
  };
  blocks: TextBlock[];
  video?: VideoSettings;
};

export type UserTemplate = {
  schemaVersion: 1;
  id: string;
  name: string;
  kind: Kind;
  document: DesignDocument;
  createdAt: string;
  updatedAt: string;
};

export type AssetRecord = {
  id: string;
  blob: Blob;
  type: string;
  createdAt: string;
};
