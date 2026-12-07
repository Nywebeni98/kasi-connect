import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import CommunityHub from './Community'
import BusinessDirectory, { BusinessPortfolio } from './BusinessDirectory'
import AdminDashboard from './AdminDashboard'
import './App.css'

const categories = [
  { kind: 'business', label: 'Local businesses', icon: 'store' },
  { kind: 'property', label: 'Property & rentals', icon: 'home' },
  { kind: 'service', label: 'Services', icon: 'tools' },
  { kind: 'item', label: 'Buy & sell', icon: 'bag' },
  { kind: 'job', label: 'Jobs & opportunities', icon: 'briefcase' },
]

// Add each official store listing URL in .env.local after the native apps are published.
// The hostname check prevents accidentally linking to an unofficial download page.
const configuredPlayUrl = import.meta.env.VITE_GOOGLE_PLAY_URL?.trim() ?? ''
const configuredAppStoreUrl = import.meta.env.VITE_APP_STORE_URL?.trim() ?? ''

function getOfficialStoreUrl(value, hostname) {
  if (!value) return null

  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === hostname ? url.href : null
  } catch {
    return null
  }
}

const googlePlayUrl = getOfficialStoreUrl(configuredPlayUrl, 'play.google.com')
const appStoreUrl = getOfficialStoreUrl(configuredAppStoreUrl, 'apps.apple.com')
const hasInvalidStoreUrl = Boolean(
  (configuredPlayUrl && !googlePlayUrl) ||
  (configuredAppStoreUrl && !appStoreUrl),
)

// Starts Supabase's Google OAuth flow; the browser is redirected to Google and back to this app.
async function requestGoogleOAuthRedirect() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Connect your Supabase project first to sign in with Google.')
  }

  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    // Supabase must allow this app origin as an OAuth redirect URL.
    options: { redirectTo: window.location.origin },
  })
  if (error) throw error
}

const iconContent = {
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
  pin: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  store: <><path d="M3 10h18l-2-6H5l-2 6Z" /><path d="M5 10v10h14V10M9 20v-6h6v6" /></>,
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  tools: <><path d="m14 7 3-3 4 4-3 3" /><path d="m4 20 9-9M5 7a4 4 0 0 0 5 5l8 8 3-3-8-8a4 4 0 0 0-5-5L5 7Z" /></>,
  bag: <><path d="M4 8h16l-1 13H5L4 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></>,
  briefcase: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5h8v2M3 12h18M10 12v2h4v-2" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14Z" /></>,
  moon: <><path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
}

function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconContent[name]}
    </svg>
  )
}

function detectDevice() {
  if (typeof navigator === 'undefined') {
    return { type: 'desktop', preferredStore: null }
  }

  const userAgent = navigator.userAgent
  const isAndroid = /Android/i.test(userAgent)
  const isIOS = /iPhone|iPod|iPad/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1)
  const isTablet = /Tablet|iPad/i.test(userAgent) ||
    (isAndroid && !/Mobile/i.test(userAgent)) ||
    (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1)

  return {
    type: isTablet ? 'tablet' : isAndroid ? 'android' : isIOS ? 'ios' : 'desktop',
    preferredStore: isAndroid ? 'android' : /iPhone|iPod/i.test(userAgent) ? 'ios' : null,
  }
}

