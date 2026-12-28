import { configure, emptyEntities, getAssets, notify, useStore } from '@mytable/core';
import { callFunction } from '../supabase.js';
import { createCloudAdapter } from './adapter.js';
import { cacheNameFor, createCloudAssets } from './assets.js';

const SYNC_INTERVAL_MS = 10000;
let persistence = null;
let cleanup = null;

export async function openAccount(userId) {
  closeAccount();
  const api = (body) => callFunction('assets', body);
  const current = configure({
    adapter: createCloudAdapter({
      api,
      onMissingWorlds: () => {
        notify('Este mundo foi excluído em outro aparelho.');
        setTimeout(() => current.sync());
      },
    }),
    assets: createCloudAssets({ api, scope: userId, getWorldId: () => useStore.getState().activeWorldId }),
    saveDelay: 800,
  });
  persistence = current;

  let lastSync = Date.now();
  const onVisible = () => {
    if (document.visibilityState === 'hidden') { current.flush(); return; }
    if (Date.now() - lastSync < SYNC_INTERVAL_MS) return;
    lastSync = Date.now();
    current.sync();
  };
  const onOnline = () => current.flush();
  const onUnload = (e) => {
    if (!current.hasPendingChanges()) return;
    current.flush();
    e.preventDefault();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onVisible);
  window.addEventListener('online', onOnline);
  window.addEventListener('beforeunload', onUnload);
  cleanup = () => {
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onVisible);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('beforeunload', onUnload);
  };

  await current.start();
  // Housekeeping, well after the app is usable.
  setTimeout(() => { if (persistence === current) api({ op: 'sweep' }).catch(() => {}); }, 30000);
}

export const saveNow = () => persistence?.flush() ?? Promise.resolve(true);

// Drops the account from memory, so the next person on this device sees nothing.
export function closeAccount() {
  if (!persistence) return;
  cleanup();
  persistence.stop();
  persistence = null;
  useStore.setState({ ...emptyEntities(), worlds: [], activeWorldId: null, activeTab: 'map' });
}

export async function forgetDevice(userId) {
  await (persistence ? getAssets().clear() : globalThis.caches?.delete(cacheNameFor(userId)));
}

export const getUsage = () => callFunction('assets', { op: 'usage' });
export const deleteAccount = () => callFunction('delete-account', { confirm: true });
