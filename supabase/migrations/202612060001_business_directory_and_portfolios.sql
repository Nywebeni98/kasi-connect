create table if not exists public.business_directory (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  category text not null,
  description text not null default '',
  introduction text not null default '',
  logo_url text,
  cover_image_url text,
  gallery_images text[] not null default '{}',
  services jsonb not null default '[]'::jsonb check (jsonb_typeof(services) = 'array'),
  phone_numbers text[] not null default '{}',
  whatsapp text,
  contact_email text,
  location text,
  service_area text[] not null default '{}',
  social_links jsonb not null default '{}'::jsonb check (jsonb_typeof(social_links) = 'object'),
  opening_hours jsonb not null default '{}'::jsonb check (jsonb_typeof(opening_hours) = 'object'),
  display_order integer not null default 100,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.business_directory enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'business_directory'
      and policyname = 'Anyone can read published business directory profiles'
  ) then
    execute 'create policy "Anyone can read published business directory profiles"
      on public.business_directory for select to anon, authenticated
      using (is_published)';
  end if;
end;
$$;

grant select on public.business_directory to anon, authenticated;

insert into public.business_directory (
  slug, name, category, description, introduction, cover_image_url, gallery_images,
  services, phone_numbers, whatsapp, contact_email, location, service_area, display_order
)
values
  (
    'fat-cook',
    'Fat Cook',
    'Food & takeaway',
    'Gwinya, stew meat, kota, tea and coffee. See the flyer for the menu and prices.',
    'Food and takeaway. Menu items and prices are shown on the business flyer.',
    '/businesses/fat-cook-menu.jpeg',
    array['/businesses/fat-cook-menu.jpeg'],
    '[{"name":"Gwinya, stew meat, kota, tea and coffee"}]'::jsonb,
    array['082 420 6517'],
    null,
    null,
    null,
    '{}',
    10
  ),
  (
    'hlathi-home-electrical-repairs',
    'Hlathi Home Electrical Repairs',
    'Electrical repairs & installations',
    'Appliance repairs and home electrical installations, including geysers, wiring, cameras, gate motors, alarms and prepaid meters.',
    'Home electrical repairs and installations.',
    '/businesses/hlathi-electrical-repairs.png',
    array['/businesses/hlathi-electrical-repairs.png'],
    '[{"name":"Appliance repairs"},{"name":"Home electrical installations"},{"name":"Geysers, wiring, cameras, gate motors, alarms and prepaid meters"}]'::jsonb,
    array['079 156 2515', '073 879 1257'],
    '082 406 517',
    null,
    null,
    '{}',
    20
  ),
  (
    'be-smart-tutoring',
    'Be Smart Tutorials',
    'Tutoring',
    'Tutoring for all grades and school subjects, including matric upgrades and one-on-one in-person or online lessons.',
    'Tutoring support for school learners, including matric upgrades and one-on-one lessons in person or online.',
    '/businesses/be-smart-tutorials.png',
    array['/businesses/be-smart-tutorials.png'],
    '[{"name":"Tutoring for all grades and school subjects"},{"name":"Matric upgrades"},{"name":"One-on-one in-person or online lessons"}]'::jsonb,
    array['079 512 3150', '082 621 8660'],
    null,
    'besmarttechnow@gmail.com',
    'Ilitha Park, Khayelitsha',
    '{}',
    30
  ),
  (
    'nosiphathise-nanny-ecd-teacher',
    'Nosiphathise',
    'Nanny & ECD teacher',
    'Experienced nanny and ECD teacher with 10 years of ECD teaching experience. The flyer describes the childcare as loving, safe and reliable.',
    'Experienced nanny and ECD teacher with 10 years of ECD teaching experience.',
    '/businesses/nosiphathise-ecd-care.jpeg',
    array['/businesses/nosiphathise-ecd-care.jpeg'],
    '[{"name":"Babysitting"},{"name":"After-school care"},{"name":"Homework help"}]'::jsonb,
    array['073 554 0996'],
    '073 554 0996',
    null,
    'Gaga Street, Litha Park, Khayelitsha',
    '{}',
    40
  ),
  (
    'eric-scholar-transport',
    'Eric Scholar Transport',
    'Scholar transport',
    'School transport from Khayelitsha via Thembani, Khwezi, Mandalay, Montclaire and Watergate to York Road Primary, Portia Primary, Kenwyn Primary, Windsor Primary, Rosemead Primary and Sunlands Primary.',
    'Safe, punctual and reliable scholar transport. The flyer lists the following route areas and schools.',
    '/businesses/eric-scholar-transport.jpeg',
    array['/businesses/eric-scholar-transport.jpeg'],
    '[{"name":"Scholar transport to the schools and areas listed on the flyer"}]'::jsonb,
    array['079 594 2920'],
    null,
    null,
    'Khayelitsha',
    array[
      'Thembani', 'Khwezi', 'Mandalay', 'Montclaire', 'Watergate',
      'York Road Primary', 'Portia Primary', 'Kenwyn Primary',
      'Windsor Primary', 'Rosemead Primary', 'Sunlands Primary'
    ],
    50
  )
on conflict (slug) do nothing;
