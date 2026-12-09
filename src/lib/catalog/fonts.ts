import type { DesignDocument, FontToken } from '#lib/document/types.js';

export type FontChoice = {
  id: FontToken;
  name: string;
  group: 'System' | 'Serif' | 'Sans';
  css: string;
};

export const FONTS: readonly FontChoice[] = [
  { id: 'sans', name: 'Segoe UI', group: 'System', css: '"Segoe UI", system-ui, sans-serif' },
  { id: 'serif', name: 'Georgia', group: 'System', css: 'Georgia, "Palatino Linotype", "Times New Roman", serif' },
  { id: 'newsreader', name: 'Newsreader', group: 'Serif', css: '"Newsreader", Georgia, serif' },
  { id: 'fraunces', name: 'Fraunces', group: 'Serif', css: '"Fraunces", Georgia, serif' },
  { id: 'source-serif', name: 'Source Serif', group: 'Serif', css: '"Source Serif 4", Georgia, serif' },
  { id: 'playfair', name: 'Playfair Display', group: 'Serif', css: '"Playfair Display", Georgia, serif' },
  { id: 'literata', name: 'Literata', group: 'Serif', css: '"Literata", Georgia, serif' },
  { id: 'garamond', name: 'EB Garamond', group: 'Serif', css: '"EB Garamond", Georgia, serif' },
  { id: 'bodoni', name: 'Bodoni Moda', group: 'Serif', css: '"Bodoni Moda", Georgia, serif' },
  { id: 'cormorant', name: 'Cormorant', group: 'Serif', css: '"Cormorant", Georgia, serif' },
  { id: 'lora', name: 'Lora', group: 'Serif', css: '"Lora", Georgia, serif' },
  { id: 'crimson', name: 'Crimson Pro', group: 'Serif', css: '"Crimson Pro", Georgia, serif' },
  { id: 'outfit', name: 'Outfit', group: 'Sans', css: '"Outfit", "Segoe UI", sans-serif' },
  { id: 'manrope', name: 'Manrope', group: 'Sans', css: '"Manrope", "Segoe UI", sans-serif' },
  { id: 'sora', name: 'Sora', group: 'Sans', css: '"Sora", "Segoe UI", sans-serif' },
  { id: 'figtree', name: 'Figtree', group: 'Sans', css: '"Figtree", "Segoe UI", sans-serif' },
  { id: 'oxygen', name: 'Oxygen', group: 'Sans', css: '"Oxygen", "Segoe UI", sans-serif' },
  { id: 'space', name: 'Space Grotesk', group: 'Sans', css: '"Space Grotesk", "Segoe UI", sans-serif' },
  { id: 'archivo', name: 'Archivo', group: 'Sans', css: '"Archivo", "Segoe UI", sans-serif' },
  { id: 'oswald', name: 'Oswald', group: 'Sans', css: '"Oswald", "Segoe UI", sans-serif' },
  { id: 'syne', name: 'Syne', group: 'Sans', css: '"Syne", "Segoe UI", sans-serif' },
  { id: 'dm', name: 'DM Sans', group: 'Sans', css: '"DM Sans", "Segoe UI", sans-serif' },
  { id: 'shoulders', name: 'Big Shoulders', group: 'Sans', css: '"Big Shoulders Display", "Segoe UI", sans-serif' }
];

export const FONT_GROUPS = ['System', 'Serif', 'Sans'] as const;

export const FONT_STACK: Record<FontToken, string> = Object.fromEntries(FONTS.map((font) => [font.id, font.css])) as Record<FontToken, string>;

export function fontStack(id: string | undefined): string {
  if (id && Object.prototype.hasOwnProperty.call(FONT_STACK, id)) return FONT_STACK[id as FontToken];
  return FONT_STACK.sans;
}

export async function ensureFonts(doc: DesignDocument): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  const faces = new Set(doc.blocks.map((block) => `${block.font.weight} 32px ${fontStack(block.font.family)}`));
  await Promise.all([...faces].map((face) => document.fonts.load(face).catch(() => undefined)));
  await document.fonts.ready;
}

/** Caption text plus the Figtree and Oxygen faces drawn on the video frame. */
export async function ensureVideoFonts(doc: DesignDocument): Promise<void> {
  await ensureFonts(doc);
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  await Promise.all(
    ['700 48px Figtree, sans-serif', '400 32px Oxygen, sans-serif', '700 48px Oxygen, sans-serif'].map((face) =>
      document.fonts.load(face).catch(() => undefined)
    )
  );
}
