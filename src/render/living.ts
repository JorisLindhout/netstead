import { SCENE_PALETTES } from '../design/pigments';
import type { Incident } from '../sim/events';
import { GROWTH } from '../config/clients';
import { surfaceY, terrainHeightAt } from './terrain';
import { CLIENT, DIMENSIONS, MOTION, walkPhase } from '../design/scene';
import * as T from 'three';
import { toWorld } from '../hex';
import type { Client } from '../sim/living';
import type { World } from '../sim/world';
import { excavation, frame } from './construction';
import { WeatherView } from './front';
import { Instances } from './instances';
import { brass, ink, milk, coral, mint, teal, plum } from './kit';
import { flatSurface, paintedSurface } from './materials';
import { Neighborhood, survey } from './neighborhood';
import { onLink, onLinkPose, RepairView } from './repairs';
import { signalGeometry, SIGNAL_TINT } from './network';
import { WEAR } from '../config/wear';
import { digitalGrade } from '../sim/wear';

const pigment = SCENE_PALETTES.living;

const surveyPlot = survey();
const skin = [pigment.skinPeach, pigment.skinTan, pigment.skinUmber, pigment.skinCream];
const hair = [ink, pigment.auburn, pigment.brown, pigment.ginger];
const outfit = [teal, plum, coral, pigment.shirtBlue];
const statusColor: Record<Client['status'], number> = {
  excellent: pigment.excellent,
  good: pigment.good,
  slow: pigment.slow,
  unstable: pigment.unstable,
  offline: pigment.offline,
  abandoned: pigment.abandoned,
};

function phase(c: Client) {
  return c.age < GROWTH.surveyUntil
    ? 'survey'
    : c.age < GROWTH.excavationUntil
      ? 'excavation'
      : c.age < GROWTH.settledAge
        ? 'frame'
        : c.kind + c.level;
}

class Plot {
  readonly root = new T.Group();
  private shape = '';

  dispose() {
    this.root.removeFromParent();
  }

  update(c: Client, t: number, lights: Instances, neighborhood: Neighborhood, baseY: number) {
    const key = phase(c);
    if (key !== this.shape) {
      this.shape = key;
      this.root.clear();

      if (c.age < GROWTH.surveyUntil) this.root.add(surveyPlot.clone());
      else if (c.age < GROWTH.excavationUntil) this.root.add(excavation());
      else if (c.age < GROWTH.settledAge) this.root.add(frame());
    }
    const { x, z } = toWorld(c);
    this.root.position.set(x, baseY + 0.035, z);
    this.root.rotation.y = Math.sin(c.id * 2.31) * 0.21;
    if (c.age < GROWTH.settledAge) return;
    const height = neighborhood.plot(c, t, x, z, this.root.rotation.y, baseY + 0.035);
    const abandoned = c.status === 'abandoned';

    if (abandoned) return;
    const warning = c.status === 'unstable' || c.status === 'offline';
    const r = warning ? 0.103 + Math.sin(t * 4.7) * 0.026 : 0.065;
    lights.add(statusColor[c.status], x - 0.48, baseY + 0.38, z + 0.41, r, r, r);
    if (warning && c.badTime >= GROWTH.warningBadTime) {
      const rise = baseY + height + Math.sin(t * 2 + c.id) * 0.045;
      lights.add(coral, x, rise + 0.135, z, 0.066, 0.156, 0.066);
      lights.add(coral, x, rise - 0.096, z, 0.062, 0.062, 0.062);
    }
    if (c.priority) lights.add(brass, x + 0.46, baseY + 0.38, z + 0.41, 0.072, 0.072, 0.072);
  }
}

