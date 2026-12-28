// ---------------------------------------------------------------------------
// Renderer-side wrapper around the storage bridge exposed by
// electron/preload.js. Mirrors fsStorage.js's read/write/delete shape but
// talks to Node fs (via IPC to the main process) instead of the browser's
// File System Access API — used only inside the packaged Electron build,
// where persistence is automatic (fixed folder, no picker, no permission).
// ---------------------------------------------------------------------------

export function isElectron() {
  return typeof window !== 'undefined' && !!window.mytable?.isElectron;
}

export function readAllFromElectron() {
  return window.mytable.storage.readAll();
}

export function writeAllToElectron(state) {
  // `state` is zustand's raw store state, which includes every action
  // function (no `partialize` configured) — harmless for JSON.stringify-based
  // backends (localStorage, fsStorage.js), which silently drop functions,
  // but Electron's IPC uses structured clone, which throws on them
  // ("An object could not be cloned."). Round-tripping through JSON here
  // strips functions the same way the other backends do.
  return window.mytable.storage.writeAll(JSON.parse(JSON.stringify(state)));
}

export function deleteWorldFromElectron(worldId) {
  return window.mytable.storage.deleteWorld(worldId);
}
