create extension if not exists pgcrypto;

create table if not exists public.community_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  profile_type text not null check (profile_type in ('personal', 'business', 'professional', 'landlord')),
  display_name text not null default '',
  username text not null,
  bio text not null default '',
  avatar_url text,
  cover_url text,
  visibility text not null default 'public' check (visibility in ('public', 'employers', 'private')),
  country text not null default 'South Africa',
  province text not null default '',
  municipality text not null default '',
  city text not null default '',
  suburb text not null default '',
  interests text[] not null default '{}',
  skills text[] not null default '{}',
  contact_preferences text[] not null default '{}',
  metadata jsonb not null default '{}'::jsonb,
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists community_profiles_username_idx
  on public.community_profiles (lower(username));
create index if not exists community_profiles_owner_idx
  on public.community_profiles (owner_id, created_at);

create table if not exists public.profile_follows (
  id uuid primary key default gen_random_uuid(),
  follower_profile_id uuid not null references public.community_profiles (id) on delete cascade,
  following_profile_id uuid not null references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (follower_profile_id, following_profile_id),
  check (follower_profile_id <> following_profile_id)
);

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  category text not null default 'discussion'
    check (category in ('discussion', 'business_update', 'announcement', 'question', 'recommendation', 'product')),
  audience text not null default 'public' check (audience in ('public', 'followers', 'private')),
  status text not null default 'published' check (status in ('draft', 'published', 'removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_posts_feed_idx
  on public.community_posts (created_at desc)
  where status = 'published';
create index if not exists community_posts_profile_idx
  on public.community_posts (profile_id, created_at desc);

create table if not exists public.post_attachments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 52428800),
  created_at timestamptz not null default now(),
  check (mime_type in (
    'image/jpeg', 'image/png', 'image/webp', 'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'video/mp4'
  ))
);

create table if not exists public.post_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  profile_id uuid not null references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (post_id, profile_id)
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  parent_id uuid references public.post_comments (id) on delete cascade,
  profile_id uuid not null references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.saved_posts (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  profile_id uuid not null references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, profile_id)
);

create table if not exists public.profile_blocks (
  blocker_profile_id uuid not null references public.community_profiles (id) on delete cascade,
  blocked_profile_id uuid not null references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_profile_id, blocked_profile_id),
  check (blocker_profile_id <> blocked_profile_id)
);

create table if not exists public.community_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  post_id uuid references public.community_posts (id) on delete cascade,
  profile_id uuid references public.community_profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'reviewed', 'actioned')),
  created_at timestamptz not null default now(),
  check ((post_id is null) <> (profile_id is null))
);

create table if not exists public.community_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  actor_profile_id uuid references public.community_profiles (id) on delete set null,
  post_id uuid references public.community_posts (id) on delete cascade,
  event_type text not null check (event_type in ('follow', 'like', 'comment')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table if not exists public.profile_documents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 15728640),
  document_type text not null default 'cv' check (document_type in ('cv', 'certificate')),
  created_at timestamptz not null default now()
);

create table if not exists public.business_verification_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.community_profiles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  request_note text not null default '' check (char_length(request_note) <= 1000),
  review_note text not null default '' check (char_length(review_note) <= 1000),
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create table if not exists public.community_announcements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 5 and 2000),
  community text not null default '',
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_community_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;

create or replace function public.has_suspended_community_profile(target_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_owner_id = (select auth.uid()) and exists (
    select 1 from public.community_profiles p
    where p.owner_id = target_owner_id and p.is_suspended
  );
$$;

create or replace function public.protect_community_profile_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() = old.owner_id and (
    new.owner_id <> old.owner_id
    or new.profile_type <> old.profile_type
    or new.is_suspended <> old.is_suspended
  ) then
    raise exception 'Profile ownership, type, and suspension status cannot be changed by the profile owner';
  end if;
  return new;
end;
$$;

create or replace function public.require_content_for_published_post()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and char_length(btrim(new.body)) = 0
    and not exists (select 1 from public.post_attachments a where a.post_id = new.id) then
    raise exception 'A published post must include text or an attachment';
  end if;
  return new;
end;
$$;

create or replace function public.can_view_community_post(target_post_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.community_posts p
    join public.community_profiles author on author.id = p.profile_id
    where p.id = target_post_id
      and p.status = 'published'
      and not author.is_suspended
      and (
        p.owner_id = (select auth.uid())
        or (
          not exists (
            select 1 from public.profile_blocks b
            where (b.blocker_profile_id = author.id and b.blocked_profile_id in (
              select cp.id from public.community_profiles cp where cp.owner_id = (select auth.uid())
            ))
               or (b.blocked_profile_id = author.id and b.blocker_profile_id in (
                 select cp.id from public.community_profiles cp where cp.owner_id = (select auth.uid())
               ))
          )
          and (
            (p.audience = 'public' and (
              author.visibility = 'public'
              or (author.visibility = 'employers' and (select auth.uid()) is not null)
            ))
            or (
              p.audience = 'followers'
              and author.visibility <> 'private'
              and exists (
                select 1 from public.profile_follows f
                where f.follower_profile_id in (
                  select cp.id from public.community_profiles cp where cp.owner_id = (select auth.uid())
                ) and f.following_profile_id = author.id
              )
            )
          )
        )
      )
  );
$$;

create or replace function public.create_community_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile_name text;
  profile_username text;
begin
  profile_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), 'New member');
  profile_username := lower(regexp_replace(profile_name, '[^a-zA-Z0-9]+', '-', 'g'));
  profile_username := trim(both '-' from profile_username) || '-' || left(new.id::text, 8);

  insert into public.community_profiles (owner_id, profile_type, display_name, username)
  values (new.id, 'personal', profile_name, profile_username)
  on conflict do nothing;
  return new;
