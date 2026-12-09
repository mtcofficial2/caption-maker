const APP_ROUTES = ['/auth/callback', '/edit'];

/** The published site. Magic links from the Android app return here, then hop back into the app. */
export const PUBLISHED_ORIGIN = 'https://mtcofficial2.github.io/caption-maker/';

export function authRedirectUrl(pageHref: string, native: boolean): string {
  const callback = authCallbackUrl(native ? PUBLISHED_ORIGIN : pageHref);
  if (!native) return callback;
  const url = new URL(callback);
  url.searchParams.set('app', '1');
  return url.href;
}

/** Website callback that should reopen the installed app, before the page tries to finish sign-in. */
export function chameleonHandoff(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol === 'chameleon:') return null;
  if (!url.pathname.endsWith('/auth/callback') || url.searchParams.get('app') !== '1') return null;
  return `chameleon://auth/callback${url.search}${url.hash}`;
}

/** Turn a chameleon:// link into the in-app callback page, keeping the code or token. */
export function callbackFromAppLink(appLink: string, origin: string): string | null {
  let url: URL;
  try {
    url = new URL(appLink);
  } catch {
    return null;
  }
  if (url.protocol !== 'chameleon:' || url.host !== 'auth') return null;
  const base = origin.endsWith('/') ? origin : `${origin}/`;
  const target = new URL('auth/callback', base);
  target.search = url.search;
  target.hash = url.hash;
  return target.href;
}

/** Absolute magic-link return address, including a project-site subpath such as /caption-maker/. */
export function authCallbackUrl(pageHref: string): string {
  const url = new URL(pageHref);
  let path = url.pathname;
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  for (const route of APP_ROUTES) {
    if (path.endsWith(route)) {
      path = path.slice(0, -route.length);
      break;
    }
  }
  if (!path) path = '/';
  else if (!path.endsWith('/')) path = `${path}/`;
  return new URL('auth/callback', `${url.origin}${path}`).href;
}

export function authCallbackUrlHere(): string {
  return authCallbackUrl(window.location.href);
}
