import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './lib/supabase'
import { useAdminAuthorization } from './useAdminAuthorization'
import './Community.css'

const attachmentAccept = 'image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,video/mp4'
const allowedTypes = new Set(attachmentAccept.split(','))
const maxFileSize = 50 * 1024 * 1024
const profileTypes = [
  { value: 'personal', label: 'Personal' },
  { value: 'business', label: 'Business' },
  { value: 'professional', label: 'Professional' },
  { value: 'landlord', label: 'Landlord / property owner' },
]

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function splitList(value) {
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

async function signedProfileAsset(path) {
  if (!path) return null
  if (path.startsWith('https://')) return path
  const { data, error } = await supabase.storage
    .from('community-profile-media')
    .createSignedUrl(path, 60 * 60)
  if (error) throw error
  return data.signedUrl
}

async function hydrateProfile(profile) {
  if (!profile) return profile
  const [avatarUrl, coverUrl] = await Promise.all([
    signedProfileAsset(profile.avatar_url),
    signedProfileAsset(profile.cover_url),
  ])
  return {
    ...profile,
    avatar_storage_path: profile.avatar_url,
    cover_storage_path: profile.cover_url,
    avatar_url: avatarUrl,
    cover_url: coverUrl,
  }
}

function CommunityHub({ user, onSignIn, onNotice }) {
  const adminAuthorization = useAdminAuthorization(user)
  const [profiles, setProfiles] = useState([])
  const [activeProfileId, setActiveProfileId] = useState('')
  const [followingProfileIds, setFollowingProfileIds] = useState([])
  const [posts, setPosts] = useState([])
  const [filter, setFilter] = useState('recent')
  const [category, setCategory] = useState('')
  const [community, setCommunity] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [body, setBody] = useState('')
  const [postTitle, setPostTitle] = useState('')
  const [postNeighbourhood, setPostNeighbourhood] = useState('')
  const [postCategory, setPostCategory] = useState('discussion')
  const [audience, setAudience] = useState('public')
  const [sharingConfirmed, setSharingConfirmed] = useState(false)
  const [fileCaptions, setFileCaptions] = useState([])
  const [submissionComplete, setSubmissionComplete] = useState(false)
  const [mySubmissions, setMySubmissions] = useState([])
  const [files, setFiles] = useState([])
  const [commentDrafts, setCommentDrafts] = useState({})
  const [replyTo, setReplyTo] = useState('')
  const [profileEditor, setProfileEditor] = useState(false)
  const [newProfileType, setNewProfileType] = useState('')
  const [viewedProfile, setViewedProfile] = useState(null)
  const [profileForm, setProfileForm] = useState(null)
  const [uploading, setUploading] = useState('')
  const [profileDocuments, setProfileDocuments] = useState([])
  const [profileStats, setProfileStats] = useState({ followers: 0, following: 0 })

  const activeProfile = profiles.find((profile) => profile.id === activeProfileId) ?? profiles[0] ?? null
  const previews = useMemo(() => files.map((file) => ({
    file,
    url: file.type.startsWith('image/') ? URL.createObjectURL(file) : '',
  })), [files])

  useEffect(() => () => previews.forEach(({ url }) => url && URL.revokeObjectURL(url)), [previews])

  const loadProfiles = useCallback(async () => {
    if (!user) {
      setProfiles([])
      setActiveProfileId('')
      setPosts([])
      return
    }

    const { data, error: profileError } = await supabase
      .from('community_profiles')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: true })
    if (profileError) {
      setError(`Could not load your profiles: ${profileError.message}. Apply the community migration in Supabase.`)
      return
    }
    try {
      const hydratedProfiles = await Promise.all((data ?? []).map(hydrateProfile))
      setProfiles(hydratedProfiles)
    } catch (imageError) {
      setError(`Could not load profile images: ${imageError.message}`)
      setProfiles(data ?? [])
    }
    setActiveProfileId((current) => data?.some((profile) => profile.id === current) ? current : data?.[0]?.id ?? '')
  }, [user])

  const loadFeed = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      let followingProfileIds = []
      if (filter === 'following' && activeProfile) {
        const { data: followRows, error: followError } = await supabase
          .from('profile_follows')
          .select('following_profile_id')
          .eq('follower_profile_id', activeProfile.id)
        if (followError) throw followError
        followingProfileIds = (followRows ?? []).map((row) => row.following_profile_id)
        if (!followingProfileIds.length) {
          setPosts([])
          return
        }
      }

      let request = supabase
        .from('community_posts')
        .select(`
          id, profile_id, owner_id, body, category, audience, created_at,
          title, neighbourhood,
          author:community_profiles!community_posts_profile_id_fkey(id, owner_id, profile_type, display_name, username, bio, avatar_url, cover_url, visibility, city, suburb, province, interests, skills, metadata),
          post_attachments(id, file_name, mime_type, size_bytes, storage_path, caption),
          post_likes(id, profile_id),
          post_comments(id, parent_id, profile_id, body, moderation_status, rejection_reason, created_at, author:community_profiles!post_comments_profile_id_fkey(id, display_name, username, avatar_url))
        `)
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(40)

      if (category) request = request.eq('category', category)
      if (community.trim()) request = request.ilike('author.city', `%${community.trim()}%`)
      if (filter === 'following') request = request.in('profile_id', followingProfileIds)
      if (viewedProfile) request = request.eq('profile_id', viewedProfile.id)
      const { data, error: feedError } = await request
      if (feedError) throw feedError

      const visiblePosts = (data ?? []).filter((post) => Boolean(post.author))
      const hydratedPosts = await Promise.all(visiblePosts.map(async (post) => {
        const author = await hydrateProfile(post.author)
        const attachments = await Promise.all((post.post_attachments ?? []).map(async (attachment) => {
          const { data: signed, error: signedError } = await supabase.storage
            .from('community-attachments')
            .createSignedUrl(attachment.storage_path, 60 * 60)
          if (signedError) throw signedError
          return { ...attachment, url: signed.signedUrl }
        }))
        const comments = await Promise.all((post.post_comments ?? []).map(async (comment) => ({
          ...comment,
          author: await signedProfileAsset(comment.author?.avatar_url)
            .then((avatar_url) => ({ ...comment.author, avatar_url })),
        })))
        return { ...post, author, attachments, post_comments: comments }
      }))
      setPosts(hydratedPosts)
    } catch (feedError) {
      setError(`Could not load community posts: ${feedError.message}`)
      setPosts([])
    } finally {
      setLoading(false)
    }
  }, [activeProfile, category, community, filter, viewedProfile])

  const loadMySubmissions = useCallback(async () => {
    if (!user) {
      setMySubmissions([])
      return
    }

    const { data, error: submissionError } = await supabase.from('community_posts')
      .select('id, title, body, category, neighbourhood, moderation_status, rejection_reason, created_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10)
    if (submissionError) {
      setError(`Could not load your submission statuses: ${submissionError.message}`)
      return
    }
    setMySubmissions(data ?? [])
  }, [user])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && loadProfiles())
    return () => { active = false }
  }, [loadProfiles])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && loadMySubmissions())
    return () => { active = false }
  }, [loadMySubmissions])

  useEffect(() => {
    let active = true
    if (!activeProfile) {
      return () => { active = false }
    }
    supabase.from('profile_follows')
      .select('following_profile_id')
      .eq('follower_profile_id', activeProfile.id)
      .then(({ data, error: followError }) => {
        if (!active) return
        if (followError) setError(`Could not load followed profiles: ${followError.message}`)
        else setFollowingProfileIds((data ?? []).map((row) => row.following_profile_id))
      })
    return () => { active = false }
  }, [activeProfile])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && loadFeed())
    return () => { active = false }
  }, [loadFeed])

  function openProfileEditor() {
    if (!activeProfile) return
    setProfileForm({
      display_name: activeProfile.display_name ?? '',
      username: activeProfile.username ?? '',
      bio: activeProfile.bio ?? '',
      country: activeProfile.country ?? 'South Africa',
      city: activeProfile.city ?? '',
      municipality: activeProfile.municipality ?? '',
      suburb: activeProfile.suburb ?? '',
      province: activeProfile.province ?? '',
      visibility: activeProfile.visibility ?? 'public',
      interests: (activeProfile.interests ?? []).join(', '),
      skills: (activeProfile.skills ?? []).join(', '),
      contact_preferences: (activeProfile.contact_preferences ?? []).join(', '),
      headline: activeProfile.metadata?.headline ?? '',
      about_me: activeProfile.metadata?.about_me ?? '',
      education: activeProfile.metadata?.education ?? '',
      qualifications: activeProfile.metadata?.qualifications ?? '',
      certificates: activeProfile.metadata?.certificates ?? '',
      work_experience: activeProfile.metadata?.work_experience ?? '',
      projects: activeProfile.metadata?.projects ?? '',
      portfolio_links: activeProfile.metadata?.portfolio_links ?? '',
      availability: activeProfile.metadata?.availability ?? '',
      preferred_work_location: activeProfile.metadata?.preferred_work_location ?? '',
      employment_types: activeProfile.metadata?.employment_types ?? '',
      business_category: activeProfile.metadata?.business_category ?? '',
      opening_hours: activeProfile.metadata?.opening_hours ?? '',
      products_services: activeProfile.metadata?.products_services ?? '',
      business_contact: activeProfile.metadata?.business_contact ?? '',
    })
    setProfileEditor(true)
  }

  useEffect(() => {
    let active = true
    async function loadProfileStats() {
      if (!activeProfile) return
      const [followers, following] = await Promise.all([
        supabase.from('profile_follows').select('id', { count: 'exact', head: true }).eq('following_profile_id', activeProfile.id),
        supabase.from('profile_follows').select('id', { count: 'exact', head: true }).eq('follower_profile_id', activeProfile.id),
      ])
      if (!active) return
      if (followers.error) setError(`Could not load follower count: ${followers.error.message}`)
      else if (following.error) setError(`Could not load following count: ${following.error.message}`)
      else setProfileStats({ followers: followers.count ?? 0, following: following.count ?? 0 })
    }
    loadProfileStats()
    return () => { active = false }
  }, [activeProfile])

  useEffect(() => {
    let active = true
    async function loadPrivateDocuments() {
      if (!profileEditor || activeProfile?.profile_type !== 'professional') {
        setProfileDocuments([])
        return
      }
      const { data, error: documentError } = await supabase.from('profile_documents')
        .select('id, file_name, size_bytes, storage_path, document_type, created_at')
        .eq('profile_id', activeProfile.id)
        .order('created_at', { ascending: false })
      if (!active) return
      if (documentError) {
        setError(`Could not load private profile documents: ${documentError.message}`)
        return
      }
      const signedDocuments = await Promise.all((data ?? []).map(async (document) => {
        const { data: signed, error: signedError } = await supabase.storage
          .from('community-private-documents')
          .createSignedUrl(document.storage_path, 60 * 60)
        if (signedError) throw signedError
        return { ...document, url: signed.signedUrl }
      }))
      if (active) setProfileDocuments(signedDocuments)
    }
    loadPrivateDocuments().catch((documentError) => {
      if (active) setError(`Could not create a private document link: ${documentError.message}`)
    })
    return () => { active = false }
  }, [activeProfile, profileEditor])

  function addFiles(fileList) {
    const chosen = Array.from(fileList ?? [])
    if (!chosen.length) return
    const valid = chosen.filter((file) => {
      if (!allowedTypes.has(file.type)) {
        setError(`${file.name}: this file type is not supported.`)
        return false
      }
      if (file.size === 0 || file.size > maxFileSize) {
        setError(`${file.name}: files must be smaller than 50 MB.`)
        return false
      }
      return true
    })
    const remainingSlots = Math.max(0, 5 - files.length)
    if (valid.length > remainingSlots) setError('You can attach up to five files to a post.')
    const additions = valid.slice(0, remainingSlots)
    setSubmissionComplete(false)
    setFiles([...files, ...additions])
    setFileCaptions((current) => [...current, ...additions.map(() => '')])
    setSharingConfirmed(false)
  }

  async function createPost(event) {
    event.preventDefault()
    if (!activeProfile || (!body.trim() && files.length === 0)) return
    if (files.length && !sharingConfirmed) {
      setError('Confirm that the selected audience is allowed to view your attachments.')
      return
    }
    setBusy(true)
    setError('')
    const postId = crypto.randomUUID()
    const uploadedPaths = []
    try {
      const { error: postError } = await supabase.from('community_posts').insert({
        id: postId,
        profile_id: activeProfile.id,
        owner_id: user.id,
        title: postTitle.trim(),
        neighbourhood: postNeighbourhood.trim() || activeProfile.suburb || activeProfile.city || '',
        body: body.trim(),
        category: postCategory,
        audience,
        status: 'pending',
        moderation_status: 'pending',
      })
      if (postError) throw postError

      const attachmentRows = []
      for (const [index, file] of files.entries()) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const path = `${user.id}/${postId}/${index}-${crypto.randomUUID()}-${safeName}`
        const { error: uploadError } = await supabase.storage
          .from('community-attachments')
          .upload(path, file, { contentType: file.type, upsert: false })
        if (uploadError) throw uploadError
        uploadedPaths.push(path)
        attachmentRows.push({
          post_id: postId,
          owner_id: user.id,
          storage_path: path,
          file_name: file.name,
          mime_type: file.type,
          size_bytes: file.size,
          caption: fileCaptions[index]?.trim() ?? '',
        })
      }
      if (attachmentRows.length) {
        const { error: attachmentError } = await supabase.from('post_attachments').insert(attachmentRows)
        if (attachmentError) throw attachmentError
      }
      setSubmissionComplete(true)
      setPostTitle('')
      setBody('')
      setFiles([])
      setFileCaptions([])
      setSharingConfirmed(false)
      await Promise.all([loadFeed(), loadMySubmissions()])
    } catch (postError) {
      const cleanupMessages = []
      if (uploadedPaths.length) {
        const { error: cleanupError } = await supabase.storage.from('community-attachments').remove(uploadedPaths)
        if (cleanupError) cleanupMessages.push(`Temporary files could not be removed: ${cleanupError.message}`)
      }
      const { error: deleteError } = await supabase.from('community_posts').delete().eq('id', postId).eq('owner_id', user.id)
      if (deleteError) cleanupMessages.push(`The incomplete draft could not be removed: ${deleteError.message}`)
      setError(`Your post could not be submitted: ${postError.message}${cleanupMessages.length ? ` ${cleanupMessages.join(' ')}` : ''}`)
    } finally {
      setBusy(false)
    }
  }

  async function toggleLike(post) {
    if (!activeProfile) return
    const existing = (post.post_likes ?? []).find((like) => like.profile_id === activeProfile.id)
    const result = existing
      ? await supabase.from('post_likes').delete().eq('id', existing.id)
      : await supabase.from('post_likes').insert({ post_id: post.id, profile_id: activeProfile.id, owner_id: user.id })
    if (result.error) setError(`Could not update your like: ${result.error.message}`)
    else loadFeed()
  }

  async function addComment(post, parentId = null) {
    if (!activeProfile) return
    const key = `${post.id}:${parentId ?? 'root'}`
    const text = commentDrafts[key]?.trim()
    if (!text) return
    const { error: commentError } = await supabase.from('post_comments').insert({
      post_id: post.id,
      parent_id: parentId,
      profile_id: activeProfile.id,
      owner_id: user.id,
      body: text,
    })
    if (commentError) setError(`Could not add your comment: ${commentError.message}`)
    else {
      setCommentDrafts((current) => ({ ...current, [key]: '' }))
      setReplyTo('')
      onNotice('Your comment has been submitted and is waiting for administrator approval.')
      loadFeed()
    }
  }

  async function toggleSave(post) {
    if (!activeProfile) return
    const { data, error: checkError } = await supabase.from('saved_posts')
      .select('post_id')
      .eq('post_id', post.id)
      .eq('profile_id', activeProfile.id)
      .maybeSingle()
    if (checkError) {
      setError(`Could not check saved posts: ${checkError.message}`)
      return
    }
    const result = data
      ? await supabase.from('saved_posts').delete().eq('post_id', post.id).eq('profile_id', activeProfile.id)
      : await supabase.from('saved_posts').insert({ post_id: post.id, profile_id: activeProfile.id, owner_id: user.id })
    if (result.error) setError(`Could not update saved posts: ${result.error.message}`)
    else onNotice(data ? 'Post removed from your saved posts.' : 'Post saved for later.')
  }

  async function sharePost(post) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/#post-${post.id}`)
      onNotice('Post link copied to your clipboard.')
    } catch (shareError) {
      setError(`Could not copy the post link: ${shareError.message}`)
    }
  }

  async function reportPost(post) {
    const { error: reportError } = await supabase.from('community_reports').insert({
      reporter_id: user.id,
      post_id: post.id,
      reason: 'Inappropriate or harmful community content',
    })
    if (reportError) setError(`Could not submit your report: ${reportError.message}`)
    else onNotice('Thanks. The post has been sent to community moderation.')
  }

  async function deletePost(post) {
    if (!window.confirm('Delete this post and its attachments? This cannot be undone.')) return
    const paths = (post.attachments ?? []).map((attachment) => attachment.storage_path)
    const { error: deleteError } = await supabase.from('community_posts').delete().eq('id', post.id).eq('owner_id', user.id)
    if (deleteError) {
      setError(`Could not delete your post: ${deleteError.message}`)
      return
    }
    if (paths.length) {
      const { error: storageError } = await supabase.storage.from('community-attachments').remove(paths)
      if (storageError) setError(`Post deleted, but some stored files could not be removed: ${storageError.message}`)
    }
    await Promise.all([loadFeed(), loadMySubmissions()])
  }

  async function editPost(post) {
    const nextBody = window.prompt('Edit your post', post.body)
    if (nextBody === null || nextBody.trim() === post.body) return
    const { error: updateError } = await supabase.from('community_posts')
      .update({ body: nextBody.trim() })
      .eq('id', post.id)
      .eq('owner_id', user.id)
    if (updateError) setError(`Could not update your post: ${updateError.message}`)
    else {
      onNotice('Your edited post is waiting for administrator approval before it appears again.')
      await Promise.all([loadFeed(), loadMySubmissions()])
    }
  }

  async function saveProfile(event) {
    event.preventDefault()
    if (!activeProfile || !profileForm) return
    setBusy(true)
    const { error: saveError } = await supabase.from('community_profiles').update({
      display_name: profileForm.display_name.trim(),
      username: profileForm.username.trim().toLowerCase(),
      bio: profileForm.bio.trim(),
      country: profileForm.country.trim(),
      city: profileForm.city.trim(),
      municipality: profileForm.municipality.trim(),
      suburb: profileForm.suburb.trim(),
      province: profileForm.province.trim(),
      visibility: profileForm.visibility,
      interests: splitList(profileForm.interests),
      skills: splitList(profileForm.skills),
      contact_preferences: splitList(profileForm.contact_preferences),
      metadata: {
        ...activeProfile.metadata,
        headline: profileForm.headline.trim(),
        about_me: profileForm.about_me.trim(),
        education: profileForm.education.trim(),
        qualifications: profileForm.qualifications.trim(),
        certificates: profileForm.certificates.trim(),
        work_experience: profileForm.work_experience.trim(),
        projects: profileForm.projects.trim(),
        portfolio_links: profileForm.portfolio_links.trim(),
        availability: profileForm.availability.trim(),
        preferred_work_location: profileForm.preferred_work_location.trim(),
        employment_types: profileForm.employment_types.trim(),
        business_category: profileForm.business_category.trim(),
        opening_hours: profileForm.opening_hours.trim(),
        products_services: profileForm.products_services.trim(),
        business_contact: profileForm.business_contact.trim(),
      },
    }).eq('id', activeProfile.id)
    setBusy(false)
    if (saveError) {
      setError(`Could not save your profile: ${saveError.message}`)
      return
    }
    setProfileEditor(false)
    await loadProfiles()
  }

  async function uploadPrivateCv(file) {
    if (!activeProfile || !file) return
    if (file.type !== 'application/pdf' || file.size === 0 || file.size > 15 * 1024 * 1024) {
      setError('Choose a PDF CV smaller than 15 MB.')
      return
    }
    setUploading('cv')
    setError('')
    const path = `${user.id}/${activeProfile.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const { error: uploadError } = await supabase.storage.from('community-private-documents')
      .upload(path, file, { contentType: 'application/pdf', upsert: false })
    if (uploadError) {
      setError(`Could not upload your private CV: ${uploadError.message}`)
      setUploading('')
      return
    }
    const { data, error: documentError } = await supabase.from('profile_documents').insert({
      profile_id: activeProfile.id,
      owner_id: user.id,
      storage_path: path,
      file_name: file.name,
      size_bytes: file.size,
      document_type: 'cv',
    }).select('id, file_name, size_bytes, storage_path, document_type, created_at').single()
    if (documentError) {
      const { error: cleanupError } = await supabase.storage.from('community-private-documents').remove([path])
      setError(cleanupError
        ? `Could not save your CV record: ${documentError.message}. The uploaded file could not be removed: ${cleanupError.message}`
        : `Could not save your CV record: ${documentError.message}`)
      setUploading('')
      return
    }
    const { data: signed, error: signedError } = await supabase.storage.from('community-private-documents')
      .createSignedUrl(data.storage_path, 60 * 60)
    if (signedError) setError(`CV uploaded, but a private preview link could not be created: ${signedError.message}`)
    else setProfileDocuments((current) => [{ ...data, url: signed.signedUrl }, ...current])
    setUploading('')
  }

  async function deletePrivateDocument(document) {
    const { error: deleteError } = await supabase.from('profile_documents').delete().eq('id', document.id)
    if (deleteError) {
      setError(`Could not remove your private document: ${deleteError.message}`)
      return
    }
    const { error: storageError } = await supabase.storage.from('community-private-documents').remove([document.storage_path])
    if (storageError) setError(`Document record removed, but the file could not be deleted: ${storageError.message}`)
    setProfileDocuments((current) => current.filter((item) => item.id !== document.id))
  }

  async function uploadProfileImage(file, field) {
    if (!activeProfile || !file) return
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      setError('Choose a JPG, PNG or WebP image smaller than 10 MB.')
      return
    }
    setUploading(field)
    setError('')
    const path = `${user.id}/${activeProfile.id}/${field}-${crypto.randomUUID()}`
    const { error: uploadError } = await supabase.storage.from('community-profile-media')
      .upload(path, file, { contentType: file.type, upsert: false })
    if (uploadError) {
      setError(`Could not upload your image: ${uploadError.message}`)
      setUploading('')
      return
    }
    const { error: saveError } = await supabase.from('community_profiles')
      .update({ [field]: path })
      .eq('id', activeProfile.id)
    if (saveError) {
      const { error: cleanupError } = await supabase.storage.from('community-profile-media').remove([path])
      setError(cleanupError
        ? `Image uploaded, but profile could not be updated: ${saveError.message}. The new file could not be removed: ${cleanupError.message}`
        : `Image uploaded, but profile could not be updated: ${saveError.message}`)
    } else {
      const previousPath = field === 'avatar_url' ? activeProfile.avatar_storage_path : activeProfile.cover_storage_path
      await loadProfiles()
      if (previousPath) {
        const { error: removeError } = await supabase.storage.from('community-profile-media').remove([previousPath])
        if (removeError) setError(`Image updated, but the previous file could not be deleted: ${removeError.message}`)
      }
    }
    setUploading('')
  }

  async function createProfile(event) {
    event.preventDefault()
    if (!newProfileType) return
    const displayName = window.prompt(`What should your ${newProfileType} profile be called?`)
    if (!displayName?.trim()) return
    const usernameBase = displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const { data, error: createError } = await supabase.from('community_profiles').insert({
      owner_id: user.id,
      profile_type: newProfileType,
      display_name: displayName.trim(),
      username: `${usernameBase}-${crypto.randomUUID().slice(0, 6)}`,
      visibility: 'public',
    }).select().single()
    if (createError) {
      setError(`Could not create your profile: ${createError.message}`)
      return
    }
    setProfiles((current) => [...current, data])
    setActiveProfileId(data.id)
    setNewProfileType('')
  }

  async function toggleFollow(profile) {
    if (!activeProfile) return
    const { data, error: lookupError } = await supabase.from('profile_follows')
      .select('id')
      .eq('follower_profile_id', activeProfile.id)
      .eq('following_profile_id', profile.id)
      .maybeSingle()
    if (lookupError) {
      setError(`Could not check follow status: ${lookupError.message}`)
      return
    }
    const result = data
      ? await supabase.from('profile_follows').delete().eq('id', data.id)
      : await supabase.from('profile_follows').insert({
        follower_profile_id: activeProfile.id,
        following_profile_id: profile.id,
        owner_id: user.id,
      })
    if (result.error) setError(`Could not update your follow: ${result.error.message}`)
    else {
      setFollowingProfileIds((current) => data
        ? current.filter((id) => id !== profile.id)
        : [...current, profile.id])
      loadFeed()
    }
  }

  async function blockProfile(profile) {
    if (!activeProfile) return
    const { error: blockError } = await supabase.from('profile_blocks').insert({
      blocker_profile_id: activeProfile.id,
      blocked_profile_id: profile.id,
      owner_id: user.id,
    })
    if (blockError) setError(`Could not block this profile: ${blockError.message}`)
    else {
      setViewedProfile(null)
      onNotice('This profile has been blocked.')
      loadFeed()
    }
  }

  const isFollowing = (profile) => Boolean(profile && followingProfileIds.includes(profile.id))

  return (
    <section className="community-section" id="community-feed" aria-labelledby="community-title">
      <div className="community-heading">
        <div>
          <span className="community-eyebrow">YOUR PEOPLE, YOUR PLACE</span>
          <h2 id="community-title">Community feed</h2>
          <p>Share what’s happening, meet local people and support the businesses around you.</p>
        </div>
        {user && profiles.length > 0 && (
          <div className="profile-switcher">
            <label htmlFor="active-profile">Posting as</label>
            <select id="active-profile" value={activeProfileId} onChange={(event) => setActiveProfileId(event.target.value)}>
              {profiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.display_name} · {profileTypes.find((type) => type.value === profile.profile_type)?.label}</option>)}
            </select>
            <button type="button" className="community-link-button" onClick={openProfileEditor}>Edit profile</button>
          </div>
        )}
      </div>

      {!user && (
        <div className="community-empty">
          <h3>Join the conversation</h3>
          <p>Sign in or create an account to build your profile and share with your community.</p>
          <button type="button" className="button button-primary" onClick={() => onSignIn('signup')}>Join KasiConnect</button>
        </div>
      )}
      {user && profiles.length === 0 && (
        <div className="community-empty">
          <h3>Set up your community profile</h3>
          <p>Your personal profile is created automatically when the community database migration is applied.</p>
        </div>
      )}
      {(!user || profiles.length > 0) && (
        <div className="community-layout">
          <div className="community-main-column">
            {user && !viewedProfile && (
              <>
              {submissionComplete && (
                <div className="submission-confirmation" role="status">
                  <strong>Thank you for sharing with KASI Connect!</strong>
                  <p>Your post has been successfully submitted and is awaiting administrator approval.</p>
                  <p>Our team will review your submission before it appears publicly on the community feed.</p>
                  <p>Please be patient. You will be notified once your post has been approved.</p>
                </div>
              )}
              <form className="post-composer" onSubmit={createPost}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => { event.preventDefault(); addFiles(event.dataTransfer.files) }}>
                <div className="composer-intro">
                  {activeProfile.avatar_url
                    ? <img className="community-avatar" src={activeProfile.avatar_url} alt="" />
                    : <span className="community-avatar avatar-fallback">{activeProfile.display_name?.[0]?.toUpperCase() ?? 'K'}</span>}
                  <label htmlFor="community-post-body">What’s happening in your community?</label>
                </div>
                <label className="post-title-field">
                  Post title <span>(optional)</span>
                  <input maxLength="120" value={postTitle} onChange={(event) => { setPostTitle(event.target.value); setSubmissionComplete(false) }} placeholder="Add a short title" />
                </label>
                <label className="post-title-field">
                  Neighbourhood
                  <input required maxLength="100" value={postNeighbourhood || activeProfile.suburb || activeProfile.city} onChange={(event) => setPostNeighbourhood(event.target.value)} placeholder="Where is this happening?" />
                </label>
                <textarea id="community-post-body" rows="3" maxLength="5000" value={body} onChange={(event) => { setBody(event.target.value); setSubmissionComplete(false) }} placeholder="Write something, ask a question or share an update…" />
                {previews.length > 0 && (
                  <div className="attachment-preview-grid">
                    {previews.map(({ file, url }, index) => (
                      <div className="attachment-preview" key={`${file.name}-${index}`}>
                        {url ? <img src={url} alt={`Preview of ${file.name}`} /> : <div className="document-preview"><strong>{file.type === 'application/pdf' ? 'PDF' : file.type.startsWith('video/') ? 'VIDEO' : 'DOC'}</strong><span>{file.name}</span></div>}
                        {file.type.startsWith('image/') && <input aria-label={`Caption for ${file.name}`} maxLength="200" value={fileCaptions[index] ?? ''} onChange={(event) => setFileCaptions((current) => current.map((caption, captionIndex) => captionIndex === index ? event.target.value : caption))} placeholder="Add a caption" />}
                        <button type="button" aria-label={`Remove ${file.name}`} onClick={() => {
                          setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))
                          setFileCaptions((current) => current.filter((_, captionIndex) => captionIndex !== index))
                        }}>×</button>
                      </div>
                    ))}
                  </div>
                )}
                {files.length > 0 && (
                  <label className="attachment-consent">
                    <input type="checkbox" checked={sharingConfirmed} onChange={(event) => setSharingConfirmed(event.target.checked)} />
                    I understand that people in the selected audience can view or download these attachments after approval.
                  </label>
                )}
                <div className="composer-controls">
                  <div className="composer-tools">
                    <label className="attachment-picker">
                      <span aria-hidden="true">＋</span> Add photos or documents
                      <input type="file" accept={attachmentAccept} multiple onChange={(event) => { addFiles(event.target.files); event.target.value = '' }} />
                    </label>
                    <label className="composer-select-label">
                      <span className="sr-only">Post category</span>
                      <select value={postCategory} onChange={(event) => setPostCategory(event.target.value)}>
                        <option value="discussion">Discussion</option>
                        <option value="question">Question</option>
                        <option value="business_update">Business update</option>
                        <option value="announcement">Announcement</option>
                        <option value="recommendation">Recommendation</option>
                        <option value="product">Product</option>
                      </select>
                    </label>
                    <label className="composer-select-label">
                      <span className="sr-only">Post audience</span>
                      <select value={audience} onChange={(event) => setAudience(event.target.value)}>
                        <option value="public">Public</option>
                        <option value="followers">Followers</option>
                        <option value="private">Only me</option>
                      </select>
                    </label>
                  </div>
                  <button className="button button-primary" type="submit" disabled={busy || (!body.trim() && !files.length)}>
                    {busy ? 'Sharing…' : 'Share update'}
                  </button>
                </div>
                <p className="attachment-help">JPG, PNG, WebP, PDF, DOC, DOCX and MP4 · up to 5 files · 50 MB each. Posts and attachments stay private until an administrator approves them.</p>
              </form>
              <section className="submission-status-panel" aria-labelledby="submission-status-title">
                <div className="submission-status-heading">
                  <h3 id="submission-status-title">Your submissions</h3>
                  <button type="button" className="community-link-button" onClick={loadMySubmissions}>Refresh status</button>
                </div>
                {mySubmissions.length === 0
                  ? <p>You have no community post submissions yet.</p>
                  : mySubmissions.map((submission) => (
                    <article className="submission-status-row" key={submission.id}>
                      <div>
                        <strong>{submission.title || submission.body.slice(0, 72) || 'Post with attachments'}</strong>
                        <small>{new Date(submission.created_at).toLocaleString()} · {submission.neighbourhood || 'Neighbourhood not specified'}</small>
                      </div>
                      <span className={`moderation-status moderation-status-${submission.moderation_status}`}>
                        {submission.moderation_status === 'pending' ? 'Pending Approval' : submission.moderation_status === 'approved' ? 'Approved' : 'Rejected'}
                      </span>
                      {submission.rejection_reason && <p className="submission-rejection-reason">{submission.rejection_reason}</p>}
                    </article>
                  ))}
              </section>
              </>
            )}

            {viewedProfile && (
              <div className="viewed-profile-card">
                <button className="community-link-button" type="button" onClick={() => setViewedProfile(null)}>← Back to community</button>
                <div className="profile-cover" style={viewedProfile.cover_url ? { backgroundImage: `url("${viewedProfile.cover_url}")` } : undefined} />
                <div className="viewed-profile-content">
                  {viewedProfile.avatar_url ? <img className="profile-large-avatar" src={viewedProfile.avatar_url} alt="" /> : <span className="profile-large-avatar avatar-fallback">{viewedProfile.display_name?.[0]?.toUpperCase()}</span>}
                  <h3>{viewedProfile.display_name}</h3>
                  <p>@{viewedProfile.username} · {profileTypes.find((type) => type.value === viewedProfile.profile_type)?.label}</p>
                  <p>{viewedProfile.bio || 'This member has not added a bio yet.'}</p>
                  {viewedProfile.metadata?.headline && <p><strong>{viewedProfile.metadata.headline}</strong></p>}
                  {viewedProfile.metadata?.about_me && <p>{viewedProfile.metadata.about_me}</p>}
                  {viewedProfile.metadata?.business_category && <p><strong>Business:</strong> {viewedProfile.metadata.business_category}</p>}
                  {viewedProfile.metadata?.products_services && <p><strong>Products & services:</strong> {viewedProfile.metadata.products_services}</p>}
                  {viewedProfile.metadata?.opening_hours && <p><strong>Opening hours:</strong> {viewedProfile.metadata.opening_hours}</p>}
                  {viewedProfile.metadata?.availability && <p><strong>Availability:</strong> {viewedProfile.metadata.availability}</p>}
                  {viewedProfile.metadata?.preferred_work_location && <p><strong>Preferred work location:</strong> {viewedProfile.metadata.preferred_work_location}</p>}
                  {viewedProfile.metadata?.portfolio_links && <p><strong>Portfolio:</strong> {viewedProfile.metadata.portfolio_links}</p>}
                  <p>{[viewedProfile.suburb, viewedProfile.city, viewedProfile.municipality, viewedProfile.province, viewedProfile.country].filter(Boolean).join(', ')}</p>
                  {viewedProfile.skills?.length > 0 && <p><strong>Skills:</strong> {viewedProfile.skills.join(', ')}</p>}
                  {viewedProfile.interests?.length > 0 && <p><strong>Interests:</strong> {viewedProfile.interests.join(', ')}</p>}
                  {user ? <div className="profile-action-row">
                    <button className="button button-primary" type="button" onClick={() => toggleFollow(viewedProfile)}>{isFollowing(viewedProfile) ? 'Following' : 'Follow profile'}</button>
                    <button className="community-link-button" type="button" onClick={() => blockProfile(viewedProfile)}>Block</button>
                    <button className="community-link-button" type="button" onClick={async () => {
                      const { error: reportError } = await supabase.from('community_reports').insert({ reporter_id: user.id, profile_id: viewedProfile.id, reason: 'Reported profile for review' })
                      if (reportError) setError(`Could not submit your report: ${reportError.message}`)
                      else onNotice('Profile report submitted for review.')
                    }}>Report</button>
                  </div> : <button type="button" className="button button-primary" onClick={() => onSignIn('signup')}>Join to connect</button>}
                </div>
              </div>
            )}

            <div className="feed-filters">
              <div className="feed-tabs" role="group" aria-label="Feed filter">
                <button type="button" className={filter === 'recent' ? 'active' : ''} onClick={() => setFilter('recent')}>Recent</button>
                {user && <button type="button" className={filter === 'following' ? 'active' : ''} onClick={() => setFilter('following')}>Following</button>}
              </div>
              <select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="">All categories</option>
                <option value="discussion">Discussions</option>
                <option value="question">Questions</option>
                <option value="business_update">Business updates</option>
                <option value="announcement">Announcements</option>
                <option value="recommendation">Recommendations</option>
                <option value="product">Products</option>
              </select>
              <input aria-label="Filter by community or city" placeholder="Filter by city" value={community} onChange={(event) => setCommunity(event.target.value)} />
            </div>

            {error && <p className="community-error" role="alert">{error}</p>}
            {loading ? <div className="community-empty"><p>Loading community posts…</p></div> : null}
            {!loading && posts.length === 0 && (
              <div className="community-empty">
                <h3>{viewedProfile ? 'No public posts yet' : filter === 'following' ? 'Your feed is waiting for new connections' : 'Be the first to share something'}</h3>
                <p>{filter === 'following' ? 'Follow a profile to see their public updates here.' : 'Share an update, photo, question or useful document with your community.'}</p>
              </div>
            )}
            {posts.map((post) => {
              const comments = post.post_comments ?? []
              const rootComments = comments.filter((comment) => !comment.parent_id)
              const liked = post.post_likes?.some((like) => like.profile_id === activeProfile?.id)
              return (
                <article className="community-post" id={`post-${post.id}`} key={post.id}>
                  <div className="post-author-row">
                    <button type="button" className="post-author" onClick={() => setViewedProfile(post.author)}>
                      {post.author.avatar_url ? <img className="community-avatar" src={post.author.avatar_url} alt="" /> : <span className="community-avatar avatar-fallback">{post.author.display_name?.[0]?.toUpperCase() ?? 'K'}</span>}
                      <span><strong>{post.author.display_name}</strong><small>@{post.author.username} · {new Date(post.created_at).toLocaleString()}</small></span>
                    </button>
                    <span className="post-category-tag">{post.category.replace('_', ' ')}</span>
                  </div>
                  {post.title && <h3 className="community-post-title">{post.title}</h3>}
                  {post.neighbourhood && <p className="community-post-neighbourhood">{post.neighbourhood}</p>}
                  {post.body && <p className="post-body">{post.body}</p>}
                  {post.attachments?.length > 0 && (
                    <div className="post-attachments">
                      {post.attachments.map((attachment) => attachment.mime_type.startsWith('image/')
                        ? <a href={attachment.url} target="_blank" rel="noreferrer" key={attachment.id}><img src={attachment.url} alt={attachment.caption || attachment.file_name} loading="lazy" />{attachment.caption && <small>{attachment.caption}</small>}</a>
                        : attachment.mime_type.startsWith('video/')
                          ? <video key={attachment.id} controls preload="metadata" src={attachment.url}>{attachment.file_name}</video>
                          : <a className="document-card" href={attachment.url} target="_blank" rel="noreferrer" key={attachment.id}><strong>{attachment.mime_type === 'application/pdf' ? 'PDF document' : 'Document'}</strong><span>{attachment.file_name}</span><small>{formatSize(attachment.size_bytes)} · Open / download</small></a>)}
                    </div>
                  )}
                  <div className="post-actions">
                    {user && <button type="button" className={liked ? 'selected' : ''} onClick={() => toggleLike(post)}>{liked ? '♥ Liked' : '♡ Like'} · {post.post_likes?.length ?? 0}</button>}
                    <button type="button" onClick={() => user ? setReplyTo(replyTo === post.id ? '' : post.id) : onSignIn('signup')}>Comment · {comments.length}</button>
                    <button type="button" onClick={() => sharePost(post)}>Share</button>
                    {user && <button type="button" onClick={() => toggleSave(post)}>Save</button>}
                    {post.owner_id === user?.id
                      ? <><button type="button" onClick={() => editPost(post)}>Edit</button><button type="button" onClick={() => deletePost(post)}>Delete</button></>
                      : user && <button type="button" onClick={() => reportPost(post)}>Report</button>}
                  </div>
                  {rootComments.length > 0 && (
                    <div className="comment-list">
                      {rootComments.map((comment) => (
                        <div className="comment-item" key={comment.id}>
                          <strong>{comment.author?.display_name ?? 'Community member'}</strong><span>{comment.body}</span>
                          {comment.moderation_status !== 'approved' && <span className={`moderation-status moderation-status-${comment.moderation_status}`}>{comment.moderation_status === 'pending' ? 'Pending Approval' : 'Rejected'}</span>}
                          {comment.rejection_reason && <small className="submission-rejection-reason">{comment.rejection_reason}</small>}
                          {comments.filter((reply) => reply.parent_id === comment.id).map((reply) => <div className="comment-reply" key={reply.id}><strong>{reply.author?.display_name ?? 'Community member'}</strong> {reply.body} {reply.moderation_status !== 'approved' && <span className={`moderation-status moderation-status-${reply.moderation_status}`}>{reply.moderation_status === 'pending' ? 'Pending Approval' : 'Rejected'}</span>}</div>)}
                          {user && <button type="button" className="community-link-button" onClick={() => setReplyTo(replyTo === comment.id ? '' : comment.id)}>Reply</button>}
                          {replyTo === comment.id && (
                            <form className="comment-form" onSubmit={(event) => { event.preventDefault(); addComment(post, comment.id) }}>
                              <input aria-label={`Reply to ${comment.author?.display_name ?? 'comment'}`} value={commentDrafts[`${post.id}:${comment.id}`] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [`${post.id}:${comment.id}`]: event.target.value }))} placeholder="Write a reply…" />
                              <button type="submit">Reply</button>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {replyTo === post.id && user && (
                    <form className="comment-form" onSubmit={(event) => { event.preventDefault(); addComment(post) }}>
                      <input aria-label="Write a comment" value={commentDrafts[`${post.id}:root`] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [`${post.id}:root`]: event.target.value }))} placeholder="Write a comment…" />
                      <button type="submit">Comment</button>
                    </form>
                  )}
                </article>
              )
            })}
          </div>

          <aside className="community-sidebar">
            {activeProfile && (
              <div className="sidebar-profile-card">
                <div className="profile-cover" style={activeProfile.cover_url ? { backgroundImage: `url("${activeProfile.cover_url}")` } : undefined} />
                <div className="sidebar-profile-content">
                  {activeProfile.avatar_url ? <img className="profile-large-avatar" src={activeProfile.avatar_url} alt="" /> : <span className="profile-large-avatar avatar-fallback">{activeProfile.display_name?.[0]?.toUpperCase()}</span>}
                  <h3>{activeProfile.display_name}</h3>
                  <p>@{activeProfile.username}</p>
                  <p>{activeProfile.bio || 'Add a short bio to tell your community about yourself.'}</p>
                  <p>{[activeProfile.suburb, activeProfile.city].filter(Boolean).join(', ') || 'Add your community'}</p>
                  <p className="profile-counts">{profileStats.followers} followers · {profileStats.following} following</p>
                  <p>Joined {new Date(activeProfile.created_at).toLocaleDateString()}</p>
                  <label className="profile-image-upload">
                    {uploading === 'avatar_url' ? 'Uploading profile photo…' : 'Change profile photo'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(uploading)} onChange={(event) => uploadProfileImage(event.target.files?.[0], 'avatar_url')} />
                  </label>
                  <label className="profile-image-upload">
                    {uploading === 'cover_url' ? 'Uploading cover photo…' : 'Change cover photo'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={Boolean(uploading)} onChange={(event) => uploadProfileImage(event.target.files?.[0], 'cover_url')} />
                  </label>
                </div>
              </div>
            )}
            {user && activeProfile && <div className="sidebar-extra-card">
              <h3>Your profiles</h3>
              <p>One account, different ways to take part.</p>
              <form onSubmit={createProfile} className="additional-profile-form">
                <select aria-label="Choose another profile type" value={newProfileType} onChange={(event) => setNewProfileType(event.target.value)}>
                  <option value="">Add another profile…</option>
                  {profileTypes.filter((type) => type.value !== 'personal' && !profiles.some((profile) => profile.profile_type === type.value)).map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                </select>
                <button type="submit" disabled={!newProfileType}>Create</button>
              </form>
              <button type="button" className="community-link-button" onClick={openProfileEditor}>Edit profile details</button>
            </div>}
            {activeProfile?.profile_type === 'business' && (
              <BusinessVerificationRequest key={activeProfile.id} profile={activeProfile} userId={user.id} />
            )}
            <CommunityAnnouncements user={user} isAdmin={adminAuthorization.status === 'authorized'} />
            {user && (
              <div className="sidebar-extra-card">
                <h3>Notifications</h3>
                <NotificationSummary userId={user.id} />
              </div>
            )}
            {user?.app_metadata?.role === 'admin' && adminAuthorization.status === 'error' && (
              <p className="notification-error" role="alert">Could not verify administrator access: {adminAuthorization.error}</p>
            )}
            {adminAuthorization.status === 'authorized' && <AdminModeration />}
          </aside>
        </div>
      )}

      {profileEditor && activeProfile && profileForm && (
        <div className="community-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileEditor(false) }}>
          <form className="community-modal" onSubmit={saveProfile}>
            <button type="button" className="community-modal-close" aria-label="Close profile editor" onClick={() => setProfileEditor(false)}>×</button>
            <span className="community-eyebrow">YOUR COMMUNITY PROFILE</span>
            <h3>Edit {activeProfile.profile_type} profile</h3>
            <label>Full name / profile name<input required maxLength="100" value={profileForm.display_name} onChange={(event) => setProfileForm({ ...profileForm, display_name: event.target.value })} /></label>
            <label>Username<input required pattern="[a-zA-Z0-9_-]+" maxLength="40" value={profileForm.username} onChange={(event) => setProfileForm({ ...profileForm, username: event.target.value })} /></label>
            <label>Biography<textarea maxLength="500" rows="3" value={profileForm.bio} onChange={(event) => setProfileForm({ ...profileForm, bio: event.target.value })} /></label>
            <div className="profile-form-grid">
              <label>Country<input maxLength="80" value={profileForm.country} onChange={(event) => setProfileForm({ ...profileForm, country: event.target.value })} /></label>
              <label>Province<input maxLength="80" value={profileForm.province} onChange={(event) => setProfileForm({ ...profileForm, province: event.target.value })} /></label>
              <label>Municipality<input maxLength="100" value={profileForm.municipality} onChange={(event) => setProfileForm({ ...profileForm, municipality: event.target.value })} /></label>
              <label>City / township<input maxLength="80" value={profileForm.city} onChange={(event) => setProfileForm({ ...profileForm, city: event.target.value })} /></label>
              <label>Suburb / neighbourhood<input maxLength="80" value={profileForm.suburb} onChange={(event) => setProfileForm({ ...profileForm, suburb: event.target.value })} /></label>
              <label>Profile visibility<select value={profileForm.visibility} onChange={(event) => setProfileForm({ ...profileForm, visibility: event.target.value })}><option value="public">Public</option><option value="employers">Employers / signed-in members</option><option value="private">Private</option></select></label>
            </div>
            <label>Interests <small>(comma separated)</small><input value={profileForm.interests} onChange={(event) => setProfileForm({ ...profileForm, interests: event.target.value })} /></label>
            <label>Skills <small>(comma separated)</small><input value={profileForm.skills} onChange={(event) => setProfileForm({ ...profileForm, skills: event.target.value })} /></label>
            <label>Contact preferences <small>(comma separated; avoid private phone/address details)</small><input value={profileForm.contact_preferences} onChange={(event) => setProfileForm({ ...profileForm, contact_preferences: event.target.value })} placeholder="In-app messages, email on request" /></label>
            {activeProfile.profile_type === 'professional' && (
              <div className="profile-extra-fields">
                <h4>Professional portfolio</h4>
                <p className="profile-privacy-note">Your CV stays in protected private storage and is visible only to you. Profile visibility controls the professional details below.</p>
                <label>Professional headline<input value={profileForm.headline} onChange={(event) => setProfileForm({ ...profileForm, headline: event.target.value })} placeholder="e.g. Junior electrician seeking an apprenticeship" /></label>
                <label>About me<textarea rows="3" value={profileForm.about_me} onChange={(event) => setProfileForm({ ...profileForm, about_me: event.target.value })} /></label>
                <label>Education<textarea rows="2" value={profileForm.education} onChange={(event) => setProfileForm({ ...profileForm, education: event.target.value })} /></label>
                <label>Qualifications & certificates<textarea rows="2" value={profileForm.qualifications} onChange={(event) => setProfileForm({ ...profileForm, qualifications: event.target.value })} /></label>
                <label>Work experience<textarea rows="3" value={profileForm.work_experience} onChange={(event) => setProfileForm({ ...profileForm, work_experience: event.target.value })} /></label>
                <label>Projects<textarea rows="2" value={profileForm.projects} onChange={(event) => setProfileForm({ ...profileForm, projects: event.target.value })} /></label>
                <label>Portfolio / GitHub / website links<input value={profileForm.portfolio_links} onChange={(event) => setProfileForm({ ...profileForm, portfolio_links: event.target.value })} /></label>
                <div className="profile-form-grid">
                  <label>Employment availability<input value={profileForm.availability} onChange={(event) => setProfileForm({ ...profileForm, availability: event.target.value })} placeholder="Available immediately" /></label>
                  <label>Preferred work location<input value={profileForm.preferred_work_location} onChange={(event) => setProfileForm({ ...profileForm, preferred_work_location: event.target.value })} /></label>
                </div>
                <label>Employment type preferences<input value={profileForm.employment_types} onChange={(event) => setProfileForm({ ...profileForm, employment_types: event.target.value })} placeholder="Full-time, contract, internship" /></label>
                <label className="private-cv-picker">
                  {uploading === 'cv' ? 'Uploading private CV…' : 'Upload CV (PDF, max 15 MB)'}
                  <input type="file" accept="application/pdf,.pdf" disabled={Boolean(uploading)} onChange={(event) => { uploadPrivateCv(event.target.files?.[0]); event.target.value = '' }} />
                </label>
                {profileDocuments.map((document) => (
                  <div className="private-document-row" key={document.id}>
                    <a href={document.url} target="_blank" rel="noreferrer">{document.file_name} · {formatSize(document.size_bytes)}</a>
                    <button type="button" className="community-link-button" onClick={() => deletePrivateDocument(document)}>Remove</button>
                  </div>
                ))}
              </div>
            )}
            {activeProfile.profile_type === 'business' && (
              <div className="profile-extra-fields">
                <h4>Business portfolio</h4>
                <label>Category<input value={profileForm.business_category} onChange={(event) => setProfileForm({ ...profileForm, business_category: event.target.value })} placeholder="Hair, catering, repairs…" /></label>
                <label>Products & services<textarea rows="3" value={profileForm.products_services} onChange={(event) => setProfileForm({ ...profileForm, products_services: event.target.value })} /></label>
                <label>Opening hours<input value={profileForm.opening_hours} onChange={(event) => setProfileForm({ ...profileForm, opening_hours: event.target.value })} /></label>
                <label>Public business contact <small>(optional; displayed on your public profile)</small><input value={profileForm.business_contact} onChange={(event) => setProfileForm({ ...profileForm, business_contact: event.target.value })} /></label>
              </div>
            )}
            {error && <p className="community-error" role="alert">{error}</p>}
            <button className="button button-primary button-wide" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
          </form>
        </div>
      )}
    </section>
  )
}

function AdminModeration() {
  const [reports, setReports] = useState([])
  const [verificationRequests, setVerificationRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadReports = useCallback(async () => {
    setLoading(true)
    const [reportResult, verificationResult] = await Promise.all([
      supabase.from('community_reports')
        .select('id, reason, status, created_at, post_id, profile_id, post:community_posts(id, body, status), reported_profile:community_profiles(id, owner_id, display_name, username, is_suspended)')
        .eq('status', 'open')
        .order('created_at', { ascending: true })
        .limit(50),
      supabase.from('business_verification_requests')
        .select('id, profile_id, status, request_note, created_at, profile:community_profiles(id, display_name, username)')
        .eq('status', 'pending')
        .order('created_at', { ascending: true })
        .limit(50),
    ])
    if (reportResult.error || verificationResult.error) setError(`Could not load moderation queue: ${reportResult.error?.message ?? verificationResult.error?.message}`)
    else {
      setError('')
      setReports(reportResult.data ?? [])
      setVerificationRequests(verificationResult.data ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && loadReports())
    return () => { active = false }
  }, [loadReports])

  async function resolveReport(report, action) {
    if (action === 'remove-post' && report.post_id) {
      const { error: updateError } = await supabase.from('community_posts').update({ status: 'removed' }).eq('id', report.post_id)
      if (updateError) {
        setError(`Could not remove the reported post: ${updateError.message}`)
        return
      }
    }
    if (action === 'suspend-account' && report.reported_profile?.owner_id) {
      const { error: updateError } = await supabase.from('community_profiles')
        .update({ is_suspended: true })
        .eq('owner_id', report.reported_profile.owner_id)
      if (updateError) {
        setError(`Could not suspend this community account: ${updateError.message}`)
        return
      }
    }
    const { error: reportError } = await supabase.from('community_reports')
      .update({ status: action === 'review' ? 'reviewed' : 'actioned' })
      .eq('id', report.id)
    if (reportError) setError(`Action completed, but report status could not be updated: ${reportError.message}`)
    else loadReports()
  }

  async function reviewVerification(request, status) {
    const { error: reviewError } = await supabase.from('business_verification_requests')
      .update({ status, reviewed_by: (await supabase.auth.getUser()).data.user?.id, reviewed_at: new Date().toISOString() })
      .eq('id', request.id)
    if (reviewError) setError(`Could not review business request: ${reviewError.message}`)
    else loadReports()
  }

  return (
    <div className="sidebar-extra-card admin-moderation-card">
      <h3>Community moderation</h3>
      {error && <p className="notification-error" role="alert">{error}</p>}
      {loading ? <p>Loading reports…</p> : reports.length === 0 ? <p>No open reports.</p> : reports.map((report) => (
        <div className="moderation-report" key={report.id}>
          <strong>{report.post_id ? 'Reported post' : 'Reported profile'}</strong>
          <p>{report.post?.body || report.reported_profile?.display_name || report.reason}</p>
          <small>{report.reason} · {new Date(report.created_at).toLocaleDateString()}</small>
          <div className="moderation-actions">
            {report.post_id && <button type="button" onClick={() => resolveReport(report, 'remove-post')}>Remove post</button>}
            {report.profile_id && !report.reported_profile?.is_suspended && <button type="button" onClick={() => resolveReport(report, 'suspend-account')}>Suspend account</button>}
            <button type="button" onClick={() => resolveReport(report, 'review')}>Mark reviewed</button>
          </div>
        </div>
      ))}
      <h4>Business verification</h4>
      {loading ? <p>Loading requests…</p> : verificationRequests.length === 0 ? <p>No pending requests.</p> : verificationRequests.map((request) => (
        <div className="moderation-report" key={request.id}>
          <strong>{request.profile?.display_name || 'Business profile'}</strong>
          <p>{request.request_note || 'No supporting note provided.'}</p>
          <div className="moderation-actions">
            <button type="button" onClick={() => reviewVerification(request, 'approved')}>Approve</button>
            <button type="button" onClick={() => reviewVerification(request, 'rejected')}>Reject</button>
          </div>
        </div>
      ))}
    </div>
  )
}

function BusinessVerificationRequest({ profile, userId }) {
  const [request, setRequest] = useState(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('business_verification_requests')
      .select('id, status, request_note')
      .eq('profile_id', profile.id)
      .maybeSingle()
      .then(({ data, error: requestError }) => {
        if (requestError) setError(`Could not load verification status: ${requestError.message}`)
        else setRequest(data)
      })
  }, [profile.id])

  async function submitRequest(event) {
    event.preventDefault()
    setBusy(true)
    const { data, error: requestError } = await supabase.from('business_verification_requests')
      .insert({ profile_id: profile.id, owner_id: userId, request_note: note.trim() })
      .select('id, status, request_note')
      .single()
    setBusy(false)
    if (requestError) setError(`Could not submit a verification request: ${requestError.message}`)
    else setRequest(data)
  }

  return (
    <div className="sidebar-extra-card">
      <h3>Business verification</h3>
      {error && <p className="notification-error" role="alert">{error}</p>}
      {request ? <p>Request status: <strong>{request.status}</strong></p> : (
        <form className="verification-request-form" onSubmit={submitRequest}>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength="1000" rows="2" placeholder="Optional details to support your request" />
          <button type="submit" className="button button-outline" disabled={busy}>{busy ? 'Sending…' : 'Request verification'}</button>
        </form>
      )}
    </div>
  )
}

function CommunityAnnouncements({ user, isAdmin }) {
  const [announcements, setAnnouncements] = useState([])
  const [form, setForm] = useState({ title: '', body: '', community: '' })
  const [error, setError] = useState('')

  const loadAnnouncements = useCallback(async () => {
    const { data, error: announcementError } = await supabase.from('community_announcements')
      .select('id, title, body, community, is_published, created_at')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(5)
    if (announcementError) setError(`Could not load announcements: ${announcementError.message}`)
    else setAnnouncements(data ?? [])
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => active && loadAnnouncements())
    return () => { active = false }
  }, [loadAnnouncements])

  async function publishAnnouncement(event) {
    event.preventDefault()
    const { error: publishError } = await supabase.from('community_announcements')
      .insert({ ...form, owner_id: user.id, is_published: true })
    if (publishError) setError(`Could not publish announcement: ${publishError.message}`)
    else {
      setForm({ title: '', body: '', community: '' })
      loadAnnouncements()
    }
  }

  async function removeAnnouncement(announcement) {
    const { error: deleteError } = await supabase.from('community_announcements')
      .delete()
      .eq('id', announcement.id)
    if (deleteError) setError(`Could not remove announcement: ${deleteError.message}`)
    else loadAnnouncements()
  }

  return (
    <div className="sidebar-extra-card">
      <h3>Community announcements</h3>
      {error && <p className="notification-error" role="alert">{error}</p>}
      {announcements.length === 0 ? <p>No community announcements yet.</p> : announcements.map((announcement) => (
        <article className="announcement-item" key={announcement.id}>
          <strong>{announcement.title}</strong>
          {announcement.community && <small>{announcement.community}</small>}
          <p>{announcement.body}</p>
          {isAdmin && <button className="community-link-button" type="button" onClick={() => removeAnnouncement(announcement)}>Remove</button>}
        </article>
      ))}
      {isAdmin && (
        <form className="announcement-form" onSubmit={publishAnnouncement}>
          <input required minLength="3" maxLength="120" placeholder="Announcement title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          <textarea required minLength="5" maxLength="2000" rows="3" placeholder="Announcement" value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} />
          <input maxLength="100" placeholder="Community (optional)" value={form.community} onChange={(event) => setForm({ ...form, community: event.target.value })} />
          <button type="submit" className="button button-outline">Publish announcement</button>
        </form>
      )}
    </div>
  )
}

function NotificationSummary({ userId }) {
  const [count, setCount] = useState(null)
  const [notifications, setNotifications] = useState([])
  const [message, setMessage] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  useEffect(() => {
    let active = true
    supabase.from('community_notifications')
      .select('id, event_type, message, created_at', { count: 'exact' })
      .eq('recipient_id', userId)
      .is('read_at', null)
      .order('created_at', { ascending: false })
      .limit(5)
      .then(({ data, error, count: unreadCount }) => {
        if (!active) return
        if (error) setMessage(error.message)
        else {
          setNotifications(data ?? [])
          setCount(unreadCount ?? data?.length ?? 0)
        }
      })
    return () => { active = false }
  }, [refreshKey, userId])

  async function markRead(notification) {
    const { error: updateError } = await supabase.from('community_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notification.id)
      .eq('recipient_id', userId)
    if (updateError) {
      setMessage(updateError.message)
      return
    }
    setNotifications((current) => current.filter((item) => item.id !== notification.id))
    setCount((current) => Math.max(0, (current ?? 1) - 1))
  }

  if (message) return <p className="notification-error">Notifications unavailable: {message}</p>
  return (
    <div className="notification-summary">
      <div className="notification-heading">
        <p>{count === null ? 'Loading notifications…' : count ? `${count} unread notification${count === 1 ? '' : 's'}` : 'You’re all caught up.'}</p>
        <button type="button" className="community-link-button" onClick={() => setRefreshKey((current) => current + 1)}>Refresh</button>
      </div>
      {notifications.map((notification) => (
        <div className="notification-item" key={notification.id}>
          <span>{notification.message || notification.event_type.replace(/_/g, ' ')}</span>
          <small>{new Date(notification.created_at).toLocaleString()}</small>
          <button type="button" className="community-link-button" onClick={() => markRead(notification)}>Mark read</button>
        </div>
      ))}
    </div>
  )
}

export default CommunityHub
