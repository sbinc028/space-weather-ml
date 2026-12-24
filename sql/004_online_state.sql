-- V0.4: a single private, replace-in-place state object. Existing telemetry untouched.
begin;
create table if not exists public.swml_online_state (
  id integer primary key check (id=1),
  version jsonb not null,
  payload text not null check (octet_length(payload)<=8388608),
  updated_at timestamptz not null
);
alter table public.swml_online_state enable row level security;
revoke all on public.swml_online_state from public, anon, authenticated;
grant select,insert,update on public.swml_online_state to service_role;
notify pgrst, 'reload schema';
commit;
