-- Supabase projects may grant anon direct function privileges by default.
revoke execute on function public.workspace_role(uuid) from anon;
revoke execute on function public.create_workspace(text) from anon;
revoke execute on function public.add_member(uuid, text, text) from anon;
revoke execute on function public.convert_report(uuid) from anon;
revoke execute on function public.update_assigned_work_order(uuid, text, text, numeric, text) from anon;
notify pgrst, 'reload schema';
