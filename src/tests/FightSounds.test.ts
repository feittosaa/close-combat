import { afterEach, expect, it, vi } from 'vitest';
import { FightSounds } from '../audio/FightSounds';
import { defaultFightSoundMix, fightSoundEffects, selectSoundVariant } from '../audio/fightSoundCatalog';
import { balanceSoundChances } from '../dev/audioOverrides';
import { Simulation } from '../engine/simulation/Simulation';
import { createGameConfig } from '../engine/data/gameConfig';
import { texas } from '../engine/data/fighters/texas';
import { bob } from '../engine/data/fighters/bob';
import { sm0g } from '../engine/data/fighters/sm0g';
import type { FrameInput } from '../input/types';

vi.mock('../audio/fightSoundMix.json', () => ({ default: {} }));

afterEach(() => vi.restoreAllMocks());

it('announces the round, dashes, full rage, and final result only once per event', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
  const snapshot = new Simulation(createGameConfig(1024,576)).snapshot();
  sounds.prepareRound(snapshot); sounds.prepareRound(snapshot);
  expect(play.mock.calls.filter(call => call[0] === 'sfx-round_start')).toHaveLength(1);
  snapshot.characters[0].mode = 'dashing'; snapshot.characters[0].grounded = true;
  snapshot.characters[0].rage = snapshot.characters[0].maxRage;
  sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call => call[0] === 'sfx-dash_1')).toHaveLength(0);
  snapshot.characters[0].mode = 'airborne'; sounds.observe(snapshot);
  snapshot.characters[0].mode = 'dashing'; snapshot.characters[0].grounded = false; sounds.observe(snapshot);
  expect(play).toHaveBeenCalledWith('sfx-air_dash_1', {volume:.2,seek:.135});
  expect(play.mock.calls.filter(call => call[0] === 'sfx-ultimate_ready')).toHaveLength(1);
  snapshot.phase = 'round-over'; snapshot.roundWinnerId = 'player-1'; snapshot.roundWins = [2,0];
  sounds.observe(snapshot); snapshot.elapsedFrames += 160; sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call => call[0] === 'sfx-victory')).toHaveLength(1);
});

it('attenuates both prefilled rage cues on each tutorial reset and keeps earned rage at full gain', () => {
  const play = vi.fn();
  const sounds = new FightSounds({ cache: { audio: { exists: () => true } }, sound: { play } } as never, true);
  const sim = new Simulation(createGameConfig(1024, 576), [bob, texas], { training: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    sim.resetMatch();
    sim.fillTrainingRage();
    sounds.reset();
    const snapshot = sim.snapshot();
    sounds.observe(snapshot, 0.2);
    expect(play.mock.calls).toEqual(Array(2).fill(['sfx-ultimate_ready', { volume: 0.2 }]));
    play.mockClear();
    snapshot.characters[0].rage = 0;
    sounds.observe(snapshot, 0.2);
    snapshot.characters[0].rage = snapshot.characters[0].maxRage;
    sounds.observe(snapshot, 0.2);
    expect(play.mock.calls).toEqual([['sfx-ultimate_ready', { volume: 1 }]]);
    play.mockClear();
  }
});

it('uses heavy footsteps only for SM0G-000 and plays each SM0G-000 step when a foot lands', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
  const snapshot = new Simulation(createGameConfig(1024,576)).snapshot();
  snapshot.characters[0].fighterId = 'sm0g';
  snapshot.characters[0].mode = 'moving'; snapshot.characters[1].mode = 'moving';
  sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.map(call => call[0])).toEqual(['sfx-heavy_step_1', 'sfx-steps_1']);
  expect(play).toHaveBeenCalledWith('sfx-heavy_step_1', {volume:.6, seek:.205});
  expect(play).toHaveBeenCalledWith('sfx-steps_1', {volume:.2,seek:.045});
  snapshot.frame += 20; sounds.observe(snapshot);
  expect(play.mock.calls.map(call => call[0])).toEqual(['sfx-heavy_step_1', 'sfx-steps_1', 'sfx-steps_1']);
  snapshot.frame += 1; sounds.observe(snapshot);
  expect(play.mock.calls.filter(call => call[0] === 'sfx-heavy_step_1')).toHaveLength(2);
});

