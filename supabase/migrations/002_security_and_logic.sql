-- FenglerUp: segurança (RLS), triggers, automações, RPCs, realtime e storage

-- ===== funções auxiliares (schema private, não exposto pela API) =====
create function private.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.workspace_members
    where workspace_id = ws and user_id = (select auth.uid()))
$$;

create function private.is_admin(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.workspace_members
    where workspace_id = ws and user_id = (select auth.uid()) and role in ('owner','admin'))
$$;

create function private.can_write(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.workspace_members
    where workspace_id = ws and user_id = (select auth.uid()) and role in ('owner','admin','member'))
$$;

create function private.shares_workspace(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.workspace_members a
    join public.workspace_members b on a.workspace_id = b.workspace_id
    where a.user_id = (select auth.uid()) and b.user_id = uid)
$$;

-- ===== deriva workspace_id a partir do pai =====
create function private.tg_derive_ws() returns trigger
language plpgsql security definer set search_path = public as $$
declare ws uuid;
begin
  execute format('select workspace_id from public.%I where id = $1', tg_argv[0])
    into ws using (to_jsonb(new)->>tg_argv[1])::uuid;
  if ws is null then
    raise exception 'registro pai (%) não encontrado', tg_argv[0];
  end if;
  new.workspace_id := ws;
  return new;
end $$;

create trigger a_derive_ws before insert or update of space_id on public.folders
  for each row execute function private.tg_derive_ws('spaces','space_id');
create trigger a_derive_ws before insert or update of space_id on public.lists
  for each row execute function private.tg_derive_ws('spaces','space_id');
create trigger a_derive_ws before insert or update of space_id on public.statuses
  for each row execute function private.tg_derive_ws('spaces','space_id');
create trigger a_derive_ws before insert or update of list_id on public.tasks
  for each row execute function private.tg_derive_ws('lists','list_id');
create trigger a_derive_ws before insert or update of task_id on public.task_assignees
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of task_id on public.task_tags
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of task_id on public.comments
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of task_id on public.checklists
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of checklist_id on public.checklist_items
  for each row execute function private.tg_derive_ws('checklists','checklist_id');
create trigger a_derive_ws before insert or update of task_id on public.time_entries
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of task_id on public.task_dependencies
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of task_id on public.task_field_values
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of task_id on public.task_attachments
  for each row execute function private.tg_derive_ws('tasks','task_id');
create trigger a_derive_ws before insert or update of goal_id on public.goal_targets
  for each row execute function private.tg_derive_ws('goals','goal_id');

-- dependência precisa ser do mesmo workspace
create function private.tg_dep_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select workspace_id from public.tasks where id = new.depends_on_id) is distinct from new.workspace_id then
    raise exception 'dependência entre workspaces diferentes';
  end if;
  return new;
end $$;
create trigger b_dep_check before insert or update on public.task_dependencies
  for each row execute function private.tg_dep_check();

-- ===== tarefas: antes =====
create function private.tg_tasks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  new.updated_at := now();
  if new.status_id is null then
    select s.id into new.status_id from public.statuses s
      join public.lists l on l.space_id = s.space_id
      where l.id = new.list_id and s.type = 'open'
      order by s.position limit 1;
  end if;
  if tg_op = 'INSERT' or new.status_id is distinct from old.status_id then
    select type into st from public.statuses where id = new.status_id;
    if st in ('done','closed') then
      new.completed_at := coalesce(new.completed_at, now());
    else
      new.completed_at := null;
    end if;
  end if;
  if new.parent_id is not null and
     (select workspace_id from public.tasks where id = new.parent_id) is distinct from new.workspace_id then
    raise exception 'subtarefa precisa estar no mesmo workspace';
  end if;
  return new;
end $$;
create trigger b_before before insert or update on public.tasks
  for each row execute function private.tg_tasks_before();

