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
create type public.team_status as enum ('forming', 'confirmed', 'waitlisted', 'cancelled');

-- People ---------------------------------------------------------------------------------------
create table public.colleges (
  id bigint generated always as identity primary key,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  state text,
  is_active boolean not null default true
);
create unique index colleges_name_key on public.colleges (lower(btrim(name)));

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  phone text not null check (phone ~ '^\+?[0-9 -]{8,18}$'),
  college_id bigint references public.colleges,
  college_other text check (char_length(btrim(college_other)) between 2 and 160),
  course text not null check (char_length(btrim(course)) between 2 and 100),
  study_year smallint not null check (study_year between 1 and 10),
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((college_id is null) <> (college_other is null))   -- one from the list, or typed under "Other"
);
create index on public.profiles (college_id);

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
  venue text,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  team_min smallint check (team_min >= 1),
  team_max smallint check (team_max <= 20),
  allow_mixed_colleges boolean,
  max_teams integer check (max_teams > 0),                   -- empty = no limit
  evaluators_per_team smallint not null default 2 check (evaluators_per_team between 1 and 10),
  disagreement_points numeric not null default 20 check (disagreement_points > 0),  -- out of 100
  updated_at timestamptz not null default now(),
  check (team_min <= team_max),
  check (registration_opens_at < registration_closes_at)
);
insert into public.event_settings default values;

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
  leader_id uuid references auth.users on delete set null,
  problem_code text references public.problems,
  status public.team_status not null default 'forming',
  confirmed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index teams_name_key on public.teams (lower(btrim(name))) where status <> 'cancelled';
create index on public.teams (leader_id);
create index on public.teams (problem_code);

create table public.team_members (
  user_id uuid primary key references auth.users on delete cascade,   -- so nobody can be in two teams
  team_id uuid not null references public.teams on delete cascade,
  joined_at timestamptz not null default clock_timestamp()
);
create index on public.team_members (team_id);

create table public.tickets (
  user_id uuid primary key references public.team_members on delete cascade,  -- goes when the member leaves
  team_id uuid not null references public.teams on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  issued_at timestamptz not null default now()
);
create index on public.tickets (team_id);

create table private.team_invites (
  team_id uuid primary key references public.teams on delete cascade,
  code text not null unique
);
create table private.invite_attempts (
  user_id uuid not null references auth.users on delete cascade,
  tried_at timestamptz not null default now()
);
create index on private.invite_attempts (user_id, tried_at);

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
  round_id smallint references public.rounds,                -- empty = changing members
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
create table public.checkins (
  user_id uuid primary key references auth.users on delete cascade,
  checked_in_at timestamptz not null default now(),
  checked_in_by uuid
);

create table public.email_queue (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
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
