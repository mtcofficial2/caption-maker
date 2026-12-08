import { describe, expect, it } from 'vitest';
import { isNewer, planMerge } from '#lib/account/merge.js';

describe('planMerge', () => {
  it('uploads local-only rows and downloads remote-only rows', () => {
    const plan = planMerge(
      [{ id: 'local', updatedAt: '2026-01-01T00:00:00.000Z' }],
      [{ id: 'remote', updatedAt: '2026-01-02T00:00:00.000Z' }]
    );
    expect(plan.upload).toEqual(['local']);
    expect(plan.download).toEqual(['remote']);
  });

  it('keeps the newer copy of a shared row', () => {
    const plan = planMerge(
      [{ id: 'a', updatedAt: '2026-02-01T00:00:00.000Z' }],
      [{ id: 'a', updatedAt: '2026-03-01T00:00:00.000Z' }]
    );
    expect(plan.upload).toEqual([]);
    expect(plan.download).toEqual(['a']);
  });

  it('does nothing when both copies match', () => {
    const stamp = '2026-04-01T00:00:00.000Z';
    expect(planMerge([{ id: 'a', updatedAt: stamp }], [{ id: 'a', updatedAt: stamp }])).toEqual({ download: [], upload: [] });
  });
});

describe('isNewer', () => {
  it('compares timestamps with different offsets', () => {
    expect(isNewer('2026-05-01T00:00:01.000Z', '2026-05-01T00:00:00+00:00')).toBe(true);
    expect(isNewer('2026-05-01T00:00:00+00:00', '2026-05-01T00:00:00.000Z')).toBe(false);
  });
});
