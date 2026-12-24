# Space Weather ML — V0.4

NOAA SWPC → Python 3.12 → Supabase PostgreSQL → Python JSON export → React / Plotly.js → GitHub Pages.
No paid infrastructure. The optional ML publication job uses pinned NumPy, scikit-learn and River.

## V0.4 incremental learning

- Per spacecraft, reuse the seven causal V0.3 features. River Half-Space Trees: 10 trees, height 8, 288-sample reference window, seed 42. A score is withheld until 288 complete points have been learned (24 hours at full five-minute coverage, longer with gaps). Incremental work runs on the existing collection workflow, independently of V0.3 readiness.
- Apply prior running min/max scaling in explicit feature order, clipping unseen extremes to [0,1] (constant features map to midpoint or edge). Score before updating the tree, scaler or descriptive reference. Learn all valid observations, including flagged points; this adapts to shifts but can absorb unusual conditions. Evolving extrema change feature coordinates, which can distort the tree's historical reference mass. Clipping also loses extreme magnitudes. These are experimental tradeoffs, not calibrated detection.
- Configurable score threshold 0.99 in `ml/online.py` (change configuration version for semantic changes). Higher raw score means more unusual, not a probability. Conservative initial threshold was chosen using synthetic behavior, not optimized on real telemetry. It can miss isolated spikes; stable synthetic signals can flag. No reliable labels exist to measure real accuracy.
- River ADWIN (delta 0.002, clock 16 samples) monitors speed scaled 250–850 km/s, log density 0–5, total field 0–30 nT (bounded to [0,1]), and binary flag frequency after warm-up. These fixed ranges avoid confusing adaptive scaling with drift. Signals detect mean changes, not physical causes or every distribution change; they do not automatically reset the anomaly model. An EWMA (alpha 0.02) is display-only, uses the prior reference and is distinct from HST.
- Existing 14-day bounded snapshot is authoritative for recoverable data. Wait 30 minutes after bin completion before learning to reduce revisions. Atomic private row in `swml_online_state` holds complete model/preprocessor/drift state, watermark, configuration/version, and bounded score/signature journal. Overlaps do not relearn samples. Within the revisitable window, late/corrected or subsequently invalidated feature bins trigger a **reported deterministic rebuild** from the available 14-day snapshot. Boundary margin excludes the oldest 35 minutes from correction comparisons (rolling feature context may be incomplete). Later corrections outside the window cannot be recovered; gaps exceeding it are explicitly reported, and existing state continues if compatible. Missing/incompatible/corrupt state initializes via replay. Normal runs continue the saved state; no drift-triggered reset. A correction rebuild may forget learning older than 14 days. The durable table is service-role-only; its trusted pickle must never be supplied by a user, public cache or browser.
- One replace-in-place row, max 6 MiB compressed / 8 MiB base64; actual size shown in diagnostics. PostgreSQL autovacuum reclaims old row versions. Monitor total database size using the existing collector diagnostics. No binary commits or GitHub cache reliance for online state. V0.3's existing cache is retained unchanged.
- Online JSON is independent of batch JSON, at most 7 days / 2016 bins per spacecraft / 6000 total and 8 MiB; only numerical diagnostics, never state payload. Three-model timeline divides each score by its own threshold; not comparable probabilities. Compare matching scored bins, flag counts/minutes, agreement, coverage and score distributions. Daily independent chronological replay uses the current available window, paired only with batch holdout scores (after batch validation); timestamp gaps remain visible. Replay is bounded and may differ from long-running state with older learning. Model updates occur after scoring, with no future features.
- Learning lab is a browser-only illustrative EWMA simulation, not production River and not NOAA data. No effect on state or parameters.

Run deterministic synthetic feature scenarios locally: `python -m ml.synthetic`. With the pinned River configuration, 1200 synthetic bins per scenario (1180 missing scenario), first 288 warm-up:

| Scenario | Scored | Flagged | ADWIN signals |
|---|---:|---:|---|
| Stable | 912 | 78 | flag rate: 1 |
| Isolated spike | 912 | 28 | none |
| Gradual drift | 912 | 80 | speed: 2, flag rate: 2 |
| Sudden shift | 912 | 45 | speed: 1, flag rate: 1 |
| Temporary disturbance | 912 | 34 | speed: 1 |
| Missing bins | 892 | 68 | flag rate: 1; one gap |

Synthetic feature scenarios are diagnostic, not instrument simulations or evidence of real-world accuracy. The isolated spike score increased but did not exceed the threshold. In the sudden shift, first speed drift signal occurred 39 samples after the shift. Flag rate can drift under stable physical conditions; do not treat it as a physical measurement.

