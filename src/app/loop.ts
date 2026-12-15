import type { World } from '../sim/world';
import type { Renderer } from '../render/renderer';
import type { Hud } from '../ui/hud';
import type { controls } from '../controls';
import { presentEvents } from './events';
interface Runtime {
  world: World;
  renderer: Renderer;
  hud: Hud;
  desk: ReturnType<typeof controls>;
  speed: () => number;
  normalSpeed: () => void;
  retryIsland: () => void;
  refreshHighlight: () => void;
  refreshInspect: () => void;
}
export function startLoop({
  world,
  renderer,
  hud,
  desk,
  speed,
  normalSpeed,
  retryIsland,
  refreshHighlight,
  refreshInspect,
}: Runtime) {
  const present = presentEvents(
    world,
    (sound) => desk.audio.cue(sound),
    (text, ms) => hud.toast(text, ms),
    desk.onIncident,
    (event) => renderer.town.onIncident(event),
    (event) => desk.audio.onIncident(event),
  );
  const STEP = 1 / 30;
  let acc = 0;
  let last = performance.now();
  let uiTimer = 0;

  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const simStart = performance.now();
    if (!world.lost && !desk.paused && !document.hidden) {
      acc += dt * speed();
      let steps = 0;
      while (acc >= STEP && steps < 16) {
        world.tick(STEP);
        if (world.riotAge > 0 && speed() > 1) normalSpeed();
        if (world.lost) {
          acc = 0;
          break;
        }
        acc -= STEP;
        steps++;
      }
      if (steps === 16) acc = 0;
    }

    present();
    if (world.lost) {
      document.body.classList.add('riot');
      if (renderer.riotElapsed >= 5) hud.showRiot(retryIsland);
    }

    const renderStart = performance.now();
    if (!world.lost) refreshHighlight();
    renderer.render(dt, acc);
    renderer.draw();
    desk.measure(renderStart - simStart, performance.now() - renderStart);

    uiTimer -= dt;
    if (uiTimer <= 0) {
      uiTimer = 0.25;
      desk.update();
      hud.setMeters(world.meters, world.stock('hardware'));
      hud.setHint();
      refreshInspect();
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
