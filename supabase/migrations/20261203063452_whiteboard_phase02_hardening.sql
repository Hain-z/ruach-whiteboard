
-- Close API execution grants on the existing automatic RLS event-trigger function.
-- The event trigger itself is retained.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- Only explicitly provisioned workspace creators may create workspaces.
-- Existing workspace owners remain owners; provisioning is administrator-only.
create table ruach_private.workspace_creators (
 user_id uuid primary key references auth.users(id) on delete cascade,
 provisioned_at timestamptz not null default now()
);
alter table ruach_private.workspace_creators enable row level security;
revoke all on table ruach_private.workspace_creators from public, anon, authenticated;
create function ruach_private.can_create_workspace() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select 1 from ruach_private.workspace_creators where user_id=auth.uid())
$$;
revoke all on function ruach_private.can_create_workspace() from public, anon, authenticated;
grant execute on function ruach_private.can_create_workspace() to authenticated;
alter policy workspace_create on public.workspaces
 with check(owner_id=(select auth.uid()) and (select ruach_private.can_create_workspace()));

-- Optimistic concurrency: a client must submit exactly expected_version+1.
-- Clients should also filter by expected_version, returning the updated row.
grant update(version) on public.notes to authenticated;
create or replace function ruach_private.touch_note() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   new.version:=1;
 else
   if new.version is distinct from old.version+1 then
     raise exception using errcode='40001',message='NOTE_VERSION_CONFLICT';
   end if;
   new.version:=old.version+1;
 end if;
 new.updated_at:=clock_timestamp();
 if auth.uid() is not null then new.updated_by:=auth.uid(); end if;
 return new;
end $$;

-- A restored connection must still have two live endpoints.
-- Deleted notes and their incident edges are hidden by the client.
create function ruach_private.validate_live_connection() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.deleted_at is null and not (
 exists(select 1 from public.notes n where n.board_id=new.board_id and n.id=new.source_note_id and n.deleted_at is null)
 and exists(select 1 from public.notes n where n.board_id=new.board_id and n.id=new.target_note_id and n.deleted_at is null)
 ) then raise exception using errcode='23514',message='CONNECTION_ENDPOINT_NOT_ACTIVE'; end if;
 return new;
end $$;
revoke all on function ruach_private.validate_live_connection() from public, anon, authenticated;
create trigger connection_live_endpoints before insert or update on public.connections
 for each row execute function ruach_private.validate_live_connection();
