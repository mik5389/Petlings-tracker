-- Run in the Petlings Supabase project. Adds public artwork only; no personal data changes.
begin;
alter table public.animals add column if not exists artwork_path text;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('petlings-animal-artwork','petlings-animal-artwork',true,1048576,array['image/png'])
on conflict (id) do update set public=true,file_size_limit=1048576,allowed_mime_types=array['image/png'];
-- Public bucket URLs serve images; only administrators can write or list these objects.
drop policy if exists petlings_art_admin_select on storage.objects;
create policy petlings_art_admin_select on storage.objects for select to authenticated using (bucket_id='petlings-animal-artwork' and coalesce(public.is_petlings_admin(),false));
drop policy if exists petlings_art_admin_insert on storage.objects;
create policy petlings_art_admin_insert on storage.objects for insert to authenticated with check (bucket_id='petlings-animal-artwork' and coalesce(public.is_petlings_admin(),false));
drop policy if exists petlings_art_admin_delete on storage.objects;
create policy petlings_art_admin_delete on storage.objects for delete to authenticated using (bucket_id='petlings-animal-artwork' and coalesce(public.is_petlings_admin(),false));
drop policy if exists petlings_art_guard_select on storage.objects;
create policy petlings_art_guard_select on storage.objects as restrictive for select to public using (case when bucket_id='petlings-animal-artwork' then case when auth.uid() is null then false else coalesce(public.is_petlings_admin(),false) end else true end);
-- Restrictive guards prevent unrelated permissive storage policies from allowing writes here.
drop policy if exists petlings_art_guard_insert on storage.objects;
create policy petlings_art_guard_insert on storage.objects as restrictive for insert to public with check (case when bucket_id='petlings-animal-artwork' then case when auth.uid() is null then false else coalesce(public.is_petlings_admin(),false) end else true end);
drop policy if exists petlings_art_guard_update on storage.objects;
create policy petlings_art_guard_update on storage.objects as restrictive for update to public using (bucket_id<>'petlings-animal-artwork') with check (bucket_id<>'petlings-animal-artwork');
drop policy if exists petlings_art_guard_delete on storage.objects;
create policy petlings_art_guard_delete on storage.objects as restrictive for delete to public using (case when bucket_id='petlings-animal-artwork' then case when auth.uid() is null then false else coalesce(public.is_petlings_admin(),false) end else true end);
-- Compare-and-set prevents an older browser from overwriting a newer artwork assignment.
create or replace function public.petlings_set_animal_artwork(p_animal_id bigint,p_farm text,p_expected_path text,p_new_path text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce(public.is_petlings_admin(),false) then raise exception 'Administrator access required' using errcode='42501'; end if;
 if p_farm is null or p_farm not in ('main','sea','space','sky') or p_animal_id is null or p_animal_id<=0 then raise exception 'Invalid animal or farm'; end if;
 if p_new_path is not null then
   if p_new_path !~ ('^'||p_farm||'/'||p_animal_id::text||'/[0-9a-f-]{36}\.png$') then raise exception 'Invalid artwork path'; end if;
   if not exists(select 1 from storage.objects where bucket_id='petlings-animal-artwork' and name=p_new_path) then raise exception 'Artwork upload not found'; end if;
 end if;
 update public.animals set artwork_path=p_new_path where id=p_animal_id and farm=p_farm and artwork_path is not distinct from p_expected_path;
 if not found then raise exception 'Animal or artwork changed. Refresh and try again.'; end if;
 return true;
end; $$;
revoke all on function public.petlings_set_animal_artwork(bigint,text,text,text) from public,anon;
grant execute on function public.petlings_set_animal_artwork(bigint,text,text,text) to authenticated;
notify pgrst, 'reload schema';
commit;
