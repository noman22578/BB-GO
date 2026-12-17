create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create table if not exists public.feed_interactions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  interaction text not null check (interaction in ('view', 'like', 'comment', 'share', 'not_interested')),
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);
create index if not exists feed_interactions_user_created_idx
  on public.feed_interactions (user_id, created_at desc);
create index if not exists feed_interactions_post_idx
  on public.feed_interactions (post_id);

alter table public.push_subscriptions enable row level security;
alter table public.feed_interactions enable row level security;

drop policy if exists "Users manage own push subscriptions" on public.push_subscriptions;
create policy "Users manage own push subscriptions"
  on public.push_subscriptions for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own feed interactions" on public.feed_interactions;
create policy "Users manage own feed interactions"
  on public.feed_interactions for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.record_feed_interaction(
  target_post uuid,
  interaction_value text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if interaction_value not in ('view', 'like', 'comment', 'share', 'not_interested') then
    raise exception 'Invalid feed interaction';
  end if;
  insert into public.feed_interactions (user_id, post_id, interaction)
  values (auth.uid(), target_post, interaction_value);
  return true;
end;
$$;

revoke all on function public.record_feed_interaction(uuid, text) from public, anon;
grant execute on function public.record_feed_interaction(uuid, text) to authenticated;

create or replace function public.get_recommended_posts(page_limit integer default 30)
returns setof public.posts
language sql
stable
security definer
set search_path = public
as $$
  select p.*
  from public.posts p
  left join public.feed_interactions not_interested
    on not_interested.post_id = p.id
    and not_interested.user_id = auth.uid()
    and not_interested.interaction = 'not_interested'
  where p.moderation_status = 'approved'
    and not_interested.post_id is null
  order by
    p.like_count desc,
    p.view_count desc,
    p.created_at desc
  limit greatest(1, least(page_limit, 100));
$$;

revoke all on function public.get_recommended_posts(integer) from public, anon;
grant execute on function public.get_recommended_posts(integer) to authenticated;

create or replace function public.cleanup_expired_data()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_stories bigint;
  deleted_messages bigint;
  deleted_notifications bigint;
begin
  delete from public.stories where expires_at <= now();
  get diagnostics deleted_stories = row_count;

  delete from public.messages
  where created_at < now() - interval '3 hours';
  get diagnostics deleted_messages = row_count;

  delete from public.notifications
  where created_at < now() - interval '90 days';
  get diagnostics deleted_notifications = row_count;

  return jsonb_build_object(
    'stories', deleted_stories,
    'messages', deleted_messages,
    'notifications', deleted_notifications
  );
end;
$$;

revoke all on function public.cleanup_expired_data() from public, anon, authenticated;
grant execute on function public.cleanup_expired_data() to service_role;
