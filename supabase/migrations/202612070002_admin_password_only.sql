create or replace function public.is_community_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with claims as (
    select auth.jwt() as jwt
  )
  select coalesce(
    claims.jwt -> 'app_metadata' ->> 'role' = 'admin'
    and exists (
      select 1
      from jsonb_array_elements(
        case
          when jsonb_typeof(claims.jwt -> 'amr') = 'array' then claims.jwt -> 'amr'
          else '[]'::jsonb
        end
      ) as authentication_method(value)
      where authentication_method.value ->> 'method' = 'password'
    )
    and not exists (
      select 1
      from jsonb_array_elements(
        case
          when jsonb_typeof(claims.jwt -> 'amr') = 'array' then claims.jwt -> 'amr'
          else '[]'::jsonb
        end
      ) as authentication_method(value)
      where authentication_method.value ->> 'method' = 'oauth'
    ),
    false
  )
  from claims;
$$;
