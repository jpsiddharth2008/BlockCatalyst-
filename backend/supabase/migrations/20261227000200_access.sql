-- Who may see and change what. Every table has row level security.
-- Reading: the policies below. Changing: admins edit event details directly; everything else
-- goes through the functions in the later files, which check the rules.

-- Helpers. security definer = runs with full access, so each one checks who is asking.
create function private.has_role(p_role public.app_role) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = p_role)
$$;

-- An admin counts as one only after entering the code from their authenticator app (aal2).
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_role('admin') and coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
$$;

create function private.my_team_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.team_members where user_id = (select auth.uid())
$$;

create function private.require_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Log in first.'; end if;
  return auth.uid();
end $$;

create function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Only an admin can do this.'; end if;
  return auth.uid();
end $$;

create function private.log(p_action text, p_target text, p_details jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor, action, target, details) values (auth.uid(), p_action, p_target, coalesce(p_details, '{}'))
$$;

-- Records changes to the tables admins edit directly.
create function private.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  now_is jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  row_is jsonb := coalesce(now_is, was);
begin
  if was is distinct from now_is then
    perform private.log(lower(tg_op) || ' ' || tg_table_name, coalesce(row_is ->> 'code', row_is ->> 'id', row_is ->> 'user_id'),
      jsonb_strip_nulls(jsonb_build_object('before', was, 'after', now_is)));
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['colleges','user_roles','event_settings','tracks','problems','site_content','announcements','rounds','criteria','deadline_exceptions'] loop
    execute format('create trigger log_change after insert or update or delete on public.%I for each row execute function private.log_change()', t);
  end loop;
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
alter table private.team_invites enable row level security;
alter table private.invite_attempts enable row level security;

-- Anyone, logged in or not, can read the event details.
do $$
declare t text;
begin
  foreach t in array array['colleges','tracks','problems'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "anyone reads active" on public.%I for select to anon, authenticated using (is_active)', t);
  end loop;
  foreach t in array array['event_settings','site_content','rounds','criteria'] loop
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "anyone reads" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

grant select on public.announcements to anon, authenticated;
create policy "anyone reads public ones" on public.announcements for select to anon, authenticated
  using (audience = 'public' and published_at <= now());
create policy "logged in people read theirs" on public.announcements for select to authenticated
  using (published_at <= now() and (audience = 'participants' or (audience = 'evaluators' and (select private.has_role('evaluator')))));

-- Admins edit the event details.
do $$
declare t text;
begin
  foreach t in array array['colleges','tracks','problems','announcements','rounds','criteria'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "admins do everything" on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
  foreach t in array array['event_settings','site_content'] loop
    execute format('grant update on public.%I to authenticated', t);
    execute format('create policy "admins update" on public.%I for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
  -- Admins read the rest and change it only through functions.
  foreach t in array array['profiles','user_roles','teams','team_members','tickets','submissions','deadline_exceptions','assignments','reviews','scores','results','checkins','email_queue','audit_log'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "admins read" on public.%I for select to authenticated using ((select private.is_admin()))', t);
  end loop;
end $$;
-- Publishing results has its own checks, so it cannot be done by editing the round.
revoke insert, update on public.rounds from authenticated;
grant insert (name, sort, guide, submissions_open_at, submissions_close_at), update (name, sort, guide, submissions_open_at, submissions_close_at) on public.rounds to authenticated;

-- Everyone reads their own.
create policy "own profile" on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "own roles" on public.user_roles for select to authenticated using (user_id = (select auth.uid()));
create policy "own ticket" on public.tickets for select to authenticated using (user_id = (select auth.uid()));
create policy "own check-in" on public.checkins for select to authenticated using (user_id = (select auth.uid()));
create policy "own team" on public.teams for select to authenticated using (id = (select private.my_team_id()));
create policy "own team members" on public.team_members for select to authenticated using (team_id = (select private.my_team_id()));
create policy "own team work" on public.submissions for select to authenticated using (team_id = (select private.my_team_id()));
create policy "own team extra time" on public.deadline_exceptions for select to authenticated using (team_id = (select private.my_team_id()));

-- Evaluators read only their own assignments, reviews and scores.
create policy "own assignments" on public.assignments for select to authenticated using (evaluator_id = (select auth.uid()));
create policy "own reviews" on public.reviews for select to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id and a.evaluator_id = (select auth.uid())));
create policy "own scores" on public.scores for select to authenticated
  using (exists (select 1 from public.assignments a where a.id = assignment_id and a.evaluator_id = (select auth.uid())));

-- The policies above need these three. Nothing else in "private" is opened here.
grant usage on schema private to authenticated;
grant execute on function private.has_role(public.app_role), private.is_admin(), private.my_team_id() to authenticated;
