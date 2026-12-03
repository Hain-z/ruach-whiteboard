
-- Ruach Whiteboard initial schema. Target: dedicated Whiteboard project only.
create schema ruach_private;
revoke all on schema ruach_private from public, anon, authenticated;
grant usage on schema ruach_private to authenticated;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
 display_name text not null check (char_length(trim(display_name)) between 1 and 80),
 created_at timestamptz not null default now()
);
create table public.workspaces (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) default auth.uid(),
 name text not null check(char_length(trim(name)) between 1 and 120),
 created_at timestamptz not null default now(),
 archived_at timestamptz
);
create table public.workspace_members (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','active','revoked')),
 created_at timestamptz not null default now(),
 primary key(workspace_id,user_id)
);
create table public.boards (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 title text not null check(char_length(trim(title)) between 1 and 160),
 created_by uuid not null references auth.users(id) default auth.uid(),
 created_at timestamptz not null default now(),
 archived_at timestamptz,
 unique(id,workspace_id)
);
create table public.board_members (
 board_id uuid not null,
 workspace_id uuid not null,
 user_id uuid not null,
 role text not null check(role in ('editor','viewer')),
 created_at timestamptz not null default now(),
 primary key(board_id,user_id),
 foreign key(board_id,workspace_id) references public.boards(id,workspace_id) on delete cascade,
 foreign key(workspace_id,user_id) references public.workspace_members(workspace_id,user_id) on delete cascade
);
create table public.notes (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references public.boards(id) on delete cascade,
 content text not null default '' check(char_length(content)<=20000),
 kind text not null default 'idea' check(kind in ('idea','problem','solution','action','metric')),
 color text not null default '#fff1ad' check(color ~ '^#[0-9A-Fa-f]{6}$'),
 position_x double precision not null default 0 check(position_x between -1000000 and 1000000),
 position_y double precision not null default 0 check(position_y between -1000000 and 1000000),
 width integer not null default 188 check(width between 80 and 2000),
 height integer not null default 120 check(height between 40 and 2000),
 version bigint not null default 1 check(version>0),
 created_by uuid not null references auth.users(id) default auth.uid(),
 updated_by uuid not null references auth.users(id) default auth.uid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 deleted_at timestamptz,
 unique(board_id,id)
);
create table public.connections (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references public.boards(id) on delete cascade,
 source_note_id uuid not null,
 target_note_id uuid not null,
 created_by uuid not null references auth.users(id) default auth.uid(),
 created_at timestamptz not null default now(),
 deleted_at timestamptz,
 foreign key(board_id,source_note_id) references public.notes(board_id,id) on delete cascade,
 foreign key(board_id,target_note_id) references public.notes(board_id,id) on delete cascade,
 check(source_note_id<>target_note_id)
);
create unique index connections_active_pair on public.connections(board_id,source_note_id,target_note_id) where deleted_at is null;
create table public.invitations (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references public.boards(id) on delete cascade,
 email text not null check(char_length(email) between 3 and 320 and position('@' in email)>1),
 role text not null check(role in ('editor','viewer')),
 status text not null default 'pending' check(status in ('pending','accepted','revoked','expired')),
 created_by uuid not null references auth.users(id) default auth.uid(),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '7 days')
);
create table public.activity_logs (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references public.boards(id) on delete cascade,
 actor_id uuid references auth.users(id),
 action_type text not null check(action_type in ('note_created','note_updated','note_deleted','note_restored','connection_created','connection_deleted','connection_restored')),
 target_id uuid not null,
 created_at timestamptz not null default now()
);
create table public.board_snapshots (
 id uuid primary key default gen_random_uuid(),
 board_id uuid not null references public.boards(id) on delete cascade,
 created_by uuid not null references auth.users(id) default auth.uid(),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=2000000),
 created_at timestamptz not null default now()
);

