import type { World } from './sim/world';
import { fromWorld, toWorld } from './hex';

export class Soundscape {
  private context?: AudioContext;
  private sea?: GainNode;
  private beat = 0;
  private next = 0;
  enabled = false;

  toggle() {
    const a = (this.context ??= new AudioContext());
    this.enabled = !this.enabled;
    if (!this.enabled) {
      void a.suspend();
      return;
    }
    void a.resume();
    if (!this.sea) {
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
      source.connect(filter).connect(this.sea).connect(a.destination);
      source.start();
    }
    this.cue('link');
  }

  private note(hz: number, length: number, volume: number, delay = 0, type: OscillatorType = 'sine') {
    const a = this.context;
    if (!a || !this.enabled) return;
    const start = a.currentTime + delay;
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.08, length / 6));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(a.destination);
    osc.start(start);
    osc.stop(start + length);
  }

  cue(kind: string) {
    const notes =
      kind === 'land'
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
    if (!(beat % 4)) this.note(bass, 3.5, 0.033);
    if (active && beat % 2) this.note(bass * [2, 3, 4, 3][(beat >> 1) & 3], 1.9, 0.021);
    if (active >= 4 && beat % 4 === 2) this.note([740, 660, 587, 440][beat >> 3], 2, 0.018);
    if (nearby) this.note(beat % 2 ? 185 : 130, 0.09, 0.023, 0.32, 'triangle');
  }
}
