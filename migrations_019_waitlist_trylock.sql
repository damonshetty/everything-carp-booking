-- 019 (review 16847ea S-c): no cross-swim deadlock. A release/delete trigger re-offers a swim only if it can take that swim's
-- waitlist lock without waiting. If another transaction holds it, we skip; the per-minute waitlist_tick re-offers within a minute.
create or replace function private.waitlist_on_release() returns trigger language plpgsql security definer set search_path to 'public', 'extensions' as $$
begin
  if old.status in ('active','converted') and new.status not in ('active','converted')
     and exists (select 1 from waitlist where swim_id = new.swim_id and status = 'waiting')
     and pg_try_advisory_xact_lock(hashtext('waitlist:' || new.swim_id)) then
    perform private.waitlist_advance(new.swim_id);
  end if; return null;
end $$;
create or replace function private.waitlist_on_delete() returns trigger language plpgsql security definer set search_path to 'public', 'extensions' as $$
begin
  if old.status in ('active','converted') and exists (select 1 from waitlist where swim_id = old.swim_id and status = 'waiting')
     and pg_try_advisory_xact_lock(hashtext('waitlist:' || old.swim_id)) then
    perform private.waitlist_advance(old.swim_id); end if;
  return null;
end $$;
