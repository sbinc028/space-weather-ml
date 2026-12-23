# Space Weather ML V0.2 — browser-only patch instructions

This patch assumes V0.1 collection is already working in a public GitHub repository.
No Git CLI, GitHub Desktop, local Python or Node installation is needed for deployment.
Keep the original V0.1 ZIP as a backup. Do not upload this ZIP itself to GitHub.

## 1. Supabase — one additive read-only migration

1. Open your existing Supabase project. Do not create a new project.
2. Click **SQL Editor → New query**. Open the extracted
   `sql/002_dashboard_export.sql` in a text editor, copy all of it into the SQL
   Editor, then click **Run**. Expected: success, no result rows.
   This is the only V0.2 migration. Do not re-run 001.
3. Open another SQL Editor query and run:

```sql
select
  has_function_privilege('service_role','public.swml_dashboard_snapshot(timestamptz)','execute') as backend_allowed,
  has_function_privilege('anon','public.swml_dashboard_snapshot(timestamptz)','execute') as anonymous_allowed,
  has_function_privilege('authenticated','public.swml_dashboard_snapshot(timestamptz)','execute') as authenticated_allowed;
```

Expected: true, false, false.

4. Test read-only export without revealing the full dataset in SQL Editor:

```sql
with s as (select public.swml_dashboard_snapshot(now()) as snapshot)
select jsonb_array_length(snapshot->'rows') as exported_rows,
       snapshot->>'last_success' as last_success
from s;
```

Expected: exported_rows > 0 if observations exist in the last 30 days; last_success
is the latest successful collection timestamp. See Table Editor → swml_observations
and swml_pipeline_runs to confirm your existing records remain.

**Preservation:** the migration creates/replaces one read-only function and grants only
backend service-role access to it. It does not modify tables, existing grants,
credentials, RLS, observations, collector, run history or retention policies.
No new database secrets are needed.

## 2. GitHub — exact patch manifest

Extract the ZIP on your computer. All paths below are relative to the root of your
existing repository (where collector/ and README.md already exist).

| Modified (replace existing; merge any personal edits) | New |
|---|---|
| .github/workflows/collect.yml | collector/export_dashboard.py |
| .gitignore | sql/002_dashboard_export.sql |
| README.md | tests/test_dashboard.py |
| CHANGELOG.md | PATCH_INSTRUCTIONS.md |
| | frontend/index.html |
| | frontend/check-build.mjs |
| | frontend/package.json |
| | frontend/package-lock.json |
| | frontend/tsconfig.json |
| | frontend/vite.config.ts |
| | frontend/src/Chart.tsx |
| | frontend/src/data.ts |
| | frontend/src/data.test.ts |
| | frontend/src/main.tsx |
| | frontend/src/plotly.d.ts |
| | frontend/src/style.css |

Deleted: **none**. Unchanged: V0.1 collector files, sql/001_data_foundation.sql,
sql/verify_foundation.sql, tests/test_collector.py, AGENTS.md and PROJECT_SCOPE.md.

1. Open your repository on GitHub → **Code** → select the default branch (usually main).
2. Click **Add file → Upload files** at the repository root.
3. Drag the extracted frontend folder, collector folder, sql folder, tests folder
   and README.md, CHANGELOG.md, PATCH_INSTRUCTIONS.md into the upload area.
   These folders contain only new files; existing files in GitHub are not deleted.
   Check paths in the upload preview: frontend/src/main.tsx, collector/export_dashboard.py,
   etc. Do not upload an outer patch folder or nest frontend inside another frontend.
   If dragging folders is not supported, open the matching repository folder and
   upload files there; for new folder paths use Add file → Create new file and
   enter the full relative path, then paste its contents.
4. Commit directly to the default branch (or merge a pull request into it).
5. Update `.gitignore` manually if hidden-file upload fails: open existing .gitignore,
   click the pencil edit icon, append the four frontend ignore rules from the patch
   (keep personal rules), click **Commit changes**.
6. Configure Pages before replacing the workflow:
   - Repository **Settings → Pages** → Build and deployment → Source:
     **GitHub Actions**. Do not select deploy from branch or add a suggested template.
   - Under Settings → Environments, if github-pages exists, ensure it permits the
     default branch and no reviewer requirement blocks the scheduled job.
   - Keep repository public for the free hosting target.
7. Replace workflow manually (do this last):
   - Code → .github → workflows → collect.yml → pencil edit icon.
   - Copy the full patched .github/workflows/collect.yml into the editor.
   - Commit changes to the default branch. If missing, use root Add file →
     Create new file and type `.github/workflows/collect.yml` as filename.
   - Existing collection steps, 15-minute cron and concurrency group are preserved;
     new publish and deploy jobs run after a successful collector run.
     No separate scheduled workflow is needed.

### Secrets

Repository Settings → Secrets and variables → Actions:

| Name | Status |
|---|---|
| SUPABASE_URL | Existing; keep unchanged |
| SUPABASE_KEY | Existing backend secret or service-role key; keep unchanged |
| New secrets | None |

Never paste secrets in frontend files, workflow text or SQL. The export step alone
receives the existing credentials, in addition to the unchanged collector step.
The frontend build receives no Supabase credentials. Only generated observations and
whitelisted numeric health statistics are published; no errors, headers or keys.

## 3. First deployment

1. Go to **Actions → Collect solar wind → Run workflow**; choose the default branch
   and click Run workflow again. If workflow runs are disabled, enable it first.
