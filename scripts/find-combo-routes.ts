/**
 * Procura rotas de combo para o tutorial testando entradas legais na simulação real.
 * Só combina golpes e receitas já existentes; não cria receitas, regras nem dados de combate.
 * Também audita as regras (sem combo infinito, nada depois da ultimate) e lista violações sem corrigi-las.
 * Uso: npm run combos:find  (grava src/training/comboRoutes.json); `-- --only bob` refaz só esse personagem e preserva os demais;
 * COMBO_WORKERS ajusta o número de processos (padrão: até oito).
 * com personagem e comandos, testa uma rota (ver testRoute).
 * Quem tem golpe que quica o adversário na parede também ganha um combo de quique, procurado com o adversário
 * perto da parede (`wall` em comboRoutes.json) e tocado assim no tutorial.
 */
import { fork, type ChildProcess } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Simulation } from '../src/engine/simulation/Simulation';
import { characters, type CharacterDefinition } from '../src/engine/data/characters';
import type { CharacterState } from '../src/engine/characters/CharacterState';
import type { HitEvent } from '../src/engine/combat/AttackResolver';
import type { ProjectileState } from '../src/engine/combat/ProjectileState';
import type { ComboRecord } from '../src/engine/simulation/Simulation';
import type { FrameInput } from '../src/input/types';
import { minimumWait, parseCommand, routeInputs, type AdvancedRoute, type ComboRoute, type FighterRoutes, type RouteStep } from '../src/training/comboRoute';
import { TUTORIAL_DISTANCE, lessonCommands, moveCommand, playExample, routeNotation, tutorialGameConfig, tutorialOpponent } from '../src/training/tutorialLessons';

const OUTPUT = new URL('../src/training/comboRoutes.json', import.meta.url);
const WAIT_RANGE = 40;
/** Long enough for an ultimate's cinematic activation before its first hit. */
const LOOKAHEAD = 400;
const MAX_STEPS = 14;
/** Frames after a press within which the fighter must start the move. */
const START_WINDOW = 8;
const BEAM = 400;
/** Per route, a move repeats at most as often as the longest authored strings (1,1,1); specials and power moves less, so loops do not fill the tutorial. */
const MAX_REPEATS = 3;
const MAX_SPECIAL_REPEATS = 2;
/** Routes without an ultimate picked along the easy-to-hard frontier, plus the user's examples and up to two ultimate endings. */
const PLAIN_ROUTES = 6;
const ULTIMATE_ROUTES = 2;
/** Routes the user gave as examples (one press per entry); kept whenever the simulation confirms them. */
const SUGGESTED: Readonly<Record<string, readonly (readonly string[])[]>> = {
  texas: [['3', '3', '3', '1', 'd+1', 'd+1', '4', '4', '2', 'd,df,f,2']],
  bob: [['1', '1', '2', '1', '1', '1', '3', '3', '2', '2', '2', 'f,d,df,4']],
};
/** Advanced routes join several presses; shorter ones belong to the combos section. */
const MIN_ADVANCED_STEPS = 4;
/** Most damaging routes of each length, with and without an ultimate, rated for difficulty. */
const CANDIDATES_PER_LENGTH = 10;
const config = tutorialGameConfig();

/** Private simulation state, read only by this offline tool. */
interface SimulationInternals { characters: CharacterState[]; lastHitEvents: HitEvent[]; comboHistory: ComboRecord[]; projectiles: ProjectileState[] }
const internals = (sim: Simulation) => sim as unknown as SimulationInternals;

/** Deep copy that keeps prototypes; immutable data (definitions, config, resolver) is shared. */
function cloneSimulation(sim: Simulation, shared: ReadonlySet<unknown>): Simulation {
  const seen = new Map<unknown, unknown>();
  const copy = (value: unknown): unknown => {
    if (value === null || typeof value !== 'object' || shared.has(value)) return value;
    if (seen.has(value)) return seen.get(value);
    if (value instanceof Set) { const out = new Set(); seen.set(value, out); value.forEach(item => out.add(copy(item))); return out; }
    if (value instanceof Map) { const out = new Map(); seen.set(value, out); value.forEach((item, key) => out.set(key, copy(item))); return out; }
    const out = Array.isArray(value) ? [] as unknown[] : Object.create(Object.getPrototypeOf(value));
    seen.set(value, out);
    for (const key of Object.keys(value)) out[key] = copy((value as Record<string, unknown>)[key]);
    return out;
  };
  return copy(sim) as Simulation;
}

