# Space Weather ML — V0.4 patch

Apply to the working V0.3 repository. No Git CLI, GitHub Desktop, new account, new secret, or paid service required.

## 1. Supabase first

1. Open your existing Supabase project → **SQL Editor → New query**.
2. Open `sql/004_online_state.sql` from this ZIP, paste the complete SQL into the editor and click **Run**. It creates one service-role-only table. Safe to rerun; existing telemetry and migrations are untouched.
3. Confirm the table exists and is not public (no state values are needed):

```sql
select has_table_privilege('anon','public.swml_online_state','SELECT') as anon_read,
       has_table_privilege('authenticated','public.swml_online_state','SELECT') as user_read,
       has_table_privilege('service_role','public.swml_online_state','SELECT') as backend_read;
```

Expected: false, false, true. Existing V0.3 migration `003_ml_snapshot.sql` must already be applied.

Optional historical coverage audit (actual telemetry; no secret values):

```sql
select source, feed, min(observed_at) as first_utc,
       max(observed_at) as last_utc, count(*) as original_rows
from public.swml_observations
group by source, feed
order by source, feed;
```

Complete paired feature sample counts, gaps, invalid and missing pairs, replay and batch training/evaluation coverage are computed and logged by the jobs from the bounded 14-day snapshot. Live database coverage was not available to the patch developer. Do not infer complete coverage from raw row totals.

## 2. Upload GitHub files

1. Download a backup of the current working branch using **Code → Download ZIP**.
2. Extract this patch. Its root matches the repository root.
3. On the repository's default branch, choose **Add file → Upload files**. Drag the extracted root's visible folders and files (preserving paths, not the enclosing ZIP or enclosing extraction folder). GitHub must show paths such as `ml/online.py`, not just `online.py`. Commit with message `V0.4 online learning`. If folder drag/drop is unsupported, navigate to each repository folder and upload its corresponding files there.
4. Hidden files: explicitly edit these two files in GitHub using the pencil icon and replace their entire contents with the patch versions; preserve their exact paths:
   - `.github/workflows/collect.yml`: open repository → .github → workflows → collect.yml.
   - `.gitignore`: repository root. Do not upload a renamed `gitignore.txt`.
5. Do not modify Supabase URL or keys. Existing **SUPABASE_URL** and **SUPABASE_KEY** repository secrets are reused. Do not put keys in a file or browser.
6. If an automated run occurs before all files are committed, normal telemetry publication should remain independent; rerun manually after the upload is complete.

### Exact file list

Modified:
- `.github/workflows/collect.yml`
- `.gitignore`
- `CHANGELOG.md`
- `PROJECT_SCOPE.md`
- `README.md`
- `PATCH_INSTRUCTIONS.md`
- `requirements-ml.txt`
- `frontend/package.json`
- `frontend/package-lock.json`
- `frontend/src/MachineLearning.tsx`

New:
- `ml/online.py`
- `ml/online_publish.py`
- `ml/synthetic.py`
- `sql/004_online_state.sql`
- `tests/test_online.py`
- `frontend/src/OnlineLearning.tsx`
- `frontend/src/onlineData.ts`
- `frontend/src/onlineData.test.ts`
- `frontend/src/LearningLab.tsx`
- `frontend/src/learningLab.ts`

Deleted: none. No generated JSON, model state, node_modules, credentials, or telemetry included.

## 3. Initialize and verify

- GitHub → **Actions → Collect solar wind → Run workflow → Run workflow** on the default branch.
- Collector and standard publication should succeed. Inspect **Prepare ML dependencies** (Python tests), **Score and publish ML** (V0.3), and **Update online ML and drift signals** (V0.4).
- On the first online run, the step should show publication status, source name, complete feature count, learned, added, persistence, coverage and quality. `initialized` means a new state was built by replaying available points. `warming_up` is normal: 288 complete five-minute samples are needed **after** the rolling feature exclusion and 30-minute eligibility delay. Do not lower warm-up requirements. Batch models still require their own chronological train/validation/holdout counts.
- Run again immediately and/or after the next scheduled collection. Verify `persistence: restored`. If telemetry is unchanged, `added: 0` and the learned count is unchanged. With new eligible observations, `added` should increase by only the new complete samples. A `replayed_correction` result indicates an older paired feature was added or revised; it triggers a bounded chronological rebuild with explicit status. `incompatible_replay` / `invalid_state_replay` explicitly report recovery, not routine resets.
- In Supabase SQL Editor (do not select or share payload):

