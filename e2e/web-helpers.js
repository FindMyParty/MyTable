import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const MAILPIT = 'http://127.0.0.1:54324';
export const PASSWORD = 'senha-de-teste';
export const newEmail = () => `e2e-${randomUUID()}@test.local`;
export const fixture = (name) => path.resolve(import.meta.dirname, '../packages/core/test/fixtures', name);

export async function linkFromEmail(to, subjectIndex = 0) {
  let id;
  await expect.poll(async () => {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
    const { messages } = await res.json();
    id = messages[0]?.ID;
    return messages.length;
  }, { timeout: 15000 }).toBeGreaterThan(subjectIndex);
  const mail = await (await fetch(`${MAILPIT}/api/v1/message/${id}`)).json();
  return /href="([^"]+verify[^"]+)"/.exec(mail.HTML)[1].replaceAll('&amp;', '&');
}

export async function signUp(page, email = newEmail()) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel(/^Senha/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByText('Verifique seu e-mail')).toBeVisible();
  await page.goto(await linkFromEmail(email));
  await expect(page.getByText('Bem-vindo ao MyTable')).toBeVisible();
  return email;
}

export async function signIn(page, email, password = PASSWORD) {
  await page.goto('/');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function createWorld(page, name) {
  await page.getByRole('button', { name: /Novo Mundo/ }).click();
  await page.getByPlaceholder('Ex: Terra do Meio, Golarion…').fill(name);
  await page.getByRole('button', { name: 'Criar Mundo' }).click();
  await expect(page.locator('.world-selector')).toContainText(name);
}

export const tab = (page, title) => page.locator(`.nav-btn[title="${title}"]`).click();

export async function importZip(page, file) {
  await page.locator('input[type=file][accept=".zip"]').setInputFiles(file);
}

// Resolves once the next changeset reached the database.
export const nextSave = (page) => page.waitForResponse((r) => r.url().includes('/rpc/save_changes') && r.ok());

// Fails the test on anything the browser complains about (CSP included).
export function watchConsole(page, ignore = /net::ERR|Failed to load resource/) {
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error' && !ignore.test(m.text())) problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(String(e)));
  return problems;
}
