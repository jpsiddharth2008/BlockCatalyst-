-- BlockCatalyst tables. Who may see or change what is in the next file.
-- Empty settings mean "not decided yet": the matching step stays closed until an admin fills them in.

-- New tables and functions start closed to the web. Each one is opened on purpose.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Trusted code and secrets live here. The web API does not expose this schema.
create schema private;
revoke all on schema private from public;

create type public.app_role as enum ('admin', 'evaluator', 'volunteer');   -- no role = participant
create type public.team_status as enum ('confirmed', 'waitlisted', 'cancelled');

-- People ---------------------------------------------------------------------------------------
-- Everyone with an account: one contact person per team, plus evaluators, volunteers and admins.
create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  phone text not null check (phone ~ '^\+?[0-9 -]{8,18}$'),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  user_id uuid not null references auth.users on delete cascade,
  role public.app_role not null,
  granted_by uuid,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- Event ----------------------------------------------------------------------------------------
create table public.event_settings (
  id boolean primary key default true check (id),            -- only one row can exist
  starts_at timestamptz,
  ends_at timestamptz,
  venue text,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  team_size smallint not null default 4 check (team_size between 1 and 10),
  max_teams integer check (max_teams > 0),                   -- empty = no limit
  evaluators_per_team smallint not null default 2 check (evaluators_per_team between 1 and 10),
  disagreement_points numeric not null default 20 check (disagreement_points > 0),  -- out of 100
  updated_at timestamptz not null default now(),
  check (starts_at < ends_at),
  check (registration_opens_at < registration_closes_at)
);
insert into public.event_settings (starts_at, ends_at, venue) values ('2027-02-12 16:00+05:30', '2027-02-13 16:00+05:30', 'AB3, first floor');

create table public.tracks (
  id smallint primary key,
  name text not null unique,
  color text not null check (color ~ '^#[0-9a-f]{6}$'),
  dark boolean not null default false,
  is_active boolean not null default true
);
create table public.problems (
  code text primary key,
  track_id smallint not null references public.tracks,
  title text not null,
  description text,
  sort smallint not null default 0,
  is_active boolean not null default true
);
create index on public.problems (track_id);

-- Details for the landing page, in the same shape as config.js.
create table public.site_content (
  id boolean primary key default true check (id),
  content jsonb not null default '{}' check (jsonb_typeof(content) = 'object'),
  updated_at timestamptz not null default now()
);
insert into public.site_content default values;

create table public.announcements (
  id bigint generated always as identity primary key,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text not null check (char_length(body) <= 4000),
  audience text not null default 'participants' check (audience in ('public', 'participants', 'evaluators')),
  published_at timestamptz,                                  -- empty = draft
  created_at timestamptz not null default now()
);

-- Teams ----------------------------------------------------------------------------------------
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  number integer generated always as identity unique,        -- all an evaluator sees
  name text not null check (char_length(btrim(name)) between 2 and 40),
  leader_id uuid references auth.users on delete set null,   -- the account that manages the team; empty until they sign up, if an admin added it
  contact_email text not null check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (contact_phone ~ '^\+?[0-9 -]{8,18}$'),
  problem_code text not null references public.problems,
  abstract text not null check (char_length(btrim(abstract)) between 50 and 3000),
  status public.team_status not null default 'confirmed',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index teams_name_key on public.teams (lower(btrim(name))) where status <> 'cancelled';
create unique index teams_leader_key on public.teams (leader_id) where status <> 'cancelled';           -- one team per account
create unique index teams_email_key on public.teams (lower(contact_email)) where status <> 'cancelled';
create index on public.teams (problem_code);

-- The people in a team. They need no account: whoever registers the team fills these in.
create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  position smallint not null check (position >= 1),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  roll_number text not null check (roll_number ~ '^[A-Z0-9./-]{4,30}$'),   -- stored in capitals, without spaces
  department text not null check (char_length(btrim(department)) between 2 and 100),
  study_year smallint not null check (study_year between 1 and 6),
  checked_in_at timestamptz,
  checked_in_by uuid,
  unique (team_id, position)
);
create index on public.team_members (roll_number);

create table public.tickets (                                -- one per confirmed team
  team_id uuid primary key references public.teams on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  issued_at timestamptz not null default now()
);

-- Work -----------------------------------------------------------------------------------------
create table public.rounds (
  id smallint generated always as identity primary key,
  name text not null unique,
  sort smallint not null default 0,
  guide text,
  submissions_open_at timestamptz,
  submissions_close_at timestamptz,
  results_published_at timestamptz,
  check (submissions_open_at < submissions_close_at)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams on delete cascade,
  round_id smallint not null references public.rounds,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  summary text not null check (char_length(btrim(summary)) between 10 and 3000),
  repo_url text check (repo_url ~ '^https://[^\s<>"]+$' and char_length(repo_url) <= 500),
  video_url text check (video_url ~ '^https://[^\s<>"]+$' and char_length(video_url) <= 500),
  file_path text,
  submitted_by uuid references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (team_id, round_id)
);
create index on public.submissions (round_id);

-- Extra time given to one team by an admin.
create table public.deadline_exceptions (
  id bigint generated always as identity primary key,
  team_id uuid not null references public.teams on delete cascade,
  round_id smallint references public.rounds,                -- empty = changing the team's details
  until timestamptz not null,
  reason text not null check (char_length(btrim(reason)) >= 3),
  created_at timestamptz not null default now()
);
create index on public.deadline_exceptions (team_id);

-- Evaluation -----------------------------------------------------------------------------------
create table public.criteria (
  id bigint generated always as identity primary key,
  round_id smallint not null references public.rounds,
  name text not null,
  description text,
  max_score numeric not null check (max_score > 0),
  weight numeric not null default 1 check (weight > 0),
  sort smallint not null default 0,
  unique (round_id, name)
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  round_id smallint not null references public.rounds,
  team_id uuid not null references public.teams on delete cascade,
  evaluator_id uuid not null references auth.users on delete cascade,
  conflict_reason text,                                      -- filled in = the evaluator stepped aside
  created_at timestamptz not null default now(),
  unique (round_id, team_id, evaluator_id)
);
create index on public.assignments (evaluator_id);
create index on public.assignments (team_id);

create table public.reviews (
  assignment_id uuid primary key references public.assignments on delete cascade,
  comment_for_team text check (char_length(comment_for_team) <= 3000),
  private_note text check (char_length(private_note) <= 3000),
  submitted_at timestamptz,                                  -- filled in = locked
  updated_at timestamptz not null default now()
);

create table public.scores (
  assignment_id uuid not null references public.reviews on delete cascade,
  criterion_id bigint not null references public.criteria,
  score numeric not null check (score >= 0),
  primary key (assignment_id, criterion_id)
);
create index on public.scores (criterion_id);

create table public.results (
  round_id smallint not null references public.rounds,
  team_id uuid not null references public.teams on delete cascade,
  score numeric,                                             -- out of 100
  place integer check (place > 0),
  award text,
  reviews_counted integer not null default 0,
  spread numeric,                                            -- gap between highest and lowest evaluator
  flagged boolean not null default false,
  calculated_at timestamptz not null default now(),
  primary key (round_id, team_id)
);
create index on public.results (team_id);

-- Running it ----------------------------------------------------------------------------------
create table public.email_queue (
  id bigint generated always as identity primary key,
  team_id uuid not null references public.teams on delete cascade,
  email text not null,
  kind text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  attempts smallint not null default 0,
  last_error text
);
create index on public.email_queue (id) where sent_at is null;

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,                                                -- empty = done directly in Supabase
  action text not null,
  target text,
  details jsonb not null default '{}'
);