end;
$$;

insert into public.community_profiles (owner_id, profile_type, display_name, username)
select p.id, 'personal',
  coalesce(nullif(p.display_name, ''), 'New member'),
  lower(regexp_replace(coalesce(nullif(p.display_name, ''), 'member'), '[^a-zA-Z0-9]+', '-', 'g')) || '-' || left(p.id::text, 8)
from public.profiles p
where not exists (
  select 1 from public.community_profiles cp
  where cp.owner_id = p.id and cp.profile_type = 'personal'
);

drop trigger if exists auth_user_community_profile_created on auth.users;
create trigger auth_user_community_profile_created
after insert on auth.users
for each row execute function public.create_community_profile_for_new_user();

drop trigger if exists community_profiles_set_updated_at on public.community_profiles;
create trigger community_profiles_set_updated_at
before update on public.community_profiles
for each row execute function public.set_updated_at();
drop trigger if exists protect_community_profile_identity on public.community_profiles;
create trigger protect_community_profile_identity
before update on public.community_profiles
for each row execute function public.protect_community_profile_identity();
drop trigger if exists require_content_for_published_post on public.community_posts;
create trigger require_content_for_published_post
before insert or update of status, body on public.community_posts
for each row execute function public.require_content_for_published_post();

create or replace function public.notify_community_interaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient uuid;
  target_post uuid;
  actor uuid;
  event_name text;
begin
  if tg_table_name = 'profile_follows' then
    select owner_id into recipient from public.community_profiles where id = new.following_profile_id;
    actor := new.follower_profile_id;
    event_name := 'follow';
  elsif tg_table_name = 'post_likes' then
    select owner_id into recipient from public.community_posts where id = new.post_id;
    target_post := new.post_id;
    actor := new.profile_id;
    event_name := 'like';
  else
    select owner_id into recipient from public.community_posts where id = new.post_id;
    target_post := new.post_id;
    actor := new.profile_id;
    event_name := 'comment';
  end if;

  if recipient is not null and recipient <> new.owner_id then
    insert into public.community_notifications (recipient_id, actor_profile_id, post_id, event_type)
    values (recipient, actor, target_post, event_name);
  end if;
  return new;
end;
$$;

drop trigger if exists notify_community_follow on public.profile_follows;
create trigger notify_community_follow after insert on public.profile_follows
for each row execute function public.notify_community_interaction();
drop trigger if exists notify_community_like on public.post_likes;
create trigger notify_community_like after insert on public.post_likes
for each row execute function public.notify_community_interaction();
drop trigger if exists notify_community_comment on public.post_comments;
create trigger notify_community_comment after insert on public.post_comments
for each row execute function public.notify_community_interaction();

alter table public.community_profiles enable row level security;
alter table public.profile_follows enable row level security;
alter table public.community_posts enable row level security;
alter table public.post_attachments enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;
alter table public.saved_posts enable row level security;
alter table public.profile_blocks enable row level security;
alter table public.community_reports enable row level security;
alter table public.community_notifications enable row level security;
alter table public.profile_documents enable row level security;
alter table public.business_verification_requests enable row level security;
alter table public.community_announcements enable row level security;

create policy "Profiles are visible according to profile privacy"
on public.community_profiles for select to anon, authenticated
using (
  (owner_id = (select auth.uid()) or is_community_admin())
  or (not is_suspended and (
    visibility = 'public' or (visibility = 'employers' and (select auth.uid()) is not null)
  ))
);
create policy "Owners create community profiles"
on public.community_profiles for insert to authenticated
with check (
  (select auth.uid()) = owner_id
  and profile_type <> 'personal'
  and not is_suspended
  and not public.has_suspended_community_profile((select auth.uid()))
);
create policy "Owners update community profile details"
on public.community_profiles for update to authenticated
using ((select auth.uid()) = owner_id or is_community_admin())
with check (
  ((select auth.uid()) = owner_id and not is_suspended) or is_community_admin()
);
create policy "Owners delete additional community profiles"
on public.community_profiles for delete to authenticated
using ((select auth.uid()) = owner_id and profile_type <> 'personal');

