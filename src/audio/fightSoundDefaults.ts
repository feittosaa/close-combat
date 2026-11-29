const variants = {
  block: ['block_1'], perfect_block: ['perfect_block_1', 'perfect_block_2'],
  hit: ['hit_1', 'hit_2', 'hit_3'],
  heavy_hit: ['heavy_hit_1', 'heavy_hit_2', 'heavy_hit_3', 'heavy_hit_4'],
  magical_arms: ['magical_arms_1', 'magical_arms_2'], magical_shot: ['magical_shot_1', 'magical_shot_2', 'magical_shot_3', 'magical_shot_4'],
  landing: ['landing_1', 'landing_2', 'landing_3', 'landing_4', 'landing_5'], counter_hit: ['counter_hit_1', 'counter_hit_2', 'counter_hit_3'],
  steps: ['steps_1', 'steps_2', 'steps_3', 'steps_4', 'steps_5'],
  heavy_step: ['heavy_step_1', 'heavy_step_2', 'heavy_step_3', 'heavy_step_4'],
  sm0g_step: ['heavy_step_1', 'heavy_step_2', 'heavy_step_3', 'heavy_step_4'],
  magic_explosion: ['magic_explosion_1', 'magic_explosion_2'], start_fight: ['start_fight_1', 'start_fight_2', 'start_fight_3'],
  push_hit: ['push_hit_1', 'push_hit_2'],
  grab: ['grab_1', 'grab_2'], throw: ['throw_1', 'throw_2'],
  kick_on_the_ground: ['kick_on_the_ground_1', 'kick_on_the_ground_2'],
  air_dash: ['air_dash_1', 'air_dash_2', 'air_dash_3', 'air_dash_4'],
  lace_error: ['lace_error'], ultimate_ready: ['ultimate_ready'], round_start: ['round_start'], final_round: ['final_round'],
  victory: ['victory'], defeat: ['defeat'],
  lace_draw: ['lace_draw'], lace_catch: ['lace_catch'], pistol_draw: ['pistol_draw'],
  ultimate_activation: ['ultimate_activation'], lose_arcade_mode: ['lose_arcade_mode'], round_timeout: ['round_timeout'],
  round_win: ['round_win'], urgent_10_seconds_left: ['urgent_10_seconds_left'],
  tomato_light_release: [], tomato_heavy_release: [], flying_kick: [], rake_spin: [], crow_flock: [],
  sm0g_headbutt: [], sm0g_slam: [], wall_bounce: [], sm0g_rapid_punch: [],
  grab_spinning: ['grab_spinning_1', 'grab_spinning_2'],
  dynamite_light: [], dynamite_throw: [],
  jump: [], whiff_punch: [], whiff_kick: [], air_recovery: [], body_fall: [], getup: [],
  rage_buff: [], rush: [], knockout: [], combo_breaker: ['combo_breaker_1', 'combo_breaker_2'],
} as const;
export type FightSoundEffect = keyof typeof variants;
const volumes: Partial<Record<FightSoundEffect, number>> = {
  air_dash: 20, magical_shot: 39.2, magical_arms: 80, steps: 20, heavy_step: 20, sm0g_step: 60,
  hit: 115, heavy_hit: 115, block: 115, perfect_block: 115,
};
// Keep 25 ms before each measured waveform peak to retain the impact's attack.
const impactSeek: Readonly<Record<string, number>> = {
  heavy_hit_1: .295, heavy_hit_2: .022, heavy_hit_3: .606, heavy_hit_4: .400,
  landing_1: .275, landing_2: .386, landing_3: .510, landing_4: .405, landing_5: .989,
  heavy_step_1: .205, heavy_step_2: .215, heavy_step_3: .215,
  lace_error: .415,
  steps_5: .315, air_dash_1: .135, air_dash_3: .385, air_dash_4: .135,
  magical_shot_3: .215, magical_shot_4: .245, magical_arms_1: .365,
  push_hit_1: .495, push_hit_2: .285, counter_hit_3: .285,
  grab_1: .325, grab_2: .225,
  block_1: .045, hit_3: .045, counter_hit_1: .065, counter_hit_2: .025,
  steps_1: .045, air_dash_2: .085, magical_shot_1: .035, magical_shot_2: .095,
  lace_draw: .065, lace_catch: .065, kick_on_the_ground_2: .015, magic_explosion_1: .015,
};
export interface SoundVariant {
  key: string;
  name: string;
  chance: number;
  volume: number;
  seek?: number;
}

export const fightSoundEffects = Object.keys(variants) as FightSoundEffect[];
const defaults = new Map(fightSoundEffects.map(effect => {
  const names = variants[effect];
  const weights = (names.length === 5 ? [50, 25, 15, 5, 5] : [50, 25, 15, 10]).slice(0, names.length);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cumulative = 0, assigned = 0;
  const choices = names.map((name, index): SoundVariant => {
    cumulative += weights[index];
    const next = Math.round(10000 * cumulative / total);
    const chance = (next - assigned) / 100;
    assigned = next;
    const seek = impactSeek[name];
    return { key: `sfx-${name}`, name: `${name}.wav`, chance, volume: volumes[effect] ?? 100, ...(seek ? { seek } : {}) };
  });
  return [effect, choices];
}));

export const baseFightSoundMix = (effect: FightSoundEffect): readonly SoundVariant[] => defaults.get(effect)!;

export function audioAssetKey(filename: string): string | undefined {
  if (!/\.(wav|mp3|ogg|flac|m4a|aac|opus|webm)$/i.test(filename)) return undefined;
  return `sfx-${filename.slice(0, filename.lastIndexOf('.'))}`;
}

