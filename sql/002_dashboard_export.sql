-- V0.2: read-only snapshot, no changes to tables, grants or stored observations.
begin;
create or replace function public.swml_dashboard_snapshot(p_as_of timestamptz)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
with eligible as (
    select *, case
        when observed_at > p_as_of - interval '24 hours' then 1
        when observed_at > p_as_of - interval '7 days' then 5
        else 30 end as resolution
    from public.swml_observations
    where observed_at > p_as_of - interval '30 days'
      and observed_at <= p_as_of + interval '5 minutes'
), sampled as (
    select distinct on (feed, source, resolution,
        case when resolution = 1 then observed_at
             else date_bin(make_interval(mins => resolution), observed_at, '2000-01-01 UTC'::timestamptz) end)
        *
    from eligible
    order by feed, source, resolution,
        case when resolution = 1 then observed_at
             else date_bin(make_interval(mins => resolution), observed_at, '2000-01-01 UTC'::timestamptz) end,
        observed_at desc
), bounded as (
    select feed, source, observed_at, active, overall_quality, resolution,
        speed_km_s, density_cm3, temperature_k, bx_gsm_nt, by_gsm_nt, bz_gsm_nt, bt_nt
    from sampled order by observed_at, feed, source limit 60001
), recent_run as (
    select started_at, finished_at, status, stats
    from public.swml_pipeline_runs order by started_at desc limit 1
), success_run as (
    select finished_at from public.swml_pipeline_runs
    where status = 'success' order by started_at desc limit 1
)
select jsonb_build_object(
    'rows', coalesce((select jsonb_agg(jsonb_build_array(feed, source, observed_at, resolution, active, overall_quality,
        case when feed = 'wind' then jsonb_build_array(speed_km_s, density_cm3, temperature_k)
        else jsonb_build_array(bx_gsm_nt, by_gsm_nt, bz_gsm_nt, bt_nt) end)
        order by observed_at, feed, source) from bounded b), '[]'::jsonb),
    'latest_run', (select to_jsonb(r) from recent_run r),
    'last_success', (select finished_at from success_run)
);
$$;
revoke all on function public.swml_dashboard_snapshot(timestamptz) from public, anon, authenticated;
grant execute on function public.swml_dashboard_snapshot(timestamptz) to service_role;
notify pgrst, 'reload schema';
commit;
