import { networkReportText } from '../content/en/networkReportText';
import { clientStatus, buildingStatus } from '../content/en/glossary';
import { causeLabel } from '../sim/events';
import { WEATHER_COST, weatherStation, forecastLead, repairRate } from '../sim/weather';
import { achievements } from '../sim/achievements';
import { protectionCost, clientNames, type ClientKind, type Front, type Report } from '../sim/living';
import type { World } from '../sim/world';
import { BUILDINGS } from '../defs';
import { icon } from './icons';

const tabs = {
  report: networkReportText.island,
  customers: networkReportText.clients,
  repairs: networkReportText.incidents,
  history: networkReportText.history,
  awards: networkReportText.goals,
};
export type ReportTab = keyof typeof tabs;

const weatherNames: Record<Front['kind'], string> = {
  heat: networkReportText.heatWave,
  fog: networkReportText.fog,
  rain: networkReportText.rain,
  storm: networkReportText.storm,
};

const weatherEffects: Record<Front['kind'], string> = {
  rain: networkReportText.rainEffect,
  storm: networkReportText.stormEffect,
  heat: networkReportText.heatEffect,
  fog: networkReportText.fogEffect,
};

const signed = (value: number) => `${value >= 0 ? '+' : ''}${value.toFixed(1)}`;
const percent = (value: number) => `${Math.round(value * 100)}%`;
const compact = (value: number) =>
  Math.abs(value) >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(Math.round(value));
const netIncome = (value: number) => {
  if (!value) return '0';
  const absolute = Math.abs(value);
  const amount = absolute < 0.1 ? '<0.1' : absolute < 10 ? absolute.toFixed(1) : compact(absolute);
  return (value < 0 ? '−' : '+') + amount;
};
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const countdown = (t: number) => clock(Math.ceil(Math.max(0, t)));
const safe = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function stat(value: string | number, caption: string) {
  return `<span><b>${value}</b><small>${caption}</small></span>`;
}

function incidentCount(w: World) {
  const l = w.living;
  return l.faults.size + Number(!!l.nodeFault) + Number(!!l.blackout);
}

// The chip and report must agree on what needs attention, even during overlapping events.
function notice(w: World) {
  const l = w.living;
  const risk = incidentCount(w);
  if (risk) {
    const issue = l.blackout ?? l.faults.values().next().value;
    const cause = l.nodeFault ? networkReportText.nodeOffline : issue ? causeLabel(issue.cause) : undefined;
    return {
      section: 'repairs' as const,
      mark: 'alert',
      warning: true,
      label: risk === 1 ? (cause ?? networkReportText.incident) : risk + networkReportText.activeIncidents,
      badge: String(risk),
    };
  }
  if (l.surgeUntil > w.time)
    return {
      section: 'demand' as const,
      mark: 'alert',
      warning: true,
      label: networkReportText.demandSurge,
      badge: countdown(l.surgeUntil - w.time),
    };
  const front = l.weather ?? l.warning;
  if (front)
    return {
      section: 'forecast' as const,
      mark: front.kind,
      warning: false,
      label: weatherNames[front.kind] + (l.weather ? networkReportText.now : networkReportText.approaching),
      badge: countdown(l.weather?.remaining ?? l.nextWeather - w.time),
    };
  return null;
}

export function reportTabs(tab: ReportTab, w: World) {
  return `<nav class="report-tabs" aria-label="${networkReportText.reportSections}">${Object.entries(tabs)
    .map(
      ([k, name]) =>
        `<button data-id="tab-${k}" aria-pressed="${tab === k}">${name}${k === 'repairs' && notice(w) ? ' •' : ''}</button>`,
    )
    .join('')}</nav>`;
}

