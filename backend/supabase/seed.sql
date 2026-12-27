-- For this computer only: opens registration so the site can be tried out.
-- "supabase db reset" loads this locally. Never run it on the real project.
-- The year 2000 means "no real date yet": sign-up works here, and the website still says "To be announced".
update public.event_settings set registration_opens_at = '2000-01-01 00:00+05:30', registration_closes_at = null;
