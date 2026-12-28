-- MyTable WEB schema.
--
-- Every row belongs to one user and row level security is the only thing
-- standing between users: the browser talks to these tables directly.

-- ── Tables ─────────────────────────────────────────────────────────────────

create table public.worlds (
  id         text primary key check (length(id) between 1 and 64),
  owner_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);
create index worlds_owner_idx on public.worlds (owner_id);

-- One row per NPC, note, location…, so an edit writes only what changed.
-- The composite key makes it impossible to file a row under someone else's world.
create table public.entities (
  world_id   text not null,
  id         text not null check (length(id) between 1 and 64),
  owner_id   uuid not null default auth.uid(),
  type       text not null check (type in (
    'regions', 'locations', 'players', 'npcs', 'encounters', 'notes', 'loreSections', 'loreEntries'
  )),
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1000000),
  updated_at timestamptz not null default now(),
  primary key (world_id, id),
  foreign key (world_id, owner_id) references public.worlds (id, owner_id) on delete cascade
);
create index entities_owner_idx on public.entities (owner_id);

create table public.user_settings (
  user_id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  active_world_id text,
  active_tab      text,
  updated_at      timestamptz not null default now()
);

-- Files kept in object storage under <owner_id>/<world_id>/<name>. Written
-- only by the `assets` function. No foreign key to worlds: during an import
-- the files are uploaded before the world is saved.
create table public.assets (
  owner_id   uuid not null references auth.users (id) on delete cascade,
  world_id   text not null check (length(world_id) between 1 and 64),
  name       text not null check (name ~ '^[0-9a-f]{64}\.[a-z0-9]{1,8}$'),
  size       bigint not null check (size > 0),
  mime       text not null,
  status     text not null default 'pending' check (status in ('pending', 'ready')),
  created_at timestamptz not null default now(),
  primary key (owner_id, world_id, name)
);

-- A published, read-only copy of what the GM chose to show the players.
create table public.shares (
  token       uuid primary key default gen_random_uuid(),
  world_id    text not null unique,
  owner_id    uuid not null default auth.uid(),
  payload     jsonb not null check (jsonb_typeof(payload) = 'object' and octet_length(payload::text) <= 3000000),
  asset_names text[] not null default '{}',
  selection   jsonb not null default '{}',
  updated_at  timestamptz not null default now(),
  foreign key (world_id, owner_id) references public.worlds (id, owner_id) on delete cascade
);
create index shares_owner_idx on public.shares (owner_id);

-- ── Timestamps and size limits ─────────────────────────────────────────────

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger touch before insert or update on public.worlds        for each row execute function public.touch_updated_at();
create trigger touch before insert or update on public.entities      for each row execute function public.touch_updated_at();
create trigger touch before insert or update on public.user_settings for each row execute function public.touch_updated_at();
create trigger touch before insert or update on public.shares        for each row execute function public.touch_updated_at();

create function public.limit_worlds() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.worlds
    where owner_id in (select owner_id from inserted)
    group by owner_id having count(*) > 100
  ) then
    raise exception 'Limite de 100 mundos por conta atingido.' using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger limit_worlds after insert on public.worlds
  referencing new table as inserted for each statement execute function public.limit_worlds();

create function public.limit_entities() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from public.entities
    where world_id in (select distinct world_id from inserted)
    group by world_id having count(*) > 10000
  ) then
    raise exception 'Limite de 10.000 registros por mundo atingido.' using errcode = 'P0001';
  end if;
  return null;
end $$;
create trigger limit_entities after insert on public.entities
  referencing new table as inserted for each statement execute function public.limit_entities();

-- ── Access rules ───────────────────────────────────────────────────────────

alter table public.worlds        enable row level security;
alter table public.entities      enable row level security;
alter table public.user_settings enable row level security;
alter table public.assets        enable row level security;
alter table public.shares        enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on public.worlds, public.entities, public.user_settings, public.shares to authenticated;
grant select on public.assets to authenticated;
grant all on public.worlds, public.entities, public.user_settings, public.assets, public.shares to service_role;

create policy own on public.worlds for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy own on public.entities for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy own on public.user_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own on public.shares for all to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy own_read on public.assets for select to authenticated
  using ((select auth.uid()) = owner_id);

-- ── Saving ─────────────────────────────────────────────────────────────────

