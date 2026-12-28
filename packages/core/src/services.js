import { create } from 'zustand';
import { createPersistence } from './persistence/engine.js';
import { useStore } from './store.js';

// ---------------------------------------------------------------------------
// Where each app plugs its backend into the shared core. Call `configure`
// once, before rendering.
//
//   adapter — persistence backend (contract in persistence/engine.js)
//   assets  — binary files referenced by entities:
//     put(blob, kind) → ref        kind: 'map' | 'portrait' | 'attachment'
//     peekUrl(ref)    → url | null synchronous, when already available
//     getUrl(ref)     → url        usable as <img src>
//     getBlob(ref)    → Blob
//     codec           → how worldFolder.js turns references into files
//     limits          → { maxFileBytes, compressible(blob, kind) }, optional
// ---------------------------------------------------------------------------

// status: 'idle' | 'loading' | 'saving' | 'saved' | 'error'
export const useSaveStatus = create(() => ({ status: 'idle', error: null, loadingWorldId: null }));

// One-off message for the user, shown as a dialog by Layout.
export const useNotice = create(() => ({ message: '' }));
export const notify = (message) => useNotice.setState({ message });

let assets = null;
let persistence = null;

export function configure({ adapter, assets: assetBackend, saveDelay }) {
  persistence?.stop();
  assets = assetBackend;
  persistence = createPersistence({
    store: useStore,
    adapter,
    delay: saveDelay,
    onStatus: (patch) => useSaveStatus.setState(patch),
  });
  return persistence;
}

// For read-only pages, which have files to show but nothing to save.
export const configureAssets = (assetBackend) => { assets = assetBackend; };

export function getAssets() {
  if (!assets) throw new Error('configure() must run before the app renders.');
  return assets;
}

export const getPersistence = () => persistence;
