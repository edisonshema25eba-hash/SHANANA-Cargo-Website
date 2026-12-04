create table public.shipments (
  tracking_code text primary key
    check (tracking_code ~ '^[A-Z]{4}-[A-F0-9]{16}$'),
  origin_country_code text not null
    check (origin_country_code ~ '^[A-Z]{2}$'),
  destination_country_code text not null
    check (destination_country_code ~ '^[A-Z]{2}$'),
  origin text not null check (char_length(origin) <= 120),
  destination text not null check (char_length(destination) <= 120),
  customer_name text not null check (char_length(customer_name) <= 100),
  customer_phone text not null check (char_length(customer_phone) <= 40),
  service text not null check (char_length(service) <= 80),
  timing text not null default '' check (char_length(timing) <= 100),
  cargo_details text not null check (char_length(cargo_details) <= 2000),
  consented_at timestamptz not null,
  status text not null default 'Request received'
    check (char_length(status) <= 80),
  estimated_delivery date,
  events jsonb not null default '[]'::jsonb
    check (jsonb_typeof(events) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.shipments enable row level security;

revoke all on table public.shipments from public, anon, authenticated;
grant all on table public.shipments to service_role;

create function public.touch_shipment_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke execute on function public.touch_shipment_updated_at()
  from public, anon, authenticated;
grant execute on function public.touch_shipment_updated_at() to service_role;

create trigger shipments_updated_at
before update on public.shipments
for each row
execute function public.touch_shipment_updated_at();
