-- Supabase Schema for Vietnamese Voice Partner
-- Run this in the Supabase SQL Editor

-- Profiles table (extends auth.users)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text,
  role text check (role in ('student', 'teacher')) default 'student',
  voice_preference text check (voice_preference in ('northern', 'southern')) default 'northern',
  created_at timestamptz default now()
);

-- Enable RLS
alter table public.profiles enable row level security;

-- Profiles policies
create policy "Users can view own profile"
  on public.profiles for select using (auth.uid() = id);
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);
create policy "Teachers can view all profiles"
  on public.profiles for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher')
  );

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'role', 'student')
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Conversation sessions
create table public.sessions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  module_id text not null,
  started_at timestamptz default now(),
  ended_at timestamptz,
  duration_seconds integer default 0,
  error_summary jsonb default '[]'::jsonb
);

alter table public.sessions enable row level security;

create policy "Users can view own sessions"
  on public.sessions for select using (auth.uid() = user_id);
create policy "Users can insert own sessions"
  on public.sessions for insert with check (auth.uid() = user_id);
create policy "Users can update own sessions"
  on public.sessions for update using (auth.uid() = user_id);
create policy "Teachers can view all sessions"
  on public.sessions for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher')
  );

-- Messages within sessions
create table public.messages (
  id uuid default gen_random_uuid() primary key,
  session_id uuid references public.sessions(id) on delete cascade not null,
  role text check (role in ('user', 'assistant')) not null,
  content text not null,
  audio_url text,
  created_at timestamptz default now()
);

alter table public.messages enable row level security;

create policy "Users can view own messages"
  on public.messages for select using (
    exists (select 1 from public.sessions where id = session_id and user_id = auth.uid())
  );
create policy "Users can insert own messages"
  on public.messages for insert with check (
    exists (select 1 from public.sessions where id = session_id and user_id = auth.uid())
  );
create policy "Teachers can view all messages"
  on public.messages for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher')
  );

-- Weekly usage tracking
create table public.weekly_usage (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade not null,
  week_start date not null,
  seconds_used integer default 0,
  unique(user_id, week_start)
);

alter table public.weekly_usage enable row level security;

create policy "Users can view own usage"
  on public.weekly_usage for select using (auth.uid() = user_id);
create policy "Users can upsert own usage"
  on public.weekly_usage for insert with check (auth.uid() = user_id);
create policy "Users can update own usage"
  on public.weekly_usage for update using (auth.uid() = user_id);
create policy "Teachers can view all usage"
  on public.weekly_usage for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role = 'teacher')
  );

-- Helper: get current week start (Monday)
create or replace function current_week_start()
returns date as $$
  select date_trunc('week', current_date)::date;
$$ language sql stable;
