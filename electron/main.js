import { app, BrowserWindow, ipcMain, net, protocol } from 'electron';
import { readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installPack, missingPacks, resolveBaseUrl, safePath } from './packs.js';

const here = dirname(fileURLToPath(import.meta.url));
const shellDir = app.isPackaged ? join(process.resourcesPath, 'game') : join(here, '..', 'release', 'shell');
const assetsDir = join(app.getPath('userData'), 'assets');
const manifest = JSON.parse(readFileSync(join(shellDir, 'manifest.json'), 'utf8'));

protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
}]);

/** `app://game/<path>`: the installed game first, then the assets downloaded on the first run. */
const serve = async ({ url }) => {
  const path = decodeURIComponent(new URL(url).pathname).replace(/^\//, '') || 'index.html';
  for (const root of [shellDir, assetsDir]) {
    const file = safePath(root, path);
    if (await stat(file).then(info => info.isFile(), () => false)) return net.fetch(pathToFileURL(file).href);
  }
  return new Response('Not found', { status: 404 });
};

const openWindow = () => {
  const window = new BrowserWindow({
    width: 1280, height: 720, backgroundColor: '#101014', autoHideMenuBar: true,
    webPreferences: { preload: join(here, 'preload.cjs'), backgroundThrottling: false },
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') { window.setFullScreen(!window.isFullScreen()); event.preventDefault(); }
  });
  return window;
};

/** Downloads the missing packs while reporting progress to the window; resolves when everything is installed. */
const downloadAssets = async (window, packs) => {
  const total = packs.reduce((sum, pack) => sum + pack.size, 0);
  let received = 0;
  for (const [index, pack] of packs.entries()) {
    await installPack(manifest, pack, {
      assetsDir,
      fetchPack: url => net.fetch(url),
      onBytes: bytes => { received += bytes; window.webContents.send('download-progress', { received, total, pack: index + 1, packs: packs.length }); },
    });
  }
};

const start = async () => {
  protocol.handle('app', serve);
  manifest.baseUrl = process.env.CC_ASSET_BASE_URL ?? await resolveBaseUrl(manifest, async url => {
    const response = await net.fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(String(response.status));
    return response.text();
  });
  const window = openWindow();
  for (;;) {
    const packs = await missingPacks(manifest, assetsDir);
    if (!packs.length) break;
    await window.loadFile(join(here, 'download.html'));
    try {
      await downloadAssets(window, packs);
    } catch (error) {
      window.webContents.send('download-error', String(error.message ?? error));
      await new Promise(resolve => ipcMain.once('download-retry', resolve));
    }
  }
  await window.loadURL('app://game/index.html');
};

ipcMain.on('quit', () => app.quit());
app.whenReady().then(start);
app.on('window-all-closed', () => app.quit());
