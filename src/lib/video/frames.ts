export type FrameTiming = { timestamp: number; duration: number };

/**
 * Clip one decoded frame into the export window. A source frame is emitted at
 * most once: this never repeats a picture to fill a frame rate.
 */
export function clipFrame(frame: FrameTiming, start: number, end: number): FrameTiming | null {
  if (!Number.isFinite(frame.timestamp) || !Number.isFinite(frame.duration)) return null;
  const from = Math.max(frame.timestamp, start);
  const to = Math.min(frame.timestamp + Math.max(0, frame.duration), end);
  const span = to - from;
  if (span < 0.0005) return null;
  return { timestamp: from - start, duration: span };
}

/** Drop a frame that would repeat the previous presentation time. */
export function acceptFrame(previousTimestamp: number, frame: FrameTiming, start: number, end: number): FrameTiming | null {
  const clipped = clipFrame(frame, start, end);
  if (!clipped || clipped.timestamp <= previousTimestamp + 1e-4) return null;
  return clipped;
}
