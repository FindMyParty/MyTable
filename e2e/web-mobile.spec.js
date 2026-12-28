import { test, expect } from '@playwright/test';
import { fixture, importZip, signUp, tab, createWorld, watchConsole } from './web-helpers.js';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

const noSidewaysScroll = async (page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
};

test('phone: one panel at a time, with a way back', async ({ page }) => {
  const problems = watchConsole(page);
  await signUp(page);
  await importZip(page, fixture('v1-export.zip'));
  await expect(page.locator('.world-selector')).toContainText('Aldória');
  for (const [title, item] of [['NPCs', 'Brom'], ['PJs', 'Lia'], ['Notas', 'Sessão 1']]) {
    await tab(page, title);
    await page.locator('.panel-list').getByText(item).first().tap();
    await expect(page.locator('.panel-list')).toBeHidden();
    expect(problems).toEqual([]);
    await noSidewaysScroll(page);
    await page.getByRole('button', { name: '← Voltar' }).tap();
    await expect(page.locator('.panel-list')).toBeVisible();
  }
  await tab(page, 'Locais');
  await page.getByRole('button', { name: '🗺️ Mapa', exact: true }).tap();
  await expect(page.locator('.map-container')).toBeVisible();
  await page.getByRole('button', { name: '← Voltar' }).tap();
  await tab(page, 'Combates');
  await page.getByText('Emboscada').first().tap();
  await expect(page.getByRole('button', { name: /Próximo turno/ })).toBeInViewport();
  await noSidewaysScroll(page);
});

test('phone: map drags with one finger and zooms with two', async ({ page }) => {
  await signUp(page);
  await createWorld(page, 'Toque');
  const png = Buffer.from(await page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 800, height: 800 });
    c.getContext('2d').fillRect(0, 0, 800, 800);
    return [...new Uint8Array(await (await new Promise((r) => c.toBlob(r))).arrayBuffer())];
  }));
  await page.locator('input[type=file][accept="image/*"]').first().setInputFiles({ name: 'm.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.map-image')).toBeVisible();
  await page.waitForTimeout(300);

  const view = () => page.locator('.map-content').evaluate((el) => {
    const m = new DOMMatrix(getComputedStyle(el).transform);
    return { x: m.e, y: m.f, zoom: m.a };
  });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });

  const start = await view();
  await touch('touchStart', [150, 200]);
  for (let i = 1; i <= 5; i++) await touch('touchMove', [150 + i * 10, 200 + i * 6]);
  await touch('touchEnd');
  const dragged = await view();
  expect(dragged.zoom).toBeCloseTo(start.zoom);
  expect(dragged.x - start.x).toBeGreaterThan(35);

  await touch('touchStart', [170, 300], [210, 300]);
  for (let i = 1; i <= 5; i++) await touch('touchMove', [170 - i * 8, 300], [210 + i * 8, 300]);
  await touch('touchEnd');
  const pinched = await view();
  expect(pinched.zoom / dragged.zoom).toBeGreaterThan(2);
  // The point between the fingers stays put.
  const under = (v) => (190 - v.x) / v.zoom;
  expect(Math.abs(under(pinched) - under(dragged))).toBeLessThan(15);

  // A tap still places a pin.
  await page.locator('.map-ctrl-btn', { hasText: '📍' }).tap();
  await page.touchscreen.tap(200, 300);
  await expect(page.locator('.modal-box')).toBeVisible();
  await noSidewaysScroll(page);
});
