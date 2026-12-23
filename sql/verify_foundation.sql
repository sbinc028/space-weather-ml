-- Optional manual integration test in Supabase SQL Editor after 001.
-- All test writes rolled back. Uses an isolated synthetic source.
begin;
do $$
declare
    sample jsonb := '[{"feed":"wind","source":"SWML_TEST_ONLY","observed_at":"2000-01-01T00:00:00Z","active":true,"speed_km_s":400}]'::jsonb;
    result jsonb;
    initial_ingest timestamptz;
begin
    if exists (select 1 from public.swml_observations where source = 'SWML_TEST_ONLY') then
        raise exception 'test source already exists; aborting';
    end if;
    result := public.swml_ingest_observations(sample);
    if (result->>'changed')::int <> 1 then raise exception 'initial insert failed'; end if;
    select ingested_at into initial_ingest from public.swml_observations where source = 'SWML_TEST_ONLY';
    result := public.swml_ingest_observations(sample);
    if (result->>'changed')::int <> 0 then raise exception 'repeat should be no-op'; end if;
    sample := jsonb_set(sample, '{0,speed_km_s}', '410'::jsonb);
    result := public.swml_ingest_observations(sample);
    if (result->>'changed')::int <> 1 then raise exception 'correction failed'; end if;
    if not exists (
        select 1 from public.swml_observations
        where source = 'SWML_TEST_ONLY' and speed_km_s = 410 and ingested_at = initial_ingest
    ) then raise exception 'correction or first-ingestion timestamp wrong'; end if;
    if (select count(*) from public.swml_observations where source = 'SWML_TEST_ONLY') <> 1
        then raise exception 'duplicate row'; end if;
    if has_function_privilege('anon', 'public.swml_ingest_observations(jsonb)', 'execute')
        or has_table_privilege('anon', 'public.swml_observations', 'select')
        or has_table_privilege('authenticated', 'public.swml_pipeline_runs', 'select')
        then raise exception 'unexpected public privilege'; end if;
    raise notice 'V0.1 SQL checks passed';
end;
$$;
rollback;
