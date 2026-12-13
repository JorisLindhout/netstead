import type { World } from './sim/world';
import { fromWorld, toWorld } from './hex';

export class Soundscape {
  private context?: AudioContext;
  private sea?: GainNode;
  private beat = 0;
  private next = 0;
  enabled = typeof AudioContext !== 'undefined';
  private master?: GainNode;

  constructor() {
    try {
      this.enabled &&= localStorage.getItem('netstead.muted') !== 'yes';
    } catch {
      /* Private storage */
    }
    const unlock = (e: Event) => {
      if (!this.enabled || (e.target instanceof Element && e.target.closest('[data-id="sound"],[data-id="audio"]')))
        return;
      this.start();
    };
    for (const name of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(name, unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!this.context) return;
      if (document.hidden) void this.context.suspend();
      else if (this.enabled) this.start();
    });
  }

  toggle() {
    if (typeof AudioContext === 'undefined') return;
    this.enabled = !this.enabled;
    try {
      localStorage.setItem('netstead.muted', this.enabled ? 'no' : 'yes');
    } catch {
      /* Session only */
    }
    if (this.enabled) {
      this.start();
      if (this.master) this.master.gain.value = 0.8;
    } else if (this.master) this.master.gain.value = 0;
  }

  private start() {
    if (this.context?.state === 'running') return;
    const a = (this.context ??= new AudioContext());
    void a.resume().catch(() => {
      /* Retry on the next gesture. */
    });
    if (!this.sea) {
      this.master = a.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(a.destination);
      const noise = a.createBuffer(1, a.sampleRate * 4, a.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const source = a.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = a.createBiquadFilter();
      filter.frequency.value = 580;
      this.sea = a.createGain();
      this.sea.gain.value = 0;
      source.connect(filter).connect(this.sea).connect(this.master);
      source.start();
      this.cue('link');
    }
  }

  private note(hz: number, length: number, volume: number, delay = 0, type: OscillatorType = 'sine') {
    const a = this.context;
    if (!a || !this.master || !this.enabled || document.hidden) return;
    const start = a.currentTime + delay;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.08, length / 6));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + length);
  }

  cue(kind: string) {
    if (kind === 'place') {
      this.note(164, 0.16, 0.12, 0, 'triangle');
      this.note(110, 0.21, 0.12, 0.14, 'triangle');
      return;
    }
    const notes =
      kind === 'built'
        ? [370, 554, 740, 880]
        : kind === 'land'
          ? [294, 370, 440, 554, 660, 880]
          : kind === 'link'
            ? [440, 660]
            : kind === 'error'
              ? [220, 165]
              : [587];
    notes.forEach((hz, i) => this.note(hz, 0.55, 0.055, i * 0.11, 'triangle'));
  }

  update(w: World, target: { x: number; z: number }) {
    const t = this.context?.currentTime;
    if (!this.enabled || t == null || t < this.next) return;
    this.next = t + 0.64;
    const beat = this.beat++ % 32;
    const bass = [146.83, 110, 123.47, 98][Math.floor(beat / 8)];
    let active = 0,
      nearby = false;
    for (const b of w.buildings.values()) {
      if (!b.working) continue;
      active++;
      const p = toWorld(b);
      if (Math.hypot(p.x - target.x, p.z - target.z) < 5) nearby = true;
    }
    const h = fromWorld(target.x, target.z);
    const surf = (w.tile(h)?.land ?? -1) < 0 || w.isShore(h);
    this.sea?.gain.setTargetAtTime((surf ? 1 : 0.28) * (0.055 + 0.03 * Math.sin(t * 0.56)), t, 0.4);
    if (!(beat % 4)) this.note(bass, 3.5, 0.052);
    if ((active || beat % 8 < 4) && beat % 2) this.note(bass * [2, 3, 4, 3][(beat >> 1) & 3], 1.9, 0.037);
    if (active >= 4 && beat % 4 === 2) this.note([740, 660, 587, 440][beat >> 3], 2, 0.018);
    if (nearby) this.note(beat % 2 ? 185 : 130, 0.09, 0.023, 0.32, 'triangle');
  }
}
