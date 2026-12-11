import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type ChameleonPlugin = {
  beginFile(): Promise<void>;
  appendFile(options: { data: string }): Promise<void>;
  export(options: {
    overlay: string;
    width: number;
    height: number;
    trimStart: number;
    trimEnd: number;
    fit: 'cover' | 'contain';
    background?: string;
    focusX: number;
    focusY: number;
    bitrate: number;
    filename: string;
    limitedBySource: boolean;
    quality: '1080' | '720';
    sourcePath?: string;
  }): Promise<{ note: string }>;
  cancel(): Promise<void>;
  transcode(): Promise<{ path: string; width: number; height: number; duration: number }>;
  pickVideo(): Promise<{ path?: string; name?: string; size?: number; width?: number; height?: number; duration?: number }>;
  consumeAuthUrl(): Promise<{ url?: string | null }>;
  openExternal(options: { url: string }): Promise<void>;
  addListener(eventName: 'progress', listenerFunc: (event: { value: number }) => void): Promise<PluginListenerHandle>;
};

export const chameleon = registerPlugin<ChameleonPlugin>('ChameleonExport');