interface SearchNode {
  sim: Simulation; steps: RouteStep[]; moveIds: string[];
  /** Frames simulated since the last press; the command's hold direction was kept meanwhile. */
  fed: number; hold: FrameInput['direction']; hits: number; ultimates: number;
  /** Hits the combo had when the opponent bounced off the wall; absent while he has not. */
  bounceHits?: number;
  /** Combos started so far and the hits of the last one: the wall bounce closes a combo, and the sequence goes on in a new one. */
  segments: number; segmentHits: number;
  /** Damage of the whole combo if the route stopped here, including hits still to land. */
  damage: number;
}
const N: FrameInput = { direction: 'N', buttons: new Set() };
const playerCombos = (sim: Simulation) => internals(sim).comboHistory.filter(combo => combo.attackerId === 'player-1');

class RouteSearch {
  private readonly shared: ReadonlySet<unknown>;
  private readonly root: SearchNode;
  constructor(readonly fighter: CharacterDefinition, readonly wall = false) {
    const sim = new Simulation(config, [fighter, tutorialOpponent()], { training: true, initialDistance: TUTORIAL_DISTANCE, wall });
    sim.fillTrainingRage();
    const raw = sim as unknown as Record<string, unknown>;
    this.shared = new Set([fighter, tutorialOpponent(), config, raw.definitions, raw.resolver, raw.options]);
    this.root = { sim, steps: [], moveIds: [], fed: 0, hold: 'N', hits: 0, damage: 0, ultimates: 0, segments: 0, segmentHits: 0 };
  }
  get start(): SearchNode { return this.root; }
  private ultimate(moveId: string): boolean { return this.fighter.moves.find(move => move.id === moveId)?.category === 'ultimate'; }

