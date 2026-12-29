-- P1.2: profile creation and avatar photos (docs/PLAN.md §13, Appendix A9).

-- A signed-in person creates only their own profile, with their own sign-in email.
grant insert (id, email, display_name, username, avatar_url, default_tz) on table public.users to authenticated;

create policy users_insert_own on public.users
  for insert to authenticated
  with check (id = (select auth.uid()) and email = (select auth.jwt() ->> 'email'));

-- not valid: enforced for every new write without rejecting rows that already exist.
alter table public.users
  add constraint users_username_format check (username ~ '^[a-z0-9_]{3,20}$') not valid,
  add constraint users_display_name_length check (char_length(btrim(display_name)) between 1 and 40) not valid;

-- Avatar photos: 1 MB max, resized on the client. Each user writes only inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/jpeg']);

create policy avatars_insert_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_select_own on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy avatars_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
