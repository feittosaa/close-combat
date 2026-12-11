import { stageLight } from '../rendering/stageLight';
import { expect, it, vi } from 'vitest';
import { characterColor, CharacterColorEffect, correctedPixel, IDENTITY_CORRECTION, palettePixel, sheetCorrection } from '../rendering/characterColor';
import { getStageById } from '../rendering/stages/stageCatalog';
import { createStageLayout } from '../rendering/stages/stageLayout';

it('keeps ordinary training colors while differentiating the second mirrored fighter', () => {
  const stage = getStageById('sala-treino')!;
  const layout = createStageLayout(stage, 1024, 576, 488);
  const neutral = { shadow: [1, 1, 1], occlusion: 0, volume: .12, warmth: 0 };
  expect(characterColor(stage, layout, 500, 0, false)).toMatchObject({ ...neutral, alternate: false });
  expect(characterColor(stage, layout, 500, 0, true)).toMatchObject({ ...neutral, alternate: true });
  expect(characterColor(stage, layout, 500, 0, false).exposure).toBeCloseTo(1, 1);
});

it('changes clothing and magic colors while preserving skin and unrelated colors', () => {
  const shirt = palettePixel(136, 104, 48, 'bob');
  const poncho = palettePixel(176, 32, 32, 'texas');
  const magic = palettePixel(60, 180, 230, 'magic');
  expect(shirt[0]).toBeGreaterThan(shirt[1] * 2);
  expect(shirt[0]).toBeGreaterThan(136);
  // A dark shirt shadow the sheet correction turned purple still takes the red.
  const shadow = palettePixel(43, 30, 41, 'bob', [41, 28, 15]);
  expect(shadow[0]).toBeGreaterThan(shadow[1] * 1.5);
  expect(poncho[2]).toBeGreaterThan(poncho[0] * 2);
  expect(Math.max(...poncho)).toBe(176);
  expect(palettePixel(255, 145, 125, 'texas')).toEqual([255, 145, 125]);
  for (const [r, g, b] of [[240, 70, 190], [230, 60, 230]]) expect(palettePixel(r, g, b, 'texas')[2]).toBeGreaterThan(palettePixel(r, g, b, 'texas')[0]);
  expect(palettePixel(112, 64, 48, 'texas')).toEqual([112, 64, 48]);
  expect(palettePixel(241, 191, 146, 'texas')).toEqual([241, 191, 146]);
  expect(magic[0]).toBeGreaterThan(magic[2] * 2);
  expect(magic[0]).toBeGreaterThan(magic[1]);
  expect(palettePixel(60, 180, 230, 'texas')).toEqual([60, 180, 230]);
  expect(palettePixel(200, 220, 240, 'magic')).not.toEqual([200, 220, 240]);
  for (const [r, g, b] of [[150, 110, 235], [235, 120, 200], [180, 140, 240]]) {
    const speck = palettePixel(r, g, b, 'magic');
    expect(speck[0], `${r},${g},${b}`).toBeGreaterThan(speck[2] * 1.5);
  }
  // Shaded red that drifts toward orange still turns blue; leather of similar hue and lower saturation stays.
  for (const [r, g, b] of [[165, 52, 20], [140, 40, 18], [120, 44, 30]]) { const [red, , blue] = palettePixel(r, g, b, 'texas'); expect(blue, `${r},${g},${b}`).toBeGreaterThan(red * 2); }
  for (const leather of [[158, 99, 73], [100, 64, 50], [150, 100, 60]] as const) expect(palettePixel(leather[0], leather[1], leather[2], 'texas')).toEqual(leather);
  for (const palette of ['bob', 'texas', 'magic'] as const) {
    expect(palettePixel(240, 144, 80, palette)).toEqual([240, 144, 80]);
    expect(palettePixel(240, 224, 208, palette)).toEqual([240, 224, 208]);
  }
});