export function clientReport(w: World) {
  const l = w.living;
  const all = [...l.clients.values()];
  const gross = all.reduce((n, c) => n + c.income, 0);
  const rows = all
    .sort((a, b) => Number(a.age < 16) - Number(b.age < 16) || a.satisfaction - b.satisfaction || a.id - b.id)
    .map((c) => {
      const status = c.age < 5 ? 'survey' : c.age < 16 ? 'building' : c.status;
      const quality =
        c.age < 16 || c.status === 'abandoned'
          ? ''
          : `<small>${networkReportText.serviceStats(c.served.toFixed(1), c.demand.toFixed(1), Math.round(c.latency), percent(c.satisfaction))}</small>`;
      return `<section class="desk-record">
        <button data-id="client:${c.id}">${clientNames[c.kind]} #${c.id} ↗
          <small>${networkReportText.clientLocation(safe(w.lands[c.land].name), c.population)} <b class="status-${status}">${clientStatus[status]}</b></small>
          ${quality}</button>
        <button data-id="favor:${c.id}" aria-label="${networkReportText.favorLabel(clientNames[c.kind], c.id)}" aria-pressed="${c.priority}">${c.priority ? networkReportText.first : networkReportText.favor}</button>
      </section>`;
    })
    .join('');
  return `<div class="report-stats">
      ${stat(l.online + '/' + l.population, networkReportText.residentsOnline)}
      ${stat(l.population ? percent(l.uptime) : '—', networkReportText.service)}
      ${stat(l.population ? Math.round(l.latency) + networkReportText.ms : '—', networkReportText.latency)}
      ${stat(Math.floor(l.balance), networkReportText.credits)}
      ${stat(gross.toFixed(1), networkReportText.revenueMin)}
      ${stat(signed(l.income), networkReportText.netMin)}
    </div>
    <p><b>${networkReportText.clientUptime(l.residentSeconds ? ((100 * l.onlineSeconds) / l.residentSeconds).toFixed(2) + '%' : '—')}</b><br>${networkReportText.uptimeTip}</p>
    <p>${networkReportText.serviceTip(Math.max(0, gross - l.income).toFixed(1))}</p>
    <button data-id="service" class="row">${networkReportText.showClientService}</button>
    <label class="report-select">${networkReportText.bandwidthPriority}
      <select name="class-priority"><option value="">${networkReportText.equalShare}</option>${(
        Object.keys(clientNames) as ClientKind[]
      )
        .map((k) => `<option value="${k}" ${l.priority === k ? 'selected' : ''}>${clientNames[k]}</option>`)
        .join('')}</select>
    </label>
    <small>${networkReportText.priorityTip}</small>
    <h3>${networkReportText.clientsLeastSatisfiedFirst(all.length)}</h3>
    ${rows || `<p>${networkReportText.settlementTip}</p>`}
    <button data-id="development" class="row">${networkReportText.showDevelopmentOpportunities}</button>`;
}

