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
    if (!other || at > other) upload.push(id);
  }
  for (const [id, at] of remoteMap) {
    const other = localMap.get(id);
    if (!other || at > other) download.push(id);
  }
  return { download, upload };
}

export function isNewer(left: string, right: string): boolean {
  const a = Date.parse(left);
  const b = Date.parse(right);
  if (Number.isNaN(a) || Number.isNaN(b)) return left > right;
  return a > b;
}
