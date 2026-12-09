import { callbackFromAppLink } from '#lib/account/redirect.js';
import { chameleon } from '#lib/native/plugin.js';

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
    const result = await chameleon.consumeAuthUrl();
    if (!result.url) return null;
    return callbackFromAppLink(result.url, window.location.origin);
  } catch (error) {
    console.error(error);
    return null;
  }
}

export async function openExternal(url: string) {
  await chameleon.openExternal({ url });
}
