create table if not exists public.auth_locks (
  email text primary key,
  failed_attempts integer not null default 0,
  window_started_at timestamptz not null default now(),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists auth_locks_locked_until_idx
  on public.auth_locks (locked_until);

alter table public.auth_locks enable row level security;

create or replace function public.check_auth_lock(attempt_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  lock_row public.auth_locks%rowtype;
  normalized_email text := lower(btrim(attempt_email));
begin
  if normalized_email = '' then
    return jsonb_build_object('locked', false);
  end if;
  select * into lock_row
  from public.auth_locks
  where email = normalized_email;

  if found and lock_row.locked_until is not null
     and lock_row.locked_until > now() then
    return jsonb_build_object(
      'locked', true,
      'locked_until', lock_row.locked_until,
      'failed_attempts', lock_row.failed_attempts
    );
  end if;
  return jsonb_build_object('locked', false);
end;
$$;

revoke all on function public.check_auth_lock(text) from public, anon;
grant execute on function public.check_auth_lock(text) to anon, authenticated;

create or replace function public.record_auth_attempt(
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
  normalized_email text := lower(btrim(attempt_email));
  lock_row public.auth_locks%rowtype;
  matched_user uuid;
begin
  if normalized_email = '' then
    return jsonb_build_object('locked', false);
  end if;

  insert into public.login_attempts (
    email, user_id, ip_hash, device_hash, successful
  ) values (
    normalized_email,
    auth.uid(),
    attempt_ip_hash,
    attempt_device_hash,
    attempt_success
  );

  if attempt_success then
    delete from public.auth_locks where email = normalized_email;
    return jsonb_build_object('locked', false);
  end if;

  select * into lock_row
  from public.auth_locks
  where email = normalized_email;

  if not found or lock_row.window_started_at <= now() - interval '24 hours' then
    insert into public.auth_locks (
      email, failed_attempts, window_started_at, locked_until, updated_at
    ) values (
      normalized_email, 1, now(), null, now()
    )
    on conflict (email) do update
      set failed_attempts = 1,
          window_started_at = now(),
          locked_until = null,
          updated_at = now();
  else
    update public.auth_locks
    set failed_attempts = failed_attempts + 1,
        updated_at = now()
    where email = normalized_email;
  end if;

  select * into lock_row
  from public.auth_locks
  where email = normalized_email;

  if lock_row.failed_attempts >= 17 then
    update public.auth_locks
    set locked_until = now() + interval '3 days',
        updated_at = now()
    where email = normalized_email;

    select u.id into matched_user
    from auth.users u
    where lower(u.email) = normalized_email
    limit 1;

    if matched_user is not null then
      update public.profiles
      set suspended_until = now() + interval '3 days'
      where id = matched_user;
      insert into public.security_events (
        user_id, event_type, details, ip_hash, device_hash
      ) values (
        matched_user,
        'brute_force_lock',
        jsonb_build_object('failures', 17, 'duration', '3 days'),
        attempt_ip_hash,
        attempt_device_hash
      );
    end if;

    return jsonb_build_object(
      'locked', true,
      'locked_until', now() + interval '3 days',
      'failed_attempts', 17
    );
  end if;

  return jsonb_build_object(
    'locked', false,
    'failed_attempts', lock_row.failed_attempts
  );
end;
$$;

revoke all on function public.record_auth_attempt(text, boolean, text, text) from public, anon;
grant execute on function public.record_auth_attempt(text, boolean, text, text) to anon, authenticated;

create or replace function public.prevent_locked_auth_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null
     and exists (
       select 1
       from public.auth_locks
       where email = lower(btrim(new.email))
         and locked_until is not null
         and locked_until > now()
     ) then
    raise exception 'Account is temporarily locked for 3 days';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_locked_auth_signup on auth.users;
create trigger prevent_locked_auth_signup
  before insert on auth.users
  for each row execute procedure public.prevent_locked_auth_signup();