Local online job (apply migration first, use backend credentials only):
```sh
python -m ml.online_publish frontend/public/online.json
```

Actual NOAA history, quality and model readiness are reported on the first deployed run and in the dashboard. No live database credentials are packaged; real coverage could not be measured during development.

## V0.3 anomaly detection

Five-minute UTC bins use the latest original measurement per feed and spacecraft, with both feeds required. Score timestamp is the completed bin end (both originals precede it). No forward filling, interpolation or cross-spacecraft pairing. Missing, invalid and absent bins reset six-bin rolling history. Counts are sampled records, not raw one-minute population; SQL audit in PATCH_INSTRUCTIONS.md reports original cadence and coverage. NOAA quality codes are not interpreted as ground truth.

Features (ordered, f1): speed km/s; ln(1+density in cm⁻³); ln(1+temperature in K); total field nT; clipped −Bz/Bt (southward fraction); speed change over previous 5 min (km/s); population SD of field over six consecutive bins (30 min, nT). Logs reduce skew; orientation captures field direction without duplicating all components. Proton pressure (1.67262192369e−6 × density × speed² nPa) and all raw components are descriptive only; pressure, Bx/By, rolling means/medians and extra derivatives are excluded to avoid redundant weighting. An inspector deviation is descriptive, not an Isolation Forest explanation or causal attribution.

- Bounded read: 14 days, max 60,000 sampled feed rows. UTC midnight cutoff; each spacecraft independently splits available elapsed time 60/20/20 into training/validation/holdout. Minimum usable bins: 288/72/72. Only complete bins before the daily cutoff are fit; holdout and live scores use frozen training & validation parameters. No shuffled split.
- Statistical: max absolute robust deviation from training median, scale = 1.4826×MAD, SD fallback for effectively constant MAD, numerical floor max(1e−6, abs(median)×1e−6). Conventional z scores published for comparison. Threshold 4.5; variable flags are |deviation| ≥ threshold.
- Forest: StandardScaler then IsolationForest (64 trees, 256 max samples, seed 42, one worker). Score = negative score_samples, higher more unusual; threshold is validation 98th percentile. Threshold constants in ml/model.py (change model/cache version when changing definitions). Scores are not probabilities.
- PCA: training-scaled features, two components, full deterministic SVD. Projection only, not detection.
- Holdout metrics: counts, sampled flagged minutes (5 × count), agreement, score quantiles, daily counts, coverage across first/last scored bins. No reliable labels, so no accuracy/false-positive claims. Consecutive either-model flags group only if exactly 300 s apart; missing or normal bins interrupt intervals. Point timestamps refer to bin ends. Actual duration is not known.
- Published history: at most 7 days and 2016 scored bins/spacecraft, 12,000 total, 8 MiB. Coverage is fraction of expected bins between first and last published score, not full raw coverage. Only scores after validation cutoff are publicly shown. Daily cache stores trained models and fixed evaluation; model metadata appears in static JSON, no extra database storage. GitHub cache is best-effort, trusted default branch only, never committed; cache eviction triggers retraining. Failed ML does not block normal publication; existing model retained in cache, while a failed run publishes an explicit error or missing ML asset. Daily retraining can change scores for the same historical interval; results are not a permanent event ledger.
- Current defaults are conservative, pending actual database inspection and live run. Training coverage, sensor changes and instrument problems can affect the model. No forecasts, operational alerts or storm probabilities.

Local ML run (after migration, backend credentials only):
```sh
python -m pip install -r requirements-ml.txt
python -m unittest discover -s tests
python -m ml.publish frontend/public/ml.json
```
Synthetic test fixtures verify invariants; they are not published or treated as observed space weather.

## V0.2.2 Space Science Playground

Explore now has Live Observatory (NOAA readings or clearly labeled local sandbox), five interactive science labs, and Space Academy (18 randomized quiz questions and seven browser-local badges). The labs can use recent in-range NOAA readings as starting values but never change them. Academy stores only earned badge identifiers, with a session-only fallback. Science remains independent. No setup or new services required. See [scientific notes](frontend/SCIENCE_NOTES.md).

## V0.2 dashboard

See [PATCH_INSTRUCTIONS.md](PATCH_INSTRUCTIONS.md) for browser-only installation, deployment, validation and rollback.
The public site publishes measurements only after successful collection, build and export.
Full-resolution observations are retained in the database; the bounded snapshot shows the past 30 days with 5- and 30-minute sampling for older data.

### Local dashboard development

From the repository root, apply sql/002_dashboard_export.sql to Supabase first.
With backend secrets set only in the terminal, run:

