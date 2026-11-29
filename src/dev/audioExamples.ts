import type Phaser from 'phaser';
import type { FightSoundEffect } from '../audio/fightSoundCatalog';
import { presentationKey } from '../rendering/stages/stagePresentationAssets';

const title = (name: Parameters<typeof presentationKey>[1]) => presentationKey('sala-treino', name);

export const audioExamples: Record<FightSoundEffect, { label: string; usage: string; example: string }> = {
  block: { label: 'Defesa', usage: 'Quando um golpe é bloqueado.', example: 'bob-guard-enter' },
  perfect_block: { label: 'Defesa perfeita', usage: 'Quando a guarda é acionada a tempo de defender com precisão.', example: 'sm0g-perfect-block' },
  hit: { label: 'Impacto leve', usage: 'Acerto de socos e chutes fracos e de outros golpes sem impacto forte específico.', example: 'bob-light-punch' },
  heavy_hit: { label: 'Impacto forte', usage: 'Acerto de golpes fortes, especiais e ultimates, salvo impactos específicos.', example: 'sm0g-heavy-punch' },
  magical_arms: { label: 'Mãos mágicas', usage: 'Quando as mãos da Texas aparecem, inclusive nos tiros da ultimate.', example: 'texas-magic-horizontal' },
  magical_shot: { label: 'Disparo mágico', usage: 'Na saída dos projéteis da Texas e a cada disparo no agarrão de tiros.', example: 'texas-effect-shot' },
  landing: { label: 'Pouso', usage: 'Quando um lutador toca o chão depois de um salto ou queda.', example: 'bob-jump-landing' },
  counter_hit: { label: 'Contra-ataque', usage: 'Som adicional quando um golpe interrompe a ação do adversário e vira counter hit.', example: 'bob-hurt' },
  steps: { label: 'Passos comuns', usage: 'Durante a caminhada de Bob e Texas.', example: 'bob-walk' },
  heavy_step: { label: 'Passo pesado da Texas', usage: 'Na pisada do chute fraco e ao terminar um dash terrestre.', example: 'texas-light-kick' },
  sm0g_step: { label: 'Passos do SM0G-000', usage: 'Nas pisadas da caminhada para frente e para trás do SM0G-000.', example: 'sm0g-walk' },
  magic_explosion: { label: 'Explosão da dinamite', usage: 'Quando a dinamite da Texas explode, mesmo sem acertar.', example: 'texas-effect-dynamite-blast' },
  start_fight: { label: 'Começo da luta', usage: 'Quando o combate é liberado no começo do round, fora do treino.', example: title('fight') },
  push_hit: { label: 'Empurrão da Texas', usage: 'Quando o empurrão da Texas acerta.', example: 'texas-push-away' },
  grab: { label: 'Captura de agarrão', usage: 'Na captura dos agarrões da Texas e no contato dos agarrões dos outros lutadores.', example: 'sm0g-grab-headbutt' },
  throw: { label: 'Impacto de agarrão', usage: 'Quando um golpe da categoria agarrão acerta.', example: 'bob-ippon' },
  kick_on_the_ground: { label: 'Rasteira da Texas', usage: 'Som adicional quando o chute forte agachado da Texas acerta.', example: 'texas-crouch-heavy-kick' },
  air_dash: { label: 'Dash aéreo', usage: 'No início de um dash no ar.', example: 'texas-air-dash-forward' },
  lace_error: { label: 'Laço errou', usage: 'Quando termina a janela de captura do laço da Texas sem pegar o alvo.', example: 'texas-throw-miss' },
  lace_draw: { label: 'Texas lança o laço', usage: 'No início da tentativa de agarrão com laço.', example: 'texas-effect-lasso' },
  lace_catch: { label: 'Laço pegou', usage: 'Quando o laço da Texas captura o alvo.', example: 'texas-throw-active' },
  pistol_draw: { label: 'Saque da Texas', usage: 'Durante a preparação da provocação e da ultimate da Texas.', example: 'texas-enter-taunt' },
  ultimate_ready: { label: 'Ultimate pronta', usage: 'Quando a barra de rage atinge o nível necessário. O aviso inicial do tutorial toca a 20% do ganho configurado.', example: 'rage' },
  ultimate_activation: { label: 'Ativação da ultimate', usage: 'No início da preparação cinematográfica da ultimate.', example: 'sm0g-ultimate-start' },
  round_start: { label: 'Preparação do round', usage: 'No aviso que antecede um round comum, fora do treino.', example: title('ready') },
  final_round: { label: 'Round decisivo', usage: 'Na preparação do round quando os dois lutadores estão a uma vitória de fechar a partida.', example: title('ready') },
  victory: { label: 'Vitória na partida', usage: 'Quando o jogador 1 vence a partida.', example: 'bob-victory' },
  defeat: { label: 'Derrota na partida', usage: 'Quando o jogador 1 perde a partida.', example: 'bob-defeat' },
  lose_arcade_mode: { label: 'Derrota no Arcade', usage: 'Som adicional ao perder uma partida no modo Arcade.', example: 'texas-defeat' },
  round_timeout: { label: 'Tempo esgotado', usage: 'Quando o round acaba por tempo, inclusive em caso de empate.', example: title('timeout') },
  round_win: { label: 'Vitória no round', usage: 'Depois que o resultado de um round com vencedor é confirmado.', example: title('ko') },
  urgent_10_seconds_left: { label: 'Dez segundos restantes', usage: 'Quando o relógio do round chega a dez segundos, fora do treino.', example: 'clock' },
  tomato_light_release: { label: 'Tomate fraco do Bob', usage: 'Na saída do tomate fraco da mão do Bob, sem impacto.', example: 'bob-tomato-throw' },
  tomato_heavy_release: { label: 'Tomate forte do Bob', usage: 'Na saída do tomate forte da mão do Bob, sem impacto.', example: 'bob-tomato-throw' },
  flying_kick: { label: 'Voadora do Bob', usage: 'Na passagem das voadoras do Bob, sem contato.', example: 'bob-flying-kick' },
  rake_spin: { label: 'Redemoinho do Bob', usage: 'No giro do rastelo durante a ultimate Redemoinho, em loop.', example: 'bob-rake-ultimate-spin' },
  crow_flock: { label: 'Revoada do Bob', usage: 'No voo dos corvos da ultimate Revoada.', example: 'bob-crow' },
  sm0g_headbutt: { label: 'Cabeçada do SM0G-000', usage: 'No contato da cabeçada do agarrão com cabeçada.', example: 'sm0g-grab-headbutt' },
  sm0g_slam: { label: 'Batida no chão do SM0G-000', usage: 'Quando o agarrão ao chão bate o adversário no piso.', example: 'sm0g-grab-slam' },
  wall_bounce: { label: 'Quique na parede', usage: 'Quando o corpo arremessado pelo arremesso distante do SM0G-000 bate na parede.', example: 'texas-wall-bounce' },
  sm0g_rapid_punch: { label: 'Avanço do Soco veloz', usage: 'No avanço da ultimate Soco veloz do SM0G-000, sem impacto.', example: 'sm0g-ultimate-soco' },
  grab_spinning: { label: 'Agarrão giratório do SM0G-000', usage: 'No giro da ultimate Agarrão giratório do SM0G-000.', example: 'sm0g-ultimate-grab' },
  dynamite_light: { label: 'Dinamite acesa da Texas', usage: 'Na preparação da dinamite, quando o pavio é aceso.', example: 'texas-dynamite-throw' },
  dynamite_throw: { label: 'Lançamento da dinamite', usage: 'Quando a dinamite acesa da Texas é lançada, sem explosão.', example: 'texas-effect-dynamite' },
  jump: { label: 'Saída do salto', usage: 'Quando um lutador deixa o chão no salto.', example: 'bob-jump-takeoff' },
  whiff_punch: { label: 'Soco no vazio', usage: 'Quando um soco termina sem acertar nem ser defendido.', example: 'bob-light-punch' },
  whiff_kick: { label: 'Chute no vazio', usage: 'Quando um chute termina sem acertar nem ser defendido.', example: 'bob-heavy-kick' },
  air_recovery: { label: 'Recuperação aérea', usage: 'Quando um lutador recupera o equilíbrio no ar.', example: 'sm0g-air-recovery' },
  body_fall: { label: 'Queda do corpo', usage: 'Quando um lutador derrubado bate no chão.', example: 'bob-fall' },
  getup: { label: 'Levantar do chão', usage: 'Quando um lutador derrubado se levanta.', example: 'bob-getup' },
  rage_buff: { label: 'Reforço de rage', usage: 'Quando um especial ou agarrão é reforçado com um segmento de rage.', example: '' },
  rush: { label: 'Ativação do Rush', usage: 'Na ativação do Rage Rush.', example: 'bob-dash-forward' },
  knockout: { label: 'K.O.', usage: 'No instante do nocaute que encerra o round.', example: title('ko') },
  combo_breaker: { label: 'Combo breaker', usage: 'Quando um lutador quebra o combo do adversário com rage.', example: 'bob-combo-breaker' },
};

