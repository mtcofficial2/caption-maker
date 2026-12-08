import { describe, expect, it } from 'vitest';
import { authCallbackUrl } from '#lib/account/redirect.js';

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
