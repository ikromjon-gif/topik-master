-- audio_learner_read testlari: o‘quvchi faqat nashr qilinadigan audio faylni o‘qiy oladi
-- (Supabase signed URL'ni so‘rovchi nomidan yaratadi).
\set ON_ERROR_STOP on
\set QUIET on
begin;

create or replace function pg_temp.act_as(p uuid) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p::text, ''), false);
$$;
create or replace function pg_temp.ok(c boolean, m text) returns void language plpgsql as $$
begin if not coalesce(c, false) then raise exception 'FAIL: %', m; end if; raise notice 'ok — %', m; end; $$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000a5001', 'learner-audio@test'),
  ('00000000-0000-0000-0000-0000000a5002', 'admin-audio@test');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000a5002';

insert into public.sources (key, kind, name, license, commercial_use, redistribution_allowed, license_status, proof_url)
values ('SRC-VT-AUDIOTEST', 'original_recording', 'Ovoz yozuvi (test)', 'Shartnoma', true, true, 'granted', 'legal/vt/test.pdf');

-- Ikki fayl: biri to‘liq tasdiqlangan, biri huquqi tasdiqlanmagan
insert into public.audio_assets (key, source_id, storage_path, mime, provider)
select k, s.id, p, 'audio/mpeg', 'native_recording'
from public.sources s, (values ('AUD-AT-1', 'audio/vocab/AUD-AT-1.mp3'), ('AUD-AT-2', 'vocab/AUD-AT-2.mp3')) v(k, p)
where s.key = 'SRC-VT-AUDIOTEST';

select pg_temp.act_as('00000000-0000-0000-0000-0000000a5002');
set role authenticated;
update public.audio_assets set rights_status = 'verified', rights_verified_by = '00000000-0000-0000-0000-0000000a5002',
       status = 'reviewed', reviewed_by = '00000000-0000-0000-0000-0000000a5002'
 where key = 'AUD-AT-1';
update public.audio_assets set status = 'reviewed', reviewed_by = '00000000-0000-0000-0000-0000000a5002'
 where key = 'AUD-AT-2';
reset role;

insert into storage.objects (bucket_id, name) values
  ('audio', 'vocab/AUD-AT-1.mp3'),   -- storage_path 'audio/...' prefiksi bilan saqlangan
  ('audio', 'vocab/AUD-AT-2.mp3'),   -- huquqi tasdiqlanmagan
  ('legal', 'vt/test.pdf');

select pg_temp.act_as('00000000-0000-0000-0000-0000000a5001');
set role authenticated;
select pg_temp.ok((select array_agg(name order by name) = array['vocab/AUD-AT-1.mp3'] from storage.objects),
  'o‘quvchi faqat nashr qilinadigan audio faylni ko‘radi (huquqi tasdiqlanmagan va legal yopiq)');
reset role;

select pg_temp.act_as(null);
rollback;
