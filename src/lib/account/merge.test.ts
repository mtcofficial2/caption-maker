import { describe, expect, it } from 'vitest';
import { isNewer, planMerge, planSettings, shouldApplyDeletion } from '#lib/account/merge.js';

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

  it('treats the same instant with a different offset as a tie', () => {
    expect(
      planMerge(
        [{ id: 'a', updatedAt: '2026-05-01T00:00:00.000Z' }],
        [{ id: 'a', updatedAt: '2026-05-01T00:00:00+00:00' }]
      )
    ).toEqual({ download: [], upload: [] });
  });
});

describe('first sign-in merge', () => {
  it('uploads every local design when the account is empty', () => {
    const plan = planMerge(
      [
        { id: 'card', updatedAt: '2026-06-01T00:00:00.000Z' },
        { id: 'photo', updatedAt: '2026-06-02T00:00:00.000Z' }
      ],
      []
    );
    expect(plan).toEqual({ upload: ['card', 'photo'], download: [] });
  });

  it('keeps local-only work and takes the newer copy of a shared design', () => {
    const plan = planMerge(
      [
        { id: 'local-only', updatedAt: '2026-07-01T00:00:00.000Z' },
        { id: 'shared', updatedAt: '2026-07-02T00:00:00.000Z' }
      ],
      [
        { id: 'shared', updatedAt: '2026-08-01T00:00:00.000Z' },
        { id: 'account-only', updatedAt: '2026-07-03T00:00:00.000Z' }
      ]
    );
    expect(plan.upload).toEqual(['local-only']);
    expect(plan.download).toEqual(['shared', 'account-only']);
  });

  it('uploads the local copy when this device saved it later', () => {
    const plan = planMerge(
      [{ id: 'a', updatedAt: '2026-09-02T00:00:00.000Z' }],
      [{ id: 'a', updatedAt: '2026-09-01T00:00:00.000Z' }]
    );
    expect(plan.upload).toEqual(['a']);
    expect(plan.download).toEqual([]);
  });
});

describe('planSettings', () => {
  it('uploads settings the account does not have yet', () => {
    expect(planSettings('2026-01-01T00:00:00.000Z', null)).toBe('upload');
  });

  it('downloads settings when the account copy is newer', () => {
    expect(planSettings('2026-01-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z')).toBe('download');
  });

  it('uploads settings when this device saved them later', () => {
    expect(planSettings('2026-03-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z')).toBe('upload');
  });

  it('does nothing when the timestamps match', () => {
    const stamp = '2026-04-01T00:00:00.000Z';
    expect(planSettings(stamp, stamp)).toBe('none');
  });
});

describe('shouldApplyDeletion', () => {
  it('removes a local row that was not edited after the deletion', () => {
    expect(shouldApplyDeletion('2026-01-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z')).toBe(true);
    expect(shouldApplyDeletion('2026-02-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z')).toBe(true);
  });

  it('keeps a local edit that is newer than the deletion', () => {
    expect(shouldApplyDeletion('2026-03-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z')).toBe(false);
  });
});

describe('isNewer', () => {
  it('compares timestamps with different offsets', () => {
    expect(isNewer('2026-05-01T00:00:01.000Z', '2026-05-01T00:00:00+00:00')).toBe(true);
    expect(isNewer('2026-05-01T00:00:00+00:00', '2026-05-01T00:00:00.000Z')).toBe(false);
  });
});
