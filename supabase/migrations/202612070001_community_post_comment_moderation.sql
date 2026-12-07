alter table public.community_posts
  add column if not exists title text not null default '',
  add column if not exists neighbourhood text not null default '',
  add column if not exists moderation_status text not null default 'pending',
  add column if not exists rejection_reason text not null default '',
  add column if not exists approved_by uuid references auth.users (id) on delete set null,
  add column if not exists approved_at timestamptz;

alter table public.community_posts
  drop constraint if exists community_posts_moderation_status_check,
  drop constraint if exists community_posts_rejection_reason_check,
  drop constraint if exists community_posts_status_check,
  drop constraint if exists community_posts_title_length_check,
  drop constraint if exists community_posts_neighbourhood_length_check;

alter table public.community_posts
  add constraint community_posts_moderation_status_check
    check (moderation_status in ('pending', 'approved', 'rejected')),
  add constraint community_posts_status_check
    check (status in ('draft', 'pending', 'published', 'rejected', 'removed')),
  add constraint community_posts_rejection_reason_check
    check (
      char_length(rejection_reason) <= 500
      and (moderation_status <> 'rejected' or char_length(btrim(rejection_reason)) > 0)
    ),
  add constraint community_posts_title_length_check check (char_length(title) <= 120),
  add constraint community_posts_neighbourhood_length_check check (char_length(neighbourhood) <= 100);

update public.community_posts
set moderation_status = 'approved'
where status in ('published', 'removed')
  and moderation_status = 'pending';

alter table public.post_attachments
  add column if not exists caption text not null default '';

alter table public.post_attachments
  drop constraint if exists post_attachments_caption_length_check;
alter table public.post_attachments
  add constraint post_attachments_caption_length_check check (char_length(caption) <= 200);

