import path from 'node:path';

// ---------------------------------------------------------------------------
// Where the app keeps things:
//   data    — the worlds (what a user copies as a backup)
//   profile — Electron's own files, debug.log and the single-instance lock.
//             Each data folder needs its own: the lock is what stops two
//             windows from overwriting each other's changes.
//   session — browser caches; null leaves them in the profile
//
// Installed: Documents\MyTable, plus the 0.5.0 profile folder despite the new
// product name, so upgrades don't start over.
//
// No-install .exe: everything in a MyTable folder next to the file, so it can
// live on a USB stick. Caches stay in the temporary folder the .exe unpacks
// itself into and deletes on exit, leaving nothing behind on the computer.
//
// MYTABLE_DATA_DIR redirects everything to a throwaway folder for tests.
// ---------------------------------------------------------------------------
export function resolvePaths({ env, appData, documents, execPath }) {
  if (env.MYTABLE_DATA_DIR) {
    return { data: path.join(env.MYTABLE_DATA_DIR, 'data'), profile: path.join(env.MYTABLE_DATA_DIR, 'profile'), session: null, portable: false };
  }
  // Set by the no-install wrapper. At the root of a drive it is just "E:",
  // which without the separator would mean "current folder of E:".
  if (env.PORTABLE_EXECUTABLE_DIR) {
    const data = path.join(env.PORTABLE_EXECUTABLE_DIR + path.sep, 'MyTable');
    return { data, profile: path.join(data, '.app'), session: path.join(path.dirname(execPath), 'session'), portable: true };
  }
  return { data: path.join(documents, 'MyTable'), profile: path.join(appData, 'mytable'), session: null, portable: false };
}
