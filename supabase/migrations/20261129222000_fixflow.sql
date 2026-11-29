-- Add FixFlow to a project without existing FixFlow tables.
create extension if not exists pgcrypto;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create table public.members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  email text not null,
  role text not null check (role in ('Owner', 'Manager', 'Technician', 'Reporter', 'Viewer')),
  primary key (workspace_id, user_id)
);
create table public.equipment (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (length(trim(name)) > 0),
  asset_id text not null check (length(trim(asset_id)) > 0),
  category text not null default '',
  manufacturer text not null default '',
  model text not null default '',
  serial_number text not null default '',
  purchase_date date,
  location text not null default '',
  status text not null default 'Operational' check (status in ('Operational', 'Needs Inspection', 'Under Maintenance', 'Out of Service', 'Retired')),
  assigned_person text not null default '',
  description text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (workspace_id, asset_id),
  unique (workspace_id, id)
);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  equipment_id uuid not null,
  title text not null check (length(trim(title)) > 0),
  description text not null default '',
  priority text not null check (priority in ('Low', 'Medium', 'High', 'Critical')),
  location text not null default '',
  reporter_id uuid not null references auth.users,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, equipment_id) references public.equipment (workspace_id, id),
  unique (workspace_id, id)
);
create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  workspace_id uuid not null references public.workspaces on delete cascade,
  equipment_id uuid not null,
  report_id uuid,
  title text not null check (length(trim(title)) > 0),
  priority text not null check (priority in ('Low', 'Medium', 'High', 'Critical')),
  technician_id uuid,
  due_date date,
  status text not null default 'Open' check (status in ('Open', 'In Progress', 'On Hold', 'Completed')),
  repair_notes text not null default '',
  labor_hours numeric not null default 0 check (labor_hours >= 0),
  parts_used text not null default '',
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (workspace_id, equipment_id) references public.equipment (workspace_id, id),
  foreign key (workspace_id, report_id) references public.reports (workspace_id, id),
  foreign key (workspace_id, technician_id) references public.members (workspace_id, user_id),
  unique (workspace_id, report_id),
  unique (workspace_id, id)
);
create table public.parts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (length(trim(name)) > 0),
  sku text not null default '',
  quantity numeric not null default 0 check (quantity >= 0),
  unit text not null default 'each',
  location text not null default '',
  created_at timestamptz not null default now()
);
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  equipment_id uuid,
  report_id uuid,
  work_order_id uuid,
  path text not null unique,
  name text not null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(equipment_id, report_id, work_order_id) = 1),
  check (split_part(path, '/', 1) = workspace_id::text),
  foreign key (workspace_id, equipment_id) references public.equipment (workspace_id, id),
  foreign key (workspace_id, report_id) references public.reports (workspace_id, id),
  foreign key (workspace_id, work_order_id) references public.work_orders (workspace_id, id)
);

create function public.workspace_role(wid uuid) returns text
language sql stable security definer set search_path = public
as $$ select role from public.members where workspace_id = wid and user_id = auth.uid() $$;
revoke all on function public.workspace_role(uuid) from public;
grant execute on function public.workspace_role(uuid) to authenticated;

create function public.create_workspace(workspace_name text) returns uuid
language plpgsql security definer set search_path = public
as $$
declare wid uuid; user_email text;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select email into user_email from auth.users where id = auth.uid();
  insert into public.workspaces(name) values (workspace_name) returning id into wid;
  insert into public.members(workspace_id, user_id, email, role) values (wid, auth.uid(), user_email, 'Owner');
  return wid;
end $$;
revoke all on function public.create_workspace(text) from public;
grant execute on function public.create_workspace(text) to authenticated;

create function public.add_member(wid uuid, member_email text, member_role text) returns void
language plpgsql security definer set search_path = public
as $$
declare target_id uuid; target_email text;
begin
  if public.workspace_role(wid) is distinct from 'Owner' then raise exception 'Only owners can manage members'; end if;
  if member_role not in ('Manager', 'Technician', 'Reporter', 'Viewer') then raise exception 'Invalid role'; end if;
  select id, email into target_id, target_email from auth.users where lower(email) = lower(trim(member_email));
  if target_id is null then raise exception 'User must sign up before being added'; end if;
  insert into public.members(workspace_id, user_id, email, role) values (wid, target_id, target_email, member_role)
  on conflict (workspace_id, user_id) do update set role = excluded.role
    where public.members.role <> 'Owner';
end $$;
revoke all on function public.add_member(uuid, text, text) from public;
grant execute on function public.add_member(uuid, text, text) to authenticated;

create function public.convert_report(rid uuid) returns uuid
language plpgsql security definer set search_path = public
as $$
declare r public.reports; oid uuid;
begin
  select * into r from public.reports where id = rid;
  if r.id is null or coalesce(public.workspace_role(r.workspace_id), '') not in ('Owner', 'Manager') then raise exception 'Not authorized'; end if;
  insert into public.work_orders(workspace_id, equipment_id, report_id, title, priority)
  values (r.workspace_id, r.equipment_id, r.id, r.title, r.priority) returning id into oid;
  return oid;
