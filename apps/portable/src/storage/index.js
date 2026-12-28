import { configure, createFolderAdapter, inlineAssets, useStore } from '@mytable/core';
import {
  createFsaDriver, getPermissionState, isFsSupported, loadHandle, requestPermission, saveHandle,
} from './fsaDriver.js';
import { isWorldKey, localStorageAdapter } from './localStorageAdapter.js';

// ---------------------------------------------------------------------------
// Picks where MyTable Portable keeps its data:
//   desktop app → fixed folder (Documents\MyTable), nothing to ask
//   browser     → the connected folder, or localStorage without one
// The choice is made once per session. A save that fails is retried and shown
// to the user — it never silently lands somewhere else.
// ---------------------------------------------------------------------------

export const isElectron = () => !!window.mytable?.isElectron;

let persistence = null;

async function startWith(adapter) {
  persistence = configure({ adapter, assets: inlineAssets, saveDelay: 300 });
  await persistence.start();
}

export async function startElectron() {
  await startWith(createFolderAdapter(window.mytable.files));
}

// 'unsupported' | 'disconnected' | 'needs-permission' | 'connected'
export async function getFolderStatus() {
  if (!isFsSupported()) return 'unsupported';
  const handle = await loadHandle();
  if (!handle) return 'disconnected';
  return (await getPermissionState(handle)) === 'granted' ? 'connected' : 'needs-permission';
}

export const startWithoutFolder = () => startWith(localStorageAdapter);

export const startFromSavedFolder = async () => startWith(createFolderAdapter(createFsaDriver(await loadHandle())));

async function assertPermission(handle) {
  if ((await requestPermission(handle)) !== 'granted') throw new Error('Permissão de acesso à pasta negada.');
}

// Must be called directly from a click handler: the picker and the permission
// request both require live user activation.
export async function connectFolder() {
  const handle = await window.showDirectoryPicker({ id: 'mytable-storage' });
  await assertPermission(handle);
  const driver = createFsaDriver(handle);

  // An empty folder receives what is in this browser; one that already has
  // worlds takes precedence and is loaded as is.
  const isEmpty = (await driver.list('worlds')).length === 0;
  if (isEmpty) {
    if (!persistence) await startWithoutFolder();
    await persistence.flush();
    const seed = configure({ adapter: createFolderAdapter(driver), assets: inlineAssets });
    if (useStore.getState().worlds.length && !(await seed.saveAll())) {
      await startWithoutFolder(); // back to where the data still is
      throw new Error('Não foi possível gravar os mundos na pasta escolhida.');
    }
  }
  await saveHandle(handle);
  await startWith(createFolderAdapter(driver));
}

// Also click-only, for the same reason.
export async function reconnectFolder() {
  await assertPermission(await loadHandle());
  await startFromSavedFolder();
}

export async function pickFolderDriver() {
  return createFsaDriver(await window.showDirectoryPicker());
}

export { isFsSupported };

if (isElectron()) {
  window.mytable.onBeforeClose(() => persistence?.flush() ?? true);
} else {
  // Keep other tabs of the localStorage mode current, or a stale one would
  // overwrite newer data on its next save.
  window.addEventListener('storage', (e) => {
    if (isWorldKey(e.key) && persistence && !persistence.hasPendingChanges()) persistence.load();
  });
  window.addEventListener('beforeunload', (e) => {
    if (persistence?.hasPendingChanges()) { persistence.flush(); e.preventDefault(); }
  });
}
