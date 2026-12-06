import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import './BusinessDirectory.css'

const directoryFields = 'id, slug, name, category, description, introduction, logo_url, cover_image_url, gallery_images, services, phone_numbers, whatsapp, contact_email, location, service_area, social_links, opening_hours'

const fallbackBusinesses = [
  {
    slug: 'fat-cook',
    name: 'Fat Cook',
    category: 'Food & takeaway',
    description: 'Gwinya, stew meat, kota, tea and coffee. See the flyer for the menu and prices.',
    cover_image_url: '/businesses/fat-cook-menu.jpeg',
    gallery_images: ['/businesses/fat-cook-menu.jpeg'],
    phone_numbers: ['082 420 6517'],
    services: [{ name: 'Gwinya, stew meat, kota, tea and coffee' }],
  },
  {
    slug: 'hlathi-home-electrical-repairs',
    name: 'Hlathi Home Electrical Repairs',
    category: 'Electrical repairs & installations',
    description: 'Appliance repairs and home electrical installations, including geysers, wiring, cameras, gate motors, alarms and prepaid meters.',
    cover_image_url: '/businesses/hlathi-electrical-repairs.png',
    gallery_images: ['/businesses/hlathi-electrical-repairs.png'],
    phone_numbers: ['079 156 2515', '073 879 1257'],
    whatsapp: '082 406 517',
    services: [
      { name: 'Appliance repairs' },
      { name: 'Home electrical installations' },
      { name: 'Geysers, wiring, cameras, gate motors, alarms and prepaid meters' },
    ],
  },
  {
    slug: 'be-smart-tutoring',
    name: 'Be Smart Tutorials',
    category: 'Tutoring',
    description: 'Tutoring for all grades and school subjects, including matric upgrades and one-on-one in-person or online lessons.',
    location: 'Ilitha Park, Khayelitsha',
    cover_image_url: '/businesses/be-smart-tutorials.png',
    gallery_images: ['/businesses/be-smart-tutorials.png'],
    phone_numbers: ['079 512 3150', '082 621 8660'],
    contact_email: 'besmarttechnow@gmail.com',
    services: [
      { name: 'Tutoring for all grades and school subjects' },
      { name: 'Matric upgrades' },
      { name: 'One-on-one in-person or online lessons' },
    ],
  },
  {
    slug: 'nosiphathise-nanny-ecd-teacher',
    name: 'Nosiphathise',
    category: 'Nanny & ECD teacher',
    description: 'Experienced nanny and ECD teacher with 10 years of ECD teaching experience. The flyer describes the childcare as loving, safe and reliable.',
    location: 'Gaga Street, Litha Park, Khayelitsha',
    cover_image_url: '/businesses/nosiphathise-ecd-care.jpeg',
    gallery_images: ['/businesses/nosiphathise-ecd-care.jpeg'],
    phone_numbers: ['073 554 0996'],
    whatsapp: '073 554 0996',
    services: [
      { name: 'Babysitting' },
      { name: 'After-school care' },
      { name: 'Homework help' },
    ],
  },
  {
    slug: 'eric-scholar-transport',
    name: 'Eric Scholar Transport',
    category: 'Scholar transport',
    description: 'School transport from Khayelitsha via Thembani, Khwezi, Mandalay, Montclaire and Watergate to the schools listed on the flyer.',
    location: 'Khayelitsha',
    service_area: [
      'Thembani',
      'Khwezi',
      'Mandalay',
      'Montclaire',
      'Watergate',
      'York Road Primary',
      'Portia Primary',
      'Kenwyn Primary',
      'Windsor Primary',
      'Rosemead Primary',
      'Sunlands Primary',
    ],
    cover_image_url: '/businesses/eric-scholar-transport.jpeg',
    gallery_images: ['/businesses/eric-scholar-transport.jpeg'],
    phone_numbers: ['079 594 2920'],
    services: [{ name: 'Scholar transport to the schools and areas listed on the flyer' }],
  },
]

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
}

function phoneHref(value) {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 10 || !digits.startsWith('0')) return null
  return `tel:+27${digits.slice(1)}`
}

function whatsappHref(value) {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 10 || !digits.startsWith('0')) return null
  return `https://wa.me/27${digits.slice(1)}`
}

function safeExternalUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

function BusinessCard({ business }) {
  return (
    <a className="featured-business-link" href={`/businesses/${encodeURIComponent(business.slug)}`}>
      <article className="featured-business-card">
        <div className="featured-business-flyer">
          {business.cover_image_url
            ? <img src={business.cover_image_url} alt={`${business.name} business flyer`} loading="lazy" />
            : <span className="business-card-monogram" aria-hidden="true">{initials(business.name)}</span>}
        </div>
        <div className="featured-business-copy">
          <p className="listing-category">{business.category}</p>
          <h3>{business.name}</h3>
          <p className="listing-description">{business.description}</p>
          {business.location && <p className="listing-location">{business.location}</p>}
          <span className="business-card-cta">View business portfolio <span aria-hidden="true">→</span></span>
        </div>
      </article>
    </a>
  )
}

export default function BusinessDirectory() {
  const [businesses, setBusinesses] = useState(fallbackBusinesses)
  const [status, setStatus] = useState(isSupabaseConfigured ? 'loading' : 'fallback')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined

    let active = true
    supabase
      .from('business_directory')
      .select(directoryFields)
      .eq('is_published', true)
      .order('display_order', { ascending: true })
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setErrorMessage(error.message)
          setStatus('fallback')
          return
        }
        setBusinesses(data ?? [])
        setStatus(data?.length ? 'ready' : 'empty')
      })
      .catch((error) => {
        if (!active) return
        setErrorMessage(error.message || 'The business directory request failed.')
        setStatus('fallback')
      })

    return () => {
      active = false
    }
  }, [])

  return (
    <section className="featured-businesses" id="business-directory" aria-labelledby="featured-businesses-title">
      <div className="section-heading">
        <div>
          <span className="eyebrow">SUPPORT YOUR COMMUNITY</span>
          <h2 id="featured-businesses-title">Local businesses</h2>
        </div>
        <p>Discover food, home repair, childcare, transport and tutoring services shared by local businesses.</p>
      </div>
      {status === 'fallback' && errorMessage && (
        <p className="directory-status" role="status">
          Live business profiles could not be loaded ({errorMessage}). Showing the saved directory preview.
        </p>
      )}
      {status === 'loading' && <p className="directory-status" role="status">Loading business directory…</p>}
      {status === 'empty' ? (
        <p className="directory-status">No published business profiles are available yet.</p>
      ) : (
        <div className="featured-business-grid">
          {businesses.map((business) => <BusinessCard key={business.id ?? business.slug} business={business} />)}
        </div>
      )}
    </section>
  )
}

function LoadingPortfolio() {
  return (
    <main className="portfolio-main">
      <div className="portfolio-loading" role="status">
        <span className="portfolio-spinner" aria-hidden="true" />
        <p>Loading business portfolio…</p>
      </div>
    </main>
  )
}

function PortfolioError({ message }) {
  return (
    <main className="portfolio-main">
      <section className="portfolio-error" role="alert">
        <span className="eyebrow">BUSINESS PORTFOLIO</span>
        <h1>We couldn’t load this business</h1>
        <p>{message}</p>
        <a className="button button-primary" href="/#business-directory">Back to the business directory</a>
      </section>
    </main>
  )
}

