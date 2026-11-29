-- WASLA database schema (Supabase / PostgreSQL)
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'WASLA member',
  stage text default '',
  bio text not null default '',
  skills_teach text[] not null default '{}',
  skills_learn text[] not null default '{}',
  role text not null default 'member' check (role in ('member','admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  topic text not null default 'Other',
  created_at timestamptz not null default now()
);
create index if not exists posts_created_at_idx on public.posts(created_at desc);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 700),
  created_at timestamptz not null default now()
);
create index if not exists comments_post_id_idx on public.comments(post_id, created_at);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(conversation_id,user_id)
);
create index if not exists conversation_members_user_idx on public.conversation_members(user_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_idx on public.messages(conversation_id,created_at);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post','user')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 2 and 1000),
  status text not null default 'pending' check (status in ('pending','reviewed','dismissed')),
  created_at timestamptz not null default now()
);

-- Create a profile automatically after signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id,full_name,stage)
  values(new.id,coalesce(new.raw_user_meta_data->>'full_name','WASLA member'),coalesce(new.raw_user_meta_data->>'stage',''))
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Start or reuse a private one-to-one conversation. Only authenticated users can call it.
create or replace function public.start_conversation(target_user uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare current_user_id uuid := auth.uid(); existing_id uuid; new_id uuid;
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if target_user is null or target_user = current_user_id then raise exception 'Invalid conversation target'; end if;
  if not exists(select 1 from public.profiles where id = target_user) then raise exception 'User not found'; end if;
  select cm1.conversation_id into existing_id
  from public.conversation_members cm1
  join public.conversation_members cm2 on cm1.conversation_id = cm2.conversation_id
  where cm1.user_id = current_user_id and cm2.user_id = target_user
    and (select count(*) from public.conversation_members cm3 where cm3.conversation_id=cm1.conversation_id)=2
  limit 1;
  if existing_id is not null then return existing_id; end if;
  insert into public.conversations default values returning id into new_id;
  insert into public.conversation_members(conversation_id,user_id)
  values(new_id,current_user_id),(new_id,target_user);
  return new_id;
end; $$;
revoke all on function public.start_conversation(uuid) from public;
grant execute on function public.start_conversation(uuid) to authenticated;

-- Helper avoids recursive RLS when checking membership in a conversation.
create or replace function public.is_conversation_member(conversation_uuid uuid, member_uuid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.conversation_members cm where cm.conversation_id=conversation_uuid and cm.user_id=member_uuid);
$$;
grant execute on function public.is_conversation_member(uuid,uuid) to authenticated;

-- RLS is enabled on every user-data table.
alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;

-- Profiles: signed-in members can view public learning profiles; only owners/admins can edit.
drop policy if exists "profiles readable by authenticated" on public.profiles;
create policy "profiles readable by authenticated" on public.profiles for select to authenticated using (true);
drop policy if exists "profile owner updates own" on public.profiles;
create policy "profile owner updates own" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);
-- Prevent members from changing privileged columns such as role through the public API.
revoke update on public.profiles from authenticated;
grant update(full_name,stage,bio,skills_teach,skills_learn,updated_at) on public.profiles to authenticated;

-- Posts and comments.
drop policy if exists "posts readable by authenticated" on public.posts;
create policy "posts readable by authenticated" on public.posts for select to authenticated using (true);
drop policy if exists "members create own posts" on public.posts;
create policy "members create own posts" on public.posts for insert to authenticated with check (auth.uid()=author_id);
drop policy if exists "authors or admins delete posts" on public.posts;
create policy "authors or admins delete posts" on public.posts for delete to authenticated using (auth.uid()=author_id or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'));
drop policy if exists "comments readable by authenticated" on public.comments;
create policy "comments readable by authenticated" on public.comments for select to authenticated using (true);
drop policy if exists "members create own comments" on public.comments;
create policy "members create own comments" on public.comments for insert to authenticated with check (auth.uid()=author_id);

-- Private conversations: only members can read the room, its member list, and messages.
drop policy if exists "members read conversations" on public.conversations;
create policy "members read conversations" on public.conversations for select to authenticated using (public.is_conversation_member(id,auth.uid()));
drop policy if exists "members read own conversation memberships" on public.conversation_members;
create policy "members read own conversation memberships" on public.conversation_members for select to authenticated using (public.is_conversation_member(conversation_id,auth.uid()));
drop policy if exists "members read messages" on public.messages;
create policy "members read messages" on public.messages for select to authenticated using (public.is_conversation_member(conversation_id,auth.uid()));
drop policy if exists "members send messages as self" on public.messages;
create policy "members send messages as self" on public.messages for insert to authenticated with check (auth.uid()=sender_id and public.is_conversation_member(conversation_id,auth.uid()));

-- Reports: users can submit reports; only admins can inspect/update them.
drop policy if exists "members submit reports" on public.reports;
create policy "members submit reports" on public.reports for insert to authenticated with check (auth.uid()=reporter_id);
drop policy if exists "admins read reports" on public.reports;
create policy "admins read reports" on public.reports for select to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'));
drop policy if exists "admins update reports" on public.reports;
create policy "admins update reports" on public.reports for update to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin')) with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin'));

-- Enable realtime for incoming chat messages. If already added, the DO block safely ignores it.
do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;


-- Site-wide visit counter. Counts one visit per browser tab session (approximate visitors).
create table if not exists public.site_stats (
  id integer primary key check (id = 1),
  total_visits bigint not null default 0
);
insert into public.site_stats(id,total_visits) values(1,0)
on conflict (id) do nothing;
alter table public.site_stats enable row level security;
revoke all on public.site_stats from anon, authenticated;

-- Publicly callable counter increment; no visitor identity or personal data is stored.
create or replace function public.record_site_visit()
returns void language sql security definer set search_path = public as $$
  insert into public.site_stats(id,total_visits) values(1,1)
  on conflict (id) do update set total_visits = public.site_stats.total_visits + 1;
$$;
revoke all on function public.record_site_visit() from public;
grant execute on function public.record_site_visit() to anon, authenticated;

-- Only an authenticated administrator can read the aggregate counter.
create or replace function public.get_site_visit_count()
returns bigint language plpgsql security definer set search_path = public as $$
declare result bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Administrator access required';
  end if;
  select total_visits into result from public.site_stats where id = 1;
  return coalesce(result,0);
end; $$;
revoke all on function public.get_site_visit_count() from public;
grant execute on function public.get_site_visit_count() to authenticated;
