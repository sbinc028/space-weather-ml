# V0.3 patch — apply to working V0.2.2

## 1. Back up
Download your current repository using GitHub **Code → Download ZIP**. Keep the existing deployed version and secrets; no telemetry is changed.

## 2. Supabase first
Open your existing project → SQL Editor → New query. Copy the complete contents of `sql/003_ml_snapshot.sql`, then Run. Safe to rerun. Keep migrations 001 and 002. This adds only a read-only service-role RPC; no new tables, grants to public roles, or stored ML binaries.

Optional coverage audit (run before deployment):
```sql
select feed, source, count(*) as rows, min(observed_at), max(observed_at),
       count(*) filter (where case when feed='wind'
          then speed_km_s is null or density_cm3 is null or temperature_k is null
          else bx_gsm_nt is null or by_gsm_nt is null or bz_gsm_nt is null or bt_nt is null end) as incomplete
from public.swml_observations
where observed_at >= now()-interval '14 days'
group by feed,source order by source,feed;
```
For cadence, run:
```sql
with recent as (
 select feed,source,observed_at-lag(observed_at) over
 (partition by feed,source order by observed_at) as gap
 from public.swml_observations where observed_at >= now()-interval '14 days'
)
select feed,source, percentile_cont(0.5) within group (order by extract(epoch from gap)) as median_seconds,
 count(*) filter(where gap>interval '2 minutes') as long_gaps from recent group by feed,source;
```
Verify bounded snapshot with `select jsonb_array_length(public.swml_ml_snapshot(now()));`. Anomaly outputs are intentionally published to static ml.json, not written to Supabase. Existing measurement retention is unchanged.

## 3. GitHub website
Extract the patch locally. Upload files into their matching repository directories using **Add file → Upload files**. For a new directory, GitHub **Add file → Create new file** accepts e.g. `ml/features.py`; paste the file contents and commit. Replace existing files by uploading with the same name or using the file's pencil edit button. Do not upload the ZIP itself or a containing folder.

New:
- `ml/__init__.py`, `ml/features.py`, `ml/model.py`, `ml/publish.py`
- `requirements-ml.txt`
- `sql/003_ml_snapshot.sql`
- `tests/test_ml.py`
- `frontend/src/mlData.ts`, `frontend/src/mlData.test.ts`, `frontend/src/MLPlot.tsx`, `frontend/src/MachineLearning.tsx`

Modified:
- `frontend/package.json`, `frontend/package-lock.json`
- `frontend/src/main.tsx`, `frontend/src/Chart.tsx`, `frontend/src/style.css`
- `.github/workflows/collect.yml` (navigate manually to .github → workflows → collect.yml → pencil; replace entire file)
- `.gitignore`, `README.md`, `PROJECT_SCOPE.md`, `CHANGELOG.md`, `PATCH_INSTRUCTIONS.md`

Deleted: none. Upload the workflow **last** to prevent partial deployment.
No new GitHub Secrets. Keep existing SUPABASE_URL and SUPABASE_KEY. Python dependencies install automatically in publish; frontend dependencies unchanged.

## 4. Initial training and deployment
GitHub → Actions → Collect solar wind → Run workflow → main. Collection runs as before, then publishing installs ML dependencies, restores model cache, runs tests, scores ML, publishes assets and deploys. No separate training workflow is needed. First successful eligible run trains models; UTC daily cutoff means insufficient history on first day is normal.

Open run logs → publish → Score and publish ML. Look for ML publication: ready or warming_up, and per-spacecraft counts. If dependencies or ML fail, the normal dashboard still publishes. Check the step warning and Supabase migration; do not change secrets if normal collector works. Cache save failure causes retraining on subsequent runs; it does not affect telemetry.

## 5. Acceptance checklist
- Existing Explore and Science tabs, learning activities and sensor charts work.
- Machine Learning tab loads; source selector and 6h/24h/72h/7d filters work.
- If ready: click timeline/measurement/PCA points and interval selector; inspect deviations and model comparison.
- Science: enable ML anomalies; orange diamonds identify flagged original observations.
- Check dark/light, mobile, stale/empty or warming-up status.
- Check site URL + `ml.json` for current snapshot, model version, quality counts and training/validation/holdout periods.
- Confirm training ends before validation and validation ends before holdout; no labels or forecasts claimed.
- If warming up, run again after sufficient history accumulates and the next UTC day starts. See README for sample gates.

## 6. Rollback
Use GitHub History to restore previous contents of modified files (or your backup); remove newly added files if desired. Restore workflow first, then manually run collection. Optional SQL cleanup: `drop function if exists public.swml_ml_snapshot(timestamptz);` This does not delete telemetry. GitHub Actions caches may be deleted through Actions → Caches; no need to change existing secrets.
