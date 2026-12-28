import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolvePaths } from '../electron/paths.js';

const base = { env: {}, appData: '/appdata', documents: '/docs', execPath: '/tmp/x/app/MyTable.exe' };
const p = (...parts) => path.join(...parts);

describe('data location', () => {
  it('installed: Documents, with the 0.5.0 profile', () => {
    expect(resolvePaths(base)).toEqual({ data: p('/docs/MyTable'), profile: p('/appdata/mytable'), session: null, portable: false });
  });

  it('no-install: everything next to the .exe, caches in its temporary folder', () => {
    expect(resolvePaths({ ...base, env: { PORTABLE_EXECUTABLE_DIR: p('/usb/rpg') } })).toEqual({
      data: p('/usb/rpg/MyTable'), profile: p('/usb/rpg/MyTable/.app'), session: p('/tmp/x/app/session'), portable: true,
    });
  });

  it.runIf(process.platform === 'win32')('no-install at the root of a drive', () => {
    expect(resolvePaths({ ...base, env: { PORTABLE_EXECUTABLE_DIR: 'E:' } }).data).toBe('E:\\MyTable');
  });
});