-- ===== automações =====
create function private.run_automation(a public.automations, tid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  case a.action_type
    when 'set_priority' then
      update public.tasks set priority = (a.action_config->>'priority')::smallint where id = tid;
    when 'set_status' then
      update public.tasks set status_id = (a.action_config->>'status_id')::uuid where id = tid;
    when 'assign' then
      insert into public.task_assignees(task_id, user_id)
        values (tid, (a.action_config->>'user_id')::uuid) on conflict do nothing;
    when 'add_tag' then
      insert into public.task_tags(task_id, tag_id)
        values (tid, (a.action_config->>'tag_id')::uuid) on conflict do nothing;
    when 'set_due_in_days' then
      update public.tasks set due_date = current_date + (a.action_config->>'days')::int where id = tid;
    else null;
  end case;
end $$;

-- ===== tarefas: depois (atividade, automações, recorrência) =====
create function private.tg_tasks_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  a public.automations;
  iv interval;
  nid uuid;
  uid uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    insert into public.activity(workspace_id, task_id, user_id, action, detail)
    values (new.workspace_id, new.id, uid, 'created', jsonb_build_object('title', new.title));
  else
    if new.status_id is distinct from old.status_id then
      insert into public.activity(workspace_id, task_id, user_id, action, detail)
      values (new.workspace_id, new.id, uid, 'status', jsonb_build_object(
        'from', (select name from public.statuses where id = old.status_id),
        'to', (select name from public.statuses where id = new.status_id)));
    end if;
    if new.priority is distinct from old.priority then
      insert into public.activity(workspace_id, task_id, user_id, action, detail)
      values (new.workspace_id, new.id, uid, 'priority', jsonb_build_object('from', old.priority, 'to', new.priority));
    end if;
    if new.due_date is distinct from old.due_date then
      insert into public.activity(workspace_id, task_id, user_id, action, detail)
      values (new.workspace_id, new.id, uid, 'due_date', jsonb_build_object('from', old.due_date, 'to', new.due_date));
    end if;
    if new.title is distinct from old.title then
      insert into public.activity(workspace_id, task_id, user_id, action, detail)
      values (new.workspace_id, new.id, uid, 'title', jsonb_build_object('from', old.title, 'to', new.title));
    end if;
  end if;

  if pg_trigger_depth() = 1 then
    for a in
      select * from public.automations au
      where au.workspace_id = new.workspace_id and au.enabled
        and (au.list_id is null or au.list_id = new.list_id)
        and (
          (tg_op = 'INSERT' and au.trigger_type = 'task_created')
          or (tg_op = 'UPDATE' and au.trigger_type = 'status_changed'
              and new.status_id is distinct from old.status_id
              and (au.trigger_config->>'status_id')::uuid = new.status_id)
        )
    loop
      perform private.run_automation(a, new.id);
    end loop;

    if tg_op = 'UPDATE' and new.recurrence is not null and new.completed_at is not null
       and old.completed_at is null and new.parent_id is null then
      iv := case new.recurrence
        when 'daily' then interval '1 day'
        when 'weekly' then interval '7 days'
        when 'biweekly' then interval '14 days'
        when 'monthly' then interval '1 month'
        else interval '1 year' end;
      insert into public.tasks(list_id, title, description, priority, start_date, due_date,
                               time_estimate, points, recurrence, created_by)
      values (new.list_id, new.title, new.description, new.priority,
              (new.start_date + iv)::date, (coalesce(new.due_date, current_date) + iv)::date,
              new.time_estimate, new.points, new.recurrence, new.created_by)
      returning id into nid;
      insert into public.task_assignees(task_id, user_id)
        select nid, user_id from public.task_assignees where task_id = new.id;
      insert into public.task_tags(task_id, tag_id)
        select nid, tag_id from public.task_tags where task_id = new.id;
      update public.tasks set recurrence = null where id = new.id;
    end if;
  end if;
  return null;
end $$;
create trigger c_after after insert or update on public.tasks
  for each row execute function private.tg_tasks_after();

-- ===== notificações =====
create function private.tg_assignee_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = new.task_id;
  if new.user_id is distinct from (select auth.uid()) then
    insert into public.notifications(user_id, workspace_id, task_id, type, body)
    values (new.user_id, new.workspace_id, new.task_id, 'assigned',
            'Você foi atribuído à tarefa "' || t.title || '"');
  end if;
  insert into public.activity(workspace_id, task_id, user_id, action, detail)
  values (new.workspace_id, new.task_id, (select auth.uid()), 'assigned',
          jsonb_build_object('user_id', new.user_id));
  return null;
end $$;
create trigger c_notify after insert on public.task_assignees
  for each row execute function private.tg_assignee_notify();

create function private.tg_comment_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.tasks; author text;
begin
  select * into t from public.tasks where id = new.task_id;
  select name into author from public.profiles where id = new.user_id;
  insert into public.notifications(user_id, workspace_id, task_id, type, body)
  select distinct u, new.workspace_id, new.task_id, 'comment',
         coalesce(author, 'Alguém') || ' comentou em "' || t.title || '"'
  from (
    select user_id as u from public.task_assignees where task_id = new.task_id
    union select t.created_by
  ) x
  where u is not null and u <> new.user_id;
  insert into public.activity(workspace_id, task_id, user_id, action, detail)
  values (new.workspace_id, new.task_id, new.user_id, 'comment', '{}'::jsonb);
  return null;
end $$;
create trigger c_after after insert on public.comments
  for each row execute function private.tg_comment_after();

-- ===== timer: apenas um em andamento por usuário =====
create function private.tg_time_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.ended_at is null then
    update public.time_entries
      set ended_at = now(), seconds = greatest(0, extract(epoch from (now() - started_at))::int)
      where user_id = new.user_id and ended_at is null;
  end if;
  return new;
end $$;
create trigger b_time before insert on public.time_entries
  for each row execute function private.tg_time_before();

-- ===== updated_at em docs =====
create function private.tg_touch() returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger b_touch before update on public.docs
  for each row execute function private.tg_touch();

-- ===== status padrão ao criar espaço =====
create function private.tg_space_defaults() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.statuses(workspace_id, space_id, name, color, type, position) values
    (new.workspace_id, new.id, 'A fazer', '#9ca3af', 'open', 1),
    (new.workspace_id, new.id, 'Em andamento', '#3b82f6', 'active', 2),
    (new.workspace_id, new.id, 'Em revisão', '#a855f7', 'active', 3),
    (new.workspace_id, new.id, 'Concluído', '#22c55e', 'done', 4);
  return null;
end $$;
create trigger c_defaults after insert on public.spaces
  for each row execute function private.tg_space_defaults();

-- ===== novo usuário: perfil + convites pendentes =====
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, email, name, color) values (
    new.id, new.email,
    coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)),
    (array['#7c3aed','#2563eb','#059669','#d97706','#dc2626','#db2777','#0891b2','#4f46e5'])[1 + floor(random() * 8)::int]);
  insert into public.workspace_members(workspace_id, user_id, role)
    select workspace_id, new.id, role from public.workspace_invites
    where lower(email) = lower(new.email) on conflict do nothing;
  delete from public.workspace_invites where lower(email) = lower(new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ===== RLS =====
do $$
declare t text;
begin
  foreach t in array array['spaces','folders','lists','statuses','tasks','task_assignees','tags','task_tags',
    'checklists','checklist_items','task_dependencies','custom_fields','task_field_values','task_attachments',
    'docs','goals','goal_targets','automations'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.is_member(workspace_id))', t||'_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (private.can_write(workspace_id))', t||'_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (private.can_write(workspace_id)) with check (private.can_write(workspace_id))', t||'_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (private.can_write(workspace_id))', t||'_del', t);
  end loop;
end $$;

alter table public.profiles enable row level security;
create policy profiles_sel on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_workspace(id));
create policy profiles_ins on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_upd on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

