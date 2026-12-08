export type Stamp = {
  id: string;
  updatedAt: string;
};

export type MergePlan = {
  download: string[];
  upload: string[];
};

export function planMerge(local: Stamp[], remote: Stamp[]): MergePlan {
  const localMap = new Map(local.map((row) => [row.id, row.updatedAt]));
  const remoteMap = new Map(remote.map((row) => [row.id, row.updatedAt]));
  const download: string[] = [];
  const upload: string[] = [];
  for (const [id, at] of localMap) {
    const other = remoteMap.get(id);
    if (!other || isNewer(at, other)) upload.push(id);
  }
  for (const [id, at] of remoteMap) {
    const other = localMap.get(id);
    if (!other || isNewer(at, other)) download.push(id);
  }
  return { download, upload };
}

export function isNewer(left: string, right: string): boolean {
  const a = Date.parse(left);
  const b = Date.parse(right);
  if (Number.isNaN(a) || Number.isNaN(b)) return left > right;
  return a > b;
}

/** A local edit newer than the deletion wins. A tie keeps the deletion. */
export function shouldApplyDeletion(localUpdatedAt: string, deletedAt: string): boolean {
  return !isNewer(localUpdatedAt, deletedAt);
}

export type SettingsAction = 'upload' | 'download' | 'none';

/** Last write wins for the single settings row. A missing remote row uploads local settings. */
export function planSettings(localUpdatedAt: string, remoteUpdatedAt: string | null): SettingsAction {
  const plan = planMerge(
    [{ id: 'settings', updatedAt: localUpdatedAt }],
    remoteUpdatedAt ? [{ id: 'settings', updatedAt: remoteUpdatedAt }] : []
  );
  if (plan.upload.includes('settings')) return 'upload';
  if (plan.download.includes('settings')) return 'download';
  return 'none';
}
