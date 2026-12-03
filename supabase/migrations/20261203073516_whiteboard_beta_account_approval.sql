
-- Beta identity: no real email or full phone number collected.
create table public.beta_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 name text not null check(char_length(btrim(name)) between 1 and 80),
 birth_date date not null check(birth_date >= date '1900-01-01' and birth_date <= current_date),
 phone_last4 text not null check(phone_last4 ~ '^[0-9]{4}$'),
 login_id text not null unique check(login_id ~ '^rw-[0-9a-f]{20}$'),
 approval_status text not null default 'pending' check(approval_status in ('pending','approved','rejected','suspended')),
 approved_at timestamptz,
 approved_by uuid references auth.users(id) on delete set null,
 notice_version text not null,
 consent_at timestamptz not null default now(),
 created_at timestamptz not null default now()
);
alter table public.beta_accounts enable row level security;
revoke all on public.beta_accounts from public, anon, authenticated;
grant select,update(approval_status) on public.beta_accounts to authenticated;
grant select,insert,update on public.beta_accounts to service_role;
create index beta_accounts_approval_idx on public.beta_accounts(approval_status,created_at);
create index beta_accounts_approved_by_idx on public.beta_accounts(approved_by);

create function ruach_private.account_active() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.beta_accounts a where a.user_id=auth.uid() and a.approval_status='approved')
$$;
create function ruach_private.beta_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select ruach_private.account_active() and exists(select 1 from ruach_private.workspace_creators c where c.user_id=auth.uid())
$$;
revoke all on function ruach_private.account_active(),ruach_private.beta_admin() from public, anon, authenticated;
grant execute on function ruach_private.account_active(),ruach_private.beta_admin() to authenticated;

create policy beta_account_read on public.beta_accounts for select to authenticated
 using(user_id=(select auth.uid()) or (select ruach_private.beta_admin()));
create policy beta_account_review on public.beta_accounts for update to authenticated
 using((select ruach_private.beta_admin()) and user_id<>(select auth.uid()))
 with check((select ruach_private.beta_admin()) and user_id<>(select auth.uid()));
create function ruach_private.stamp_beta_review() returns trigger language plpgsql set search_path='' as $$
begin
 if new.approval_status is distinct from old.approval_status then
  if new.approval_status='approved' then
   new.approved_at:=clock_timestamp();
   new.approved_by:=coalesce(auth.uid(),new.approved_by);
   if new.approved_by is null then raise exception 'APPROVER_REQUIRED'; end if;
  else
   new.approved_at:=null;
   new.approved_by:=null;
  end if;
 end if;
 return new;
end $$;
revoke all on function ruach_private.stamp_beta_review() from public,anon,authenticated;
create trigger beta_review_stamp before update of approval_status on public.beta_accounts for each row execute function ruach_private.stamp_beta_review();

-- Account approval is independent of workspace/board membership.
create or replace function ruach_private.is_owner(w uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select ruach_private.account_active() and exists(select 1 from public.workspaces s where s.id=w and s.owner_id=auth.uid())
$$;
create or replace function ruach_private.can_create_workspace() returns boolean
language sql stable security definer set search_path='' as $$
 select ruach_private.beta_admin()
$$;
create or replace function ruach_private.can_workspace(w uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select ruach_private.account_active() and exists(
 select 1 from public.workspaces s where s.id=w and
 (s.owner_id=auth.uid() or (s.archived_at is null and exists(select 1 from public.workspace_members m where m.workspace_id=w and m.user_id=auth.uid() and m.status='active'))))
$$;
create or replace function ruach_private.board_access(b uuid, required text) returns boolean
language sql stable security definer set search_path='' as $$
 select ruach_private.account_active() and required in ('read','edit','manage') and exists(
 select 1 from public.boards d join public.workspaces w on w.id=d.workspace_id where d.id=b and
 ((w.owner_id=auth.uid() and (required in ('read','manage') or (w.archived_at is null and d.archived_at is null)))
 or (required in ('read','edit') and w.archived_at is null and d.archived_at is null and exists(
 select 1 from public.board_members bm join public.workspace_members wm on wm.workspace_id=bm.workspace_id and wm.user_id=bm.user_id
 where bm.board_id=b and bm.user_id=auth.uid() and wm.status='active' and (required='read' or bm.role='editor')))))
$$;
alter policy workspace_update on public.workspaces using(ruach_private.is_owner(id)) with check(ruach_private.is_owner(id));
alter policy workspace_member_read on public.workspace_members using((select ruach_private.account_active()) and (user_id=(select auth.uid()) or ruach_private.is_owner(workspace_id)));
