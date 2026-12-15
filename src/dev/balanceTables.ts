import { plans } from '../config/clients';
import { DIFFICULTY } from '../config/difficulty';
import { BUILDINGS, GOOD_NAMES } from '../defs';
import { clientNames } from '../content/en/simulation';
import { el } from '../ui/components';

function comparison(title: string, columns: string[], values: (string | number)[][]) {
  const card = el('article', 'comparison');
  const table = el('table');
  table.createCaption().textContent = title;
  const head = table.createTHead().insertRow(),
    body = table.createTBody();
  for (const name of columns) {
    const cell = el('th', '', name);
    cell.scope = 'col';
    head.append(cell);
  }
  for (const valuesRow of values) {
    const row = body.insertRow();
    const name = el('th', '', String(valuesRow[0]));
    name.scope = 'row';
    row.append(name);
    for (const value of valuesRow.slice(1)) row.insertCell().textContent = String(value);
  }
  card.append(table);
  card.tabIndex = 0;
  card.setAttribute('aria-label', title);
  return card;
}
export function balanceTables() {
  const percent = (n: number) => Math.round(n * 100) + '%';
  return [
    comparison(
      'Client demand at level one',
      ['Client', 'Residents', 'Mbps', 'Latency limit (ms)', 'Credits/min', 'Daytime peak'],
      (Object.keys(plans) as (keyof typeof plans)[]).map((id) => {
        const plan = plans[id];
        return [clientNames[id], plan.people, plan.mbps, plan.ms, plan.rate, percent(plan.peak)];
      }),
    ),
    comparison(
      'Incidents by difficulty',
      [
        'Mode',
        'Storm chance',
        'Front (s)',
        'Fault chance',
        'Concurrent faults',
        'Repair time factor',
        'Recovery cooldown (s)',
      ],
      Object.entries(DIFFICULTY).map(([name, d]) => [
        name,
        percent(d.stormChance),
        d.frontDuration,
        percent(d.faultChance),
        d.maxFaults,
        d.repairScale + '×',
        d.recoveryCooldown,
      ]),
    ),
    comparison(
      'Buildings at tier one',
      ['Building', 'Hardware', 'Power', 'Input', 'Output', 'Cycle (s)', 'Bunks', 'Storage'],
      Object.values(BUILDINGS)
        .filter((b) => b.placeable)
        .map((b) => [
          b.name,
          b.cost,
          b.power,
          b.input ? GOOD_NAMES[b.input] : '—',
          b.output ? GOOD_NAMES[b.output] : '—',
          b.time ?? '—',
          b.capacity ?? '—',
          b.storeCap ?? '—',
        ]),
    ),
  ];
}