/** Loops the authored sheet at preview speed, or illustrates the HUD/title for a round cue. */
export function animateAudioExample(scene: Phaser.Scene, canvas: HTMLCanvasElement, effect: FightSoundEffect): () => void {
  const context = canvas.getContext('2d');
  if (!context) return () => undefined;
  const { width, height } = canvas;
  const { label, example } = audioExamples[effect];
  const isTitle = example.startsWith('presentation:');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start = performance.now();
  let timer = 0;
  const draw = (time: number) => {
    const age = reduced ? 900 : time - start;
    context.clearRect(0, 0, width, height);
    if (example === 'rage') {
      context.fillStyle = '#29211c'; context.fillRect(40, 89, 240, 14);
      context.fillStyle = '#e6a654'; context.fillRect(40, 89, 240 * Math.min(1, (age % 2000) / 700), 14);
      context.fillStyle = '#efe4cc'; context.font = '600 16px sans-serif'; context.textAlign = 'center';
      context.fillText(age % 2000 >= 700 ? 'ULTIMATE PRONTA' : 'RAGE', width / 2, 129);
    } else if (example === 'clock') {
      const seconds = 11 - Math.min(2, Math.floor((age % 3600) / 850));
      context.fillStyle = seconds <= 10 ? '#ff9c58' : '#efe4cc';
      context.font = '700 48px sans-serif'; context.textAlign = 'center';
      context.fillText(String(seconds), width / 2, 128);
    } else if (scene.textures.exists(example)) {
      const texture = scene.textures.get(example);
      const frames = texture.getFrameNames().sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
      const step = Math.floor(age / 90) % Math.max(1, frames.length + 5);
      const frame = texture.get(frames[Math.min(step, frames.length - 1)] ?? '__BASE');
      const scale = Math.min((width - 24) / frame.realWidth, (height - 8) / frame.realHeight);
      context.globalAlpha = isTitle && !reduced ? Math.min(1, (age % 2000) / 220, (2000 - age % 2000) / 300) : 1;
      context.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight,
        (width - frame.realWidth * scale) / 2 + frame.x * scale, (height - frame.realHeight * scale) / 2 + frame.y * scale,
        frame.cutWidth * scale, frame.cutHeight * scale);
      context.globalAlpha = 1;
    } else {
      context.fillStyle = '#efe4cc'; context.font = '14px sans-serif'; context.textAlign = 'center';
      context.fillText(scene.load.isLoading() ? 'Carregando exemplo…' : label, width / 2, 108);
    }
  };
  draw(start);
  if (!reduced) timer = window.setInterval(() => draw(performance.now()), 90);
  return () => window.clearInterval(timer);
}