it('scopes canvas coloring to the fighter and updates it without wrapping repeatedly', () => {
  const context = { filter: 'none', save: vi.fn(), restore: vi.fn() };
  const render = vi.fn((_renderer: unknown) => expect(context.filter).toBe('brightness(0.9)'));
  const sprite = { scene: { sys: { game: { renderer: { type: 1 } } } }, renderCanvas: render };
  const effect = new CharacterColorEffect();
  effect.apply(sprite as never, {});
  const wrapped = sprite.renderCanvas;
  effect.apply(sprite as never, { exposure: .9 });
  expect(sprite.renderCanvas).toBe(wrapped);
  sprite.renderCanvas({ currentContext: context } as never);
  expect(render).toHaveBeenCalledOnce();
  expect(context.save).toHaveBeenCalledOnce();
  expect(context.restore).toHaveBeenCalledOnce();
});

it('turns the muted olive of Bob’s crouching shirt red while keeping the trousers and skin', () => {
  for (const shirt of [[145, 103, 70], [148, 105, 72]] as const) {
    const [r, g, b] = shirt;
    const [red, green] = palettePixel(r, g, b, 'bob-crouch');
    expect(red).toBeGreaterThan(green * 3);
    expect(palettePixel(r, g, b, 'bob')).toEqual(shirt);
  }
  for (const [r, g, b] of [[139, 70, 52], [246, 161, 112]] as const) {
    expect(palettePixel(r, g, b, 'bob-crouch')).toEqual([r, g, b]);
  }
});

it('lights a fighter near a flame and follows the layer parallax', () => {
  const original = getStageById('saloon')!;
  const flame = original.layers.find(layer => layer.id.startsWith('chama-'))!;
  const stage = { ...original, layers: [{ ...flame, parallax: .5 }] };
  const layout = createStageLayout(stage, 1024, 576, 488);
  const center = (flame.x + flame.size!.width / 2) * layout.scale;
  const near = characterColor(stage, layout, center + 50, 100, false);
  const far = characterColor(stage, layout, center + 500, 100, false);
  expect(near.warmth).toBeGreaterThan(far.warmth!);
  expect(far.warmth).toBeLessThan(.2);
});

const lit = { exposure: .9, shadow: [.9, .84, .8], occlusion: .2, warmth: .3 } as const;
const webglSprite = () => {
  const added: string[] = [];
  const sprite = {
    scene: { sys: { game: { renderer: { type: 2 } } } },
    pipeline: { name: 'MultiPipeline' }, pipelineData: {} as Record<string, unknown>,
    setPipeline: vi.fn((name: string) => { added.push(name); sprite.pipeline = { name }; }),
  };
  return { sprite, added };
};

it.each([['palette from the start', false], ['lit first, palette added later', true]] as const)('recolors and lights every sprite through the one shared pipeline (%s)', (_name, plainFirst) => {
  const { sprite, added } = webglSprite();
  const effect = new CharacterColorEffect();
  if (plainFirst) {
    effect.apply(sprite as never, { ...lit, alternate: false }, 'bob');
    expect(sprite.pipelineData).toMatchObject({ palette: 0, lit: true });
  }
  effect.apply(sprite as never, { ...lit, alternate: true }, 'bob');
  effect.apply(sprite as never, { ...lit, exposure: .8, alternate: true }, 'bob');
  expect(added).toEqual(['character-color']);
  expect(sprite.pipelineData).toMatchObject({ palette: 1, lit: true, exposure: .8, occlusion: .2, warmth: .3, shadow: [.9, .84, .8] });
  effect.apply(sprite as never, { alternate: false }, 'bob');
  expect(sprite.pipelineData).toMatchObject({ palette: 0, lit: false });
});

it('adds no lighting pass to sprites on a neutral stage, and never rotates hue', () => {
  const { sprite, added } = webglSprite();
  new CharacterColorEffect().apply(sprite as never, { alternate: false }, 'texas');
  expect(added).toEqual([]);
});

