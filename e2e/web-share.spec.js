import { test, expect } from '@playwright/test';
import { fixture, importZip, signUp, tab, watchConsole } from './web-helpers.js';

const openShare = async (page) => {
  await page.locator('.world-selector button').first().click();
  await page.getByRole('button', { name: 'Link para jogadores' }).click();
  await expect(page.getByRole('button', { name: /(Publicar|Atualizar) link/ })).toBeVisible();
};

test('player link: publish, open without login, update and revoke', async ({ page, browser }) => {
  const problems = watchConsole(page);
  await signUp(page);
  await importZip(page, fixture('v1-export.zip'));
  await expect(page.locator('.world-selector')).toContainText('Aldória');

  await openShare(page);
  await expect(page.getByRole('button', { name: 'Publicar link' })).toBeDisabled(); // nothing chosen yet
  for (const [group, name] of [['Locais', 'Porto'], ['NPCs', 'Brom'], ['Notas', 'Sessão 1']]) {
    await page.getByRole('group', { name: group }).getByLabel(name).check();
  }
  await page.getByRole('group', { name: 'Mapas' }).getByRole('button', { name: 'Todos' }).click();
  await page.getByRole('button', { name: 'Ver prévia' }).click();
  await expect(page.locator('.share-preview .map-image')).toBeVisible();
  await page.getByRole('button', { name: 'Fechar prévia' }).click();
  await page.getByRole('button', { name: 'Publicar link' }).click();
  await expect(page.getByRole('status')).toContainText('já veem esta versão');
  const link = await page.getByLabel('Endereço do link').inputValue();

  // A player on a phone, with no account.
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const player = await context.newPage();
  const playerProblems = watchConsole(player);
  const bodies = [];
  player.on('response', async (r) => {
    if (/get_share|functions/.test(r.url())) bodies.push(await r.text().catch(() => ''));
  });
  await player.goto(link);
  await expect(player.locator('.map-image')).toBeVisible();
  await expect.poll(() => player.locator('.map-image').evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
  await expect(player.getByTitle('PJs')).toHaveCount(0);
  await tab(player, 'NPCs');
  await player.getByRole('button', { name: /Brom/ }).tap();
  await expect(player.locator('.detail-title')).toHaveText('Brom');
  await player.getByRole('button', { name: '← Voltar' }).tap();
  await tab(player, 'Notas');
  await player.getByRole('button', { name: /Sessão 1/ }).tap();
  await expect(player.getByText('Chegada a Porto')).toBeVisible();
  expect(bodies.join()).toContain('Porto');
  expect(bodies.join()).not.toMatch(/segredo do mestre|isVillain|aliado|Javali|Lia|Aurel/);
  expect(playerProblems).toEqual([]);

  // Changes reach the players only when the GM says so.
  await page.getByRole('checkbox', { name: 'Lia' }).check();
  await expect(page.getByRole('status')).toContainText('ainda não veem');
  await player.reload();
  await expect(player.getByTitle('Notas')).toBeVisible();
  await expect(player.getByTitle('Heróis')).toHaveCount(0);
  await page.getByRole('button', { name: 'Atualizar link' }).click();
  await expect(page.getByRole('status')).toContainText('já veem esta versão');
  await player.reload();
  await expect(player.getByTitle('Heróis')).toBeVisible();

  // The choice is remembered on another visit.
  await page.reload();
  await openShare(page);
  await expect(page.getByRole('checkbox', { name: 'Brom' })).toBeChecked();
  await expect(page.getByRole('status')).toContainText('já veem esta versão');

  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: 'Desativar link' }).click();
  await expect(page.getByRole('button', { name: 'Publicar link' })).toBeVisible();
  await player.reload();
  await expect(player.getByText('Este link não está mais disponível')).toBeVisible();
  await context.close();
  expect(problems).toEqual([]);
});
