alter table public.payments drop constraint if exists payments_provider_check;
alter table public.payments alter column provider set default 'razorpay';
alter table public.payments add constraint payments_provider_check check (provider in ('stripe', 'razorpay'));
alter table public.payments add column if not exists provider_order_id text unique;
alter table public.payments add column if not exists provider_payment_id text unique;
update public.promotion_rules set currency = 'INR' where id = 'default' and currency = 'USD' and not exists (
  select 1 from public.campaigns where status in ('pending', 'active')
);

create table if not exists public.razorpay_webhook_events (
  event_id text primary key,
  event_type text not null,
  processed_at timestamptz not null default now()
);
alter table public.razorpay_webhook_events enable row level security;
revoke all on public.razorpay_webhook_events from public, anon, authenticated;

drop function if exists public.record_stripe_capture(uuid, text, text, bigint, text, timestamptz);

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
  v_existing_order_id text;
  v_existing_payment_id text;
  v_is_eligible boolean := false;
begin
  if p_captured_minor < 1 or p_provider_order_id = '' or p_provider_payment_id = '' then return false; end if;
  select p.campaign_id, p.amount_minor, p.currency, p.status, c.status, c.expires_at,
         c.duration_days, c.startup_id, c.owner_id, p.provider_order_id, p.provider_payment_id
  into v_campaign_id, v_expected_amount, v_expected_currency, v_payment_status, v_campaign_status,
       v_campaign_expiry, v_duration_days, v_startup_id, v_owner_id, v_existing_order_id, v_existing_payment_id
  from public.payments p join public.campaigns c on c.id = p.campaign_id
  where p.id = p_payment_id
  for update of p, c;
  if not found then return false; end if;
  if v_payment_status in ('refunded', 'disputed') then return false; end if;
  if v_payment_status = 'captured' then
    return v_existing_order_id = p_provider_order_id
      and v_existing_payment_id = p_provider_payment_id
      and exists (select 1 from public.payments where id = p_payment_id and eligible = true);
  end if;
  if (v_existing_order_id is not null and v_existing_order_id <> p_provider_order_id)
     or (v_existing_payment_id is not null and v_existing_payment_id <> p_provider_payment_id)
     or p_captured_minor <> v_expected_amount or upper(p_currency) <> v_expected_currency then
    return false;
  end if;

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

  update public.payments set provider = 'razorpay', provider_order_id = p_provider_order_id,
    provider_payment_id = p_provider_payment_id, status = 'captured', captured_minor = p_captured_minor,
    currency = upper(p_currency), eligible = v_is_eligible, verified_at = p_captured_at, updated_at = now()
  where id = p_payment_id;
  return v_is_eligible;
end;
$$;

revoke all on function public.record_razorpay_capture(uuid, text, text, bigint, text, timestamptz) from public, anon, authenticated;
grant execute on function public.record_razorpay_capture(uuid, text, text, bigint, text, timestamptz) to service_role;