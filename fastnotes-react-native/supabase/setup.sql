create extension if not exists pgcrypto;

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  content text not null check (char_length(trim(content)) > 0),
  author_id uuid not null references auth.users (id) on delete cascade,
  author_email text not null,
  image_url text,
  image_path text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.notes add column if not exists image_url text;
alter table public.notes add column if not exists image_path text;

create or replace function public.set_notes_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

drop trigger if exists notes_set_updated_at on public.notes;

create trigger notes_set_updated_at
before update on public.notes
for each row
execute function public.set_notes_updated_at();

alter table public.notes enable row level security;

drop policy if exists "Authenticated users can read notes" on public.notes;
create policy "Authenticated users can read notes"
on public.notes
for select
to authenticated
using (true);

drop policy if exists "Authenticated users can insert notes" on public.notes;
create policy "Authenticated users can insert notes"
on public.notes
for insert
to authenticated
with check (auth.uid() = author_id);

drop policy if exists "Authenticated users can update notes" on public.notes;
create policy "Authenticated users can update notes"
on public.notes
for update
to authenticated
using (true)
with check (true);

drop policy if exists "Authenticated users can delete notes" on public.notes;
create policy "Authenticated users can delete notes"
on public.notes
for delete
to authenticated
using (true);

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.notes to authenticated;

insert into storage.buckets (id, name, public)
values ('note-images', 'note-images', true)
on conflict (id) do update
set name = excluded.name,
    public = excluded.public;

drop policy if exists "Authenticated users can upload note images" on storage.objects;
create policy "Authenticated users can upload note images"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'note-images'
  and auth.uid()::text = (storage.foldername(name))[1]
);

drop policy if exists "Authenticated users can delete own note images" on storage.objects;
create policy "Authenticated users can delete own note images"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'note-images'
  and auth.uid()::text = (storage.foldername(name))[1]
);
