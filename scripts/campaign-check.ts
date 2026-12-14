import assert from 'node:assert/strict';
import { autobuild } from '../src/dev/autobuild';
import { World } from '../src/sim/world';
import { objectives, campaignReady } from '../src/ui/objectives';
import { encode, restore } from '../src/session';

const w = new World(7);
autobuild(w, 'campaign', (msg) => assert.fail(msg));
assert(!w.lost && w.lands.every((l) => l.reached));
let winningSeconds = 0;
let campusChecked = false;
let firstWin = 0;
for (let i = 0; i < 900; i++) {
  // Spend only banked Hardware and use the ordinary relief cooldown.
  if (i % 10 === 0) {
    const busy = [...w.living.links].sort((a, b) => b[1].load - a[1].load);
    for (const [id, stats] of busy) {
      const link = w.segments.get(id);
      if (stats.load > 9 && link && !link.express) w.upgradeLink(link);
    }
  }
  if (w.riotAge > 30) w.recover();
  for (let frame = 0; frame < 30; frame++) w.tick(1 / 30);
  w.events.length = 0;
  assert(!w.lost);
  if (campaignReady(w) && objectives(w).every((o) => o.done)) {
    firstWin ||= Math.round(w.time);
    winningSeconds++;
  }
  if (!campusChecked) {
    const campus = [...w.living.clients.values()].find((c) => c.annex);
    if (campus?.annex) {
      const copy = new World(7);
      restore(copy, encode(w));
      assert.deepEqual(copy.tile(campus.annex)?.occ, { kind: 'client', id: campus.id });
      assert.equal(copy.demolishAt(campus.annex), null);
      assert(!copy.tile(campus)?.occ && !copy.tile(campus.annex)?.occ);
      assert(!copy.living.clients.has(campus.id));
      campusChecked = true;
    }
  }
}
console.log({ firstWin, winningSeconds, campusChecked, population: w.living.population, income: w.living.income });
assert(campusChecked);
assert(winningSeconds >= 90, 'Campaign goals should remain reachable beyond a brief service peak');
