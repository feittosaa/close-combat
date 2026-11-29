import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';

/**
 * Assets that do not ship in the installer. The manifest lists packs (concatenated files); each file records its pack,
 * offset and size, so a pack is complete when all of its files exist with the expected size.
 */

const safePath = (root, path) => {
  const normalized = normalize(path);
  if (isAbsolute(normalized) || normalized.startsWith('..')) throw new Error(`Invalid asset path: ${path}`);
  return join(root, normalized);
};

const hasFile = async (path, size) => (await stat(path).catch(() => undefined))?.size === size;

/** Packs with at least one missing or truncated file. */
export async function missingPacks(manifest, assetsDir) {
  const missing = new Set();
  for (const file of manifest.files) {
    if (!missing.has(file.pack) && !await hasFile(safePath(assetsDir, file.path), file.size)) missing.add(file.pack);
  }
  return manifest.packs.filter(pack => missing.has(pack.name));
}

/** Downloads one pack, checks its SHA-256 and unpacks its files into `assetsDir`. */
export async function installPack(manifest, pack, { assetsDir, fetchPack, onBytes = () => {} }) {
  const temp = join(assetsDir, `${pack.name}.part`);
  await mkdir(assetsDir, { recursive: true });
  const response = await fetchPack(`${manifest.baseUrl}/${pack.name}`);
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}): ${pack.name}`);
  const hash = createHash('sha256');
  const measure = new Transform({
    transform(chunk, _encoding, done) { hash.update(chunk); onBytes(chunk.length); done(null, chunk); },
  });
  try {
    await pipeline(Readable.fromWeb(response.body), measure, createWriteStream(temp));
    if (hash.digest('hex') !== pack.sha256) throw new Error(`Corrupted download: ${pack.name}`);
    for (const file of manifest.files.filter(entry => entry.pack === pack.name)) {
      const target = safePath(assetsDir, file.path);
      await mkdir(dirname(target), { recursive: true });
      const source = createReadStream(temp, { start: file.offset, end: file.offset + file.size - 1 });
      await pipeline(source, createWriteStream(`${target}.part`));
      await rename(`${target}.part`, target);
    }
  } finally {
    await rm(temp, { force: true });
  }
}

/**
 * Where to download from: the small pointer file (`{"baseUrl": "https://..."}`) at the stable `pointerUrl` wins over the
 * URL stored in the manifest, so the packs can move without a new installer. Any failure keeps the stored URL.
 */
export async function resolveBaseUrl(manifest, fetchText) {
  try {
    const { baseUrl } = JSON.parse(await fetchText(manifest.pointerUrl));
    if (typeof baseUrl === 'string' && baseUrl.startsWith('https://')) return baseUrl.replace(/\/$/, '');
  } catch { /* pointer unreachable or invalid */ }
  return manifest.baseUrl;
}

export { safePath };
