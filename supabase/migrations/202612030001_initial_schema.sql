create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  listing_type text not null check (listing_type in ('business', 'property', 'service', 'item', 'job')),
  title text not null check (char_length(title) between 2 and 100),
  description text not null check (char_length(description) between 10 and 1500),
  category text not null check (char_length(category) between 2 and 60),
  city text not null check (char_length(city) between 2 and 80),
  suburb text check (suburb is null or char_length(suburb) <= 80),
  price numeric(12, 2) check (price is null or price >= 0),
  currency char(3) not null default 'ZAR',
  image_url text,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  moderation_status text not null default 'pending' check (moderation_status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(category, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(suburb, '') || ' ' || coalesce(city, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) stored
);

create index if not exists listings_search_vector_idx
  on public.listings using gin (search_vector);
create index if not exists listings_public_feed_idx
  on public.listings (listing_type, created_at desc)
  where status = 'published' and moderation_status = 'approved';
create index if not exists listings_owner_idx on public.listings (owner_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists listings_set_updated_at on public.listings;
create trigger listings_set_updated_at
before update on public.listings
for each row execute function public.set_updated_at();

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

alter table public.profiles enable row level security;
alter table public.listings enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
on public.profiles for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Anyone can read approved listings" on public.listings;
create policy "Anyone can read approved listings"
on public.listings for select
to anon, authenticated
using (
  (status = 'published' and moderation_status = 'approved')
  or (select auth.uid()) = owner_id
);

drop policy if exists "Users can submit their own listings" on public.listings;
create policy "Users can submit their own listings"
on public.listings for insert
to authenticated
with check (
  (select auth.uid()) = owner_id
  and status = 'published'
  and moderation_status = 'pending'
);

drop policy if exists "Owners can update their own listings" on public.listings;
create policy "Owners can update their own listings"
on public.listings for update
to authenticated
using ((select auth.uid()) = owner_id)
with check (
  (select auth.uid()) = owner_id
  and status = 'published'
  and moderation_status = 'pending'
);

drop policy if exists "Owners can delete their own listings" on public.listings;
create policy "Owners can delete their own listings"
on public.listings for delete
to authenticated
using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.listings to authenticated;
grant select on public.listings to anon;
grant select, update on public.profiles to authenticated;
