import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('build');
const swPath = path.join(root, 'sw.js');
const sw = await readFile(swPath, 'utf8');
const chunksDir = path.join(root, '_app', 'immutable', 'chunks');
const chunks = (await readdir(chunksDir)).filter((name) => name.endsWith('.js'));
const missing = chunks.filter((name) => !sw.includes(name));
if (missing.length) {
  console.error('These chunks are missing from the service worker precache:');
  for (const name of missing) console.error(`  ${name}`);
  process.exit(1);
}
console.log(`Precache includes all ${chunks.length} immutable chunks.`);

const origin = 'https://mtcofficial2.github.io/caption-maker/';
let previous = '';
try {
  const response = await fetch(`${origin}sw.js`, { signal: AbortSignal.timeout(15000) });
  if (response.ok) previous = await response.text();
} catch (error) {
  console.log(`Skipped previous chunks: ${error instanceof Error ? error.message : error}`);
}
if (!previous) process.exit(0);

const urls = [...previous.matchAll(/_app\/immutable\/[^"'`\s]+/g)].map((match) => match[0]);
let kept = 0;
for (const url of urls) {
  const dest = path.join(root, url);
  try {
    await readFile(dest);
    continue;
  } catch {
    /* The new build does not have this file. */
  }
  const response = await fetch(origin + url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) continue;
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, Buffer.from(await response.arrayBuffer()));
  kept += 1;
}
console.log(`Kept ${kept} immutable files from the previous deploy.`);
