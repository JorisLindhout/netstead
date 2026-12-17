import { BUILDINGS, GOODS } from '../defs';
import { hkey, type Hex } from '../hex';
import { plans } from '../config/clients';
import type { Item, World } from '../sim/world';

type Snapshot = Pick<
  World,
  | 'seed'
  | 'tiles'
  | 'lands'
  | 'segments'
  | 'junctions'
  | 'buildings'
  | 'workers'
  | 'project'
  | 'living'
  | 'mode'
  | 'lost'
  | 'version'
  | 'time'
  | 'produced'
  | 'meters'
  | 'stats'
> & {
  nextId: number;
  routedVersion: number;
  distCache: Map<number, Map<number, number>>;
};

function check(valid: unknown): asserts valid {
  if (!valid) throw Error('Invalid settlement');
}
function finite(record: object, ...keys: string[]) {
  check(record && keys.every((k) => Number.isFinite(Reflect.get(record, k))));
}
function hex(h: Hex) {
  return Number.isSafeInteger(h.q) && Number.isSafeInteger(h.r);
}
function checkItems(items: Item[]) {
  check(Array.isArray(items));
  for (const item of items) {
    check(GOODS.includes(item.good));
    finite(item, 'id', 'dest', 'nextSeg', 'waited');
  }
}
function checkTown({ living: l, lands }: Snapshot) {
  check(
    l &&
      l.clients instanceof Map &&
      l.links instanceof Map &&
      l.faults instanceof Map &&
      l.available instanceof Set &&
      l.headroom instanceof Map,
  );
  check(
    Array.isArray(l.history) &&
      Array.isArray(l.availability) &&
      l.achievements &&
      Object.getPrototypeOf(l.achievements) === Object.prototype,
  );
  finite(
    l,
    'nextId',
    'population',
    'online',
    'clock',
    'balance',
    'income',
    'uptime',
    'latency',
    'protectedUntil',
    'qualitySeconds',
    'repairs',
    'storms',
  );
  for (const t of [l.nextFault, l.nextGrowth, l.nextWeather, l.nextReport]) check(Number.isFinite(t) || t === Infinity);
  for (const [id, c] of l.clients) {
    check(
      c.id === id && id < l.nextId && Object.hasOwn(plans, c.kind) && lands[c.land] && hex(c) && Array.isArray(c.route),
    );
    finite(c, 'age', 'level', 'satisfaction', 'badTime', 'population', 'latency', 'served', 'demand', 'income');
    if (c.annex) check(hex(c.annex));
  }
  for (const [segment, f] of l.faults) {
    check(segment === f.segment && typeof f.cause === 'string');
    finite(f, 'duration', 'remaining');
  }
  for (const link of l.links.values()) finite(link, 'capacity', 'load');
  for (const entry of l.availability) finite(entry, 'residents', 'offline');
  for (const report of l.history)
    finite(report, 'time', 'population', 'online', 'income', 'balance', 'latency', 'uptime');
  if (l.warning !== undefined) {
    check(
      l.warning &&
        Number.isInteger(l.warning.land) &&
        lands[l.warning.land] &&
        ['storm', 'rain', 'heat', 'fog'].includes(l.warning.kind),
    );
    finite(l.warning, 'at');
  }
  if (l.weather) {
    check(lands[l.weather.land] && ['storm', 'rain', 'heat', 'fog'].includes(l.weather.kind));
    finite(l.weather, 'x', 'z', 'radius', 'remaining', 'duration');
  }
}

// References such as worker paths and recent service routes can outlive a
// deleted road until the next tick. Only enforce durable graph relationships.
export function validate(
  raw: Record<string, unknown>,
  seed: number,
): asserts raw is Record<string, unknown> & Snapshot {
  const s = raw as unknown as Snapshot;
  check(s.seed === seed && s.time >= 0 && Number.isSafeInteger(s.version) && Number.isSafeInteger(s.nextId));
  check(['cozy', 'standard', 'challenge'].includes(s.mode) && typeof s.lost === 'boolean');
  finite(raw, 'time', 'riotAge', 'recoveryCooldown', 'dispatchAge', 'rerouteAge', 'distAge', 'routedVersion');
  finite(s.meters, 'joy', 'power', 'flow', 'capacity', 'uptime');
  finite(s.stats, 'supply', 'demand', 'capacity', 'neighbors', 'jobs', 'staffed', 'charge');
  finite(s.produced, ...GOODS);
  check(
    s.tiles instanceof Map &&
      s.tiles.size &&
      s.junctions instanceof Map &&
      s.segments instanceof Map &&
      s.buildings instanceof Map &&
      s.workers instanceof Map &&
      s.distCache instanceof Map,
  );
  for (const distances of s.distCache.values())
    check(distances instanceof Map && [...distances.values()].every(Number.isFinite));
  check(Array.isArray(s.lands) && s.lands.length);
  for (const [i, land] of s.lands.entries()) check(land.id === i && hex(land.center) && typeof land.name === 'string');
  checkTown(s);
  const occupied = { building: s.buildings, road: s.segments, client: s.living.clients, junction: s.junctions };
  for (const [key, t] of s.tiles) {
    check(hex(t) && key === hkey(t.q, t.r) && (t.land === -1 || s.lands[t.land]));
    check(Number.isInteger(t.height) && t.height >= 0 && t.height <= 3);
    if (t.occ) check(Object.hasOwn(occupied, t.occ.kind) && occupied[t.occ.kind].has(t.occ.id));
  }
  let hubs = 0;
  for (const [id, b] of s.buildings) {
    check(b.id === id && hex(b) && Object.hasOwn(BUILDINGS, b.kind) && s.lands[b.land] && s.junctions.has(b.door));
    check(s.tiles.has(hkey(b.q, b.r)) && [1, 2, 3].includes(b.tier));
    finite(b.inv, ...GOODS);
    finite(b.incoming, ...GOODS);
    finite(b, 'need', 'got', 'buildProgress', 'out', 'progress', 'burn', 'charge', 'sat');
    if (b.kind === 'hub') hubs++;
  }
  check(hubs === 1);
  for (const [id, j] of s.junctions) {
    check(j.id === id && id < s.nextId && hex(j) && Array.isArray(j.segs) && j.segs.every((n) => s.segments.has(n)));
    check(s.tiles.get(hkey(j.q, j.r))?.occ?.id === id);
    checkItems(j.items);
  }
  for (const [id, link] of s.segments) {
    check(
      link.id === id &&
        id < s.nextId &&
        s.junctions.get(link.a)?.segs.includes(id) &&
        s.junctions.get(link.b)?.segs.includes(id),
    );
    check(Array.isArray(link.path) && link.path.length >= 2 && link.path.every(hex));
    finite(link, 'len', 'foul', 'digitalWear', 'roadWear');
    finite(link.carrier, 'pos', 'blocked');
    checkItems(link.carrier.load);
  }
  for (const [id, w] of s.workers) {
    check(w.id === id && id < s.nextId && s.buildings.has(w.home) && Array.isArray(w.path));
    finite(w, 'sat', 'pathI', 'along');
  }
  if (s.project) check(hex(s.project.to) && Array.isArray(s.project.path) && s.project.path.every(hex));
}