```sql
select id, version, updated_at, octet_length(payload) as encoded_bytes
from public.swml_online_state;
```

Expected one row (id 1). Size changes with the retained journal; row is overwritten, not appended. Database access is restricted to the backend secret. Do not download or edit this binary state. Monitor total database usage using existing collector logs.

## 4. Dashboard acceptance

Open GitHub Pages after deployment and refresh.

- Explore and Science remain functional. Machine Learning is still the same top-level tab.
- ML shows independent batch and online readiness. Try each spacecraft and the 6h/24h/72h/7d range. Online data may exist while batch models warm up.
- When data is ready: confirm three score series, independent visibility, threshold reference, flagged interval selection, drift markers (only if signals exist), adaptation feature picker and online inspector. The batch details retain original measurement history, inspector, and PCA where batch scores exist. Changing time range should affect all shown plots.
- Open online diagnostics: state status/age, warm-up, sample count, processing time, state bytes, quality and daily chronological replay. Compare only common scored bins. Replay might not yet have common batch-holdout scores.
- Test learning lab with Stable, Isolated spike, Gradual drift and Sudden shift; Play, Pause, Step, Reset, adaptation speed. Synthetic lab must not modify production state.
- Try both themes and narrow/mobile layout. No model claims storm prediction.

## 5. Troubleshooting / rollback

- Missing or error online snapshot: check the online step and SQL migration; confirm V0.3 snapshot RPC exists and existing secrets are still configured. A failed online step is non-blocking for collection and Pages. A successful state write with failed publication is safe: the next run restores state and republishes without duplicate learning.
- No online score yet: check complete bins, not raw records. Data quality gaps restart rolling features; the last 30 minutes are intentionally ineligible.
- High or low flags: inspect comparative scores, history and reference statistics. Threshold 0.99 is an uncalibrated conservative initial value; do not lower it to create flags. Synthetic stable runs can have flags and an isolated spike can be missed.
- State missed more than 14 days: beyond-snapshot gap is reported; older telemetry is retained but unavailable for the bounded online correction mechanism. Rebuilds can lose learning older than 14 days. No automatic drift-triggered reset.
- Roll back: restore the modified V0.3 files from the backup (especially workflow, frontend manifest/lock, MachineLearning, requirements, .gitignore); remove only the newly added files if desired via GitHub UI. The SQL table can remain unused to preserve state; do not delete observations. Run the V0.3 workflow and verify as before.
- Actual live Supabase and Pages deployment require your manual run. Local tests use synthetic fixtures and mocked failure paths; see delivery note. No real NOAA accuracy metrics are claimed.

## 6. Local verification

- Python 3.12.16; NumPy 2.3.5; scikit-learn 1.8.0; River 0.23.0.
- 45 Python unit tests passed (37 existing + 8 online). Includes exact state resume equivalence, mocked durable state round trip, correction replay, synthetic drift and failure isolation.
- 25 frontend tests passed (21 existing + 4 online/lab).
- Production TypeScript/Vite build passed, including repository-relative asset and credential checks. Existing large Plotly chunk warning remains.
- Synthetic scenario output is summarized in README; the actual database migration and deployed Pages run were not executed here.
- Headless Chromium with synthetic snapshots: three-model timeline, independent visibility, feature selection, diagnostics, batch PCA, spacecraft warm-up, lab Play/Pause/Step/Reset, adaptation slider, theme toggle, and 390px mobile width verified. No page errors. Real GitHub Pages acceptance remains pending.