  /** Presses `command` after `wait` frames; succeeds when the move it starts hits without dropping the combo. */
  attempt(node: SearchNode, command: string, wait: number): SearchNode | undefined {
    const parsed = parseCommand(command), first = node.steps.length === 0;
    const idle = wait - parsed.motion.length - 1 - node.fed;
    if (idle < 0 || wait < minimumWait(command, first)) return undefined;
    const sim = cloneSimulation(node.sim, this.shared);
    for (let frame = 0; frame < idle; frame++) sim.stepFrame([{ direction: node.hold, buttons: new Set() }, N]);
    return this.press(node, command, wait, parsed, sim);
  }
  private press(node: SearchNode, command: string, wait: number, parsed: ReturnType<typeof parseCommand>, sim: Simulation): SearchNode | undefined {
    const state = internals(sim);
    for (const direction of parsed.motion) sim.stepFrame([{ direction, buttons: new Set() }, N]);
    const before = state.characters[0].attack;
    sim.stepFrame([{ direction: parsed.direction, buttons: new Set(parsed.buttons) }, N]);
    const held: FrameInput = { direction: parsed.hold, buttons: new Set() };
    let started: string | undefined;
    for (let fed = 1; fed <= LOOKAHEAD; fed++) {
      const self = state.characters[0];
      if (!parsed.buttons.length) {
        if (!self.grounded) return { sim, steps: [...node.steps, { wait, command }], moveIds: node.moveIds, fed, hold: parsed.hold, hits: node.hits, damage: node.damage, ultimates: node.ultimates, bounceHits: node.bounceHits, segments: node.segments, segmentHits: node.segmentHits };
      } else {
        if (!started && self.attack && self.attack !== before) started = self.attack.moveId;
        // A press the fighter cannot take expires from the command buffer within a few frames.
        if (!started && fed > START_WINDOW) return undefined;
        const combos = playerCombos(sim), bounced = this.wall && (node.bounceHits !== undefined || Boolean(state.characters[1].wallBounceEffect));
        // The bounce closes the combo on purpose; near the wall a combo started after it continues the sequence.
        if (combos.length > (bounced ? 2 : 1) || (node.hits > 0 && !bounced && !combos[0]?.active)) return undefined;
        if (started && !self.attack && !state.projectiles.some(projectile => projectile.ownerId === 'player-1')) return undefined;
        if (started && state.lastHitEvents.some(event => event.attackerId === 'player-1' && event.outcome === 'hit' && event.moveId === started)) {
          const last = combos[combos.length - 1], sameCombo = combos.length === node.segments;
          const gained = last ? last.hits - (sameCombo ? node.segmentHits : 0) : 0;
          if (gained <= 0 || (!sameCombo && node.segments > 0 && !bounced)) return undefined;
          return { sim, steps: [...node.steps, { wait, command }], moveIds: [...node.moveIds, started], fed, hold: parsed.hold,
            hits: node.hits + gained, damage: this.projectedDamage(sim, held), ultimates: node.ultimates + Number(this.ultimate(started)),
            bounceHits: node.bounceHits ?? (state.characters[1].wallBounceEffect ? node.hits : undefined), segments: combos.length, segmentHits: last.hits };
        }
      }
      sim.stepFrame([held, N]);
    }
    return undefined;
  }
  private projectedDamage(from: Simulation, held: FrameInput): number {
    const sim = cloneSimulation(from, this.shared);
    for (let frame = 0; frame < LOOKAHEAD && playerCombos(sim).some(combo => combo.active); frame++) sim.stepFrame([held, N]);
    return playerCombos(sim).reduce((total, combo) => total + combo.damage, 0);
  }
  earliest(node: SearchNode, command: string): SearchNode | undefined {
    const parsed = parseCommand(command);
    const ready = node.fed + parsed.motion.length + 1;
    const from = Math.max(minimumWait(command, node.steps.length === 0), ready);
    const waiting = cloneSimulation(node.sim, this.shared);
    const inputs: FrameInput[] = [{direction: node.hold, buttons: new Set()}, N];
    for (let wait = ready; wait < from; wait++) waiting.stepFrame(inputs);
    for (let wait = from; wait <= from + WAIT_RANGE; wait++) {
      const next = this.press(node, command, wait, parsed, cloneSimulation(waiting, this.shared));
      if (next) return next;
      waiting.stepFrame(inputs);
    }
    return undefined;
  }
  /** Full replay from a fresh simulation: the route counts only as one uninterrupted combo. */
  verify(steps: readonly RouteStep[]): { hits: number; damage: number } | undefined {
    const combos = playExample(this.fighter, routeInputs(steps), TUTORIAL_DISTANCE, this.wall);
    // A wall bounce splits the sequence in two combos; the route counts as one sequence.
    return combos.length === 1 || (this.wall && combos.length === 2)
      ? { hits: combos.reduce((total, combo) => total + combo.hits, 0), damage: combos.reduce((total, combo) => total + combo.damage, 0) } : undefined;
  }
}

/** Timings for the lessons of the basic and combo sections; a lesson without contact keeps its plain press. */
function lessonRoutes(search: RouteSearch): Record<string, ComboRoute> {
  const routes: Record<string, ComboRoute> = {};
  for (const [key, commands] of Object.entries(lessonCommands(search.fighter))) {
    let node = search.start;
    for (const command of commands) {
      const next = search.earliest(node, command);
      if (!next) { console.warn(`  ${search.fighter.id} ${key}: sem contato em ${command}; demonstração sem confirmação`); break; }
      node = next;
    }
    const steps = node.steps.length === commands.length ? node.steps
      : [...node.steps, ...commands.slice(node.steps.length).map((command, index) => ({ wait: minimumWait(command, node.steps.length + index === 0) + 12, command }))];
    const result = search.verify(steps);
    routes[key] = { steps, hits: result?.hits ?? 0, damage: result?.damage ?? 0, moveIds: node.moveIds };
  }
  return routes;
}