alter table public.workspaces enable row level security;
create policy ws_sel on public.workspaces for select to authenticated
  using (private.is_member(id) or owner_id = (select auth.uid()));
create policy ws_ins on public.workspaces for insert to authenticated with check (owner_id = (select auth.uid()));
create policy ws_upd on public.workspaces for update to authenticated
  using (private.is_admin(id)) with check (private.is_admin(id));
create policy ws_del on public.workspaces for delete to authenticated using (owner_id = (select auth.uid()));

alter table public.workspace_members enable row level security;
create policy wm_sel on public.workspace_members for select to authenticated using (private.is_member(workspace_id));
create policy wm_upd on public.workspace_members for update to authenticated
  using (private.is_admin(workspace_id)) with check (private.is_admin(workspace_id));
create policy wm_del on public.workspace_members for delete to authenticated
  using (private.is_admin(workspace_id) or user_id = (select auth.uid()));

alter table public.workspace_invites enable row level security;
create policy wi_sel on public.workspace_invites for select to authenticated using (private.is_admin(workspace_id));
create policy wi_del on public.workspace_invites for delete to authenticated using (private.is_admin(workspace_id));

alter table public.comments enable row level security;
create policy comments_sel on public.comments for select to authenticated using (private.is_member(workspace_id));
create policy comments_ins on public.comments for insert to authenticated
  with check (private.is_member(workspace_id) and user_id = (select auth.uid()));
