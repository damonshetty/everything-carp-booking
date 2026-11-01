-- Fake test users for 018: admin-test@example.com (admin) and owner-new@example.com (new venue owner). Same password hash as angler A.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
select u.instance_id, x.id, 'authenticated', 'authenticated', x.email, u.encrypted_password, now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
from auth.users u, (values ('44444444-4444-4444-4444-444444444444'::uuid, 'admin-test@example.com'), ('55555555-5555-5555-5555-555555555555'::uuid, 'owner-new@example.com')) x(id, email)
where u.id = '11111111-1111-1111-1111-111111111111' on conflict (id) do nothing;
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now() from auth.users
where id in ('44444444-4444-4444-4444-444444444444', '55555555-5555-5555-5555-555555555555') on conflict do nothing;
insert into private.admins values ('44444444-4444-4444-4444-444444444444') on conflict do nothing;
select email from auth.users where email like '%example.com' order by 1;
