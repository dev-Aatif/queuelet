-- Queuelet additive schema (isolated queuelet_* tables, safe alongside existing tables)

create table if not exists public.queuelet_businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  name text not null,
  slug text not null unique,
  join_code text not null unique,
  category text not null default 'Café',
  ticket_prefix text not null default 'A',
  next_ticket_number integer not null default 1 check (next_ticket_number >= 1),
  is_paused boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.queuelet_tickets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.queuelet_businesses(id) on delete cascade,
  ticket_number integer not null check (ticket_number >= 1),
  ticket_code text not null,
  customer_name text not null,
  note text,
  phone text,
  source text not null check (source in ('qr', 'manual', 'walk-in')),
  status text not null default 'waiting' check (status in ('waiting', 'called', 'served', 'skipped', 'left')),
  joined_at timestamptz not null default now(),
  called_at timestamptz,
  completed_at timestamptz
);

create index if not exists idx_queuelet_tickets_biz_status_num
  on public.queuelet_tickets (business_id, status, ticket_number);

create index if not exists idx_queuelet_businesses_join_code
  on public.queuelet_businesses (join_code);

-- Enable Row Level Security
alter table public.queuelet_businesses enable row level security;
alter table public.queuelet_tickets enable row level security;

-- Explicit API grants
grant select, insert, update on public.queuelet_businesses to anon, authenticated;
grant select, insert, update, delete on public.queuelet_tickets to anon, authenticated;

-- RLS Policies (zero-install buildathon demo access for anon & authenticated)
create policy "queuelet_businesses_select"
  on public.queuelet_businesses for select
  to anon, authenticated
  using (true);

create policy "queuelet_businesses_insert"
  on public.queuelet_businesses for insert
  to anon, authenticated
  with check (true);

create policy "queuelet_businesses_update"
  on public.queuelet_businesses for update
  to anon, authenticated
  using (true)
  with check (true);

create policy "queuelet_tickets_select"
  on public.queuelet_tickets for select
  to anon, authenticated
  using (true);

create policy "queuelet_tickets_insert"
  on public.queuelet_tickets for insert
  to anon, authenticated
  with check (true);

create policy "queuelet_tickets_update"
  on public.queuelet_tickets for update
  to anon, authenticated
  using (true)
  with check (true);

create policy "queuelet_tickets_delete"
  on public.queuelet_tickets for delete
  to anon, authenticated
  using (true);

-- Atomic ticket issuance helper (SECURITY INVOKER)
create or replace function public.create_queuelet_ticket(
  p_business_id uuid,
  p_customer_name text,
  p_note text default null,
  p_phone text default null,
  p_source text default 'qr'
)
returns public.queuelet_tickets
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_num integer;
  v_prefix text;
  v_paused boolean;
  v_code text;
  v_ticket public.queuelet_tickets;
begin
  update public.queuelet_businesses
  set next_ticket_number = next_ticket_number + 1
  where id = p_business_id
  returning next_ticket_number - 1, ticket_prefix, is_paused
  into v_num, v_prefix, v_paused;

  if not found then
    raise exception 'Business not found';
  end if;

  if v_paused and p_source <> 'walk-in' then
    raise exception 'Queue is currently paused';
  end if;

  if coalesce(v_prefix, '') = '' then
    v_code := '#' || lpad(v_num::text, 3, '0');
  else
    v_code := '#' || v_prefix || '-' || lpad(v_num::text, 3, '0');
  end if;

  insert into public.queuelet_tickets (
    business_id, ticket_number, ticket_code, customer_name, note, phone, source, status
  )
  values (
    p_business_id,
    v_num,
    v_code,
    trim(p_customer_name),
    nullif(trim(coalesce(p_note, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    p_source,
    'waiting'
  )
  returning * into v_ticket;

  return v_ticket;
end;
$$;

grant execute on function public.create_queuelet_ticket(uuid, text, text, text, text) to anon, authenticated;

-- Full replica identity + Realtime publication
alter table public.queuelet_businesses replica identity full;
alter table public.queuelet_tickets replica identity full;

alter publication supabase_realtime add table public.queuelet_businesses;
alter publication supabase_realtime add table public.queuelet_tickets;
