-- Manna moderation: lets the people listed in ADMIN_EMAILS (a Vercel setting) review reports in the app.
-- Only the server can call these. Safe to run again.

create or replace function public.mod_reports()
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x order by x.handled, x.at desc), '[]'::json) from (
    select r.id, r.reason, r.created_at as at, r.handled,
           hr.username as reported, hp.username as reporter,
           (select count(*) from friend_reports r2 where r2.reported = r.reported) as total
    from friend_reports r
    left join handles hr on hr.id = r.reported
    left join handles hp on hp.id = r.reporter
    order by r.handled, r.created_at desc
    limit 100
  ) x;
$$;

create or replace function public.mod_handled(p_id bigint, p_handled boolean)
returns void language sql security definer set search_path = public as $$
  update friend_reports set handled = coalesce(p_handled, true) where id = p_id;
$$;

-- Remove someone from Friends and Groups: drops their username, friendships, group places and shared summary.
-- Their own Manna data on their device is untouched.
create or replace function public.mod_remove(p_username text)
returns json language plpgsql security definer set search_path = public as $$
declare them uuid;
begin
  select id into them from handles where username = lower(btrim(coalesce(p_username, '')));
  if them is null then return json_build_object('ok', false, 'error', 'not_found'); end if;
  delete from friendships where a = them or b = them;
  delete from group_members where user_id = them;
  delete from shares where id = them;
  delete from handles where id = them;
  update friend_reports set handled = true where reported = them;
  return json_build_object('ok', true);
end $$;

revoke execute on function public.mod_reports()               from public, anon, authenticated;
revoke execute on function public.mod_handled(bigint, boolean) from public, anon, authenticated;
revoke execute on function public.mod_remove(text)            from public, anon, authenticated;
grant  execute on function public.mod_reports()               to service_role;
grant  execute on function public.mod_handled(bigint, boolean) to service_role;
grant  execute on function public.mod_remove(text)            to service_role;
