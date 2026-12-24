# Space Weather ML — Project Scope

**Status:** V0.4 patch implemented; live deployment and acceptance pending.  
**Goal:** Build a public, interactive space-weather monitoring and machine-learning portfolio application using industry-relevant tools and free hosting.

## 1. Mission and audience

Collect near-real-time NOAA Space Weather Prediction Center (SWPC) solar-wind telemetry, maintain a useful historical dataset, identify unusual sensor behavior, and later forecast geomagnetic disturbances.

Serve two audiences in one responsive website:
- **General public:** clear current-conditions overview, historical trends, data freshness, plain-language descriptions.
- **Technical users / employers:** expandable sensor diagnostics, anomaly scores, feature contributions, model comparisons, evaluation results, and pipeline health.

An anomalous measurement is **not** necessarily a geomagnetic storm. The site is educational and experimental, not an operational warning service.

## 2. Approved technology stack

| Layer | Technology | Role |
|---|---|---|
| Source | NOAA SWPC APIs | Solar-wind measurements; later geomagnetic target data |
| Ingestion / processing | Python | Validation, transformation, batch jobs |
| Automation | GitHub Actions | Scheduled ingestion, ML jobs, frontend build/deployment |
| Database | Supabase PostgreSQL | Durable measurements, run metadata, model outputs |
| Core ML | scikit-learn | Preprocessing, baseline models, Isolation Forest, evaluation |
| Online ML | River | Incremental learning and drift detection when justified |
| Predictive ML | XGBoost, alongside scikit-learn baselines | Supervised classification/regression of future geomagnetic activity |
| Frontend | React + TypeScript + Vite | Browser-based interactive application |
| Charts | Plotly.js (React-compatible wrapper as appropriate) | Zoomable, filterable time-series and diagnostics |
| Public hosting | GitHub Pages | Free static deployment of built React assets |

Start with standard CSS and a small dependency set. Do not add Next.js, a dedicated API server, Docker, Kafka, Kubernetes, or deep-learning frameworks without a demonstrated need and approval.

## 3. Architecture and operating model

1. GitHub Actions runs the Python collector approximately every **15 minutes** (scheduled jobs may start late or be skipped).
2. Python fetches overlapping windows of timestamped NOAA data, validates records, and writes idempotently to PostgreSQL.
3. Scheduled Python ML tasks compute anomaly/model results and store or export the outputs needed by the frontend.
4. Vite builds the React/TypeScript application; GitHub Pages serves the **static build**.
5. The browser loads safely published, **pre-generated JSON** or other bounded static data for the initial dashboard. Consider direct Supabase read-only APIs **only** if static publication becomes insufficient, with strict Row Level Security, limited data exposure, and no privileged keys in client code.

GitHub Pages does not execute Python or provide server-side application logic. React and Plotly.js execute in the visitor's browser. Configure Vite's deployment base path for the repository URL.

**Cost target:** $0/month within GitHub and Supabase free-tier usage and inactivity restrictions; no paid resources without approval. A public repository and openly accessible dashboard are acceptable.

## 4. Functional requirements

### Data collection and storage
- Acquire timestamped observations such as solar-wind speed, proton density, temperature, magnetic Bz, and total-field magnitude (confirm API coverage, units, and cadence during V0.1).
- Store UTC observation time separately from ingestion time, retaining source/provenance where useful.
- Validate schema, units, duplicates, missing values, timestamp order, and partial/malformed responses; do not fabricate missing measurements.
- Recover gaps after failures or delayed Actions schedules; log run outcomes and latest-data freshness.
- Keep telemetry history as long as available and feasible. Archive older observations to portable compressed files when approaching free-tier limits, without polluting Git history with rapidly changing data.

### Interactive frontend
- Responsive public summary with latest values, clear refresh/freshness indicators, and non-alarmist explanations.
- Interactive historical plots with time range, sensor selection, zoom, hover details, and sensible handling of missing intervals.
- Expandable technical analysis for anomaly scores, highlighted intervals, variable-level contributions, model comparisons, and pipeline/data-quality diagnostics as each version becomes available.
- Distinguish observation time from update time; label simulated/demo data, backtests, and future predictions explicitly.
- Keep browser data requests limited and efficient; handle unavailable or stale feeds gracefully.

### V0.2.1 observatory
- Explore and Science views share the bounded solar-wind snapshot; no actual orbital tracking.
- Optional separate NOAA OVATION JSON export; no historical aurora storage. Show forecast times, missing and stale states.
- Dynamic pressure is proton-only; magnetic vectors use observed GSM components. Illustrative magnetosphere is not a simulation.

