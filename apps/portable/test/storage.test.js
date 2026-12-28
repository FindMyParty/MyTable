import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createStorageBackend } from '../electron/storage.js';

const FIXTURES = path.resolve(__dirname, '../../../packages/core/test/fixtures');
const FOLDER = path.join(FIXTURES, 'v0.5.0-folder');

async function snapshot(dir, base = dir) {
  const out = {};
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) Object.assign(out, await snapshot(full, base));
    else out[path.relative(base, full).replaceAll('\\', '/')] = (await fs.readFile(full)).toString('base64');
  }
  return out;
}

describe('0.5.0 data folder compatibility', () => {
  let tmp;
  let state;
  beforeEach(async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'mytable-'));
    state = JSON.parse(await fs.readFile(path.join(FIXTURES, 'state.json'), 'utf-8'));
  });
  afterEach(() => fs.rm(tmp, { recursive: true, force: true }));

  it('writes exactly the files 0.5.0 wrote', async () => {
    await createStorageBackend(tmp).writeAll(state);
    expect(await snapshot(tmp)).toEqual(await snapshot(FOLDER));
  });

  it('reads a folder written by 0.5.0', async () => {
    const { state: loaded } = await createStorageBackend(FOLDER).readAll();
    expect(loaded.worlds).toEqual(state.worlds);
    expect(loaded.regions).toEqual(state.regions);
    expect(loaded.players).toEqual(state.players);
    expect(loaded.encounters).toEqual(state.encounters);
    expect(loaded.activeWorldId).toBe(state.activeWorldId);
  });
});
