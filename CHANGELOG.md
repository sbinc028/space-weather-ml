# Changelog

## V0.1 — Data foundation
- Collect current NOAA RTSW one-minute plasma and GSM magnetic data.
- Preserve exact UTC timestamps, spacecraft source, active and quality metadata.
- Persist telemetry and run diagnostics in Supabase with conditional upserts,
  full-window gap recovery, bounded retries, RLS and capacity guardrails.
- Schedule collector via GitHub Actions; add Python unit tests and SQL verification.
- No frontend or ML changes.
