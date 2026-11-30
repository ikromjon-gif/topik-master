-- =============================================================================
-- Sabaq — audio_learner_read
-- O'quvchi audio faylni faqat server bergan signed URL orqali eshitadi. Supabase
-- signed URL'ni so'rovchi nomidan yaratadi, shuning uchun storage.objects'da
-- o'qish huquqi kerak. 0002'da u faqat xodimlarga berilgan edi — o'quvchi uchun
-- havola yaratilmas edi.
--
-- Bu siyosat faqat `publishable_audio_assets` dagi (huquq va sifat shartlaridan
-- o'tgan) fayllarni ochadi. Huquqi tasdiqlanmagan audio yopiq qoladi.
-- storage_path bucket nomi bilan ('audio/...') yoki usiz saqlanishi mumkin.
-- =============================================================================

create policy storage_audio_publishable_select on storage.objects for select to authenticated
  using (
    bucket_id = 'audio'
    and exists (
      select 1 from public.publishable_audio_assets p
      where p.storage_path = storage.objects.name
         or p.storage_path = 'audio/' || storage.objects.name
    )
  );
