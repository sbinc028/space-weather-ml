-- V0.1. Run once in Supabase SQL Editor (safe to re-run for this version).
begin;

create table if not exists public.swml_observations (
    feed text not null check (feed in ('wind', 'mag')),
    source text not null check (length(source) between 1 and 64),
    observed_at timestamptz not null,
    ingested_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    active boolean,
    overall_quality integer check (overall_quality >= 0),
    speed_km_s real check (speed_km_s >= 0),
    density_cm3 real check (density_cm3 >= 0),
    temperature_k real check (temperature_k >= 0),
    bx_gsm_nt real,
    by_gsm_nt real,
    bz_gsm_nt real,
    bt_nt real check (bt_nt >= 0),
    primary key (feed, source, observed_at),
    check (
        (feed = 'wind' and bx_gsm_nt is null and by_gsm_nt is null
         and bz_gsm_nt is null and bt_nt is null)
        or (feed = 'mag' and speed_km_s is null and density_cm3 is null
            and temperature_k is null)
    )
);
create index if not exists swml_observations_time_idx
    on public.swml_observations (observed_at);

create table if not exists public.swml_pipeline_runs (
    run_id uuid primary key,
    started_at timestamptz not null,
    finished_at timestamptz,
    status text not null check (status in ('running', 'success', 'partial', 'failed')),
    github_run_id text,
    github_run_attempt text,
    stats jsonb not null default '{}'::jsonb,
    errors jsonb not null default '[]'::jsonb
);
create index if not exists swml_pipeline_runs_started_idx
    on public.swml_pipeline_runs (started_at desc);

alter table public.swml_observations enable row level security;
alter table public.swml_pipeline_runs enable row level security;
revoke all on public.swml_observations, public.swml_pipeline_runs from public, anon, authenticated;
grant select, insert, update on public.swml_observations, public.swml_pipeline_runs to service_role;

-- SECURITY INVOKER: requires the backend role's permissions, not owner privileges.
create or replace function public.swml_ingest_observations(p_rows jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
    changed integer;
    db_bytes bigint;
begin
    -- Conservative free-tier guard, including space for run logs.
    db_bytes := pg_database_size(current_database());
    if db_bytes >= 450000000 then
        return jsonb_build_object('changed', 0, 'database_bytes', db_bytes, 'blocked', true);
    end if;
    insert into public.swml_observations as existing
        (feed, source, observed_at, active, overall_quality,
         speed_km_s, density_cm3, temperature_k, bx_gsm_nt, by_gsm_nt, bz_gsm_nt, bt_nt)
    select feed, source, observed_at, active, overall_quality,
           speed_km_s, density_cm3, temperature_k, bx_gsm_nt, by_gsm_nt, bz_gsm_nt, bt_nt
    from jsonb_to_recordset(p_rows) as incoming(
        feed text, source text, observed_at timestamptz, active boolean, overall_quality integer,
        speed_km_s real, density_cm3 real, temperature_k real, bx_gsm_nt real, by_gsm_nt real,
        bz_gsm_nt real, bt_nt real)
    on conflict (feed, source, observed_at) do update set
        active = excluded.active, overall_quality = excluded.overall_quality,
        speed_km_s = excluded.speed_km_s, density_cm3 = excluded.density_cm3,
        temperature_k = excluded.temperature_k, bx_gsm_nt = excluded.bx_gsm_nt,
        by_gsm_nt = excluded.by_gsm_nt, bz_gsm_nt = excluded.bz_gsm_nt, bt_nt = excluded.bt_nt,
        updated_at = now()
    where (existing.active, existing.overall_quality, existing.speed_km_s,
           existing.density_cm3, existing.temperature_k, existing.bx_gsm_nt,
           existing.by_gsm_nt, existing.bz_gsm_nt, existing.bt_nt)
        is distinct from
          (excluded.active, excluded.overall_quality, excluded.speed_km_s,
           excluded.density_cm3, excluded.temperature_k, excluded.bx_gsm_nt,
           excluded.by_gsm_nt, excluded.bz_gsm_nt, excluded.bt_nt);
    get diagnostics changed = row_count;
    return jsonb_build_object('changed', changed, 'database_bytes',
                              pg_database_size(current_database()), 'blocked', false);
end;
$$;
revoke all on function public.swml_ingest_observations(jsonb) from public, anon, authenticated;
grant execute on function public.swml_ingest_observations(jsonb) to service_role;
notify pgrst, 'reload schema';
commit;
