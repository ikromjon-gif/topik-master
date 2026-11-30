-- rls_performance testlari: siyosatlar ajratildi, xavfsizlik mantig‘i o‘zgarmadi.
\set ON_ERROR_STOP on
\set QUIET on
begin;

create or replace function pg_temp.act_as(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
$$;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not coalesce(c, false) then raise exception 'FAIL: %', m; end if; raise notice 'ok — %', m; end; $$;

select pg_temp.ok((select count(*) = 0 from pg_policies where schemaname = 'public'
                   and (qual ~ 'auth\.uid\(\)' and qual !~ 'SELECT auth\.uid\(\)')), 'RLS: auth.uid() bir marta hisoblanadi (select ...)');
select pg_temp.ok((select count(*) = 0 from pg_policies p where schemaname = 'public' and cmd = 'ALL'
                   and exists (select 1 from pg_policies q where q.schemaname = 'public' and q.tablename = p.tablename and q.cmd = 'SELECT')),
  'RLS: o‘qish siyosati bor jadvalda `for all` yozish siyosati qolmadi');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000b0001', 'l@rls'), ('00000000-0000-0000-0000-0000000b0002', 'e@rls'), ('00000000-0000-0000-0000-0000000b0003', 'a@rls');
update public.profiles set role = 'editor' where id = '00000000-0000-0000-0000-0000000b0002';
update public.profiles set role = 'admin'  where id = '00000000-0000-0000-0000-0000000b0003';

-- o‘quvchi mavzu qo‘sha olmaydi, muharrir qo‘sha oladi
select pg_temp.act_as('00000000-0000-0000-0000-0000000b0001');
set role authenticated;
do $$ begin insert into public.topics (key, name_ko, name_uz) values ('TOP-RLS-L', 'x', 'x'); raise exception 'FAIL: o‘quvchi mavzu qo‘shdi';
exception when insufficient_privilege then raise notice 'ok — o‘quvchi mavzu qo‘sha olmaydi'; end $$;
reset role;
select pg_temp.act_as('00000000-0000-0000-0000-0000000b0002');
set role authenticated;
insert into public.topics (key, name_ko, name_uz) values ('TOP-RLS-E', '테스트', 'Test');
-- muharrir manbani o‘zgartira olmaydi (faqat admin)
update public.sources set notes = 'x' where key = 'SRC-SABAQ-ORIGINAL';
reset role;
select pg_temp.ok((select count(*) = 1 from public.topics where key = 'TOP-RLS-E'), 'muharrir mavzu qo‘sha oladi');
select pg_temp.ok((select notes is distinct from 'x' from public.sources where key = 'SRC-SABAQ-ORIGINAL'), 'muharrir manbani o‘zgartira olmaydi');
select pg_temp.act_as('00000000-0000-0000-0000-0000000b0003');
set role authenticated;
update public.sources set notes = 'admin' where key = 'SRC-SABAQ-ORIGINAL';
reset role;
select pg_temp.ok((select notes = 'admin' from public.sources where key = 'SRC-SABAQ-ORIGINAL'), 'admin manbani o‘zgartira oladi');

select pg_temp.act_as(null);
rollback;
