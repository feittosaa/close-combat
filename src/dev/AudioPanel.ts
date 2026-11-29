import type Phaser from 'phaser';
import { fightSoundEffects, type FightSoundEffect } from '../audio/fightSoundCatalog';
import { effectGain } from '../audio/audioSettings';
import { animateAudioExample, audioExamples } from './audioExamples';
import { addSoundChoice, balanceSoundChances, MAX_SOUND_VARIANTS, publishAudioOverrides, saveSoundChoices, soundChoices, type EditableSound } from './audioOverrides';
import { button, el, input, labelled } from './panelControls';

type PreviewSound = ReturnType<Phaser.Sound.BaseSoundManager['add']>;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export class AudioPanel {
  private effect = fightSoundEffects[0];
  private filter = '';
  private list?: HTMLElement;
  private detail?: HTMLElement;
  private stopAnimation?: () => void;
  private preview?: { key: string; sound: PreviewSound; loop: boolean };
  private rows = new Map<string, { chance: HTMLInputElement; volume: HTMLInputElement; play: HTMLButtonElement; loop: HTMLButtonElement }>();
  private edits = Promise.resolve();

  constructor(private readonly scene: Phaser.Scene, private readonly status: HTMLElement) {}

  mount(page: HTMLElement): void {
    const layout = el('div', 'developer-split developer-audio');
    const sidebar = el('div', 'developer-audio-sidebar');
    const filter = input('search', this.filter, 'Buscar por uso ou arquivo');
    this.list = el('div', 'developer-list developer-audio-list');
    this.detail = el('div', 'developer-audio-detail developer-scroll');
    filter.oninput = () => { this.filter = filter.value; this.renderList(); };
    sidebar.append(filter, this.list);
    layout.append(sidebar, this.detail);
    page.append(layout);
    this.renderList();
    this.renderDetail();
  }

  saveButton(): HTMLButtonElement {
    const save = button('Salvar áudios no código', () => {
      save.disabled = true;
      const page = this.detail?.parentElement;
      if (page) page.inert = true;
      this.status.textContent = 'Gravando áudios no código…';
      this.edits = this.edits.then(async () => {
        try {
          this.status.textContent = await publishAudioOverrides() ? 'Áudios gravados no código.' : 'Nenhum ajuste de áudio para gravar.';
        } catch (error) {
          this.status.textContent = `Falha ao salvar. Seus ajustes continuam no navegador. ${error instanceof Error ? error.message : ''}`;
        } finally {
          save.disabled = false;
          if (page) page.inert = false;
        }
      });
    });
    return save;
  }

  unmount(): void {
    this.stopAnimation?.();
    this.stopAnimation = undefined;
    this.stopPreview();
    this.list = undefined;
    this.detail = undefined;
    this.rows.clear();
  }

  private renderList(): void {
    if (!this.list) return;
    const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const query = normalize(this.filter.trim());
    const visible = fightSoundEffects.filter(effect => {
      const { label, usage } = audioExamples[effect];
      return normalize([label, usage, ...soundChoices(effect).map(choice => choice.name)].join(' ')).includes(query);
    });
    this.list.replaceChildren(...visible.map(effect => {
      const entry = button(audioExamples[effect].label, () => {
        this.effect = effect;
        this.status.textContent = '';
        this.list?.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
        entry.setAttribute('aria-pressed', 'true');
        this.renderDetail();
      });
      entry.setAttribute('aria-pressed', String(this.effect === effect));
      return entry;
    }));
    if (!visible.length) this.list.append(el('p', 'developer-hint', 'Nenhum uso encontrado.'));
  }

  private renderDetail(): void {
    if (!this.detail) return;
    this.stopAnimation?.();
    this.stopPreview();
    this.rows.clear();
    const effect = this.effect;
    const { label, usage } = audioExamples[effect];
    const choices = soundChoices(effect);
    const canvas = el('canvas');
    canvas.width = 320; canvas.height = 200;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Exemplo de ${label.toLowerCase()}`);
    const figure = el('figure', 'developer-audio-example');
    figure.append(canvas, el('figcaption', 'developer-hint', 'Exemplo do uso no jogo'));
    const content = el('div', 'developer-audio-editor');
    const hint = choices.length > 1
      ? 'As chances somam 100%. Cada variante recebe pelo menos 1%. Ao editar uma, as demais se ajustam.'
      : choices.length === 1 ? 'Uma única variante toca em 100% das vezes.' : 'Este evento está sem áudio.';
    content.append(el('h2', '', label), el('p', '', usage), el('p', 'developer-hint', hint));
    for (const choice of choices) content.append(this.variantRow(effect, choice));
    const upload = el('input');
    upload.type = 'file'; upload.accept = 'audio/*,.wav,.mp3,.ogg,.flac,.m4a'; upload.hidden = true;
    upload.onchange = () => {
      const file = upload.files?.[0];
      upload.value = '';
      if (!file) return;
      this.edit(effect, () => addSoundChoice(this.scene, effect, file), true);
    };
    const add = button('Adicionar áudio…', () => upload.click());
    add.disabled = choices.length >= MAX_SOUND_VARIANTS;
    content.append(add, upload, el('p', 'developer-hint', 'Os ajustes afetam o jogo em modo Dev e ficam salvos neste navegador. Use «Salvar áudios no código» para aplicar também ao mix do projeto.'));
    this.detail.replaceChildren(content, figure);
    this.stopAnimation = animateAudioExample(this.scene, canvas, effect);
    this.refreshRows();
  }

  private variantRow(effect: FightSoundEffect, choice: EditableSound): HTMLElement {
    const row = el('div', 'developer-audio-variant');
    const chance = input('number', '');
    chance.min = '1'; chance.step = '0.01';
    chance.setAttribute('aria-label', `Probabilidade de ${choice.name}`);
    chance.onchange = () => {
      const value = chance.valueAsNumber;
      if (!Number.isFinite(value)) { this.refreshRows(); return; }
      this.edit(effect, () => saveSoundChoices(effect, balanceSoundChances(soundChoices(effect), choice.key, value)));
    };
    const volume = input('number', '');
    volume.min = '0'; volume.max = '200'; volume.step = '0.01';
    volume.setAttribute('aria-label', `Volume de ${choice.name}`);
    volume.onchange = () => {
      const value = volume.valueAsNumber;
      if (!Number.isFinite(value)) { this.refreshRows(); return; }
      this.edit(effect, () => saveSoundChoices(effect, soundChoices(effect).map(sound => sound.key === choice.key
        ? { ...sound, volume: Math.round(clamp(value, 0, 200) * 100) / 100 } : sound)));
    };
    const play = button('Ouvir', () => this.listen(choice.key, false));
    const loop = button('Loop', () => this.listen(choice.key, true));
    loop.setAttribute('aria-label', `Loop de ${choice.name}`);
    const remove = button('Remover', () => this.edit(effect, async () => {
      await saveSoundChoices(effect, balanceSoundChances(soundChoices(effect).filter(sound => sound.key !== choice.key)));
      if (choice.file) this.scene.cache.audio.remove(choice.key);
    }, true));
    remove.setAttribute('aria-label', `Remover ${choice.name}`);
    const controls = el('div', 'developer-row');
    controls.append(play, loop, labelled('Chance (%)', chance), labelled('Volume (%)', volume), remove);
    row.append(el('strong', '', choice.name), controls);
    this.rows.set(choice.key, { chance, volume, play, loop });
    return row;
  }

  private edit(effect: FightSoundEffect, save: () => Promise<void>, structural = false): void {
    this.edits = this.edits.then(async () => {
      let message = 'Ajustes de áudio salvos.';
      try { await save(); }
      catch (error) { message = error instanceof Error ? error.message : 'Não foi possível salvar os ajustes de áudio.'; }
      if (!this.detail || this.effect !== effect) return;
      if (structural) { this.renderList(); this.renderDetail(); }
      else this.refreshRows();
      this.status.textContent = message;
    });
  }

  private refreshRows(): void {
    const choices = soundChoices(this.effect);
    for (const choice of choices) {
      const row = this.rows.get(choice.key);
      if (!row) continue;
      row.chance.value = String(Number(choice.chance.toFixed(2)));
      row.chance.max = String(101 - choices.length);
      row.chance.disabled = choices.length === 1;
      row.volume.value = String(choice.volume);
      row.play.disabled = row.loop.disabled = !this.scene.cache.audio.exists(choice.key);
      const active = this.preview?.key === choice.key;
      row.play.textContent = active ? 'Parar' : 'Ouvir';
      row.play.setAttribute('aria-label', `${row.play.textContent} ${choice.name}`);
      row.loop.setAttribute('aria-pressed', String(active && this.preview?.loop === true));
      const sound = this.preview?.sound;
      if (active && sound && 'setVolume' in sound && typeof sound.setVolume === 'function') {
        sound.setVolume(effectGain(choice.volume / 100));
      }
    }
  }

  private listen(key: string, loop: boolean): void {
    const choice = soundChoices(this.effect).find(sound => sound.key === key);
    if (!choice || !this.scene.cache.audio.exists(key)) return;
    const stop = this.preview?.key === key && (!loop || this.preview.loop);
    this.stopPreview();
    if (!stop) {
      this.status.textContent = '';
      const sound = this.scene.sound.add(key);
      this.preview = { key, sound, loop };
      sound.once('complete', () => { this.stopPreview(); this.refreshRows(); });
      const start = choice.seek ?? 0;
      const config = { volume: effectGain(choice.volume / 100), loop };
      const played = start > 0 && start < sound.totalDuration && sound.addMarker({ name: 'preview', start, duration: sound.totalDuration - start })
        ? sound.play('preview', config) : sound.play(config);
      if (!played) {
        this.stopPreview();
        this.status.textContent = 'Não foi possível reproduzir este áudio.';
      }
    }
    this.refreshRows();
  }

  private stopPreview(): void {
    this.preview?.sound.destroy();
    this.preview = undefined;
  }
}