export function incidentReport(w: World) {
  const l = w.living,
    front = l.weather;
  const depots = [...w.buildings.values()].filter((b) => b.kind === 'depot' || b.kind === 'cableYard');
  const links = [...l.links]
    .filter(([, s]) => s.capacity > 0 && s.load / s.capacity >= 0.85)
    .sort((a, b) => b[1].load / b[1].capacity - a[1].load / a[1].capacity);
  const faults = [...l.faults.values()].sort((a, b) => Number(b.priority) - Number(a.priority));
  const warning = l.warning;
  const conditions = front?.kind ?? warning?.kind;
  const station = weatherStation(w);
  const satellites = [...w.buildings.values()].filter((b) => b.kind === 'satellite' && b.working).length;
  const protectedTime = l.protectedUntil - w.time;
  const title = front
    ? `${weatherNames[front.kind]} · ${safe(w.lands[front.land].name)}`
    : warning
      ? safe(w.lands[warning.land].name) + networkReportText.forecast
      : networkReportText.clearSkies;
  const weather = front
    ? networkReportText.clearingIn(countdown(front.remaining))
    : warning
      ? `${safe(warning.message)} · ${countdown(warning.at - w.time)}`
      : networkReportText.nextFrontIn(countdown(l.nextWeather - w.time));
  const current = notice(w);
  const heading = current
    ? `<div class="incident-heading">${icon(current.mark, 20).outerHTML}${safe(current.label)}</div>`
    : '';
  const forecast = `<button class="row forecast" data-id="weather">${title} ↗<small>${weather}</small></button>
    ${conditions ? `<p>${weatherEffects[conditions]}</p>` : ''}
`;
  const demand = w.time < l.surgeUntil ? `<p>${networkReportText.surgeTip(countdown(l.surgeUntil - w.time))}</p>` : '';
  const repairs = `${l.blackout ? `<button class="row outage" data-id="inspect${l.blackout.building}">${safe(causeLabel(l.blackout.cause))} ↗<small>${networkReportText.buildingToRecovery(l.blackout.building, countdown(l.blackout.remaining))}</small></button>` : ''}
    ${l.nodeFault ? `<p class="outage">${networkReportText.nodeOfflineToRecovery(l.nodeFault.node, countdown(l.nodeFault.remaining))}</p>` : ''}
    <h3>${networkReportText.repairsActiveComplete(faults.length, l.repairs)}</h3>
    ${
      faults
        .map((f) => {
          const link = w.segments.get(f.segment);
          const label = link?.span ? networkReportText.seaCable : networkReportText.link;
          const source = f.depot !== null ? w.buildings.get(f.depot) : undefined;
          const coverage = source
            ? BUILDINGS[source.kind].name + ' #' + source.id
            : networkReportText.slowFallbackRepair;
          return `<section class="desk-record outage">
        <button data-id="link:${f.segment}">${label} #${f.segment} ↗
          <small>${networkReportText.left(safe(causeLabel(f.cause)), coverage, countdown(f.remaining / repairRate(w, f)))}</small>
          <progress max="${f.duration}" value="${Math.max(0, f.duration - f.remaining)}" aria-label="${networkReportText.repairProgress}"></progress>
        </button>
        <button data-id="dispatch:${f.segment}" aria-pressed="${f.priority}">${f.priority ? networkReportText.first : networkReportText.prioritize}</button>
      </section>`;
        })
        .join('') || `<p>${networkReportText.allLinksAreClear}</p>`
    }
`;
  const primary = current?.section ?? 'forecast';
  const sections = { repairs, demand, forecast };
  const focus = current
    ? `<div class="incident-focus${current.warning ? ' warning' : ''}">${heading}${sections[primary]}</div>`
    : forecast;
  return `${focus}
    ${primary !== 'repairs' ? repairs : ''}
    <small>${networkReportText.repairTip}</small>
    ${primary !== 'demand' ? demand : ''}
    ${primary !== 'forecast' ? forecast : ''}
    <div class="incident-actions">
    <div class="protection" tabindex="-1" role="status">
      <strong>${networkReportText.preventiveMaintenance}</strong>
      <small>${networkReportText.protectionTip}</small>
      ${
        protectedTime > 0
          ? `<b>${networkReportText.protectedLeft(countdown(protectedTime))}</b>`
          : `<button data-id="preventive" ${l.balance < protectionCost(l) ? 'disabled' : ''}>${networkReportText.protectNetworkCredits(protectionCost(l))}</button>`
      }
      <small>${networkReportText.balanceCredits(Math.floor(l.balance))}</small>
    </div>
    <div class="protection weather-research" tabindex="-1" role="status">
      <strong>${networkReportText.stationLead(forecastLead(w))}</strong>
      <small>${networkReportText.researchTip}</small>
      ${
        l.weatherResearch
          ? `<b>${station ? networkReportText.onlineAtDepot(station.id) : networkReportText.researchCompleteWaitingForDepot}</b>`
          : `<button data-id="weatherResearch" ${!station || l.balance < WEATHER_COST ? 'disabled' : ''}>${networkReportText.researchCredits(WEATHER_COST)}</button>`
      }
      ${!station ? `<small>${networkReportText.activateDepot}</small>` : ''}
    </div>
    <div class="protection">
      <strong>${networkReportText.satelliteBackup(l.satelliteActive ? networkReportText.inUse : satellites ? networkReportText.ready : networkReportText.stationOffline)}</strong>
      <small>${networkReportText.satelliteTip(satellites)}</small>
      <button data-id="satelliteMode" aria-pressed="${!!l.emergencyOnly}">${networkReportText.emergencyOnly(l.emergencyOnly ? networkReportText.on : networkReportText.off)}</button>
      <small>${networkReportText.satelliteCost}</small>
    </div>
    </div>
    <h3>${networkReportText.maintenanceSites(depots.length)}</h3>
    ${
      depots
        .map(
          (
            b,
          ) => `<button class="row" data-id="inspect${b.id}">${BUILDINGS[b.kind].name} #${b.id} · ${safe(w.lands[b.land].name)} ↗
      <small>${b.working ? networkReportText.onDuty : b.state === 'active' ? networkReportText.idle : buildingStatus[b.state]}</small></button>`,
        )
        .join('') || `<p>${networkReportText.noDepots}</p>`
    }
    <button class="row" data-id="maintenance">${networkReportText.showMaintenanceCoverage}</button>
    <h3>${networkReportText.busyRoutes(links.length)}</h3>
    ${
      links
        .slice(0, 8)
        .map(
          ([
            id,
            s,
          ]) => `<button class="row" data-id="link:${id}">${networkReportText.linkFull(id, percent(s.load / s.capacity))}
      <small>${networkReportText.mbps(s.load.toFixed(1), s.capacity.toFixed(1), s.redundant ? networkReportText.backupAvailable : networkReportText.singleRoute)}</small></button>`,
        )
        .join('') || `<small>${networkReportText.noBusyRoutes}</small>`
    }
    <button class="row" data-id="bandwidth">${networkReportText.showBandwidth}</button>`;
}

