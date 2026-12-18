import type { Incident } from './sim/events';
import type { World } from './sim/world';
import { fromWorld, toWorld } from './hex';

// Minimal 1-sample silent PCM WAV to activate iOS playback audio session on first gesture.
const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

type AudioCtor = typeof AudioContext;
function audioContextCtor(): AudioCtor | undefined {
  return (
    globalThis.AudioContext ?? (globalThis as typeof globalThis & { webkitAudioContext?: AudioCtor }).webkitAudioContext
  );
}

function requestPlaybackSession() {
  const nav = globalThis.navigator as (Navigator & { audioSession?: { type: string } }) | undefined;
  if (!nav?.audioSession) return;
  try {
    nav.audioSession.type = 'playback';
  } catch {
    /* Unsupported audioSession value */
  }
}

export class Soundscape {
  private context?: AudioContext;
  private sea?: GainNode;
  private rain?: GainNode;
  private thunder?: GainNode;
  private lastStrike = -1;
  private beat = 0;
  private next = 0;
  private iosSessionUnlocked = false;
  enabled = typeof audioContextCtor() !== 'undefined';
  private master?: GainNode;

  constructor() {
    try {
      this.enabled &&= localStorage.getItem('netstead.muted') !== 'yes';
    } catch {
      /* Private storage */
    }
    requestPlaybackSession();
    const unlock = (e: Event) => {
      if (!this.enabled || (e.target instanceof Element && e.target.closest('[data-id="sound"],[data-id="audio"]')))
        return;
      this.start(true);
    };
    for (const name of ['touchstart', 'touchend', 'click', 'pointerdown', 'pointerup', 'keydown'])
      window.addEventListener(name, unlock, true);
    const resumeIfVisible = () => {
      if (!this.context) return;
      if (document.hidden) void this.context.suspend();
      else if (this.enabled) this.start(false);
    };
    document.addEventListener('visibilitychange', resumeIfVisible);
    window.addEventListener('pageshow', resumeIfVisible);
    window.addEventListener('focus', resumeIfVisible);
  }

  toggle() {
    if (typeof audioContextCtor() === 'undefined') return;
    this.enabled = !this.enabled;
    try {
      localStorage.setItem('netstead.muted', this.enabled ? 'no' : 'yes');
    } catch {
      /* Session only */
    }
    if (this.enabled) {
      this.start(true);
      if (this.master) this.master.gain.value = 0.8;
    } else if (this.master) this.master.gain.value = 0;
  }

  private unlockIosPlayback() {
    if (this.iosSessionUnlocked || typeof Audio === 'undefined') return;
    this.iosSessionUnlocked = true;
    try {
      const el = new Audio(SILENT_WAV);
      el.setAttribute('playsinline', '');
      void el.play().catch(() => {
        this.iosSessionUnlocked = false;
      });
    } catch {
      /* Audio element unavailable */
    }
  }

  private start(fromGesture = false) {
    requestPlaybackSession();
    if (fromGesture) this.unlockIosPlayback();
    if (this.context?.state === 'running') return;
    const Ctor = audioContextCtor();
    if (!Ctor) return;
    const a = (this.context ??= new Ctor());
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
      this.rain = a.createGain();
      this.thunder = a.createGain();
      this.thunder.gain.value = this.rain.gain.value = 0;
      const rumble = a.createBiquadFilter();
      rumble.frequency.value = 105;
      const drops = a.createBiquadFilter();
      drops.type = 'bandpass';
      drops.frequency.value = 2600;
      source.connect(drops).connect(this.rain).connect(this.master);
      source.connect(rumble).connect(this.thunder).connect(this.master);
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

  onIncident(event: Incident) {
    // A newly arrived storm has its own thunder sequence. Leave the music clock alone.
    if (event.kind === 'frontArrived') this.lastStrike = -1;
  }

  update(w: World, target: { x: number; z: number }) {
    const t = this.context?.currentTime;
    if (!this.enabled || t == null || t < this.next) return;
    this.next = t + 0.64;
    const front = w.living.weather;
    const wet = front && (front.kind === 'rain' || front.kind === 'storm');
    const near = wet ? Math.max(0, 1 - Math.hypot(front.x - target.x, front.z - target.z) / (front.radius * 2)) : 0;
    this.rain?.gain.setTargetAtTime(near * (front?.kind === 'storm' ? 0.092 : 0.047), t, 0.45);
    if (front?.kind === 'storm' && near && this.thunder) {
      const hit = Math.floor((front.duration - front.remaining) / 5.7);
      if (hit !== this.lastStrike) {
        this.lastStrike = hit;
        const gain = this.thunder.gain;
        gain.cancelScheduledValues(t);
        gain.setTargetAtTime(0.58 * near, t + 0.2, 0.07);
        gain.setTargetAtTime(0.001, t + 0.49, 0.62);
      }
    } else this.lastStrike = -1;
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