it('plays one explosion sound when dynamite expires without a hit', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
  const snapshot = new Simulation(createGameConfig(1024,576)).snapshot();
  sounds.observe(snapshot);
  snapshot.explosions = [{x:100, y:100, kind:'dynamite', id:42, remainingFrames:12}];
  sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call => call[0] === 'sfx-magic_explosion_1')).toHaveLength(1);
});

it('plays the arcade loss only when the player loses the match', () => {
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true, true);
  const snapshot = new Simulation(createGameConfig(1024,576)).snapshot();
  snapshot.phase = 'match-over'; snapshot.matchWinnerId = 'player-2';
  sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call => call[0] === 'sfx-lose_arcade_mode')).toHaveLength(1);
});

it('selects variants with the requested weights, normalized for fewer files', () => {
  expect([.01,.51,.76,.91].map(value => selectSoundVariant(defaultFightSoundMix('heavy_hit'), value)?.key))
    .toEqual(['sfx-heavy_hit_1', 'sfx-heavy_hit_2', 'sfx-heavy_hit_3', 'sfx-heavy_hit_4']);
  expect([.65,.68].map(value => selectSoundVariant(defaultFightSoundMix('grab'), value)?.key)).toEqual(['sfx-grab_1', 'sfx-grab_2']);
  expect([.49,.50,.75,.90,.95].map(value => selectSoundVariant(defaultFightSoundMix('steps'), value)?.key))
    .toEqual(['sfx-steps_1', 'sfx-steps_2', 'sfx-steps_3', 'sfx-steps_4', 'sfx-steps_5']);
});

it('keeps every mix at 100% and reserves at least 1% for each edited variant', () => {
  for (const effect of fightSoundEffects) {
    const defaults = defaultFightSoundMix(effect);
    if (!defaults.length) continue;
    expect(defaults.reduce((sum, sound) => sum + Math.round(sound.chance * 100), 0)).toBe(10000);
  }
  const steps = defaultFightSoundMix('steps');
  const max = balanceSoundChances(steps, steps[0].key, 100);
  expect(max.map(sound => sound.chance)).toEqual([96, 1, 1, 1, 1]);
  const min = balanceSoundChances(max, steps[0].key, 0);
  expect(min.map(sound => sound.chance)).toEqual([1, 24.75, 24.75, 24.75, 24.75]);
  expect(selectSoundVariant(min, .009)?.key).toBe(steps[0].key);
  expect(selectSoundVariant(min, .01)?.key).toBe(steps[1].key);
});

it('rebalances additions and removals, including a silent group', () => {
  const [original] = defaultFightSoundMix('block');
  const imported = { key: 'local', name: 'local.wav', chance: 100, volume: 75 };
  const choices = balanceSoundChances([original, imported], imported.key, 50);
  expect(choices.map(sound => sound.chance)).toEqual([50, 50]);
  expect(selectSoundVariant(choices, .5)?.volume).toBe(75);
  expect(balanceSoundChances(choices.slice(1))).toEqual([imported]);
  expect(selectSoundVariant(balanceSoundChances([]))).toBeUndefined();
});

it('plays lasso and body fall sounds once at their corresponding transitions', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
  const sim = new Simulation(createGameConfig(1024,576),[texas,bob],{training:true,initialDistance:65});
  const neutral: FrameInput = {direction:'N',buttons:new Set()};
  sim.stepFrame([{direction:'N',buttons:new Set(['1','3'])},neutral]); sounds.observe(sim.snapshot());
  for(let tick=0; tick<150; tick++) { sim.stepFrame([neutral,neutral]); sounds.observe(sim.snapshot()); }
  expect(play.mock.calls.filter(call=>call[0]==='sfx-lace_draw')).toHaveLength(1);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-lace_catch')).toHaveLength(1);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-grab_1')).toHaveLength(1);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-throw_1')).toHaveLength(1);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-heavyfall_1')).toHaveLength(1);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-landing_1')).toHaveLength(0);
});

