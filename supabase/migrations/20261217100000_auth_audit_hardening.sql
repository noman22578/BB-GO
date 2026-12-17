revoke all on function public.check_auth_lock(text) from public, anon, authenticated;
grant execute on function public.check_auth_lock(text) to service_role;

revoke all on function public.record_auth_attempt(text, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.record_auth_attempt(text, boolean, text, text)
  to service_role;

revoke all on function public.record_login_attempt(text, boolean, text, text)
  from public, anon, authenticated;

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
    raise exception 'Login identifier is required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(normalized_email, 0));

  insert into public.login_attempts (
    email, user_id, ip_hash, device_hash, successful
  ) values (
    normalized_email,
    auth.uid(),
    attempt_ip_hash,
    attempt_device_hash,
    attempt_success
  );

  select u.id into matched_user
  from auth.users u
  where lower(u.email) = normalized_email
  limit 1;

  if attempt_success then
    delete from public.auth_locks where email = normalized_email;
    insert into public.security_events (
      user_id, event_type, details, ip_hash, device_hash
    ) values (
      matched_user,
      'authentication_succeeded',
      jsonb_build_object('identifier_hash', encode(digest(normalized_email, 'sha256'), 'hex')),
      attempt_ip_hash,
      attempt_device_hash
    );
    return jsonb_build_object('locked', false, 'failed_attempts', 0);
  end if;

  select * into lock_row
  from public.auth_locks
  where email = normalized_email
  for update;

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
    lock_row.locked_until := now() + interval '3 days';
    update public.auth_locks
    set locked_until = lock_row.locked_until,
        updated_at = now()
    where email = normalized_email;

    if matched_user is not null then
      update public.profiles
      set suspended_until = now() + interval '3 days'
      where id = matched_user;
    end if;
  end if;

  insert into public.security_events (
    user_id, event_type, details, ip_hash, device_hash
  ) values (
    matched_user,
    case when lock_row.failed_attempts >= 17 then 'authentication_locked' else 'authentication_failed' end,
    jsonb_build_object(
      'identifier_hash', encode(digest(normalized_email, 'sha256'), 'hex'),
      'failed_attempts', lock_row.failed_attempts,
      'locked_until', lock_row.locked_until
    ),
    attempt_ip_hash,
    attempt_device_hash
  );

  return jsonb_build_object(
    'locked', lock_row.failed_attempts >= 17,
    'locked_until', lock_row.locked_until,
    'failed_attempts', lock_row.failed_attempts
  );
end;
$$;

revoke all on function public.record_auth_attempt(text, boolean, text, text)
  from public, anon, authenticated;
grant execute on function public.record_auth_attempt(text, boolean, text, text)
  to service_role;

create or replace function public.reject_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Audit and security records are append-only';
end;
$$;

drop trigger if exists audit_logs_immutable on public.audit_logs;
create trigger audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute procedure public.reject_audit_mutation();

drop trigger if exists security_events_immutable on public.security_events;
create trigger security_events_immutable
  before update or delete on public.security_events
  for each row execute procedure public.reject_audit_mutation();

drop trigger if exists admin_actions_immutable on public.admin_actions;
create trigger admin_actions_immutable
  before update or delete on public.admin_actions
  for each row execute procedure public.reject_audit_mutation();

drop trigger if exists login_attempts_immutable on public.login_attempts;
create trigger login_attempts_immutable
  before update or delete on public.login_attempts
  for each row execute procedure public.reject_audit_mutation();

drop policy if exists "Owner reads security events" on public.security_events;
create policy "Owner reads security events"
  on public.security_events for select to authenticated
  using (public.is_bbgo_admin());

drop policy if exists "Owner and admin audit logs" on public.audit_logs;
create policy "Owner and admin audit logs"
  on public.audit_logs for select to authenticated
  using (public.is_bbgo_admin());

drop policy if exists "Admins read admin actions" on public.admin_actions;
create policy "Admins read admin actions"
  on public.admin_actions for select to authenticated
  using (public.is_bbgo_admin());

drop policy if exists "Users read own login attempts" on public.login_attempts;
create policy "Admins read login attempts"
  on public.login_attempts for select to authenticated
  using (public.is_bbgo_admin());