function overused(fighter: CharacterDefinition, moveIds: readonly string[]): boolean {
  const limit = (id: string) => ['special', 'power'].includes(fighter.moves.find(move => move.id === id)?.category ?? '') ? MAX_SPECIAL_REPEATS : MAX_REPEATS;
  return moveIds.some(id => moveIds.filter(other => other === id).length > limit(id));
}

type Candidate = Omit<SearchNode, 'sim'>;

function replay(search: RouteSearch, steps: readonly RouteStep[]): SearchNode {
  let node = search.start;
  for (const step of steps) {
    const next = search.attempt(node, step.command, step.wait);
    if (!next) throw new Error(`Falha ao reproduzir ${step.command}`);
    node = next;
  }
  return node;
}

interface Batch { fighterId: string; wall: boolean; routes: RouteStep[][] }
function expand({fighterId, wall, routes}: Batch): Candidate[] {
  const fighter = characters.find(entry => entry.id === fighterId)!;
  const search = new RouteSearch(fighter, wall);
  const moves = search.fighter.moves.filter(move => !move.comboOnly && !move.airborne && !move.shortcutOnly);
  const vocabulary = moves.filter(move => move.category !== 'ultimate').map(moveCommand);
  // Near the wall the search looks for bounce combos, which an ultimate does not belong to.
  const finishers = search.wall ? [] : moves.filter(move => move.category === 'ultimate').map(moveCommand);
  // Closed recipes join as whole blocks too: a launcher such as 1,1,2 only pays off in the juggle after it.
  const byId = (id: string) => search.fighter.moves.find(move => move.id === id)!;
  // A combo may continue in the air, after a launcher or a bounce: a jump (straight or forward) and then each air move.
  const air = search.fighter.moves.filter(move => move.airborne && !move.comboOnly && !move.shortcutOnly)
    .flatMap(move => ['u', 'uf'].map(jump => [jump, moveCommand(move)]));
  const blocks = [...vocabulary.map(command => [command]), ...air,
    ...(search.fighter.combos ?? []).filter(recipe => recipe.moveIds.length > 1 && !recipe.moveIds.some(id => byId(id).airborne))
      .map(recipe => recipe.moveIds.map(id => moveCommand(byId(id))))];
  const children: Candidate[] = [];
  function keep({sim, ...candidate}: SearchNode) { children.push(candidate); }
  for (const steps of routes) {
    const node = replay(search, steps);
    for (const command of finishers) { const finished = search.earliest(node, command); if (finished && finished.ultimates === 1) keep(finished); }
    for (const block of blocks) {
      let child: SearchNode | undefined = node;
      for (const command of block) child = child && search.earliest(child, command);
      if (!child || child.steps.length > MAX_STEPS || child.ultimates > 1 || overused(search.fighter, child.moveIds)) continue;
      keep(child);
    }
  }
  return children;
}

function runBatch(worker: ChildProcess, batch: Batch): Promise<Candidate[]> {
  return new Promise((resolve, reject) => {
    function cleanup() {
      worker.off('message', done);
      worker.off('exit', exited);
      worker.off('error', failed);
    }
    function done(result: Candidate[]) { cleanup(); resolve(result); }
    function failed(error: Error) { cleanup(); reject(error); }
    function exited(code: number | null) { failed(new Error(`Busca interrompida (${code})`)); }
    worker.once('message', done).once('exit', exited).once('error', failed);
    worker.send(batch, error => { if (error) failed(error); });
  });
}

/**
 * Beam search over every ground command, keeping the most damaging partial combos at each length.
 * An ultimate is tried as the finisher of every route; it never fills the beam, which would leave no room for longer routes.
 */
