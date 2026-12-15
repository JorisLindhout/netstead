import { translucentOverlay } from './materials';
import { SCENE_PALETTES } from '../design/pigments';
import * as T from 'three';
import type { Front } from '../sim/living';
import { Instances } from './instances';

const pigment = SCENE_PALETTES.front;

const tau = 2 * Math.PI;
const fract = (n: number) => n - Math.floor(n);

function hazeMaterial() {
  const size = 96;
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i++) {
    const x = (2 * ((i % size) + 0.5)) / size - 1;
    const y = (2 * (Math.floor(i / size) + 0.5)) / size - 1;
    data[i * 4 + 3] = 255 * Math.max(0, 1 - x * x - y * y) ** 2;
  }
  const map = new T.DataTexture(data, size, size);
  map.needsUpdate = true;
  map.magFilter = T.LinearFilter;
  return translucentOverlay(0.33, { map });
}

/** All positions are relative to the moving front used by the simulation. */
export class WeatherView {
  private readonly layer = new T.Group();
  private readonly haze = new Instances(this.layer, new T.PlaneGeometry(), hazeMaterial());
  private readonly streaks = new Instances(this.layer, new T.BoxGeometry(), translucentOverlay(0.76), 256);
  private readonly clouds = new Instances(
    this.layer,
    new T.SphereGeometry(1, 12, 7),
    new T.MeshLambertMaterial({
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
  );
  private readonly bolts = new Instances(
    this.layer,
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: pigment.flash }),
  );

  constructor(scene: T.Scene) {
    scene.add(this.layer);
  }

  update(f: Front | null, t: number) {
    this.layer.visible = !!f;
    if (!f) return;
    const r = f.radius;
    this.layer.position.set(f.x, 0, f.z);
    const storm = f.kind === 'storm',
      heat = f.kind === 'heat',
      fog = f.kind === 'fog';
    // The simulation advances in whole seconds. Interpolate the visual
    // phase so lightning is a brief flash even between simulation steps.
    const age = Math.max(0, f.duration - f.remaining + fract(t));
    const envelope = Math.max(0.06, Math.min(1, age / 1.2, f.remaining / 1.2));
    const tint = heat ? pigment.heat : fog ? pigment.fog : storm ? pigment.storm : pigment.rain;
    const batches = [this.haze, this.clouds, this.streaks, this.bolts];
    for (const b of batches) b.begin();

    // Shade the map without tinting neighboring islands or changing hit targets.
    this.haze.add(tint, 0, 0.074, 0, r * 3, 2.9 * r, 1, -Math.PI / 2);
    for (let i = 0; i < 24; i++) {
      const a = i * 2.39996 + t * 0.046;
      const d = r * Math.sqrt((i + 0.4) / 24);
      const x = Math.cos(a) * d,
        z = Math.sin(a) * d;
      if (fog) {
        this.haze.add(tint, x, 0.36 + 0.25 * Math.sin(t + i), z, 1.07 * r, 0.39 * r, 1, -0.88);
      } else if (!heat && i < 15) {
        // Keep thunderheads mostly on the upwind side so the town stays legible.
        const q = (0.6 + 0.14 * Math.sin(i * 7 + t)) * envelope;
        this.clouds.add(
          storm ? (i % 2 ? pigment.cloudLight : pigment.cloudDark) : pigment.cloud,
          r * 0.83 * Math.sin(a),
          1.9 + Math.cos(a * 2) * 0.23,
          z * 0.32 - r * 0.39,
          1.85 * q,
          0.72 * q,
          1.21 * q,
        );
      }
    }
    if (heat) {
      const sunY = 2.5 + Math.sin(t) * 0.13;
      this.clouds.add(pigment.sun, 0, sunY, 0, 0.51, 0.51, 0.51);
      this.haze.add(pigment.halo, 0, sunY, 0, 3, 3, 1, -0.86);
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10 + t * 0.2;
        this.streaks.add(
          pigment.rays,
          0.8 * Math.sin(a),
          sunY + 0.5 * Math.cos(a),
          -0.63 * Math.cos(a),
          0.067,
          0.305,
          0.062,
          -0.9,
          0,
          -a,
        );
      }
      for (let i = 0; i < 14; i++) {
        const d = r * Math.sqrt((i + 0.5) / 14) * 0.84;
        const a = i * 2.4,
          rise = fract(t * 0.43 + i * 0.761);
        for (let k = 0; k < 7; k++) {
          const phase = k * 0.72 - t * 3;
          this.streaks.add(
            pigment.heatWave,
            Math.cos(a) * d + Math.sin(phase) * 0.076,
            0.09 + rise * 0.99 + k * 0.105,
            Math.sin(a) * d,
            0.05 * Math.sin(Math.PI * rise),
            0.132,
            0.046,
            0,
            0,
            -0.5 * Math.cos(phase),
          );
        }
      }
    } else if (!fog) {
      const n = Math.min(320, Math.ceil(r * r * (storm ? 4 : 2.2)));
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996,
          d = Math.sqrt((i + 0.5) / n) * r;
        const drop = fract(t * (1.42 + fract(i * 0.419) * 0.62) + i * 0.613);
        const x = Math.cos(a) * d + (drop - 0.5) * (storm ? 0.96 : 0.38);
        this.streaks.add(
          i % 3 ? pigment.rainLight : pigment.rainDark,
          x,
          2.28 * (1 - drop),
          Math.sin(a) * d,
          0.023,
          storm ? 0.342 : 0.245,
          0.023,
          0,
          0,
          storm ? 0.39 : 0.16,
        );
      }
      if (storm) {
        const hit = Math.floor(age / 5.7),
          pulse = age - 5.7 * hit;
        if (pulse < 0.31) {
          const x = Math.sin(hit * 4.5) * r * 0.58,
            z = -r * 0.32;
          let x0 = x;
          for (let i = 1; i <= 6; i++) {
            const x1 = x + (i % 2 ? 0.29 : -0.17) - 0.044 * i;
            const dx = x1 - x0;
            this.bolts.add(
              SCENE_PALETTES.neutral.white,
              (x0 + x1) * 0.5,
              2.41 - (i - 0.5) * 0.39,
              z,
              0.094,
              Math.hypot(dx, 0.39) + 0.055,
              0.063,
              0,
              0,
              Math.atan2(dx, 0.39),
            );
            x0 = x1;
          }
          this.haze.add(pigment.lightning, x, 1, z, 2.2, 3.5, 1, -0.86);
        }
      }
    }
    for (const b of batches) b.end();
  }
}
