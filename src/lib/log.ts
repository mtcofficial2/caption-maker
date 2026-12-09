export function errorText(value: unknown): string {
  if (value instanceof Error) {
    return value.stack || `${value.name}: ${value.message}`;
  }
  if (value && typeof value === 'object') {
    const row = value as { name?: unknown; message?: unknown; stack?: unknown };
    const name = typeof row.name === 'string' ? row.name : '';
    const message = typeof row.message === 'string' ? row.message : '';
    const stack = typeof row.stack === 'string' ? row.stack : '';
    if (message || stack) return `${name ? `${name}: ` : ''}${message}${stack ? `\n${stack}` : ''}`;
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function installConsole() {
  for (const method of ['error', 'warn', 'log', 'info', 'debug', 'dir'] as const) {
    const original = console[method]?.bind(console);
    if (!original) continue;
    console[method] = (...args: unknown[]) => original(...args.map((value) => (typeof value === 'string' ? value : errorText(value))));
  }
}