async function exploreRoutes(search: RouteSearch, workers: ChildProcess[]): Promise<Candidate[]> {
  const found: Candidate[] = [];
  let level: Candidate[] = [search.start];
  for (let depth = 1; depth <= MAX_STEPS && level.length; depth++) {
    const next = new Map<string, Candidate>();
    const batchSize = Math.ceil(level.length / workers.length);
    const jobs = [];
    for (let i = 0; i < level.length; i += batchSize) {
      jobs.push(runBatch(workers[jobs.length], { fighterId: search.fighter.id, wall: search.wall,
        routes: level.slice(i, i + batchSize).map(node => node.steps) }));
    }
    for (const batch of await Promise.all(jobs)) for (const child of batch) {
      if (child.ultimates) { found.push(child); continue; }
      const key = child.moveIds.join('>');
      if (!next.has(key) || next.get(key)!.damage < child.damage) next.set(key, child);
    }
    level = [...next.values()].sort((a, b) => b.damage - a.damage).slice(0, BEAM);
    found.push(...level);
    console.log(`  ${search.fighter.id}${search.wall ? ' (parede)' : ''}: rodada ${depth}, ${next.size} rotas, melhor ${level[0]?.damage ?? 0}`);
  }
  return found;
}

/** Strongest routes checked in full when choosing the bounce combo. */
const WALL_CANDIDATES = 8;
/**
 * The combo that bounces the opponent off the wall and keeps hitting him: the strongest route found from the start near
 * the wall in which a hit lands after the bounce, replayed in full before it is kept.
 */
function wallRoute(search: RouteSearch, nodes: readonly Candidate[]): AdvancedRoute | undefined {
  const bounced = nodes.filter(node => node.bounceHits !== undefined && node.hits > node.bounceHits && !node.ultimates);
  const checked = [...bounced].sort((a, b) => b.damage - a.damage).slice(0, WALL_CANDIDATES)
    .flatMap(node => { const result = search.verify(node.steps); return result ? [{ node, result }] : []; });
  const best = checked.sort((a, b) => b.result.damage - a.result.damage)[0];
  return best && { steps: best.node.steps, moveIds: best.node.moveIds, hits: best.result.hits, damage: best.result.damage,
    notation: routeNotation(search.fighter, best.node.moveIds), difficulty: Math.round(difficulty(search, best.node.steps, best.result.hits) * 10) / 10 };
}

/** How many frames each press tolerates; tight windows and long motions make a route harder. */
function difficulty(search: RouteSearch, steps: readonly RouteStep[], hits: number): number {
  return steps.reduce((total, step, index) => {
    let window = 0;
    for (let offset = -8; offset <= 12; offset++) {
      const wait = step.wait + offset;
      if (wait < minimumWait(step.command, index === 0)) continue;
      try { if (search.verify(steps.map((other, at) => at === index ? { ...other, wait } : other))?.hits === hits) window++; } catch { /* Too short to fit the motion. */ }
    }
    return total + 1 + parseCommand(step.command).motion.length * .5 + 6 / Math.max(1, window);
  }, 0);
}

/** Routes where no easier route deals at least as much damage, from easiest to hardest. */
function frontier(routes: readonly AdvancedRoute[]): AdvancedRoute[] {
  const kept: AdvancedRoute[] = [];
  for (const route of [...routes].sort((a, b) => a.difficulty - b.difficulty || b.damage - a.damage)) {
    if (!kept.length || route.damage > kept[kept.length - 1].damage) kept.push(route);
  }
  return kept;
}
const spread = <T>(items: readonly T[], count: number): T[] => items.length <= count ? [...items]
  : Array.from({ length: count }, (_, index) => items[Math.round(index * (items.length - 1) / (count - 1))]);

/**
 * Tutorial selection, from easy and light to hard and heavy: routes without an ultimate first,
 * then the ultimate finishers that are both harder and stronger than the last of them (or the strongest one).
 */
