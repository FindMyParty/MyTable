// File driver (see persistence/worldFolder.js) over a JSZip archive.

const COMPRESSED = /\.(png|jpe?g|gif|webp|avif|zip|pdf|mp3|ogg|mp4|webm)$/i;

export function createZipDriver(zip) {
  const file = (path) => zip.file(path);
  return {
    readText: async (path) => (file(path) ? file(path).async('string') : null),
    readBytes: async (path) => (file(path) ? file(path).async('uint8array') : null),
    write: async (path, data) => {
      // Recompressing images costs time and gains nothing.
      zip.file(path, data, { createFolders: false, compression: COMPRESSED.test(path) ? 'STORE' : 'DEFLATE' });
    },
    list: async (dir) => {
      const prefix = dir ? `${dir}/` : '';
      const names = new Map();
      for (const path of Object.keys(zip.files)) {
        if (!path.startsWith(prefix) || path === prefix) continue;
        const [name, ...rest] = path.slice(prefix.length).split('/');
        names.set(name, names.get(name) || rest.length > 0);
      }
      return [...names].map(([name, isDirectory]) => ({ name, isDirectory }));
    },
    remove: async (path) => { zip.remove(path); },
  };
}