it('plays takeoff and landing for a jump and a swish only for a missed punch', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({ cache: { audio: { exists: () => true } }, sound: { play } } as never, true);
  const sim = new Simulation(createGameConfig(1024, 576), [bob, bob], { training: true, initialDistance: 350 });
  const neutral: FrameInput = { direction: 'N', buttons: new Set() };
  const tick = (input = neutral, target = neutral) => {
    sim.stepFrame([input, target]);
    const snapshot = sim.snapshot();
    const played = play.mock.calls.length;
    sounds.observe(snapshot);
    if (play.mock.calls.slice(played).some(([key]) => key === 'sfx-missedpunch')) {
      const move = bob.moves.find(candidate => candidate.id === 'light-punch')!;
      expect(snapshot.characters[0].attack?.elapsedFrames).toBe(move.startup + move.activeFrames - 1);
    }
  };
  tick({ ...neutral, direction: 'U' });
  for (let i = 0; i < 90; i++) tick();
  tick({ ...neutral, buttons: new Set(['1']) });
  for (let i = 0; i < 60; i++) tick();
  expect(play.mock.calls.map(([key]) => key)).toEqual(['sfx-jumptakeoff', 'sfx-landing_1', 'sfx-missedpunch']);
  expect(play).toHaveBeenCalledWith('sfx-missedpunch', { volume: .15, seek: .555 });

  for (const direction of ['N', 'B'] as const) {
    play.mockClear();
    sim.resetMatch(59);
    sounds.reset();
    const target = { ...neutral, direction };
    tick({ ...neutral, buttons: new Set(['1']) }, target);
    for (let i = 0; i < 60; i++) tick(neutral, target);
    expect(play).not.toHaveBeenCalledWith('sfx-missedpunch', expect.anything());
    expect(play.mock.calls.some(([key]) => /sfx-(hit|block|perfect_block)_1/.test(key))).toBe(true);
  }
});

it.each([
  ['1', 'headbutt_grab'],
  ['2', 'groundslam'],
] as const)('syncs the SM0G special on %s with its delayed impact after the grab', (button, asset) => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({ cache: { audio: { exists: () => true } }, sound: { play } } as never, true);
  const sim = new Simulation(createGameConfig(1024, 576), [sm0g, bob], { training: true, initialDistance: 65 });
  const neutral: FrameInput = { direction: 'N', buttons: new Set() };
  for (const direction of ['D', 'DF', 'F'] as const) {
    sim.stepFrame([{ direction, buttons: new Set(direction === 'F' ? [button] : []) }, neutral]);
    sounds.observe(sim.snapshot());
  }
  for (let i = 0; i < 100; i++) {
    sim.stepFrame([neutral, neutral]);
    const snapshot = sim.snapshot();
    const played = play.mock.calls.filter(([key]) => key === `sfx-${asset}`).length;
    sounds.observe(snapshot);
    if (snapshot.hitEvents.length) expect(play).not.toHaveBeenCalledWith(`sfx-${asset}`, expect.anything());
    if (played === 0 && play.mock.calls.some(([key]) => key === `sfx-${asset}`)) {
      expect(snapshot.characters[1].health).toBeLessThan(snapshot.characters[1].maxHealth);
      expect(snapshot.characters[1].grabImpact).toBeDefined();
    }
  }
  expect(play.mock.calls.filter(([key]) => key === `sfx-${asset}`)).toHaveLength(1);
});

