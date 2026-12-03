-- Ruach Whiteboard schema for a new, dedicated Supabase project.
-- Run once, as a whole, in the Supabase SQL Editor.
begin;

create schema ruach_private;
revoke all on schema ruach_private from public, anon, authenticated;
grant usage on schema ruach_private to authenticated;

create table public.accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 email text not null,
 name text not null check (char_length(btrim(name)) between 1 and 80),
 birth_date date not null check (birth_date >= date '1900-01-01' and birth_date <= current_date),
 phone text not null check (phone ~ '^01[016789][0-9]{7,8}$'),
 terms_version text not null,
 consent_at timestamptz not null default now(),
 agree_marketing boolean not null default false,
 is_admin boolean not null default false,
 approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected','suspended')),
 created_at timestamptz not null default now()
);
create table public.workspaces (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references public.accounts(user_id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 120),
 created_at timestamptz not null default now()
);
create table public.boards (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 title text not null check (char_length(btrim(title)) between 1 and 160),
 created_at timestamptz not null default now()
);
create table public.board_members (
 board_id uuid not null references public.boards(id) on delete cascade,
 user_id uuid not null references public.accounts(user_id) on delete cascade,
 role text not null check (role in ('editor','viewer')),
 primary key (board_id, user_id)
);
create table public.notes (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references public.boards(id) on delete cascade,
 content text not null default '' check (char_length(content) <= 20000),
 kind text not null default 'idea' check (kind in ('idea','problem','solution','action','metric')),
 color text not null default '#fff1ad' check (color ~ '^#[0-9A-Fa-f]{6}$'),
 position_x double precision not null default 30 check (position_x between -1000000 and 1000000),
 position_y double precision not null default 30 check (position_y between -1000000 and 1000000),
 width integer not null default 220 check (width between 80 and 2000),
 height integer not null default 180 check (height between 40 and 2000),
 version bigint not null default 1 check (version > 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 deleted_at timestamptz,
 unique (board_id, id)
);
create table public.connections (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references public.boards(id) on delete cascade,
 source_note_id uuid not null,
 target_note_id uuid not null,
 created_at timestamptz not null default now(),
 deleted_at timestamptz,
 foreign key (board_id, source_note_id) references public.notes(board_id, id) on delete cascade,
 foreign key (board_id, target_note_id) references public.notes(board_id, id) on delete cascade,
 check (source_note_id <> target_note_id)
);
create unique index connections_active_pair on public.connections(board_id, source_note_id, target_note_id) where deleted_at is null;
create index workspaces_owner_idx on public.workspaces(owner_id);
create index boards_workspace_idx on public.boards(workspace_id);
create index board_members_user_idx on public.board_members(user_id);
create index connections_target_idx on public.connections(board_id, target_note_id);

-- The account row is created by the database from the signup metadata, so a client
-- can never choose its own approval status or admin flag.
create function ruach_private.create_account() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
 -- Users created without signup metadata (e.g. from the dashboard) get no access.
 if not (m ? 'name') then return new; end if;
 if (m->>'agree_terms') is distinct from 'true' or (m->>'agree_privacy') is distinct from 'true' then
  raise exception 'CONSENT_REQUIRED';
 end if;
 insert into public.accounts(user_id, email, name, birth_date, phone, terms_version, agree_marketing)
 values (new.id, lower(new.email), btrim(m->>'name'), (m->>'birth_date')::date, m->>'phone',
  coalesce(m->>'terms_version', 'unknown'), coalesce((m->>'agree_marketing') = 'true', false));
 return new;
end $$;
create trigger ruach_create_account after insert on auth.users
 for each row execute function ruach_private.create_account();

-- Permission helpers. SECURITY DEFINER avoids recursive row level security.
create function ruach_private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.accounts a where a.user_id = auth.uid() and a.approval_status = 'approved')
$$;
create function ruach_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.accounts a where a.user_id = auth.uid() and a.approval_status = 'approved' and a.is_admin)
$$;
create function ruach_private.is_approved(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select ruach_private.is_active() and exists(select 1 from public.accounts a where a.user_id = u and a.approval_status = 'approved')
$$;
create function ruach_private.owns_workspace(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select ruach_private.is_active() and exists(select 1 from public.workspaces s where s.id = w and s.owner_id = auth.uid())
$$;
create function ruach_private.owns_board(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select ruach_private.is_active() and exists(
  select 1 from public.boards d join public.workspaces s on s.id = d.workspace_id where d.id = b and s.owner_id = auth.uid())
$$;
create function ruach_private.is_board_member(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select ruach_private.is_active() and exists(select 1 from public.board_members m where m.board_id = b and m.user_id = auth.uid())
$$;
create function ruach_private.in_workspace(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select ruach_private.is_active() and exists(
  select 1 from public.board_members m join public.boards d on d.id = m.board_id where d.workspace_id = w and m.user_id = auth.uid())
$$;
create function ruach_private.can_edit(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select ruach_private.owns_board(b) or (ruach_private.is_active() and exists(
  select 1 from public.board_members m where m.board_id = b and m.user_id = auth.uid() and m.role = 'editor'))
$$;

-- Optimistic concurrency: an update must submit exactly the previous version + 1.
create function ruach_private.touch_note() returns trigger
language plpgsql set search_path = '' as $$
begin
 if tg_op = 'INSERT' then
  new.version := 1;
 elsif new.version is distinct from old.version + 1 then
  raise exception using errcode = '40001', message = 'NOTE_VERSION_CONFLICT';
 end if;
 new.updated_at := clock_timestamp();
 return new;
end $$;
create trigger notes_touch before insert or update on public.notes
 for each row execute function ruach_private.touch_note();

create function ruach_private.check_connection() returns trigger
language plpgsql set search_path = '' as $$
begin
 if new.deleted_at is null and (
  select count(*) from public.notes n
  where n.board_id = new.board_id and n.id in (new.source_note_id, new.target_note_id) and n.deleted_at is null) <> 2 then
  raise exception using errcode = '23514', message = 'CONNECTION_ENDPOINT_NOT_ACTIVE';
 end if;
 return new;
end $$;
create trigger connections_check before insert or update on public.connections
 for each row execute function ruach_private.check_connection();

revoke all on all functions in schema ruach_private from public, anon, authenticated;
grant execute on function
 ruach_private.is_active(), ruach_private.is_admin(), ruach_private.is_approved(uuid),
 ruach_private.owns_workspace(uuid), ruach_private.owns_board(uuid), ruach_private.is_board_member(uuid),
 ruach_private.in_workspace(uuid), ruach_private.can_edit(uuid)
 to authenticated;

-- Nothing for anonymous visitors; signed-in users get only the listed columns.
alter table public.accounts enable row level security;
alter table public.workspaces enable row level security;
alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.notes enable row level security;
alter table public.connections enable row level security;
revoke all on public.accounts, public.workspaces, public.boards, public.board_members, public.notes, public.connections from public, anon, authenticated;
grant select on public.accounts, public.workspaces, public.boards, public.board_members, public.notes, public.connections to authenticated;
grant update (approval_status) on public.accounts to authenticated;
grant insert (name) on public.workspaces to authenticated;
grant insert (workspace_id, title) on public.boards to authenticated;
grant insert (board_id, user_id, role), update (board_id, user_id, role), delete on public.board_members to authenticated;
grant insert (board_id, content, kind, color, position_x, position_y, width, height),
 update (content, kind, color, position_x, position_y, deleted_at, version) on public.notes to authenticated;
grant insert (board_id, source_note_id, target_note_id), update (deleted_at) on public.connections to authenticated;

create policy account_read on public.accounts for select to authenticated
 using (user_id = (select auth.uid()) or (select ruach_private.is_admin()));
create policy account_review on public.accounts for update to authenticated
 using ((select ruach_private.is_admin()) and user_id <> (select auth.uid()))
 with check ((select ruach_private.is_admin()) and user_id <> (select auth.uid()));

-- owner_id is compared directly so that INSERT ... RETURNING can see the new row.
create policy workspace_read on public.workspaces for select to authenticated
 using (((select ruach_private.is_active()) and owner_id = (select auth.uid())) or ruach_private.in_workspace(id));
create policy workspace_create on public.workspaces for insert to authenticated
 with check ((select ruach_private.is_admin()) and owner_id = (select auth.uid()));

create policy board_read on public.boards for select to authenticated
 using (ruach_private.owns_workspace(workspace_id) or ruach_private.is_board_member(id));
create policy board_create on public.boards for insert to authenticated
 with check (ruach_private.owns_workspace(workspace_id));

create policy member_read on public.board_members for select to authenticated
 using (ruach_private.owns_board(board_id) or (user_id = (select auth.uid()) and (select ruach_private.is_active())));
create policy member_create on public.board_members for insert to authenticated
 with check (ruach_private.owns_board(board_id) and user_id <> (select auth.uid()) and ruach_private.is_approved(user_id));
create policy member_update on public.board_members for update to authenticated
 using (ruach_private.owns_board(board_id))
 with check (ruach_private.owns_board(board_id) and user_id <> (select auth.uid()) and ruach_private.is_approved(user_id));
create policy member_delete on public.board_members for delete to authenticated
 using (ruach_private.owns_board(board_id));

create policy note_read on public.notes for select to authenticated
 using (ruach_private.owns_board(board_id) or ruach_private.is_board_member(board_id));
create policy note_create on public.notes for insert to authenticated
 with check (ruach_private.can_edit(board_id));
create policy note_update on public.notes for update to authenticated
 using (ruach_private.can_edit(board_id) and deleted_at is null)
 with check (ruach_private.can_edit(board_id));

create policy connection_read on public.connections for select to authenticated
 using (ruach_private.owns_board(board_id) or ruach_private.is_board_member(board_id));
create policy connection_create on public.connections for insert to authenticated
 with check (ruach_private.can_edit(board_id));
create policy connection_update on public.connections for update to authenticated
 using (ruach_private.can_edit(board_id))
 with check (ruach_private.can_edit(board_id));

-- Live updates between users.
do $$ begin
 if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
  alter publication supabase_realtime add table public.accounts, public.workspaces, public.boards, public.board_members, public.notes, public.connections;
 end if;
end $$;

commit;
