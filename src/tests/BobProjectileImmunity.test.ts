import { expect, it } from 'vitest';
import { AttackResolver } from '../engine/combat/AttackResolver';
import { Simulation } from '../engine/simulation/Simulation';
import { bob } from '../engine/data/fighters/bob';
import { createGameConfig } from '../engine/data/gameConfig';
import type { ProjectileState } from '../engine/combat/ProjectileState';

const resolver = new AttackResolver((fighter, id) => fighter === 'bob' ? bob.moves.find(move => move.id === id) : undefined);
const neutral = [{ direction: 'N' as const, buttons: new Set<never>() }, { direction: 'N' as const, buttons: new Set<never>() }];
const moves = ['flying-kick-light', 'flying-kick-heavy', 'flying-kick-followup', 'reversal-light', 'reversal-kick'];

it.each([0, 1])('protege os especiais contra projéteis do início ao fim, lado %i', player => {
  for (const id of moves) {
    const move = bob.moves.find(candidate => candidate.id === id)!;
    const landing = move.invulnerability?.until; // as voadoras voltam a ser atingíveis por projéteis ao pousar
    const last = move.startup + move.activeFrames + move.recovery - 1;
    for (const elapsed of [0, move.startup, move.startup + move.activeFrames, landing ? landing - 1 : last]) {
      const characters = [...new Simulation(createGameConfig(1024, 576), [bob, bob]).snapshot().characters];
      const target = characters[player], owner = characters[1 - player];
      target.attack = { moveId: id, buttons: move.input.buttons, elapsedFrames: elapsed, hasHit: false };
      target.mode = elapsed < move.startup ? 'startup' : elapsed < move.startup + move.activeFrames ? 'active' : 'recovery';
      const projectile: ProjectileState = { id: 1, ownerId: owner.characterId, fighterId: 'bob', x: target.x - 10, y: target.y, facing: 'right', velocity: 0, remainingFrames: 10, visual: 'tomato', attack: { moveId: 'tomato-light', buttons: ['1'], elapsedFrames: 1, hasHit: false } };
      expect(resolver.resolve(characters, neutral, [projectile]), `${id} ${elapsed}`).toHaveLength(0);
      expect(projectile.attack.hasHit).toBe(false);
      target.attack = undefined; target.mode = 'neutral';
      expect(resolver.resolve(characters, neutral, [projectile]), `${id} controle`).toHaveLength(1);
    }
  }
});

it.each(['flying-kick-light', 'flying-kick-heavy'])('%s: após pousar, projéteis voltam a acertar o Bob', id => {
  const move = bob.moves.find(candidate => candidate.id === id)!;
  const characters = [...new Simulation(createGameConfig(1024, 576), [bob, bob]).snapshot().characters];
  const [target, owner] = characters;
  target.attack = { moveId: id, buttons: move.input.buttons, elapsedFrames: move.invulnerability!.until, hasHit: false };
  target.mode = 'recovery';
  const projectile: ProjectileState = { id: 1, ownerId: owner.characterId, fighterId: 'bob', x: target.x - 10, y: target.y, facing: 'right', velocity: 0, remainingFrames: 10, visual: 'tomato', attack: { moveId: 'tomato-light', buttons: ['1'], elapsedFrames: 1, hasHit: false } };
  expect(resolver.resolve(characters, neutral, [projectile])).toHaveLength(1);
});

it('as voadoras e o chute invencível recebem golpes físicos e são interrompidos', () => {
  for (const id of ['flying-kick-light', 'flying-kick-heavy', 'flying-kick-followup', 'reversal-kick']) {
    const characters = [...new Simulation(createGameConfig(1024, 576), [bob, bob], { initialDistance: 56 }).snapshot().characters];
    const [attacker, target] = characters;
    attacker.mode = 'active'; attacker.attack = { moveId: 'light-punch', buttons: ['1'], elapsedFrames: 8, hasHit: false };
    target.grounded = false; target.y -= 10;
    target.mode = 'startup'; target.attack = { moveId: id, buttons: ['3'], elapsedFrames: 1, hasHit: false };
    expect(resolver.resolve(characters, neutral), id).toHaveLength(1);
    expect(target.attack, id).toBeUndefined();
    expect(target.mode, id).toBe('hitstun');
  }
});

it('a proteção contra projéteis não torna imunes a golpes físicos os especiais sem invulnerabilidade', () => {
  for (const id of moves.filter(id => !bob.moves.find(move => move.id === id)!.invulnerability)) {
    const characters = [...new Simulation(createGameConfig(1024, 576), [bob, bob], { initialDistance: 56 }).snapshot().characters];
    const [attacker, target] = characters;
    attacker.mode = 'active'; attacker.attack = { moveId: 'light-punch', buttons: ['1'], elapsedFrames: 8, hasHit: false };
    target.mode = 'startup'; target.attack = { moveId: id, buttons: ['3'], elapsedFrames: 1, hasHit: false };
    expect(resolver.resolve(characters, neutral), id).toHaveLength(1);
  }
});
