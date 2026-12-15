import { diagnosticsText } from '../content/en/diagnosticsText';
import { specialtyLabel } from '../sim/mapgen';
import { BUILDINGS, GOOD_NAMES, PATCH_HARVESTER, type BuildingKind, type Good, TUNING } from '../defs';
import type { Building, Item, World } from '../sim/world';

export type Target =
  { kind: 'building' | 'junction' | 'segment' | 'client'; id: number } | { kind: 'patch'; q: number; r: number };

function targetButton(b: Building, text: string) {
  return `<button data-action="inspect:${b.id}">${text} →</button>`;
}

function buildButton(kind: BuildingKind) {
  return `<button data-action="tool:${kind}">${diagnosticsText.build(BUILDINGS[kind].name)}</button>`;
}

function freight(w: World, items: Item[]) {
  return items
    .map((item) => {
      const dest = w.buildings.get(item.dest);
      const name = GOOD_NAMES[item.good];
      return dest
        ? `<button data-action="follow:${item.id}">${diagnosticsText.follow(name, BUILDINGS[dest.kind].name)}</button>`
        : `<span>${diagnosticsText.awaitingARoute(name)}</span>`;
    })
    .join('');
}

function supplier(w: World, b: Building, input: Good) {
  const dist = w.distTo(b.door);
  const sources = [...w.buildings.values()].filter(
    (s) => s !== b && (BUILDINGS[s.kind].output === input || (BUILDINGS[s.kind].storeCap && s.inv[input] > 0)),
  );
  const cost = (s: Building) => dist.get(s.door) ?? Infinity;
  const ready = (s: Building) => s.state === 'active' && (s.out > 0 || s.inv[input] > 0);
  sources.sort(
    (x, y) =>
      Number(dist.has(y.door)) - Number(dist.has(x.door)) || Number(ready(y)) - Number(ready(x)) || cost(x) - cost(y),
  );
  const best = sources[0];
  if (!best) {
    const kind = (Object.keys(BUILDINGS) as BuildingKind[]).find((k) => BUILDINGS[k].output === input);
    return kind ? buildButton(kind) : '';
  }
  const status = !dist.has(best.door)
    ? diagnosticsText.disconnected
    : ready(best)
      ? diagnosticsText.inStock
      : diagnosticsText.checkSupply;
  return targetButton(best, `${status} · ${BUILDINGS[best.kind].name}`);
}

export function diagnostics(w: World, target: Target) {
  switch (target.kind) {
    case 'client':
      return '';
    case 'patch': {
      const p = w.tile(target)?.patch;
      return p ? buildButton(PATCH_HARVESTER[p]) : '';
    }
    case 'junction':
      return freight(w, w.junctions.get(target.id)?.items ?? []);
    case 'segment':
      return freight(w, w.segments.get(target.id)?.carrier.load ?? []);
    case 'building': {
      const b = w.buildings.get(target.id);
      if (!b) return '';
      const def = BUILDINGS[b.kind];
      const input = b.state === 'site' || b.state === 'upgrading' ? 'hardware' : def.input;
      const output = b.state === 'active' ? def.output : undefined;
      const land = w.lands[b.land];
      const rows = [`<span>${land.name} · ${specialtyLabel(land.specialty)}</span>`];
      if (input) {
        const n = input === 'hardware' ? b.got : b.inv[input];
        rows.push(`<span>${diagnosticsText.inTransit(GOOD_NAMES[input], n, b.incoming[input])}</span>`);
        rows.push(supplier(w, b, input));
      }
      const incoming = w.allItems().filter(({ item }) => item.dest === b.id);
      if (incoming.length)
        rows.push(
          freight(
            w,
            incoming.slice(0, 3).map(({ item }) => item),
          ),
        );
      if (output) rows.push(`<span>${GOOD_NAMES[output]} ${b.out}/${TUNING.outputCap}</span>`);
      if (b.kind !== 'hub' && !w.junctions.get(b.door)?.segs.length)
        rows.push(`<button data-action="tool:path">${diagnosticsText.connectDoor}</button>`);
      if (b.state === 'empty' && w.stats.jobs > w.stats.neighbors) rows.push(buildButton('hotspot'));
      return rows.join('');
    }
  }
}