create policy "Visible follow relationships"
on public.profile_follows for select to anon, authenticated using (true);
create policy "Users manage their own follows"
on public.profile_follows for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.community_profiles p where p.id = follower_profile_id and p.owner_id = (select auth.uid()) and not p.is_suspended)
);
create policy "Users remove their own follows"
on public.profile_follows for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Visible posts can be read"
on public.community_posts for select to anon, authenticated
using (public.can_view_community_post(id) or (owner_id = (select auth.uid())) or is_community_admin());
create policy "Users create posts for their own profiles"
on public.community_posts for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.community_profiles p where p.id = profile_id and p.owner_id = (select auth.uid()) and not p.is_suspended)
);
create policy "Owners edit posts"
on public.community_posts for update to authenticated
using (owner_id = (select auth.uid()) or is_community_admin())
with check (
  (owner_id = (select auth.uid()) and not exists (
    select 1 from public.community_profiles p where p.owner_id = (select auth.uid()) and p.is_suspended
  )) or is_community_admin()
);
create policy "Owners delete posts"
on public.community_posts for delete to authenticated using (owner_id = (select auth.uid()) or is_community_admin());

create policy "Post attachments follow post visibility"
on public.post_attachments for select to anon, authenticated
using (public.can_view_community_post(post_id) or owner_id = (select auth.uid()) or is_community_admin());
create policy "Post owners add attachments"
on public.post_attachments for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.community_posts p where p.id = post_id and p.owner_id = (select auth.uid()))
  and not exists (select 1 from public.community_profiles p where p.owner_id = (select auth.uid()) and p.is_suspended)
);
create policy "Post owners remove attachments"
on public.post_attachments for delete to authenticated using (owner_id = (select auth.uid()) or is_community_admin());

create policy "Likes visible for readable posts"
on public.post_likes for select to anon, authenticated
using (public.can_view_community_post(post_id) or owner_id = (select auth.uid()));
create policy "Users like readable posts"
on public.post_likes for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and public.can_view_community_post(post_id)
  and exists (select 1 from public.community_profiles p where p.id = profile_id and p.owner_id = (select auth.uid()) and not p.is_suspended)
);
create policy "Users remove their own likes"
on public.post_likes for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Comments visible for readable posts"
on public.post_comments for select to anon, authenticated
using (public.can_view_community_post(post_id) or owner_id = (select auth.uid()));
create policy "Users comment on readable posts"
on public.post_comments for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and public.can_view_community_post(post_id)
  and exists (select 1 from public.community_profiles p where p.id = profile_id and p.owner_id = (select auth.uid()) and not p.is_suspended)
  and (parent_id is null or exists (
    select 1 from public.post_comments parent
    where parent.id = parent_id and parent.post_id = post_id
  ))
);
create policy "Authors delete their comments"
on public.post_comments for delete to authenticated using (owner_id = (select auth.uid()) or is_community_admin());

create policy "Users manage their saved posts"
on public.saved_posts for select to authenticated using (owner_id = (select auth.uid()));
create policy "Users save readable posts"
on public.saved_posts for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and public.can_view_community_post(post_id)
  and exists (select 1 from public.community_profiles p where p.id = profile_id and p.owner_id = (select auth.uid()) and not p.is_suspended)
);
create policy "Users unsave their posts"
on public.saved_posts for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Users see blocks they created"
on public.profile_blocks for select to authenticated using (owner_id = (select auth.uid()));
create policy "Users block profiles"
on public.profile_blocks for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.community_profiles p where p.id = blocker_profile_id and p.owner_id = (select auth.uid()) and not p.is_suspended)
);
create policy "Users unblock profiles"
on public.profile_blocks for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Users submit reports"
on public.community_reports for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy "Admins review reports"
on public.community_reports for select to authenticated using (is_community_admin());
create policy "Admins resolve reports"
on public.community_reports for update to authenticated using (is_community_admin()) with check (is_community_admin());

create policy "Users read their notifications"
on public.community_notifications for select to authenticated using (recipient_id = (select auth.uid()) or is_community_admin());
create policy "Users mark their notifications read"
on public.community_notifications for update to authenticated
using (recipient_id = (select auth.uid())) with check (recipient_id = (select auth.uid()));

