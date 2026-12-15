import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { breakpoints } from '../src/design/breakpoints';
const dir = new URL('../src/design/', import.meta.url);
const queries = new Set<string>();
for (const file of readdirSync(dir).filter((name) => name.endsWith('.css'))) {
  const source = readFileSync(new URL(file, dir), 'utf8');
  for (const [, query] of source.matchAll(/@media\s+([^{]+)\{/g)) {
    if (/(?:width|height):/.test(query)) queries.add(query.trim());
  }
}
assert.deepEqual(queries, new Set(Object.values(breakpoints)), 'Update breakpoint names and media rules together.');
console.log('Checked', queries.size, 'layout breakpoints.');