function getInitialTheme() {
  if (typeof window === 'undefined') return 'light'

  const savedTheme = localStorage.getItem('kasi-theme')
  if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function BrandLogo({ theme }) {
  return (
    <span className="brand-mark" aria-hidden="true">
      <img
        src={theme === 'dark' ? '/kasiconnect-logo-dark.png' : '/kasiconnect-logo-light.png'}
        alt=""
      />
    </span>
  )
}

function StoreButton({ platform, href, preferred }) {
  const isAndroid = platform === 'android'
  const title = isAndroid ? 'Google Play' : 'App Store'
  const downloadText = isAndroid ? 'Download for Android' : 'Download for iPhone (iOS)'
  const className = `store-button ${preferred ? 'store-button-preferred' : ''}`
  const contents = (
    <>
      <span className={`store-icon ${isAndroid ? 'store-icon-play' : 'store-icon-apple'}`} aria-hidden="true">
        {isAndroid ? '▶' : 'A'}
      </span>
      <span className="store-button-copy">
        <strong>{title}</strong>
        <span>{downloadText}</span>
      </span>
      {preferred && <span className="store-recommended">Recommended</span>}
    </>
  )

  return href ? (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {contents}
    </a>
  ) : (
    <button className={className} type="button" disabled aria-label={`${title} link not available yet`}>
      {contents}
    </button>
  )
}

function ListingCard({ listing }) {
  const icon = categories.find((category) => category.kind === listing.kind)?.icon ?? 'spark'
  const location = [listing.suburb, listing.city].filter(Boolean).join(', ')

  const card = (
    <article className="listing-card">
      <div className={`listing-art listing-art-${listing.kind}`}>
        {listing.image_url ? (
          <img src={listing.image_url} alt="" loading="lazy" />
        ) : (
          <Icon name={icon} size={34} />
        )}
        <span className="listing-kind">{listing.kind}</span>
      </div>
      <div className="listing-copy">
        <p className="listing-category">{listing.category}</p>
        <h3>{listing.title}</h3>
        {location && <p className="listing-location"><Icon name="pin" size={15} />{location}</p>}
        <p className="listing-description">{listing.description}</p>
        {listing.price != null && (
          <p className="listing-price">
            R {Number(listing.price).toLocaleString('en-ZA')}
            {listing.kind === 'property' ? ' / month' : ''}
          </p>
        )}
      </div>
    </article>
  )

  return listing.kind === 'business' ? (
    <a className="business-listing-link" href={`/businesses/listing-${listing.id}`} aria-label={`View ${listing.title} business portfolio`}>
      {card}
    </a>
  ) : card
}

function AuthDialog({ mode, onClose, onModeChange, onSuccess }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('error')
  const [busy, setBusy] = useState(false)

  async function handleGoogleSignIn() {
    if (!isSupabaseConfigured) {
      setMessage('Google sign-in is not configured on this site. Add the Supabase URL and public key in Netlify, then redeploy.')
      return
    }

    setBusy(true)
    setMessage('')
    setMessageType('error')

    try {
      await requestGoogleOAuthRedirect()
    } catch (error) {
      setMessage(error.message || 'Google sign-in could not be started. Please try again.')
      setBusy(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!isSupabaseConfigured || !supabase) {
      setMessage('Sign-in is not configured on this site. Add the Supabase URL and public key in Netlify, then redeploy.')
      return
    }

    setBusy(true)
    setMessage('')
    setMessageType('error')

    try {
      if (mode === 'signup') {
        if (form.password !== confirmPassword) throw new Error('The passwords do not match.')
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: { full_name: form.name },
            emailRedirectTo: `${window.location.origin}/auth/confirm`,
          },
        })
        if (error) throw error
        if (data.session) {
          onSuccess(data.session.user)
        } else {
          setMessageType('success')
          setMessage('Check your email to confirm your account, then sign in.')
        }
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(form.email, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        })
        if (error) throw error
        setMessageType('success')
        setMessage('If an account exists for that email, a secure password reset link is on its way.')
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password,
        })
        if (error) throw error
        onSuccess(data.user)
      }
    } catch (error) {
      setMessage(error.message || 'We could not complete that request. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="icon-button dialog-close" type="button" aria-label="Close dialog" onClick={onClose}>
          <Icon name="close" />
        </button>
        <span className="eyebrow">WELCOME TO KASICONNECT</span>
        <h2 id="auth-title">
          {mode === 'signup' ? 'Join your community' : mode === 'forgot' ? 'Reset your password' : 'Good to see you again'}
        </h2>
        <p className="dialog-intro">
          {mode === 'signup'
            ? 'Create an account to connect with your neighbourhood.'
            : mode === 'forgot'
              ? 'Enter your email and we’ll send a secure reset link.'
              : 'Sign in to manage your KasiConnect account.'}
        </p>
        {!isSupabaseConfigured && (
          <p className="form-message" role="status">
            Sign-in is not configured on this site yet. Add the Supabase URL and public key in Netlify, then redeploy.
          </p>
        )}
        {mode !== 'forgot' && <button className="google-auth-button" type="button" onClick={handleGoogleSignIn} disabled={busy}>
          <svg className="google-auth-icon" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.73 9.5 24 9.5Z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.92c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.4 38.05 46.98 31.95 46.98 24.55Z" />
            <path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.75-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.14 1.44-4.89 2.3-8.17 2.3-6.27 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
          </svg>
          {busy ? 'Connecting to Google…' : 'Continue with Google'}
        </button>}
        {mode !== 'forgot' && <div className="auth-divider"><span>or continue with email</span></div>}
        <form className="dialog-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <label>
              Your name
              <input
                autoComplete="name"
                required
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </label>
          )}
          <label>
            Email address
            <input
              type="email"
              autoComplete="email"
              required
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </label>
          {mode !== 'forgot' && <label>
            Password
            <input
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              minLength="8"
              required
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
            />
          </label>}
          {mode === 'signup' && (
            <label>
              Confirm password
              <input
                type="password"
                autoComplete="new-password"
                minLength="8"
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
          )}
          {mode === 'signin' && (
            <button className="auth-inline-link" type="button" onClick={() => {
              setMessage('')
              onModeChange('forgot')
            }}>
              Forgot password?
            </button>
          )}
          {message && <p className={`form-message ${messageType === 'success' ? 'form-message-success' : ''}`} role="status">{message}</p>}
          <button className="button button-primary button-wide" type="submit" disabled={busy || !isSupabaseConfigured}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Send reset link' : 'Sign in'}
          </button>
        </form>
        <p className="dialog-switch">
          {mode === 'forgot' ? 'Remembered your password?' : mode === 'signup' ? 'Already have an account?' : 'New to KasiConnect?'}{' '}
          <button type="button" onClick={() => {
            setMessage('')
            setMessageType('error')
            onModeChange(mode === 'signup' || mode === 'forgot' ? 'signin' : 'signup')
          }}>
            {mode === 'forgot' || mode === 'signup' ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </section>
    </div>
  )
}

