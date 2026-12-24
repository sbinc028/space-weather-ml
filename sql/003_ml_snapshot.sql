-- V0.3: bounded five-minute sampling of original measurements (not interpolation).
begin;
create or replace function public.swml_ml_snapshot(p_as_of timestamptz)
returns jsonb language sql stable security invoker set search_path = '' as $$
with sampled as (
  select distinct on (feed, source, date_bin(interval '5 minutes', observed_at, '2000-01-01 UTC'::timestamptz))
    feed, source, observed_at, speed_km_s, density_cm3, temperature_k,
    bx_gsm_nt, by_gsm_nt, bz_gsm_nt, bt_nt
  from public.swml_observations
  where observed_at >= p_as_of - interval '14 days' and observed_at < p_as_of
  order by feed, source, date_bin(interval '5 minutes', observed_at, '2000-01-01 UTC'::timestamptz), observed_at desc
), bounded as (select * from sampled order by observed_at, feed, source limit 60001)
select coalesce(jsonb_agg(jsonb_build_array(feed, source, observed_at,
  case when feed='wind' then jsonb_build_array(speed_km_s,density_cm3,temperature_k)
  else jsonb_build_array(bx_gsm_nt,by_gsm_nt,bz_gsm_nt,bt_nt) end)), '[]'::jsonb) from bounded;
$$;
revoke all on function public.swml_ml_snapshot(timestamptz) from public, anon, authenticated;
grant execute on function public.swml_ml_snapshot(timestamptz) to service_role;
notify pgrst, 'reload schema';
commit;
