import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { useAdminAuthorization } from './useAdminAuthorization'
import './AdminDashboard.css'

function formatDate(value) {
  return new Date(value).toLocaleString()
}

function formatMetric(value) {
  return value == null ? '—' : new Intl.NumberFormat().format(value)
}

const adminSections = [
  { id: 'dashboard', label: 'Dashboard', icon: '▦' },
  { id: 'posts', label: 'Community Posts', icon: '▤' },
  { id: 'approvals', label: 'Pending Approvals', icon: '◷' },
  { id: 'create', label: 'Create New Post', icon: '+' },
  { id: 'files', label: 'File Manager', icon: '▧' },
  { id: 'businesses', label: 'Business Directory', icon: '⌂' },
  { id: 'events', label: 'Events and Notices', icon: '▣' },
  { id: 'residents', label: 'Resident Management', icon: '♙' },
  { id: 'reports', label: 'Reports and Analytics', icon: '▥' },
  { id: 'content', label: 'Website Content', icon: '▧' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
  { id: 'activity', label: 'Activity Log', icon: '≡' },
]

function AdminOverview({ metrics, metricsError, posts, history, loading, busyId, onRefresh, onApprove, onNavigate }) {
  const pendingCount = metrics
    ? (metrics.pending_posts ?? 0) + (metrics.pending_comments ?? 0)
    : null
  const cards = [
    { label: 'Published posts', value: metrics?.published_posts, icon: '▤', tone: 'blue' },
    { label: 'Pending approvals', value: pendingCount, icon: '◷', tone: 'amber' },
    { label: 'Registered residents', value: metrics?.registered_residents, icon: '♙', tone: 'purple' },
    { label: 'Business profiles', value: metrics?.business_profiles, icon: '⌂', tone: 'green' },
    { label: 'Uploaded documents', value: metrics?.documents, icon: '▧', tone: 'slate' },
  ]

  return (
    <div className="admin-overview">
      <div className="admin-welcome">
        <div>
          <span className="admin-eyebrow">KASI CONNECT CONTROL CENTRE</span>
          <h1>Dashboard overview</h1>
          <p>Manage community submissions and monitor published content.</p>
        </div>
        <button type="button" className="admin-refresh" onClick={onRefresh} disabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh data'}
        </button>
      </div>

      <div className="admin-metric-grid">
        {cards.map((card) => (
          <article className="admin-metric-card" key={card.label}>
            <span className={`admin-metric-icon ${card.tone}`} aria-hidden="true">{card.icon}</span>
            <span className="admin-metric-label">{card.label}</span>
            <strong>{loading && card.value == null ? '…' : formatMetric(card.value)}</strong>
          </article>
        ))}
      </div>
      {metricsError && <p className="admin-error" role="status">{metricsError}</p>}

      <div className="admin-overview-grid">
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">REVIEW REQUIRED</span>
              <h2>Pending approvals</h2>
            </div>
            <button type="button" className="admin-text-button" onClick={() => onNavigate('approvals')}>
              View queue
            </button>
          </div>
          {loading ? <p className="admin-empty">Loading submissions…</p> : posts.length ? (
            <div className="admin-pending-preview">
              {posts.slice(0, 4).map((post) => (
                <article className="admin-pending-row" key={post.id}>
                  <span className="admin-pending-dot" aria-hidden="true" />
                  <div className="admin-pending-summary">
                    <strong>{post.title || 'Community post'}</strong>
                    <span>{post.author?.display_name || 'Community member'} · {post.category?.replace(/_/g, ' ') || 'community post'}</span>
                    <small>{formatDate(post.created_at)}</small>
                  </div>
                  <button type="button" className="admin-row-action" disabled={loading || busyId === post.id} onClick={() => onApprove(post)}>
                    Approve
                  </button>
                </article>
              ))}
            </div>
          ) : <p className="admin-empty">There are no posts waiting for approval.</p>}
          <div className="admin-panel-footnote">
            {formatMetric(metrics?.pending_posts)} pending posts
            <span aria-hidden="true"> · </span>
            {formatMetric(metrics?.pending_comments)} pending comments
          </div>
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">SHORTCUTS</span>
              <h2>Quick actions</h2>
            </div>
          </div>
          <div className="admin-quick-actions">
            <button type="button" onClick={() => onNavigate('approvals')}><span>◷</span>Review submissions</button>
            <button type="button" onClick={() => onNavigate('posts')}><span>▤</span>View community posts</button>
            <button type="button" onClick={() => onNavigate('activity')}><span>≡</span>View activity log</button>
            <button type="button" onClick={() => onNavigate('businesses')}><span>⌂</span>Business directory</button>
          </div>
        </section>
      </div>

      <section className="admin-panel admin-activity-panel">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">AUDIT HISTORY</span>
            <h2>Recent moderation activity</h2>
          </div>
          <button type="button" className="admin-text-button" onClick={() => onNavigate('activity')}>
            Full activity log
          </button>
        </div>
        {loading ? <p className="admin-empty">Loading activity…</p> : history.length ? (
          <div className="admin-activity-list">
            {history.slice(0, 5).map((entry) => (
              <article key={entry.id}>
                <span className="admin-activity-mark" aria-hidden="true">✓</span>
                <div>
                  <strong>{entry.action.replace(/_/g, ' ')} · {entry.content_type}</strong>
                  <p>{entry.reason || `Status: ${entry.status}`}</p>
                </div>
                <time dateTime={entry.created_at}>{formatDate(entry.created_at)}</time>
              </article>
            ))}
          </div>
        ) : <p className="admin-empty">No moderation activity has been recorded yet.</p>}
      </section>
    </div>
  )
}

function AdminLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (!isSupabaseConfigured || !supabase) {
      setError('Administrator sign-in is not configured. Connect the Supabase project first.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
      if (signInError) throw signInError
    } catch (signInError) {
      setError(`Could not sign in: ${signInError.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="admin-page">
      <a className="admin-brand" href="/">Kasi<span>Connect</span></a>
      <section className="admin-login-card">
        <span className="admin-eyebrow">SECURE ADMINISTRATION</span>
        <h1>Administrator sign in</h1>
        <p>Use your authorised administrator email and password.</p>
        <form onSubmit={handleSubmit}>
          <label>
            Administrator email
            <input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label>
            Password
            <input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button type="submit" disabled={busy || !isSupabaseConfigured}>{busy ? 'Signing in…' : 'Sign in securely'}</button>
        </form>
        <a className="admin-back-link" href="/auth/sign-in">Resident sign in</a>
        <a className="admin-back-link" href="/">Back to KasiConnect</a>
      </section>
    </main>
  )
}

function ModerationWorkspace({ user, onSignOut }) {
  const [section, setSection] = useState('dashboard')
  const [tab, setTab] = useState('posts')
  const [search, setSearch] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [posts, setPosts] = useState([])
  const [comments, setComments] = useState([])
  const [approvedPosts, setApprovedPosts] = useState([])
  const [rejectedPosts, setRejectedPosts] = useState([])
  const [history, setHistory] = useState([])
  const [metrics, setMetrics] = useState(null)
  const [metricsError, setMetricsError] = useState('')
  const [counts, setCounts] = useState({ pendingPosts: 0, pendingComments: 0, approvedPosts: 0, rejectedPosts: 0 })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const loadQueue = useCallback(async () => {
    setLoading(true)
    setError('')
    setMetricsError('')
    try {
      const [postResult, commentResult, approvedListResult, rejectedListResult, historyResult, pendingPostCount, pendingCommentCount, approvedResult, rejectedResult, metricsResult] = await Promise.all([
        supabase.from('community_posts')
          .select('id, owner_id, title, body, category, neighbourhood, created_at, author:community_profiles!community_posts_profile_id_fkey(display_name, username), post_attachments(id, storage_path, file_name, mime_type, size_bytes, caption)')
          .eq('moderation_status', 'pending')
          .order('created_at', { ascending: true })
          .limit(100),
        supabase.from('post_comments')
          .select('id, post_id, owner_id, parent_id, body, created_at, author:community_profiles!post_comments_profile_id_fkey(display_name, username), post:community_posts!post_comments_post_id_fkey(id, title, body)')
          .eq('moderation_status', 'pending')
          .order('created_at', { ascending: true })
          .limit(100),
        supabase.from('community_posts')
          .select('id, title, body, category, neighbourhood, rejection_reason, created_at, approved_at, author:community_profiles!community_posts_profile_id_fkey(display_name, username)')
          .eq('moderation_status', 'approved')
          .order('approved_at', { ascending: false, nullsFirst: false })
          .limit(50),
        supabase.from('community_posts')
          .select('id, title, body, category, neighbourhood, rejection_reason, created_at, author:community_profiles!community_posts_profile_id_fkey(display_name, username)')
          .eq('moderation_status', 'rejected')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase.from('community_moderation_history')
          .select('id, content_type, content_id, owner_id, action, status, actor_id, reason, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase.from('community_posts').select('id', { count: 'exact', head: true }).eq('moderation_status', 'pending'),
        supabase.from('post_comments').select('id', { count: 'exact', head: true }).eq('moderation_status', 'pending'),
        supabase.from('community_posts').select('id', { count: 'exact', head: true }).eq('moderation_status', 'approved'),
        supabase.from('community_posts').select('id', { count: 'exact', head: true }).eq('moderation_status', 'rejected'),
        supabase.rpc('get_admin_dashboard_metrics'),
      ])
      const failed = [postResult, commentResult, approvedListResult, rejectedListResult, historyResult, pendingPostCount, pendingCommentCount, approvedResult, rejectedResult].find((result) => result.error)
      if (failed?.error) throw failed.error

      const postsWithLinks = await Promise.all((postResult.data ?? []).map(async (post) => {
        const attachments = await Promise.all((post.post_attachments ?? []).map(async (attachment) => {
          const { data, error: signedError } = await supabase.storage
            .from('community-attachments')
            .createSignedUrl(attachment.storage_path, 60 * 60)
          if (signedError) throw signedError
          return { ...attachment, url: data.signedUrl }
        }))
        return { ...post, post_attachments: attachments }
      }))
      setPosts(postsWithLinks)
      setComments(commentResult.data ?? [])
      setApprovedPosts(approvedListResult.data ?? [])
      setRejectedPosts(rejectedListResult.data ?? [])
      setHistory(historyResult.data ?? [])
      setMetrics(metricsResult.error ? null : metricsResult.data)
      if (metricsResult.error) setMetricsError(`Dashboard totals are unavailable. Apply the admin dashboard metrics migration if it has not been installed: ${metricsResult.error.message}`)
      setCounts({
        pendingPosts: pendingPostCount.count ?? 0,
        pendingComments: pendingCommentCount.count ?? 0,
        approvedPosts: approvedResult.count ?? 0,
        rejectedPosts: rejectedResult.count ?? 0,
      })
    } catch (loadError) {
      setError(`Could not load the moderation dashboard: ${loadError.message}`)
      setPosts([])
      setComments([])
      setApprovedPosts([])
      setRejectedPosts([])
      setHistory([])
      setMetrics(null)
      setMetricsError('')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && loadQueue())
    return () => { active = false }
  }, [loadQueue])

  async function runAction(id, action) {
    setBusyId(id)
    setError('')
    let actionFailure = ''
    try {
      await action()
    } catch (actionError) {
      actionFailure = `Moderation action failed: ${actionError.message}`
    } finally {
      setBusyId('')
    }
    await loadQueue()
    if (actionFailure) setError(actionFailure)
  }

  function rejectPost(post) {
    const reason = window.prompt('Add a reason so the person knows what to correct:')
    if (reason === null) return
    if (!reason.trim()) {
      setError('A rejection reason is required.')
      return
    }
    if (reason.trim().length > 500) {
      setError('The rejection reason must be 500 characters or fewer.')
      return
    }
    return runAction(post.id, async () => {
      const { data: updated, error: updateError } = await supabase.from('community_posts')
        .update({ moderation_status: 'rejected', rejection_reason: reason.trim() })
        .eq('id', post.id)
        .eq('moderation_status', 'pending')
        .select('id')
        .maybeSingle()
      if (updateError) throw updateError
      if (!updated) throw new Error('Post is no longer pending.')
    })
  }

  function approvePost(post) {
    return runAction(post.id, async () => {
      const { data: updated, error: updateError } = await supabase.from('community_posts')
        .update({ moderation_status: 'approved' })
        .eq('id', post.id)
        .eq('moderation_status', 'pending')
        .select('id')
        .maybeSingle()
      if (updateError) throw updateError
      if (!updated) throw new Error('Post is no longer pending.')
    })
  }

  function editPost(post) {
    const title = window.prompt('Edit the post title:', post.title)
    if (title === null) return
    const body = window.prompt('Edit the post before deciding on it:', post.body)
    if (body === null) return
    if (!body.trim() && !post.post_attachments.length) {
      setError('A post needs text or at least one attachment.')
      return
    }
    const neighbourhood = window.prompt('Edit the neighbourhood:', post.neighbourhood)
    if (neighbourhood === null) return
    return runAction(post.id, async () => {
      const { error: updateError } = await supabase.from('community_posts')
        .update({ title: title.trim(), body: body.trim(), neighbourhood: neighbourhood.trim() })
        .eq('id', post.id)
        .eq('moderation_status', 'pending')
      if (updateError) throw updateError
    })
  }

  function deletePost(post) {
    if (!window.confirm('Permanently delete this post and its attachments?')) return
    return runAction(post.id, async () => {
      const { error: deleteError } = await supabase.from('community_posts').delete().eq('id', post.id)
      if (deleteError) throw deleteError
      const paths = post.post_attachments.map((attachment) => attachment.storage_path)
      if (paths.length) {
        const { error: storageError } = await supabase.storage.from('community-attachments').remove(paths)
        if (storageError) throw new Error(`Post deleted, but some stored files remain: ${storageError.message}`)
      }
    })
  }

  function reviewComment(comment, status) {
    let reason = ''
    if (status === 'rejected') {
      const response = window.prompt('Add a reason so the person knows what to correct:')
      if (response === null) return
      if (!response.trim()) {
        setError('A rejection reason is required.')
        return
      }
      if (response.trim().length > 500) {
        setError('The rejection reason must be 500 characters or fewer.')
        return
      }
      reason = response.trim()
    }
    return runAction(comment.id, async () => {
      const { data: updated, error: updateError } = await supabase.from('post_comments')
        .update({ moderation_status: status, rejection_reason: reason })
        .eq('id', comment.id)
        .eq('moderation_status', 'pending')
        .select('id')
        .maybeSingle()
      if (updateError) throw updateError
      if (!updated) throw new Error('Comment is no longer pending.')
    })
  }

  function editComment(comment) {
    const body = window.prompt('Edit the comment:', comment.body)
    if (body === null || !body.trim()) return
    return runAction(comment.id, async () => {
      const { error: updateError } = await supabase.from('post_comments')
        .update({ body: body.trim() })
        .eq('id', comment.id)
        .eq('moderation_status', 'pending')
      if (updateError) throw updateError
    })
  }

  function navigateTo(nextSection) {
    setSection(nextSection)
    if (nextSection === 'approvals') setTab('posts')
    if (nextSection === 'posts') setTab('approved')
    if (nextSection === 'activity') setTab('history')
    setSidebarOpen(false)
  }

  const searchTerm = search.trim().toLowerCase()
  const visiblePosts = posts.filter((post) => !searchTerm || [post.title, post.body, post.author?.display_name, post.author?.username].some((value) => value?.toLowerCase().includes(searchTerm)))
  const visibleComments = comments.filter((comment) => !searchTerm || [comment.body, comment.author?.display_name, comment.author?.username, comment.post?.title].some((value) => value?.toLowerCase().includes(searchTerm)))
  const visibleApprovedPosts = approvedPosts.filter((post) => !searchTerm || [post.title, post.body, post.author?.display_name, post.author?.username].some((value) => value?.toLowerCase().includes(searchTerm)))
  const visibleRejectedPosts = rejectedPosts.filter((post) => !searchTerm || [post.title, post.body, post.author?.display_name, post.author?.username].some((value) => value?.toLowerCase().includes(searchTerm)))

  return (
    <main className="admin-control-center">
      {sidebarOpen && <button type="button" className="admin-sidebar-backdrop" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`admin-sidebar${sidebarOpen ? ' is-open' : ''}`}>
        <a className="admin-sidebar-brand" href="/">
          <span className="admin-brand-mark">K</span>
          <span>Kasi<span>Connect</span><small>ADMIN CENTRE</small></span>
        </a>
        <nav className="admin-sidebar-nav" aria-label="Administrator sections">
          <span className="admin-sidebar-label">WORKSPACE</span>
          {adminSections.slice(0, 3).map((item) => (
            <button type="button" key={item.id} className={section === item.id ? 'active' : ''} aria-current={section === item.id ? 'page' : undefined} onClick={() => navigateTo(item.id)}>
              <span className="admin-nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {item.id === 'approvals' && (counts.pendingPosts + counts.pendingComments) > 0 && <span className="admin-nav-badge">{counts.pendingPosts + counts.pendingComments}</span>}
            </button>
          ))}
          <span className="admin-sidebar-label">MANAGEMENT</span>
          {adminSections.slice(3, 11).map((item) => (
            <button type="button" key={item.id} className={section === item.id ? 'active' : ''} aria-current={section === item.id ? 'page' : undefined} onClick={() => navigateTo(item.id)}>
              <span className="admin-nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              <span className="admin-nav-soon">Soon</span>
            </button>
          ))}
          <span className="admin-sidebar-label">SYSTEM</span>
          {adminSections.slice(11).map((item) => (
            <button type="button" key={item.id} className={section === item.id ? 'active' : ''} aria-current={section === item.id ? 'page' : undefined} onClick={() => navigateTo(item.id)}>
              <span className="admin-nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="admin-sidebar-footer">
          <div className="admin-sidebar-user">
            <span className="admin-avatar">{(user.email || 'A').slice(0, 1).toUpperCase()}</span>
            <span title={user.email}>{user.email}<small>Administrator</small></span>
          </div>
          <button type="button" className="admin-sidebar-signout" onClick={onSignOut}><span aria-hidden="true">↪</span> Sign out</button>
        </div>
      </aside>

      <div className="admin-main-area">
        <header className="admin-topbar">
          <button type="button" className="admin-menu-toggle" aria-label="Open navigation" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}>☰</button>
          <label className="admin-search">
            <span aria-hidden="true">⌕</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search posts, comments…" aria-label="Search posts and comments" />
          </label>
          <a className="admin-view-site" href="/">View website <span aria-hidden="true">↗</span></a>
          <span className="admin-topbar-avatar" title={user.email}>{(user.email || 'A').slice(0, 1).toUpperCase()}</span>
        </header>

        <section className="admin-workspace">
          {error && <p className="admin-error" role="alert">{error}</p>}
          {section === 'dashboard' && (
            <AdminOverview
              metrics={metrics}
              metricsError={metricsError}
              posts={visiblePosts}
              history={history}
              loading={loading}
              busyId={busyId}
              onRefresh={loadQueue}
              onApprove={approvePost}
              onNavigate={navigateTo}
            />
          )}

          {(section === 'approvals' || section === 'posts') && (
            <>
              <div className="admin-section-heading">
                <div>
                  <span className="admin-eyebrow">{section === 'approvals' ? 'COMMUNITY SAFETY' : 'CONTENT MANAGEMENT'}</span>
                  <h1>{section === 'approvals' ? 'Pending approvals' : 'Community posts'}</h1>
                  <p>{section === 'approvals' ? 'Review resident posts and comments before they appear publicly.' : 'Review posts that have already been moderated.'}</p>
                </div>
                <button type="button" className="admin-refresh" onClick={loadQueue} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh data'}</button>
              </div>
              <nav className="admin-tabs admin-workspace-tabs" aria-label={section === 'approvals' ? 'Approval queues' : 'Community post status'}>
                {section === 'approvals' ? (
                  <>
                    <button type="button" className={tab === 'posts' ? 'active' : ''} onClick={() => setTab('posts')}>Posts ({counts.pendingPosts})</button>
                    <button type="button" className={tab === 'comments' ? 'active' : ''} onClick={() => setTab('comments')}>Comments ({counts.pendingComments})</button>
                  </>
                ) : (
                  <>
                    <button type="button" className={tab === 'approved' ? 'active' : ''} onClick={() => setTab('approved')}>Approved posts ({counts.approvedPosts})</button>
                    <button type="button" className={tab === 'rejected' ? 'active' : ''} onClick={() => setTab('rejected')}>Rejected ({counts.rejectedPosts})</button>
                  </>
                )}
              </nav>

        {loading && ['approvals', 'posts'].includes(section) && <p className="admin-empty">Loading moderation queue…</p>}
        {!loading && section === 'approvals' && tab === 'posts' && (visiblePosts.length ? visiblePosts.map((post) => (
          <article className="admin-review-card" key={post.id}>
            <div className="admin-review-meta">
              <strong>{post.author?.display_name || 'Community member'}</strong>
              <span>{formatDate(post.created_at)}</span>
            </div>
            <h2>{post.title || 'Community post'}</h2>
            <p className="admin-review-copy">{post.body || 'No text description.'}</p>
            <div className="admin-post-details">
              {post.category && <span>{post.category.replace(/_/g, ' ')}</span>}
              {post.neighbourhood && <span>{post.neighbourhood}</span>}
              <span>@{post.author?.username || 'member'}</span>
            </div>
            {post.post_attachments.length > 0 && (
              <div className="admin-attachment-grid">
                {post.post_attachments.map((attachment) => (
                  <a key={attachment.id} href={attachment.url} target="_blank" rel="noreferrer">
                    {attachment.mime_type.startsWith('image/')
                      ? <img src={attachment.url} alt={attachment.caption || attachment.file_name} />
                      : <span>{attachment.file_name}</span>}
                    {attachment.caption && <small>{attachment.caption}</small>}
                  </a>
                ))}
              </div>
            )}
            <div className="admin-actions">
              <button type="button" disabled={busyId === post.id} onClick={() => editPost(post)}>Edit</button>
              <button type="button" disabled={busyId === post.id} onClick={() => deletePost(post)}>Delete</button>
              <button type="button" disabled={busyId === post.id} onClick={() => rejectPost(post)}>Reject</button>
              <button type="button" className="approve" disabled={busyId === post.id} onClick={() => approvePost(post)}>Approve post</button>
            </div>
          </article>
        )) : <p className="admin-empty">{searchTerm ? 'No matching posts.' : 'There are no posts waiting for approval.'}</p>)}

        {!loading && section === 'approvals' && tab === 'comments' && (visibleComments.length ? visibleComments.map((comment) => (
          <article className="admin-review-card" key={comment.id}>
            <div className="admin-review-meta">
              <strong>{comment.author?.display_name || 'Community member'}</strong>
              <span>{formatDate(comment.created_at)}</span>
            </div>
            <p className="admin-review-copy">{comment.body}</p>
            <p className="admin-parent-post"><strong>On:</strong> {comment.post?.title || comment.post?.body || 'Community post'}</p>
            <div className="admin-actions">
              <button type="button" disabled={busyId === comment.id} onClick={() => editComment(comment)}>Edit</button>
              <button type="button" disabled={busyId === comment.id} onClick={() => reviewComment(comment, 'rejected')}>Reject</button>
              <button type="button" className="approve" disabled={busyId === comment.id} onClick={() => reviewComment(comment, 'approved')}>Approve comment</button>
            </div>
          </article>
        )) : <p className="admin-empty">{searchTerm ? 'No matching comments.' : 'There are no comments waiting for approval.'}</p>)}

        {!loading && section === 'posts' && tab === 'approved' && (visibleApprovedPosts.length ? visibleApprovedPosts.map((post) => (
          <article className="admin-review-card" key={post.id}>
            <div className="admin-review-meta">
              <strong>{post.author?.display_name || 'Community member'}</strong>
              <span>{formatDate(post.approved_at || post.created_at)}</span>
            </div>
            <h2>{post.title || 'Community post'}</h2>
            <p className="admin-review-copy">{post.body || 'Post with attachments.'}</p>
            <div className="admin-post-details">
              {post.category && <span>{post.category.replace(/_/g, ' ')}</span>}
              {post.neighbourhood && <span>{post.neighbourhood}</span>}
            </div>
          </article>
        )) : <p className="admin-empty">{searchTerm ? 'No matching posts.' : 'There are no approved posts yet.'}</p>)}

        {!loading && section === 'posts' && tab === 'rejected' && (visibleRejectedPosts.length ? visibleRejectedPosts.map((post) => (
          <article className="admin-review-card" key={post.id}>
            <div className="admin-review-meta">
              <strong>{post.author?.display_name || 'Community member'}</strong>
              <span>{formatDate(post.created_at)}</span>
            </div>
            <h2>{post.title || 'Community post'}</h2>
            <p className="admin-review-copy">{post.body || 'Post with attachments.'}</p>
            <p className="admin-parent-post"><strong>Reason:</strong> {post.rejection_reason}</p>
          </article>
        )) : <p className="admin-empty">{searchTerm ? 'No matching posts.' : 'There are no rejected posts yet.'}</p>)}

            </>
          )}

        {section === 'activity' && (
          <>
            <div className="admin-section-heading admin-activity-heading">
              <div>
                <span className="admin-eyebrow">AUDIT HISTORY</span>
                <h1>Activity log</h1>
                <p>Administrator actions recorded by the community moderation system.</p>
              </div>
              <button type="button" className="admin-refresh" onClick={loadQueue} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh data'}</button>
            </div>
            {loading ? <p className="admin-empty">Loading activity…</p> : history.length ? (
              <div className="admin-history admin-history-panel">
                {history.filter((entry) => !searchTerm || [entry.action, entry.content_type, entry.reason, entry.status, entry.content_id].some((value) => value?.toLowerCase().includes(searchTerm))).map((entry) => (
                  <article key={entry.id}>
                    <strong>{entry.action.replace(/_/g, ' ')} · {entry.content_type}</strong>
                    <span>{formatDate(entry.created_at)}</span>
                    <p>{entry.reason || `Status: ${entry.status}`}</p>
                    <small>Content ID: {entry.content_id}</small>
                  </article>
                ))}
              </div>
            ) : <p className="admin-empty">No moderation activity yet.</p>}
          </>
        )}

        {!['dashboard', 'approvals', 'posts', 'activity'].includes(section) && (
          <section className="admin-coming-soon">
            <span className="admin-coming-icon" aria-hidden="true">{adminSections.find((item) => item.id === section)?.icon}</span>
            <span className="admin-eyebrow">NEXT IMPLEMENTATION STAGE</span>
            <h1>{adminSections.find((item) => item.id === section)?.label}</h1>
            <p>This module is not connected yet. It will be implemented against the verified Supabase schema and existing RLS policies; no sample data or unsupported controls are shown.</p>
            <button type="button" className="admin-refresh" onClick={() => navigateTo('dashboard')}>Back to dashboard</button>
          </section>
        )}
        </section>
      </div>
    </main>
  )
}

export default function AdminDashboard({ user, authReady, onSignOut }) {
  const authorization = useAdminAuthorization(user, Boolean(user))

  if (!authReady) {
    return <main className="admin-page"><p className="admin-empty">Checking administrator session…</p></main>
  }

  if (!user) return <AdminLogin />

  if (authorization.status === 'checking') {
    return <main className="admin-page"><p className="admin-empty">Verifying administrator session…</p></main>
  }

  if (authorization.status !== 'authorized') {
    const message = authorization.status === 'password-required'
      ? 'Administrator access requires signing in with email and password. Google OAuth sessions are not accepted.'
      : authorization.status === 'error'
        ? `Could not verify administrator access: ${authorization.error}`
        : authorization.status === 'invalid-session'
          ? 'The verified session does not match the signed-in account. Sign out and try again.'
          : 'Supabase did not return the trusted app_metadata role for this account. In Supabase Authentication → Users, merge role: "admin" into this user’s existing App Metadata (not User Metadata), then sign out and back in. This page cannot grant administrator access.'

    return (
      <main className="admin-page">
        <section className="admin-login-card">
          <span className="admin-eyebrow">ACCESS RESTRICTED</span>
          <h1>Administrator access required</h1>
          <p>{message}</p>
          <button type="button" onClick={onSignOut}>Sign out</button>
          <a className="admin-back-link" href="/">Back to KasiConnect</a>
        </section>
      </main>
    )
  }

  return <ModerationWorkspace user={user} onSignOut={onSignOut} />
}
