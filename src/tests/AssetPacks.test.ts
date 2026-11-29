import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript module of the Electron shell
import { installPack, missingPacks, resolveBaseUrl, safePath } from '../../electron/packs.js';

const first = Buffer.from('hello'), second = Buffer.from('world!!');
const bytes = Buffer.concat([first, second]);
const pack = { name: 'pack-01.bin', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
const manifest = {
  baseUrl: 'https://example.test',
  packs: [pack],
  files: [
    { path: 'assets/a.png', pack: pack.name, offset: 0, size: first.length },
    { path: 'assets/b.wav', pack: pack.name, offset: first.length, size: second.length },
  ],
};
const respond = (body: Buffer) => async () => new Response(body);

let dir = '';
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const freshDir = () => (dir = mkdtempSync(join(tmpdir(), 'cc-packs-')));

describe('asset packs of the installed app', () => {
  it('unpacks each file and stops reporting the pack as missing', async () => {
    const assetsDir = freshDir();
    expect(await missingPacks(manifest, assetsDir)).toEqual([pack]);
    await installPack(manifest, pack, { assetsDir, fetchPack: respond(bytes) });
    expect(readFileSync(join(assetsDir, 'assets/a.png'))).toEqual(first);
    expect(readFileSync(join(assetsDir, 'assets/b.wav'))).toEqual(second);
    expect(await missingPacks(manifest, assetsDir)).toEqual([]);
  });

  it('rejects a corrupted download without leaving files behind', async () => {
    const assetsDir = freshDir();
    await expect(installPack(manifest, pack, { assetsDir, fetchPack: respond(Buffer.from('x'.repeat(bytes.length))) }))
      .rejects.toThrow('Corrupted');
    expect(await missingPacks(manifest, assetsDir)).toEqual([pack]);
  });

  it('refuses paths outside the assets folder', () => {
    expect(() => safePath('/data', '../etc/passwd')).toThrow();
    expect(() => safePath('/data', '/etc/passwd')).toThrow();
  });

  it('prefers the pointer file and falls back to the stored URL', async () => {
    const stored = { ...manifest, pointerUrl: 'https://pointer.test/base.json' };
    expect(await resolveBaseUrl(stored, async () => '{"baseUrl":"https://r2.test/"}')).toBe('https://r2.test');
    expect(await resolveBaseUrl(stored, async () => '{"baseUrl":"http://insecure.test"}')).toBe(manifest.baseUrl);
    expect(await resolveBaseUrl(stored, async () => { throw new Error('offline'); })).toBe(manifest.baseUrl);
  });
});