it('loops the rake only while Bob is spinning and ends it before recovery', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const loop = { play: vi.fn(), pause: vi.fn(), resume: vi.fn(), destroy: vi.fn() };
  const add = vi.fn(() => loop);
  const sounds = new FightSounds({ cache: { audio: { exists: () => true } }, sound: { add, play: vi.fn() } } as never, true);
  const sim = new Simulation(createGameConfig(1024, 576), [bob, bob], { training: true });
  sim.fillTrainingRage();
  const neutral: FrameInput = { direction: 'N', buttons: new Set() };
  sim.stepFrame([{ ...neutral, ultimate: true }, neutral]);
  sounds.observe(sim.snapshot());
  expect(add).not.toHaveBeenCalled();
  for (let i = 0; i < 200 && add.mock.calls.length === 0; i++) {
    sim.stepFrame([neutral, neutral]);
    sounds.observe(sim.snapshot());
  }
  expect(add).toHaveBeenCalledExactlyOnceWith('sfx-whirlwind_rake_1');
  expect(loop.play).toHaveBeenCalledExactlyOnceWith({ loop: true, volume: .45, seek: 0 });
  sounds.setPaused(true);
  sounds.setPaused(false);
  expect(loop.pause).toHaveBeenCalledTimes(1);
  expect(loop.resume).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 200 && sim.snapshot().characters[0].mode !== 'recovery'; i++) {
    sim.stepFrame([neutral, neutral]);
    sounds.observe(sim.snapshot());
    if (sim.snapshot().characters[0].mode !== 'recovery') expect(loop.destroy).not.toHaveBeenCalled();
  }
  expect(sim.snapshot().characters[0]).toMatchObject({ mode: 'recovery', attack: { moveId: 'rake-ultimate' } });
  expect(loop.destroy).toHaveBeenCalledTimes(1);
  sounds.reset();
  expect(loop.destroy).toHaveBeenCalledTimes(1);
});

it.each([
  { fighter: sm0g, key: 'sfx-grab_spinning_1', distance: 56, normalEnd: true },
  { fighter: sm0g, key: 'sfx-grab_spinning_1', distance: 56, normalEnd: false },
  { fighter: bob, key: 'sfx-crows_1', distance: 300, normalEnd: true },
])('bounds $key to its phase (normal end: $normalEnd)', ({ fighter, key, distance, normalEnd }) => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const sound = { play: vi.fn(), destroy: vi.fn() };
  const add = vi.fn(() => sound);
  const sounds = new FightSounds({ cache: { audio: { exists: () => true } }, sound: { add, play: vi.fn() } } as never, true);
  const sim = new Simulation(createGameConfig(1024, 576), [fighter, bob], { training: true, initialDistance: distance });
  sim.fillTrainingRage();
  const neutral: FrameInput = { direction: 'N', buttons: new Set() };
  const step = (input = neutral) => {
    sim.stepFrame([input, neutral]);
    const snapshot = sim.snapshot();
    sounds.observe(snapshot);
    return snapshot;
  };
  if (fighter === sm0g) step({ ...neutral, ultimate: true });
  else for (const [index, direction] of (['B', 'F', 'B', 'F'] as const).entries()) {
    step({ direction, buttons: new Set(index === 3 ? ['1', '2'] : []) });
  }
  expect(add).not.toHaveBeenCalled();
  for (let i = 0; i < 250 && !add.mock.calls.length; i++) step();
  expect(add).toHaveBeenCalledExactlyOnceWith(key);
  if (!normalEnd) sounds.reset();
  else {
    let snapshot = sim.snapshot();
    for (let i = 0; i < 300 && !sound.destroy.mock.calls.length; i++) snapshot = step();
    if (fighter === sm0g) expect(snapshot.characters[0].attack?.elapsedFrames).toBe(20 + 68);
    else expect(snapshot.projectiles.some(projectile => projectile.visual === 'crow')).toBe(false);
  }
  expect(sound.destroy).toHaveBeenCalledTimes(1);
});

