-- =============================================================================
-- Sabaq — admin_users
-- Admin panel uchun foydalanuvchilar ro'yxati. Email auth.users jadvalida,
-- uni authenticated rol to'g'ridan-to'g'ri o'qiy olmaydi. Bu funksiya faqat
-- `admin` roliga javob beradi, boshqalar uchun 42501 xatosi.
--
-- Rolni o'zgartirish uchun alohida funksiya kerak emas: profiles_update_self
-- siyosati va guard_profile_role triggeri admin'ga ruxsat beradi.
-- =============================================================================

create or replace function public.admin_list_users()
returns table (
  id              uuid,
  email           text,
  display_name    text,
  role            public.app_role,
  created_at      timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.has_role('admin') then
    raise exception 'Foydalanuvchilar ro''yxati faqat admin uchun' using errcode = '42501';
  end if;

  return query
    select p.id, u.email::text, p.display_name, p.role, u.created_at, u.last_sign_in_at,
           u.email_confirmed_at is not null
    from public.profiles p
    join auth.users u on u.id = p.id
    order by u.created_at;
end;
$$;

comment on function public.admin_list_users() is
  'Admin panel: foydalanuvchilar va ularning rollari. Faqat admin chaqira oladi.';

revoke execute on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
