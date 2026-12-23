# V0.2.2 patch — install using GitHub website

Apply to your **working V0.2.1 repository**. This ZIP is an incremental patch, not a complete project.

## 1. Back up
GitHub repository → Code → Download ZIP. Keep that V0.2.1 backup. Extract the new patch separately.

## 2. Upload
In GitHub's Code tab, open each folder below, select Add file → Upload files, drag the corresponding extracted files into that folder, then Commit changes. Match the names and directories exactly; do not upload the ZIP or an extra outer folder. Replace existing files of the same name. For a single existing file you may also use its pencil icon to replace its content.

| Directory | Add | Replace |
|---|---|---|
| root | — | CHANGELOG.md, PROJECT_SCOPE.md, README.md, PATCH_INSTRUCTIONS.md |
| frontend/ | SCIENCE_NOTES.md | package.json, package-lock.json |
| frontend/src/ | academy.ts, playground.ts, playground.test.ts, ExploreHub.tsx, LabControls.tsx, Playground.tsx, SpaceAcademy.tsx | Explore.tsx, MagneticVector.tsx, main.tsx, style.css |

No files deleted. No changes to AGENTS.md, Python, SQL, database, workflows or GitHub Secrets. No new dependencies (package version metadata alone changes).

## 3. Deploy
1. After all files are committed, go to Actions → Collect solar wind → Run workflow → default branch → Run workflow.
2. Wait for collect, publish and deploy jobs to succeed. The existing workflow runs npm ci, tests, production build and the export.
3. Settings → Pages must remain GitHub Actions. Click Visit site; Ctrl+F5 to refresh.
4. Supabase: no SQL required. Secrets: no new or changed values. Workflow: no YAML changes.

## 4. Owner acceptance checklist
- Explore → Live Observatory: spacecraft readings, freshness, mission cards, aurora map, Sun fact; wind animation pauses for stale or missing plasma.
- Switch to Sandbox, change speed/density/Bz, pause/resume animation; check simulated labels and unchanged actual mission readings and NOAA forecast. Return to Live; raw observations return.
- Playground: race start/pause/resume/replay/reset and use current; shield speed and density alter pressure; orientation direction; aurora select species/altitude and pause; magnetic vector rotate/zoom/reset with magnitude and Bz; scale mode, zoom, click objects, log/linear. Leave animated labs and return; no leftover animation.
- Academy: complete/replay quiz, discover facts, unlock badges, navigate or reload and check persistence; reset locally. Block storage if desired and confirm play still works.
- Check keyboard navigation and range sliders; light/dark; narrow mobile and desktop; reduced-motion mode.
- Science: original seven charts plus pressure, source and range filters, GSM historical vector, zoom/reset, pipeline health. Sandbox must not affect data.
- Confirm successful scheduled run after deployment.

## 5. Troubleshooting / rollback
- npm ci error: verify both package metadata files were uploaded. Build error: verify all new source files and exact case.
- Old website: check deploy status, then hard refresh. Data missing/stale: inspect Actions export; experiments still work without published observations. Use-current is disabled if required data are stale, missing or beyond lab bounds.
- 3D requires WebGL; numeric readings remain available. Reduced motion skips the race animation to the completed state and disables decorative continuous motion.
- To roll back, re-upload replaced files from the V0.2.1 backup, remove only the new files listed above, rerun the workflow and refresh. No database rollback.

## Local verification
Reconstructed the frontend from the supplied V0.2.1 patch and the prior V0.2 ZIP (original Vite config, build checks and data tests). Node 24: 18 tests passed (8 regressions + 10 new), TypeScript and Vite production build passed, relative Pages-path and bundle credential/configuration checks passed. Existing Plotly chunk size warning remains. Browser smoke test could not launch: Chromium executable missing. Desktop/mobile visual and interactive verification, actual NOAA/Supabase workflow and live deployment remain to be checked by the owner. Python not retested because backend is unchanged and the full V0.1 sources were not supplied.
