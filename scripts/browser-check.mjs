import { checkSurfaces, checkTouch } from './browser-interactions.mjs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { PNG } from 'pngjs';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(process.env.GAME_ROOT || '.');
const output = resolve(process.env.SCREENSHOTS || 'reports/screens');
mkdirSync(output, { recursive: true });
const server = await createServer({
  root,
  configFile: false,
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
});
let browser;
const errors = [];
let offlineReference;
try {
  await server.listen();
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const base = server.resolvedUrls.local[0];
  for (const [name, width, height] of [
    ['guide', 390, 844],
    ['village', 960, 600],
    ['outage', 390, 844],
    ['storm', 844, 390],
    ['redundancy', 800, 560],
    ['night', 800, 560],
    ['metropolis', 900, 600],
    ['riot', 800, 560],
    ['archipelago', 390, 844],
    ['congestion', 360, 680],
    ['repair', 667, 375],
    ['city', 1024, 768],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(name + ': ' + e.text());
    });
    // Hold the game at a precise animation frame, including procedural variation.
    await page.addInitScript(() => {
      // Do not expire notifications while software WebGL renders a single frame.
      const schedule = window.setTimeout.bind(window);
      window.setTimeout = (fn, ms, ...args) => schedule(fn, ms >= 2000 ? 600000 : ms, ...args);
      let seed = 17;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      let now = 1000,
        queue = [];
      performance.now = () => now;
      window.requestAnimationFrame = (fn) => queue.push(fn);
      window.step = (ms = 34) => {
        now += ms;
        const batch = queue;
        queue = [];
        for (const fn of batch) fn(now);
      };
    });
    await page.goto(base + '?seed=7&demo=' + name);
    await page.waitForFunction(() => window.netstead, undefined, { polling: 100 });
    const stats = await page.evaluate(() => {
      window.step();
      window.step();
      const { renderer: r, world: w } = window.netstead;
      const canvas = document.querySelector('#game').getBoundingClientRect();
      const overlap = [];
      const boxes = ['.hint', '.dock', '.group-row', '.menu-chip', '.hardware', '.service-chip']
        .map((s) => [s, document.querySelector(s)?.getBoundingClientRect()])
        .filter(([, b]) => b?.width);
      for (const [a, x] of boxes)
        for (const [b, y] of boxes)
          if (a < b && x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top)
            overlap.push(a + ' / ' + b);
      return {
        width: canvas.width,
        height: canvas.height,
        overlap,
        calls: r.gl.info.render.calls,
        triangles: r.gl.info.render.triangles,
        online: w.living.online,
      };
    });
    assert.equal(stats.width, width);
    assert.equal(stats.height, height);
    if (stats.overlap.length) errors.push(name + ': overlap ' + stats.overlap.join(', '));
    if (name === 'metropolis')
      assert(stats.calls < 1700 && stats.triangles < 1600000, 'metropolis render budget exceeded');
    if (name === 'outage' || name === 'congestion') {
      const alert = await page.evaluate(() => {
        const chip = document.querySelector('.service-chip');
        chip.click();
        const panel = document.querySelector('.incident-focus');
        return (
          !!panel &&
          panel.querySelector('path').getAttribute('d') ===
            chip.querySelector('.weather-mark path').getAttribute('d') &&
          panel.parentElement.scrollWidth <= panel.parentElement.clientWidth + 1
        );
      });
      assert(alert, name + ' incident mismatch or overflow');
    }
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (const animation of document.getAnimations()) animation.cancel();
      window.step();
    });
    const file = name + '.png';
    const png = await page.screenshot({ path: resolve(output, file), animations: 'disabled', timeout: 10000 });
    if (process.env.COMPARE) {
      const ref = PNG.sync.read(readFileSync(resolve(process.env.COMPARE, file))),
        actual = PNG.sync.read(png);
      assert.equal(ref.data.length, actual.data.length);
      let pixels = 0;
      for (let i = 0; i < ref.data.length; i += 4)
        if (ref.data.readUInt32BE(i) !== actual.data.readUInt32BE(i)) pixels++;
      if (pixels) errors.push(name + ': ' + pixels + ' pixels differ');
    }
    if (!process.env.GAME_ROOT) {
      const issues = await page.evaluate(() => {
        const failures = [];
        const canvas = document.querySelector('#game').getBoundingClientRect();
        if (canvas.left !== 0 || canvas.top !== 0) failures.push('canvas offset');
        const modal = document.querySelector('dialog[open]') ?? document;
        const dock = modal.querySelector('.hint.collapsed .goal-dock');
        if (dock) {
          if (!modal.querySelector('.goal-panel').inert) failures.push('collapsed objectives still focusable');
          dock.click();
          // Inspect the fully opened layout, after the compact 52px width has transitioned.
          for (const animation of document.getAnimations()) if (animation instanceof CSSTransition) animation.finish();
          if (modal.querySelector('.goal-panel').inert) failures.push('opened objectives still inert');
        }
        for (const button of modal.querySelectorAll('button:not(:disabled)')) {
          const box = button.getBoundingClientRect();
          if (
            button.closest('[inert]') ||
            !box.width ||
            !box.height ||
            getComputedStyle(button).visibility === 'hidden'
          )
            continue;
          if (!(
            button.textContent.trim() ||
            button.title ||
            button.ariaLabel ||
            button.hasAttribute('aria-labelledby')
          ))
            failures.push('unnamed ' + button.className);
          if (button.tabIndex < 0) failures.push('unfocusable ' + button.className);
          if (button.scrollWidth > button.clientWidth + 1 && getComputedStyle(button).textOverflow !== 'ellipsis')
            failures.push('overflow ' + button.className + ' ' + button.scrollWidth + '/' + button.clientWidth);
        }
        const { world: w, renderer: r } = window.netstead;
        return {
          failures,
          clients: w.living.clients.size,
          faults: w.living.faults.size,
          weather: w.living.weather?.kind,
          guide: w.living.guideStep,
          online: w.living.online,
          calls: r.gl.info.render.calls,
        };
      });
      errors.push(...issues.failures.map((f) => name + ': ' + f));
      await checkSurfaces(page, name, errors);
      if (name === 'guide' || name === 'repair') await checkTouch(page);
      if (name === 'guide') assert.equal(issues.guide, 0);
      if (name === 'village') assert(issues.clients > 0);
      if (name === 'storm') assert.equal(issues.weather, 'storm');
      if (name === 'redundancy' || name === 'outage') {
        assert(issues.faults > 0);
        if (name === 'outage') offlineReference = issues.online;
        else assert(issues.online > offlineReference, 'No residents benefited from the bypass');
      }
      if (name === 'riot') {
        const end = await page.evaluate(() => {
          const { world: w, renderer: r } = window.netstead;
          r.draw = () => {};
          for (let i = 0; i < 120; i++) window.step(100);
          return w.lost && r.riotElapsed >= 5 && document.activeElement.matches('.end-retry');
        });
        assert(end, 'Riot did not reach a focused restart action');
      }
      if (name === 'repair') {
        const camera = await page.evaluate(() => {
          const { renderer: r } = window.netstead;
          const start = r.target.x;
          r.panBy(1, 0);
          document.querySelector('.dock [data-id="pause"]').click();
          const t = window.netstead.world.time;
          window.step(100);
          return start !== r.target.x && window.netstead.world.time === t;
        });
        assert(camera, 'Landscape camera or pause failed');
      }
    }
    if (name === 'archipelago') {
      const failures = await page.evaluate(() => {
        const { renderer: r, world: w } = window.netstead;
        r.zoomAt(0.01, innerWidth / 2, innerHeight / 2);
        let errors = 0;
        for (const t of w.tiles.values())
          if (t.land >= 0) {
            r.panBy(Math.sqrt(3) * (t.q + t.r / 2) - r.target.x, 1.5 * t.r - r.target.z);
            const h = r.hexAt(innerWidth / 2, innerHeight / 2);
            if (h.q !== t.q || h.r !== t.r) errors++;
          }
        return errors;
      });
      assert.equal(failures, 0);
    }
    if (name === 'metropolis') {
      const jumps = await page.evaluate(() => {
        const { renderer: r } = window.netstead;
        // Only inspect instance transforms after the screenshot.
        r.draw = () => {};
        function positions() {
          const mesh = r.town.people.mesh,
            m = mesh.instanceMatrix.array,
            x = [];
          for (let i = 0; i < mesh.count * 16; i += 16) if (Math.abs(m[i] - 0.098) < 0.001) x.push(m[i + 12]);
          return x;
        }
        const initial = positions();
        if (!initial.length) throw Error('No residents to sample');
        let prev = initial,
          count = 0;
        for (let i = 0; i < 45; i++) {
          window.step(50);
          const curr = positions();
          if (curr.length === prev.length) count += curr.filter((x, j) => Math.abs(x - prev[j]) > 0.08).length;
          prev = curr;
        }
        return count;
      });
      assert.equal(jumps, 0);
    }
    console.log(name, stats.calls, stats.triangles);
    await page.close();
  }
  if (!process.env.GAME_ROOT) {
    for (const name of ['design', 'copy', 'icons', 'balance', 'scenarios', 'animations', 'gallery']) {
      const page = await browser.newPage();
      page.on('pageerror', (e) => errors.push(name + ': ' + e.message));
      await page.goto(base + '?demo=guide&' + name);
      if (name === 'animations' || name === 'gallery') {
        await page.waitForSelector('main button');
        assert.equal(await page.locator('input[type=range]').count(), name === 'animations' ? 1 : 0);
        await page.click('#play');
        assert.equal(await page.textContent('#play'), 'Play');
      } else {
        await page.waitForSelector('article');
        if (name === 'design') {
          await page.locator('article [data-id="audio"]').click();
          assert.equal(await page.locator('article [data-id="audio"]').getAttribute('aria-pressed'), 'true');
          await page.locator('article [data-id="saves"]').click();
          await page.locator('article dialog[open] [data-id="close"]').click();
          assert.equal(await page.locator('article dialog[open]').count(), 0);
        }
        if (name === 'balance') {
          assert.equal(await page.locator('table').count(), 3);
          await page.fill('input', 'hospital');
          assert.equal(await page.locator('tbody tr:visible').count(), 1);
        }
        if (name === 'copy') {
          assert.equal(await page.locator('article').filter({ hasText: '=>' }).count(), 0);
          await page.fill('input', 'simulation.messages.restored');
          assert.equal(await page.locator('article:visible').count(), 1);
        }
        await page.fill('input', '__no_matches__');
        assert.equal(await page.locator('article:visible').count(), 0);
      }
      assert.equal(await page.evaluate(() => localStorage.length), 0);
      console.log(name, 'passed');
      await page.close();
    }
  }
  writeFileSync(resolve(output, 'errors.json'), JSON.stringify(errors, null, 2));
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