function advancedRoutes(search: RouteSearch, nodes: readonly Candidate[], suggested: readonly Candidate[]): AdvancedRoute[] {
  const byLength = new Map<number, Candidate[]>();
  for (const node of nodes) if (node.steps.length >= MIN_ADVANCED_STEPS) byLength.set(node.steps.length, [...byLength.get(node.steps.length) ?? [], node]);
  const pool = [...byLength.values()].flatMap(group => {
    const best = (ultimate: boolean) => group.filter(node => (node.ultimates > 0) === ultimate).sort((a, b) => b.damage - a.damage).slice(0, CANDIDATES_PER_LENGTH);
    return [...best(false), ...best(true)];
  });
  const verified = [...new Set([...pool, ...suggested])].flatMap(node => {
    const result = search.verify(node.steps);
    return result ? [{ node, route: { steps: node.steps, moveIds: node.moveIds, hits: result.hits, damage: result.damage,
      notation: routeNotation(search.fighter, node.moveIds), difficulty: Math.round(difficulty(search, node.steps, result.hits) * 10) / 10 } }] : [];
  });
  // The user's own examples always stay, in difficulty order among the routes picked along the frontier.
  const kept = verified.filter(entry => suggested.includes(entry.node) && !entry.node.ultimates).map(entry => entry.route);
  const picked = spread(frontier(verified.filter(entry => !entry.node.ultimates).map(entry => entry.route)), PLAIN_ROUTES);
  const plain = [...new Set([...picked, ...kept])].sort((a, b) => a.difficulty - b.difficulty || a.damage - b.damage);
  const last = plain[plain.length - 1];
  const ultimateRoutes = frontier(verified.filter(entry => entry.node.ultimates).map(entry => entry.route));
  const finishers = ultimateRoutes.filter(route => !last || (route.difficulty >= last.difficulty && route.damage > last.damage));
  // Every fighter shows at least one ultimate ending (user request), even when it deals less than the last route above.
  const strongest = [...ultimateRoutes].sort((a, b) => b.damage - a.damage).slice(0, 1);
  return [...plain, ...(finishers.length ? spread(finishers, ULTIMATE_ROUTES) : strongest)];
}

/** Extra repetitions a pattern must survive to be reported as an endless loop. */
const LOOP_PROOF = 4;
/**
 * Checks the rules every route must keep, without changing them: no endless combo, and nothing after an ultimate
 * (the opponent must be able to recover). Violations are reported for the user to judge.
 */
function auditRules(search: RouteSearch, nodes: readonly Candidate[]): string[] {
  const fighter = search.fighter, warnings: string[] = [];
  const vocabulary = fighter.moves.filter(move => !move.comboOnly && !move.airborne && !move.shortcutOnly).map(moveCommand);
  const label = (node: Candidate) => routeNotation(fighter, node.moveIds);
  const afterUltimate = new Set<string>();
  for (const node of nodes.filter(entry => entry.ultimates).sort((a, b) => a.steps.length - b.steps.length).slice(0, 12)) {
    const state = replay(search, node.steps);
    for (const command of vocabulary) {
      const after = search.earliest(state, command);
      const move = after && after.moveIds[after.moveIds.length - 1];
      if (!after || !move || afterUltimate.has(move)) continue;
      afterUltimate.add(move);
      warnings.push(`depois da ultimate ainda conecta ${routeNotation(fighter, [move])}: ${label(after)} (${after.hits} hits)`);
    }
  }
  const tested = new Set<string>();
  for (const node of nodes) {
    for (let size = 1; size <= 4; size++) {
      const ids = node.moveIds, n = ids.length;
      if (n < size * 2) continue;
      const pattern = ids.slice(n - size);
      if (pattern.some((id, index) => ids[n - size * 2 + index] !== id)) continue;
      const key = pattern.join('>');
      if (tested.has(key)) continue;
      tested.add(key);
      const commands = node.steps.slice(node.steps.length - size).map(step => step.command);
      let extended: SearchNode | undefined = replay(search, node.steps);
      for (let round = 0; round < LOOP_PROOF && extended; round++) for (const command of commands) extended = extended && search.earliest(extended, command);
      if (extended) warnings.push(`laço infinito: ${routeNotation(fighter, pattern)} se repete ${LOOP_PROOF + 2}+ vezes (${label(extended)} · ${extended.hits} hits)`);
    }
  }
  return warnings;
}

