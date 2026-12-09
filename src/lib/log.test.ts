import { describe, expect, it } from 'vitest';
import { errorText, installConsole } from '#lib/log.js';

describe('errorText', () => {
  it('prints an error stack', () => {
    const error = new Error('decoder failed');
    expect(errorText(error)).toContain('decoder failed');
  });

  it('prints message and stack from a plain object', () => {
    expect(errorText({ name: 'AuthError', message: 'redirect not allowed', stack: 'at signIn' })).toContain('redirect not allowed');
    expect(errorText({ message: 'redirect not allowed', stack: 'at signIn' })).toContain('at signIn');
  });

  it('stringifies objects passed to console before the WebView sees them', () => {
    const seen: unknown[][] = [];
    const originalLog = console.log;
    const originalDir = console.dir;
    console.log = (...args: unknown[]) => {
      seen.push(args);
    };
    console.dir = ((...args: unknown[]) => {
      seen.push(args);
    }) as typeof console.dir;
    try {
      installConsole();
      console.log('Msg:', { plugin: 'ChameleonExport', ok: true });
      console.dir({ path: '/cache/video.mp4' });
    } finally {
      console.log = originalLog;
      console.dir = originalDir;
    }
    const logged = seen.find((args) => args[0] === 'Msg:');
    const dumped = seen.find((args) => args[0] !== 'Msg:');
    expect(logged?.every((value) => typeof value === 'string')).toBe(true);
    expect(String(logged?.[1])).toContain('ChameleonExport');
    expect(dumped?.every((value) => typeof value === 'string')).toBe(true);
    expect(String(dumped?.[0])).toContain('/cache/video.mp4');
  });
});
