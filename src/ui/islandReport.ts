import type { World } from '../sim/world';
import { controlsText } from '../content/en/controlsText';
import { BUILDINGS, GOODS, GOOD_NAMES } from '../defs';
import { button } from './components';
import { healthBlock } from './health';
import { awardReport, clientReport, historyReport, incidentReport, reportTabs, type ReportTab } from './networkReport';

export function islandReport(w: World, show: (title: string, body: string) => void, active: () => boolean) {
  const samples: { time: number; uptime: number; stock: number[]; produced: number[] }[] = [];
  function report(tab: ReportTab = 'report') {
    const pages = { customers: clientReport, repairs: incidentReport, history: historyReport, awards: awardReport };
    if (tab !== 'report') return show(controlsText.networkReport, reportTabs(tab, w) + pages[tab](w));
    const queue = [...w.buildings.values()]
      .filter((b) => b.state === 'site' || b.state === 'upgrading')
      .sort((a, b) => Number(b.priority) - Number(a.priority));
    const first = samples[0];
    const rows = GOODS.map((g, i) => {
      const n = w.stock(g),
        delta = n - (first?.stock[i] ?? n);
      return `<section><span>${GOOD_NAMES[g]}<small>${controlsText.made(w.produced[g] - (first?.produced[i] ?? 0))}</small></span><b>${n} &nbsp; (${delta > 0 ? '+' : ''}${delta})</b></section>`;
    }).join('');
    const construction = queue.length
      ? `<h3>${controlsText.construction(queue.length)}</h3>${queue.map((b) => `<section>${button('inspect' + b.id, BUILDINGS[b.kind].name)} ${b.got}/${b.need} ${button('priority' + b.id, b.priority ? controlsText.first : controlsText.prioritize, b.priority)}</section>`).join('')}`
      : '';
    show(
      controlsText.islandReport,
      reportTabs(tab, w) +
        healthBlock(w) +
        construction +
        `<details class="report-more"><summary>${controlsText.stockTrend(Math.round(w.time - (first?.time ?? w.time)))}</summary>${rows}</details>`,
    );
  }
  return {
    report,
    measure(_sim: number, _render: number) {
      void active;
    },
    sample() {
      if (samples.length && samples.at(-1)!.time > w.time) samples.length = 0;
      if (!samples.length || w.time - samples.at(-1)!.time >= 5) {
        samples.push({
          time: w.time,
          uptime: w.meters.uptime,
          stock: GOODS.map((g) => w.stock(g)),
          produced: GOODS.map((g) => w.produced[g]),
        });
        if (samples.length > 61) samples.shift();
      }
    },
  };
}
