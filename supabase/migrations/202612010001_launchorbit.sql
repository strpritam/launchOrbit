create extension if not exists pgcrypto;

create type public.account_role as enum ('founder', 'admin');
create type public.startup_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.campaign_status as enum ('pending', 'active', 'paused', 'expired', 'canceled');
create type public.payment_status as enum ('pending', 'captured', 'failed', 'refunded', 'disputed');
create type public.collection_status as enum ('draft', 'published', 'archived');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  role public.account_role not null default 'founder',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.startups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and length(slug) between 2 and 70),
  name text not null check (length(name) between 2 and 80),
  tagline text not null check (length(tagline) between 8 and 140),
  introduction text not null check (length(introduction) between 30 and 3000),
  website_url text not null check (website_url ~ '^https://'),
  logo_path text,
  logo_text text not null default 'L' check (length(logo_text) between 1 and 3),
  category text not null check (length(category) between 2 and 60),
  accent text not null default '#456d65' check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  status public.startup_status not null default 'pending',
  moderation_note text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.promotion_rules (
  id text primary key check (id = 'default'),
  minimum_amount_minor bigint not null check (minimum_amount_minor > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  duration_days integer not null check (duration_days between 1 and 90),
  enabled boolean not null default true,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  startup_id uuid not null references public.startups(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  status public.campaign_status not null default 'pending',
  duration_days integer not null check (duration_days between 1 and 90),
  starts_at timestamptz,
  expires_at timestamptz,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or starts_at is null or expires_at > starts_at)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  provider text not null default 'razorpay' check (provider = 'razorpay'),
  provider_order_id text unique,
  provider_payment_id text unique,
  status public.payment_status not null default 'pending',
  amount_minor bigint not null check (amount_minor > 0),
  captured_minor bigint not null default 0 check (captured_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  eligible boolean not null default false,
  verified_at timestamptz,
  refunded_at timestamptz,
  disputed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not eligible or (status = 'captured' and captured_minor > 0 and verified_at is not null))
);

create table public.launch_collections (
  id uuid primary key default gen_random_uuid(),
  launch_date date not null unique,
  status public.collection_status not null default 'draft',
  created_at timestamptz not null default now(),
  published_at timestamptz
);

create table public.launch_collection_items (
  collection_id uuid not null references public.launch_collections(id) on delete cascade,
  startup_id uuid not null references public.startups(id) on delete cascade,
  position integer not null check (position > 0),
  primary key (collection_id, startup_id),
  unique (collection_id, position)
);

create table public.newsletter_subscribers (
  email text primary key check (length(email) <= 254),
  subscribed_at timestamptz not null default now(),
  unsubscribed_at timestamptz
);

create table public.startup_events (
  id bigint generated always as identity primary key,
  event_id uuid not null unique,
  startup_id uuid not null references public.startups(id) on delete cascade,
  event_type text not null check (event_type in ('product_view', 'outbound_click')),
  created_at timestamptz not null default now()
);

create table public.rate_limit_buckets (
  fingerprint text not null,
  action text not null,
  window_started_at timestamptz not null,
  request_count integer not null default 0,
  primary key (fingerprint, action)
);

create table public.leaderboard_signals (
  id integer primary key check (id = 1),
  changed_at timestamptz not null default now()
);
insert into public.leaderboard_signals (id) values (1);

create index startups_status_created_idx on public.startups (status, created_at desc);
create index startups_owner_idx on public.startups (owner_id, created_at desc);
create index campaigns_active_idx on public.campaigns (status, expires_at);
create index campaigns_startup_idx on public.campaigns (startup_id, created_at desc);
create unique index campaigns_one_open_per_startup on public.campaigns (startup_id) where status in ('pending', 'active');
create index payments_campaign_eligible_idx on public.payments (campaign_id, eligible, verified_at);
create index payments_owner_idx on public.payments (owner_id, created_at desc);
create index startup_events_startup_created_idx on public.startup_events (startup_id, created_at desc);
create index launch_collections_date_status_idx on public.launch_collections (launch_date desc, status);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;

create or replace function public.consume_rate_limit(
  p_fingerprint text,
  p_action text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  current_window timestamptz;
  current_count integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or length(p_fingerprint) > 128 or length(p_action) > 60 then
    return false;
  end if;
  current_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_limit_buckets (fingerprint, action, window_started_at, request_count)
  values (p_fingerprint, p_action, current_window, 1)
  on conflict (fingerprint, action) do update
    set request_count = case when public.rate_limit_buckets.window_started_at = current_window
      then public.rate_limit_buckets.request_count + 1 else 1 end,
      window_started_at = current_window
  returning request_count into current_count;
  return current_count <= p_limit;
end;
$$;

create or replace function public.activate_paid_campaign(
  p_campaign_id uuid,
  p_duration_days integer,
  p_capture_at timestamptz
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  activated boolean;
begin
  if p_duration_days < 1 or p_duration_days > 90 then return false; end if;
  update public.campaigns
  set status = 'active', starts_at = p_capture_at,
      expires_at = p_capture_at + make_interval(days => p_duration_days), updated_at = now()
  where id = p_campaign_id and status = 'pending';
  if found then return true; end if;
  select exists (select 1 from public.campaigns where id = p_campaign_id and status = 'active') into activated;
  return activated;
end;
$$;

create or replace function public.record_razorpay_capture(
  p_payment_id uuid,
  p_provider_order_id text,
  p_provider_payment_id text,
  p_captured_minor bigint,
  p_currency text,
  p_captured_at timestamptz
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_campaign_id uuid;
  v_expected_amount bigint;
  v_expected_currency text;
  v_payment_status public.payment_status;
  v_campaign_status public.campaign_status;
  v_campaign_expiry timestamptz;
  v_duration_days integer;
  v_startup_id uuid;
  v_owner_id uuid;
  v_target_id uuid;
  v_is_eligible boolean := false;
begin
  if p_captured_minor < 1 then return false; end if;
  select p.campaign_id, p.amount_minor, p.currency, p.status, c.status, c.expires_at, c.duration_days, c.startup_id, c.owner_id
  into v_campaign_id, v_expected_amount, v_expected_currency, v_payment_status, v_campaign_status, v_campaign_expiry, v_duration_days, v_startup_id, v_owner_id
  from public.payments p join public.campaigns c on c.id = p.campaign_id
  where p.id = p_payment_id
  for update of p, c;
  if not found then return false; end if;
  if v_payment_status in ('refunded', 'disputed') then return false; end if;
  if v_payment_status = 'captured' then
    return exists (select 1 from public.payments where id = p_payment_id and eligible = true);
  end if;
  if p_captured_minor <> v_expected_amount or upper(p_currency) <> v_expected_currency then return false; end if;

  if v_campaign_status = 'expired' then
    select id into v_target_id from public.campaigns
    where startup_id = v_startup_id and owner_id = v_owner_id and status in ('pending', 'active')
    order by case status when 'active' then 0 else 1 end, created_at desc
    limit 1 for update;
    if found then
      v_campaign_id := v_target_id;
      select status, expires_at, duration_days into v_campaign_status, v_campaign_expiry, v_duration_days
      from public.campaigns where id = v_target_id;
      update public.payments set campaign_id = v_target_id where id = p_payment_id;
    end if;
  end if;

  if v_campaign_status = 'pending' then
    update public.campaigns set status = 'active', starts_at = p_captured_at,
      expires_at = p_captured_at + make_interval(days => v_duration_days), updated_at = now()
    where id = v_campaign_id;
    v_is_eligible := true;
  elsif v_campaign_status = 'active' and v_campaign_expiry > p_captured_at then
    v_is_eligible := true;
  elsif v_campaign_status = 'expired' and v_campaign_expiry > p_captured_at then
    update public.campaigns set status = 'active', updated_at = now() where id = v_campaign_id;
    v_is_eligible := true;
  end if;

  update public.payments set provider_order_id = p_provider_order_id,
    provider_payment_id = p_provider_payment_id, status = 'captured', captured_minor = p_captured_minor,
    currency = upper(p_currency), eligible = v_is_eligible, verified_at = p_captured_at, updated_at = now()
  where id = p_payment_id;
  return v_is_eligible;
end;
$$;

create or replace function public.review_startup(
  p_startup_id uuid,
  p_status public.startup_status,
  p_launch_date date,
  p_moderation_note text,
  p_admin_id uuid
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_collection_id uuid;
  v_next_position integer;
begin
  if p_status not in ('approved', 'rejected', 'suspended') then return false; end if;
  update public.startups
  set status = p_status, moderation_note = left(coalesce(p_moderation_note, ''), 1000),
      reviewed_by = p_admin_id, reviewed_at = now(), updated_at = now()
  where id = p_startup_id;
  if not found then return false; end if;
  if p_status = 'approved' then
    perform pg_advisory_xact_lock(hashtext(p_launch_date::text));
    insert into public.launch_collections (launch_date, status, published_at)
    values (p_launch_date, 'published', now())
    on conflict (launch_date) do update set status = 'published', published_at = coalesce(public.launch_collections.published_at, now())
    returning id into v_collection_id;
    select coalesce(max(position), 0) + 1 into v_next_position from public.launch_collection_items where launch_collection_items.collection_id = v_collection_id;
    insert into public.launch_collection_items (collection_id, startup_id, position)
    values (v_collection_id, p_startup_id, v_next_position)
    on conflict (collection_id, startup_id) do nothing;
  end if;
  return true;
end;
$$;

create or replace function public.expire_campaigns()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  expired_count integer;
begin
  update public.campaigns set status = 'expired', updated_at = now()
  where status = 'active' and expires_at <= now();
  get diagnostics expired_count = row_count;
  return expired_count;
end;
$$;

create or replace function public.signal_leaderboard_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.leaderboard_signals set changed_at = now() where id = 1;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger signal_campaign_change after insert or update or delete on public.campaigns
for each row execute function public.signal_leaderboard_change();
create trigger signal_payment_change after insert or update or delete on public.payments
for each row execute function public.signal_leaderboard_change();
create trigger signal_startup_change after insert or update or delete on public.startups
for each row execute function public.signal_leaderboard_change();

create or replace view public.public_campaign_leaderboard as
with eligible_totals as (
  select p.campaign_id,
         sum(p.captured_minor)::bigint as total_paid_minor,
         min(p.verified_at) as first_verified_at
  from public.payments p
  where p.status = 'captured' and p.eligible = true and p.captured_minor > 0
  group by p.campaign_id
), ranked as (
  select c.id as campaign_id, s.id as startup_id, s.slug, s.name, s.tagline, s.introduction,
         s.website_url, s.logo_text, s.category, s.accent, s.created_at,
         totals.total_paid_minor, c.currency, c.expires_at,
         row_number() over (order by totals.total_paid_minor desc, totals.first_verified_at asc, c.id asc)::integer as rank
  from public.campaigns c
  join public.startups s on s.id = c.startup_id and s.status = 'approved'
  join eligible_totals totals on totals.campaign_id = c.id
  where c.status = 'active' and c.starts_at <= now() and c.expires_at > now()
    and c.currency = coalesce((select currency from public.promotion_rules where id = 'default'), c.currency)
)
select * from ranked;
comment on view public.public_campaign_leaderboard is 'Safe public projection; computed with owner privileges and explicitly limited to approved, active, unexpired campaigns and eligible captured payments.';

alter table public.profiles enable row level security;
alter table public.startups enable row level security;
alter table public.promotion_rules enable row level security;
alter table public.campaigns enable row level security;
alter table public.payments enable row level security;
alter table public.launch_collections enable row level security;
alter table public.launch_collection_items enable row level security;
alter table public.newsletter_subscribers enable row level security;
alter table public.startup_events enable row level security;
alter table public.rate_limit_buckets enable row level security;
alter table public.leaderboard_signals enable row level security;

create policy "approved startups are public" on public.startups for select to anon, authenticated using (status = 'approved' or owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "owners can read own profile" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select public.is_admin()));
create policy "promotion rules are public" on public.promotion_rules for select to anon, authenticated using (enabled = true or (select public.is_admin()));
create policy "active campaigns may be observed" on public.campaigns for select to anon, authenticated using (status = 'active' and expires_at > now());
create policy "owners and admins can read payment history" on public.payments for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_admin()));
create policy "published collections are public" on public.launch_collections for select to anon, authenticated using (status = 'published');
create policy "published collection items are public" on public.launch_collection_items for select to anon, authenticated using (
  exists (select 1 from public.launch_collections c where c.id = collection_id and c.status = 'published')
  and exists (select 1 from public.startups s where s.id = startup_id and s.status = 'approved')
);
create policy "leaderboard signal is public" on public.leaderboard_signals for select to anon, authenticated using (id = 1);

grant select on public.public_campaign_leaderboard to anon, authenticated;
revoke all on public.startups from anon, authenticated;
grant select (id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, created_at) on public.startups to anon;
grant select (id, owner_id, slug, name, tagline, introduction, website_url, logo_path, logo_text, category, accent, status, created_at, updated_at) on public.startups to authenticated;
grant select on public.promotion_rules, public.launch_collections, public.launch_collection_items, public.leaderboard_signals to anon;
revoke all on public.campaigns from anon, authenticated;
grant select on public.profiles, public.payments to authenticated;
revoke all on public.newsletter_subscribers, public.rate_limit_buckets from anon, authenticated;
revoke all on public.startup_events from anon, authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer) to service_role;
grant execute on function public.activate_paid_campaign(uuid, integer, timestamptz) to service_role;
grant execute on function public.record_razorpay_capture(uuid, text, text, bigint, text, timestamptz) to service_role;
grant execute on function public.review_startup(uuid, public.startup_status, date, text, uuid) to service_role;
grant execute on function public.expire_campaigns() to service_role;
grant execute on function public.is_admin() to anon, authenticated, service_role;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.signal_leaderboard_change() from public, anon, authenticated;
revoke all on function public.consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.activate_paid_campaign(uuid, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.record_razorpay_capture(uuid, text, text, bigint, text, timestamptz) from public, anon, authenticated;
revoke all on function public.review_startup(uuid, public.startup_status, date, text, uuid) from public, anon, authenticated;
revoke all on function public.expire_campaigns() from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer) to service_role;
grant execute on function public.activate_paid_campaign(uuid, integer, timestamptz) to service_role;
grant execute on function public.record_razorpay_capture(uuid, text, text, bigint, text, timestamptz) to service_role;
grant execute on function public.review_startup(uuid, public.startup_status, date, text, uuid) to service_role;
grant execute on function public.expire_campaigns() to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('startup-logos', 'startup-logos', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = excluded.allowed_mime_types;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'leaderboard_signals') then
    alter publication supabase_realtime add table public.leaderboard_signals;
  end if;
end;
$$;

insert into public.promotion_rules (id, minimum_amount_minor, currency, duration_days)
values ('default', 2500, 'INR', 7)
on conflict (id) do nothing;