import { test, expect } from '@playwright/test';
import path from 'node:path';

const URL = 'http://localhost:5173';
const png = path.resolve(import.meta.dirname, '../packages/core/test/fixtures/v0.5.0-folder/worlds/1700000000000-aaaaaaa/images/world.png');

async function createWorld(page, name) {
  await page.getByRole('button', { name: '+ Novo Mundo' }).click();
  await page.getByPlaceholder('Ex: Terra do Meio, Golarion…').fill(name);
  await page.getByRole('button', { name: 'Criar Mundo' }).click();
  await expect(page.locator('.world-selector')).toContainText(name);
}

test('keeps worlds in the browser when no folder is used', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('button', { name: /Continuar sem pasta/ }).click();
  await createWorld(page, 'Eberron');
  await page.locator('input[type=file][accept="image/*"]').first().setInputFiles(png);
  await expect(page.locator('.map-image')).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('mytable-meta')?.includes('data:image'))).toBe(true);
  await page.reload();
  await expect(page.locator('.world-selector')).toContainText('Eberron');
  await expect(page.locator('.map-image')).toBeVisible();
});

test('moves browser worlds into a newly connected folder', async ({ page }) => {
  // The origin-private file system stands in for a folder picked by the user.
  await page.addInitScript(() => {
    window.showDirectoryPicker = () => navigator.storage.getDirectory();
    FileSystemHandle.prototype.queryPermission = async () => 'granted';
    FileSystemHandle.prototype.requestPermission = async () => 'granted';
  });
  await page.goto(URL);
  await page.getByRole('button', { name: /Continuar sem pasta/ }).click();
  await createWorld(page, 'Faerûn');
  await page.getByRole('button', { name: /Conectar pasta/ }).click();
  await expect(page.getByText('📁 Pasta conectada')).toBeVisible();
  await createWorld(page, 'Barovia');
  const folders = () => page.evaluate(async () => {
    const worlds = await (await navigator.storage.getDirectory()).getDirectoryHandle('worlds');
    let n = 0; for await (const _ of worlds.keys()) n++; return n;
  });
  await expect.poll(folders).toBe(2);
  await page.reload();
  await expect(page.locator('.world-selector')).toContainText('Barovia');
  await expect(page.locator('.world-selector')).toContainText('Faerûn');
});