create policy comments_upd on public.comments for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy comments_del on public.comments for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_admin(workspace_id));

alter table public.time_entries enable row level security;
create policy te_sel on public.time_entries for select to authenticated using (private.is_member(workspace_id));
create policy te_ins on public.time_entries for insert to authenticated
  with check (private.can_write(workspace_id) and user_id = (select auth.uid()));
create policy te_upd on public.time_entries for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy te_del on public.time_entries for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_admin(workspace_id));

alter table public.activity enable row level security;
create policy activity_sel on public.activity for select to authenticated using (private.is_member(workspace_id));

alter table public.notifications enable row level security;
create policy notif_sel on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notif_upd on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notif_del on public.notifications for delete to authenticated using (user_id = (select auth.uid()));

-- ===== RPCs =====
create function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare ws uuid; sp uuid; uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'não autenticado'; end if;
  insert into public.workspaces(name, owner_id) values (p_name, uid) returning id into ws;
  insert into public.workspace_members(workspace_id, user_id, role) values (ws, uid, 'owner');
  insert into public.spaces(workspace_id, name, color, icon, position)
    values (ws, 'Geral', '#7c3aed', '🏠', 1) returning id into sp;
  insert into public.lists(space_id, name, position) values (sp, 'Minhas tarefas', 1);
  return ws;
end $$;

create function public.invite_member(p_workspace uuid, p_email text, p_role text default 'member') returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not private.is_admin(p_workspace) then raise exception 'sem permissão'; end if;
  if p_role not in ('admin','member','guest') then raise exception 'papel inválido'; end if;
  select id into uid from public.profiles where lower(email) = lower(p_email);
  if uid is not null then
    insert into public.workspace_members(workspace_id, user_id, role) values (p_workspace, uid, p_role)
      on conflict do nothing;
    return 'added';
  end if;
  insert into public.workspace_invites(workspace_id, email, role) values (p_workspace, lower(p_email), p_role)
    on conflict (workspace_id, email) do update set role = excluded.role;
  return 'invited';
end $$;

revoke execute on function public.create_workspace(text) from public, anon;
revoke execute on function public.invite_member(uuid, text, text) from public, anon;
grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.invite_member(uuid, text, text) to authenticated;

-- ===== realtime =====
alter table public.tasks replica identity full;
alter table public.task_assignees replica identity full;
alter table public.task_tags replica identity full;
alter table public.comments replica identity full;
alter table public.checklists replica identity full;
alter table public.checklist_items replica identity full;
alter table public.time_entries replica identity full;
alter table public.task_dependencies replica identity full;
alter table public.task_field_values replica identity full;
alter table public.task_attachments replica identity full;
alter table public.spaces replica identity full;
alter table public.folders replica identity full;
alter table public.lists replica identity full;
alter table public.statuses replica identity full;
alter table public.docs replica identity full;
alter table public.goals replica identity full;
alter table public.goal_targets replica identity full;
alter table public.tags replica identity full;
alter table public.custom_fields replica identity full;
alter table public.automations replica identity full;
alter table public.workspace_members replica identity full;
alter table public.notifications replica identity full;
alter table public.activity replica identity full;

alter publication supabase_realtime add table
  public.tasks, public.task_assignees, public.task_tags, public.comments, public.checklists,
  public.checklist_items, public.time_entries, public.task_dependencies, public.task_field_values,
  public.task_attachments, public.spaces, public.folders, public.lists, public.statuses, public.docs,
  public.goals, public.goal_targets, public.tags, public.custom_fields, public.automations,
  public.workspace_members, public.notifications, public.activity;

-- ===== storage de anexos =====
insert into storage.buckets (id, name, public, file_size_limit)
values ('attachments', 'attachments', false, 52428800) on conflict (id) do nothing;

create policy attachments_rw on storage.objects for all to authenticated
  using (case when bucket_id = 'attachments' then private.is_member(((storage.foldername(name))[1])::uuid) else false end)
  with check (case when bucket_id = 'attachments' then private.can_write(((storage.foldername(name))[1])::uuid) else false end);
