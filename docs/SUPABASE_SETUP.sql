-- Run this SQL inside your Supabase Project -> SQL Editor

create table if not exists public.contact_messages (
  id bigint generated always as identity primary key,
  full_name text not null,
  email text not null,
  subject text not null,
  message text not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (recommended)
alter table public.contact_messages enable row level security;

-- Allow inserts from Vercel serverless API (or anon key if used)
create policy "Allow public contact inserts"
  on public.contact_messages
  for insert
  to anon, authenticated
  with check (true);