end $$;
revoke all on function public.convert_report(uuid) from public;
grant execute on function public.convert_report(uuid) to authenticated;

create function public.update_assigned_work_order(oid uuid, new_status text, notes text, hours numeric, parts text) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if new_status not in ('Open', 'In Progress', 'On Hold', 'Completed') or hours is null or hours < 0 then raise exception 'Invalid work order values'; end if;
  update public.work_orders set status = new_status, repair_notes = coalesce(notes, ''), labor_hours = hours, parts_used = coalesce(parts, ''),
    completed_at = case when new_status = 'Completed' then coalesce(completed_at, now()) else null end
  where id = oid and technician_id = auth.uid() and public.workspace_role(workspace_id) = 'Technician';
  if not found then raise exception 'Not authorized or work order not found'; end if;
end $$;
revoke all on function public.update_assigned_work_order(uuid, text, text, numeric, text) from public;
grant execute on function public.update_assigned_work_order(uuid, text, text, numeric, text) to authenticated;

create function public.set_completion_time() returns trigger language plpgsql as $$
begin
  if new.report_id is not null and not exists (select 1 from public.reports where id = new.report_id and workspace_id = new.workspace_id and equipment_id = new.equipment_id) then
    raise exception 'Report and work order must refer to the same equipment';
  end if;
  if new.technician_id is not null and not exists (select 1 from public.members where workspace_id = new.workspace_id and user_id = new.technician_id and role in ('Owner', 'Manager', 'Technician')) then
    raise exception 'Assignee must be a technician, manager, or owner';
  end if;
  if new.status = 'Completed' then
    if tg_op = 'UPDATE' then new.completed_at := coalesce(old.completed_at, now()); else new.completed_at := now(); end if;
  else new.completed_at := null; end if;
  return new;
end $$;
create trigger work_order_completion before insert or update on public.work_orders for each row execute function public.set_completion_time();

alter table public.workspaces enable row level security;
alter table public.members enable row level security;
alter table public.equipment enable row level security;
alter table public.reports enable row level security;
alter table public.work_orders enable row level security;
alter table public.parts enable row level security;
alter table public.attachments enable row level security;
create policy workspace_read on public.workspaces for select to authenticated using (public.workspace_role(id) is not null);
create policy members_read on public.members for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy equipment_read on public.equipment for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy equipment_insert on public.equipment for insert to authenticated with check (public.workspace_role(workspace_id) in ('Owner', 'Manager'));
create policy equipment_update on public.equipment for update to authenticated using (public.workspace_role(workspace_id) in ('Owner', 'Manager')) with check (public.workspace_role(workspace_id) in ('Owner', 'Manager'));
create policy reports_read on public.reports for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy reports_insert on public.reports for insert to authenticated with check (public.workspace_role(workspace_id) in ('Owner', 'Manager', 'Technician', 'Reporter') and reporter_id = auth.uid());
create policy orders_read on public.work_orders for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy orders_insert on public.work_orders for insert to authenticated with check (public.workspace_role(workspace_id) in ('Owner', 'Manager'));
create policy orders_update on public.work_orders for update to authenticated using (public.workspace_role(workspace_id) in ('Owner', 'Manager')) with check (public.workspace_role(workspace_id) in ('Owner', 'Manager'));
create policy parts_read on public.parts for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy parts_insert on public.parts for insert to authenticated with check (public.workspace_role(workspace_id) in ('Owner', 'Manager'));
create policy parts_update on public.parts for update to authenticated using (public.workspace_role(workspace_id) in ('Owner', 'Manager')) with check (public.workspace_role(workspace_id) in ('Owner', 'Manager'));
create policy attachments_read on public.attachments for select to authenticated using (public.workspace_role(workspace_id) is not null);
create policy attachments_insert on public.attachments for insert to authenticated with check (
  public.workspace_role(workspace_id) in ('Owner', 'Manager')
  or (report_id is not null and public.workspace_role(workspace_id) in ('Technician', 'Reporter') and exists (select 1 from public.reports r where r.id = report_id and r.workspace_id = attachments.workspace_id and r.reporter_id = auth.uid()))
  or (work_order_id is not null and public.workspace_role(workspace_id) = 'Technician' and exists (select 1 from public.work_orders w where w.id = work_order_id and w.workspace_id = attachments.workspace_id and w.technician_id = auth.uid()))
);

insert into storage.buckets (id, name, public, file_size_limit) values ('fixflow-files', 'fixflow-files', false, 10485760);
create policy files_read on storage.objects for select to authenticated using (bucket_id = 'fixflow-files' and public.workspace_role((storage.foldername(name))[1]::uuid) is not null);
create policy files_insert on storage.objects for insert to authenticated with check (bucket_id = 'fixflow-files' and public.workspace_role((storage.foldername(name))[1]::uuid) in ('Owner', 'Manager', 'Technician', 'Reporter'));

alter publication supabase_realtime add table public.equipment, public.reports, public.work_orders, public.parts, public.members, public.attachments;

notify pgrst, 'reload schema';
