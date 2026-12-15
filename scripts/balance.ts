import { mkdirSync, writeFileSync } from 'node:fs';
import { World } from '../src/sim/world';
import { autobuild } from '../src/dev/autobuild';
import { BUILDINGS } from '../src/defs';

class Trial extends World {
  samples = 0;
  congested = 0;
  starving = new Map<string, number>();
  powerAt = 0;
  streamAt = 0;
  cableAt = 0;
  tick(dt: number) {
    const last = Math.floor(this.time);
    super.tick(dt);
    if (last === Math.floor(this.time)) return;
    this.samples++;
    this.congested += [...this.segments.values()].filter((s) => s.carrier.blocked > 0).length;
    for (const b of this.buildings.values()) {
      if (!this.powerAt && b.kind === 'powerStation' && b.working) this.powerAt = Math.ceil(this.time);
      if (!this.streamAt && b.kind === 'streamer' && b.out > 0) this.streamAt = Math.ceil(this.time);
      const name = BUILDINGS[b.kind].name;
      if (b.starved > 8) this.starving.set(name, (this.starving.get(name) ?? 0) + 1);
    }
    if (!this.cableAt && this.lands[1].reached) this.cableAt = Math.ceil(this.time);
  }
}

const count = Number(process.argv[2] ?? 10);
if (!Number.isSafeInteger(count) || count < 1) throw Error('Enter a positive seed count');
const rows = [];
for (let seed = 1; seed <= count; seed++) {
  const w = new Trial(seed);
  const notes: string[] = [];
  autobuild(w, 'wide', (s) => notes.push(s));
  const issue = w.lost ? 'Riot' : notes.join(', ') || (!w.cableAt ? 'Unfinished crossing' : '');
  rows.push({
    seed,
    issue,
    seconds: Math.round(w.time),
    power: w.powerAt,
    streams: w.streamAt,
    cable: w.cableAt,
    uptime: w.meters.uptime,
    blocked: w.congested / w.samples,
    starved: [...w.starving].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—',
  });
}
const average = (k: 'power' | 'streams' | 'cable' | 'seconds' | 'blocked') => {
  const measured = rows.filter((r) => r[k] || k === 'blocked');
  return measured.length ? (measured.reduce((sum, r) => sum + r[k], 0) / measured.length).toFixed(2) : '—';
};
const passed = rows.filter((r) => !r.issue).length;
mkdirSync('reports', { recursive: true });
writeFileSync(
  'reports/balance.html',
  `<!doctype html><meta charset="utf-8"><title>Netstead · Balance</title>
<style>body{font:16px system-ui;color:#1d4543;background:#f8f4e9;margin:5vw}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:12px;border-bottom:1px solid #ccd5c9}th{background:#e6eee2;position:sticky;top:0}.fail{color:#a23d21}meter{accent-color:#367967}</style>
<h1>Netstead · Expansion trials</h1>
<h2>${passed} of ${count} completed without errors</h2>
<p>Scripted placement with accelerated construction. One sample per simulation second. Averages exclude missing milestones.</p>
<p>Mean observed duration ${average('seconds')}s · Power ${average('power')}s · Streams ${average('streams')}s · Crossing ${average('cable')}s · Blocked carriers ${average('blocked')}</p>
<label><input type=checkbox onchange="document.querySelectorAll('tr.pass').forEach(r=>r.hidden=this.checked)"> Only show failures</label>
<table><thead><tr><th>Seed<th>Seconds<th>Power<th>Streams<th>Bin Key<th>Uptime<th>Most starved<th>Result</thead>
${rows.map((r) => `<tr class="${r.issue ? 'fail' : 'pass'}"><td>${r.seed}<td>${r.seconds}<td>${r.power || '—'}<td>${r.streams || '—'}<td>${r.cable || '—'}<td><meter value="${r.uptime}" max=100></meter> ${r.uptime}%<td>${r.starved}<td>${r.issue || 'OK'}</tr>`).join('')}</table>`,
);
console.log(passed + '/' + count + ' passed. Open reports/balance.html');
console.table(rows.filter((r) => r.issue));