function AuthPage({ page, user, authReady, authEvent, theme }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('error')
  const [busy, setBusy] = useState(false)
  const pageTitles = {
    'sign-in': 'Sign in to your account',
    'sign-up': 'Join your community',
    'forgot-password': 'Reset your password',
    'reset-password': 'Choose a new password',
    confirm: 'Confirm your email',
    'password-updated': 'Password successfully changed',
  }

  function navigate(path) {
    window.location.assign(path)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!isSupabaseConfigured || !supabase) {
      setMessage('Authentication is not configured on this site. Please contact the site administrator.')
      return
    }

    setBusy(true)
    setMessage('')
    setMessageType('error')

    try {
      if (page === 'sign-up') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.')
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
            emailRedirectTo: `${window.location.origin}/auth/confirm`,
          },
        })
        if (error) throw error
        if (data.session) {
          navigate('/')
          return
        }
        setMessageType('success')
        setMessage('Your account was created. Check your email for the confirmation link before signing in.')
      } else if (page === 'sign-in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        navigate('/')
        return
      } else if (page === 'forgot-password') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        })
        if (error) throw error
        setMessageType('success')
        setMessage('If an account exists for that email, a secure password reset link is on its way.')
      } else if (page === 'reset-password') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.')
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        navigate('/auth/password-updated')
      }
    } catch (error) {
      setMessageType('error')
      setMessage(error.message || 'We could not complete that request. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const isRecovery = page === 'reset-password'
  const isConfirmation = page === 'confirm'
  const showRecoveryForm = isRecovery && Boolean(user) &&
    (authEvent === 'PASSWORD_RECOVERY' || authEvent === 'INITIAL_SESSION' || authReady)
  const callbackError = new URLSearchParams(
    `${window.location.search.replace(/^\?/, '')}&${window.location.hash.replace(/^#/, '')}`,
  ).get('error_description')

  return (
    <main className="auth-page" data-theme={theme}>
      <a className="brand auth-page-brand" href="/" aria-label="KasiConnect home">
        <BrandLogo theme={theme} />
        <span className="brand-word">Kasi<span>Connect</span></span>
      </a>
      <section className="auth-page-card" aria-labelledby="auth-page-title">
        <span className="eyebrow">KASICONNECT ACCOUNT</span>
        <h1 id="auth-page-title">{pageTitles[page] || 'KasiConnect account'}</h1>
        <p className="dialog-intro">
          {page === 'sign-up' && 'Create an account to connect with your neighbourhood.'}
          {page === 'sign-in' && 'Sign in to manage your KasiConnect account.'}
          {page === 'forgot-password' && 'Enter your email and we’ll send a secure reset link.'}
          {isRecovery && 'Choose a strong new password for your account.'}
          {isConfirmation && 'KasiConnect will return you here after processing your secure email link.'}
          {page === 'password-updated' && 'Your new password is ready to use.'}
        </p>

        {!isSupabaseConfigured && <p className="form-message" role="alert">Authentication is not configured on this site.</p>}
        {callbackError && <p className="form-message" role="alert">{callbackError}</p>}

        {page === 'confirm' && (
          <div className="auth-page-state" role="status">
            {!authReady
              ? <p>Verifying your email link…</p>
              : authEvent === 'SIGNED_IN' && user
                ? <p>Your email has been confirmed. You can now continue to KasiConnect.</p>
                : <p>If you opened a valid confirmation link, your email has been processed. You can sign in to continue.</p>}
            <a className="button button-primary button-wide" href="/auth/sign-in">Continue to sign in</a>
          </div>
        )}

        {page === 'password-updated' && (
          <div className="auth-page-state" role="status">
            <p>Your password was updated securely. Sign in with your new password.</p>
            <a className="button button-primary button-wide" href="/auth/sign-in">Sign in</a>
          </div>
        )}

        {isRecovery && !showRecoveryForm && (
          <div className="auth-page-state" role="status">
            {!authReady
              ? <p>Checking your secure reset link…</p>
              : <p>This reset link is invalid, expired, or already used. Request a new one to continue.</p>}
            {authReady && <a className="button button-primary button-wide" href="/auth/forgot-password">Request a new link</a>}
          </div>
        )}

        {['sign-in', 'sign-up', 'forgot-password'].includes(page) && (
          <>
            {page !== 'forgot-password' && (
              <>
                <button className="google-auth-button" type="button" disabled={busy || !isSupabaseConfigured} onClick={async () => {
                  setBusy(true)
                  setMessage('')
                  try {
                    await requestGoogleOAuthRedirect()
                  } catch (error) {
                    setMessage(error.message || 'Google sign-in could not be started. Please try again.')
                    setBusy(false)
                  }
                }}>
                  Continue with Google
                </button>
                <div className="auth-divider"><span>or continue with email</span></div>
              </>
            )}
            <form className="dialog-form" onSubmit={handleSubmit}>
              {page === 'sign-up' && (
                <label>
                  Your name
                  <input autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} />
                </label>
              )}
              <label>
                Email address
                <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              {page !== 'forgot-password' && (
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete={page === 'sign-in' ? 'current-password' : 'new-password'}
                    minLength="8"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
              )}
              {page === 'sign-up' && (
                <label>
                  Confirm password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength="8"
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                  />
                </label>
              )}
              {page === 'sign-in' && <a className="auth-inline-link" href="/auth/forgot-password">Forgot password?</a>}
              {message && <p className={`form-message ${messageType === 'success' ? 'form-message-success' : ''}`} role="status">{message}</p>}
              <button className="button button-primary button-wide" type="submit" disabled={busy || !isSupabaseConfigured}>
                {busy ? 'Please wait…' : page === 'sign-up' ? 'Create account' : page === 'forgot-password' ? 'Send reset link' : 'Sign in'}
              </button>
            </form>
            <p className="dialog-switch">
              {page === 'forgot-password' ? 'Remembered your password?' : page === 'sign-up' ? 'Already have an account?' : 'New to KasiConnect?'}{' '}
              <a href={page === 'sign-up' ? '/auth/sign-in' : '/auth/sign-up'}>
                {page === 'forgot-password' || page === 'sign-up' ? 'Sign in' : 'Create an account'}
              </a>
            </p>
          </>
        )}

        {showRecoveryForm && (
          <form className="dialog-form" onSubmit={handleSubmit}>
            <label>
              New password
              <input
                type="password"
                autoComplete="new-password"
                minLength="8"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label>
              Confirm new password
              <input
                type="password"
                autoComplete="new-password"
                minLength="8"
                required
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
            {message && <p className={`form-message ${messageType === 'success' ? 'form-message-success' : ''}`} role="alert">{message}</p>}
            <button className="button button-primary button-wide" type="submit" disabled={busy || !isSupabaseConfigured}>
              {busy ? 'Updating password…' : 'Save new password'}
            </button>
          </form>
        )}
      </section>
      <a className="auth-page-back" href="/">Back to KasiConnect</a>
    </main>
  )
}

