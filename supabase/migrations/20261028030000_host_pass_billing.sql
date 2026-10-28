-- 쪽GO HOST 30일 이용권과 결제 주문 v1

create table if not exists public.payment_orders (
  order_id text primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  product_code text not null,
  amount integer not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  payment_key text,
  failure_code text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);

create index if not exists payment_orders_user_created_idx
  on public.payment_orders(user_id,created_at desc);

create table if not exists public.host_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'host_30d',
  valid_until timestamptz not null,
  source_order_id text references public.payment_orders(order_id) on delete restrict,
  updated_at timestamptz not null default now()
);

alter table public.payment_orders enable row level security;
alter table public.host_entitlements enable row level security;

drop policy if exists "Users read own payment orders" on public.payment_orders;
create policy "Users read own payment orders" on public.payment_orders
  for select to authenticated using (user_id=auth.uid());

drop policy if exists "Users read own host entitlement" on public.host_entitlements;
create policy "Users read own host entitlement" on public.host_entitlements
  for select to authenticated using (user_id=auth.uid());

revoke all on public.payment_orders from anon,authenticated;
revoke all on public.host_entitlements from anon,authenticated;
grant select on public.payment_orders to authenticated;
grant select on public.host_entitlements to authenticated;

create or replace function public.activate_host_pass(
  p_user_id uuid,
  p_order_id text,
  p_payment_key text
)
returns table(valid_until timestamptz)
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_order public.payment_orders%rowtype;
  v_current_until timestamptz;
  v_next_until timestamptz;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode='42501';
  end if;

  select * into v_order from public.payment_orders where order_id=p_order_id for update;
  if not found or v_order.user_id<>p_user_id or v_order.product_code<>'host_30d' or v_order.amount<>19900 then
    raise exception 'INVALID_PAYMENT_ORDER' using errcode='P0001';
  end if;

  if v_order.status='paid' then
    return query select h.valid_until from public.host_entitlements h where h.user_id=p_user_id;
    return;
  end if;

  select h.valid_until into v_current_until from public.host_entitlements h where h.user_id=p_user_id for update;
  v_next_until=greatest(coalesce(v_current_until,now()),now())+interval '30 days';

  update public.payment_orders
    set status='paid',payment_key=p_payment_key,approved_at=now(),failure_code=null
    where order_id=p_order_id;

  insert into public.host_entitlements(user_id,plan,valid_until,source_order_id,updated_at)
    values(p_user_id,'host_30d',v_next_until,p_order_id,now())
  on conflict(user_id) do update
    set plan='host_30d',valid_until=excluded.valid_until,source_order_id=excluded.source_order_id,updated_at=now();

  return query select v_next_until;
end;
$$;

revoke all on function public.activate_host_pass(uuid,text,text) from public,anon,authenticated;
grant execute on function public.activate_host_pass(uuid,text,text) to service_role;

create or replace function public.enforce_free_room_limit()
returns trigger
language plpgsql
security definer
set search_path=public,pg_temp
as $$
begin
  if auth.uid() is null then return new; end if;
  if exists(select 1 from public.host_entitlements h where h.user_id=new.owner_id and h.valid_until>now()) then
    return new;
  end if;
  if (select count(*) from public.reading_rooms r where r.owner_id=new.owner_id)>=1 then
    raise exception 'HOST_PLAN_REQUIRED' using errcode='P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_free_room_limit_trigger on public.reading_rooms;
create trigger enforce_free_room_limit_trigger
  before insert on public.reading_rooms
  for each row execute function public.enforce_free_room_limit();

revoke all on function public.enforce_free_room_limit() from public,anon,authenticated;
