begin;

create schema if not exists micro_empaques;

create table if not exists micro_empaques.access_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  description text not null default '' check (length(description) <= 300),
  permissions text[] not null default '{}',
  system_admin boolean not null default false
);
create unique index if not exists access_roles_name
  on micro_empaques.access_roles (lower(name));
create unique index if not exists access_roles_single_admin
  on micro_empaques.access_roles (system_admin) where system_admin;

create table if not exists micro_empaques.access_users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  job_title text not null default '' check (length(job_title) <= 120),
  role_id uuid not null references micro_empaques.access_roles (id) on delete restrict,
  active boolean not null default true
);

create table if not exists micro_empaques.access_sessions (
  token_hash text primary key,
  user_id uuid not null references micro_empaques.access_users (id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists access_sessions_user on micro_empaques.access_sessions (user_id);
create index if not exists access_sessions_expiry on micro_empaques.access_sessions (expires_at);

alter table micro_empaques.access_roles enable row level security;
alter table micro_empaques.access_users enable row level security;
alter table micro_empaques.access_sessions enable row level security;
revoke all on micro_empaques.access_roles, micro_empaques.access_users, micro_empaques.access_sessions
  from public, anon, authenticated, service_role;

insert into micro_empaques.access_roles (id, name, description, permissions, system_admin)
values
  ('3bc6b4ce-0a8a-4b36-8275-f60bf3120001', 'Administrador', 'Administra las cuentas, los permisos y la operación de planta.', '{}', true),
  ('3bc6b4ce-0a8a-4b36-8275-f60bf3120002', 'Operación', 'Consulta la planta y actualiza órdenes, asignaciones y producción.', '{plant.read,plant.write}', false),
  ('3bc6b4ce-0a8a-4b36-8275-f60bf3120003', 'Consulta', 'Consulta la información de producción y el catálogo de rutas.', '{plant.read}', false)
on conflict (id) do nothing;

commit;
