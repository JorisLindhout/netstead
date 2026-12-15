import { WEATHER_COST, weatherStation, forecastLead, repairRate } from '../sim/weather';
import { achievements } from '../sim/achievements';
import { protectionCost, clientNames, type ClientKind, type Front, type Report } from '../sim/living';
import type { World } from '../sim/world';
import { BUILDINGS } from '../defs';
import { icon } from './icons';

const tabs = {
  report: 'Island',
  customers: 'Clients',
  repairs: 'Incidents',
  history: 'History',
  awards: 'Goals',
};
export type ReportTab = keyof typeof tabs;

const weatherNames: Record<Front['kind'], string> = {
  heat: 'Heat wave',
  fog: 'Fog',
  rain: 'Rain',
  storm: 'Storm',
};

const weatherEffects: Record<Front['kind'], string> = {
  rain: 'Rain reduces local bandwidth by 15% and solar production by 25%.',
  storm: 'Storms can damage Links and Sea Cables. Local bandwidth drops 40% and solar production drops 45%.',
  heat: 'Heat reduces local bandwidth by 25%. Uncooled Data Centers and Broadcast Studios also lose 25% of their output.',
  fog: 'Fog cuts local bandwidth by 10% and solar production by 15%. Sea cargo and maritime repairs slow by 35%.',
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
    const cause = l.blackout?.cause ?? (l.nodeFault ? 'Node offline' : l.faults.values().next().value?.cause);
    return {
      section: 'repairs' as const,
      mark: 'alert',
      warning: true,
      label: risk === 1 ? (cause ?? 'Incident') : risk + ' active incidents',
      badge: String(risk),
    };
  }
  const event = l.demandEvent;
  if ((event && event.until > w.time) || l.surgeUntil > w.time)
    return {
      section: 'demand' as const,
      mark: 'alert',
      warning: true,
      label: event?.name ?? 'Demand surge',
      badge: countdown((event?.until ?? l.surgeUntil) - w.time),
    };
  const front = l.weather ?? l.warning;
  if (front)
    return {
      section: 'forecast' as const,
      mark: front.kind,
      warning: false,
      label: weatherNames[front.kind] + (l.weather ? ' now' : ' approaching'),
      badge: countdown(l.weather?.remaining ?? l.nextWeather - w.time),
    };
  return null;
}