it('plays the missed lasso sound as soon as the active frames end', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
  const sim = new Simulation(createGameConfig(1024,576),[texas,bob],{training:true,initialDistance:400});
  const neutral: FrameInput = {direction:'N',buttons:new Set()};
  sim.stepFrame([{direction:'N',buttons:new Set(['1','3'])},neutral]); sounds.observe(sim.snapshot());
  for (let i=0; i<100 && !play.mock.calls.some(call => call[0] === 'sfx-lace_error'); i++) {
    sim.stepFrame([neutral,neutral]); sounds.observe(sim.snapshot());
  }
  expect(sim.snapshot().characters[0].attack?.moveId).toBe('throw-13');
  expect(play).toHaveBeenCalledWith('sfx-lace_error', {volume:1, seek:.415});
  for (let i=0; i<80; i++) { sim.stepFrame([neutral,neutral]); sounds.observe(sim.snapshot()); }
  expect(play.mock.calls.filter(call => call[0] === 'sfx-lace_error')).toHaveLength(1);
});

it('plays a heavy step once at the Texas stomp and when her ground dash finishes', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
  const sim = new Simulation(createGameConfig(1024,576),[texas,bob],{training:true,initialDistance:300});
  const neutral: FrameInput = {direction:'N',buttons:new Set()};
  sim.stepFrame([{direction:'N',buttons:new Set(['3'])},neutral]); sounds.observe(sim.snapshot());
  for (let i=0; i<40; i++) { sim.stepFrame([neutral,neutral]); sounds.observe(sim.snapshot()); }
  expect(play.mock.calls.filter(call => call[0] === 'sfx-heavy_step_1')).toHaveLength(1);
  const snapshot = sim.snapshot();
  snapshot.characters[0].mode = 'dashing'; sounds.observe(snapshot);
  snapshot.characters[0].mode = 'neutral'; sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call => call[0] === 'sfx-heavy_step_1')).toHaveLength(2);
});

it.each([[.1, 'landing_1', .275], [.6, 'landing_2', .386], [.85, 'landing_3', .510], [.92, 'landing_4', .405], [.97, 'landing_5', .989]] as const)(
  'aligns landing variant %s to its measured impact', (random, name, seek) => {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    const play = vi.fn();
    const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
    const snapshot = new Simulation(createGameConfig(1024,576)).snapshot();
    snapshot.characters[0].grounded = false; sounds.observe(snapshot);
    snapshot.characters[0].grounded = true; sounds.observe(snapshot); sounds.observe(snapshot);
    expect(play).toHaveBeenCalledOnce();
    expect(play).toHaveBeenCalledWith(`sfx-${name}`, {volume:1, seek});
  },
);

it('plays taunt, ultimate and round cues once, with the victory cue delayed', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
  const sim = new Simulation(createGameConfig(1024,576),[texas,bob],{training:true});
  const snapshot = sim.snapshot();
  snapshot.characters[0].tauntStartedFrame = 1;
  sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-pistol_draw')).toHaveLength(0);
  snapshot.elapsedFrames=41; sounds.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-pistol_draw')).toHaveLength(0);
  snapshot.elapsedFrames=42; sounds.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-pistol_draw')).toHaveLength(1);
  snapshot.ultimateActivation = {ownerIds:['player-1'],elapsedFrames:0,remainingFrames:149};
  sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-ultimate_activation')).toHaveLength(1);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-pistol_draw')).toHaveLength(1);
  snapshot.elapsedFrames=84; sounds.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-pistol_draw')).toHaveLength(2);
  snapshot.phase='round-over'; snapshot.roundEndReason='knockout'; snapshot.roundWinnerId='player-1'; snapshot.elapsedFrames=100;
  sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.some(call=>call[0]==='sfx-knockout_lose')).toBe(false);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-round_win')).toHaveLength(0);
  snapshot.elapsedFrames=145; sounds.observe(snapshot); sounds.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-round_win')).toHaveLength(1);
});

