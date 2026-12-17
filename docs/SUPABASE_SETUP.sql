-- Applied via Supabase migration `create_syncdesk_tables`

create table if not exists public.contact_messages (
  id bigint generated always as identity primary key,
  full_name text not null check (char_length(trim(full_name)) between 2 and 100),
  email text not null check (char_length(trim(email)) between 3 and 160),
  subject text not null check (char_length(trim(subject)) between 3 and 150),
  message text not null check (char_length(trim(message)) between 10 and 2000),
  status text not null default 'new' check (status in ('new', 'reviewed', 'archived')),
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_messages_created_at
  on public.contact_messages (created_at desc);

alter table public.contact_messages enable row level security;

grant usage on schema public to anon, authenticated;
grant insert on table public.contact_messages to anon, authenticated;

create policy "Allow public contact inserts"
  on public.contact_messages
  for insert
  to anon, authenticated
  with check (
    char_length(trim(full_name)) between 2 and 100
    and char_length(trim(email)) between 3 and 160
    and char_length(trim(subject)) between 3 and 150
    and char_length(trim(message)) between 10 and 2000
  );

create table if not exists public.app_releases (
  id bigint generated always as identity primary key,
  platform text not null check (platform in ('windows', 'android')),
  version text not null,
  format text not null,
  status text not null,
  download_url text,
  notes text,
  is_latest boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_app_releases_platform_latest
  on public.app_releases (platform, is_latest);

alter table public.app_releases enable row level security;

grant select on table public.app_releases to anon, authenticated;

create policy "Allow public release reads"
  on public.app_releases
  for select
  to anon, authenticated
  using (true);
