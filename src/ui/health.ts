import { healthText } from '../content/en/healthText';
import type { World } from '../sim/world';
import { copy } from '../copy';
export function healthBlock(w: World) {
  const m = w.meters;
  const s = w.stats;
  const meters: { key: keyof typeof m; label: string }[] = [
    { key: 'joy', label: copy.meters.joy },
    { key: 'power', label: copy.meters.power },
    { key: 'flow', label: copy.meters.flow },
    { key: 'capacity', label: copy.meters.capacity },
  ];
  const bars = meters
    .map((meter) => {
      const pct = Math.round(m[meter.key] * 100);
      return `<div class="health-meter${m[meter.key] < 0.4 ? ' low' : ''}"><span>${meter.label} ${pct}%</span><i style="width:${pct}%"></i></div>`;
    })
    .join('');
  const relief =
    w.recoveryCooldown > 0
      ? `<button data-id="recover" disabled>${healthText.cooldown(Math.ceil(w.recoveryCooldown))}</button>`
      : `<button data-id="recover">${healthText.requestEmergencySupplies}</button>`;
  return `<div class="health-card">
      <b>${healthText.settlementHealth(m.uptime)}</b>
      <small>${healthText.supplyStats(Math.round(s.supply * 10) / 10, s.demand, s.staffed, s.jobs, s.neighbors, s.capacity)}</small>
      <div class="health-meters">${bars}</div>
      ${relief}
    </div>`;
}
