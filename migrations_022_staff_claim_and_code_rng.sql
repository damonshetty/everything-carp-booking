-- 022 (TEST project only): A2 staff approval does not set claimed_by; B3 claim code from gen_random_bytes.
create or replace function private.approve_claim(p_claim uuid, p_method text) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare c venue_claims; v venues; existing text; v_note text := null;
begin
  select * into c from venue_claims where id = p_claim and status = 'pending' for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  select * into v from venues where id = c.venue_id for update;
  if v.claimed_by is not null and v.claimed_by <> c.user_id then
    update venue_claims set status = 'rejected', decided_at = now(), decided_by = auth.uid(), note = 'already_claimed' where id = p_claim;
    perform private.claim_log(p_claim, c.venue_id, 'rejected', '{"reason":"already_claimed"}'); return jsonb_build_object('ok', false, 'reason', 'already_claimed'); end if;
  select role into existing from venue_staff where venue_id = c.venue_id and user_id = c.user_id;
  if existing is null then insert into venue_staff (venue_id, user_id, role) values (c.venue_id, c.user_id, 'owner');
  elsif existing <> 'owner' then v_note := 'existing_staff_role_kept'; end if;  -- never upgrade existing staff to owner automatically
  -- A2: existing plain staff are approved as staff only: they do NOT become the claimant (claimed_by stays as it was) and the claim step
  -- is not marked done, so onboarding does not treat them as the owner. The note lets an admin decide later.
  if v_note is null then
    update venues set claimed_by = c.user_id, onboarding = private.onb_mark(onboarding, 'claim') where id = c.venue_id;
  end if;
  update venue_claims set status = 'approved', method = p_method, decided_at = now(), decided_by = auth.uid(), note = v_note, code_hash = null where id = p_claim;
  perform private.claim_log(p_claim, c.venue_id, 'approved', jsonb_build_object('method', p_method, 'note', v_note));
  return jsonb_build_object('ok', true, 'note', v_note);
end $$;

create or replace function public.request_claim_code(p_claim uuid) returns jsonb language plpgsql security definer set search_path = 'public', 'extensions' as $$
declare c venue_claims; v venues; code text;
begin
  select * into c from venue_claims where id = p_claim and user_id = auth.uid() and status = 'pending' for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  select * into v from venues where id = c.venue_id;
  if coalesce(v.phone_display, '') = '' then return jsonb_build_object('ok', false, 'reason', 'no_published_contact'); end if;
  if c.codes_sent >= 3 then return jsonb_build_object('ok', false, 'reason', 'too_many_codes'); end if;
  code := lpad(((('x' || encode(extensions.gen_random_bytes(6), 'hex'))::bit(48)::bigint) % 1000000)::text, 6, '0');  -- B3: CSPRNG, not random()
  update venue_claims set code_hash = encode(digest(p_claim::text || ':' || code, 'sha256'), 'hex'), code_expires_at = now() + interval '30 minutes',
    codes_sent = codes_sent + 1, attempts = 0 where id = p_claim;
  insert into claim_code_outbox (claim_id, venue_id, to_contact, body) values (p_claim, c.venue_id, v.phone_display,
    'Everything Carp: someone asked to manage ' || v.name || '. If that is you, the code is ' || code || '. It lasts 30 minutes.');
  perform private.claim_log(p_claim, c.venue_id, 'code_requested', jsonb_build_object('to', v.phone_display));
  return jsonb_build_object('ok', true, 'to', v.phone_display);
end $$;
