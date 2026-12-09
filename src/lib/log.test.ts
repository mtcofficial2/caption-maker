import { describe, expect, it } from 'vitest';
import { errorText } from '#lib/log.js';

describe('errorText', () => {
  it('prints an error stack', () => {
    const error = new Error('decoder failed');
    expect(errorText(error)).toContain('decoder failed');
  });

  it('prints message and stack from a plain object', () => {
    expect(errorText({ name: 'AuthError', message: 'redirect not allowed', stack: 'at signIn' })).toContain('redirect not allowed');
    expect(errorText({ message: 'redirect not allowed', stack: 'at signIn' })).toContain('at signIn');
  });
});
