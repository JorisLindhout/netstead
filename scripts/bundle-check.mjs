import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
let total = 0;
for (const name of readdirSync('dist/assets').filter((n) => /\.(js|css)$/.test(n))) {
  const data = readFileSync('dist/assets/' + name);
  assert(!data.includes('Netstead studio') && !name.startsWith('studio-'), name);
  total += gzipSync(data).length;
}
console.log('Combined JS and CSS (gzip)', total, 'bytes');
assert(total > 0 && total <= 300000, 'Check production bundle size');
