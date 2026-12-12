import { describe, expect, it } from 'vitest';
import { friendlyGoogleError, googleAuthRedirect, readAuthReturn } from '#lib/account/google.js';
import { hapticStyle, motionAllowed, sheetShouldDismiss } from '#lib/motion/motion.js';

describe('Google sign-in', () => {
  it('sends the website back to this origin and base path', () => {
    expect(googleAuthRedirect('https://mtcofficial2.github.io/caption-maker/edit?id=1', false)).toBe(
      'https://mtcofficial2.github.io/caption-maker/auth/callback'
    );
    expect(googleAuthRedirect('http://127.0.0.1:4176/', false)).toBe('http://127.0.0.1:4176/auth/callback');
  });

  it('sends the phone app to the chameleon callback', () => {
    expect(googleAuthRedirect('https://localhost/edit?id=1', true)).toBe('chameleon://auth/callback');
  });

  it('reads a PKCE code and an implicit-grant hash', () => {
    expect(readAuthReturn('chameleon://auth/callback?code=abc')).toEqual({ type: 'code', code: 'abc' });
    expect(readAuthReturn('https://localhost/auth/callback#access_token=aaa&refresh_token=bbb')).toEqual({
      type: 'tokens',
      accessToken: 'aaa',
      refreshToken: 'bbb'
    });
  });

  it('explains when Google is not enabled in Supabase', () => {
    expect(friendlyGoogleError('Unsupported provider: provider is not enabled')).toMatch(/not turned on yet/);
    expect(readAuthReturn('chameleon://auth/callback?error_description=Unsupported+provider%3A+provider+is+not+enabled').type).toBe('error');
  });
});

describe('motion and haptics', () => {
  it('skips motion when reduced motion is requested and maps haptic kinds', () => {
    expect(motionAllowed(true)).toBe(false);
    expect(motionAllowed(false)).toBe(true);
    expect(hapticStyle('light')).toBe('light');
    expect(hapticStyle('medium')).toBe('medium');
    expect(hapticStyle('success')).toBe('success');
    expect(sheetShouldDismiss(40)).toBe(false);
    expect(sheetShouldDismiss(120)).toBe(true);
  });
});