alter table public.post_comments
  add column if not exists moderation_status text not null default 'approved',
  add column if not exists rejection_reason text not null default '',
  add column if not exists reviewed_by uuid references auth.users (id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.post_comments
  drop constraint if exists post_comments_moderation_status_check,
  drop constraint if exists post_comments_rejection_reason_check;

alter table public.post_comments
  add constraint post_comments_moderation_status_check
    check (moderation_status in ('pending', 'approved', 'rejected')),
  add constraint post_comments_rejection_reason_check
    check (
      char_length(rejection_reason) <= 500
      and (moderation_status <> 'rejected' or char_length(btrim(rejection_reason)) > 0)
    );

alter table public.post_comments
  alter column moderation_status set default 'pending';

alter table public.community_notifications
  add column if not exists message text not null default '';

alter table public.community_notifications
  drop constraint if exists community_notifications_event_type_check;

alter table public.community_notifications
  add constraint community_notifications_event_type_check
    check (event_type in (
      'follow', 'like', 'comment',
      'post_approved', 'post_rejected',
      'comment_approved', 'comment_rejected'
    ));

create table if not exists public.community_moderation_history (
  id uuid primary key default gen_random_uuid(),
  content_type text not null check (content_type in ('post', 'comment')),
  content_id uuid not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (action in (
    'submitted', 'edited', 'approved', 'rejected', 'resubmitted', 'deleted'
  )),
  status text not null check (status in ('pending', 'approved', 'rejected', 'deleted')),
  actor_id uuid references auth.users (id) on delete set null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists community_posts_moderation_queue_idx
  on public.community_posts (created_at)
  where moderation_status = 'pending';
create index if not exists post_comments_moderation_queue_idx
  on public.post_comments (created_at)
  where moderation_status = 'pending';
create index if not exists community_moderation_history_created_idx
  on public.community_moderation_history (created_at desc);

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
      and p.moderation_status = 'approved'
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

create or replace function public.enforce_community_post_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  content_changed boolean;
begin
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.moderation_status := 'pending';
    new.rejection_reason := '';
    new.approved_by := null;
    new.approved_at := null;
    return new;
  end if;

  if public.is_community_admin() then
    if new.moderation_status is distinct from old.moderation_status then
      if new.moderation_status = 'approved' then
        if char_length(btrim(new.body)) = 0
          and not exists (select 1 from public.post_attachments a where a.post_id = new.id) then
          raise exception 'An approved post must include text or an attachment';
        end if;
        new.status := 'published';
        new.approved_by := (select auth.uid());
        new.approved_at := now();
        new.rejection_reason := '';
      elsif new.moderation_status = 'rejected' then
        if char_length(btrim(new.rejection_reason)) = 0 then
          raise exception 'A rejection reason is required';
        end if;
        new.status := 'rejected';
        new.approved_by := null;
        new.approved_at := null;
      else
        new.status := 'pending';
        new.approved_by := null;
        new.approved_at := null;
        new.rejection_reason := '';
      end if;
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.owner_id is distinct from old.owner_id
    or new.profile_id is distinct from old.profile_id then
    raise exception 'Post identity and ownership cannot be changed';
  end if;

  content_changed :=
    new.title is distinct from old.title
    or new.body is distinct from old.body
    or new.category is distinct from old.category
    or new.audience is distinct from old.audience
    or new.neighbourhood is distinct from old.neighbourhood;

  if content_changed then
    new.status := 'pending';
    new.moderation_status := 'pending';
    new.rejection_reason := '';
    new.approved_by := null;
    new.approved_at := null;
  elsif new.status is distinct from old.status
    or new.moderation_status is distinct from old.moderation_status
    or new.rejection_reason is distinct from old.rejection_reason
    or new.approved_by is distinct from old.approved_by
    or new.approved_at is distinct from old.approved_at then
    raise exception 'Only administrators can change post moderation status';
  end if;

  return new;
end;
$$;

create or replace function public.enforce_community_comment_moderation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.moderation_status := 'pending';
    new.rejection_reason := '';
    new.reviewed_by := null;
    new.reviewed_at := null;
    return new;
  end if;

  if not public.is_community_admin() then
    raise exception 'Only administrators can edit comments';
  end if;

  if new.moderation_status is distinct from old.moderation_status then
    if new.moderation_status = 'approved' then
      new.rejection_reason := '';
      new.reviewed_by := (select auth.uid());
      new.reviewed_at := now();
    elsif new.moderation_status = 'rejected' then
      if char_length(btrim(new.rejection_reason)) = 0 then
        raise exception 'A rejection reason is required';
      end if;
      new.reviewed_by := (select auth.uid());
      new.reviewed_at := now();
    else
      new.rejection_reason := '';
      new.reviewed_by := null;
      new.reviewed_at := null;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.enforce_pending_post_attachment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  post_owner uuid;
  post_status text;
  post_moderation_status text;
begin
  select p.owner_id, p.status, p.moderation_status
  into post_owner, post_status, post_moderation_status
  from public.community_posts p
  where p.id = new.post_id
  for update;

  if not found
    or post_owner is distinct from new.owner_id
    or post_status not in ('draft', 'pending')
    or post_moderation_status <> 'pending' then
    raise exception 'Attachments can only be added to your pending posts';
  end if;

  return new;
end;
$$;

create or replace function public.record_post_moderation_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_action text;
  next_status text;
  actor uuid;
begin
  if tg_op = 'DELETE' then
    insert into public.community_moderation_history
      (content_type, content_id, owner_id, action, status, actor_id, reason)
    values ('post', old.id, old.owner_id, 'deleted', 'deleted', coalesce((select auth.uid()), old.owner_id), '');
    return old;
  end if;

  if tg_op = 'INSERT' then
    next_action := 'submitted';
    next_status := new.moderation_status;
    actor := coalesce((select auth.uid()), new.owner_id);
  elsif new.moderation_status is distinct from old.moderation_status then
    if old.moderation_status = 'rejected' and new.moderation_status = 'pending' then
      next_action := 'resubmitted';
    elsif new.moderation_status = 'pending' then
      next_action := 'resubmitted';
    else
      next_action := new.moderation_status;
    end if;
    next_status := new.moderation_status;
    actor := coalesce((select auth.uid()), new.owner_id);
  elsif new.title is distinct from old.title
    or new.body is distinct from old.body
    or new.category is distinct from old.category
    or new.audience is distinct from old.audience
    or new.neighbourhood is distinct from old.neighbourhood then
    next_action := 'edited';
    next_status := new.moderation_status;
    actor := coalesce((select auth.uid()), new.owner_id);
  else
    return new;
  end if;

  insert into public.community_moderation_history
    (content_type, content_id, owner_id, action, status, actor_id, reason)
  values ('post', new.id, new.owner_id, next_action, next_status, actor, new.rejection_reason);

  if tg_op = 'UPDATE' then
    if old.moderation_status is distinct from new.moderation_status
      and new.moderation_status in ('approved', 'rejected') then
      insert into public.community_notifications (recipient_id, post_id, event_type, message)
      values (
        new.owner_id,
        new.id,
        case when new.moderation_status = 'approved' then 'post_approved' else 'post_rejected' end,
        case when new.moderation_status = 'approved'
          then 'Your community post has been approved and is now visible.'
          else 'Your community post was not approved: ' || new.rejection_reason
        end
      );
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.record_comment_moderation_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_action text;
begin
  if tg_op = 'DELETE' then
    insert into public.community_moderation_history
      (content_type, content_id, owner_id, action, status, actor_id, reason)
    values ('comment', old.id, old.owner_id, 'deleted', 'deleted', coalesce((select auth.uid()), old.owner_id), '');
    return old;
  end if;

  if tg_op = 'INSERT' then
    next_action := 'submitted';
    insert into public.community_moderation_history
      (content_type, content_id, owner_id, action, status, actor_id, reason)
    values ('comment', new.id, new.owner_id, next_action, new.moderation_status, coalesce((select auth.uid()), new.owner_id), '');
    return new;
  end if;

  if new.moderation_status is distinct from old.moderation_status then
    next_action := case when new.moderation_status = 'pending' then 'resubmitted' else new.moderation_status end;
  elsif new.body is distinct from old.body then
    next_action := 'edited';
  else
    return new;
  end if;

  insert into public.community_moderation_history
    (content_type, content_id, owner_id, action, status, actor_id, reason)
  values ('comment', new.id, new.owner_id, next_action, new.moderation_status, coalesce((select auth.uid()), new.owner_id), new.rejection_reason);

  if old.moderation_status is distinct from new.moderation_status
    and new.moderation_status in ('approved', 'rejected') then
    insert into public.community_notifications (recipient_id, post_id, event_type, message)
    values (
      new.owner_id,
      new.post_id,
      case when new.moderation_status = 'approved' then 'comment_approved' else 'comment_rejected' end,
      case when new.moderation_status = 'approved'
        then 'Your community comment has been approved.'
        else 'Your community comment was not approved: ' || new.rejection_reason
      end
    );
  end if;

  return new;
end;
$$;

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
  message_text text;
begin
  if tg_table_name = 'post_comments' then
    if new.moderation_status <> 'approved' then
      return new;
    end if;
    select owner_id into recipient from public.community_posts where id = new.post_id;
    target_post := new.post_id;
    actor := new.profile_id;
    event_name := 'comment';
    message_text := 'A new comment was approved on your post.';
  elsif tg_table_name = 'profile_follows' then
    select owner_id into recipient from public.community_profiles where id = new.following_profile_id;
    actor := new.follower_profile_id;
    event_name := 'follow';
    message_text := 'Someone followed your profile.';
  else
    select owner_id into recipient from public.community_posts where id = new.post_id;
    target_post := new.post_id;
    actor := new.profile_id;
    event_name := 'like';
    message_text := 'Someone liked your post.';
  end if;

  if recipient is not null and recipient <> new.owner_id then
    insert into public.community_notifications (recipient_id, actor_profile_id, post_id, event_type, message)
    values (recipient, actor, target_post, event_name, message_text);
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_community_post_moderation on public.community_posts;
create trigger enforce_community_post_moderation
before insert or update on public.community_posts
for each row execute function public.enforce_community_post_moderation();

drop trigger if exists enforce_community_comment_moderation on public.post_comments;
create trigger enforce_community_comment_moderation
before insert or update on public.post_comments
for each row execute function public.enforce_community_comment_moderation();

drop trigger if exists enforce_pending_post_attachment on public.post_attachments;
create trigger enforce_pending_post_attachment
before insert on public.post_attachments
for each row execute function public.enforce_pending_post_attachment();

drop trigger if exists record_community_post_moderation on public.community_posts;
create trigger record_community_post_moderation
after insert or update or delete on public.community_posts
for each row execute function public.record_post_moderation_history();

drop trigger if exists record_community_comment_moderation on public.post_comments;
create trigger record_community_comment_moderation
after insert or update or delete on public.post_comments
for each row execute function public.record_comment_moderation_history();

drop trigger if exists notify_community_comment on public.post_comments;
create trigger notify_community_comment after insert or update of moderation_status on public.post_comments
for each row execute function public.notify_community_interaction();

alter table public.community_moderation_history enable row level security;

drop policy if exists "Admins read moderation history" on public.community_moderation_history;
create policy "Admins read moderation history"
on public.community_moderation_history for select to authenticated
using (public.is_community_admin());

drop policy if exists "Admins moderate comments" on public.post_comments;
create policy "Admins moderate comments"
on public.post_comments for update to authenticated
using (public.is_community_admin())
with check (public.is_community_admin());

drop policy if exists "Comments visible for readable posts" on public.post_comments;
create policy "Approved comments or private owner/admin comments"
on public.post_comments for select to anon, authenticated
using (
  (moderation_status = 'approved' and public.can_view_community_post(post_id))
  or owner_id = (select auth.uid())
  or public.is_community_admin()
);

drop policy if exists "Post owners add attachments" on public.post_attachments;
create policy "Post owners add attachments"
on public.post_attachments for insert to authenticated
with check (
  owner_id = (select auth.uid())
  and exists (
    select 1 from public.community_posts p
    where p.id = post_id
      and p.owner_id = (select auth.uid())
      and p.status in ('draft', 'pending')
      and p.moderation_status = 'pending'
  )
  and not exists (
    select 1 from public.community_profiles p
    where p.owner_id = (select auth.uid()) and p.is_suspended
  )
);

grant select on public.community_moderation_history to authenticated;
grant update on public.post_comments to authenticated;

drop policy if exists "Visible post attachments can be read" on storage.objects;
create policy "Visible post attachments can be read"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'community-attachments'
  and exists (
    select 1
    from public.post_attachments a
    join public.community_posts p on p.id = a.post_id
    where a.storage_path = name
      and (
        public.can_view_community_post(a.post_id)
        or p.owner_id = (select auth.uid())
        or public.is_community_admin()
      )
  )
);

drop policy if exists "Admins delete community attachments" on storage.objects;
create policy "Admins delete community attachments"
on storage.objects for delete to authenticated
using (
  bucket_id = 'community-attachments'
  and public.is_community_admin()
);