/** `npm run combos:find -- <personagem> <comando> <comando>…` (ex.: `texas 3 3 d,df,f,2`) reports where a given route drops instead of searching. */
function testRoute(fighterId: string, commands: readonly string[]): void {
  const fighter = characters.find(character => character.id === fighterId);
  if (!fighter) throw new Error(`Personagem desconhecido: ${fighterId}`);
  const search = new RouteSearch(fighter);
  let node = search.start;
  for (const command of commands) {
    const next = search.earliest(node, command);
    if (!next) { console.log(`Cai em ${command} depois de ${node.hits} hits e ${node.damage} de dano`); return; }
    node = next;
    console.log(`${command} (espera ${node.steps[node.steps.length - 1].wait}) · ${node.hits} hits · ${node.damage}`);
  }
  console.log(search.verify(node.steps));
}

const args = process.argv.slice(2);
if (args[0] === '--worker' && process.send) {
  process.once('disconnect', () => process.exit());
  process.on('message', (batch: Batch) => process.send!(expand(batch)));
} else if (args.length && args[0] !== '--only') testRoute(args[0], args.slice(1));
else {
  // `--only bob,texas` searches just those fighters and keeps the routes already saved for the others.
  const only = args[0] === '--only' ? new Set(args.slice(1).join(',').split(',').filter(Boolean)) : undefined;
  const unknown = [...only ?? []].filter(id => !characters.some(fighter => fighter.id === id));
  if (unknown.length) throw new Error(`Personagem desconhecido: ${unknown.join(', ')}`);
  const output: Record<string, FighterRoutes> = only && existsSync(OUTPUT) ? JSON.parse(readFileSync(OUTPUT, 'utf8')) : {};
  const workerCount = Number(process.env.COMBO_WORKERS ?? Math.min(8, availableParallelism()));
  if (!Number.isSafeInteger(workerCount) || workerCount < 1) throw new Error('COMBO_WORKERS deve ser inteiro positivo');
  const workers = Array.from({length: workerCount}, () => fork(process.argv[1], [fileURLToPath(import.meta.url), '--worker']));
  try {
    for (const fighter of characters.filter(entry => !only || only.has(entry.id))) {
      console.log(`${fighter.name} (${fighter.id})`);
      const search = new RouteSearch(fighter);
      const lessons = lessonRoutes(search);
      const explored = await exploreRoutes(search, workers);
      const suggested = (SUGGESTED[fighter.id] ?? []).flatMap(commands => {
        let node: SearchNode | undefined = search.start;
        for (const command of commands) node = node && search.earliest(node, command);
        if (!node) console.warn(`  exemplo sem combo completo: ${commands.join(',')}`);
        return node ? [node] : [];
      });
      const advanced = advancedRoutes(search, explored, suggested);
      advanced.forEach(route => console.log(`  ${route.notation} · ${route.hits} hits · ${route.damage} · dificuldade ${route.difficulty}`));
      const warnings = auditRules(search, explored);
      console.log(warnings.length ? `  ALERTAS DE REGRA (${fighter.name}):` : `  Regras ok (${fighter.name}): sem laço infinito nem golpe após a ultimate.`);
      warnings.forEach(warning => console.log(`   - ${warning}`));
      // Fighters with a move that bounces the opponent off the wall also get a combo played from near the wall.
      let wall: AdvancedRoute | undefined;
      if (fighter.moves.some(move => move.wallBounce)) {
        const wallSearch = new RouteSearch(fighter, true);
        wall = wallRoute(wallSearch, await exploreRoutes(wallSearch, workers));
        console.log(wall ? `  quique na parede: ${wall.notation} · ${wall.hits} hits · ${wall.damage} · dificuldade ${wall.difficulty}` : '  quique na parede: nenhum combo encontrado');
      }
      output[fighter.id] = { lessons, advanced, ...(wall ? { wall } : {}) };
    }
  } finally {
    workers.forEach(worker => worker.kill());
  }
  writeFileSync(OUTPUT, `${JSON.stringify(output, null, 1)}\n`);
  console.log(`Gravado ${OUTPUT.pathname}`);
}
