import type { World } from '../sim/world';
import { controlsText } from '../content/en/controlsText';
import { BUILDINGS, GOODS, GOOD_NAMES } from '../defs';
import { button } from './components';
import { healthBlock } from './health';
import { awardReport, clientReport, historyReport, incidentReport, reportTabs, type ReportTab } from './networkReport';

export function islandReport(w: World, show: (title: string, body: string) => void, active: () => boolean) {
  let simMs = 0,
    renderMs = 0;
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
    show(
      controlsText.islandReport,
      reportTabs(tab, w) +
        healthBlock(w) +
        `<svg viewBox="0 0 304 58" width="100%"><path d="M2 28H302" stroke="#ded6c3" stroke-dasharray="4 4"/><polyline fill="none" stroke="#287368" stroke-linejoin="round" stroke-width="3" points="${samples.map((s, i) => [2 + (300 * i) / Math.max(1, samples.length - 1), 54 - s.uptime * 0.5].join(',')).join(' ')}"/></svg>
      <h3>${controlsText.construction(queue.length)}</h3>${queue.map((b) => `<section>${button('inspect' + b.id, BUILDINGS[b.kind].name)} ${b.got}/${b.need} ${button('priority' + b.id, b.priority ? controlsText.first : controlsText.prioritize, b.priority)}</section>`).join('')}
      <h3>${controlsText.stockTrend(Math.round(w.time - (first?.time ?? w.time)))}</h3>${rows}<small>${controlsText.frameTimes(simMs.toFixed(2), renderMs.toFixed(2))}</small>`,
    );
  }
  return {
    report,
    measure(sim: number, render: number) {
      if (active()) {
        simMs += 0.05 * (sim - simMs);
        renderMs += 0.05 * (render - renderMs);
      }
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
