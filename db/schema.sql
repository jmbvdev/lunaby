-- Apply once to a new Supabase database. Provision the login password separately.
begin;
create role lunaby_api login nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
create schema lunaby;
revoke all on schema lunaby from public;
grant usage on schema lunaby to lunaby_api;
create table lunaby.audits (
 id uuid primary key,
 owner uuid not null references auth.users(id) on delete cascade,
 url text not null check(length(url)<=512),
 created timestamptz not null,
 report jsonb not null
);
create index audits_by_owner on lunaby.audits(owner,created desc);
create table lunaby.tracked (
 owner uuid not null references auth.users(id) on delete cascade,
 url text not null,
 rule text not null,
 primary key(owner,url,rule)
);
alter table lunaby.audits enable row level security;
alter table lunaby.tracked enable row level security;
create policy own_audits on lunaby.audits to lunaby_api
 using (owner = nullif(current_setting('lunaby.owner',true),'')::uuid)
 with check (owner = nullif(current_setting('lunaby.owner',true),'')::uuid);
create policy own_tracking on lunaby.tracked to lunaby_api
 using (owner = nullif(current_setting('lunaby.owner',true),'')::uuid)
 with check (owner = nullif(current_setting('lunaby.owner',true),'')::uuid);
grant select,insert on lunaby.audits to lunaby_api;
grant select,insert,delete on lunaby.tracked to lunaby_api;
commit;
