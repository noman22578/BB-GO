create extension if not exists pgcrypto;

alter table public.profiles
  add column if not exists username text,
  add column if not exists bio text not null default '',
  add column if not exists is_private boolean not null default false;

update public.profiles
set username = 'user_' || substr(replace(id::text, '-', ''), 1, 16)
where username is null or btrim(username) = '';

alter table public.profiles alter column username set not null;
create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username));

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_username_format_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_username_format_check
      check (username ~ '^[A-Za-z0-9_]{3,24}$');
  end if;
end;
$$;

create table if not exists public.app_roles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'moderator', 'user')),
  created_at timestamptz not null default now()
);

create table if not exists public.owner_bootstrap (
  id boolean primary key default true check (id),
  owner_user_id uuid unique references public.profiles(id),
  locked_at timestamptz,
  created_at timestamptz not null default now()
);

insert into public.owner_bootstrap (id) values (true) on conflict (id) do nothing;

insert into public.app_roles (user_id, role)
select id, 'user' from public.profiles
on conflict (user_id) do nothing;

alter table public.posts
  add column if not exists comment_count integer not null default 0,
  add column if not exists view_count bigint not null default 0,
  add column if not exists moderation_status text not null default 'approved';

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists comments_post_created_idx
  on public.comments (post_id, created_at desc);

create table if not exists public.saved_posts (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.chat_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create index if not exists posts_feed_created_idx
  on public.posts (moderation_status, created_at desc);
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);
create index if not exists messages_sender_created_idx
  on public.messages (sender_id, created_at desc);

alter table public.conversations
  add column if not exists last_message_at timestamptz not null default now();

alter table public.profiles enable row level security;
alter table public.app_roles enable row level security;
alter table public.owner_bootstrap enable row level security;
alter table public.comments enable row level security;
alter table public.saved_posts enable row level security;
alter table public.chat_blocks enable row level security;

drop policy if exists "Profiles are public" on public.profiles;
create policy "Profiles are public"
  on public.profiles for select using (true);

drop policy if exists "Users update own profile" on public.profiles;
create policy "Users update own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "Users read own role" on public.app_roles;
create policy "Users read own role"
  on public.app_roles for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Posts are public" on public.posts;
drop policy if exists "Approved posts are visible" on public.posts;
create policy "Approved posts are visible"
  on public.posts for select
  using (moderation_status = 'approved' or user_id = auth.uid());

drop policy if exists "Users create own posts" on public.posts;
create policy "Users create own posts"
  on public.posts for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users update own posts" on public.posts;
create policy "Users update own posts"
  on public.posts for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own posts" on public.posts;
create policy "Users delete own posts"
  on public.posts for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Comments are visible" on public.comments;
create policy "Comments are visible"
  on public.comments for select using (true);

drop policy if exists "Authenticated users add comments" on public.comments;
create policy "Authenticated users add comments"
  on public.comments for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own comments" on public.comments;
create policy "Users delete own comments"
  on public.comments for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users manage own saved posts" on public.saved_posts;
create policy "Users manage own saved posts"
  on public.saved_posts for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own chat blocks" on public.chat_blocks;
create policy "Users manage own chat blocks"
  on public.chat_blocks for all to authenticated
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);

create or replace function public.can_access_conversation(target_conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_participants
    where conversation_id = target_conversation and user_id = auth.uid()
  ) and not exists (
    select 1
    from public.conversation_participants other_party
    join public.chat_blocks blocked
      on (blocked.blocker_id = auth.uid() and blocked.blocked_id = other_party.user_id)
      or (blocked.blocker_id = other_party.user_id and blocked.blocked_id = auth.uid())
    where other_party.conversation_id = target_conversation
      and other_party.user_id <> auth.uid()
  );
$$;

drop policy if exists "Participants read membership" on public.conversation_participants;
create policy "Participants read conversation membership"
  on public.conversation_participants for select to authenticated
  using (public.can_access_conversation(conversation_id));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_username text;
