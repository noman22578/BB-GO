create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  bucket text not null,
  object_path text not null,
  public_url text,
  media_type text,
  file_size bigint not null check (file_size >= 0),
  sha256 text,
  scan_status text not null default 'pending'
    check (scan_status in ('pending', 'clean', 'infected', 'failed')),
  scan_result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (bucket, object_path)
);

create table if not exists public.admin_actions (
  id bigint generated always as identity primary key,
  actor_id uuid not null references public.profiles(id),
  action text not null,
  target_type text not null,
  target_id text not null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.watermark_settings (
  id boolean primary key default true check (id),
  asset_id text not null,
  asset_hash text not null,
  asset_url text,
  locked_at timestamptz not null,
  locked_by uuid not null references public.profiles(id)
);

create index if not exists media_assets_owner_created_idx
  on public.media_assets (owner_id, created_at desc);
create index if not exists media_assets_scan_idx
  on public.media_assets (scan_status, created_at);
create index if not exists admin_actions_actor_created_idx
  on public.admin_actions (actor_id, created_at desc);

alter table public.media_assets enable row level security;
alter table public.admin_actions enable row level security;
alter table public.watermark_settings enable row level security;

drop policy if exists "Users read own media assets" on public.media_assets;
create policy "Users read own media assets"
  on public.media_assets for select to authenticated
  using (auth.uid() = owner_id or public.is_bbgo_admin());

drop policy if exists "Users create own media assets" on public.media_assets;
create policy "Users create own media assets"
  on public.media_assets for insert to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Admins read admin actions" on public.admin_actions;
create policy "Admins read admin actions"
  on public.admin_actions for select to authenticated
  using (public.is_bbgo_admin());

drop policy if exists "Owner reads watermark settings" on public.watermark_settings;
create policy "Owner reads watermark settings"
  on public.watermark_settings for select to authenticated
  using (
    exists (
      select 1 from public.app_roles
      where user_id = auth.uid() and role = 'owner'
    )
  );

create or replace function public.is_bbgo_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_roles
    where user_id = auth.uid() and role = 'owner'
  );
$$;

revoke all on function public.is_bbgo_owner() from public, anon;
grant execute on function public.is_bbgo_owner() to authenticated;

create or replace function public.admin_set_user_suspension(
  target_user uuid,
  suspended_until_value timestamptz,
  reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_bbgo_admin() then
    raise exception 'Admin permission required';
  end if;
  update public.profiles
  set suspended_until = suspended_until_value
  where id = target_user;
  insert into public.admin_actions (
    actor_id, action, target_type, target_id, reason, metadata
  ) values (
    auth.uid(),
    case when suspended_until_value is null then 'user_unbanned' else 'user_suspended' end,
    'user',
    target_user::text,
    reason,
    jsonb_build_object('suspended_until', suspended_until_value)
  );
  return found;
end;
$$;

revoke all on function public.admin_set_user_suspension(uuid, timestamptz, text) from public, anon;
grant execute on function public.admin_set_user_suspension(uuid, timestamptz, text) to authenticated;

create or replace function public.admin_moderate_post(
  target_post uuid,
  moderation_status_value text,
  reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_bbgo_admin() then
    raise exception 'Admin permission required';
  end if;
  if moderation_status_value not in ('approved', 'restricted', 'removed') then
    raise exception 'Invalid moderation status';
  end if;
  update public.posts
  set moderation_status = moderation_status_value
  where id = target_post;
  insert into public.admin_actions (
    actor_id, action, target_type, target_id, reason, metadata
  ) values (
    auth.uid(),
    'post_moderated',
    'post',
    target_post::text,
    reason,
    jsonb_build_object('moderation_status', moderation_status_value)
  );
  return found;
end;
$$;

revoke all on function public.admin_moderate_post(uuid, text, text) from public, anon;
grant execute on function public.admin_moderate_post(uuid, text, text) to authenticated;

create or replace function public.resolve_report(
  target_report uuid,
  resolution_status text,
  resolution_note_value text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  target_reporter uuid;
  target_reason text;
begin
  if not public.is_bbgo_admin() then
    raise exception 'Admin permission required';
  end if;
  if resolution_status not in ('resolved', 'rejected') then
    raise exception 'Invalid report resolution';
  end if;
  update public.reports
  set status = resolution_status,
      resolution_note = resolution_note_value,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = target_report
  returning reporter_id, reason into target_reporter, target_reason;
  if not found then
    return false;
  end if;
  insert into public.admin_actions (
    actor_id, action, target_type, target_id, reason, metadata
  ) values (
    auth.uid(),
    'report_resolved',
    'report',
    target_report::text,
    resolution_note_value,
    jsonb_build_object('resolution_status', resolution_status)
  );
  if target_reporter is not null then
    perform public.create_notification(
      target_reporter,
      auth.uid(),
      'admin',
      jsonb_build_object('report_id', target_report, 'status', resolution_status)
    );
  end if;
  return true;
end;
$$;

revoke all on function public.resolve_report(uuid, text, text) from public, anon;
grant execute on function public.resolve_report(uuid, text, text) to authenticated;

create or replace function public.submit_appeal(
  appeal_target_type text,
  appeal_target_id uuid,
  appeal_report_id uuid,
  appeal_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  appeal_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if char_length(btrim(appeal_reason)) < 10 then
    raise exception 'Appeal reason is too short';
  end if;
  insert into public.appeals (
    user_id, report_id, target_type, target_id, reason
  ) values (
    auth.uid(),
    appeal_report_id,
    appeal_target_type,
    appeal_target_id,
    btrim(appeal_reason)
  ) returning id into appeal_id;
  return appeal_id;
end;
$$;

revoke all on function public.submit_appeal(text, uuid, uuid, text) from public, anon;
grant execute on function public.submit_appeal(text, uuid, uuid, text) to authenticated;

create or replace function public.lock_watermark_asset(
  asset_id_value text,
  asset_hash_value text,
  asset_url_value text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_bbgo_owner() then
    raise exception 'Owner permission required';
  end if;
  if exists (
    select 1 from public.watermark_settings
    where id = true
  ) then
    raise exception 'Official watermark is permanently locked';
  end if;
  insert into public.watermark_settings (
    id, asset_id, asset_hash, asset_url, locked_at, locked_by
  ) values (
    true, asset_id_value, asset_hash_value, asset_url_value, now(), auth.uid()
  );
  insert into public.admin_actions (
    actor_id, action, target_type, target_id, metadata
  ) values (
    auth.uid(),
    'watermark_locked',
    'official_asset',
    asset_id_value,
    jsonb_build_object('asset_hash', asset_hash_value)
  );
  return true;
end;
$$;

revoke all on function public.lock_watermark_asset(text, text, text) from public, anon, authenticated;
grant execute on function public.lock_watermark_asset(text, text, text) to service_role;
