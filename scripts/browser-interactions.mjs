import assert from 'node:assert/strict';

// Runs in the page. Check reachable control surfaces, including below the fold.
function inspectSurface() {
  const errors = [];
  const surface = document.querySelector('dialog[open]') ?? document.body;
  for (const a of document.getAnimations()) if (Number.isFinite(a.effect?.getTiming().iterations)) a.finish();
  const rect = surface.getBoundingClientRect();
  if (rect.left < -1 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1)
    errors.push('surface outside viewport');
  for (const node of surface.querySelectorAll('*')) {
    if (
      node.closest('[inert],svg,canvas,[hidden]') ||
      !node.clientWidth ||
      !node.clientHeight ||
      !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })
    )
      continue;
    const style = getComputedStyle(node);
    if (
      [...node.childNodes].some((child) => child.nodeType === 3 && child.textContent.trim()) &&
      style.textOverflow !== 'ellipsis' &&
      style.webkitLineClamp === 'none'
    ) {
      if (
        node.scrollWidth > node.clientWidth + 1 ||
        (node.scrollHeight > node.clientHeight + 1 && style.overflowY === 'hidden')
      )
        errors.push('clipped text ' + node.tagName + '.' + node.className + ' ' + node.textContent.slice(0, 28));
    }
    if (!node.matches('button:not(:disabled),select:not(:disabled),input:not(:disabled)')) continue;
    const label = node.ariaLabel || node.innerText || node.title || node.labels?.[0]?.textContent;
    if (!label?.trim() || node.tabIndex < 0) errors.push('unlabeled or unfocusable ' + node.outerHTML.slice(0, 65));
    if (surface !== document.body) node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const b = node.getBoundingClientRect();
    const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    if (!node.contains(hit)) errors.push('unreachable ' + label?.slice(0, 25) + ' behind ' + hit?.className);
  }
  return errors;
}
export async function checkSurfaces(page, name, errors) {
  const scan = async (label) => {
    const problems = await page.evaluate(inspectSurface);
    for (const problem of problems) errors.push(name + ' ' + label + ': ' + problem);
  };
  await scan('game');
  if (!['guide', 'repair', 'congestion'].includes(name)) return;
  await page.evaluate(() => {
    document.querySelector('dialog[open]')?.close();
    document.querySelector('.menu-chip').click();
  });
  await scan('settings');
  for (const tab of ['report', 'tab-customers', 'tab-repairs', 'tab-history', 'tab-awards']) {
    await page.evaluate((id) => document.querySelector('dialog[open] [data-id="' + id + '"]').click(), tab);
    await scan(tab);
  }
  await page.evaluate(() => document.querySelector('dialog[open]').close());
}

export async function checkTouch(page) {
  const cdp = await page.context().newCDPSession(page);
  const { width, height } = page.viewportSize();
  const x = Math.floor(width / 2),
    y = Math.floor(height * 0.56);
  const touch = (type, ...xs) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ id, x, y })) });
  const camera = () =>
    page.evaluate(
      ([x, y]) => {
        const r = window.netstead.renderer,
          p = r.groundAt(x, y);
        return { height: r.viewH, x: p.x, z: p.z };
      },
      [x, y],
    );
  const start = await camera();
  await touch('touchStart', x - 40, x + 40);
  await touch('touchMove', x - 62, x + 62);
  await touch('touchEnd');
  const zoom = await camera();
  assert(zoom.height < start.height, 'Pinch failed to zoom');
  assert(Math.hypot(zoom.x - start.x, zoom.z - start.z) < 0.01, 'Pinch moved the midpoint');
  await touch('touchStart', x);
  await touch('touchMove', x + 38);
  await touch('touchCancel');
  const moved = await camera();
  assert(Math.abs(moved.x - zoom.x) > 0.05, 'Touch pan did not move the camera');
  await touch('touchStart', x);
  await touch('touchMove', x - 38);
  await touch('touchEnd');
  assert(Math.abs((await camera()).x - zoom.x) < 0.01, 'A cancelled touch left a pointer behind');
  await cdp.detach();
}
