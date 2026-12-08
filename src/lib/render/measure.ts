export interface Measurer {
  setFont(weight: number, size: number, family: string, trackingPx: number): void;
  widthOf(text: string): number;
}

export function canvasMeasurer(context: CanvasRenderingContext2D): Measurer {
  const typed = context as CanvasRenderingContext2D & { letterSpacing?: string; fontKerning?: string };
  return {
    setFont(weight, size, family, trackingPx) {
      context.font = `${weight} ${size}px ${family}`;
      if ('letterSpacing' in context) typed.letterSpacing = `${trackingPx}px`;
      if ('fontKerning' in context) typed.fontKerning = 'normal';
    },
    widthOf(text) {
      return context.measureText(text).width;
    }
  };
}

export function clamp(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, n));
}

function breakToken(measurer: Measurer, token: string, maxWidth: number): string[] {
  if (measurer.widthOf(token) <= maxWidth) return [token];
  const parts: string[] = [];
  let chunk = '';
  for (const glyph of Array.from(token)) {
    const trial = chunk + glyph;
    if (chunk && measurer.widthOf(trial) > maxWidth) {
      parts.push(chunk);
      chunk = glyph;
    } else {
      chunk = trial;
    }
  }
  if (chunk) parts.push(chunk);
  return parts.length ? parts : [token];
}

export function wrapLines(measurer: Measurer, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  const limit = Math.max(8, maxWidth);
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    const wrapped: string[] = [];
    let line = '';
    for (const word of words) {
      for (const piece of breakToken(measurer, word, limit)) {
        const trial = line ? line + ' ' + piece : piece;
        if (line && measurer.widthOf(trial) > limit) {
          wrapped.push(line);
          line = piece;
        } else {
          line = trial;
        }
      }
    }
    if (line) wrapped.push(line);
    lines.push(...balanceLines(measurer, wrapped, limit));
  }
  return lines.length ? lines : [''];
}

export function balanceLines(measurer: Measurer, lines: string[], maxWidth: number): string[] {
  const next = lines.slice();
  for (let pass = 0; pass < 3; pass += 1) {
    if (next.length < 2) break;
    const last = next[next.length - 1] ?? '';
    if (!last || last.endsWith('…')) break;
    if (measurer.widthOf(last) > maxWidth * 0.34) break;
    const prev = (next[next.length - 2] ?? '').split(' ');
    if (prev.length < 3) break;
    const moved = prev.pop();
    if (!moved) break;
    const candidate = moved + ' ' + last;
    if (measurer.widthOf(candidate) > maxWidth) break;
    next[next.length - 2] = prev.join(' ');
    next[next.length - 1] = candidate;
  }
  return next;
}

export type FittedText = {
  lines: string[];
  size: number;
  tracking: number;
  lineHeight: number;
};

export function fitWrapped(
  measurer: Measurer,
  text: string,
  maxWidth: number,
  opt: { weight: number; family: string; size: number; min: number; trackEm: number; maxLines: number; leading: number }
): FittedText {
  const content = text.trim();
  const lineHeightOf = (size: number) => Math.round(size * opt.leading);
  if (!content) {
    return { lines: [], size: opt.size, tracking: opt.trackEm * opt.size, lineHeight: lineHeightOf(opt.size) };
  }
  let best: FittedText | null = null;
  for (let size = opt.size; size >= opt.min; size -= 1) {
    const tracking = opt.trackEm * size;
    measurer.setFont(opt.weight, size, opt.family, tracking);
    const lines = wrapLines(measurer, content, maxWidth);
    best = { lines, size, tracking, lineHeight: lineHeightOf(size) };
    if (lines.length <= opt.maxLines) return best;
  }
  const fitted = best ?? {
    lines: [''],
    size: opt.min,
    tracking: opt.trackEm * opt.min,
    lineHeight: lineHeightOf(opt.min)
  };
  const lines = fitted.lines.slice(0, opt.maxLines);
  let last = lines[opt.maxLines - 1] || '';
  measurer.setFont(opt.weight, fitted.size, opt.family, fitted.tracking);
  while (last.length > 1 && measurer.widthOf(last + '…') > maxWidth) last = last.slice(0, -1);
  lines[opt.maxLines - 1] = last.replace(/\s+$/, '') + '…';
  fitted.lines = lines;
  return fitted;
}

export function limitLines(measurer: Measurer, lines: string[], maxLines: number, maxWidth: number): string[] {
  if (lines.length <= maxLines) return lines;
  const next = lines.slice(0, maxLines);
  let last = next[maxLines - 1] || '';
  while (last.length > 1 && measurer.widthOf(last + '…') > maxWidth) last = last.slice(0, -1);
  next[maxLines - 1] = last.replace(/\s+$/, '') + '…';
  return next;
}
