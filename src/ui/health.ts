import { actionButton, meter } from './components';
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
    .map((meterInfo) => {
      const pct = Math.round(m[meterInfo.key] * 100);
      return meter(meterInfo.label, pct, m[meterInfo.key] < 0.4);
    })
    .join('');
  const relief =
    w.recoveryCooldown > 0
      ? actionButton('recover', healthText.cooldown(Math.ceil(w.recoveryCooldown)), { disabled: true })
      : actionButton('recover', healthText.requestEmergencySupplies);
  return `<div class="health-card">
      <b>${healthText.settlementHealth(m.uptime)}</b>
      <small>${healthText.supplyStats(Math.round(s.supply * 10) / 10, s.demand, s.staffed, s.jobs, s.neighbors, s.capacity)}</small>
      <div class="health-meters">${bars}</div>
      ${relief}
    </div>`;
}
