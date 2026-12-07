create or replace function public.get_admin_dashboard_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_community_admin() then
    raise exception 'Administrator authorization required'
      using errcode = '42501';
  end if;

  return jsonb_build_object(
    'published_posts', (
      select count(*)
      from public.community_posts
      where status = 'published'
        and moderation_status = 'approved'
    ),
    'pending_posts', (
      select count(*)
      from public.community_posts
      where moderation_status = 'pending'
    ),
    'pending_comments', (
      select count(*)
      from public.post_comments
      where moderation_status = 'pending'
    ),
    'registered_residents', (
      select count(*)
      from auth.users
    ),
    'business_profiles', (
      select count(*)
      from public.business_directory
      where is_published
    ),
    'documents', (
      select count(*)
      from public.profile_documents
    ) + (
      select count(*)
      from public.post_attachments
      where mime_type in (
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
    )
  );
end;
$$;

revoke all on function public.get_admin_dashboard_metrics() from public, anon;
grant execute on function public.get_admin_dashboard_metrics() to authenticated;
