create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  email text,
  user_id uuid references public.profiles(id),
  ip_hash text,
  device_hash text,
  successful boolean not null,
  created_at timestamptz not null default now()
);

create table if not exists public.user_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_name text,
  device_hash text,
  ip_hash text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.two_factor_setup (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  totp_secret text,
  enabled boolean not null default false,
  recovery_codes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.account_export_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'failed')),
  download_url text,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references public.profiles(id) on delete cascade,
  reason text,
  grace_period_ends_at timestamptz not null default (now() + interval '30 days'),
  cancelled_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.creator_daily_stats (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  views bigint not null default 0,
  unique_viewers bigint not null default 0,
  watch_seconds bigint not null default 0,
  followers_gained bigint not null default 0,
  shares bigint not null default 0,
  primary key (user_id, day)
);

create table if not exists public.feed_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  preferred_topics text[] not null default '{}',
  blocked_topics text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.security_events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles(id),
  event_type text not null,
  details jsonb not null default '{}'::jsonb,
  ip_hash text,
  device_hash text,
  created_at timestamptz not null default now()
);

create index if not exists login_attempts_email_created_idx
  on public.login_attempts (email, created_at desc);
create index if not exists login_attempts_ip_created_idx
  on public.login_attempts (ip_hash, created_at desc);
create index if not exists active_user_sessions_idx
  on public.user_sessions (user_id, revoked_at);
create index if not exists creator_stats_day_idx
  on public.creator_daily_stats (day desc, views desc);

alter table public.login_attempts enable row level security;
alter table public.user_sessions enable row level security;
alter table public.two_factor_setup enable row level security;
alter table public.account_export_requests enable row level security;
alter table public.account_deletion_requests enable row level security;
alter table public.creator_daily_stats enable row level security;
alter table public.feed_preferences enable row level security;
alter table public.security_events enable row level security;

drop policy if exists "Users manage own sessions" on public.user_sessions;
create policy "Users manage own sessions"
  on public.user_sessions for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users read own 2fa" on public.two_factor_setup;
create policy "Users manage own 2fa"
  on public.two_factor_setup for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own exports" on public.account_export_requests;
create policy "Users manage own exports"
  on public.account_export_requests for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own deletion" on public.account_deletion_requests;
create policy "Users manage own deletion"
  on public.account_deletion_requests for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Public creator stats" on public.creator_daily_stats;
create policy "Public creator aggregate stats"
  on public.creator_daily_stats for select using (true);

drop policy if exists "Users manage own feed preferences" on public.feed_preferences;
create policy "Users manage own feed preferences"
  on public.feed_preferences for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owners read security events" on public.security_events;
create policy "Owner reads security events"
  on public.security_events for select to authenticated
  using (public.is_bbgo_admin());

create or replace function public.record_login_attempt(
  attempt_email text,
  attempt_success boolean,
  attempt_ip_hash text default null,
  attempt_device_hash text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_failures bigint;
  locked_until timestamptz;
  matched_user uuid;
begin
  insert into public.login_attempts (
    email, user_id, ip_hash, device_hash, successful
  ) values (
    lower(attempt_email),
    auth.uid(),
    attempt_ip_hash,
    attempt_device_hash,
    attempt_success
  );

  select count(*) into recent_failures
  from public.login_attempts
  where email = lower(attempt_email)
    and successful = false
    and created_at > now() - interval '24 hours';

  if not attempt_success and recent_failures >= 17 then
    locked_until := now() + interval '3 days';
    select u.id into matched_user
    from auth.users u
    where lower(u.email) = lower(attempt_email)
    limit 1;
    update public.profiles
    set suspended_until = locked_until
    where id = matched_user;

    insert into public.security_events (user_id, event_type, details, ip_hash, device_hash)
    values (
      matched_user,
      'brute_force_lock',
      jsonb_build_object('failures', recent_failures),
      attempt_ip_hash,
      attempt_device_hash
    );

    return jsonb_build_object('locked', true, 'locked_until', locked_until);
  end if;
  return jsonb_build_object('locked', false);
end;
$$;

revoke all on function public.record_login_attempt(text, boolean, text, text) from public, anon;
grant execute on function public.record_login_attempt(text, boolean, text, text) to authenticated;

create or replace function public.revoke_all_sessions()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.user_sessions
  set revoked_at = now()
  where user_id = auth.uid() and revoked_at is null;
end;
$$;

revoke all on function public.revoke_all_sessions() from public, anon;
grant execute on function public.revoke_all_sessions() to authenticated;

create or replace function public.refresh_creator_daily_stats()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.creator_daily_stats (
    user_id, day, views, unique_viewers, watch_seconds
  )
  select
    p.user_id,
    current_date,
    count(*),
    count(distinct vv.viewer_id),
    coalesce(sum(vv.watch_seconds), 0)
  from public.video_views vv
  join public.posts p on p.id = vv.post_id
  where vv.last_viewed_at >= current_date
  group by p.user_id
  on conflict (user_id, day) do update
    set views = excluded.views,
        unique_viewers = excluded.unique_viewers,
        watch_seconds = excluded.watch_seconds;
end;
$$;

revoke all on function public.refresh_creator_daily_stats() from public, anon;
grant execute on function public.refresh_creator_daily_stats() to service_role;

create or replace function public.calculate_monthly_leaderboards(target_month date)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_bbgo_admin() then
    raise exception 'Admin permission required';
  end if;

  delete from public.leaderboard_monthly
  where month = target_month;

  insert into public.leaderboard_monthly (month, category, rank, user_id, score)
  select target_month, 'viewers', ranked.rank, ranked.user_id, ranked.score
  from (
    select p.user_id,
      sum(p.view_count)::numeric as score,
      row_number() over (order by sum(p.view_count) desc, p.user_id) rank
    from public.posts p
    where p.created_at >= target_month
      and p.created_at < (target_month + interval '1 month')
    group by p.user_id
    order by score desc
    limit 7
  ) ranked;

  insert into public.leaderboard_monthly (month, category, rank, user_id, score)
  select target_month, 'earners', ranked.rank, ranked.user_id, ranked.score
  from (
    select e.user_id,
      sum(e.amount) score,
      row_number() over (order by sum(e.amount) desc, e.user_id) rank
    from public.earnings e
    where e.month = target_month
    group by e.user_id
    order by score desc
    limit 7
  ) ranked;

  update public.leaderboard_monthly
  set archived_at = now()
  where month < date_trunc('month', current_date)::date;

  return true;
end;
$$;

revoke all on function public.calculate_monthly_leaderboards(date) from public, anon;
grant execute on function public.calculate_monthly_leaderboards(date) to service_role;

create or replace function public.request_account_export()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  request_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.account_export_requests (user_id)
  values (auth.uid())
  returning id into request_id;
  return request_id;
end;
$$;

revoke all on function public.request_account_export() from public, anon;
grant execute on function public.request_account_export() to authenticated;

create or replace function public.request_account_deletion(reason text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  request_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.account_deletion_requests (user_id, reason)
  values (auth.uid(), reason)
  on conflict (user_id) do update
    set cancelled_at = null,
        reason = excluded.reason,
        grace_period_ends_at = now() + interval '30 days'
  returning id into request_id;
  return request_id;
end;
$$;

revoke all on function public.request_account_deletion(text) from public, anon;
grant execute on function public.request_account_deletion(text) to authenticated;
