import type Phaser from 'phaser';
import { defaultFightSoundMix, fightSoundEffects, installLocalSoundMix, type FightSoundEffect, type SoundVariant } from '../audio/fightSoundCatalog';

export interface EditableSound extends SoundVariant { file?: File }

const groups = new Map<FightSoundEffect, readonly EditableSound[]>();
const urls = new Map<string, string>();
const database = 'close-combat-dev-audio';
const store = 'effects';
export const soundChoices = (effect: FightSoundEffect): readonly EditableSound[] => groups.get(effect) ?? defaultFightSoundMix(effect);

async function transact<T>(mode: IDBTransactionMode, run: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      const request = run(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

type SavedGroup = { effect: FightSoundEffect; choices: EditableSound[] };

function isPublished(effect: FightSoundEffect, choices: readonly EditableSound[]): boolean {
  const authored = defaultFightSoundMix(effect);
  return choices.length === authored.length && choices.every(({ key, name, chance, volume, seek }, index) => {
    const sound = authored[index];
    return key === sound.key && name === sound.name && chance === sound.chance && volume === sound.volume && seek === sound.seek;
  });
}

export async function installAudioOverrides(): Promise<void> {
  installLocalSoundMix({ choices: soundChoices, uploads: () => urls });
  try {
    const saved = await transact<SavedGroup[]>('readwrite', table => {
      const request = table.getAll() as IDBRequest<SavedGroup[]>;
      request.onsuccess = () => {
        for (const { effect, choices } of request.result) {
          if (fightSoundEffects.includes(effect) && isPublished(effect, choices)) table.delete(effect);
        }
      };
      return request;
    });
    for (const { effect, choices } of saved) {
      if (!fightSoundEffects.includes(effect) || isPublished(effect, choices)) continue;
      groups.set(effect, choices);
      for (const choice of choices) if (choice.file) urls.set(choice.key, URL.createObjectURL(choice.file));
    }
  } catch { /* The default mix is available even if the browser blocks IndexedDB. */ }
}

export async function publishAudioOverrides(): Promise<boolean> {
  const form = new FormData();
  const edits: Partial<Record<FightSoundEffect, SoundVariant[]>> = {};
  for (const [effect, choices] of groups) {
    if (isPublished(effect, choices)) continue;
    edits[effect] = choices.map(({ file, ...sound }) => {
      if (file) form.append(`file:${sound.key}`, file);
      return sound;
    });
  }
  if (!Object.keys(edits).length) return false;
  form.append('mix', JSON.stringify(edits));
  const response = await fetch('/__dev/audio', { method: 'POST', body: form });
  if (!response.ok) throw new Error(await response.text());
  return true;
}

export async function saveSoundChoices(effect: FightSoundEffect, choices: readonly EditableSound[]): Promise<void> {
  await transact('readwrite', table => table.put({ effect, choices }, effect));
  for (const previous of soundChoices(effect)) {
    const url = urls.get(previous.key);
    if (url && !choices.some(choice => choice.key === previous.key)) {
      URL.revokeObjectURL(url);
      urls.delete(previous.key);
    }
  }
  groups.set(effect, choices);
}

export const MAX_SOUND_VARIANTS = 100;

/** The edited chance stays fixed. Redistribute the rest proportionally, reserving 1% for every variant. */
export function balanceSoundChances(choices: readonly EditableSound[], key?: string, chance = 1): EditableSound[] {
  if (choices.length < 2) return choices.map(choice => ({ ...choice, chance: 100 }));
  const others = choices.filter(choice => choice.key !== key);
  const fixed = choices.length - others.length;
  const assigned = Math.max(100, Math.min((100 - others.length) * 100, Math.round(chance * 100)));
  const remainder = 10000 - (fixed ? assigned : 0) - others.length * 100;
  const adjustable = others.reduce((sum, choice) => sum + Math.max(0, choice.chance - 1), 0);
  let accumulated = 0, allocated = 0;
  return choices.map(choice => {
    if (choice.key === key) return { ...choice, chance: assigned / 100 };
    accumulated += adjustable > 0 ? Math.max(0, choice.chance - 1) / adjustable : 1 / others.length;
    const next = Math.round(accumulated * remainder);
    const chance = (100 + next - allocated) / 100;
    allocated = next;
    return { ...choice, chance };
  });
}

export async function addSoundChoice(scene: Phaser.Scene, effect: FightSoundEffect, file: File): Promise<void> {
  const choices = soundChoices(effect);
  if (choices.length >= MAX_SOUND_VARIANTS) throw new Error('Este grupo já tem 100 variantes.');
  const key = `sfx-local-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
  const url = URL.createObjectURL(file);
  try {
    if ('context' in scene.sound) {
      const context = scene.sound.context as AudioContext;
      const data = await context.decodeAudioData(await file.arrayBuffer())
        .catch(() => { throw new Error('O navegador não conseguiu abrir o áudio.'); });
      scene.cache.audio.add(key, data);
    } else await loadUploadedSound(scene, key, url);
    const newChoice: EditableSound = { key, name: file.name, volume: 100, chance: 100, file };
    await saveSoundChoices(effect, balanceSoundChances([...choices, newChoice], key, 100 / (choices.length + 1)));
    urls.set(key, url);
  } catch (error) {
    URL.revokeObjectURL(url);
    scene.cache.audio.remove(key);
    throw error;
  }
}

function loadUploadedSound(scene: Phaser.Scene, key: string, url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const event = `filecomplete-audio-${key}`;
    const complete = () => {
      scene.load.off(event, complete);
      scene.load.off('complete', complete);
      scene.events.off('shutdown', complete);
      if (scene.cache.audio.exists(key)) resolve();
      else reject(new Error('O navegador não conseguiu abrir o áudio.'));
    };
    scene.load.once(event, complete);
    scene.load.once('complete', complete);
    scene.events.once('shutdown', complete);
    scene.load.audio(key, url);
    scene.load.start();
  });
}
