import { GROWTH } from '../config/clients';
import { NETWORK } from '../config/network';
import {
  el,
  stat,
  emptyState,
  progressBar,
  warningBanner,
  tabButton,
  actionButton,
  control,
  selectField,
} from './components';
import { networkReportText } from '../content/en/networkReportText';
import { clientStatus, buildingStatus } from '../content/en/glossary';
import { causeLabel, forecastText } from '../content/feedback';
import { WEATHER_COST, weatherStation, forecastLead, repairRate } from '../sim/weather';
import { achievements, clientNames } from '../content/en/simulation';
import { protectionCost, type ClientKind, type Front, type Report } from '../sim/living';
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
    .map(([k, name]) => tabButton(k, name + (k === 'repairs' && notice(w) ? ' •' : ''), tab === k))
    .join('')}</nav>`;
}

export function clientReport(w: World) {
  const l = w.living;
  const all = [...l.clients.values()];
  const gross = all.reduce((n, c) => n + c.income, 0);
  const rows = all
    .sort(
      (a, b) =>
        Number(a.age < GROWTH.settledAge) - Number(b.age < GROWTH.settledAge) ||
        a.satisfaction - b.satisfaction ||
        a.id - b.id,
    )
    .map((c) => {
      const status = c.age < GROWTH.surveyUntil ? 'survey' : c.age < GROWTH.settledAge ? 'building' : c.status;
      const quality =
        c.age < GROWTH.settledAge || c.status === 'abandoned'
          ? ''
          : `<small>${networkReportText.serviceStats(c.served.toFixed(1), c.demand.toFixed(1), Math.round(c.latency), percent(c.satisfaction))}</small>`;
      return `<section class="desk-record">
        ${actionButton(
          `client:${c.id}`,
          `${clientNames[c.kind]} #${c.id} ↗
          <small>${networkReportText.clientLocation(safe(w.lands[c.land].name), c.population)} <b class="status-${status}">${clientStatus[status]}</b></small>
          ${quality}`,
        )}
        ${actionButton(`favor:${c.id}`, c.priority ? networkReportText.first : networkReportText.favor, { label: networkReportText.favorLabel(clientNames[c.kind], c.id), pressed: c.priority })}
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
    ${actionButton('service', networkReportText.showClientService, { cls: 'row' })}
    <label class="report-select">${networkReportText.bandwidthPriority}
      ${selectField(
        networkReportText.bandwidthPriority,
        `<option value="">${networkReportText.equalShare}</option>${(Object.keys(clientNames) as ClientKind[])
          .map((k) => `<option value="${k}" ${l.priority === k ? 'selected' : ''}>${clientNames[k]}</option>`)
          .join('')}`,
        { name: 'class-priority' },
      )}
    </label>
    <small>${networkReportText.priorityTip}</small>
    <h3>${networkReportText.clientsLeastSatisfiedFirst(all.length)}</h3>
    ${rows || emptyState(networkReportText.settlementTip)}
    ${actionButton('development', networkReportText.showDevelopmentOpportunities, { cls: 'row' })}`;
}

export function incidentReport(w: World) {
  const l = w.living,
    front = l.weather;
  const depots = [...w.buildings.values()].filter((b) => b.kind === 'depot' || b.kind === 'cableYard');
  const links = [...l.links]
    .filter(([, s]) => s.capacity > 0 && s.load / s.capacity >= NETWORK.busyThreshold)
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
      ? `${safe(forecastText(warning.kind, w.lands[warning.land].name))} · ${countdown(warning.at - w.time)}`
      : networkReportText.nextFrontIn(countdown(l.nextWeather - w.time));
  const current = notice(w);
  const heading = current
    ? `<div class="incident-heading">${icon(current.mark, 20).outerHTML}${safe(current.label)}</div>`
    : '';
  const forecast = `${actionButton('weather', `${title} ↗<small>${weather}</small>`, { cls: 'row forecast' })}
    ${conditions ? `<p>${weatherEffects[conditions]}</p>` : ''}