2. Open the run. Expect three green jobs: collect, publish, deploy.
   The publish job builds and tests the frontend, then logs export row count and
   byte size. It should not log database records or credentials.
3. In Settings → Pages, click **Visit site**. For the ordinary project site,
   the URL is https://YOUR-GITHUB-USERNAME.github.io/YOUR-REPO-NAME/ .
   The deploy job's github-pages environment also links to the site.
4. Use the existing schedule to refresh every ~15 min. GitHub schedules can slip;
   the site is not a live streaming service. No deployment happens after failed
   collection, failed export, failed build or failed artifact upload. The previous
   successful site stays accessible and its timestamp ages. The first unsuccessful
   deployment will not yet have a site.

GitHub docs: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

## 4. Acceptance checklist

- [ ] Site opens at the repository Pages URL; no broken assets.
- [ ] All seven measurement cards are visible; newest readings match corresponding
  feed/source records in Supabase (units in headings; UTC observation times).
- [ ] Use 1h, 6h, 24h, 7d, 30d. Early in collection longer windows are partly empty;
  no historical values are generated. Charts end at the snapshot's as-of time.
- [ ] Uncheck one spacecraft, then choose All. Each chart and current readings update.
  Solid/dashed/dotted lines distinguish sources. NOAA active is a designation, not
  a guarantee of measurement quality.
- [ ] Hover a point for exact UTC timestamp, value, active flag and quality code.
  Drag to zoom, choose pan from chart toolbar, use Reset charts to return to
  the selected time range; mouse wheel zoom is supported.
- [ ] Null latest readings show Missing (—); no matching record shows Unavailable.
  Gaps are not connected across missing data. Values older than 30 min are Stale;
  publication older than 45 min is Delayed. Missing values are not backfilled.
- [ ] Expand technical panel; last successful collection, status and per-feed
  numerical diagnostics match the last published collection. Run details are not
  real-time after a newer failed collection; consult Actions.
- [ ] Toggle theme and narrow browser to mobile width; no horizontal page scrolling.
- [ ] Run workflow again or wait for next scheduled run: publication timestamp
  advances. Verify V0.1 still adds observations and logs runs in Supabase.
- [ ] Visit the site URL followed by data.json. It contains schema, timestamps,
  health counters and observations, not credentials. Inspect browser Network:
  dashboard loads its own static assets, not Supabase.

### Sampling / bounds

Rows retain exact observed timestamps. Plasma and magnetic rows are exported separately.
Last 24h: every original record. Older than 24h through 7d: latest actual record in each
5-minute bucket per feed/spacecraft. Older than 7d through 30d: same at 30-minute resolution.
The publication timestamp is the UTC export-generation time; Pages deployment completes shortly afterward. These are samples, not averages or reconstructed observations; extremes may be missed.
The database retains full-resolution history unchanged. Export fails safely over 60,000
rows or 8 MiB; previous deployment remains. JSON has no credentials and is not committed.
The browser loads one snapshot and rechecks every 5 minutes.

## 5. Troubleshooting

| Symptom | Action |
|---|---|
| collect fails | Read existing collector logs; verify NOAA, key and Supabase project status. No deployment is attempted. |
| Export fails / HTTP error | Confirm migration 002 succeeded, function rights, backend secrets and schema cache; retry by running workflow. |
| Export limit reached | Review source count/volume; do not delete history. Keep existing site and request a bounded-export adjustment. |
| Build fails | Confirm all frontend files including package-lock.json were uploaded at correct paths. Read build log. |
| Deploy fails | Settings → Pages → GitHub Actions; check github-pages environment/default branch and pages/id-token permissions. |
| 404 / no data | Check deploy job is green, open exact Visit site URL with trailing slash, refresh. |
| Data appears stale | Check source times and last successful run; missed schedules can delay data. Run manually if needed. |
| No 7d/30d history | Normal until V0.1 accumulates observations; NOAA live windows are limited. |

## 6. Rollback (no Git command line)

1. In Code → .github/workflows/collect.yml edit the workflow and paste the unmodified
   collect.yml from your V0.1 ZIP. Commit. This restores collector-only scheduling.
2. Optional: Settings → Pages → Unpublish site (or disable Pages if shown).
   Otherwise the last dashboard may remain served but will not refresh.
3. The new Supabase function is harmless if retained. To remove it, SQL Editor:
   `drop function if exists public.swml_dashboard_snapshot(timestamptz);`
   This does not delete observations, logs, tables or credentials.
4. Optional: remove added dashboard files through GitHub's file deletion controls,
   restore original README/CHANGELOG and .gitignore from your prior version.
   Do not delete collector/ or sql/ folders wholesale. Do not remove the secrets.
5. Run Collect solar wind manually and ensure collection succeeds.

## 7. Local validation record

Python unittest: 22 passed (16 existing collector tests + 6 export tests).
Frontend: 5 deterministic tests passed; TypeScript and Vite production build succeeded
with relative asset paths and bundle credential-pattern checks. Local PostgreSQL-compatible PGlite smoke test verified
migration/re-run, sampling tiers, source/feed separation, run health and grants.
Export tests verify bounds, nulls, UTC, duplicate rejection, safe health whitelist,
and preserving the previous file on size failure. Local Chromium interaction checks using synthetic fixture data passed for seven plots, range/spacecraft selection, null display, reset control, health panel, dark theme, nested repository URL, and mobile width. Desktop/mobile screenshots were inspected. No live Supabase/GitHub deployment
was executed; run the checklist above after applying the patch.