create policy "Users access their own private profile documents"
on public.profile_documents for select to authenticated using (owner_id = (select auth.uid()));
create policy "Users upload their own private profile documents"
on public.profile_documents for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (select 1 from public.community_profiles p where p.id = profile_id and p.owner_id = (select auth.uid()))
  and not exists (
    select 1 from public.community_profiles p where p.owner_id = (select auth.uid()) and p.is_suspended
  )
);
create policy "Users remove their own private profile documents"
on public.profile_documents for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Business owners and admins view verification requests"
on public.business_verification_requests for select to authenticated
using (owner_id = (select auth.uid()) or is_community_admin());
create policy "Business owners request verification"
on public.business_verification_requests for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and status = 'pending'
  and exists (
    select 1 from public.community_profiles p
    where p.id = profile_id and p.owner_id = (select auth.uid()) and p.profile_type = 'business' and not p.is_suspended
  )
);
create policy "Admins review business verification requests"
on public.business_verification_requests for update to authenticated
using (is_community_admin()) with check (is_community_admin());

create policy "Published announcements are public"
on public.community_announcements for select to anon, authenticated
using (is_published or is_community_admin());
create policy "Admins publish community announcements"
on public.community_announcements for insert to authenticated
with check (owner_id = (select auth.uid()) and is_community_admin());
create policy "Admins edit community announcements"
on public.community_announcements for update to authenticated
using (is_community_admin()) with check (is_community_admin());
create policy "Admins delete community announcements"
on public.community_announcements for delete to authenticated using (is_community_admin());

grant select, insert, update, delete on public.community_profiles to authenticated;
grant select on public.community_profiles to anon;
grant select, insert, delete on public.profile_follows to authenticated;
grant select on public.profile_follows to anon;
grant select, insert, update, delete on public.community_posts to authenticated;
grant select on public.community_posts to anon;
grant select, insert, delete on public.post_attachments to authenticated;
grant select on public.post_attachments to anon;
grant select, insert, delete on public.post_likes to authenticated;
grant select on public.post_likes to anon;
grant select, insert, delete on public.post_comments to authenticated;
grant select on public.post_comments to anon;
grant select, insert, delete on public.saved_posts to authenticated;
grant select, insert, delete on public.profile_blocks to authenticated;
grant select, insert, update on public.community_reports to authenticated;
grant select, update on public.community_notifications to authenticated;
grant select, insert, delete on public.profile_documents to authenticated;
grant select, insert, update on public.business_verification_requests to authenticated;
grant select, insert, update, delete on public.community_announcements to authenticated;
grant select on public.community_announcements to anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('community-profile-media', 'community-profile-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('community-attachments', 'community-attachments', false, 52428800, array[
    'image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'video/mp4'
  ]),
  ('community-private-documents', 'community-private-documents', false, 15728640, array['application/pdf'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Profile media visibility follows profile privacy"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'community-profile-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.community_profiles p
      where p.id::text = (storage.foldername(name))[2]
        and not p.is_suspended
        and (
          p.visibility = 'public'
          or (p.visibility = 'employers' and (select auth.uid()) is not null)
        )
    )
  )
);
create policy "Users upload their own profile media"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'community-profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.community_profiles p
    where p.id::text = (storage.foldername(name))[2] and p.owner_id = (select auth.uid()) and not p.is_suspended
  )
);
create policy "Users update their own profile media"
on storage.objects for update to authenticated
using (bucket_id = 'community-profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (
  bucket_id = 'community-profile-media'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.community_profiles p
    where p.id::text = (storage.foldername(name))[2] and p.owner_id = (select auth.uid()) and not p.is_suspended
  )
);
create policy "Users delete their own profile media"
on storage.objects for delete to authenticated
using (bucket_id = 'community-profile-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users upload their own community attachments"
on storage.objects for insert to authenticated
with check (bucket_id = 'community-attachments'
and (storage.foldername(name))[1] = (select auth.uid())::text
and not exists (select 1 from public.community_profiles p where p.owner_id = (select auth.uid()) and p.is_suspended)
);
create policy "Visible post attachments can be read"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'community-attachments'
  and exists (
    select 1 from public.post_attachments a
    where a.storage_path = name and public.can_view_community_post(a.post_id)
  )
);
create policy "Owners delete their own community attachments"
on storage.objects for delete to authenticated
using (bucket_id = 'community-attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users upload private profile documents"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'community-private-documents'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (select 1 from public.community_profiles p where p.owner_id = (select auth.uid()) and p.is_suspended)
);
create policy "Users read their own private profile documents"
on storage.objects for select to authenticated
using (bucket_id = 'community-private-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users delete their own private profile documents"
on storage.objects for delete to authenticated
using (bucket_id = 'community-private-documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