export function reportTabs(tab: ReportTab, w: World) {
  return `<nav class="report-tabs" aria-label="Report sections">${Object.entries(tabs)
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
          : `<small>${c.served.toFixed(1)} / ${c.demand.toFixed(1)} Mbps · ${Math.round(c.latency)} ms · ${percent(c.satisfaction)} happy</small>`;
      return `<section class="desk-record">
        <button data-id="client:${c.id}">${clientNames[c.kind]} #${c.id} ↗
          <small>${safe(w.lands[c.land].name)} · ${c.population} residents · <b class="status-${status}">${status}</b></small>
          ${quality}</button>
        <button data-id="favor:${c.id}" aria-label="Prioritize ${clientNames[c.kind]} ${c.id}" aria-pressed="${c.priority}">${c.priority ? '★ First' : '☆ First'}</button>
      </section>`;
    })
    .join('');
  return `<div class="report-stats">
      ${stat(l.online + '/' + l.population, 'Residents online')}
      ${stat(l.population ? percent(l.uptime) : '—', 'Service')}
      ${stat(l.population ? Math.round(l.latency) + ' ms' : '—', 'Latency')}
      ${stat(Math.floor(l.balance), 'Credits')}
      ${stat(gross.toFixed(1), 'Revenue/min')}
      ${stat(signed(l.income), 'Net/min')}
    </div>
    <p><b>Client uptime · ${l.residentSeconds ? ((100 * l.onlineSeconds) / l.residentSeconds).toFixed(2) + '%' : '—'}</b><br>Share of time residents had a connection, counting each resident equally. Slow connections count as online.</p>
    <p>Upkeep costs ${Math.max(0, gross - l.income).toFixed(1)} credits per minute. Service measures how much demand you meet, with a penalty for slow connections.</p>
    <button data-id="service" class="row">Show client service →</button>
    <label class="report-select">Bandwidth priority
      <select name="class-priority"><option value="">Equal share</option>${(Object.keys(clientNames) as ClientKind[])
        .map((k) => `<option value="${k}" ${l.priority === k ? 'selected' : ''}>${clientNames[k]}</option>`)
        .join('')}</select>
    </label>
    <small>Favor a type or star a client to double its share of scarce bandwidth. Both together give four times the weight.</small>
    <h3>${all.length} clients · least satisfied first</h3>
    ${rows || '<p>Keep open lots near connected Nodes so new clients can move in.</p>'}
    <button data-id="development" class="row">Show development opportunities →</button>`;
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
  const event = l.demandEvent;
  const conditions = front?.kind ?? warning?.kind;
  const station = weatherStation(w);
  const satellites = [...w.buildings.values()].filter((b) => b.kind === 'satellite' && b.working).length;
  const protectedTime = l.protectedUntil - w.time;
  const title = front
    ? `${weatherNames[front.kind]} · ${safe(w.lands[front.land].name)}`
    : warning
      ? safe(w.lands[warning.land].name) + ' forecast'
      : 'Clear skies';
  const weather = front
    ? `Clearing in ${countdown(front.remaining)}`
    : warning
      ? `${safe(warning.message)} · ${countdown(warning.at - w.time)}`
      : `Next front in ${countdown(l.nextWeather - w.time)}`;
  const current = notice(w);
  const heading = current
    ? `<div class="incident-heading">${icon(current.mark, 20).outerHTML}${safe(current.label)}</div>`
    : '';
  const forecast = `<button class="row forecast" data-id="weather">${title} ↗<small>${weather}</small></button>
    ${conditions ? `<p>${weatherEffects[conditions]}</p>` : ''}
`;
  const demand = `${event && event.until > w.time ? `<p>${safe(event.name)} · ${clientNames[event.kind]} demand up for ${countdown(event.until - w.time)}</p>` : ''}
    ${w.time < l.surgeUntil && !event ? `<p>Residents need 60% more bandwidth for ${countdown(l.surgeUntil - w.time)}. Check busy routes below.</p>` : ''}
`;
  const repairs = `${l.blackout ? `<button class="row outage" data-id="inspect${l.blackout.building}">${safe(l.blackout.cause)} ↗<small>Building #${l.blackout.building} · ${countdown(l.blackout.remaining)} to recovery</small></button>` : ''}
    ${l.nodeFault ? `<p class="outage">Node #${l.nodeFault.node} offline · ${countdown(l.nodeFault.remaining)} to recovery</p>` : ''}
    <h3>Repairs · ${faults.length} active · ${l.repairs} complete</h3>
    ${
      faults
        .map((f) => {
          const link = w.segments.get(f.segment);
          const label = link?.span ? 'Sea Cable' : 'Link';
          const source = f.depot !== null ? w.buildings.get(f.depot) : undefined;
          const coverage = source ? BUILDINGS[source.kind].name + ' #' + source.id : 'Slow fallback repair';
          return `<section class="desk-record outage">
        <button data-id="link:${f.segment}">${label} #${f.segment} ↗
          <small>${safe(f.cause)} · ${coverage} · ${countdown(f.remaining / repairRate(w, f))} left</small>
          <progress max="${f.duration}" value="${Math.max(0, f.duration - f.remaining)}" aria-label="Repair progress"></progress>
        </button>
        <button data-id="dispatch:${f.segment}" aria-pressed="${f.priority}">${f.priority ? '★ First' : 'Prioritize'}</button>
      </section>`;
        })
        .join('') || '<p>All Links are clear.</p>'
    }
`;
  const primary = current?.section ?? 'forecast';
  const sections = { repairs, demand, forecast };
  const focus = current
    ? `<div class="incident-focus${current.warning ? ' warning' : ''}">${heading}${sections[primary]}</div>`
    : forecast;
  return `${focus}
    ${primary !== 'repairs' ? repairs : ''}
    <small>Prioritize a repair to speed up dispatch. Depots handle land routes and Cable Yards support sea crossings.</small>
    ${primary !== 'demand' ? demand : ''}
    ${primary !== 'forecast' ? forecast : ''}
    <div class="incident-actions">
    <div class="protection" tabindex="-1" role="status">
      <strong>Preventive maintenance</strong>
      <small>Halves fault risk and storm repair times for 3 minutes across the network. Costs 30 credits per 20 residents, minimum 120.</small>
      ${
        protectedTime > 0
          ? `<b>Protected · ${countdown(protectedTime)} left</b>`
          : `<button data-id="preventive" ${l.balance < protectionCost(l) ? 'disabled' : ''}>Protect network · ${protectionCost(l)} credits</button>`
      }
      <small>Balance · ${Math.floor(l.balance)} credits</small>
    </div>
    <div class="protection weather-research" tabindex="-1" role="status">
      <strong>Weather station · ${forecastLead(w)}s warning</strong>
      <small>Research once to extend forecasts from 45 to 100 seconds while a Maintenance Depot on the Hub network is working. The first storm still arrives quickly after the first crossing.</small>
      ${
        l.weatherResearch
          ? `<b>${station ? 'Online at Depot #' + station.id : 'Research complete · waiting for depot'}</b>`
          : `<button data-id="weatherResearch" ${!station || l.balance < WEATHER_COST ? 'disabled' : ''}>Research · ${WEATHER_COST} credits</button>`
      }
      ${!station ? '<small>Connect and power a staffed Maintenance Depot.</small>' : ''}
    </div>
    <div class="protection">
      <strong>Satellite backup · ${l.satelliteActive ? 'In use' : satellites ? 'Ready' : 'Offline'}</strong>
      <small>${satellites} powered. Emergency mode connects clients only when no land or cable route reaches a provider. Turn it off to share excess demand too.</small>
      <button data-id="satelliteMode" aria-pressed="${!!l.emergencyOnly}">Emergency only · ${l.emergencyOnly ? 'On' : 'Off'}</button>
      <small>Each station costs 2 credits/min active, or 0.5 on standby.</small>
    </div>
    </div>
    <h3>Maintenance · ${depots.length} sites</h3>
    ${
      depots
        .map(
          (
            b,
          ) => `<button class="row" data-id="inspect${b.id}">${BUILDINGS[b.kind].name} #${b.id} · ${safe(w.lands[b.land].name)} ↗
      <small>${b.working ? 'On duty' : b.state === 'active' ? 'Idle' : b.state}</small></button>`,
        )
        .join('') || '<p>Build a Maintenance Depot from Network and connect its door.</p>'
    }
    <button class="row" data-id="maintenance">Show maintenance coverage →</button>
    <h3>Busy routes · ${links.length}</h3>
    ${
      links
        .slice(0, 8)
        .map(
          ([id, s]) => `<button class="row" data-id="link:${id}">Link #${id} · ${percent(s.load / s.capacity)} full ↗
      <small>${s.load.toFixed(1)} / ${s.capacity.toFixed(1)} Mbps · ${s.redundant ? 'Backup available' : 'Single route'}</small></button>`,
        )
        .join('') || '<small>No routes at 85% capacity or higher.</small>'
    }
    <button class="row" data-id="bandwidth">Show bandwidth →</button>`;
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
      <svg viewBox="0 0 300 58" role="img" aria-label="${name} from ${fmt(values[0])} to ${fmt(values.at(-1)!)}">
        <path d="M2 ${y(0)}H298" stroke="#9aaca1" stroke-dasharray="3 4"/>
        <polygon points="2,${y(0)} ${points} 298,${y(0)}" fill="#64bba935"/>
        <polyline points="${points}" fill="none" stroke="#20776d" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>
      <small>${clock(start)} – ${clock(start + duration)} · Low ${fmt(Math.min(...values))} · High ${fmt(Math.max(...values))}</small>
    </figure>`;
}

