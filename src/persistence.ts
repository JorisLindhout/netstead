import { World } from './sim/world';
import { encode, restore } from './session';

const prefix = 'netstead.v2.';
export function openIsland(params: URLSearchParams) {
  const demo =
    import.meta.env.DEV &&
    [
      'guide',
      'village',
      'city',
      'congestion',
      'outage',
      'redundancy',
      'storm',
      'repair',
      'night',
      'metropolis',
      'wide',
      'home',
      'span',
      'archipelago',
      'riot',
    ].includes(params.get('demo') ?? '');
  let seed = Number(params.get('seed'));
  let failed = false;
  try {
    if (!seed && !demo) seed = Number(localStorage.getItem(prefix + 'last'));
  } catch {
    failed = true;
  }
  if (!Number.isSafeInteger(seed) || !seed) seed = 1 + Math.floor(Math.random() * 999999999);
  const key = prefix + seed;
  const world = new World(seed);
  if (!demo && !failed) {
    try {
      const data = localStorage.getItem(key);
      if (data) restore(world, data);
    } catch {
      failed = true;
    }
  }
  let restarting = false;
  function save() {
    if (restarting) return false;
    if (demo || failed || world.lost) return false;
    try {
      localStorage.setItem(key, encode(world));
      localStorage.setItem(prefix + 'last', String(seed));
      return true;
    } catch {
      return false;
    }
  }
  function list(): number[] {
    try {
      return Object.keys(localStorage)
        .filter((k) => k.startsWith(prefix))
        .map((k) => Number(k.slice(prefix.length)))
        .filter(Number.isSafeInteger);
    } catch {
      return [];
    }
  }
  function load(next: number) {
    if (!list().includes(next)) return;
    if (!demo && !world.lost && !save() && !confirm('Save failed. Leave this island anyway?')) return;
    restarting = true;
    location.href = location.pathname + '?seed=' + next;
  }
  function restart(same: boolean) {
    if (demo && same) {
      location.reload();
      return;
    }
    if (
      !confirm(
        same
          ? 'Restart this island and erase its progress?'
          : 'Start a new island? Your current island will keep its last save.',
      )
    )
      return;
    const next = same ? seed : 1 + Math.floor(Math.random() * 999999999);
    if (same) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* storage unavailable */
      }
    } else if (!demo && !world.lost && !save() && !confirm('Save failed. Leave this island anyway?')) return;
    restarting = true;
    location.href = location.pathname + '?seed=' + next + '&mode=' + world.mode;
  }
  const mode = params.get('mode');
  if (!world.time && (mode === 'standard' || mode === 'challenge' || mode === 'cozy')) world.mode = mode;
  return { world, save, restart, demo, failed, list, load };
}
