import { controlsText } from '../content/en/controlsText';
import { modes } from '../content/en/layers';
import type { World } from '../sim/world';
import type { Renderer } from '../render/renderer';
import type { Soundscape } from '../audio';
import { button, emptyState } from './components';
export function settings(
  w: World,
  r: Renderer,
  audio: Soundscape,
  callbacks: { speedLabel(): string; cycleSpeed(): void; list(): number[]; load(seed: number): void },
  show: (title: string, body: string) => void,
) {
  let low = false;
  function menu() {
    show(
      controlsText.island(w.seed),
      `
      <section class="menu-play">
        ${button('speed', controlsText.speed(callbacks.speedLabel()))}
        ${button('audio', audio.enabled ? controlsText.soundOn : controlsText.soundOff, audio.enabled)}
        ${button('quality', low ? controlsText.graphicsLow : controlsText.graphicsHigh)}
        ${button('report', controlsText.trendsConstruction, false, true)}
      </section>
      <section>${Object.entries(modes)
        .map(([id, label]) => button(id, label, id === w.mode))
        .join('')}
      <small>${w.mode === 'cozy' ? controlsText.cozyDescription : w.mode === 'standard' ? controlsText.standardDescription : controlsText.challengeDescription}</small></section>
      <section>${button('undo', controlsText.undo)}${button('redo', controlsText.redo)}${button('save', controlsText.saveNow)}
      <small>${controlsText.undoHint}</small></section>
      <section>${button('retry', controlsText.restartIsland)}${button('new', controlsText.newIsland)}${button('saved', controlsText.saves)}</section>
      <small>${controlsText.shortcuts}</small>`,
    );
  }

  function select(id: string) {
    if (id === 'speed') {
      callbacks.cycleSpeed();
      menu();
      return true;
    }
    if (id === 'audio') {
      audio.toggle();
      menu();
      return true;
    }
    if (id === 'quality') {
      low = !low;
      r.setQuality(low ? 'low' : 'high');
      menu();
      return true;
    }
    if (id === 'standard' || id === 'cozy' || id === 'challenge') {
      if (w.mode !== id) {
        w.mode = id;
        w.riotAge = 0;
      }
      menu();
      return true;
    }
    if (id === 'saved') {
      const seeds = callbacks.list();
      show(
        controlsText.savedIslands,
        seeds.length
          ? seeds.map((seed) => button('load' + seed, controlsText.island(seed), seed === w.seed, true)).join('')
          : emptyState(controlsText.emptySaves),
      );
      return true;
    }
    if (id.startsWith('load')) {
      callbacks.load(Number(id.slice(4)));
      return true;
    }

    return false;
  }
  return { menu, select };
}
