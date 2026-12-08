const APP_ROUTES = ['/auth/callback', '/edit'];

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