```sh
python -m collector.export_dashboard frontend/public/data.json
cd frontend
npm ci
npm test
npm run dev
```

The generated data file is ignored by Git. Use Node 22 (22.12+). Build with npm run build; the relative base path supports GitHub Pages repository URLs.

## V0.1 foundation (unchanged)

## Quick start

1. Extract this patch into the root of your Git repository. Keep your existing
   AGENTS.md and PROJECT_SCOPE.md. If any file already exists, merge rather than
   overwrite personal configuration (particularly .gitignore).
2. Create a **Free** Supabase project. In SQL Editor, run
   `sql/001_data_foundation.sql`. Optionally run `sql/verify_foundation.sql`
   to test the schema, deduplication and permissions; it rolls back test records.
3. In the Supabase project's Connect/API Keys settings, obtain the HTTPS project
   URL and a backend **secret key** (sb_secret_...), or legacy service_role JWT.
4. In your **public** GitHub repository: Settings → Secrets and variables →
   Actions → New repository secret. Add:
   - `SUPABASE_URL`: https://YOUR_PROJECT_REF.supabase.co
   - `SUPABASE_KEY`: your backend key (never a publishable/anon key).
5. Commit the patch to the default branch. Actions → Collect solar wind →
   Run workflow. Inspect the job output and Supabase tables. Scheduled runs
   follow at minutes 07, 22, 37, and 52 UTC each hour. GitHub may delay/skip runs.
6. Run again and check that unchanged data does not generate duplicate rows.
   A first collection may retrieve nearly a full day of telemetry.

### Local tests and manual collection

From the repository root, with Python 3.12:

```sh
python -m unittest discover -s tests -v
python -m collector
```

The second command requires SUPABASE_URL and SUPABASE_KEY as environment
variables. Use a protected local environment or prompted entry, not committed
files or shell-history plaintext. For PowerShell, e.g.:

```powershell
$env:SUPABASE_URL = Read-Host "Supabase project URL"
$env:SUPABASE_KEY = [System.Net.NetworkCredential]::new("", (Read-Host "Backend key" -AsSecureString)).Password
python -m collector
Remove-Item Env:SUPABASE_KEY
Remove-Item Env:SUPABASE_URL
```

## Source contract

Official replacement data feeds (NOAA notice SCN 26-21 documents retirement of the
former solar-wind products and the new 1-day windows):

| Feed | URL | JSON fields → units |
|---|---|---|
| Wind | https://services.swpc.noaa.gov/json/rtsw/rtsw_wind_1m.json | proton_speed (km/s), proton_density (cm⁻³), proton_temperature (K) |
| Mag | https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json | bx_gsm, by_gsm, bz_gsm, bt (all nT) |

Both return arrays of objects, with time_tag, source, active and (observed live)
overall_quality. Source identifies the spacecraft, active indicates NOAA's
active designation at the observation time, and quality is stored as supplied
without interpreting its codes. Timestamps without offsets represent UTC.
The cadence is nominally 1 minute per spacecraft; offsets, missing minutes,
and multiple spacecraft are normal. Live inspection confirmed ~24 hours of
data, ACE/SOLAR1/IMAP, and occasionally conflicting duplicate records.

References:
- https://www.weather.gov/media/notification/pdf_2026/scn26-21_Data_Format_Changes_Impacting_SWPC_Products.pdf
- https://www.swpc.noaa.gov/products/real-time-solar-wind

## Storage and behavior

- `swml_observations`: one record per feed + source + exact UTC timestamp.
  Plasma and magnetic streams remain separate (no forced join or rounding).
  Measurement columns have units in their names. First ingestion time is
  immutable; updated_at changes only on a correction. NOAA nulls remain null.
- `swml_pipeline_runs`: UUID, UTC start/end, status, GitHub run/attempt, per-feed
  row counts, source time bounds, current active measured-data age, database
  size, errors. Run statuses: running, success, partial, failed.
- Each run replays the full overlapping ~24h window. Interior gaps and missed
  polls are automatically recovered if NOAA still serves those records. It
  does not fill genuine upstream gaps or recover beyond the live feed window.
- Malformed rows are rejected (invalid timestamp, source, type, nonfinite
  number, negative magnitude/density/speed/temperature, oversized value).
  Null measurements remain valid observations, including all-null rows.
  Source quality flags are retained, not used to invent replacement values.
- Duplicate keys in one response prefer the most complete record; ties use
  first response order. Conflicts are counted and warned. Across runs the
  latest supplied valid row may correct values (including changing to null).
- PostgreSQL conditional upserts write newly seen or changed observations only.
  Counts include received, valid, malformed, duplicate, partial, all-null,
  submitted and changed; changed includes inserts and updates, not just
  inserts. If an HTTP request committed but the reply was lost, retry remains
  idempotent and changed reports the final attempt only.
