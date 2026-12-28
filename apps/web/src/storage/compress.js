// Shrinks images before upload. Maps exported from drawing tools are often
// 10–40 MB PNGs; as WebP they look the same at a fraction of the size.

const QUALITY = 0.85;
const MAX_SIDE = { portrait: [512], map: [6000, 4096] }; // second try for devices with small canvases
const RASTER = /^image\/(png|jpe?g|webp|bmp|avif)$/;

export const isCompressible = (blob, kind) => kind in MAX_SIDE && RASTER.test(blob.type);

async function encode(bitmap, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  // Browsers that can't write WebP silently answer with a PNG.
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', QUALITY));
  canvas.width = 0; // frees the memory right away on iOS
  return blob;
}

export async function compressImage(blob, kind) {
  if (!isCompressible(blob, kind)) return blob;
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw new Error('A imagem está corrompida ou em um formato que o navegador não abre.');
  }
  try {
    for (const max of MAX_SIDE[kind]) {
      const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const out = await encode(bitmap, Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
      if (out && out.size > 0 && (out.size < blob.size)) return out;
      if (out && scale === 1) break; // already as good as it gets
    }
    return blob;
  } finally {
    bitmap.close();
  }
}
