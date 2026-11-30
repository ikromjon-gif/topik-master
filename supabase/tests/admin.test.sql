-- admin_users testlari: foydalanuvchilar ro‘yxati faqat admin uchun.
\set ON_ERROR_STOP on
\set QUIET on
-- Boshqa test fayllariga ta'sir qilmasin: hammasi bitta tranzaksiyada, oxirida bekor qilinadi
begin;

create or replace function pg_temp.act_as(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
$$;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not coalesce(c, false) then raise exception 'FAIL: %', m; end if; raise notice 'ok — %', m; end; $$;

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000ad001', 'admin@test', now()),
  ('00000000-0000-0000-0000-0000000ad002', 'learner@test', null),
  ('00000000-0000-0000-0000-0000000ad003', 'editor@test', now());
update public.profiles set role = 'admin'  where id = '00000000-0000-0000-0000-0000000ad001';
update public.profiles set role = 'editor' where id = '00000000-0000-0000-0000-0000000ad003';


select pg_temp.ok(not has_function_privilege('anon', 'public.admin_list_users()', 'execute'), 'anon admin_list_users ni chaqira olmaydi');

-- o‘quvchi va muharrir: 42501
select pg_temp.act_as('00000000-0000-0000-0000-0000000ad002');
set role authenticated;
do $$ begin perform public.admin_list_users(); raise exception 'FAIL: o‘quvchi ro‘yxatni oldi';
exception when insufficient_privilege then raise notice 'ok — o‘quvchiga ro‘yxat yopiq'; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000ad003');
set role authenticated;
do $$ begin perform public.admin_list_users(); raise exception 'FAIL: muharrir ro‘yxatni oldi';
exception when insufficient_privilege then raise notice 'ok — muharrirga ro‘yxat yopiq'; end $$;
reset role;

-- admin: hamma, email va tasdiq holati bilan
select pg_temp.act_as('00000000-0000-0000-0000-0000000ad001');
set role authenticated;
create temp table r as select * from public.admin_list_users();
reset role;
select pg_temp.ok((select count(*) >= 3 from r), 'admin barcha foydalanuvchilarni ko‘radi');
select pg_temp.ok((select email = 'learner@test' and not email_confirmed and role = 'learner' from r where id = '00000000-0000-0000-0000-0000000ad002'),
  'email, rol va tasdiq holati qaytadi');

-- admin boshqaning rolini o‘zgartira oladi, muharrir esa yo‘q
select pg_temp.act_as('00000000-0000-0000-0000-0000000ad001');
set role authenticated;
update public.profiles set role = 'korean_expert' where id = '00000000-0000-0000-0000-0000000ad002';
reset role;
select pg_temp.ok((select role = 'korean_expert' from public.profiles where id = '00000000-0000-0000-0000-0000000ad002'), 'admin rol beradi');
select pg_temp.act_as('00000000-0000-0000-0000-0000000ad003');
set role authenticated;
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000ad002';
reset role;
select pg_temp.ok((select role = 'korean_expert' from public.profiles where id = '00000000-0000-0000-0000-0000000ad002'), 'muharrir boshqa profilni o‘zgartira olmaydi (RLS)');
select pg_temp.act_as(null);
rollback;
