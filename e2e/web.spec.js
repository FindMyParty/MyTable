import { test, expect } from '@playwright/test';
import {
  PASSWORD, createWorld, fixture, importZip, linkFromEmail, nextSave, signIn, signUp, tab, watchConsole,
} from './web-helpers.js';

test('account: sign up, sign out, wrong password, recovery', async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole('button', { name: /Conta/ }).click();
  await page.getByRole('button', { name: /Sair/ }).click();
  await signIn(page, email, 'errada-errada');
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');

  await page.getByRole('button', { name: 'Esqueci a senha' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByRole('button', { name: 'Enviar link' }).click();
  await expect(page.getByText('Verifique seu e-mail')).toBeVisible();
  await page.goto(await linkFromEmail(email, 1));
  await page.getByLabel(/Nova senha/).fill('outra-senha-boa');
  await page.getByRole('button', { name: 'Salvar senha' }).click();
  await expect(page.getByText('Bem-vindo ao MyTable')).toBeVisible();
});

test('a map is compressed, survives reload and is downloaded once per device', async ({ page, browser }) => {
  const problems = watchConsole(page);
  const email = await signUp(page);
  await createWorld(page, 'Eberron');

  // A noisy PNG, far heavier than what should end up being stored.
  const png = Buffer.from(await page.evaluate(async () => {
    const c = Object.assign(document.createElement('canvas'), { width: 1000, height: 600 });
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(1000, 600);
    for (let i = 0; i < img.data.length; i++) img.data[i] = i % 4 === 3 ? 255 : (i / 97 + Math.random() * 40) % 255;
    ctx.putImageData(img, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  }));
  const uploads = [];
  page.on('request', (r) => { if (r.method() === 'PUT') uploads.push(r.postDataBuffer()?.length ?? 0); });
  const saved = nextSave(page);
  await page.locator('input[type=file][accept="image/*"]').first().setInputFiles({ name: 'mapa.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('.map-image')).toBeVisible();
  await saved;
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).toBeLessThan(png.length / 2);

  const downloads = [];
  page.on('request', (r) => { if (r.method() === 'GET' && r.url().includes('mytable-assets')) downloads.push(r.url()); });
  await page.reload();
  await expect(page.locator('.map-image')).toBeVisible();
  expect(downloads).toEqual([]);

  const other = await (await browser.newContext()).newPage();
  await signIn(other, email);
  await expect(other.locator('.map-image')).toBeVisible();
  expect(problems).toEqual([]);
});

test('imports a Portable world and exports it back', async ({ page }) => {
  const problems = watchConsole(page);
  await signUp(page);
  await importZip(page, fixture('v1-export.zip'));
  await expect(page.locator('.world-selector')).toContainText('Aldória');
  await expect(page.locator('.save-status')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await page.reload();
  await tab(page, 'NPCs');
  await expect(page.getByText('Brom').first()).toBeVisible();
  await expect.poll(() => page.locator('.portrait img').first().evaluate((e) => e.naturalWidth)).toBeGreaterThan(0);

  await page.getByTitle('Opções do mundo').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exportar Mundo/ }).click()]);
  expect(download.suggestedFilename()).toBe('mytable-aldoria.zip');
  await importZip(page, await download.path());
  await expect(page.locator('.world-selector')).toContainText('Aldória (importado)');
  await tab(page, 'Notas');
  await page.getByText('Sessão 1').first().click();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.locator('.attachment-link[title="regras.pdf"]').click()]);
  expect(pdf.suggestedFilename()).toBe('regras.pdf');
  expect(problems).toEqual([]);
});

test('a second device sees changes when it comes back to the tab', async ({ page, browser }) => {
  const email = await signUp(page);
  await importZip(page, fixture('v1-export.zip'));
  await nextSave(page);
  const other = await (await browser.newContext()).newPage();
  await signIn(other, email);
  await tab(other, 'Combates');
  await other.getByText('Emboscada').first().click();
  const notes = other.getByPlaceholder('Notas do encontro...');
  await expect(notes).toHaveValue('');

  await tab(page, 'Combates');
  await page.getByText('Emboscada').first().click();
  const saved = nextSave(page);
  await page.getByPlaceholder('Notas do encontro...').fill('Orcs fugiram');
  const body = (await saved).request().postDataJSON();
  expect(body.p.upserts).toHaveLength(1);

  await other.waitForTimeout(10500);
  await other.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(notes).toHaveValue('Orcs fugiram');
});

test('keeps edits through a connection loss', async ({ page, context }) => {
  await signUp(page);
  await createWorld(page, 'Barovia');
  await nextSave(page);
  await context.setOffline(true);
  await createWorld(page, 'Faerûn');
  await expect(page.getByText('⚠ Não salvo')).toBeVisible();
  const saved = nextSave(page);
  await context.setOffline(false);
  await saved;
  await expect(page.getByText('⚠ Não salvo')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.world-selector')).toContainText('Faerûn');
});

test('deleting the account ends everything', async ({ page }) => {
  const email = await signUp(page);
  await createWorld(page, 'Efêmero');
  await nextSave(page);
  await page.getByRole('button', { name: /Conta/ }).click();
  await expect(page.getByText(/Arquivos: 0 MB de 500 MB/)).toBeVisible();
  await page.getByRole('button', { name: /Excluir conta/ }).click();
  await page.getByLabel(/Digite EXCLUIR/).fill('EXCLUIR');
  await page.getByRole('button', { name: 'Excluir minha conta' }).click();
  await expect(page.getByRole('heading', { name: 'Entrar' })).toBeVisible();
  await signIn(page, email, PASSWORD);
  await expect(page.getByRole('alert')).toHaveText('E-mail ou senha incorretos.');
});
