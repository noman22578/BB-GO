create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_url text not null,
  media_type text not null,
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now()
);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  type text not null check (type in ('follow', 'like', 'comment', 'message', 'video', 'payment', 'admin')),
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('user', 'post', 'comment', 'story', 'message')),
  target_id uuid not null,
  reason text not null check (char_length(reason) between 3 and 2000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'rejected')),
  resolution_note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  report_id uuid references public.reports(id),
  target_type text not null check (target_type in ('account', 'post', 'comment', 'story')),
  target_id uuid,
  reason text not null check (char_length(reason) between 10 and 4000),
  status text not null default 'open' check (status in ('open', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.video_views (
  post_id uuid not null references public.posts(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  first_viewed_at timestamptz not null default now(),
  last_viewed_at timestamptz not null default now(),
  watch_seconds integer not null default 0 check (watch_seconds >= 0),
  primary key (post_id, viewer_id)
);

create table if not exists public.video_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'processing', 'ready', 'failed')),
  original_url text not null,
  processed_url text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.earnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  month date not null,
  eligible_views bigint not null default 0,
  amount numeric(12,2) not null default 0 check (amount >= 0),
  status text not null default 'calculated' check (status in ('calculated', 'pending', 'approved', 'paid', 'rejected')),
  created_at timestamptz not null default now(),
  unique (user_id, month)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  earning_id uuid not null references public.earnings(id),
  month date not null,
  amount numeric(12,2) not null check (amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'rejected')),
  payment_reference text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (earning_id, month)
);

create table if not exists public.payment_locks (
  month date primary key,
  earning_snapshot jsonb not null default '{}'::jsonb,
  locked_at timestamptz,
  unlocked_at timestamptz,
  unlock_attempt_count integer not null default 0,
  lock_reason text
);

create table if not exists public.leaderboard_monthly (
  month date not null,
  category text not null check (category in ('viewers', 'earners')),
  rank integer not null check (rank between 1 and 7),
  user_id uuid not null references public.profiles(id),
  score numeric(18,2) not null check (score >= 0),
  archived_at timestamptz,
  primary key (month, category, rank)
);

create table if not exists public.official_assets (
  id text primary key,
  asset_hash text,
  storage_path text,
  locked boolean not null default false,
  locked_at timestamptz,
  locked_by uuid references public.profiles(id)
);

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists stories_active_idx on public.stories (expires_at desc, user_id);
create index if not exists notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists video_views_post_idx on public.video_views (post_id);
create index if not exists earnings_month_idx on public.earnings (month, amount desc);
create index if not exists leaderboard_archive_idx on public.leaderboard_monthly (month desc, category, rank);

alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.notifications enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.appeals enable row level security;
alter table public.video_views enable row level security;
alter table public.video_processing_jobs enable row level security;
alter table public.earnings enable row level security;
alter table public.payments enable row level security;
alter table public.payment_locks enable row level security;
alter table public.leaderboard_monthly enable row level security;
alter table public.official_assets enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_logs enable row level security;

drop policy if exists "Active stories" on public.stories;
create policy "Active stories"
  on public.stories for select using (expires_at > now());

drop policy if exists "Users create stories" on public.stories;
create policy "Users create stories"
  on public.stories for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users delete own stories" on public.stories;
create policy "Users delete own stories"
  on public.stories for delete to authenticated
  using (auth.uid() = user_id or public.is_bbgo_admin());

drop policy if exists "Story owners and viewers" on public.story_views;
create policy "Story owners and viewers"
  on public.story_views for select to authenticated
  using (
    viewer_id = auth.uid()
    or exists (select 1 from public.stories where id = story_id and user_id = auth.uid())
  );

drop policy if exists "Users record story views" on public.story_views;
create policy "Users record story views"
  on public.story_views for insert to authenticated
  with check (auth.uid() = viewer_id);

drop policy if exists "Own notifications" on public.notifications;
create policy "Own notifications"
  on public.notifications for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Own blocks" on public.blocks;
create policy "Own blocks"
  on public.blocks for all to authenticated
  using (auth.uid() = blocker_id)
  with check (auth.uid() = blocker_id);

drop policy if exists "Users create reports" on public.reports;
create policy "Users create reports"
  on public.reports for insert to authenticated
  with check (auth.uid() = reporter_id);

drop policy if exists "Admins read reports" on public.reports;
create policy "Admins read reports"
  on public.reports for select to authenticated
  using (public.is_bbgo_admin());

drop policy if exists "Users create appeals" on public.appeals;
create policy "Users create appeals"
  on public.appeals for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Own appeals" on public.appeals;
create policy "Own appeals"
  on public.appeals for select to authenticated
  using (auth.uid() = user_id or public.is_bbgo_admin());

drop policy if exists "Users record unique video views" on public.video_views;
create policy "Users record unique video views"
  on public.video_views for insert to authenticated
  with check (auth.uid() = viewer_id);

drop policy if exists "Creator and admin video analytics" on public.video_views;
create policy "Creator and admin video analytics"
  on public.video_views for select to authenticated
  using (
    public.is_bbgo_admin()
    or exists (select 1 from public.posts where id = post_id and user_id = auth.uid())
  );

drop policy if exists "Public leaderboards" on public.leaderboard_monthly;
create policy "Public leaderboards"
  on public.leaderboard_monthly for select using (true);