it('keeps the Texas poncho red on every stage: lighting only multiplies and deepens, it never changes the hue', () => {
  const poncho = [176, 32, 32] as const;
  const hueOf = ([r, g, b]: readonly number[]) => { const max = Math.max(r, g, b), d = max - Math.min(r, g, b); return ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360; };
  for (const id of ['fazenda', 'saloon-dia', 'saloon-noite', 'saloon']) {
    const stage = getStageById(id)!, layout = createStageLayout(stage, 1024, 576, 488);
    const { exposure = 1, shadow = [1, 1, 1], occlusion = 0 } = characterColor(stage, layout, 500, 0, false);
    const lum = (.299 * poncho[0] + .587 * poncho[1] + .114 * poncho[2]) / 255, shade = 1 - Math.min(1, Math.max(0, (lum - .05) / .65)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (lum - .05) / .65)));
    const lighted = poncho.map((value, channel) => value * (1 + (shadow[channel] - 1) * shade) * (1 - occlusion * shade) * exposure);
    const gap = Math.abs(hueOf(lighted) - hueOf(poncho));
    expect(Math.min(gap, 360 - gap), id).toBeLessThan(12);
  }
});

it('corrects a sheet by its own matrix and offset, leaving uncorrected sheets and the idle reference alone', () => {
  expect(correctedPixel(120, 80, 40, IDENTITY_CORRECTION)).toEqual([120, 80, 40]);
  // Rows: red takes the green, green gains a quarter, blue is cleared; the result stays within 0–255.
  expect(correctedPixel(120, 80, 40, [0, 1, 0, 0, 0, 1, 0, .25, 0, 0, 0, 0])).toEqual([80, 144, 0]);
  expect(correctedPixel(250, 250, 250, [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1])).toEqual([255, 250, 0]);
  expect(sheetCorrection('bob-idle')).toBeUndefined();
  expect(sheetCorrection('bob-idle-normal')).toBeUndefined();
  expect(sheetCorrection(undefined)).toBeUndefined();
  expect(sheetCorrection('bob-defeat')).toHaveLength(12);
});

it('draws a fighter with corrected sheets through the colour pipeline even without palette or light', () => {
  const { sprite } = webglSprite();
  Object.assign(sprite, { texture: { key: 'bob-defeat' } });
  new CharacterColorEffect().apply(sprite as never, { alternate: false }, 'bob');
  expect(sprite.setPipeline).toHaveBeenCalled();
});

it('recolours the alternate palette by the drawn colour, so a corrected sheet keeps the same red areas', () => {
  // A drawn shirt tone, and a correction that dulls it below the saturation the palette selects.
  const drawn = [136, 104, 48] as const;
  const corrected = correctedPixel(...drawn, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, .15]);
  expect(palettePixel(...corrected, 'bob')).toEqual(corrected);
  const recolored = palettePixel(...corrected, 'bob', drawn);
  expect(recolored[0]).toBeGreaterThan(recolored[1] * 2);
});

it('lights a fighter more where the stage is brighter and lets the lighter side show on the figure', () => {
  const noite = getStageById('saloon-noite')!, layout = createStageLayout(noite, 1024, 576, 488);
  const samples = Array.from({ length: 9 }, (_, index) => (index + .5) / 9).map(fraction => ({ fraction, ...stageLight(noite.id, fraction) }));
  const brightest = samples.reduce((a, b) => b.exposure > a.exposure ? b : a), darkest = samples.reduce((a, b) => b.exposure < a.exposure ? b : a);
  expect(brightest.exposure).toBeGreaterThan(darkest.exposure);
  expect(brightest.exposure - darkest.exposure).toBeLessThanOrEqual(.16 + 1e-9);
  // Beside the dark spot, the light is on the side of the bright one.
  const towardBright = Math.sign(brightest.fraction - darkest.fraction);
  expect(Math.sign(stageLight(noite.id, darkest.fraction + .04 * towardBright).side)).toBe(towardBright);
  expect((characterColor(noite, layout, darkest.fraction * layout.worldWidth, 0, false).exposure ?? 1)).toBeLessThan(characterColor(noite, layout, brightest.fraction * layout.worldWidth, 0, false).exposure ?? 1);
  expect(stageLight('inexistente', .5)).toEqual({ exposure: 1, side: 0 });
});
