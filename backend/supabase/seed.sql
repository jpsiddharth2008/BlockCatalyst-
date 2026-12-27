-- For this computer only: opens registration so the site can be tried out.
-- "supabase db reset" loads this locally. Never run it on the real project.
update public.event_settings set registration_opens_at = now() - interval '1 day', registration_closes_at = now() + interval '40 days';
