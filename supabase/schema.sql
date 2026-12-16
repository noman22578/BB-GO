create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  updated_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  caption text not null default '',
  kind text not null default 'post' check (kind in ('post', 'short')),
  media_url text,
  media_type text,
  like_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.refresh_post_like_count()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    update public.posts set like_count = (select count(*) from public.post_likes where post_id = old.post_id)
    where id = old.post_id;
    return old;
  end;
  update public.posts set like_count = (select count(*) from public.post_likes where post_id = new.post_id)
  where id = new.post_id;
  return new;
end;
$$;

drop trigger if exists post_like_count_trigger on public.post_likes;
create trigger post_like_count_trigger
  after insert or delete on public.post_likes
  for each row execute procedure public.refresh_post_like_count();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.follows enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

create policy "Profiles are public" on public.profiles for select using (true);
create policy "Users update own profile" on public.profiles for update using (auth.uid() = id);
create policy "Posts are public" on public.posts for select using (true);
create policy "Users create posts" on public.posts for insert to authenticated with check (auth.uid() = user_id);
create policy "Users update own posts" on public.posts for update using (auth.uid() = user_id);
create policy "Users delete own posts" on public.posts for delete using (auth.uid() = user_id);
create policy "Likes are public" on public.post_likes for select using (true);
create policy "Users manage own likes" on public.post_likes for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Follows are public" on public.follows for select using (true);
create policy "Users manage own follows" on public.follows for all to authenticated
  using (auth.uid() = follower_id) with check (auth.uid() = follower_id);

create policy "Participants read conversations" on public.conversations for select to authenticated
  using (exists (
    select 1 from public.conversation_participants
    where conversation_id = conversations.id and user_id = auth.uid()
  ));
create policy "Participants read membership" on public.conversation_participants for select to authenticated
  using (user_id = auth.uid());
create policy "Participants read messages" on public.messages for select to authenticated
  using (exists (
    select 1 from public.conversation_participants
    where conversation_id = messages.conversation_id and user_id = auth.uid()
  ));
create policy "Participants send messages" on public.messages for insert to authenticated
  with check (auth.uid() = sender_id and exists (
    select 1 from public.conversation_participants
    where conversation_id = messages.conversation_id and user_id = auth.uid()
  ));

insert into storage.buckets (id, name, public)
values ('posts', 'posts', true)
on conflict (id) do update set public = true;

create policy "Public post media" on storage.objects for select using (bucket_id = 'posts');
create policy "Users upload post media" on storage.objects for insert to authenticated
  with check (bucket_id = 'posts');
