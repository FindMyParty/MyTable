import { bytesToDataUrl, dataUrlToBytes } from './dataUrl.js';
import { dataUrlCodec } from '../persistence/worldFolder.js';

// ---------------------------------------------------------------------------
// Asset backend for MyTable Portable: the reference stored in the entity IS
// the file, as a base64 data URL. See services.js for the contract.
// ---------------------------------------------------------------------------
export const inlineAssets = {
  codec: dataUrlCodec,
  put: async (blob) => bytesToDataUrl(new Uint8Array(await blob.arrayBuffer()), blob.type || 'application/octet-stream'),
  peekUrl: (ref) => ref,
  getUrl: async (ref) => ref,
  getBlob: async (ref) => {
    const parsed = dataUrlToBytes(ref);
    if (!parsed) throw new Error('Arquivo inválido.');
    return new Blob([parsed.bytes], { type: parsed.mime });
  },
};
