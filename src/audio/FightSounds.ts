import { RAGE_LEVEL } from '../engine/combat/rage';
import type Phaser from 'phaser';
import type { CharacterState } from '../engine/characters/CharacterState';
import type { SimulationSnapshot } from '../engine/simulation/Simulation';
import { getCharacterById } from '../engine/data/characters';
import { getTexasSpriteLayers } from '../rendering/animations/texasSprites';
import { TEXAS_GRAB_SHOTS } from '../engine/combat/texasGrab';
import { SM0G_ULTIMATE_SPIN_FRAMES } from '../engine/combat/ultimateActivation';
import { effectGain } from './audioSettings';
import { getSm0gPose } from '../rendering/animations/sm0gSprites';

import { fightSoundMix, selectSoundVariant, type FightSoundEffect } from './fightSoundCatalog';

const PISTOL_DRAW_DELAY = 42;
const rageSounds = { buff: 'rage_buff', breaker: 'combo_breaker' } as const;
type UltimateSound = 'rake_spin' | 'crow_flock' | 'grab_spinning';
type SoundState = Pick<CharacterState, 'attack' | 'grounded' | 'rush' | 'rageAnimation' | 'airborneStartedFrame' |
  'wallBounceEffect' | 'grabImpact' | 'ultimateImpactFrame'> & { gettingUp: boolean };