### Machine learning
- Establish statistical baselines before introducing unsupervised models.
- Apply **scikit-learn Isolation Forest** for anomaly detection, with reproducible feature preparation and chronological evaluation.
- Use **River** in V0.4 where online learning provides demonstrable value; compare against simpler fixed or periodically retrained models. Persist model state across ephemeral scheduled jobs.
- Add **XGBoost** in V0.5 for supervised predictive ML, compared against scikit-learn and naive baselines. Define target (e.g., future Kp threshold), forecast horizon, and target-data alignment before training.
- Prevent temporal leakage, track model versions/feature definitions, and describe uncertainty. Do not present unsupervised anomaly scores as calibrated probabilities or claim causal explanations from contributing variables.

## 5. Version roadmap and completion gates

| Version | Deliverables | Completion gate |
|---|---|---|
| **V0.1 — Data foundation** | NOAA → Python → Supabase PostgreSQL; GitHub Actions polling; data validation, deduplication, logging and gap recovery | Repeatable, unattended ingestion; UTC-correct records; no duplicate keys; tested recovery |
| **V0.2 — React dashboard** | Vite/React/TypeScript app on GitHub Pages; Plotly.js sensor charts; filters, historical exploration, freshness and expandable technical panel | Accessible public URL; responsive UI; no client-side secrets; correct handling of stale/missing data |
| **V0.2.1 — Interactive Space Observatory** | Default Explore tab with schematic Sun–Earth/L1 map, data-driven wind animation, illustrative magnetosphere, NOAA OVATION polar map and spacecraft missions; Science tab preserves V0.2 and adds GSM vector and approximate proton dynamic pressure | Both views work, original charts preserved, scientific assumptions visible, isolated optional aurora export, no database changes or added operating cost |
| **V0.2.2 — Space Science Playground** | Explore secondary navigation: Live Observatory (with separate sandbox), five browser-only interactive labs, Space Academy quizzes, facts and local mission badges | Calculations and isolation tested; responsive interactive UI, progress stored locally with graceful fallback; no new services, credentials or ML |
| **V0.3 — Anomaly detection** | Statistical baseline + scikit-learn Isolation Forest; anomaly intervals, scores, explanations and comparisons | Reproducible analysis, temporal holdout checks and clearly explained limitations |
| **V0.4 — Online ML** | River-based incremental learning and drift monitoring; persistent model state; fixed-vs-online comparison | Deterministic replay; state recovery; evidence-based performance comparison |
| **V0.5 — Predictive ML** | Kp/disturbance target alignment; scikit-learn baseline + XGBoost; forecast display and time-aware evaluation | Documented out-of-time evaluation, defined horizon, comparison against naive baseline |

Do not implement features ahead of their planned version merely because the library is available.

V0.2.2 is the final planned educational UI expansion before V0.3. All experiments are illustrative, never operational forecasts, and remain independent of live data and Science. Education remains available when observations are missing.

## 6. Quality, security and data retention

- Prefer straightforward, testable modules and limited dependencies; avoid cleverness and framework proliferation.
- Use practical automated tests for ingestion, schema handling, time logic, SQL/upserts, gap recovery, transformations and ML invariants; manually verify UI interactions and responsive layouts.
- Store credentials only in appropriate GitHub Secrets or equivalent secured settings. Never expose Supabase service-role keys, database passwords, or write privileges to browsers or committed files.
- Track free-tier consumption, database size, job runtimes, API request volume, published data size, and model artifacts.
- Retain all available historical observations, migrating older data into a documented archive format as capacity demands. Do not assume NOAA endpoints supply unlimited historical backfill.
- Source and label the displayed observations; make experimental models and their limits clear.

## 7. Excluded scope

No native mobile app, paid hosting, commercial alerting, continuous low-latency streaming guarantee, operational storm warning, complex orchestration, full-stack backend server, or deep learning in the initial roadmap.

## 8. To resolve during implementation, not before coding

Confirm NOAA endpoints and retention/cadence; schema and free-tier sizing; static JSON publication strategy and cadence; labels and scoring for anomaly evaluation; archive thresholds; prediction horizons and Kp target sourcing. Choose the simplest secure implementation that meets the relevant version's acceptance gate.


### V0.4 implementation decisions

River 0.23.0 Half-Space Trees and ADWIN run after the existing optional batch ML job. State is persisted in a private, replace-in-place Supabase row, not Git or the browser. The existing bounded 14-day snapshot provides recoverable chronological features; overlapping windows are idempotent. Explicit bounded replay handles corrections and incompatible or lost state. A 30-minute eligibility delay reduces late revisions. Online JSON has independent failure handling and bounded publication; the public ML tab compares models and includes a synthetic learning lab. Thresholds remain experimental; V0.5 remains excluded.