drop policy if exists "Own earnings" on public.earnings;
create policy "Own earnings"
  on public.earnings for select to authenticated
  using (auth.uid() = user_id or public.is_bbgo_admin());

drop policy if exists "Admins read payments" on public.payments;
create policy "Admins read payments"
  on public.payments for select to authenticated
  using (public.is_bbgo_admin());

drop policy if exists "Owner and admin official assets" on public.official_assets;
create policy "Owner and admin official assets"
  on public.official_assets for all to authenticated
  using (public.is_bbgo_admin())
  with check (public.is_bbgo_admin());

drop policy if exists "Owner and admin settings" on public.app_settings;
create policy "Owner and admin settings"
  on public.app_settings for all to authenticated
  using (public.is_bbgo_admin())
  with check (public.is_bbgo_admin());

drop policy if exists "Owner and admin audit logs" on public.audit_logs;
create policy "Owner and admin audit logs"
  on public.audit_logs for select to authenticated
  using (public.is_bbgo_admin());

create or replace function public.record_video_view(target_post uuid, watched_seconds integer default 0)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not exists (select 1 from public.posts where id = target_post) then
    raise exception 'Video not found';
  end if;
  insert into public.video_views (post_id, viewer_id, watch_seconds)
  values (target_post, auth.uid(), greatest(watched_seconds, 0))
  on conflict (post_id, viewer_id) do update
    set last_viewed_at = now(),
        watch_seconds = greatest(public.video_views.watch_seconds, excluded.watch_seconds);
  update public.posts
  set view_count = (select count(*) from public.video_views where post_id = target_post)
  where id = target_post;
  return true;
end;
$$;

revoke all on function public.record_video_view(uuid, integer) from public, anon;
grant execute on function public.record_video_view(uuid, integer) to authenticated;

create or replace function public.create_notification(
  target_user uuid,
  notification_actor uuid,
  notification_type text,
  notification_data jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  notification_id uuid;
begin
  if notification_actor is not null and notification_actor = target_user then
    return null;
  end if;
  insert into public.notifications (user_id, actor_id, type, data)
  values (target_user, notification_actor, notification_type, notification_data)
  returning id into notification_id;
  return notification_id;
end;
$$;

revoke all on function public.create_notification(uuid, uuid, text, jsonb) from public, anon;
grant execute on function public.create_notification(uuid, uuid, text, jsonb) to authenticated;

create or replace function public.lock_monthly_payment(target_month date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  snapshot jsonb;
begin
  if not public.is_bbgo_admin() then
    raise exception 'Admin permission required';
  end if;
  select jsonb_agg(jsonb_build_object(
    'user_id', user_id,
    'eligible_views', eligible_views,
    'amount', amount,
    'status', status
  )) into snapshot
  from public.earnings
  where month = target_month;

  insert into public.payment_locks (
    month, earning_snapshot, locked_at, lock_reason
  ) values (
    target_month, coalesce(snapshot, '[]'::jsonb), now(), 'Monthly payment snapshot locked'
  )
  on conflict (month) do update
    set earning_snapshot = excluded.earning_snapshot,
        locked_at = coalesce(public.payment_locks.locked_at, now()),
        lock_reason = excluded.lock_reason;
  return true;
end;
$$;

revoke all on function public.lock_monthly_payment(date) from public, anon, authenticated;
grant execute on function public.lock_monthly_payment(date) to service_role;

create or replace function public.unlock_monthly_payment(target_month date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_bbgo_admin() then
    raise exception 'Admin permission required';
  end if;
  update public.payment_locks
  set unlocked_at = now(),
      unlock_attempt_count = unlock_attempt_count + 1
  where month = target_month
    and locked_at is not null
    and unlocked_at is null;
  return found;
end;
$$;

revoke all on function public.unlock_monthly_payment(date) from public, anon;
grant execute on function public.unlock_monthly_payment(date) to authenticated;

create or replace function public.queue_video_processing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.media_type like 'video/%' and new.media_url is not null then
    insert into public.video_processing_jobs (post_id, original_url)
    values (new.id, new.media_url);
  end if;
  return new;
end;
$$;

drop trigger if exists queue_post_video_processing on public.posts;
create trigger queue_post_video_processing
  after insert on public.posts
  for each row execute procedure public.queue_video_processing();

create or replace function public.notify_like()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  if tg_op = 'INSERT' then
    select user_id into owner from public.posts where id = new.post_id;
    if owner is not null and owner <> new.user_id then
      perform public.create_notification(owner, new.user_id, 'like', jsonb_build_object('post_id', new.post_id));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists notify_post_like on public.post_likes;
create trigger notify_post_like
  after insert on public.post_likes
  for each row execute procedure public.notify_like();

create or replace function public.notify_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
begin
  select user_id into owner from public.posts where id = new.post_id;
  if owner is not null and owner <> new.user_id then
    perform public.create_notification(owner, new.user_id, 'comment', jsonb_build_object('post_id', new.post_id, 'comment_id', new.id));
  end if;
  return new;
end;
$$;

drop trigger if exists notify_post_comment on public.comments;
create trigger notify_post_comment
  after insert on public.comments
  for each row execute procedure public.notify_comment();

create or replace function public.notify_follow()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.create_notification(new.following_id, new.follower_id, 'follow', jsonb_build_object('follower_id', new.follower_id));
  return new;
end;
$$;

drop trigger if exists notify_new_follow on public.follows;
create trigger notify_new_follow
  after insert on public.follows
  for each row execute procedure public.notify_follow();
