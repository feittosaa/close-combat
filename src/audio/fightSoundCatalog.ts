import type Phaser from 'phaser';
import { audioAssetKey, baseFightSoundMix, fightSoundEffects, type FightSoundEffect, type SoundVariant } from './fightSoundDefaults';
import sourceMix from './fightSoundMix.json';

export { fightSoundEffects, type FightSoundEffect, type SoundVariant } from './fightSoundDefaults';

const files = import.meta.glob<string>('../assets/audio/effects/*.{wav,mp3,ogg,flac,m4a,aac,opus,webm}', { eager: true, query: '?url', import: 'default' });
const authored: Partial<Record<FightSoundEffect, readonly SoundVariant[]>> = sourceMix;
export const defaultFightSoundMix = (effect: FightSoundEffect): readonly SoundVariant[] => authored[effect] ?? baseFightSoundMix(effect);

interface LocalSoundMix {
  choices(effect: FightSoundEffect): readonly SoundVariant[];
  uploads(): Iterable<readonly [key: string, url: string]>;
}
let local: LocalSoundMix | undefined;
export function installLocalSoundMix(mix: LocalSoundMix): void { local = mix; }
export function fightSoundMix(effect: FightSoundEffect): readonly SoundVariant[] {
  return (import.meta.env.MODE === 'development' ? local?.choices(effect) : undefined) ?? defaultFightSoundMix(effect);
}

export function selectSoundVariant(choices: readonly SoundVariant[], random = Math.random()): SoundVariant | undefined {
  const total = choices.reduce((sum, { chance }) => sum + chance, 0);
  let remaining = Math.max(0, Math.min(random, 1 - Number.EPSILON)) * total;
  for (const choice of choices) {
    remaining -= choice.chance;
    if (remaining < 0) return choice;
  }
  return choices.at(-1);
}

export function preloadFightSounds(scene: Phaser.Scene): void {
  const used = new Set(fightSoundEffects.flatMap(effect => fightSoundMix(effect).map(choice => choice.key)));
  for (const [path, url] of Object.entries(files)) {
    const key = audioAssetKey(path.split('/').pop()!);
    if (key && used.has(key) && !scene.cache.audio.exists(key)) scene.load.audio(key, [{ url, type: path.slice(path.lastIndexOf('.') + 1) }]);
  }
  if (import.meta.env.MODE === 'development') {
    for (const [key, url] of local?.uploads() ?? []) {
      if (!scene.cache.audio.exists(key)) scene.load.audio(key, url);
    }
  }
}