it('plays both ultimate cues and delayed draws when both fighters activate together', () => {
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
  const sim = new Simulation(createGameConfig(1024,576),[texas,texas],{training:true});
  sim.fillTrainingRage();
  const ultimate = {direction:'N' as const,buttons:new Set<'1'>(),ultimate:true};
  const neutral = {direction:'N' as const,buttons:new Set<'1'>()};
  sim.stepFrame([ultimate,ultimate]);
  expect(sim.snapshot().ultimateActivation?.ownerIds).toEqual(['player-1','player-2']);
  sounds.observe(sim.snapshot()); sounds.observe(sim.snapshot());
  expect(play.mock.calls.filter(call=>call[0]==='sfx-ultimate_activation')).toHaveLength(2);
  for (let i=0;i<42;i++) { sim.stepFrame([neutral,neutral]); sounds.observe(sim.snapshot()); }
  expect(play.mock.calls.filter(call=>call[0]==='sfx-pistol_draw')).toHaveLength(2);
});

it('plays the same arms, draw and shot cues for each fighter when both ultimates run together', () => {
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
  const sim = new Simulation(createGameConfig(1024,576),[texas,texas],{training:true,initialDistance:200});
  sim.fillTrainingRage();
  const ultimate = {direction:'N' as const,buttons:new Set<'1'>(),ultimate:true};
  const neutral = {direction:'N' as const,buttons:new Set<'1'>()};
  sim.stepFrame([ultimate,ultimate]);
  for (let i=0;i<500;i++) { sim.stepFrame([neutral,neutral]); sounds.observe(sim.snapshot()); }
  const count = (prefix:string) => play.mock.calls.filter(call=>String(call[0]).startsWith(prefix)).length;
  expect(count('sfx-pistol_draw')).toBe(2);
  expect(count('sfx-magical_arms')).toBe(2);
  expect(count('sfx-magical_shot') % 2).toBe(0);
});

it('warns at ten seconds once in normal play, but never in training', () => {
  const play = vi.fn();
  const scene = {cache:{audio:{exists:()=>true}},sound:{play}} as never;
  const snapshot = new Simulation(createGameConfig(1024,576)).snapshot();
  const sounds = new FightSounds(scene), training = new FightSounds(scene,true);
  snapshot.roundFramesRemaining = 601; sounds.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-urgent_10_seconds_left')).toHaveLength(0);
  snapshot.roundFramesRemaining = 600; sounds.observe(snapshot); sounds.observe(snapshot); training.observe(snapshot);
  expect(play.mock.calls.filter(call=>call[0]==='sfx-urgent_10_seconds_left')).toHaveLength(1);
});

it('uses available light-hit files and the counter and push cues', () => {
  vi.spyOn(Math, 'random').mockReturnValue(.97);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
  const snapshot = new Simulation(createGameConfig(1024,576),[texas,bob]).snapshot();
  const event = {attackerId:'player-1',targetId:'player-2',moveId:'light-punch',damage:20,outcome:'hit' as const,
    pushback:0,attackerRecoveryFrames:0,defenderStunFrames:0,frameAdvantage:0,context:'counter-hit' as const};
  snapshot.hitEvents = [event]; sounds.observe(snapshot);
  expect(play).toHaveBeenCalledWith('sfx-hit_3', {volume:1.15,seek:.045});
  expect(play).toHaveBeenCalledWith('sfx-counter_hit_3', {volume:1,seek:.285});
  snapshot.hitEvents = [{...event,moveId:'push-away',context:undefined}]; sounds.observe(snapshot);
  expect(play).toHaveBeenCalledWith('sfx-push_hit_2', {volume:1,seek:.285});
});

it.each([[.1, 'heavy_hit_1', .295], [.6, 'heavy_hit_2', .022], [.8, 'heavy_hit_3', .606], [.97, 'heavy_hit_4', .4]] as const)(
  'aligns heavy-hit variant %s to its measured impact', (random, name, seek) => {
    vi.spyOn(Math, 'random').mockReturnValue(random);
    const play = vi.fn();
    const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
    const snapshot = new Simulation(createGameConfig(1024,576),[bob,bob]).snapshot();
    snapshot.hitEvents = [{attackerId:'player-1',targetId:'player-2',moveId:'heavy-punch',damage:35,outcome:'hit',
      pushback:0,attackerRecoveryFrames:0,defenderStunFrames:0,frameAdvantage:0}];
    sounds.observe(snapshot);
    expect(play).toHaveBeenCalledWith(`sfx-${name}`, {volume:1.15, ...(seek ? {seek} : {})});
  },
);