function BusinessDetails({ business }) {
  const phones = Array.isArray(business.phone_numbers)
    ? business.phone_numbers.filter((phone) => typeof phone === 'string' && phone.trim())
    : []
  const services = Array.isArray(business.services) ? business.services : []
  const gallery = Array.isArray(business.gallery_images)
    ? business.gallery_images.filter((image) => image && image !== business.cover_image_url)
    : []
  const serviceArea = Array.isArray(business.service_area) ? business.service_area : []
  const socialLinks = business.social_links && typeof business.social_links === 'object'
    ? Object.entries(business.social_links).map(([label, url]) => ({ label, url: safeExternalUrl(url) })).filter((link) => link.url)
    : []
  const openingHours = business.opening_hours && typeof business.opening_hours === 'object'
    ? Object.entries(business.opening_hours).filter(([, hours]) => typeof hours === 'string' && hours.trim())
    : []
  const hasContact = phones.length > 0 || business.whatsapp || business.contact_email

  return (
    <main className="portfolio-main">
      <nav className="portfolio-breadcrumb" aria-label="Breadcrumb">
        <a href="/#business-directory">Business directory</a>
        <span aria-hidden="true">/</span>
        <span>{business.name}</span>
      </nav>

      <section className={`portfolio-hero ${business.cover_image_url ? '' : 'portfolio-hero-no-image'}`}>
        <div className="portfolio-hero-copy">
          <span className="eyebrow">{business.category}</span>
          <div className="portfolio-title-row">
            {business.logo_url
              ? <img className="portfolio-logo" src={business.logo_url} alt={`${business.name} logo`} />
              : <span className="portfolio-logo portfolio-logo-fallback" aria-label={`${business.name} initials`}>{initials(business.name)}</span>}
            <h1>{business.name}</h1>
          </div>
          <p className="portfolio-introduction">{business.introduction || business.description}</p>
          {business.location && <p className="portfolio-location"><span aria-hidden="true">⌖</span>{business.location}</p>}
          {hasContact && (
            <div className="portfolio-hero-actions">
              {phones.map((phone) => (
                <a className="button button-primary" href={phoneHref(phone) ?? undefined} key={phone}>
                  {phoneHref(phone) ? `Call ${phone}` : `Phone ${phone}`}
                </a>
              ))}
              {business.whatsapp && (whatsappHref(business.whatsapp)
                ? <a className="button button-whatsapp" href={whatsappHref(business.whatsapp)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                : <span className="portfolio-contact-text">WhatsApp: {business.whatsapp}</span>)}
              {business.contact_email && <a className="button button-outline" href={`mailto:${business.contact_email}`}>Email</a>}
            </div>
          )}
        </div>
        {business.cover_image_url && (
          <figure className="portfolio-cover">
            <img src={business.cover_image_url} alt={`${business.name} flyer`} />
          </figure>
        )}
      </section>

      <div className="portfolio-content-grid">
        <div className="portfolio-primary-content">
          {business.description && (
            <section className="portfolio-section">
              <span className="eyebrow">ABOUT</span>
              <h2>About {business.name}</h2>
              <p>{business.description}</p>
            </section>
          )}

          {services.length > 0 && (
            <section className="portfolio-section">
              <span className="eyebrow">WHAT THEY OFFER</span>
              <h2>Services</h2>
              <div className="portfolio-services">
                {services.map((service, index) => {
                  const name = typeof service === 'string' ? service : service.name
                  const description = typeof service === 'string' ? '' : service.description
                  if (!name) return null
                  return (
                    <article className="portfolio-service-card" key={`${name}-${index}`}>
                      <span className="portfolio-service-index">{String(index + 1).padStart(2, '0')}</span>
                      <div><h3>{name}</h3>{description && <p>{description}</p>}</div>
                    </article>
                  )
                })}
              </div>
            </section>
          )}

          {gallery.length > 0 && (
            <section className="portfolio-section">
              <span className="eyebrow">GALLERY</span>
              <h2>Business gallery</h2>
              <div className="portfolio-gallery">
                {gallery.map((image, index) => (
                  <figure key={`${image}-${index}`}>
                    <img src={image} alt={`${business.name} gallery image ${index + 1}`} loading="lazy" />
                  </figure>
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="portfolio-sidebar">
          {hasContact && (
            <section className="portfolio-info-card">
              <span className="eyebrow">GET IN TOUCH</span>
              <h2>Enquiries</h2>
              {phones.map((phone) => (
                <p key={phone}>
                  <strong>Phone</strong>
                  {phoneHref(phone)
                    ? <a href={phoneHref(phone)}>{phone}</a>
                    : <span>{phone}</span>}
                </p>
              ))}
              {business.whatsapp && (
                <p><strong>WhatsApp</strong>
                  {whatsappHref(business.whatsapp)
                    ? <a href={whatsappHref(business.whatsapp)} target="_blank" rel="noopener noreferrer">{business.whatsapp}</a>
                    : <span>{business.whatsapp}</span>}
                </p>
              )}
              {business.contact_email && <p><strong>Email</strong><a href={`mailto:${business.contact_email}`}>{business.contact_email}</a></p>}
            </section>
          )}

          {(business.location || serviceArea.length > 0) && (
            <section className="portfolio-info-card">
              <span className="eyebrow">LOCATION</span>
              <h2>Where to find them</h2>
              {business.location && <p>{business.location}</p>}
              {serviceArea.length > 0 && (
                <ul className="portfolio-area-list">{serviceArea.map((area) => <li key={area}>{area}</li>)}</ul>
              )}
            </section>
          )}

          {openingHours.length > 0 && (
            <section className="portfolio-info-card">
              <span className="eyebrow">PLAN A VISIT</span>
              <h2>Opening hours</h2>
              {openingHours.map(([day, hours]) => <p className="portfolio-hours-row" key={day}><strong>{day}</strong><span>{hours}</span></p>)}
            </section>
          )}

          {socialLinks.length > 0 && (
            <section className="portfolio-info-card">
              <span className="eyebrow">FOLLOW ALONG</span>
              <h2>Social media</h2>
              <div className="portfolio-social-links">
                {socialLinks.map((link) => <a key={link.label} href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a>)}
              </div>
            </section>
          )}
        </aside>
      </div>
      <a className="button button-outline portfolio-back-link" href="/#business-directory">← Back to the business directory</a>
    </main>
  )
}

export function BusinessPortfolio({ slug, theme }) {
  const localBusiness = fallbackBusinesses.find((item) => item.slug === slug) ?? null
  const [business, setBusiness] = useState(localBusiness)
  const [status, setStatus] = useState(localBusiness ? 'ready' : 'loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadBusiness() {
      const listingId = slug.startsWith('listing-') ? slug.slice('listing-'.length) : null
      const savedBusiness = fallbackBusinesses.find((item) => item.slug === slug)
      if (!listingId && savedBusiness) return

      if (!isSupabaseConfigured || !supabase) {
        setError('Connect Supabase and apply the business directory migration to load this portfolio.')
        setStatus('error')
        return
      }

      let response
      if (listingId) {
        response = await supabase
          .from('listings')
          .select('id, listing_type, title, description, category, city, suburb, image_url')
          .eq('id', listingId)
          .eq('listing_type', 'business')
          .eq('status', 'published')
          .eq('moderation_status', 'approved')
          .maybeSingle()
        if (!response.error && response.data) {
          const listing = response.data
          response.data = {
            ...listing,
            name: listing.title,
            location: [listing.suburb, listing.city].filter(Boolean).join(', '),
            cover_image_url: listing.image_url,
            gallery_images: listing.image_url ? [listing.image_url] : [],
            phone_numbers: [],
          }
        }
      } else {
        response = await supabase
          .from('business_directory')
          .select(directoryFields)
          .eq('slug', slug)
          .eq('is_published', true)
          .maybeSingle()
      }

      if (!active) return
      if (response.error) {
        setError(`Could not load business portfolio: ${response.error.message}`)
        setStatus('error')
        return
      }
      if (!response.data) {
        setError('This business could not be found or is not currently published.')
        setStatus('error')
        return
      }
      setBusiness(response.data)
      setStatus('ready')
    }

    loadBusiness().catch((loadError) => {
      if (!active) return
      setError(`Could not load business portfolio: ${loadError.message}`)
      setStatus('error')
    })

    return () => {
      active = false
    }
  }, [slug])

  return (
    <div className="app-shell business-portfolio-shell" data-theme={theme}>
      <header className="portfolio-header">
        <a className="brand" href="/#top" aria-label="KasiConnect home">
          <span className="brand-mark"><img src={theme === 'dark' ? '/kasiconnect-logo-dark.png' : '/kasiconnect-logo-light.png'} alt="" /></span>
          <span className="brand-word">Kasi<span>Connect</span></span>
        </a>
        <a className="button button-outline" href="/#business-directory">Business directory</a>
      </header>
      {status === 'loading' && <LoadingPortfolio />}
      {status === 'error' && <PortfolioError message={error} />}
      {status === 'ready' && business && <BusinessDetails business={business} />}
      <footer className="portfolio-footer">
        <a className="brand" href="/#top"><span className="brand-word">Kasi<span>Connect</span></span></a>
        <span>Community is closer than you think.</span>
      </footer>
    </div>
  )
}
