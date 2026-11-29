import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, createWriteStream, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { audioAssetKey } from '../src/audio/fightSoundDefaults';

/**
 * Splits `dist/` into the installer content (`release/shell`) and the assets downloaded on the first run
 * (`release/packs`, with `manifest.json` describing them). Large PNG and WAV files go to packs; everything else stays.
 * Upload `release/packs/*` to `ASSET_BASE_URL` (stored in the manifest as the fallback). The installer first reads
 * `POINTER_URL`, a tiny JSON `{"baseUrl": "..."}` at a stable address, so the packs can move later.
 */
const DIST = 'dist', OUT = 'release';
const REMOTE_MIN_BYTES = 256 * 1024;
const PACK_BYTES = 256 * 1024 * 1024;
const pointerUrl = process.env.POINTER_URL ?? 'https://feittosaa.github.io/close-combat-assets/base.json';
const baseUrl = (process.env.ASSET_BASE_URL ?? 'https://github.com/feittosaa/close-combat/releases/download/demo').replace(/\/$/, '');

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);

const sha256 = async (path: string): Promise<string> => {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
};

rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'packs'), { recursive: true });

const files = walk(DIST).sort();
const remote = files.filter(file => (file.endsWith('.png') || audioAssetKey(file) !== undefined) && statSync(file).size >= REMOTE_MIN_BYTES);
for (const file of files) {
  if (remote.includes(file)) continue;
  const target = join(OUT, 'shell', relative(DIST, file));
  mkdirSync(join(target, '..'), { recursive: true });
  copyFileSync(file, target);
}

const entries: { path: string; pack: string; offset: number; size: number }[] = [];
const packs: { name: string; size: number; sha256: string }[] = [];
let batch: string[] = [], batchBytes = 0;
const flush = async (): Promise<void> => {
  if (!batch.length) return;
  const temp = join(OUT, 'packs', 'current.bin');
  const out = createWriteStream(temp);
  const local: typeof entries = [];
  let offset = 0;
  for (const file of batch) {
    const size = statSync(file).size;
    local.push({ path: relative(DIST, file).replaceAll('\\', '/'), pack: '', offset, size });
    await new Promise<void>((done, fail) => { const input = createReadStream(file); input.on('error', fail).on('end', done).pipe(out, { end: false }); });
    offset += size;
  }
  await new Promise<void>(done => out.end(done));
  const digest = await sha256(temp);
  const name = `pack-${String(packs.length + 1).padStart(2, '0')}-${digest.slice(0, 12)}.bin`;
  await pipeline(createReadStream(temp), createWriteStream(join(OUT, 'packs', name)));
  rmSync(temp);
  packs.push({ name, size: offset, sha256: digest });
  entries.push(...local.map(entry => ({ ...entry, pack: name })));
  batch = []; batchBytes = 0;
};
for (const file of remote) {
  if (batchBytes + statSync(file).size > PACK_BYTES) await flush();
  batch.push(file); batchBytes += statSync(file).size;
}
await flush();

const manifest = { pointerUrl, baseUrl, packs, files: entries };
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest));
copyFileSync(join(OUT, 'manifest.json'), join(OUT, 'shell', 'manifest.json'));
const shellBytes = walk(join(OUT, 'shell')).reduce((sum, file) => sum + statSync(file).size, 0);
console.log(`shell ${(shellBytes / 1e6).toFixed(0)} MB · ${packs.length} packs · ${(packs.reduce((sum, pack) => sum + pack.size, 0) / 1e6).toFixed(0)} MB · ${entries.length} files → ${baseUrl}`);