/** Shared instance buffers keep the number of draw calls independent of packet and pedestrian counts. */
export class LivingScene {
  private readonly plots = new Map<number, Plot>();
  private readonly crews = new Map<number, RepairView | undefined>();
  private readonly people: Instances;
  private readonly lights: Instances;
  private readonly cables: Instances;
  private readonly bolts: Instances;
  private readonly weather: WeatherView;
  private readonly neighborhood: Neighborhood;
  private readonly frustum = new T.Frustum();
  private readonly clip = new T.Matrix4();
  private readonly bounds = new T.Sphere(new T.Vector3(), 2.3);
  private readonly direction = new Map<number, number>();

  constructor(private scene: T.Scene) {
    const sphere = new T.SphereGeometry(1, 8, 5);
    this.people = new Instances(scene, sphere, paintedSurface(), 512);
    this.lights = new Instances(scene, sphere, flatSurface(), 256);
    this.cables = new Instances(scene, new T.BoxGeometry(), flatSurface(), 128);
    this.bolts = new Instances(
      scene,
      signalGeometry(SIGNAL_TINT),
      new T.MeshBasicMaterial({ vertexColors: true }),
      256,
    );
    this.weather = new WeatherView(scene);
    this.neighborhood = new Neighborhood(scene);
  }

  onIncident(event: Incident) {
    // Schedule the crew now, but allocate its meshes in scene order after the plots.
    // Creating scene objects during dispatch changes the seeded variation of later meshes.
    if (event.kind === 'linkDamaged' && !this.crews.has(event.segment)) this.crews.set(event.segment, undefined);
    if (event.kind === 'linkRestored') this.releaseCrew(event.segment);
  }

  private repairCrew(id: number) {
    let crew = this.crews.get(id);
    if (!crew) {
      crew = new RepairView();
      this.scene.add(crew.root);
      this.crews.set(id, crew);
    }
    return crew;
  }

  private releaseCrew(id: number) {
    const crew = this.crews.get(id);
    if (crew) this.scene.remove(crew.root);
    this.crews.delete(id);
  }

