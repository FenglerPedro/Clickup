-- FenglerUp: schema base
create schema if not exists private;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '',
  color text not null default '#7c3aed',
  created_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member','guest')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.workspace_invites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role text not null default 'member' check (role in ('admin','member','guest')),
  invited_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (workspace_id, email)
);

create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  color text not null default '#7c3aed',
  icon text,
  position double precision not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  space_id uuid not null references public.spaces(id) on delete cascade,
  name text not null,
  position double precision not null default 0,
  created_at timestamptz not null default now()
);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  space_id uuid not null references public.spaces(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete cascade,
  name text not null,
  color text,
  description text not null default '',
  position double precision not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.statuses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  space_id uuid not null references public.spaces(id) on delete cascade,
  name text not null,
  color text not null default '#9ca3af',
  type text not null default 'active' check (type in ('open','active','done','closed')),
  position double precision not null default 0,
  created_at timestamptz not null default now()
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  num bigint generated always as identity,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  list_id uuid not null references public.lists(id) on delete cascade,
  parent_id uuid references public.tasks(id) on delete cascade,
  title text not null,
  description text not null default '',
  status_id uuid references public.statuses(id) on delete set null,
  priority smallint not null default 0 check (priority between 0 and 4),
  start_date date,
  due_date date,
  time_estimate integer,
  points numeric,
  recurrence text check (recurrence in ('daily','weekly','biweekly','monthly','yearly')),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  position double precision not null default extract(epoch from clock_timestamp()),
  completed_at timestamptz,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  primary key (task_id, user_id)
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  color text not null default '#6366f1',
  unique (workspace_id, name)
);

create table public.task_tags (
  task_id uuid not null references public.tasks(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  primary key (task_id, tag_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);

create table public.checklists (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  title text not null default 'Checklist',
  position double precision not null default 0
);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  checklist_id uuid not null references public.checklists(id) on delete cascade,
  text text not null,
  done boolean not null default false,
  position double precision not null default 0
);

create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  seconds integer not null default 0,
  note text not null default '',
  billable boolean not null default false
);

create table public.task_dependencies (
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_id uuid not null references public.tasks(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  primary key (task_id, depends_on_id),
  check (task_id <> depends_on_id)
);

create table public.custom_fields (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  type text not null check (type in ('text','number','money','date','select','checkbox','url','email','phone')),
  options jsonb not null default '[]'::jsonb,
  position double precision not null default 0
);

create table public.task_field_values (
  task_id uuid not null references public.tasks(id) on delete cascade,
  field_id uuid not null references public.custom_fields(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  value jsonb,
  primary key (task_id, field_id)
);

create table public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  name text not null,
  path text not null,
  size bigint,
  mime text,
  created_at timestamptz not null default now()
);

create table public.docs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  space_id uuid references public.spaces(id) on delete set null,
  parent_id uuid references public.docs(id) on delete cascade,
  title text not null default 'Sem título',
  icon text,
  content text not null default '',
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  color text not null default '#7c3aed',
  due_date date,
  owner_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.goal_targets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  name text not null,
  kind text not null default 'number' check (kind in ('number','currency','boolean','list')),
  start_value numeric not null default 0,
  current_value numeric not null default 0,
  target_value numeric not null default 100,
  list_id uuid references public.lists(id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.automations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  list_id uuid references public.lists(id) on delete cascade,
  name text not null default 'Automação',
  trigger_type text not null check (trigger_type in ('status_changed','task_created')),
  trigger_config jsonb not null default '{}'::jsonb,
  action_type text not null check (action_type in ('set_priority','set_status','assign','add_tag','set_due_in_days')),
  action_config jsonb not null default '{}'::jsonb,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete cascade,
  type text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- índices
create index on public.workspaces (owner_id);
create index on public.workspace_members (user_id);
create index on public.workspace_invites (lower(email));
create index on public.spaces (workspace_id);
create index on public.folders (workspace_id);
create index on public.folders (space_id);
create index on public.lists (workspace_id);
create index on public.lists (space_id);
create index on public.lists (folder_id);
create index on public.statuses (workspace_id);
create index on public.statuses (space_id);
create index on public.tasks (workspace_id);
create index on public.tasks (list_id);
create index on public.tasks (parent_id);
create index on public.tasks (status_id);
create index on public.tasks (created_by);
create index on public.tasks (due_date);
create index on public.task_assignees (user_id);
create index on public.task_assignees (workspace_id);
create index on public.tags (workspace_id);
create index on public.task_tags (tag_id);
create index on public.task_tags (workspace_id);
create index on public.comments (task_id);
create index on public.comments (workspace_id);
create index on public.comments (user_id);
create index on public.checklists (task_id);
create index on public.checklists (workspace_id);
create index on public.checklist_items (checklist_id);
create index on public.checklist_items (workspace_id);
create index on public.time_entries (task_id);
create index on public.time_entries (workspace_id);
create index on public.time_entries (user_id);
create unique index time_entries_one_running on public.time_entries (user_id) where ended_at is null;
create index on public.task_dependencies (depends_on_id);
create index on public.task_dependencies (workspace_id);
create index on public.custom_fields (workspace_id);
create index on public.task_field_values (field_id);
create index on public.task_field_values (workspace_id);
create index on public.task_attachments (task_id);
create index on public.task_attachments (workspace_id);
create index on public.task_attachments (user_id);
create index on public.docs (workspace_id);
create index on public.docs (space_id);
create index on public.docs (parent_id);
create index on public.docs (created_by);
create index on public.goals (workspace_id);
create index on public.goals (owner_id);
create index on public.goal_targets (workspace_id);
create index on public.goal_targets (goal_id);
create index on public.goal_targets (list_id);
create index on public.automations (workspace_id);
create index on public.automations (list_id);
create index on public.activity (workspace_id);
create index on public.activity (task_id);
create index on public.activity (user_id);
create index on public.notifications (user_id, read);
create index on public.notifications (workspace_id);
create index on public.notifications (task_id);
