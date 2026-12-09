import Dexie, { type Table } from 'dexie';
import type { AssetRecord, DesignDocument, UserTemplate } from '#lib/document/types.js';

export type OutboxRecord = {
  seq?: number;
  entity: 'project' | 'template' | 'asset';
  id: string;
  at: string;
};

export type PreferenceRecord = {
  id: 'local';
  lastProjectId: string | null;
  updatedAt: string;
};

export type ClipRecord = {
  projectId: string;
  blob: Blob;
  type: string;
  duration: number;
  logo?: Blob;
  /** On-device file copied by the Android picker. The blob stays empty so IndexedDB is not given a content URI. */
  localPath?: string;
};

export class ChameleonDB extends Dexie {
  projects!: Table<DesignDocument, string>;
  templates!: Table<UserTemplate, string>;
  assets!: Table<AssetRecord, string>;
  outbox!: Table<OutboxRecord, number>;
  preferences!: Table<PreferenceRecord, string>;
  clips!: Table<ClipRecord, string>;

  constructor() {
    super('chameleon');
    this.version(1).stores({
      projects: 'id, updatedAt',
      templates: 'id, name, updatedAt',
      assets: 'id'
    });
    this.version(2).stores({
      projects: 'id, updatedAt',
      templates: 'id, name, updatedAt',
      assets: 'id',
      outbox: '++seq'
    });
    this.version(3).stores({
      projects: 'id, updatedAt',
      templates: 'id, name, updatedAt',
      assets: 'id',
      outbox: '++seq',
      preferences: 'id'
    });
    this.version(4).stores({
      projects: 'id, updatedAt',
      templates: 'id, name, updatedAt',
      assets: 'id',
      outbox: '++seq',
      preferences: 'id',
      clips: 'projectId'
    });
  }
}

export const db = new ChameleonDB();

export function storageMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  const text = error instanceof Error ? error.message : String(error ?? '');
  if (name === 'QuotaExceededError' || /quota/i.test(text)) {
    return 'This device is out of space for saved designs. Download a copy before you leave.';
  }
  return 'Could not store this design on this device. Download a copy before you leave.';
}