  update(w: World, t: number, camera?: T.OrthographicCamera) {
    if (camera) {
      camera.updateMatrixWorld();
      this.frustum.setFromProjectionMatrix(
        this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
    }
    this.neighborhood.begin();
    const l = w.living;
    this.weather.update(l.weather, t);
    this.people.begin();
    this.lights.begin();
    this.cables.begin();
    this.bolts.begin();
    this.direction.clear();
    const fault = l.nodeFault && w.junctions.get(l.nodeFault.node);
    const blackout = l.blackout && w.buildings.get(l.blackout.building);
    for (const item of [fault, blackout]) {
      if (!item) continue;
      const p = toWorld(item);
      const y = (item === fault ? 0.55 : 1.7) + 0.05 * Math.sin(4 * t);
      this.lights.add(pigment.fault, p.x, y, p.z, 0.18, 0.18, 0.18);
      this.lights.add(pigment.faultBadge, p.x, y + 0.06, p.z + 0.15, 0.125, 0.04, 0.04);
    }
    for (const [id, v] of this.plots) {
      if (l.clients.has(id)) continue;
      v.dispose();
      this.plots.delete(id);
    }
    for (const c of l.clients.values()) {
      let plot = this.plots.get(c.id);
      if (!plot) {
        plot = new Plot();
        this.scene.add(plot.root);
        this.plots.set(c.id, plot);
      }
      if (c.annex) {
        const annex = toWorld(c.annex);
        const annexY = surfaceY(w.tile(c.annex));
        this.bounds.center.set(annex.x, annexY + 0.7, annex.z);
        if (!camera || this.frustum.intersectsSphere(this.bounds)) {
          if (c.age >= 16) this.neighborhood.campus(c, annex.x, annex.z, annexY + 0.035);
          else {
            // Corner stakes mark the reserved wing even during the survey.
            for (const dx of [-0.48, 0.48])
              for (const dz of [-0.42, 0.42]) {
                this.cables.add(brass, annex.x + dx, annexY + 0.18, annex.z + dz, 0.08, 0.36, 0.08);
                this.cables.add(milk, annex.x + dx, annexY + 0.33, annex.z + dz, 0.09, 0.08, 0.09);
              }
          }
        }
      }
      const pos = toWorld(c);
      const baseY = surfaceY(w.tile(c));
      this.bounds.center.set(pos.x, baseY + 0.7, pos.z);
      plot.root.visible = !camera || this.frustum.intersectsSphere(this.bounds);
      if (!plot.root.visible) {
        // The overlay still needs the traffic direction of a hidden neighborhood.
        this.directionOf(c, w);
        continue;
      }
      plot.update(c, t, this.lights, this.neighborhood, baseY);
      if (c.age < GROWTH.settledAge) {
        if (c.age >= 5) this.resident(c, t, 0, true);
        continue;
      }
      if (!c.population || c.status === 'abandoned') continue;
      // Successful homes have a little curl of wood smoke by the chimney.
      if (c.kind === 'house' && c.satisfaction > 0.7 && c.served > 0) {
        const p = plot.root.position,
          a = plot.root.rotation.y;
        for (let k = 0; k < 3; k++) {
          const rise = (t * 0.51 + c.id * 0.25 + k / 3) % 1;
          const r = 0.07 * Math.sin(Math.PI * rise);
          this.people.add(
            milk,
            p.x + 0.312 * Math.cos(a) - 0.132 * Math.sin(a) + 0.23 * rise,
            0.674 + c.level * CLIENT.storey + rise * 0.63,
            p.z - 0.132 * Math.cos(a) - 0.312 * Math.sin(a),
            r,
            r,
            r,
          );
        }
      }
      this.resident(c, t, 0, false);
      if (c.population > 12) this.resident(c, t, 1, false);
      if (c.node != null && c.served > 0) this.lastMile(c, w, t);
    }
    // Restores, demolition and undo can change faults without emitting a new incident.
    for (const sid of this.crews.keys()) {
      if (!l.faults.has(sid) || !w.segments.has(sid)) this.releaseCrew(sid);
    }
    for (const f of l.faults.values()) {
      const s = w.segments.get(f.segment);
      if (!s) continue;
      const crew = this.repairCrew(s.id);
      crew.update(w, s, f, t, this.lights);
      for (let i = 0; i < s.len; i++) {
        const a = onLink(s, i / s.len),
          b = onLink(s, (i + 1) / s.len);
        const dx = b.x - a.x,
          dz = b.z - a.z;
        this.cables.add(
          pigment.severed,
          (a.x + b.x) / 2,
          0.106,
          (a.z + b.z) / 2,
          Math.hypot(dx, dz) * 0.72,
          0.049,
          0.143,
          0,
          -Math.atan2(dz, dx),
        );
      }
    }
    for (const [id, stats] of l.links) {
      const s = w.segments.get(id);
      if (!s || !(stats.load > 0) || s.foul > 0 || l.faults.has(id)) continue;
      const load = stats.load / stats.capacity;
      const density = WEAR.boltDensity[digitalGrade(s.digitalWear)];
      const count = Math.max(1, Math.round(s.len * (0.16 + load * 0.36) * density));
      const tint = load > 0.93 ? pigment.overloaded : load > 0.76 ? pigment.busy : pigment.flowing;
      const dir = this.direction.get(id) ?? 1;
      // Digital load rides the fiber shoulder; freight is the walking carrier alone.
      const offset = s.span ? 0 : s.express ? 0.213 : 0.153;
      for (let k = 0; k < count; k++) {
        const f = ((t * (s.express ? MOTION.express : MOTION.link)) / s.len + k / count + id * 0.382) % 1;
        const travel = dir === 1 ? f : 1 - f;
        const { x, z, angle } = onLinkPose(s, travel);
        const scale = Math.min(1, travel * 5, (1 - travel) * 5);
        this.bolts.add(
          tint,
          x - Math.sin(angle) * offset,
          0.153,
          z + Math.cos(angle) * offset,
          scale,
          scale,
          scale,
          0,
          -angle + (dir === 1 ? 0 : Math.PI),
          0,
        );
      }
    }
    this.neighborhood.end();
    this.people.end();
    this.lights.end();
    this.cables.end();
    this.bolts.end();
  }

  private lastMile(c: Client, w: World, t: number) {
    const node = w.junctions.get(c.node!);
    if (!node) return;
    const a = toWorld(node),
      b = toWorld(c);
    const dx = b.x - a.x,
      dz = b.z - a.z,
      d = Math.hypot(dx, dz);
    if (!d) return;
    const color = c.status === 'slow' || c.status === 'unstable' ? brass : mint;
    const steps = Math.ceil(d / 0.27);
    // Follow the sloped surface, so the line climbs a rise instead of stepping through it.
    const drape = (u: number) => terrainHeightAt(w, a.x + u * dx, a.z + u * dz);
    for (let i = 1; i < steps; i++) {
      const u = i / steps;
      this.cables.add(
        teal,
        a.x + u * dx,
        drape(u) + 0.075,
        a.z + u * dz,
        (d / steps) * 0.61,
        0.033,
        0.052,
        0,
        -Math.atan2(dz, dx),
      );
    }
    const f = ((t * MOTION.lastMile) / d + c.id * 0.117) % 1;
    this.lights.add(
      color,
      a.x + dx * f,
      drape(f) + 0.145,
      a.z + dz * f,
      DIMENSIONS.signalRadius,
      0.066,
      DIMENSIONS.signalRadius,
    );
    this.directionOf(c, w);
  }

  private directionOf(c: Client, w: World) {
    if (c.node === null) return;
    // The simulation lists the dominant route from receiver to source.
    let to = c.node;
    for (const id of c.route) {
      const s = w.segments.get(id);
      if (!s) break;
      if (!this.direction.has(id)) this.direction.set(id, to === s.b ? 1 : -1);
      to = to === s.b ? s.a : s.b;
    }
  }

  private resident(c: Client, t: number, k: number, builder: boolean) {
    const i = (c.id + k) % 4;
    const home = toWorld(c);
    // A changing rate times the town's age teleports everyone on service ticks.
    // Stable individual rhythms also survive culling, pauses and save restores.
    const seed = c.id * 1.73 + k * 2.61;
    const phase = walkPhase(t, seed);
    const x = home.x + (builder ? 0.58 : Math.sin(phase) * DIMENSIONS.residentWalkRadius);
    const z = home.z + (builder ? 0.64 : 0.606 + 0.112 * k);
    const stride = builder ? 0 : Math.sin(phase * 11 + seed) * Math.cos(phase);
    const y = 0.043 + stride * stride * DIMENSIONS.residentBob;
    const p = this.people;
    for (const side of [-1, 1]) {
      p.add(
        ink,
        x + side * (0.04 + stride * 0.038),
        0.086 + Math.max(0, side * stride) * 0.024,
        z,
        0.038,
        0.042,
        0.057,
      );
      p.add(
        skin[i],
        x + side * 0.093,
        y + 0.135 + (builder ? Math.sin(t * 8 + seed) * 0.07 : stride * side * 0.035),
        z,
        0.031,
        0.053,
        0.032,
      );
      p.add(ink, x + 0.04 * side, y + 0.303, z + 0.097, 0.014, 0.018, 0.015);
    }
    p.add(builder ? teal : outfit[i], x, y + 0.138, z, 0.098, 0.104, 0.086);
    p.add(skin[i], x, y + 0.283, z, 0.113, 0.116, 0.111);
    p.add(builder ? brass : hair[i], x, y + 0.361, z - 0.013, 0.114, 0.066, 0.114);
    if (builder) p.add(milk, x, y + 0.349, z + 0.017, 0.132, 0.019, 0.127);
  }
}
