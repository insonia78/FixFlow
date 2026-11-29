-- Apply after the original schema.sql if it was installed before this hardening update.
create or replace function public.set_completion_time() returns trigger language plpgsql as $$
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
drop trigger work_order_completion on public.work_orders;
create trigger work_order_completion before insert or update on public.work_orders for each row execute function public.set_completion_time();
drop policy attachments_insert on public.attachments;
create policy attachments_insert on public.attachments for insert to authenticated with check (
  public.workspace_role(workspace_id) in ('Owner', 'Manager')
  or (report_id is not null and public.workspace_role(workspace_id) in ('Technician', 'Reporter') and exists (select 1 from public.reports r where r.id = report_id and r.workspace_id = attachments.workspace_id and r.reporter_id = auth.uid()))
  or (work_order_id is not null and public.workspace_role(workspace_id) = 'Technician' and exists (select 1 from public.work_orders w where w.id = work_order_id and w.workspace_id = attachments.workspace_id and w.technician_id = auth.uid()))
);
