import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { audioAssetKey, fightSoundEffects, type FightSoundEffect, type SoundVariant } from '../src/audio/fightSoundDefaults';

export class InvalidAudioMix extends Error {}

const assets = 'src/assets/audio/effects';
const source = 'src/audio';
const manifest = join(source, 'fightSoundMix.json');
const invalid = (message: string): never => { throw new InvalidAudioMix(message); };
const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export async function saveFightAudio(form: FormData): Promise<void> {
  const json = form.get('mix');
  if (typeof json !== 'string') return invalid('Ajustes de áudio ausentes.');
  let submitted: unknown;
  try { submitted = JSON.parse(json); } catch { return invalid('Ajustes de áudio inválidos.'); }
  if (!submitted || typeof submitted !== 'object' || Array.isArray(submitted)) return invalid('Ajustes de áudio inválidos.');

  const edits: Partial<Record<FightSoundEffect, SoundVariant[]>> = {};
  const available = new Set(readdirSync(assets).map(audioAssetKey));
  const uploads = new Map<string, Buffer>();
  for (const [effect, list] of Object.entries(submitted)) {
    if (!fightSoundEffects.includes(effect as FightSoundEffect) || !Array.isArray(list) || list.length > 100) {
      return invalid(`Grupo inválido: ${effect}.`);
    }
    const choices: SoundVariant[] = [];
    const keys = new Set<string>();
    for (const choice of list) {
      const { key, name, chance, volume, seek } = choice ?? {};
      if (typeof key !== 'string' || keys.has(key) || typeof name !== 'string' || !name.trim() ||
          !between(chance, 1, 100) || !between(volume, 0, 200) || (seek !== undefined && !between(seek, 0, Number.MAX_VALUE))) {
        return invalid(`Variante inválida em ${effect}.`);
      }
      const upload = form.get(`file:${key}`);
      if (upload !== null) {
        const extension = name.slice(name.lastIndexOf('.')).toLowerCase();
        const filename = key.slice(4) + extension;
        if (!/^sfx-local-(?:\d+-){3}\d+$/.test(key) || audioAssetKey(filename) !== key || typeof upload === 'string' || !upload.size) {
          return invalid(`Arquivo inválido ou formato incompatível: ${name}.`);
        }
        uploads.set(join(assets, filename), Buffer.from(await upload.arrayBuffer()));
      } else if (!available.has(key)) return invalid(`Arquivo ausente: ${name}.`);
      keys.add(key);
      choices.push({ key, name, chance, volume, ...(seek === undefined ? {} : { seek }) });
    }
    if (choices.length && Math.abs(choices.reduce((sum, sound) => sum + sound.chance, 0) - 100) > 1e-8) {
      return invalid(`As chances em ${effect} precisam somar 100%.`);
    }
    edits[effect as FightSoundEffect] = choices;
  }
  if (!Object.keys(edits).length) return invalid('Nenhum ajuste de áudio para gravar.');

  const merged = { ...JSON.parse(readFileSync(manifest, 'utf8')), ...edits };
  const temporary = mkdtempSync(join(source, '.mix-'));
  const created: string[] = [];
  try {
    for (const [path, data] of uploads) {
      if (existsSync(path)) {
        if (!readFileSync(path).equals(data)) return invalid('Já existe um arquivo com o identificador deste áudio.');
      } else {
        writeFileSync(path, data, { flag: 'wx' });
        created.push(path);
      }
    }
    const next = join(temporary, 'mix.json');
    writeFileSync(next, `${JSON.stringify(merged, null, 2)}\n`);
    renameSync(next, manifest);
  } catch (error) {
    for (const path of created) rmSync(path, { force: true });
    throw error;
  } finally { rmSync(temporary, { recursive: true, force: true }); }
}