`;
  const demand = w.time < l.surgeUntil ? `<p>${networkReportText.surgeTip(countdown(l.surgeUntil - w.time))}</p>` : '';
  const repairs = `${l.blackout ? actionButton(`inspect${l.blackout.building}`, `${safe(causeLabel(l.blackout.cause))} ↗<small>${networkReportText.buildingToRecovery(l.blackout.building, countdown(l.blackout.remaining))}</small>`, { cls: 'row outage' }) : ''}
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
        ${actionButton(
          `link:${f.segment}`,
          `${label} #${f.segment} ↗
          <small>${networkReportText.left(safe(causeLabel(f.cause)), coverage, countdown(f.remaining / repairRate(w, f)))}</small>
          ${progressBar(f.duration - f.remaining, f.duration, networkReportText.repairProgress)}
        `,
        )}
        ${actionButton(`dispatch:${f.segment}`, f.priority ? networkReportText.first : networkReportText.prioritize, { pressed: f.priority })}
      </section>`;
        })
        .join('') || emptyState(networkReportText.allLinksAreClear)
    }
`;
  const primary = current?.section ?? 'forecast';
  const sections = { repairs, demand, forecast };
  const focus = current ? warningBanner(heading + sections[primary], current.warning) : forecast;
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
          : actionButton('preventive', networkReportText.protectNetworkCredits(protectionCost(l)), {
              disabled: l.balance < protectionCost(l),
            })
      }
      <small>${networkReportText.balanceCredits(Math.floor(l.balance))}</small>
    </div>
    <div class="protection weather-research" tabindex="-1" role="status">
      <strong>${networkReportText.stationLead(forecastLead(w))}</strong>
      <small>${networkReportText.researchTip}</small>
      ${
        l.weatherResearch
          ? `<b>${station ? networkReportText.onlineAtDepot(station.id) : networkReportText.researchCompleteWaitingForDepot}</b>`
          : actionButton('weatherResearch', networkReportText.researchCredits(WEATHER_COST), {
              disabled: !station || l.balance < WEATHER_COST,
            })
      }
      ${!station ? `<small>${networkReportText.activateDepot}</small>` : ''}
    </div>
    <div class="protection">
      <strong>${networkReportText.satelliteBackup(l.satelliteActive ? networkReportText.inUse : satellites ? networkReportText.ready : networkReportText.stationOffline)}</strong>
      <small>${networkReportText.satelliteTip(satellites)}</small>
      ${actionButton('satelliteMode', networkReportText.emergencyOnly(l.emergencyOnly ? networkReportText.on : networkReportText.off), { pressed: !!l.emergencyOnly })}
      <small>${networkReportText.satelliteCost}</small>
    </div>
    </div>
    <h3>${networkReportText.maintenanceSites(depots.length)}</h3>
    ${
      depots
        .map(
          (b) =>
            `${actionButton(
              `inspect${b.id}`,
              `${BUILDINGS[b.kind].name} #${b.id} · ${safe(w.lands[b.land].name)} ↗
      <small>${b.working ? networkReportText.onDuty : b.state === 'active' ? networkReportText.idle : buildingStatus[b.state]}</small>`,
              { cls: 'row' },
            )}`,
        )
        .join('') || emptyState(networkReportText.noDepots)
    }
    ${actionButton('maintenance', networkReportText.showMaintenanceCoverage, { cls: 'row' })}
    <h3>${networkReportText.busyRoutes(links.length)}</h3>
    ${
      links
        .slice(0, 8)
        .map(
          ([id, s]) =>
            `${actionButton(
              `link:${id}`,
              `${networkReportText.linkFull(id, percent(s.load / s.capacity))}
      <small>${networkReportText.mbps(s.load.toFixed(1), s.capacity.toFixed(1), s.redundant ? networkReportText.backupAvailable : networkReportText.singleRoute)}</small>`,
              { cls: 'row' },
            )}`,
        )
        .join('') || emptyState(networkReportText.noBusyRoutes)
    }
    ${actionButton('bandwidth', networkReportText.showBandwidth, { cls: 'row' })}`;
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
  if (history.length < 2) return emptyState(networkReportText.historyEmpty);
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
    ${actionButton('resilience', networkReportText.inspectBackupRoutes, { cls: 'row' })}`;
}

export function serviceChip(top: HTMLElement, w: World, open: (tab: ReportTab) => void) {
  const button = control('service-chip', undefined, { dialog: true });
  const population = el('span');
  const income = el('span');
  const conditions = el('span', 'weather-mark');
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
      const badge = el('span', incidentCount(w) ? undefined : 'forecast-time', alert.badge);
      conditions.append(badge);
    }
    const event = alert?.label;
    button.title = losing ? networkReportText.creditsMin(count, change) : count;
    button.ariaLabel = event ? `${count}. ${event}.` : count;
    conditions.setAttribute('aria-label', event || networkReportText.allClear);
  };
}