it('plays a hit cue even when the training target is already depleted', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never, true);
  const snapshot = new Simulation(createGameConfig(1024,576),[bob,bob]).snapshot();
  snapshot.characters[1].health = 0;
  snapshot.hitEvents = [{attackerId:'player-1',targetId:'player-2',moveId:'light-punch',damage:20,outcome:'hit',
    pushback:0,attackerRecoveryFrames:0,defenderStunFrames:0,frameAdvantage:0}];
  sounds.observe(snapshot);
  expect(play).toHaveBeenCalledWith('sfx-hit_1', {volume:1.15});
});

it('cancels a delayed pistol draw if the taunt is interrupted', () => {
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
  const snapshot = new Simulation(createGameConfig(1024,576),[texas,bob]).snapshot();
  snapshot.characters[0].tauntStartedFrame = 1; sounds.observe(snapshot);
  snapshot.characters[0].tauntStartedFrame = undefined; snapshot.elapsedFrames = 10; sounds.observe(snapshot);
  snapshot.elapsedFrames = 35; sounds.observe(snapshot);
  expect(play.mock.calls.some(call => call[0] === 'sfx-pistol_draw')).toBe(false);
});

it.each(['hit','block'] as const)('plays magic and %s once per simulation event', outcome => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play=vi.fn();
  const sounds=new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
  const sim=new Simulation(createGameConfig(1024,576),[texas,bob],{training:true,initialDistance:65});
  const neutral:FrameInput={direction:'N',buttons:new Set()};
  const guard:FrameInput={direction:outcome==='block'?'B':'N',buttons:new Set()};
  const attack:FrameInput={direction:'N',buttons:new Set(['1'])};
  sim.stepFrame([attack,guard]);sounds.observe(sim.snapshot());
  for(let i=0;i<80;i++){sim.stepFrame([neutral,guard]);sounds.observe(sim.snapshot());}
  const keys=play.mock.calls.map(call=>call[0]);
  expect(keys.filter(key=>key==='sfx-magical_shot_1')).toHaveLength(1);
  expect(keys.filter(key=>key==='sfx-magical_arms_1')).toHaveLength(1);
  expect(keys.filter(key=>key===`sfx-${outcome}_1`)).toHaveLength(1);
  expect(play).toHaveBeenCalledWith('sfx-magical_shot_1', {volume:.392,seek:.035});
  expect(play).toHaveBeenCalledWith('sfx-magical_arms_1', {volume:.8,seek:.365});
  expect(play).toHaveBeenCalledWith(`sfx-${outcome}_1`, {volume:1.15,...(outcome === 'block' ? {seek:.045} : {})});
  expect(keys.some(key=>key.startsWith('sfx-perfect_block'))).toBe(false);
});

it('plays the three grab shots separately while the defender is captured', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const play = vi.fn();
  const sounds = new FightSounds({cache:{audio:{exists:()=>true}},sound:{play}} as never);
  const sim = new Simulation(createGameConfig(1024,576),[texas,bob],{training:true,initialDistance:65});
  const neutral: FrameInput = {direction:'N',buttons:new Set()};
  sim.stepFrame([{direction:'N',buttons:new Set(['2','4'])},neutral]); sounds.observe(sim.snapshot());
  for (let tick=0;tick<110;tick++) { sim.stepFrame([neutral,neutral]); sounds.observe(sim.snapshot()); }
  expect(play.mock.calls.filter(call => call[0] === 'sfx-magical_shot_1')).toHaveLength(3);
});