/** Presentation-only observer, sampled after each simulation tick. */
export class FightSounds {
  private arms = new Map<string, boolean>();
  private projectiles = new Set<number>();
  private explosions = new Set<number>();
  private grabShots = new Set<string>();
  private previousFighters = new Map<string, SoundState>();
  private ultimateSounds = new Map<string, { effect: UltimateSound; sound: Phaser.Sound.BaseSound }>();
  private paused = false;
  private lastRageNotice = -1;
  private knockoutPlayed = false;
  private lastSteps = new Map<string, number>();
  private sm0gFootDrawing = new Map<string, number>();
  private lassoActive = new Set<string>();
  private lassoCaptures = new Map<string, number>();
  private grabCaptures = new Map<string, number>();
  private lassoHits = new Set<string>();
  private lassoMisses = new Set<string>();
  private kickFrames = new Map<string, number>();
  private dashing = new Set<string>();
  private ultimateReady = new Set<string>();
  private taunts = new Map<string, number>();
  private pendingDraws = new Map<string, { due: number; kind: 'taunt' | 'ultimate'; started?: number }>();
  private ultimateOwners = new Set<string>();
  private warned = false;
  private resultPlayed = false;
  private victoryAt?: number;
  private matchResultAt?: number;
  private round = 0;
  private announcedRound = 0;
  private arcadeLossPlayed = false;
  constructor(private readonly scene: Phaser.Scene, private readonly training = false, private readonly arcade = false, private readonly winsToFinish = 2) {}
  reset(): void {
    this.arms.clear(); this.projectiles.clear(); this.explosions.clear(); this.grabShots.clear(); this.previousFighters.clear(); this.lastSteps.clear(); this.sm0gFootDrawing.clear();
    for (const { sound } of this.ultimateSounds.values()) sound.destroy();
    this.ultimateSounds.clear();
    this.lastRageNotice = -1; this.knockoutPlayed = false;
    this.lassoActive.clear(); this.lassoCaptures.clear(); this.grabCaptures.clear(); this.lassoHits.clear(); this.lassoMisses.clear(); this.kickFrames.clear(); this.dashing.clear(); this.ultimateReady.clear(); this.taunts.clear(); this.pendingDraws.clear();
    this.ultimateOwners.clear(); this.warned = false; this.resultPlayed = false; this.victoryAt = undefined; this.matchResultAt = undefined; this.round = 0; this.announcedRound = 0; this.arcadeLossPlayed = false;
  }
  /** SM0G-000's feet land on two drawings of each walk cycle; the step sounds when one of them appears. */
  private sm0gStep(character: SimulationSnapshot['characters'][number], frame: number): void {
    const pose = getSm0gPose(character, frame);
    const landing = pose.name === 'walk' ? pose.drawing % 3 === 0 : pose.name === 'backward' && pose.drawing % 3 === 2;
    if (!landing) { this.sm0gFootDrawing.delete(character.characterId); return; }
    if (this.sm0gFootDrawing.get(character.characterId) !== pose.drawing) this.play('sm0g_step');
    this.sm0gFootDrawing.set(character.characterId, pose.drawing);
  }
  private play(effect: FightSoundEffect, gain = 1): void {
    const choice = selectSoundVariant(fightSoundMix(effect));
    if (choice && this.scene.cache.audio.exists(choice.key)) {
      this.scene.sound.play(choice.key, { volume: effectGain(choice.volume / 100 * gain), ...(choice.seek ? { seek: choice.seek } : {}) });
    }
  }
  setPaused(paused: boolean): void {
    this.paused = paused;
    for (const { sound } of this.ultimateSounds.values()) {
      if (paused) sound.pause();
      else sound.resume();
    }
  }
  private updateUltimateSound(character: CharacterState, snapshot: SimulationSnapshot): void {
    const { attack, characterId, fighterId, mode } = character;
    let effect: UltimateSound | undefined;
    if (snapshot.phase === 'fight' && !snapshot.ultimateActivation?.ownerIds.includes(characterId)) {
      if (fighterId === 'bob') {
        if (attack?.moveId === 'rake-ultimate' && (mode === 'startup' || mode === 'active')) effect = 'rake_spin';
        else if (snapshot.projectiles.some(projectile => projectile.ownerId === characterId && projectile.visual === 'crow')) effect = 'crow_flock';
      } else if (fighterId === 'sm0g' && attack?.moveId === 'ultimate-grab' && attack.hitOutcome === 'hit') {
        const startup = attack.startupFrames ?? getCharacterById(fighterId)!.moves.find(move => move.id === attack.moveId)!.startup;
        const spinFrame = attack.elapsedFrames - startup;
        if (spinFrame >= 0 && spinFrame < SM0G_ULTIMATE_SPIN_FRAMES) effect = 'grab_spinning';
      }
    }
    const previous = this.ultimateSounds.get(characterId);
    if (previous?.effect === effect) return;
    previous?.sound.destroy();
    this.ultimateSounds.delete(characterId);
    if (!effect) return;
    const choice = selectSoundVariant(fightSoundMix(effect));
    if (!choice || !this.scene.cache.audio.exists(choice.key)) return;
    const sound = this.scene.sound.add(choice.key);
    sound.play({ loop: effect === 'rake_spin', volume: effectGain(choice.volume / 100), seek: choice.seek ?? 0 });
    if (this.paused) sound.pause();
    this.ultimateSounds.set(characterId, { effect, sound });
  }
  private observeAttack(character: CharacterState, previous?: CharacterState['attack']): void {
    const attack = character.attack;
    if (!attack) return;
    const move = getCharacterById(character.fighterId)?.moves.find(candidate => candidate.id === attack.moveId);
    if (!move) return;
    const elapsed = attack.elapsedFrames;
    const newAttack = previous?.moveId !== attack.moveId || previous.elapsedFrames > elapsed;
    const priorElapsed = newAttack ? -1 : previous.elapsedFrames;
    const crossed = (frame: number): boolean => priorElapsed < frame && elapsed >= frame;
    const startup = attack.startupFrames ?? move.startup;

    if (move.projectile?.visual === 'dynamite' && newAttack) this.play('dynamite_light');
    if (attack.projectileId !== undefined && attack.projectileId !== previous?.projectileId) {
      switch (move.projectile?.visual) {
        case 'tomato': this.play(move.id === 'tomato-heavy' ? 'tomato_heavy_release' : 'tomato_light_release'); break;
        case 'dynamite': this.play('dynamite_throw'); break;
      }
    }
    if (character.fighterId === 'bob' && move.id.startsWith('flying-kick-') && crossed(startup)) this.play('flying_kick');
    if (character.fighterId === 'sm0g' && move.id === 'ultimate-soco' && crossed(move.movement?.from ?? startup)) this.play('sm0g_rapid_punch');
    if (!move.projectile && !attack.hasHit &&
        (move.category === 'basic' || move.category === 'crouching' || move.category === 'power')) {
      const activeEnd = startup + move.activeFrames;
      if (crossed(activeEnd - 1) && (move.id.includes('punch') || move.id === 'crouch-uppercut')) this.play('whiff_punch');
      if (crossed(activeEnd) && move.id.includes('kick')) this.play('whiff_kick');
    }
  }
  private observeFighter(character: CharacterState, snapshot: SimulationSnapshot): void {
    const { characterId, attack, grounded, rush, rageAnimation, airborneStartedFrame, wallBounceEffect,
      grabImpact, ultimateImpactFrame, mode } = character;
    const previous = this.previousFighters.get(characterId);
    const gettingUp = grounded && mode === 'knockdown' && character.remainingStateFrames <= 9 && !character.commandGrabbed;
    this.previousFighters.set(characterId, {
      attack: attack && { ...attack }, grounded, rush, rageAnimation, airborneStartedFrame,
      wallBounceEffect, grabImpact, ultimateImpactFrame, gettingUp,
    });
    if (mode === 'airborne' && character.airborneElapsedFrames === 1 && airborneStartedFrame !== previous?.airborneStartedFrame) this.play('jump');
    if (previous?.grounded === false && grounded) this.play(mode === 'knockdown' ? 'body_fall' : 'landing');
    if (ultimateImpactFrame !== undefined && ultimateImpactFrame !== previous?.ultimateImpactFrame) this.play('body_fall');
    if (gettingUp && !previous?.gettingUp) this.play('getup');
    if (grabImpact && grabImpact.frame !== previous?.grabImpact?.frame) this.play(grabImpact.kind === 'slam' ? 'sm0g_slam' : 'sm0g_headbutt');
    if (wallBounceEffect && wallBounceEffect.frame !== previous?.wallBounceEffect?.frame) this.play('wall_bounce');
    if (rageAnimation?.kind === 'air-recovery' && rageAnimation.startedFrame !== previous?.rageAnimation?.startedFrame) this.play('air_recovery');
    if (rush && !previous?.rush) this.play('rush');

    const activating = snapshot.ultimateActivation?.ownerIds.includes(characterId);
    if (!activating) this.observeAttack(character, previous?.attack);
    this.updateUltimateSound(character, snapshot);
  }
  prepareRound(snapshot: SimulationSnapshot): void {
    if (this.training || snapshot.round === this.announcedRound) return;
    this.announcedRound = snapshot.round;
    if (snapshot.round > 1 && snapshot.roundWins.every(wins => wins === this.winsToFinish - 1)) this.play('final_round');
    else this.play('round_start');
  }
  observe(snapshot: SimulationSnapshot, initialRageCueGain = 1): void {
    const firstObservation = snapshot.round !== this.round;
    if (firstObservation) {
      const announced = this.announcedRound;
      this.reset(); this.announcedRound = announced; this.round = snapshot.round;
      if (!this.training) this.play('start_fight');
    }
    if (!this.knockoutPlayed && snapshot.knockoutStartedAt !== undefined) {
      this.knockoutPlayed = true;
      this.play('knockout');
    }
    for (const notice of snapshot.effectNotices) {
      if (notice.id <= this.lastRageNotice) continue;
      this.lastRageNotice = notice.id;
      if (notice.kind === 'buff' || notice.kind === 'breaker') this.play(rageSounds[notice.kind]);
    }
    if (this.arcade && !this.arcadeLossPlayed && snapshot.phase === 'match-over' && snapshot.matchWinnerId === 'player-2') {
      this.arcadeLossPlayed = true; this.play('lose_arcade_mode');
    }
    if (!this.training && !this.warned && snapshot.phase === 'fight' && snapshot.roundFramesRemaining > 0 && snapshot.roundFramesRemaining <= 600) {
      this.warned = true; this.play('urgent_10_seconds_left');
    }
    if (!this.resultPlayed && snapshot.phase !== 'fight') {
      this.resultPlayed = true;
      if (snapshot.roundEndReason === 'time' || (snapshot.roundEndReason === 'draw' && snapshot.roundFramesRemaining === 0)) this.play('round_timeout');
      if (snapshot.roundWinnerId) this.victoryAt = snapshot.elapsedFrames + 45;
      if (snapshot.roundWinnerId && snapshot.roundWins.some(wins => wins >= this.winsToFinish)) this.matchResultAt = snapshot.elapsedFrames + 160;
    }
    if (this.victoryAt !== undefined && snapshot.elapsedFrames >= this.victoryAt) {
      this.victoryAt = undefined; this.play('round_win');
    }
    if (this.matchResultAt !== undefined && snapshot.elapsedFrames >= this.matchResultAt) {
      this.matchResultAt = undefined; this.play(snapshot.roundWinnerId === snapshot.characters[0].characterId ? 'victory' : 'defeat');
    }
    const owners = new Set(snapshot.ultimateActivation?.ownerIds ?? []);
    for (const ownerId of owners) if (!this.ultimateOwners.has(ownerId)) {
      this.play('ultimate_activation');
      if (snapshot.characters.find(character => character.characterId === ownerId)?.fighterId === 'texas') {
        this.pendingDraws.set(ownerId, { due: snapshot.elapsedFrames + PISTOL_DRAW_DELAY, kind: 'ultimate' });
      }
    }
    this.ultimateOwners = owners;
    const activeExplosions = new Set(snapshot.explosions.filter(explosion => explosion.kind === 'dynamite' && explosion.id !== undefined).map(explosion => explosion.id!));
    for (const id of activeExplosions) if (!this.explosions.has(id)) this.play('magic_explosion');
    this.explosions = activeExplosions;
    for (const event of snapshot.hitEvents) {
      if (event.outcome === 'block') { this.play(event.perfectBlock ? 'perfect_block' : 'block'); continue; }
      const attacker = snapshot.characters.find(character => character.characterId === event.attackerId);
      const move = attacker && getCharacterById(attacker.fighterId)?.moves.find(candidate => candidate.id === event.moveId);
      const heavy = move && (move.category === 'special' || move.category === 'ultimate' || move.input.buttons.includes('2') || move.input.buttons.includes('4'));
      if (move?.category === 'throw') { if (attacker?.fighterId !== 'texas') this.play('grab'); this.play('throw'); }
      if (event.moveId === 'crouch-heavy-kick' && attacker?.fighterId === 'texas') this.play('kick_on_the_ground');
      // The delayed headbutt and slam play at impact, after the capture.
      if (attacker?.fighterId !== 'sm0g' || !['grab-headbutt', 'grab-slam'].includes(event.moveId)) {
        this.play(event.moveId === 'push-away' && attacker?.fighterId === 'texas' ? 'push_hit' : heavy ? 'heavy_hit' : 'hit');
      }
      if (event.context === 'counter-hit') this.play('counter_hit');
    }
    for (const character of snapshot.characters) {
      const ready = character.maxRage > 0 && character.rage >= RAGE_LEVEL;
      if (ready && !this.ultimateReady.has(character.characterId)) this.play('ultimate_ready', firstObservation ? initialRageCueGain : 1);
      if (ready) this.ultimateReady.add(character.characterId); else this.ultimateReady.delete(character.characterId);
      if (character.mode === 'dashing') {
        if (!this.dashing.has(character.characterId) && !character.grounded) this.play('air_dash');
        this.dashing.add(character.characterId);
      } else if (this.dashing.delete(character.characterId) && character.fighterId === 'texas' && character.grounded &&
        this.previousFighters.get(character.characterId)?.grounded === true && snapshot.phase === 'fight') this.play('heavy_step');
      this.observeFighter(character, snapshot);
      if (snapshot.phase === 'fight' && character.grounded && character.mode === 'moving') {
        if (character.fighterId === 'sm0g') this.sm0gStep(character, snapshot.frame);
        else {
          const last = this.lastSteps.get(character.characterId);
          if (last === undefined || snapshot.frame - last >= 20 || snapshot.frame < last) {
            this.play('steps');
            this.lastSteps.set(character.characterId, snapshot.frame);
          }
        }
      } else { this.lastSteps.delete(character.characterId); this.sm0gFootDrawing.delete(character.characterId); }
      if (character.fighterId !== 'texas') continue;
      const attack = character.attack;
      if (attack?.moveId === 'light-kick') {
        const previous = this.kickFrames.get(character.characterId);
        const impact = attack.startupFrames ?? getCharacterById('texas')!.moves.find(move => move.id === 'light-kick')!.startup;
        if (attack.elapsedFrames >= impact && (previous === undefined || previous < impact || previous > attack.elapsedFrames)) this.play('heavy_step');
        this.kickFrames.set(character.characterId, attack.elapsedFrames);
      } else this.kickFrames.delete(character.characterId);
      if (character.tauntStartedFrame !== undefined && this.taunts.get(character.characterId) !== character.tauntStartedFrame) {
        this.taunts.set(character.characterId, character.tauntStartedFrame);
        this.pendingDraws.set(character.characterId, { due: snapshot.elapsedFrames + PISTOL_DRAW_DELAY, kind: 'taunt', started: character.tauntStartedFrame });
      }
      const draw = this.pendingDraws.get(character.characterId);
      if (draw) {
        const active = draw.kind === 'taunt' ? character.tauntStartedFrame === draw.started :
          Boolean(snapshot.ultimateActivation?.ownerIds.includes(character.characterId));
        if (!active) this.pendingDraws.delete(character.characterId);
        else if (snapshot.elapsedFrames >= draw.due) { this.pendingDraws.delete(character.characterId); this.play('pistol_draw'); }
      }
      if (attack?.throwCapturedFrame !== undefined && this.grabCaptures.get(character.characterId) !== attack.throwCapturedFrame) {
        this.grabCaptures.set(character.characterId, attack.throwCapturedFrame); this.play('grab');
      }
      if (attack?.moveId === 'throw-13') {
        if (!this.lassoActive.has(character.characterId)) {
          this.lassoActive.add(character.characterId); this.play('lace_draw');
        }
        if (attack.throwCapturedFrame !== undefined && this.lassoCaptures.get(character.characterId) !== attack.throwCapturedFrame) {
          this.lassoCaptures.set(character.characterId, attack.throwCapturedFrame); this.lassoHits.add(character.characterId); this.play('lace_catch');
        }
        const move = getCharacterById('texas')!.moves.find(candidate => candidate.id === 'throw-13')!;
        if (attack.elapsedFrames >= (attack.startupFrames ?? move.startup) + move.activeFrames && !this.lassoHits.has(character.characterId) && !this.lassoMisses.has(character.characterId)) {
          this.lassoMisses.add(character.characterId); this.play('lace_error');
        }
      } else if (this.lassoActive.delete(character.characterId)) {
        this.lassoHits.delete(character.characterId); this.lassoMisses.delete(character.characterId);
      }
      const layers = getTexasSpriteLayers(character, snapshot.frame);
      const materialized = layers.some(layer => layer.texture.startsWith('texas-magic-')) ||
        Boolean(attack?.moveId === 'bulls-eye' && !snapshot.ultimateActivation);
      if (materialized && !this.arms.get(character.characterId)) this.play('magical_arms');
      this.arms.set(character.characterId, materialized);
      if (attack?.projectileId !== undefined && !this.projectiles.has(attack.projectileId)) {
        this.projectiles.add(attack.projectileId);
        const move = getCharacterById('texas')?.moves.find(candidate => candidate.id === attack.moveId);
        if (move?.projectile?.visual === 'bullet') this.play('magical_shot');
      }
      if (attack?.moveId === 'throw-24' && attack.throwConfirmedFrame !== undefined) {
        const age = snapshot.frame - attack.throwConfirmedFrame;
        for (const [index, shotFrame] of TEXAS_GRAB_SHOTS.entries()) {
          const id = `${character.characterId}:${attack.throwConfirmedFrame}:${index}`;
          if (age >= shotFrame && !this.grabShots.has(id)) { this.grabShots.add(id); this.play('magical_shot'); }
        }
      }
    }
  }
}