type ChartKey = Exclude<keyof Report, 'time'>;
function trend(history: Report[], key: ChartKey, name: string, unit = '') {
  const values = history.map((h) => h[key] * (key === 'uptime' ? 100 : 1));
  const min = Math.min(0, ...values),
    max = key === 'uptime' ? 100 : Math.max(1, ...values);
  const start = history[0].time;
  const duration = Math.max(1, history.at(-1)!.time - start);
  const y = (v: number) => 53 - (48 * (v - min)) / (max - min);
  const points = values.map((v, i) => `${2 + (296 * (history[i].time - start)) / duration},${y(v)}`).join(' ');
  const fmt = (v: number) => (key === 'income' || key === 'balance' ? v.toFixed(1) : Math.round(v)) + unit;
  return `<figure class="service-chart">
      <figcaption>${name} <b>${fmt(values.at(-1)!)}</b></figcaption>
      <svg viewBox="0 0 300 58" role="img" aria-label="${networkReportText.chartDescription(name, fmt(values[0]), fmt(values.at(-1)!))}">
        <path d="M2 ${y(0)}H298" stroke="#9aaca1" stroke-dasharray="3 4"/>
        <polygon points="2,${y(0)} ${points} 298,${y(0)}" fill="#64bba935"/>
        <polyline points="${points}" fill="none" stroke="#20776d" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>
      <small>${networkReportText.chartRange(clock(start), clock(start + duration), fmt(Math.min(...values)), fmt(Math.max(...values)))}</small>
    </figure>`;
}

export function historyReport(w: World) {
  const history = w.living.history;
  if (history.length < 2) return `<p>${networkReportText.historyEmpty}</p>`;
  return (
    trend(history, 'population', networkReportText.population) +
    trend(history, 'online', networkReportText.residentsOnline) +
    trend(history, 'uptime', networkReportText.service, '%') +
    trend(history, 'latency', networkReportText.latency, networkReportText.ms) +
    trend(history, 'income', networkReportText.netCreditsPerMinute) +
    trend(history, 'balance', networkReportText.creditBalance)
  );
}

export function awardReport(w: World) {
  const l = w.living;
  const earned = l.achievements;
  const progress: Record<string, string> = {
    reliable: networkReportText.steadyTarget(l.qualitySeconds),
    nines: networkReportText.samplingTarget(
      l.availability.length,
      l.availability.reduce((sum, s) => sum + s.offline, 0),
    ),
    stormproof: l.stormTrial
      ? networkReportText.trackingStormOver(safe(w.lands[l.stormTrial.land].name))
      : networkReportText.waitingForAnEligibleStorm,
  };
  return `<h3>${networkReportText.milestones(Object.keys(earned).length, achievements.length)}</h3>
    ${achievements
      .map(
        (a) => `<section class="award ${a.id in earned ? 'earned' : ''}">
      <span aria-hidden="true">${a.id in earned ? '★' : '☆'}</span>
      <div><b>${a.name}</b><small>${a.goal}</small>${!(a.id in earned) && progress[a.id] ? `<small>` + progress[a.id] + `</small>` : ''}</div>
      ${a.id in earned ? `<small>${clock(earned[a.id])}</small>` : ''}</section>`,
      )
      .join('')}
    <button data-id="resilience" class="row">${networkReportText.inspectBackupRoutes}</button>`;
}

export function serviceChip(top: HTMLElement, w: World, open: (tab: ReportTab) => void) {
  const button = document.createElement('button');
  button.className = 'service-chip';
  const population = document.createElement('span');
  const income = document.createElement('span');
  const conditions = document.createElement('span');
  conditions.className = 'weather-mark';
  button.append(icon('neighbors', 16), population, income, conditions);
  top.insertBefore(button, top.querySelector('.hardware'));
  let last = '';
  button.onclick = () => open(notice(w) ? 'repairs' : 'customers');
  return () => {
    const l = w.living;
    const alert = notice(w);
    const offline = Math.max(0, l.population - l.online);
    const count = !l.population
      ? networkReportText.noResidents
      : offline
        ? networkReportText.offline(compact(offline))
        : networkReportText.residents(compact(l.population));
    const losing = l.income < -0.05;
    const change = netIncome(l.income);
    const key = [count, losing ? change : '', alert?.mark, alert?.label, alert?.badge].join(':');
    if (key === last) return;
    last = key;
    population.textContent = count;
    income.textContent = losing ? change + '/m' : '';
    income.className = losing ? 'declining' : 'quiet';
    income.hidden = !losing;
    conditions.hidden = !alert;
    conditions.replaceChildren();
    if (alert) {
      conditions.append(icon(alert.mark, 17));
      conditions.classList.toggle('warning', alert.warning);
      const badge = document.createElement('span');
      if (!incidentCount(w)) badge.className = 'forecast-time';
      badge.textContent = alert.badge;
      conditions.append(badge);
    }
    const event = alert?.label;
    button.title = losing ? networkReportText.creditsMin(count, change) : count;
    button.ariaLabel = event ? `${count}. ${event}.` : count;
    conditions.setAttribute('aria-label', event || networkReportText.allClear);
  };
}
