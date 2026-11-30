-- =============================================================================
-- Sabaq — rls_performance
-- Supabase performance advisor bo'yicha (xavfsizlik mantig'i o'zgarmaydi):
--   * 0003 auth_rls_initplan — auth.uid() har qator uchun emas, so'rov boshida
--     bir marta hisoblansin: (select auth.uid()).
--   * 0006 multiple_permissive_policies — `for all` yozish siyosati SELECT'ni
--     ham qamrab, o'qishda ikki siyosat ishlardi. Yozish insert/update/delete
--     siyosatlariga ajratiladi; o'qish siyosati o'zgarmaydi.
-- =============================================================================

-- 1. Foydalanuvchi ma'lumotlari: faqat egasi
do $$
declare t text;
begin
  foreach t in array array['user_plans', 'user_task_completions', 'study_sessions', 'test_attempts', 'attempt_answers'] loop
    execute format('drop policy %1$s_own_select on public.%1$I', t);
    execute format('drop policy %1$s_own_insert on public.%1$I', t);
    execute format('drop policy %1$s_own_update on public.%1$I', t);
    execute format('drop policy %1$s_own_delete on public.%1$I', t);
    execute format('create policy %1$s_own_select on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_own_insert on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_own_update on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create policy %1$s_own_delete on public.%1$I for delete to authenticated using (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- 2. Profillar
drop policy profiles_select on public.profiles;
drop policy profiles_update_self on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.has_role('admin'));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid()) or public.has_role('admin'))
  with check (id = (select auth.uid()) or public.has_role('admin'));

-- 3. `for all` yozish siyosatlarini ajratish (o'qish siyosati alohida qoladi)
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('sources',            'sources_write',            $q$public.has_role('admin')$q$),
      ('topics',             'topics_write',             $q$public.has_role('editor', 'admin')$q$),
      ('question_types',     'question_types_write',     $q$public.has_role('admin')$q$),
      ('question_set_items', 'question_set_items_write', $q$public.has_role('editor', 'korean_expert', 'admin')$q$),
      ('mock_test_items',    'mock_test_items_write',    $q$public.has_role('editor', 'korean_expert', 'admin')$q$),
      ('audio_links',        'audio_links_write',        $q$public.has_role('editor', 'korean_expert', 'admin')$q$)
    ) as v(tbl, pol, expr)
  loop
    execute format('drop policy %I on public.%I', r.pol, r.tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', r.tbl || '_insert', r.tbl, r.expr);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', r.tbl || '_update', r.tbl, r.expr, r.expr);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', r.tbl || '_delete', r.tbl, r.expr);
  end loop;
end;
$$;
