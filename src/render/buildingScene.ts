import type { Scene } from 'three';
import { BUILDINGS, TUNING } from '../defs';
import type { World, Building } from '../sim/world';
import { FRAME_AT } from './construction';
import { animate } from './motion';
import { type Glyph, makeBuildingGlyph } from './prefabs';
import { worldVec } from './coordinates';

interface BuildingView {
  glyph: Glyph;
  tier: 1 | 2 | 3;
  motion: ReturnType<typeof animate>;
}

// Keep each glyph and its bound animation across construction stages.
// Only demolition or a changed tier invalidates the model.
export class BuildingScene {
  private readonly buildings = new Map<number, BuildingView>();
  constructor(private readonly scene: Scene) {}
  sync(w: World) {
    for (const [id, v] of this.buildings) {
      const b = w.buildings.get(id);
      if (!b || b.tier !== v.tier) {
        this.scene.remove(v.glyph.root);
        this.buildings.delete(id);
      }
    }
    for (const b of w.buildings.values()) {
      if (this.buildings.has(b.id)) continue;
      const def = BUILDINGS[b.kind];
      const glyph = makeBuildingGlyph(b.kind, b.tier, def.input, def.output);
      glyph.root.position.copy(worldVec(b));
      this.scene.add(glyph.root);
      this.buildings.set(b.id, {
        glyph,
        tier: b.tier,
        motion: animate(glyph),
      });
    }
  }
  update(world: World, riotElapsed: number, decoration: number, dayTime: number) {
    for (const [id, v] of this.buildings)
      this.animateBuilding(world, riotElapsed, world.buildings.get(id)!, v, decoration, dayTime);
  }
  private animateBuilding(
    world: World,
    riotElapsed: number,
    b: Building,
    v: BuildingView,
    t: number,
    dayTime: number,
  ): void {
    const def = BUILDINGS[b.kind];
    const project =
      b.kind === 'cableYard' && world.project && world.cableYardFor(world.project.from)?.id === b.id
        ? world.project
        : null;
    const input = def.input ? b.inv[def.input] : (project?.copper ?? 0);
    const output = project?.hardware ?? b.out;
    const offline = world.living.blackout?.building === b.id || b.state === 'empty' || (b.wantWork && b.warm < 0.12);
    const queue = world.junctions.get(b.door)?.items.length ?? 0;
    const rioting = world.lost && riotElapsed > (b.kind === 'hub' ? 1 : 1.25 + (b.id % 11) * 0.16);
    const state =
      b.state === 'site'
        ? b.buildProgress < FRAME_AT
          ? 'Pit'
          : 'Frame'
        : b.state === 'upgrading'
          ? 'Upgrade'
          : rioting
            ? 'Riot'
            : offline
              ? 'Offline'
              : queue >= 6
                ? 'Congested'
                : b.out >= TUNING.outputCap
                  ? 'Full'
                  : b.working
                    ? 'Working'
                    : def.input && !input
                      ? 'Starved'
                      : 'Idle';
    const stock = def.storeCap ? Object.values(b.inv).reduce((a, b) => a + b, 0) : 0;
    v.motion(t, state, input, output, stock, dayTime);
  }
}
