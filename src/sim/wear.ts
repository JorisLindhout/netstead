import { WEAR, type WearGrade } from '../config/wear';
import type { Segment, World } from './world';

export function digitalGrade(wear: number): WearGrade {
  if (wear >= WEAR.digital.hardenedAt) return 2;
  if (wear >= WEAR.digital.conditionedAt) return 1;
  return 0;
}

export function roadGrade(wear: number): WearGrade {
  if (wear >= WEAR.road.pavedAt) return 2;
  if (wear >= WEAR.road.packedAt) return 1;
  return 0;
}

export function digitalEffects(s: Segment) {
  return WEAR.digitalEffects[digitalGrade(s.digitalWear)];
}

export function roadEffects(s: Segment) {
  return WEAR.roadEffects[roadGrade(s.roadWear)];
}

function noteGrade(w: World, s: Segment, track: 'digital' | 'road', before: WearGrade, after: WearGrade) {
  if (after === before) return;
  w.wearVersion++;
  if (after > before)
    w.events.push({ type: 'toast', message: { id: 'wear', track, grade: after as 1 | 2, segment: s.id } });
}

/** Digital wear follows sustained Mbps utilization once per service second. */
export function tickDigitalWear(w: World, dt: number) {
  const l = w.living;
  for (const s of w.segments.values()) {
    const before = digitalGrade(s.digitalWear);
    if (l.faults.has(s.id) || s.foul > 0) continue;
    const stats = l.links.get(s.id);
    const util = stats && stats.capacity > 0 ? stats.load / stats.capacity : 0;
    if (util >= WEAR.digital.highUtil) s.digitalWear += dt * WEAR.digital.highGain;
    else if (util >= WEAR.digital.mediumUtil) s.digitalWear += dt * WEAR.digital.gain;
    else s.digitalWear = Math.max(0, s.digitalWear - dt * WEAR.digital.decay);
    s.digitalWear = Math.min(WEAR.digital.cap, s.digitalWear);
    noteGrade(w, s, 'digital', before, digitalGrade(s.digitalWear));
  }
}

/** Physical wear follows cargo movement; sea spans stay dirt. */
export function tickRoadWear(w: World, dt: number) {
  for (const s of w.segments.values()) {
    if (s.span) {
      s.roadWear = 0;
      continue;
    }
    const before = roadGrade(s.roadWear);
    if (w.living.faults.has(s.id)) continue;
    const c = s.carrier;
    if (c.moving && c.load.length > 0) s.roadWear += dt * WEAR.road.highGain;
    else if (c.load.length > 0 || c.state === 'fetch' || c.state === 'carry') s.roadWear += dt * WEAR.road.gain * 0.45;
    else s.roadWear = Math.max(0, s.roadWear - dt * WEAR.road.decay);
    s.roadWear = Math.min(WEAR.road.cap, s.roadWear);
    noteGrade(w, s, 'road', before, roadGrade(s.roadWear));
  }
}

export function digitalProgress(wear: number) {
  const grade = digitalGrade(wear);
  const lo = grade === 0 ? 0 : grade === 1 ? WEAR.digital.conditionedAt : WEAR.digital.hardenedAt;
  const hi = grade === 0 ? WEAR.digital.conditionedAt : grade === 1 ? WEAR.digital.hardenedAt : WEAR.digital.cap;
  return { grade, progress: Math.min(1, (wear - lo) / Math.max(1e-6, hi - lo)) };
}

export function roadProgress(wear: number) {
  const grade = roadGrade(wear);
  const lo = grade === 0 ? 0 : grade === 1 ? WEAR.road.packedAt : WEAR.road.pavedAt;
  const hi = grade === 0 ? WEAR.road.packedAt : grade === 1 ? WEAR.road.pavedAt : WEAR.road.cap;
  return { grade, progress: Math.min(1, (wear - lo) / Math.max(1e-6, hi - lo)) };
}
