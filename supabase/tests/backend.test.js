import { describe, expect, it } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { admin, newUser, worldWith } from './helpers.js';

const reserve = (owner, extra = {}) => admin.rpc('reserve_asset', {
  p_owner: owner, p_world: 'w', p_name: `${randomBytes(32).toString('hex')}.png`, p_size: 60, p_mime: 'image/png',
  p_user_quota: 100, p_total_quota: 1e15, ...extra,
}).then((r) => { if (r.error) throw r.error; return r.data; });

describe.concurrent('saving', () => {
  it('creates, updates and deletes in one call, and stamps match what is read back', async () => {
    const user = await newUser();
    const w = worldWith();
    const { savedAt } = await user.save(w.changes);
    const { data } = await user.db.from('entities').select('id, updated_at');
    expect(data).toEqual([{ id: w.npcId, updated_at: savedAt }]);

    await user.save({
      upserts: [{ type: 'notes', entity: { id: 'n1', worldId: w.worldId, title: 'nota' } }],
      deletes: [{ type: 'npcs', id: w.npcId, worldId: w.worldId }],
    });
    expect((await user.db.from('entities').select('id, type')).data).toEqual([{ id: 'n1', type: 'notes' }]);
    expect((await user.db.from('user_settings').select('active_tab').single()).data.active_tab).toBe('npcs');

    await user.save({ deletedWorldIds: [w.worldId] });
    expect((await user.db.from('entities').select('id')).data).toEqual([]);
  });

  it('is all or nothing', async () => {
    const user = await newUser();
    const w = worldWith();
    w.changes.upserts.push({ type: 'not-a-type', entity: { id: 'x', worldId: w.worldId } });
    await expect(user.save(w.changes)).rejects.toBeTruthy();
    expect((await user.db.from('worlds').select('id')).data).toEqual([]);
  });

  it('does not resurrect a world deleted on another device', async () => {
    const user = await newUser();
    const gone = randomUUID();
    const out = await user.save({ upserts: [{ type: 'npcs', entity: { id: 'a', worldId: gone } }] });
    expect(out.missingWorldIds).toEqual([gone]);
  });

  it('enforces the per-account world limit', async () => {
    const user = await newUser();
    const worlds = (n) => Array.from({ length: n }, () => ({ id: randomUUID(), name: 'w' }));
    await user.save({ worlds: worlds(100) });
    await expect(user.save({ worlds: worlds(1) })).rejects.toMatchObject({ message: expect.stringContaining('100 mundos') });
  });
});

describe.concurrent('files', () => {
  it('stores once, and refuses what is too big or not what was announced', async () => {
    const user = await newUser();
    const bytes = randomBytes(2000);
    expect(await user.upload('w', bytes)).toMatchObject({ put: 200, status: 200 });
    expect(await user.upload('w', bytes)).toMatchObject({ exists: true });

    expect(await user.upload('w', randomBytes(3000), { declaredSize: 10 })).toMatchObject({ status: 422, code: 'incomplete' });
    expect(await user.upload('w', randomBytes(10), { declaredSize: 11 * 1024 * 1024 })).toMatchObject({ status: 413, code: 'file_too_big' });
    expect((await user.db.from('assets').select('status')).data).toEqual([{ status: 'ready' }]);
    expect(await user.assets({ op: 'usage' })).toMatchObject({ used: 2000, quota: 500 * 1024 * 1024 });
  });

  it('rejects names that could escape the user folder', async () => {
    const user = await newUser();
    const base = { op: 'upload', size: 1, mime: 'image/png', worldId: 'w', name: `${'a'.repeat(64)}.png` };
    for (const bad of [{ name: '../x.png' }, { worldId: '../other' }, { worldId: '' }, { mime: 'x' }, { size: -1 }, { size: '1e3x' }]) {
      expect((await user.assets({ ...base, ...bad })).status, JSON.stringify(bad)).toBe(400);
    }
  });

  it('applies both quotas even to simultaneous uploads', async () => {
    const user = await newUser();
    const results = await Promise.all(Array.from({ length: 5 }, () => reserve(user.id)));
    expect(results.filter((r) => r === 'reserved')).toHaveLength(1);
    expect(results.filter((r) => r === 'user_quota')).toHaveLength(4);
    const other = await newUser();
    expect(await reserve(other.id, { p_total_quota: 60 })).toBe('total_quota');
  });

  it('sweeps only old files that nothing uses', async () => {
    const user = await newUser();
    const w = worldWith();
    await user.save(w.changes);
    const [used, shared, old, fresh] = await Promise.all([1, 2, 3, 4].map(() => user.upload(w.worldId, randomBytes(100))));
    await user.save({ upserts: [{ type: 'npcs', entity: { id: w.npcId, worldId: w.worldId, portrait: `asset:${w.worldId}/${used.name}` } }] });
    await user.db.from('shares').insert({ world_id: w.worldId, payload: {}, asset_names: [shared.name] });
    await admin.from('assets').update({ created_at: '2020-01-01' }).eq('owner_id', user.id).neq('name', fresh.name);
    expect(await user.assets({ op: 'sweep' })).toMatchObject({ removed: 1 });
    const { data } = await user.db.from('assets').select('name');
    expect(data.map((a) => a.name).sort()).toEqual([used.name, shared.name, fresh.name].sort());
    const { urls } = await user.assets({ op: 'urls', worldId: w.worldId, names: [old.name] });
    expect((await fetch(urls[old.name])).status).toBe(404);
  });

  it('deleting a world or the account removes its files', async () => {
    const user = await newUser();
    const [a, b] = [worldWith(), worldWith()];
    await user.save(a.changes); await user.save(b.changes);
    const fa = await user.upload(a.worldId, randomBytes(50));
    const fb = await user.upload(b.worldId, randomBytes(50));
    const urls = {
      ...(await user.assets({ op: 'urls', worldId: a.worldId, names: [fa.name] })).urls,
      ...(await user.assets({ op: 'urls', worldId: b.worldId, names: [fb.name] })).urls,
    };
    expect((await user.assets({ op: 'remove', worldId: a.worldId })).status).toBe(409);
    await user.save({ deletedWorldIds: [a.worldId] });
    expect((await user.assets({ op: 'remove', worldId: a.worldId })).status).toBe(200);
    expect((await fetch(urls[fa.name])).status).toBe(404);
    expect((await fetch(urls[fb.name])).status).toBe(200);

    expect((await user.deleteAccount({})).status).toBe(400);
    expect((await user.deleteAccount({ confirm: true })).status).toBe(200);
    expect((await fetch(urls[fb.name])).status).toBe(404);
    expect((await admin.from('worlds').select('id').eq('owner_id', user.id)).data).toEqual([]);
    expect((await user.assets({ op: 'sweep' })).status).toBe(401);
  });
});
