import { describe, expect, it } from 'vitest';
import { authCallbackUrl, authRedirectUrl, callbackFromAppLink, chameleonHandoff } from '#lib/account/redirect.js';

describe('authCallbackUrl', () => {
  it('uses the site root', () => {
    expect(authCallbackUrl('https://studio.example/')).toBe('https://studio.example/auth/callback');
    expect(authCallbackUrl('https://studio.example')).toBe('https://studio.example/auth/callback');
  });

  it('keeps a project-site subpath', () => {
    expect(authCallbackUrl('https://user.github.io/caption-maker/')).toBe('https://user.github.io/caption-maker/auth/callback');
    expect(authCallbackUrl('https://user.github.io/caption-maker')).toBe('https://user.github.io/caption-maker/auth/callback');
  });

  it('ignores the open editor and the query string', () => {
    expect(authCallbackUrl('https://user.github.io/caption-maker/edit?id=prj_1')).toBe(
      'https://user.github.io/caption-maker/auth/callback'
    );
    expect(authCallbackUrl('https://studio.example/edit?id=prj_1')).toBe('https://studio.example/auth/callback');
  });

  it('does not nest the callback under itself', () => {
    expect(authCallbackUrl('https://studio.example/auth/callback?code=abc')).toBe('https://studio.example/auth/callback');
  });
});

describe('app sign-in handoff', () => {
  it('sends the Android app to the published callback', () => {
    expect(authRedirectUrl('https://localhost/edit?id=1', true)).toBe(
      'https://mtcofficial2.github.io/caption-maker/auth/callback?app=1'
    );
    expect(authRedirectUrl('https://studio.example/edit?id=1', false)).toBe('https://studio.example/auth/callback');
  });

  it('bounces the website callback into the app and back into the webview', () => {
    const site = 'https://mtcofficial2.github.io/caption-maker/auth/callback?app=1&code=abc';
    expect(chameleonHandoff(site)).toBe('chameleon://auth/callback?app=1&code=abc');
    expect(chameleonHandoff('https://studio.example/auth/callback?code=abc')).toBeNull();
    expect(callbackFromAppLink('chameleon://auth/callback?app=1&code=abc#token=1', 'https://localhost')).toBe(
      'https://localhost/auth/callback?app=1&code=abc#token=1'
    );
  });
});