- Each feed is independent. A failed feed does not prevent the other being
  stored. HTTP timeout 20s, up to 3 attempts with 1s/2s retry delays for
  transient errors. Missing/old (>30 min) active data, malformed records or
  failed requests cause nonzero exit; valid available rows are still stored.
  Freshness means at least one non-null active observation, not verified
  instrument quality. Database outages prevent durable log writes; consult
  GitHub run output. Hard cancellation can leave status running.
- All tables have RLS enabled, no public read/write grants; RPC execution
  restricted to service_role (invoker permissions). No client key or frontend.

### Verify results (SQL Editor)

```sql
select started_at, status, stats, errors
from public.swml_pipeline_runs order by started_at desc limit 5;

select feed, source, count(*), min(observed_at), max(observed_at)
from public.swml_observations group by feed, source order by feed, source;

select pg_size_pretty(pg_database_size(current_database())) as database_size;
```

An abandoned running log can be identified by old started_at and the
corresponding GitHub run ID. No automated telemetry deletion is performed.

## Free-tier guardrails

- Free standard Linux runners require a public repository for unlimited
  included Actions minutes; do not rely on private-repo free minutes for
  96 scheduled runs/day. Scheduled public workflows can be disabled after
  60 days without repository activity; re-enable them when needed.
- Supabase Free: 500 MB database/project, 5 GB uncached egress, two active
  projects, possible pausing after inactivity. This collector downloads from
  NOAA, uploads compact batches to Supabase, and reads only small RPC responses.
- At observed ~8,000 rows/day, ~3 million rows/year are possible. Real disk
  growth depends on row/index overhead, corrections, maintenance, and platform
  storage. Monitor actual size weekly; capacity may be reached well before
  one year. At 350 MB the collector warns; at 450 MB it blocks observation
  writes (conservative headroom, not a perfect hard quota guarantee) and
  records a failed run. No automatic deletion; plan and verify a compressed
  archive before reaching the limit. No archive implementation in this patch.
- No running service, persistent Actions artifact, or paid dependency.

Sources: https://supabase.com/pricing ;
https://docs.github.com/en/actions/concepts/billing-and-usage ;
https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows

## Verification performed locally

- 16 Python unit tests, using mocked HTTP/Supabase: passed.
- Both live NOAA requests and parsing: passed, approximately 4,000 rows/feed.
- Workflow YAML parsed and schedule/command checked.
- Migration/reapplication and SQL verification executed using local PostgreSQL
  via PGlite, including service_role privileges, repeat/correction behavior,
  run-log insert/update, anonymous denial and rollback: passed.
- No live Supabase writes or GitHub Actions execution performed. Run the
  deployment checks above before declaring V0.1 operational.


## V0.2.1 Interactive Space Observatory

Explore is the landing view; Science retains the existing controls and seven plots, plus a proton pressure chart and interactive GSM vector. Both use the same observation snapshot. Solar wind animation uses recent speed and density; schematic orbits and the pressure-dependent magnetosphere are illustrations only. Mission facts link to NASA ACE/IMAP and NOAA SOLAR-1 sources. Satellite artwork is original schematic artwork, not a spacecraft photograph. 

Proton dynamic pressure in nPa = 1.67262192369e-6 × density (cm⁻³) × speed (km/s)², using proton mass 1.67262192369e-27 kg and excluding alpha particles. B magnitude is calculated from the three simultaneous GSM components; no missing component is synthesized. The magnetic-vector slider picks actual available sampled rows within the Science time range.

The exporter additionally retrieves NOAA SWPC [OVATION JSON](https://services.swpc.noaa.gov/json/ovation_aurora_latest.json), validates the 360 × 181 geographic longitude/latitude probability grid, then exports compact aurora.json independently. The [NOAA product](https://www.swpc.noaa.gov/products/aurora-30-minute-forecast) is an external forecast, not ground-level visibility or this project's prediction. Expired forecast times are labeled. On failure the exporter preserves any existing local file; fresh ephemeral builds publish without aurora.json, and a running browser retains the last successfully loaded forecast with an error indication. No cross-run cache or history database is introduced. Coastlines: public-domain [Natural Earth 1:110m coastline](https://www.naturalearthdata.com/), rounded to two decimal places. Polar maps display geographic latitudes 40–90° in both hemispheres; hover/tap or numeric coordinate selection.

No Supabase migration, new secrets, workflow edits, or paid resources required. The matching Plotly GL3D bundle is loaded only when Science opens. WebGL support is needed for rotation; numeric components remain available.
