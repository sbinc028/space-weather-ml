# V0.2.1 patch — GitHub website installation

Apply to the **working V0.2 repository**, not a blank repository. Save a backup of your current GitHub repository (Code → Download ZIP) first.

## 1. Extract and upload

Extract this ZIP on your computer. Each file path below is relative to the repository root. Do not upload the ZIP itself or a new outer directory. Open each folder on GitHub (Code tab), click **Add file → Upload files**, drag the files into that folder and commit. Existing files of the same name are replaced. For an existing single file you can alternatively open it, click the pencil, replace all text with the matching extracted file and commit. Keep extensions and folder names exact.

| GitHub directory | New files | Replace these files |
|---|---|---|
| root | PROJECT_SCOPE.md (if absent) | README.md, CHANGELOG.md, PATCH_INSTRUCTIONS.md (if present), PROJECT_SCOPE.md (if present) |
| collector/ | aurora.py | export_dashboard.py |
| frontend/ | — | package.json, package-lock.json |
| frontend/src/ | Explore.tsx, AuroraMap.tsx, MagneticVector.tsx, observatory.ts, observatory.test.ts, coastlines.json | main.tsx, Chart.tsx, data.ts, plotly.d.ts, style.css |
| tests/ | test_aurora.py | — |

**No deleted files. No changes to AGENTS.md, .github/workflows/collect.yml, SQL, Supabase, or GitHub Secrets.** Do not paste Python into YAML; there is no YAML update to make. Keep the existing V0.1 collector, V0.2 files and database intact. If uploading in several commits, let collection runs finish after all files have been uploaded.

## 2. Run and deploy

- Repository → Actions → Collect solar wind → Run workflow → default branch → Run workflow.
- Wait for collect, publish and deploy to succeed. The publish job runs npm ci, frontend tests, build, and the Python exporter. It automatically publishes the updated dashboard and optional aurora data.
- Settings → Pages must remain set to **GitHub Actions**. Click Visit site. Hard refresh (Ctrl+F5).
- Supabase is ready as-is. No SQL or secret changes. Do not upload any credentials.

## 3. Acceptance checklist

- Explore opens by default; Science tab works and retains its filters when switching.
- Explore: select each spacecraft, check readings and dates, toggle Sun fact, observe flow and shield; spacecraft positions are schematic. Old or missing plasma pauses flow.
- Aurora: North/South, pointer and latitude/longitude readout, forecast validity and freshness; forecast may already be expired due to scheduling drift. NOAA outages must not prevent solar-wind publication.
- Science: seven original charts and pressure chart, 1h/6h/24h/7d/30d, source filters, zoom/reset, technical panel. Vector: rotate/zoom/reset, source and historical slider, numeric GSM components, missing vector state.
- Light/dark, mobile, reduced-motion. Verify another scheduled job succeeds.

## 4. Troubleshooting / rollback

- If npm ci fails, confirm both package.json and package-lock.json were replaced.
- If the dashboard still looks old, check the latest deploy job and refresh browser cache.
- If aurora is unavailable, inspect the exporter log; retry later. Solar wind should still publish. Old forecasts are explicitly labeled. Fresh runners have no persistent aurora cache.
- 3D requires WebGL; numeric components remain usable. 
- Rollback: re-upload original V0.2 versions of changed files from your backup, remove only the new source/test files and aurora.py listed above (and PROJECT_SCOPE.md only if it was absent), then rerun the workflow. No database rollback required.

## Local validation

Python unittest: 27 tests passed. Frontend: 8 tests passed. TypeScript/Vite production build and Pages relative-path/credential checks passed. NOAA live JSON schema validated. Browser UI test could not start because the installed Chromium executable was missing; interactive and responsive checks remain pending. GitHub/Supabase live deployment must be verified by the repository owner.
