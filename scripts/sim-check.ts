// Headless smoke test: plays the scripted build through a Deep Span and reports meters.
import { autobuild } from '../src/dev/autobuild';
import { World } from '../src/sim/world';

const seeds = process.argv.slice(2).map(Number);
for (const seed of seeds.length ? seeds : [7, 42, 1234, 99]) {
  const w = new World(seed);
  const notes: string[] = [];
  autobuild(w, 'wide', (s) => notes.push(s));
  const m = w.meters;
  const neighbors = [...w.buildings.values()].filter((b) => b.kind === 'neighbor');
  console.log(
    `seed ${seed}: t=${Math.round(w.time)}s balance ${m.balance} comfort ${m.comfort.toFixed(2)} warmth ${m.warmth.toFixed(2)} flow ${m.flow.toFixed(2)} room ${m.room.toFixed(2)}` +
      ` | far reached ${w.lands[1].reached} | neighbors ${neighbors.length} | items ${w.allItems().length}` +
      (notes.length ? ` | ${notes.join('; ')}` : ''),
  );
}