-- Applies one changeset atomically, as the calling user (RLS applies).
--   { worlds: [data], deletedWorldIds: [id],
--     upserts: [{ type, entity }], deletes: [{ id, worldId }], settings }
-- Records of a world that no longer exists (deleted on another device) are
-- skipped and the world is reported in missingWorldIds.
create function public.save_changes(p jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  missing jsonb;
begin
  delete from public.worlds
  where id in (select jsonb_array_elements_text(coalesce(p -> 'deletedWorldIds', '[]')));

  insert into public.worlds (id, data)
  select w ->> 'id', w from jsonb_array_elements(coalesce(p -> 'worlds', '[]')) w
  on conflict (id) do update set data = excluded.data;

  delete from public.entities e
  using jsonb_array_elements(coalesce(p -> 'deletes', '[]')) d
  where e.world_id = d ->> 'worldId' and e.id = d ->> 'id';

  insert into public.entities (world_id, id, type, data)
  select u -> 'entity' ->> 'worldId', u -> 'entity' ->> 'id', u ->> 'type', u -> 'entity'
  from jsonb_array_elements(coalesce(p -> 'upserts', '[]')) u
  where exists (select 1 from public.worlds w where w.id = u -> 'entity' ->> 'worldId')
  on conflict (world_id, id) do update set type = excluded.type, data = excluded.data;

  if jsonb_typeof(p -> 'settings') = 'object' then
    insert into public.user_settings (active_world_id, active_tab)
    values (p -> 'settings' ->> 'activeWorldId', p -> 'settings' ->> 'activeTab')
    on conflict (user_id) do update
      set active_world_id = excluded.active_world_id, active_tab = excluded.active_tab;
  end if;

  select coalesce(jsonb_agg(distinct u -> 'entity' ->> 'worldId'), '[]') into missing
  from jsonb_array_elements(coalesce(p -> 'upserts', '[]')) u
  where not exists (select 1 from public.worlds w where w.id = u -> 'entity' ->> 'worldId');

  return jsonb_build_object('savedAt', to_jsonb(now()), 'missingWorldIds', missing);
end $$;

-- ── Player links ───────────────────────────────────────────────────────────

-- The only thing readable without an account, and only with the exact token.
create function public.get_share(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('payload', payload, 'updatedAt', updated_at)
  from public.shares where token = p_token;
$$;

-- ── Files ──────────────────────────────────────────────────────────────────

-- Books room for an upload. Serialized so parallel uploads can't slip past
-- the quotas. Returns 'reserved', 'exists' (already stored), 'user_quota',
-- 'total_quota' or 'forbidden'.
create function public.reserve_asset(
  p_owner uuid, p_world text, p_name text, p_size bigint, p_mime text, p_user_quota bigint, p_total_quota bigint
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  used_user  bigint;
  used_total bigint;
begin
  perform pg_advisory_xact_lock(hashtext('mytable.reserve_asset'));

  if exists (select 1 from public.worlds where id = p_world and owner_id <> p_owner) then
    return 'forbidden';
  end if;
  if exists (
    select 1 from public.assets
    where owner_id = p_owner and world_id = p_world and name = p_name and status = 'ready'
  ) then
    return 'exists';
  end if;

  -- Reservations never confirmed (closed tab, failed upload) stop counting
  -- after an hour; the sweep removes them later.
  select coalesce(sum(size) filter (where owner_id = p_owner), 0), coalesce(sum(size), 0)
    into used_user, used_total
  from public.assets
  where (status = 'ready' or created_at > now() - interval '1 hour')
    and (owner_id, world_id, name) is distinct from (p_owner, p_world, p_name);

  if used_user + p_size > p_user_quota then return 'user_quota'; end if;
  if used_total + p_size > p_total_quota then return 'total_quota'; end if;

  insert into public.assets (owner_id, world_id, name, size, mime)
  values (p_owner, p_world, p_name, p_size, p_mime)
  on conflict (owner_id, world_id, name)
    do update set size = excluded.size, mime = excluded.mime, created_at = now();
  return 'reserved';
end $$;

create function public.asset_usage(p_owner uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(size), 0)::bigint from public.assets where owner_id = p_owner and status = 'ready';
$$;

-- Files of a user that nothing points at anymore: abandoned uploads, replaced
-- images, deleted worlds. Anything recent is left alone, since it may belong
-- to a form that is still open.
create function public.unused_assets(p_owner uuid) returns table (world_id text, name text)
language sql stable security definer set search_path = '' as $$
  select a.world_id, a.name
  from public.assets a
  where a.owner_id = p_owner
    and a.created_at < now() - interval '24 hours'
    and not exists (
      select 1 from public.worlds w
      where w.id = a.world_id and w.owner_id = p_owner and position('asset:' || a.world_id || '/' || a.name in w.data::text) > 0)
    and not exists (
      select 1 from public.entities e
      where e.world_id = a.world_id and e.owner_id = p_owner and position('asset:' || a.world_id || '/' || a.name in e.data::text) > 0)
    and not exists (
      select 1 from public.shares s
      where s.world_id = a.world_id and s.owner_id = p_owner and a.name = any (s.asset_names))
  limit 500;
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.save_changes(jsonb) to authenticated;
grant execute on function public.get_share(uuid) to anon, authenticated;
grant execute on function public.reserve_asset(uuid, text, text, bigint, text, bigint, bigint) to service_role;
grant execute on function public.unused_assets(uuid) to service_role;
grant execute on function public.asset_usage(uuid) to service_role;
