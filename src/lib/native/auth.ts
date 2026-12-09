import { registerPlugin } from '@capacitor/core';
import { callbackFromAppLink } from '#lib/account/redirect.js';

type AuthBridge = {
  consumeAuthUrl(): Promise<{ url?: string | null }>;
  openExternal(options: { url: string }): Promise<void>;
};

const bridge = registerPlugin<AuthBridge>('ChameleonExport');

export function installAuthHandoff() {
  const opener = (raw: string) => {
    const target = callbackFromAppLink(raw, window.location.origin);
    if (!target || target === window.location.href) return;
    window.location.replace(target);
  };
  (window as Window & { __chameleonOpenAuth?: (raw: string) => void }).__chameleonOpenAuth = opener;
}

export async function consumeAuthUrl(): Promise<string | null> {
  try {
    const result = await bridge.consumeAuthUrl();
    if (!result.url) return null;
    return callbackFromAppLink(result.url, window.location.origin);
  } catch {
    return null;
  }
}

export async function openExternal(url: string) {
  await bridge.openExternal({ url });
}