export function historyReport(w: World) {
  const history = w.living.history;
  if (history.length < 2) return '<p>Let the simulation run until two samples have been recorded to see trends.</p>';
  return (
    trend(history, 'population', 'Residents') +
    trend(history, 'online', 'Residents online') +
    trend(history, 'uptime', 'Service', '%') +
    trend(history, 'latency', 'Latency', ' ms') +
    trend(history, 'income', 'Net credits per minute') +
    trend(history, 'balance', 'Credit balance')
  );
}

export function awardReport(w: World) {
  const l = w.living;
  const earned = l.achievements;
  const progress: Record<string, string> = {
    reliable: l.qualitySeconds + ' / 120 seconds',
    nines:
      l.availability.length +
      ' / 600 seconds sampled · ' +
      l.availability.reduce((sum, s) => sum + s.offline, 0) +
      ' resident-seconds offline',
    stormproof: l.stormTrial
      ? 'Tracking storm over ' + safe(w.lands[l.stormTrial.land].name)
      : 'Waiting for an eligible storm',
  };
  return `<h3>Milestones · ${Object.keys(earned).length}/${achievements.length}</h3>
    ${achievements
      .map(
        (a) => `<section class="award ${a.id in earned ? 'earned' : ''}">
      <span aria-hidden="true">${a.id in earned ? '★' : '☆'}</span>
      <div><b>${a.name}</b><small>${a.goal}</small>${!(a.id in earned) && progress[a.id] ? '<small>' + progress[a.id] + '</small>' : ''}</div>
      ${a.id in earned ? `<small>${clock(earned[a.id])}</small>` : ''}</section>`,
      )
      .join('')}
    <button data-id="resilience" class="row">Inspect backup routes →</button>`;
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
      ? 'No residents'
      : offline
        ? `${compact(offline)} offline`
        : `${compact(l.population)} residents`;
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
    button.title = losing ? `${count} · ${change} credits/min` : count;
    button.ariaLabel = event ? `${count}. ${event}.` : count;
    conditions.setAttribute('aria-label', event || 'All clear');
  };
}
