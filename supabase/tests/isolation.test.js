import { beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { admin, anon, newUser, worldWith } from './helpers.js';

const TABLES = ['worlds', 'entities', 'user_settings', 'assets', 'shares'];

describe('isolation between users', () => {
  let ana; let bia; let world; let token; let file;

  beforeAll(async () => {
    [ana, bia] = await Promise.all([newUser(), newUser()]);
    world = worldWith('Segredo da Ana');
    await ana.save(world.changes);
    file = await ana.upload(world.worldId, Buffer.from(randomUUID()));
    expect(file.status).toBe(200);
    const { data, error } = await ana.db.from('shares')
      .insert({ world_id: world.worldId, payload: { title: 'x' }, asset_names: [], selection: { secret: 1 } }).select('token').single();
    if (error) throw error;
    token = data.token;
  });

  it.each(TABLES)('%s: the owner reads it, others and visitors do not', async (table) => {
    expect((await ana.db.from(table).select('*')).data.length).toBeGreaterThan(0);
    expect((await bia.db.from(table).select('*')).data).toEqual([]);
    const visitor = await anon().from(table).select('*');
    expect(visitor.data).toBeNull();
    expect(visitor.error).toBeTruthy();
  });

  it('others cannot change or delete anything', async () => {
    await bia.db.from('worlds').update({ data: { hacked: true } }).eq('id', world.worldId);
    await bia.db.from('entities').delete().eq('world_id', world.worldId);
    await bia.db.from('worlds').delete().eq('id', world.worldId);
    await bia.db.from('shares').delete().eq('token', token);
    await bia.save({ deletedWorldIds: [world.worldId], deletes: [{ id: world.npcId, worldId: world.worldId }] });
    const { data: worlds } = await ana.db.from('worlds').select('data');
    const { data: entities } = await ana.db.from('entities').select('data');
    expect(worlds[0].data.name).toBe('Segredo da Ana');
    expect(entities).toHaveLength(1);
    expect((await ana.db.from('shares').select('token')).data).toHaveLength(1);
  });

  it('others cannot take over a world or file records under it', async () => {
    await expect(bia.save({ worlds: [{ id: world.worldId, name: 'meu' }] })).rejects.toBeTruthy();
    const out = await bia.save({ upserts: [{ type: 'npcs', entity: { id: randomUUID(), worldId: world.worldId, name: 'intruso' } }] });
    expect(out.missingWorldIds).toEqual([world.worldId]);
    for (const row of [
      { world_id: world.worldId, id: 'x', type: 'npcs', data: {} },
      { world_id: world.worldId, id: 'x', type: 'npcs', data: {}, owner_id: ana.id },
    ]) expect((await bia.db.from('entities').insert(row)).error).toBeTruthy();
    expect((await bia.db.from('worlds').insert({ id: randomUUID(), data: {}, owner_id: ana.id })).error).toBeTruthy();
    expect((await bia.db.from('shares').insert({ world_id: world.worldId, payload: {} })).error).toBeTruthy();
    expect((await admin.from('entities').select('id').eq('world_id', world.worldId)).data).toHaveLength(1);
  });

  it('files: others get no working URL, and nobody writes the records directly', async () => {
    const mine = await ana.assets({ op: 'urls', worldId: world.worldId, names: [file.name] });
    expect((await fetch(mine.urls[file.name])).status).toBe(200);
    const theirs = await bia.assets({ op: 'urls', worldId: world.worldId, names: [file.name] });
    expect((await fetch(theirs.urls[file.name])).status).toBe(404);
    expect((await bia.upload(world.worldId, Buffer.from('x'))).status).toBe(403);
    expect((await ana.assets({ op: 'urls', worldId: world.worldId, names: [file.name] }, {})).status).toBe(401);
    expect((await ana.db.from('assets').update({ size: 1 }).eq('name', file.name)).error).toBeTruthy();
    expect((await ana.db.from('assets').insert({ owner_id: ana.id, world_id: 'w', name: `${'a'.repeat(64)}.png`, size: 1, mime: 'a/b' })).error).toBeTruthy();
  });

  it('internal functions are not callable by users', async () => {
    const args = { p_owner: ana.id, p_world: 'w', p_name: 'n', p_size: 1, p_mime: 'm', p_user_quota: 1, p_total_quota: 1 };
    for (const client of [bia.db, anon()]) {
      expect((await client.rpc('reserve_asset', args)).error).toBeTruthy();
      expect((await client.rpc('unused_assets', { p_owner: ana.id })).error).toBeTruthy();
    }
    expect((await anon().rpc('save_changes', { p: {} })).error).toBeTruthy();
  });

  it('player link: exact token only, payload only, and only published files', async () => {
    const { data } = await anon().rpc('get_share', { p_token: token });
    expect(Object.keys(data).sort()).toEqual(['payload', 'updatedAt']);
    expect(JSON.stringify(data)).not.toContain('secret');
    expect((await anon().rpc('get_share', { p_token: randomUUID() })).data).toBeNull();

    expect((await bia.assets({ op: 'urls', share: token, names: [file.name] }, {})).urls).toEqual({});
    await ana.db.from('shares').update({ asset_names: [file.name] }).eq('token', token);
    const open = await bia.assets({ op: 'urls', share: token, names: [file.name] }, {});
    expect((await fetch(open.urls[file.name])).status).toBe(200);
    await ana.db.from('shares').delete().eq('token', token);
    expect((await bia.assets({ op: 'urls', share: token, names: [file.name] }, {})).status).toBe(404);
  });
});
