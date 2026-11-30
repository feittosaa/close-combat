import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Media (images, audio, video) stays out of Git. `assets.lock.json` maps each path to its SHA-256, and the bucket
 * stores the content at `media/<sha256>`, so unchanged files are never sent twice and older commits keep working.
 *   npm run assets:pull   downloads the missing or changed files from the public `baseUrl`.
 *   npm run assets:push   uploads new content with rclone (`ASSETS_REMOTE`) and rewrites the lock.
 */
const LOCK = 'assets.lock.json';
const ROOTS = ['src/assets', 'assets', 'docs/media'];
const MEDIA = /\.(png|jpe?g|webp|wav|mp3|ogg|mp4|woff2?)$/i;
const SKIPPED = /\/revisao\//; // heavy review sources stay only on the author's machine
const remote = process.env.ASSETS_REMOTE ?? 'r2:close-combat-assets';

interface Lock { baseUrl: string; files: Record<string, string> }
const readLock = (): Lock => JSON.parse(readFileSync(LOCK, 'utf8'));

const sha256 = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
};
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap(entry => entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]);

/** Runs `task` over `items` with a fixed number of concurrent workers. */
async function each<T>(items: T[], workers: number, task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(Array.from({ length: workers }, async () => { while (next < items.length) await task(items[next++]); }));
}

async function pull(): Promise<void> {
  const { baseUrl, files } = readLock();
  const stale: [string, string][] = [];
  await each(Object.entries(files), 8, async ([path, hash]) => {
    if (!existsSync(path) || await sha256(path) !== hash) stale.push([path, hash]);
  });
  let done = 0;
  await each(stale, 8, async ([path, hash]) => {
    const response = await fetch(`${baseUrl}/media/${hash}`);
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    const data = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(data).digest('hex') !== hash) throw new Error(`${path}: conteúdo diferente do lock`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(`${path}.part`, data);
    renameSync(`${path}.part`, path);
    process.stdout.write(`\r${++done}/${stale.length}`);
  });
  console.log(stale.length ? `\n${stale.length} mídias baixadas.` : 'Mídias em dia.');
}

async function push(): Promise<void> {
  const lock = readLock();
  const paths = ROOTS.filter(existsSync).flatMap(walk).filter(path => MEDIA.test(path) && !SKIPPED.test(path)).sort();
  const files: Record<string, string> = {};
  await each(paths, 8, async path => { files[path] = await sha256(path); });
  const uploaded = new Set(execFileSync('rclone', ['lsf', `${remote}/media`], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n'));
  const staging = join('release', 'media-upload');
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  const missing = new Set(Object.values(files).filter(hash => !uploaded.has(hash)));
  for (const hash of missing) linkSync(Object.keys(files).find(path => files[path] === hash)!, join(staging, hash));
  if (missing.size) {
    execFileSync('rclone', ['copy', staging, `${remote}/media`, '--s3-no-check-bucket', '--transfers', '16', '--progress'], { stdio: 'inherit' });
  }
  rmSync(staging, { recursive: true, force: true });
  writeFileSync(LOCK, `${JSON.stringify({ baseUrl: lock.baseUrl, files: Object.fromEntries(Object.entries(files).sort()) }, null, 1)}\n`);
  console.log(`${paths.length} mídias no lock, ${missing.size} enviadas.`);
}

const command = process.argv[2];
if (command === 'pull') await pull();
else if (command === 'push') await push();
else throw new Error('Uso: media-assets.ts pull | push');
