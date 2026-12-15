import { World } from './sim/world';
import { encode, restore, UnsupportedSchema } from './persistence/codec';
import { storageText } from './content/en/storage';

const prefix = 'netstead.v2.';
export function openIsland(params: URLSearchParams) {
  const demo =
    import.meta.env?.DEV === true &&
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
  const backupKey = key + '.backup';
  const world = new World(seed);
  let recovered = false;
  let lastGood: string | null = null;
  if (!demo && !failed) {
    try {
      const data = localStorage.getItem(key);
      try {
        if (data !== null) {
          restore(world, data);
          lastGood = data;
        }
      } catch (error) {
        if (error instanceof UnsupportedSchema) throw error;
      }
      if (lastGood === null) {
        const backup = localStorage.getItem(backupKey);
        if (backup !== null) {
          restore(world, backup);
          recovered = true;
          lastGood = backup;
        } else if (data !== null) failed = true;
      }
    } catch {
      failed = true;
    }
  }
  let restarting = false;
  function writePrimary(data: string) {
    try {
      localStorage.setItem(key, data);
    } catch (error) {
      // A growing island may outgrow the space left by its own backup. Only
      // reclaim that space if the primary is still the snapshot we trusted.
      if (
        !(error instanceof DOMException && error.name === 'QuotaExceededError') ||
        lastGood === null ||
        localStorage.getItem(key) !== lastGood
      )
        throw error;
      const previous = localStorage.getItem(backupKey);
      if (previous === null) throw error;
      localStorage.removeItem(backupKey);
      try {
        localStorage.setItem(key, data);
      } catch (retryError) {
        localStorage.setItem(backupKey, previous);
        throw retryError;
      }
    }
  }
  function save() {
    if (restarting || demo || failed || world.lost) return false;
    try {
      const data = encode(world);
      // Replace the primary atomically before attempting optional storage.
      // Never rotate a broken primary over a working recovery copy.
      writePrimary(data);
      localStorage.setItem(prefix + 'last', String(seed));
      if (lastGood !== data) {
        try {
          localStorage.setItem(backupKey, lastGood ?? data);
        } catch {
          // A full quota may still allow a single settlement.
        }
        lastGood = data;
      }
      return true;
    } catch {
      return false;
    }
  }
  function list(): number[] {
    try {
      const keys = Object.keys(localStorage)
        .filter((k) => k.startsWith(prefix))
        .map((k) => Number(k.slice(prefix.length).replace(/\.backup$/, '')))
        .filter(Number.isSafeInteger);
      return [...new Set(keys)];
    } catch {
      return [];
    }
  }
  function load(next: number) {
    if (!list().includes(next)) return;
    if (!demo && !world.lost && !save() && !confirm(storageText.leave)) return;
    restarting = true;
    location.href = location.pathname + '?seed=' + next;
  }
  function restart(same: boolean) {
    if (demo && same) {
      location.reload();
      return;
    }
    if (!confirm(same ? storageText.restart : storageText.newIsland)) return;
    const next = same ? seed : 1 + Math.floor(Math.random() * 999999999);
    if (same) {
      try {
        localStorage.removeItem(backupKey);
        localStorage.removeItem(key);
      } catch {
        /* storage unavailable */
      }
    } else if (!demo && !world.lost && !save() && !confirm(storageText.leave)) return;
    restarting = true;
    location.href = location.pathname + '?seed=' + next + '&mode=' + world.mode;
  }
  const mode = params.get('mode');
  if (!world.time && (mode === 'standard' || mode === 'challenge' || mode === 'cozy')) world.mode = mode;
  return { world, save, restart, demo, failed, recovered, list, load };
}
