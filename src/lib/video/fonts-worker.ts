import type { DesignDocument } from '#lib/document/types.js';

type FaceFile = { family: string; weight: string; url: URL };

const FILES: Record<string, FaceFile[]> = {
  newsreader: [{ family: 'Newsreader', weight: '100 900', url: new URL('../../fonts/newsreader.woff2', import.meta.url) }],
  fraunces: [{ family: 'Fraunces', weight: '100 900', url: new URL('../../fonts/fraunces.woff2', import.meta.url) }],
  'source-serif': [{ family: 'Source Serif 4', weight: '100 900', url: new URL('../../fonts/source-serif.woff2', import.meta.url) }],
  playfair: [{ family: 'Playfair Display', weight: '100 900', url: new URL('../../fonts/playfair.woff2', import.meta.url) }],
  literata: [{ family: 'Literata', weight: '100 900', url: new URL('../../fonts/literata.woff2', import.meta.url) }],
  garamond: [{ family: 'EB Garamond', weight: '100 900', url: new URL('../../fonts/garamond.woff2', import.meta.url) }],
  bodoni: [{ family: 'Bodoni Moda', weight: '100 900', url: new URL('../../fonts/bodoni.woff2', import.meta.url) }],
  cormorant: [{ family: 'Cormorant', weight: '100 900', url: new URL('../../fonts/cormorant.woff2', import.meta.url) }],
  lora: [{ family: 'Lora', weight: '100 900', url: new URL('../../fonts/lora.woff2', import.meta.url) }],
  crimson: [{ family: 'Crimson Pro', weight: '100 900', url: new URL('../../fonts/crimson.woff2', import.meta.url) }],
  outfit: [{ family: 'Outfit', weight: '100 900', url: new URL('../../fonts/outfit.woff2', import.meta.url) }],
  manrope: [{ family: 'Manrope', weight: '100 900', url: new URL('../../fonts/manrope.woff2', import.meta.url) }],
  sora: [{ family: 'Sora', weight: '100 900', url: new URL('../../fonts/sora.woff2', import.meta.url) }],
  figtree: [{ family: 'Figtree', weight: '100 900', url: new URL('../../fonts/figtree.woff2', import.meta.url) }],
  oxygen: [
    { family: 'Oxygen', weight: '300', url: new URL('../../fonts/oxygen-300.woff2', import.meta.url) },
    { family: 'Oxygen', weight: '400', url: new URL('../../fonts/oxygen-400.woff2', import.meta.url) },
    { family: 'Oxygen', weight: '700', url: new URL('../../fonts/oxygen-700.woff2', import.meta.url) }
  ],
  space: [{ family: 'Space Grotesk', weight: '100 900', url: new URL('../../fonts/space.woff2', import.meta.url) }],
  archivo: [{ family: 'Archivo', weight: '100 900', url: new URL('../../fonts/archivo.woff2', import.meta.url) }],
  oswald: [{ family: 'Oswald', weight: '100 900', url: new URL('../../fonts/oswald.woff2', import.meta.url) }],
  syne: [{ family: 'Syne', weight: '100 900', url: new URL('../../fonts/syne.woff2', import.meta.url) }],
  dm: [{ family: 'DM Sans', weight: '100 900', url: new URL('../../fonts/dm.woff2', import.meta.url) }],
  shoulders: [{ family: 'Big Shoulders Display', weight: '100 900', url: new URL('../../fonts/shoulders.woff2', import.meta.url) }]
};

export async function loadWorkerFonts(doc: DesignDocument): Promise<void> {
  const fonts = (self as unknown as { fonts?: FontFaceSet }).fonts;
  if (!fonts || typeof FontFace === 'undefined') return;
  const tokens = new Set<string>(['figtree', 'oxygen']);
  for (const block of doc.blocks) tokens.add(block.font.family);
  await Promise.all(
    [...tokens].flatMap((token) =>
      (FILES[token] ?? []).map(async (file) => {
        try {
          const face = new FontFace(file.family, `url(${file.url.href})`, { weight: file.weight, style: 'normal' });
          await face.load();
          fonts.add(face);
        } catch {
          /* A missing face falls back to the generic family. */
        }
      })
    )
  );
  await Promise.race([fonts.ready, new Promise((resolve) => setTimeout(resolve, 3000))]);
}
