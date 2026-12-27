-- For this computer only: made-up settings so sign-up and teams can be tried out.
-- "supabase db reset" loads this locally. Never run it on the real project.
update public.event_settings set
  registration_opens_at = now() - interval '1 day',
  registration_closes_at = now() + interval '60 days',
  team_min = 2, team_max = 4, allow_mixed_colleges = true;
