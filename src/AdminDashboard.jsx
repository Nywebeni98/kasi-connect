import { useCallback, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { useAdminAuthorization } from './useAdminAuthorization'
import './AdminDashboard.css'

function formatDate(value) {
  return new Date(value).toLocaleString()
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
  const [tab, setTab] = useState('posts')
  const [posts, setPosts] = useState([])
  const [comments, setComments] = useState([])
  const [approvedPosts, setApprovedPosts] = useState([])
  const [rejectedPosts, setRejectedPosts] = useState([])
  const [history, setHistory] = useState([])
  const [counts, setCounts] = useState({ pendingPosts: 0, pendingComments: 0, approvedPosts: 0, rejectedPosts: 0 })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')

  const loadQueue = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [postResult, commentResult, approvedListResult, rejectedListResult, historyResult, pendingPostCount, pendingCommentCount, approvedResult, rejectedResult] = await Promise.all([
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

  return (
    <main className="admin-page admin-dashboard">
      <header className="admin-header">
        <a className="admin-brand" href="/">Kasi<span>Connect</span></a>
        <div>
          <span className="admin-signed-in">Signed in: {user.email}</span>
          <button type="button" className="admin-signout" onClick={onSignOut}>Sign out</button>
        </div>
      </header>
      <section className="admin-content">
        <div className="admin-heading">
          <div>
            <span className="admin-eyebrow">COMMUNITY SAFETY</span>
            <h1>Moderation dashboard</h1>
            <p>Review submissions before they appear on the public community feed.</p>
          </div>
          <button type="button" className="admin-refresh" onClick={loadQueue} disabled={loading}>{loading ? 'Refreshing…' : 'Refresh queue'}</button>
        </div>
        <div className="admin-stats">
          <div><span>Pending posts</span><strong>{counts.pendingPosts}</strong></div>
          <div><span>Pending comments</span><strong>{counts.pendingComments}</strong></div>
          <div><span>Approved posts</span><strong>{counts.approvedPosts}</strong></div>
          <div><span>Rejected posts</span><strong>{counts.rejectedPosts}</strong></div>
        </div>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <nav className="admin-tabs" aria-label="Moderation sections">
          <button type="button" className={tab === 'posts' ? 'active' : ''} onClick={() => setTab('posts')}>Pending posts ({counts.pendingPosts})</button>
          <button type="button" className={tab === 'comments' ? 'active' : ''} onClick={() => setTab('comments')}>Pending comments ({counts.pendingComments})</button>
          <button type="button" className={tab === 'approved' ? 'active' : ''} onClick={() => setTab('approved')}>Approved posts ({counts.approvedPosts})</button>
          <button type="button" className={tab === 'rejected' ? 'active' : ''} onClick={() => setTab('rejected')}>Rejected posts ({counts.rejectedPosts})</button>
          <button type="button" className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>Moderation history</button>
        </nav>

        {loading && <p className="admin-empty">Loading moderation queue…</p>}
        {!loading && tab === 'posts' && (posts.length ? posts.map((post) => (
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
        )) : <p className="admin-empty">There are no posts waiting for approval.</p>)}

        {!loading && tab === 'comments' && (comments.length ? comments.map((comment) => (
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
        )) : <p className="admin-empty">There are no comments waiting for approval.</p>)}

        {!loading && tab === 'approved' && (approvedPosts.length ? approvedPosts.map((post) => (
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
        )) : <p className="admin-empty">There are no approved posts yet.</p>)}

        {!loading && tab === 'rejected' && (rejectedPosts.length ? rejectedPosts.map((post) => (
          <article className="admin-review-card" key={post.id}>
            <div className="admin-review-meta">
              <strong>{post.author?.display_name || 'Community member'}</strong>
              <span>{formatDate(post.created_at)}</span>
            </div>
            <h2>{post.title || 'Community post'}</h2>
            <p className="admin-review-copy">{post.body || 'Post with attachments.'}</p>
            <p className="admin-parent-post"><strong>Reason:</strong> {post.rejection_reason}</p>
          </article>
        )) : <p className="admin-empty">There are no rejected posts yet.</p>)}

        {!loading && tab === 'history' && (history.length ? (
          <div className="admin-history">
            {history.map((entry) => (
              <article key={entry.id}>
                <strong>{entry.action} · {entry.content_type}</strong>
                <span>{formatDate(entry.created_at)}</span>
                <p>{entry.reason || `Status: ${entry.status}`}</p>
                <small>Content ID: {entry.content_id}</small>
              </article>
            ))}
          </div>
        ) : <p className="admin-empty">No moderation activity yet.</p>)}
      </section>
    </main>
  )
}

export default function AdminDashboard({ user, authReady, onSignOut }) {
  const authorization = useAdminAuthorization(user)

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
          : 'This account does not have the administrator role.'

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