create index workspaces_owner_idx on public.workspaces(owner_id);
create index workspace_members_user_idx on public.workspace_members(user_id,workspace_id);
create index boards_workspace_idx on public.boards(workspace_id);
create index boards_creator_idx on public.boards(created_by);
create index board_members_workspace_user_idx on public.board_members(workspace_id,user_id);
create index board_members_board_workspace_idx on public.board_members(board_id,workspace_id);
create index board_members_user_idx on public.board_members(user_id,board_id);
create index notes_creator_idx on public.notes(created_by);
create index notes_updater_idx on public.notes(updated_by);
create index connections_source_idx on public.connections(board_id,source_note_id);
create index connections_target_idx on public.connections(board_id,target_note_id);
create index connections_creator_idx on public.connections(created_by);
create index invitations_board_idx on public.invitations(board_id);
create index invitations_creator_idx on public.invitations(created_by);
create index activity_logs_board_idx on public.activity_logs(board_id,created_at desc);
create index activity_logs_actor_idx on public.activity_logs(actor_id);
create index board_snapshots_board_idx on public.board_snapshots(board_id,created_at desc);
create index board_snapshots_creator_idx on public.board_snapshots(created_by);

-- Private SECURITY DEFINER helpers avoid recursive membership RLS.
-- All inputs are scoped to the current authenticated user, not arbitrary user IDs.
create function ruach_private.is_owner(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(select 1 from public.workspaces s where s.id=w and s.owner_id=auth.uid())
$$;
create function ruach_private.can_workspace(w uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and exists(
 select 1 from public.workspaces s where s.id=w and
 (s.owner_id=auth.uid() or (s.archived_at is null and exists(select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=auth.uid() and m.status='active'))))
$$;
create function ruach_private.board_access(b uuid, required text) returns boolean
language sql stable security definer set search_path = '' as $$
 select auth.uid() is not null and required in ('read','edit','manage') and exists(
 select 1 from public.boards d join public.workspaces w on w.id=d.workspace_id where d.id=b and
 ((w.owner_id=auth.uid() and (required in ('read','manage') or (w.archived_at is null and d.archived_at is null)))
 or (required in ('read','edit') and w.archived_at is null and d.archived_at is null and exists(
 select 1 from public.board_members bm join public.workspace_members wm on wm.workspace_id=bm.workspace_id and wm.user_id=bm.user_id
 where bm.board_id=b and bm.user_id=auth.uid() and wm.status='active' and (required='read' or bm.role='editor')))))
$$;
create function ruach_private.touch_note() returns trigger
language plpgsql set search_path = '' as $$
begin
 if tg_op='INSERT' then
   new.version:=1; new.updated_at:=now();
 else
   new.version:=old.version+1; new.updated_at:=now();
 end if;
 if auth.uid() is not null then new.updated_by:=auth.uid(); end if;
 return new;
end $$;
create trigger notes_touch before insert or update on public.notes for each row execute function ruach_private.touch_note();
create function ruach_private.log_board_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a text; who uuid:=auth.uid();
begin
 if who is null then return new; end if;
 if tg_table_name='notes' then
  if tg_op='INSERT' then a:='note_created';
  elsif old.deleted_at is null and new.deleted_at is not null then a:='note_deleted';
  elsif old.deleted_at is not null and new.deleted_at is null then a:='note_restored';
  else a:='note_updated'; end if;
 else
  if tg_op='INSERT' then a:='connection_created';
  elsif old.deleted_at is null and new.deleted_at is not null then a:='connection_deleted';
  elsif old.deleted_at is not null and new.deleted_at is null then a:='connection_restored';
  else return new; end if;
 end if;
 insert into public.activity_logs(board_id,actor_id,action_type,target_id) values(new.board_id,who,a,new.id);
 return new;
end $$;
create trigger notes_audit after insert or update on public.notes for each row execute function ruach_private.log_board_change();
create trigger connections_audit after insert or update on public.connections for each row execute function ruach_private.log_board_change();
revoke all on all functions in schema ruach_private from public, anon, authenticated;
grant execute on function ruach_private.is_owner(uuid), ruach_private.can_workspace(uuid), ruach_private.board_access(uuid,text) to authenticated;

-- Explicit opt-in grants. No anonymous or client hard-delete access.
do $$ declare t text; begin
 foreach t in array array['profiles','workspaces','workspace_members','boards','board_members','notes','connections','invitations','activity_logs','board_snapshots'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on table public.%I from public, anon, authenticated',t);
 execute format('grant select on table public.%I to authenticated',t);
 end loop;
end $$;
grant insert(display_name),update(display_name) on public.profiles to authenticated;
grant insert(name),update(name,archived_at) on public.workspaces to authenticated;
grant insert(workspace_id,user_id,status),update(status) on public.workspace_members to authenticated;
grant insert(workspace_id,title),update(title,archived_at) on public.boards to authenticated;
grant insert(board_id,workspace_id,user_id,role),update(role),delete on public.board_members to authenticated;
grant insert(board_id,content,kind,color,position_x,position_y,width,height),update(content,kind,color,position_x,position_y,width,height,deleted_at) on public.notes to authenticated;
grant insert(board_id,source_note_id,target_note_id),update(deleted_at) on public.connections to authenticated;
grant insert(board_id,email,role,expires_at),update(status) on public.invitations to authenticated;
grant insert(board_id,snapshot) on public.board_snapshots to authenticated;

create policy profile_read on public.profiles for select to authenticated using(id=(select auth.uid()));
create policy profile_create on public.profiles for insert to authenticated with check(id=(select auth.uid()));
create policy profile_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy workspace_read on public.workspaces for select to authenticated using(ruach_private.can_workspace(id));
create policy workspace_create on public.workspaces for insert to authenticated with check(owner_id=(select auth.uid()));
create policy workspace_update on public.workspaces for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy workspace_member_read on public.workspace_members for select to authenticated using(user_id=(select auth.uid()) or ruach_private.is_owner(workspace_id));
create policy workspace_member_create on public.workspace_members for insert to authenticated with check(ruach_private.is_owner(workspace_id));
create policy workspace_member_update on public.workspace_members for update to authenticated using(ruach_private.is_owner(workspace_id)) with check(ruach_private.is_owner(workspace_id));
create policy board_read on public.boards for select to authenticated using(ruach_private.board_access(id,'read'));
create policy board_create on public.boards for insert to authenticated with check(ruach_private.is_owner(workspace_id) and created_by=(select auth.uid()) and exists(select 1 from public.workspaces w where w.id=workspace_id and w.archived_at is null));
create policy board_update on public.boards for update to authenticated using(ruach_private.board_access(id,'manage')) with check(ruach_private.board_access(id,'manage'));
create policy board_member_read on public.board_members for select to authenticated using(ruach_private.board_access(board_id,'manage') or (user_id=(select auth.uid()) and ruach_private.board_access(board_id,'read')));
create policy board_member_create on public.board_members for insert to authenticated with check(ruach_private.board_access(board_id,'manage'));
create policy board_member_update on public.board_members for update to authenticated using(ruach_private.board_access(board_id,'manage')) with check(ruach_private.board_access(board_id,'manage'));
create policy board_member_delete on public.board_members for delete to authenticated using(ruach_private.board_access(board_id,'manage'));
create policy note_read on public.notes for select to authenticated using(ruach_private.board_access(board_id,'read'));
create policy note_create on public.notes for insert to authenticated with check(ruach_private.board_access(board_id,'edit') and created_by=(select auth.uid()) and updated_by=(select auth.uid()));
create policy note_update on public.notes for update to authenticated using(ruach_private.board_access(board_id,'edit')) with check(ruach_private.board_access(board_id,'edit'));
create policy connection_read on public.connections for select to authenticated using(ruach_private.board_access(board_id,'read'));
create policy connection_create on public.connections for insert to authenticated with check(ruach_private.board_access(board_id,'edit') and created_by=(select auth.uid()) and exists(select 1 from public.notes n where n.board_id=connections.board_id and n.id=connections.source_note_id and n.deleted_at is null) and exists(select 1 from public.notes n where n.board_id=connections.board_id and n.id=connections.target_note_id and n.deleted_at is null));
create policy connection_update on public.connections for update to authenticated using(ruach_private.board_access(board_id,'edit')) with check(ruach_private.board_access(board_id,'edit'));
create policy invitation_read on public.invitations for select to authenticated using(ruach_private.board_access(board_id,'manage'));
create policy invitation_create on public.invitations for insert to authenticated with check(ruach_private.board_access(board_id,'manage') and created_by=(select auth.uid()));
create policy invitation_update on public.invitations for update to authenticated using(ruach_private.board_access(board_id,'manage')) with check(ruach_private.board_access(board_id,'manage'));
create policy log_read on public.activity_logs for select to authenticated using(ruach_private.board_access(board_id,'manage'));
create policy snapshot_read on public.board_snapshots for select to authenticated using(ruach_private.board_access(board_id,'manage'));
create policy snapshot_create on public.board_snapshots for insert to authenticated with check(ruach_private.board_access(board_id,'manage') and created_by=(select auth.uid()));

-- Realtime Postgres Changes; application performs soft deletion as UPDATE.
alter publication supabase_realtime add table public.boards, public.notes, public.connections;