begin
  requested_username := lower(coalesce(
    nullif(btrim(new.raw_user_meta_data->>'username'), ''),
    'user_' || substr(replace(new.id::text, '-', ''), 1, 16)
  ));

  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    requested_username,
    coalesce(nullif(btrim(new.raw_user_meta_data->>'display_name'), ''), requested_username)
  );

  insert into public.app_roles (user_id, role) values (new.id, 'user')
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.is_bbgo_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_roles
    where user_id = auth.uid() and role in ('owner', 'admin', 'moderator')
  );
$$;

create or replace function public.create_chat_with(target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  chat_id uuid;
begin
  if current_user_id is null or target_user is null or target_user = current_user_id then
    raise exception 'Invalid chat participant';
  end if;
  if not exists (select 1 from public.profiles where id = target_user) then
    raise exception 'User not found';
  end if;
  if exists (
    select 1 from public.chat_blocks
    where (blocker_id = current_user_id and blocked_id = target_user)
       or (blocker_id = target_user and blocked_id = current_user_id)
  ) then
    raise exception 'Chat is unavailable';
  end if;

  select c.id into chat_id
  from public.conversations c
  join public.conversation_participants a on a.conversation_id = c.id and a.user_id = current_user_id
  join public.conversation_participants b on b.conversation_id = c.id and b.user_id = target_user
  where c.last_message_at > now() - interval '3 hours'
  limit 1;

  if chat_id is null then
    delete from public.messages m
    using public.conversations expired
    where m.conversation_id = expired.id
      and expired.last_message_at <= now() - interval '3 hours'
      and exists (
        select 1 from public.conversation_participants a
        where a.conversation_id = expired.id and a.user_id = current_user_id
      )
      and exists (
        select 1 from public.conversation_participants b
        where b.conversation_id = expired.id and b.user_id = target_user
      );
    insert into public.conversations default values returning id into chat_id;
    insert into public.conversation_participants (conversation_id, user_id)
    values (chat_id, current_user_id), (chat_id, target_user);
  end if;
  return chat_id;
end;
$$;

create or replace function public.send_chat_message(target_user uuid, message_body text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  current_user_id uuid := auth.uid();
  chat_id uuid;
  sent_today integer;
begin
  if current_user_id is null or char_length(btrim(message_body)) not between 1 and 4000 then
    raise exception 'Message must contain 1 to 4000 characters';
  end if;
  perform pg_advisory_xact_lock(
    hashtextextended(current_user_id::text || ':' || current_date::text, 0)
  );
  if exists (
    select 1 from public.chat_blocks
    where (blocker_id = current_user_id and blocked_id = target_user)
       or (blocker_id = target_user and blocked_id = current_user_id)
  ) then
    raise exception 'Chat is unavailable';
  end if;

  select count(*) into sent_today
  from public.messages
  where sender_id = current_user_id
    and created_at >= date_trunc('day', now());
  if sent_today >= 120 then
    raise exception 'Daily message limit reached';
  end if;

  chat_id := public.create_chat_with(target_user);
  delete from public.messages
  where conversation_id = chat_id
    and created_at < now() - interval '3 hours';
  insert into public.messages (conversation_id, sender_id, body)
  values (chat_id, current_user_id, btrim(message_body));
  update public.conversations set last_message_at = now() where id = chat_id;
  return chat_id;
end;
$$;

revoke all on function public.create_chat_with(uuid) from public;
revoke all on function public.send_chat_message(uuid, text) from public;
grant execute on function public.create_chat_with(uuid) to authenticated;
grant execute on function public.send_chat_message(uuid, text) to authenticated;

create or replace function public.claim_owner_role(target_owner uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed uuid;
begin
  update public.owner_bootstrap
  set owner_user_id = target_owner, locked_at = now()
  where id = true and locked_at is null
  returning owner_user_id into claimed;

  if claimed is null then
    return false;
  end if;

  insert into public.app_roles (user_id, role)
  values (target_owner, 'owner')
  on conflict (user_id) do update set role = 'owner';
  return true;
end;
$$;

revoke all on function public.claim_owner_role(uuid) from public, anon, authenticated;
grant execute on function public.claim_owner_role(uuid) to service_role;

drop policy if exists "Participants read messages" on public.messages;
create policy "Participants read unexpired messages"
  on public.messages for select to authenticated
  using (
    exists (
      select 1
      from public.conversation_participants cp
      join public.conversations c on c.id = cp.conversation_id
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
        and c.last_message_at > now() - interval '3 hours'
        and public.can_access_conversation(messages.conversation_id)
    )
  );

drop policy if exists "Participants send messages" on public.messages;

create or replace function public.enforce_daily_comment_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  comments_today integer;
begin
  perform pg_advisory_xact_lock(
    hashtextextended(new.user_id::text || ':' || new.post_id::text, 0)
  );
  select count(*) into comments_today
  from public.comments
  where user_id = new.user_id
    and post_id = new.post_id
    and created_at >= now() - interval '24 hours';

  if comments_today >= 120 then
    raise exception 'Daily comment limit reached for this post';
  end if;
  return new;
end;
$$;

drop trigger if exists comments_daily_limit on public.comments;
create trigger comments_daily_limit
  before insert on public.comments
  for each row execute procedure public.enforce_daily_comment_limit();

create or replace function public.refresh_post_comment_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_post uuid;
begin
  if tg_op = 'DELETE' then
    target_post := old.post_id;
  else
    target_post := new.post_id;
  end if;
  update public.posts
  set comment_count = (select count(*) from public.comments where post_id = target_post)
  where id = target_post;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists post_comment_count_trigger on public.comments;
create trigger post_comment_count_trigger
  after insert or delete on public.comments
  for each row execute procedure public.refresh_post_comment_count();

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "Public avatar media" on storage.objects;
create policy "Public avatar media"
  on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists "Authenticated avatar upload" on storage.objects;
create policy "Authenticated avatar upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Authenticated post upload" on storage.objects;
drop policy if exists "Users upload post media" on storage.objects;
create policy "Authenticated post upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'posts' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.refresh_post_like_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    update public.posts
    set like_count = (select count(*) from public.post_likes where post_id = old.post_id)
    where id = old.post_id;
    return old;
  end if;
  update public.posts
  set like_count = (select count(*) from public.post_likes where post_id = new.post_id)
  where id = new.post_id;
  return new;
end;
$$;

create table if not exists public.ai_usage (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  message_count integer not null default 0 check (message_count >= 0 and message_count <= 15),
  reset_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ai_usage
  add column if not exists reset_at timestamptz not null default (now() + interval '24 hours');

alter table public.ai_usage enable row level security;

drop policy if exists "Users read own ai usage" on public.ai_usage;
create policy "Users read own ai usage"
  on public.ai_usage for select to authenticated
  using (auth.uid() = user_id);

create or replace function public.consume_ai_message()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
  current_reset_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  select message_count, reset_at
    into current_count, current_reset_at
  from public.ai_usage
  where user_id = auth.uid();

  if coalesce(current_reset_at, now()) <= now() then
    current_count := 0;
    insert into public.ai_usage (user_id, message_count, reset_at)
    values (auth.uid(), 0, now() + interval '24 hours')
    on conflict (user_id) do update
      set message_count = 0,
          reset_at = now() + interval '24 hours',
          updated_at = now();
  end;

  if coalesce(current_count, 0) >= 15 then
    raise exception 'AI message limit reached';
  end if;
  insert into public.ai_usage (user_id, message_count)
  values (auth.uid(), 1)
  on conflict (user_id) do update
    set message_count = public.ai_usage.message_count + 1,
        updated_at = now();
  return true;
end;
$$;

revoke all on function public.consume_ai_message() from public, anon;
grant execute on function public.consume_ai_message() to authenticated;

create or replace function public.refund_ai_message()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  update public.ai_usage
  set message_count = greatest(message_count - 1, 0),
      updated_at = now()
  where user_id = auth.uid();
  return true;
end;
$$;

revoke all on function public.refund_ai_message() from public, anon;
grant execute on function public.refund_ai_message() to authenticated;

create or replace function public.prevent_owner_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.email is distinct from new.email
     and exists (
       select 1 from public.app_roles
       where user_id = old.id and role = 'owner'
     ) then
    raise exception 'Owner email is permanently locked';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_owner_email on auth.users;
create trigger protect_owner_email
  before update of email on auth.users
  for each row execute procedure public.prevent_owner_email_change();
