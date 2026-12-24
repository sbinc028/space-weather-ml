# V0.4 — Online learning & drift detection

- River Half-Space Trees, causal incremental scaling, independent spacecraft warm-up and ADWIN drift signals.
- Private Supabase state with idempotent watermark, bounded correction recovery, chronological replay, and independent static online JSON.
- Three-model comparison, adaptive reference visualization, online diagnostics and interactive synthetic learning lab; retain existing V0.3 inspector and PCA.
- One additive migration; existing credentials, collection, V0.5 roadmap and free-tier architecture unchanged.
- Conservative experimental threshold and explicit limitations; real deployment acceptance pending.

# V0.3 — Statistical & ML anomaly detection

- Bounded spacecraft-specific five-minute features, robust baseline, Isolation Forest, chronological holdout and training-fitted PCA.
- Daily best-effort cached training, routine batch scoring, bounded static ML JSON; ML failures isolated from telemetry publication.
- Machine Learning tab with timelines, inspector, model comparison, PCA and optional Science overlay.
- Add read-only SQL RPC; existing telemetry and secrets unchanged.

# V0.2.2 — Space Science Playground

- Explore: Live Observatory, Science Playground and Space Academy.
- Five interactive labs, 18 quiz questions, seven local mission badges.
- Separate sandbox state, pause controls, educational fallback without telemetry; shared pressure/shield and lazy 3D vector.
- No dependency, data, workflow, Supabase or secret changes.

# V0.2.1 — Interactive Space Observatory

- Explore and Science views; schematic spacecraft, solar wind, magnetosphere, mission detail and NOAA OVATION polar map.
- Science adds GSM 3D vector (lazy-loaded Plotly GL3D) and approximate proton pressure; existing charts preserved.
- Separate bounded optional aurora export; no collector, SQL, credentials or workflow changes.

# Changelog

## V0.2 — Interactive dashboard
- Add read-only, service-role-only 30-day sampled snapshot export; no data retention changes.
- Publish a responsive React/TypeScript/Plotly dashboard on successful collection via GitHub Pages.
- Seven measurements, spacecraft comparisons, UTC freshness, quality diagnostics, range filters, and light/dark themes.
- Add bounded export and frontend tests, browser-only deployment and rollback instructions.

## V0.1 — Data foundation
- Collect current NOAA RTSW one-minute plasma and GSM magnetic data.
- Preserve exact UTC timestamps, spacecraft source, active and quality metadata.
- Persist telemetry and run diagnostics in Supabase with conditional upserts,
  full-window gap recovery, bounded retries, RLS and capacity guardrails.
- Schedule collector via GitHub Actions; add Python unit tests and SQL verification.
- No frontend or ML changes.