function ListingDialog({ user, onClose, onCreated }) {
  const [form, setForm] = useState({
    kind: 'business',
    title: '',
    category: '',
    city: '',
    suburb: '',
    description: '',
    price: '',
  })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    const listing = {
      ...form,
      owner_id: user.id,
      price: form.price ? Number(form.price) : null,
      status: 'published',
      moderation_status: 'pending',
    }
    delete listing.kind
    listing.listing_type = form.kind

    try {
      const { error } = await supabase.from('listings').insert(listing)
      if (error) throw error
      onCreated()
    } catch (error) {
      setMessage(error.message || 'We could not submit your listing. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="dialog listing-dialog" role="dialog" aria-modal="true" aria-labelledby="listing-title">
        <button className="icon-button dialog-close" type="button" aria-label="Close dialog" onClick={onClose}>
          <Icon name="close" />
        </button>
        <span className="eyebrow">SHARE WITH YOUR COMMUNITY</span>
        <h2 id="listing-title">Create a listing</h2>
        <p className="dialog-intro">Listings are reviewed before they appear publicly. Add a suburb or town, not a private street address.</p>
        <form className="dialog-form listing-form" onSubmit={handleSubmit}>
          <label>
            Listing type
            <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
              {categories.map((category) => <option key={category.kind} value={category.kind}>{category.label}</option>)}
            </select>
          </label>
          <label>
            Title
            <input required maxLength="100" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </label>
          <label>
            Category
            <input required maxLength="60" placeholder="e.g. Hair salon, room to rent" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
          </label>
          <div className="form-row">
            <label>
              Suburb
              <input maxLength="80" value={form.suburb} onChange={(event) => setForm({ ...form, suburb: event.target.value })} />
            </label>
            <label>
              Town or city
              <input required maxLength="80" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
            </label>
          </div>
          <label>
            Description
            <textarea required minLength="10" maxLength="1500" rows="4" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </label>
          <label>
            Price in rand <span className="optional-label">(optional)</span>
            <input type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} />
          </label>
          {message && <p className="form-message" role="alert">{message}</p>}
          <button className="button button-primary button-wide" type="submit" disabled={busy}>
            {busy ? 'Submitting…' : 'Submit for review'}
          </button>
        </form>
      </section>
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured)
  const [authEvent, setAuthEvent] = useState(null)
  const [authMode, setAuthMode] = useState(null)
  const [showListingDialog, setShowListingDialog] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [theme, setTheme] = useState(getInitialTheme)
  const [device] = useState(detectDevice)
  const [search, setSearch] = useState({ term: '', location: '', kind: '' })
  const [listings, setListings] = useState([])
  const [searchStatus, setSearchStatus] = useState('idle')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('kasi-theme', theme)
  }, [theme])

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined

    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setNotice(`Could not restore your sign-in: ${error.message}`)
        setAuthReady(true)
        return
      }
      setUser(data.session?.user ?? null)
      setAuthReady(true)
    })

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setAuthEvent(event)
      setUser(session?.user ?? null)
      setAuthReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function performSearch(event, overrides = {}) {
    if (event) event.preventDefault()
    const filters = { ...search, ...overrides }
    setSearch(filters)
    setSearchStatus('loading')
    setNotice('')

    if (!isSupabaseConfigured) {
      setListings([])
      setSearchStatus('unconfigured')
      return
    }

    let request = supabase
      .from('listings')
      .select('id, listing_type, title, description, category, city, suburb, price, currency, image_url')
      .eq('status', 'published')
      .eq('moderation_status', 'approved')
      .order('created_at', { ascending: false })
      .limit(12)

    const term = filters.term.trim()
    const location = filters.location.trim()
    if (term) request = request.textSearch('search_vector', term, { type: 'websearch', config: 'english' })
    if (location) request = request.ilike('city', `%${location}%`)
    if (filters.kind) request = request.eq('listing_type', filters.kind)

    const { data, error } = await request
    if (error) {
      setListings([])
      setSearchStatus('error')
      setNotice(`We could not load listings: ${error.message}`)
      return
    }

    setListings(data.map((listing) => ({ ...listing, kind: listing.listing_type })))
    setSearchStatus(data.length ? 'results' : 'empty')
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut()
    if (error) setNotice(`Could not sign out: ${error.message}`)
    else setUser(null)
  }

  function handleAuthSuccess(signedInUser) {
    setUser(signedInUser)
    setAuthMode(null)
    setNotice(`Welcome${signedInUser.user_metadata?.full_name ? `, ${signedInUser.user_metadata.full_name}` : ''}! You’re signed in.`)
  }

  function startListing() {
    if (!isSupabaseConfigured) {
      setNotice('Connect Supabase first to create an account or submit a listing. See the setup guide below.')
      document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth' })
      return
    }
    if (user) setShowListingDialog(true)
    else setAuthMode('signup')
  }

  function openAuth(mode) {
    setAuthMode(mode)
  }

  function handleListingCreated() {
    setShowListingDialog(false)
    setNotice('Your listing was submitted for review. It will appear after it is approved.')
  }

  const portfolioRoute = window.location.pathname.match(/^\/businesses\/([^/]+)\/?$/)
  const adminRoute = window.location.pathname.match(/^\/admin\/?$/)
  const authRoute = window.location.pathname.match(/^\/auth\/(sign-in|sign-up|forgot-password|reset-password|confirm|password-updated)\/?$/)
  if (adminRoute) {
    return <AdminDashboard user={user} authReady={authReady} onSignOut={signOut} />
  }

  if (authRoute) {
    return (
      <AuthPage
        page={authRoute[1]}
        user={user}
        authReady={authReady}
        authEvent={authEvent}
        theme={theme}
      />
    )
  }

  if (portfolioRoute) {
    return <BusinessPortfolio slug={portfolioRoute[1]} theme={theme} />
  }

  return (
    <div className="app-shell" data-theme={theme}>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="KasiConnect home">
          <BrandLogo theme={theme} />
          <span className="brand-word">Kasi<span>Connect</span></span>
        </a>

        <button className="icon-button mobile-menu-button" type="button" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>

        <nav className={`main-nav ${menuOpen ? 'main-nav-open' : ''}`} aria-label="Main navigation">
          <a href="#explore" onClick={() => setMenuOpen(false)}>Explore</a>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#community-feed" onClick={() => setMenuOpen(false)}>Community feed</a>
          <a className="button button-primary nav-download" href="#download" onClick={() => setMenuOpen(false)}>
            Download App <Icon name="arrow" size={17} />
          </a>
          <button
            className="theme-toggle"
            type="button"
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={18} />
            <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
          </button>
          <button className="button button-outline nav-listing" type="button" onClick={() => { setMenuOpen(false); startListing() }}>
            Add a listing <Icon name="arrow" size={17} />
          </button>
          {user ? (
            <button className="account-button" type="button" onClick={signOut}>
              <span className="account-avatar">{(user.email?.[0] ?? 'K').toUpperCase()}</span>
              Sign out
            </button>
          ) : (
            <button className="sign-in-link" type="button" onClick={() => { setMenuOpen(false); openAuth('signin') }}>
              Sign in
            </button>
          )}
          <a className="admin-nav-link" href="/admin" onClick={() => setMenuOpen(false)}>Admin sign in</a>
        </nav>
      </header>

      <main id="top">
        {!isSupabaseConfigured && (
          <div className="setup-notice" role="status">
            <Icon name="shield" size={18} />
            <span>Connect your Supabase project to enable live listings and accounts.</span>
            <a href="#setup">Setup guide <Icon name="arrow" size={15} /></a>
          </div>
        )}
        {notice && (
          <div className="notice-banner" role="status">
            <span>{notice}</span>
            <button type="button" aria-label="Dismiss message" onClick={() => setNotice('')}><Icon name="close" size={17} /></button>
          </div>
        )}

        <section className="hero-section">
          <div className="hero-content">
            <span className="eyebrow"><span className="eyebrow-dot" /> YOUR COMMUNITY, CLOSER</span>
            <h1>Good things<br />are <span>closer</span> than<br />you think.</h1>
            <p className="hero-description">
              Find local businesses, trusted services, places to rent and new opportunities — all from the people who make your community.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#explore">Explore your community <Icon name="arrow" /></a>
              <button className="button button-text" type="button" onClick={startListing}>Share what you offer <Icon name="arrow" /></button>
            </div>
            <div className="hero-trust"><Icon name="shield" size={17} /> Local listings. Community connections.</div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-sun" />
            <div className="art-circle art-circle-one" />
            <div className="art-circle art-circle-two" />
            <div className="art-circle art-circle-three" />
            <div className="art-hill art-hill-back" />
            <div className="art-hill art-hill-front" />
            <div className="art-label"><span>MADE FOR</span><strong>YOUR<br />NEIGHBOURHOOD</strong><i>South Africa <b>✳</b></i></div>
            <div className="art-stamp"><Icon name="spark" size={24} /><span>Find it<br />close to home</span></div>
          </div>
          <div className="hero-bottom-note"><span>01</span><span className="note-line" /><span>THE LOCAL WAY TO FIND MORE</span></div>
        </section>

        <section className="search-section" id="explore" aria-labelledby="search-title">
          <div className="section-heading search-heading">
            <div>
              <span className="eyebrow">A LITTLE CLOSER TO HOME</span>
              <h2 id="search-title">What are you looking for?</h2>
            </div>
            <p>Search your area for the people, places and services you need.</p>
          </div>
          <form className="search-box" onSubmit={performSearch}>
            <label className="search-field search-query-field">
              <Icon name="search" />
              <span className="sr-only">Search businesses, services, places, or jobs</span>
              <input
                value={search.term}
                onChange={(event) => setSearch({ ...search, term: event.target.value })}
                placeholder="Businesses, services, places, jobs..."
              />
            </label>
            <span className="search-divider" />
            <label className="search-field search-location-field">
              <Icon name="pin" />
              <span className="sr-only">Town or city</span>
              <input
                value={search.location}
                onChange={(event) => setSearch({ ...search, location: event.target.value })}
                placeholder="Town or city"
              />
            </label>
            <button className="button button-primary search-button" type="submit" disabled={searchStatus === 'loading'}>
              {searchStatus === 'loading' ? 'Searching…' : 'Search'} <Icon name="arrow" size={18} />
            </button>
          </form>
          <div className="category-list" aria-label="Browse by category">
            {categories.map((category) => (
              <button
                className={`category-chip ${search.kind === category.kind ? 'category-chip-active' : ''}`}
                key={category.kind}
                type="button"
                onClick={() => performSearch(null, { kind: search.kind === category.kind ? '' : category.kind })}
              >
                <Icon name={category.icon} size={17} />{category.label}
              </button>
            ))}
          </div>
        </section>

        <section className="results-section" aria-live="polite">
          {searchStatus === 'unconfigured' && (
            <div className="empty-state">
              <span className="empty-icon"><Icon name="shield" size={26} /></span>
              <h2>One quick setup before you search</h2>
              <p>Add your Supabase project URL and public key to <code>.env.local</code>, then listings will load from your database.</p>
              <a className="button button-outline" href="#setup">See setup instructions <Icon name="arrow" size={17} /></a>
            </div>
          )}
          {searchStatus === 'error' && (
            <div className="inline-error" role="alert">{notice || 'Listings could not be loaded.'}</div>
          )}
          {searchStatus === 'empty' && (
            <div className="empty-state">
              <span className="empty-icon"><Icon name="search" size={26} /></span>
              <h2>No approved listings found yet</h2>
              <p>Try a different search, or be the first to share something with your community.</p>
              <button className="button button-outline" type="button" onClick={startListing}>Add a listing <Icon name="arrow" size={17} /></button>
            </div>
          )}
          {searchStatus === 'results' && (
            <>
              <div className="section-heading results-heading">
                <div>
                  <span className="eyebrow">FOUND IN YOUR COMMUNITY</span>
                  <h2>Local listings <span className="result-count">{listings.length}</span></h2>
                </div>
                <button className="button button-text" type="button" onClick={startListing}>Add a listing <Icon name="arrow" size={17} /></button>
              </div>
              <div className="listing-grid">{listings.map((listing) => <ListingCard key={listing.id} listing={listing} />)}</div>
            </>
          )}
        </section>

        <BusinessDirectory />

        {isSupabaseConfigured ? (
          <CommunityHub
            user={user}
            onSignIn={openAuth}
            onNotice={setNotice}
          />
        ) : (
          <section className="community-section community-setup-prompt" id="community-feed">
            <div className="community-heading">
              <div>
                <span className="community-eyebrow">YOUR PEOPLE, YOUR PLACE</span>
                <h2>Community feed</h2>
                <p>Connect Supabase and apply the community migration to enable profiles, sharing and attachments.</p>
              </div>
              <a className="button button-outline" href="#setup">View setup guide <Icon name="arrow" size={17} /></a>
            </div>
          </section>
        )}

        <section className="category-section" id="community">
          <div className="section-heading">
            <div>
              <span className="eyebrow">GOOD THINGS HAPPEN LOCALLY</span>
              <h2>Make your next move, nearby.</h2>
            </div>
            <p>From a new place to call home to the right person for the job, start here.</p>
          </div>
          <div className="category-grid">
            {categories.map((category, index) => (
              <button className={`category-card category-card-${index + 1}`} type="button" key={category.kind} onClick={() => {
                document.getElementById('explore')?.scrollIntoView({ behavior: 'smooth' })
                performSearch(null, { kind: category.kind })
              }}>
                <span className="category-card-icon"><Icon name={category.icon} size={23} /></span>
                <span className="category-card-copy"><strong>{category.label}</strong><small>Explore what’s nearby</small></span>
                <Icon name="arrow" className="category-card-arrow" size={19} />
              </button>
            ))}
          </div>
        </section>

        <section className="community-banner" id="how-it-works">
          <div className="banner-decoration" aria-hidden="true"><span /><span /><span /></div>
          <div className="banner-content">
            <span className="eyebrow">BUILT AROUND THE PEOPLE NEXT DOOR</span>
            <h2>Every community has a story.<br /><span>Let’s help yours grow.</span></h2>
            <p>Discover local talent, support small businesses and find your next opportunity — right where you are.</p>
            <button className="button button-gold" type="button" onClick={startListing}>Put your listing on the map <Icon name="arrow" size={18} /></button>
          </div>
          <div className="banner-aside"><Icon name="spark" size={26} /><span>Local makes<br />a difference.</span></div>
        </section>

        <section className="download-section" id="download" data-device={device.type}>
          <div className="download-copy">
            <span className="eyebrow">KASICONNECT, WHEREVER YOU GO</span>
            <h2>Take your community<br /><span>with you.</span></h2>
            <p>Get the KasiConnect app for a smooth on-the-go experience. You can always keep using the website too.</p>
            <span className="device-note">
              {device.type === 'android' && 'Android detected — Google Play is highlighted for you.'}
              {device.type === 'ios' && 'iPhone detected — the App Store is highlighted for you.'}
              {device.type === 'tablet' && device.preferredStore === 'android' && 'Android tablet detected — Google Play is highlighted for you.'}
              {device.type === 'tablet' && !device.preferredStore && 'Tablet detected — both app stores are available below.'}
              {device.type === 'desktop' && 'Choose the app store for your phone. Both options stay available.'}
            </span>
          </div>
          <div className="download-actions">
            <StoreButton platform="android" href={googlePlayUrl} preferred={device.preferredStore === 'android'} />
            <StoreButton platform="ios" href={appStoreUrl} preferred={device.preferredStore === 'ios'} />
            {(hasInvalidStoreUrl || (!googlePlayUrl && !appStoreUrl)) && (
              <p className="store-link-note">
                {hasInvalidStoreUrl
                  ? 'Only official play.google.com and apps.apple.com listing URLs are accepted. Update the values in .env.local.'
                  : 'Official store links are not configured yet. Add them to .env.local once the apps are published.'}
              </p>
            )}
          </div>
        </section>

        <section className="setup-section" id="setup">
          <div className="section-heading">
            <div>
              <span className="eyebrow">CONNECT YOUR PROJECT</span>
              <h2>Ready for your community.</h2>
            </div>
            <p>These are the only frontend settings you need. Keep database passwords and service-role keys private on a server.</p>
          </div>
          <div className="setup-cards">
            <article className="setup-card">
              <span className="setup-number">01</span>
              <h3>Supabase project</h3>
              <p>Copy your project URL and publishable/anon key from Supabase → Project Settings → API.</p>
              <code>kasiconnect-app/.env.local</code>
            </article>
            <article className="setup-card">
              <span className="setup-number">02</span>
              <h3>Database connection</h3>
              <p>Set the PostgreSQL connection string only in your server’s private environment. Never add it to a <code>VITE_</code> variable.</p>
              <code>backend/.env</code>
            </article>
            <article className="setup-card">
              <span className="setup-number">03</span>
              <h3>Apply the schema</h3>
              <p>Run the SQL migrations in order to create the marketplace, community and business portfolio tables with row-level security.</p>
              <code>supabase/migrations/</code>
            </article>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#top" aria-label="KasiConnect home">
          <BrandLogo theme={theme} />
          <span className="brand-word">Kasi<span>Connect</span></span>
        </a>
        <p>Community is closer than you think.</p>
        <div className="footer-store-links" aria-label="Download the KasiConnect app">
          <StoreButton platform="android" href={googlePlayUrl} preferred={device.preferredStore === 'android'} />
          <StoreButton platform="ios" href={appStoreUrl} preferred={device.preferredStore === 'ios'} />
        </div>
        <a href="#top" className="back-to-top">Back to top ↑</a>
        <a href="/admin" className="back-to-top">Admin login</a>
        <span className="footer-copy">© KasiConnect</span>
      </footer>

      {authMode && (
        <AuthDialog
          mode={authMode}
          onClose={() => setAuthMode(null)}
          onModeChange={setAuthMode}
          onSuccess={handleAuthSuccess}
        />
      )}
      {showListingDialog && user && (
        <ListingDialog user={user} onClose={() => setShowListingDialog(false)} onCreated={handleListingCreated} />
      )}
    </div>
  )
}

export default App
