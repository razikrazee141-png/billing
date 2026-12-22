-- Public organization logo files are displayed on invoices and printed documents.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'organization-logos',
  'organization-logos',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Organization logos are publicly readable" on storage.objects;
create policy "Organization logos are publicly readable"
on storage.objects for select
to public
using (bucket_id = 'organization-logos');

drop policy if exists "Business admins can upload organization logos" on storage.objects;
create policy "Business admins can upload organization logos"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'organization-logos'
  and exists (
    select 1
    from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
);

drop policy if exists "Business admins can update organization logos" on storage.objects;
create policy "Business admins can update organization logos"
on storage.objects for update
to authenticated
using (
  bucket_id = 'organization-logos'
  and exists (
    select 1
    from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
)
with check (
  bucket_id = 'organization-logos'
  and exists (
    select 1
    from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
);

drop policy if exists "Business admins can delete organization logos" on storage.objects;
create policy "Business admins can delete organization logos"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'organization-logos'
  and exists (
    select 1
    from public.organization_users membership
    where membership.user_id = auth.uid()
      and membership.organization_id::text = (storage.foldername(name))[1]
      and membership.is_active
      and membership.role in ('owner', 'admin')
  )
);
