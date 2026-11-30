create or replace function public.admin_update_shipment(
  p_tracking_code text,
  p_status text,
  p_location text,
  p_description text,
  p_estimated_delivery date
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if p_status is null or p_status not in (
    'Request received',
    'Preparing shipment',
    'In transit',
    'Arrived at destination',
    'Out for delivery',
    'Delivered',
    'On hold'
  ) then
    raise exception using
      errcode = '22023',
      message = 'Unsupported shipment status.';
  end if;

  if nullif(pg_catalog.btrim(p_location), '') is null then
    raise exception using
      errcode = '22023',
      message = 'A shipment location is required.';
  end if;

  update public.shipments
  set
    status = p_status,
    estimated_delivery = coalesce(p_estimated_delivery, estimated_delivery),
    events = events || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_strip_nulls(
        pg_catalog.jsonb_build_object(
          'status', p_status,
          'location', pg_catalog.btrim(p_location),
          'updatedAt', pg_catalog.now(),
          'description', nullif(pg_catalog.btrim(p_description), '')
        )
      )
    )
  where tracking_code = p_tracking_code;

  return found;
end;
$$;

revoke all on function public.admin_update_shipment(text, text, text, text, date)
  from public, anon, authenticated;
grant execute on function public.admin_update_shipment(text, text, text, text, date)
  to service_role;
