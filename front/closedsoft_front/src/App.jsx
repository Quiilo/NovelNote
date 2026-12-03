import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'

const API_ROOT = '/api'
const REFRESH_TOKEN_KEY = 'novelnote.refreshToken'
const COVER_COLORS_KEY = 'novelnote.coverColors'
const DEFAULT_COVER_COLOR = '#987342'

let accessToken = null
let refreshInFlight = null

const iconShapes = {
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h6" /></>,
  books: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8M8 10h6" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  plus: <><path d="M12 5v14M5 12h14" /></>,
  arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  back: <><path d="M19 12H5M11 18l-6-6 6-6" /></>,
  search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></>,
  edit: <><path d="m15 5 4 4M4 20l4.4-.9L19 8.5a2.1 2.1 0 0 0-3-3L5.4 16.1 4 20z" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6M6 7l1 14h10l1-14M9 7V4h6v3" /></>,
  eye: <><path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6z" /><circle cx="12" cy="12" r="2.5" /></>,
  eyeOff: <><path d="m3 3 18 18M10.6 6.1A10.7 10.7 0 0 1 12 6c6.2 0 9.5 6 9.5 6a16.8 16.8 0 0 1-3.1 3.8M6.2 6.2C3.9 7.7 2.5 12 2.5 12s3.3 6 9.5 6c1 0 1.9-.2 2.7-.5M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></>,
  chapter: <><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" /></>,
  scene: <><path d="M4 4h16v16H4zM8 8h8M8 12h5M8 16h8" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  close: <><path d="m6 6 12 12M18 6 6 18" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <><path d="m5 12 4 4L19 6" /></>,
  user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
}

function Icon({ name, size = 18, className = '' }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {iconShapes[name] || iconShapes.book}
    </svg>
  )
}

function getStoredRefreshToken() {
  return window.sessionStorage.getItem(REFRESH_TOKEN_KEY)
}

function saveTokens(tokens) {
  accessToken = tokens.accessToken
  window.sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken)
}

function clearTokens() {
  accessToken = null
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY)
}

async function renewSession() {
  if (refreshInFlight) return refreshInFlight

  const refreshToken = getStoredRefreshToken()
  if (!refreshToken) return false

  refreshInFlight = (async () => {
    const response = await fetch(`${API_ROOT}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    })

    if (response.status === 401) {
      clearTokens()
      return false
    }

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new Error(data.error || 'Could not refresh your session.')
    }

    saveTokens(data)
    return true
  })()

  try {
    return await refreshInFlight
  } finally {
    refreshInFlight = null
  }
}

async function apiRequest(path, { method = 'GET', body, authenticated = true, retry = true } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (authenticated && accessToken) headers.Authorization = `Bearer ${accessToken}`

  const response = await fetch(`${API_ROOT}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })

  if (response.status === 401 && authenticated && retry) {
    const renewed = await renewSession()
    if (renewed) return apiRequest(path, { method, body, authenticated, retry: false })
    throw new Error('Your session has expired. Please sign in again.')
  }

  if (response.status === 204) return null

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const detail = data.details?.[0]?.message
    throw new Error(detail || data.error || 'The request could not be completed.')
  }
  return data
}

function loadCoverColors() {
  try {
    return JSON.parse(window.localStorage.getItem(COVER_COLORS_KEY) || '{}')
  } catch {
    return {}
  }
}

function saveCoverColor(bookId, color) {
  const colors = loadCoverColors()
  colors[bookId] = color
  window.localStorage.setItem(COVER_COLORS_KEY, JSON.stringify(colors))
  return colors
}

function formatDate(value) {
  if (!value) return 'Recently'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value))
}

function initials(name = 'Writer') {
  return name
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

function App() {
  const [user, setUser] = useState(null)
  const [dashboard, setDashboard] = useState(null)
  const [booksPage, setBooksPage] = useState({ data: [], pagination: { limit: 9, offset: 0, total: 0 } })
  const [publicBooksPage, setPublicBooksPage] = useState({ data: [], pagination: { limit: 9, offset: 0, total: 0 } })
  const [publicStats, setPublicStats] = useState({ publicBooks: 0, publicChapters: 0, publicScenes: 0, charactersWritten: '0' })
  const [bookDetail, setBookDetail] = useState(null)
  const [selectedChapterId, setSelectedChapterId] = useState(null)
  const [bookReturnView, setBookReturnView] = useState('library')
  const [view, setView] = useState('overview')
  const [authMode, setAuthMode] = useState('login')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [publicSearch, setPublicSearch] = useState('')
  const [sortMode, setSortMode] = useState('recent')
  const [editor, setEditor] = useState(null)
  const [toast, setToast] = useState(null)
  const [formError, setFormError] = useState('')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [coverColors, setCoverColors] = useState(loadCoverColors)
  const accountMenuRef = useRef(null)

  const canWrite = Boolean(user && user.role !== 'READER')
  const activeChapter =
    bookDetail?.chapters?.find((chapter) => chapter.id === selectedChapterId) ||
    bookDetail?.chapters?.[0] ||
    null
  const activeChapterIndex = bookDetail?.chapters?.findIndex((chapter) => chapter.id === activeChapter?.id) ?? -1

  const sortedBooks = useMemo(() => {
    const books = [...booksPage.data]
    if (sortMode === 'title') books.sort((a, b) => a.title.localeCompare(b.title))
    if (sortMode === 'oldest') books.sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt))
    return books
  }, [booksPage.data, sortMode])

  const sortedPublicBooks = useMemo(() => {
    const books = [...publicBooksPage.data]
    if (sortMode === 'title') books.sort((a, b) => a.title.localeCompare(b.title))
    if (sortMode === 'oldest') books.sort((a, b) => new Date(a.updatedAt) - new Date(b.updatedAt))
    if (sortMode === 'recent') books.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    return books
  }, [publicBooksPage.data, sortMode])

  async function loadBooks(queryText = search, offset = 0) {
    const params = new URLSearchParams({ limit: '9', offset: String(offset) })
    if (queryText.trim()) params.set('q', queryText.trim())
    const response = await apiRequest(`/books?${params.toString()}`)
    setBooksPage(response)
    return response
  }

  async function loadPublicBooks(queryText = publicSearch, offset = 0) {
    const params = new URLSearchParams({ limit: '9', offset: String(offset) })
    if (queryText.trim()) params.set('q', queryText.trim())
    const response = await apiRequest(`/books?${params.toString()}`, { authenticated: false })
    setPublicBooksPage(response)
    return response
  }

  async function loadPublicStats() {
    const response = await apiRequest('/public-stats', { authenticated: false })
    setPublicStats(response)
    return response
  }

  async function loadDashboard() {
    const response = await apiRequest('/users/me/dashboard')
    setDashboard(response)
    setUser(response.profile)
    return response
  }

  async function openBook(bookId) {
    setBookReturnView(view === 'book' ? bookReturnView : view)
    setBusy(true)
    try {
      const response = await apiRequest(`/books/${encodeURIComponent(bookId)}`)
      setBookDetail(response)
      setSelectedChapterId(response.chapters?.[0]?.id || null)
      setView('book')
      setMobileMenuOpen(false)
    } catch (error) {
      setToast({ kind: 'error', text: error.message })
    } finally {
      setBusy(false)
    }
  }

  function startReading(chapterId) {
    setSelectedChapterId(chapterId)
    setView('reading')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function moveReadingChapter(offset) {
    const nextChapter = bookDetail?.chapters?.[activeChapterIndex + offset]
    if (!nextChapter) return
    setSelectedChapterId(nextChapter.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function refreshWorkspace(queryText = search, offset = 0) {
    const actions = [loadBooks(queryText, offset), loadPublicStats()]
    if (user) actions.push(loadDashboard())
    await Promise.all(actions)
  }

  async function showPublicLibrary(queryText = publicSearch, offset = 0) {
    setView('public')
    setBookDetail(null)
    setMobileMenuOpen(false)
    try {
      await loadPublicBooks(queryText, offset)
    } catch (error) {
      setToast({ kind: 'error', text: error.message })
    }
  }

  useEffect(() => {
    let active = true

    async function initialize() {
      try {
        const hasRefreshToken = Boolean(getStoredRefreshToken())
        if (hasRefreshToken) {
          const renewed = await renewSession()
          if (renewed && active) {
            const profile = await apiRequest('/users/me')
            setUser(profile)
            const overview = await apiRequest('/users/me/dashboard')
            setDashboard(overview)
            setUser(overview.profile)
          }
        }
        if (active) {
          const [library, stats] = await Promise.all([
            apiRequest('/books?limit=9&offset=0'),
            apiRequest('/public-stats', { authenticated: false }),
          ])
          setBooksPage(library)
          setPublicStats(stats)
        }
      } catch (error) {
        if (active) setToast({ kind: 'error', text: error.message })
      } finally {
        if (active) setLoading(false)
      }
    }

    void initialize()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(null), 4200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!accountMenuOpen) return undefined

    function closeOnOutsideClick(event) {
      if (!accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false)
      }
    }

    function closeOnEscape(event) {
      if (event.key === 'Escape') setAccountMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [accountMenuOpen])

  async function handleAuthSubmit(event) {
    event.preventDefault()
    setFormError('')
    setAuthLoading(true)
    const formData = new FormData(event.currentTarget)
    const payload = {
      email: formData.get('email'),
      password: formData.get('password'),
    }
    if (authMode === 'register') payload.username = formData.get('username')

    try {
      const response = await apiRequest(`/auth/${authMode === 'register' ? 'register' : 'login'}`, {
        method: 'POST',
        body: payload,
        authenticated: false,
        retry: false,
      })
      saveTokens(response)
      setUser(response.user)
      const overview = await apiRequest('/users/me/dashboard')
      setDashboard(overview)
      setUser(overview.profile)
      await loadBooks('', 0)
      setView('overview')
      setPasswordVisible(false)
      setToast({ kind: 'success', text: authMode === 'register' ? 'Your writing space is ready.' : 'Welcome back.' })
    } catch (error) {
      setFormError(error.message)
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleLogout() {
    const refreshToken = getStoredRefreshToken()
    try {
      if (refreshToken) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: { refreshToken },
          authenticated: false,
          retry: false,
        })
      }
      setToast({ kind: 'success', text: 'You have been signed out.' })
    } catch (error) {
      setToast({ kind: 'error', text: `Signed out on this device, but the server could not confirm revocation: ${error.message}` })
    } finally {
      clearTokens()
      setUser(null)
      setDashboard(null)
      setBookDetail(null)
      setView('overview')
      try {
        await loadBooks('', 0)
      } catch {
        setBooksPage({ data: [], pagination: { limit: 9, offset: 0, total: 0 } })
      }
    }
  }

  function startCreate(kind, parentId = null) {
    setFormError('')
    setEditor({ kind, item: null, parentId, deleting: false })
  }

  function startEdit(kind, item, parentId = null) {
    setFormError('')
    setEditor({ kind, item, parentId, deleting: false })
  }

  async function handleEditorSubmit(event) {
    event.preventDefault()
    if (!editor) return

    setFormError('')
    setBusy(true)
    const { kind, item, parentId } = editor

    try {
      if (editor.deleting) {
        const path = kind === 'book'
          ? `/books/${encodeURIComponent(item.id)}`
          : kind === 'chapter'
            ? `/chapters/${encodeURIComponent(item.id)}`
            : `/scenes/${encodeURIComponent(item.id)}`
        await apiRequest(path, { method: 'DELETE' })
        setEditor(null)
        setToast({ kind: 'success', text: `${kind[0].toUpperCase()}${kind.slice(1)} deleted.` })

        if (kind === 'book') {
          setBookDetail(null)
          setView('library')
          await refreshWorkspace(search, booksPage.pagination.offset)
        } else {
          if (kind === 'chapter' && activeChapter?.id === item.id) setSelectedChapterId(null)
          const currentBookId = kind === 'chapter' ? item.bookId : bookDetail?.id
          const updatedBook = await apiRequest(`/books/${encodeURIComponent(currentBookId)}`)
          setBookDetail(updatedBook)
          if (kind === 'chapter' && !updatedBook.chapters.some((chapter) => chapter.id === selectedChapterId)) {
            setSelectedChapterId(updatedBook.chapters[0]?.id || null)
          }
          await refreshWorkspace(search, booksPage.pagination.offset)
        }
        return
      }

      const form = new FormData(event.currentTarget)
      let payload
      if (kind === 'book') {
        payload = {
          title: form.get('title'),
          author: form.get('author'),
          description: form.get('description') || null,
          isPublic: form.get('isPublic') === 'on',
        }
      } else if (kind === 'chapter') {
        payload = { title: form.get('title'), summary: form.get('summary') || null }
      } else {
        payload = { title: form.get('title'), content: form.get('content') }
      }

      const path = kind === 'book'
        ? item
          ? `/books/${encodeURIComponent(item.id)}`
          : '/books'
        : kind === 'chapter'
          ? item
            ? `/chapters/${encodeURIComponent(item.id)}`
            : `/books/${encodeURIComponent(parentId)}/chapters`
          : item
            ? `/scenes/${encodeURIComponent(item.id)}`
            : `/chapters/${encodeURIComponent(parentId)}/scenes`
      const response = await apiRequest(path, {
        method: item ? 'PATCH' : 'POST',
        body: payload,
      })

      const savedBookId = kind === 'book' ? response.id : kind === 'chapter' ? parentId : parentId
      const color = form.get('accentColor')
      if (kind === 'book' && color) setCoverColors(saveCoverColor(response.id, color))

      setEditor(null)
      setToast({ kind: 'success', text: `${kind[0].toUpperCase()}${kind.slice(1)} ${item ? 'updated' : 'created'}.` })

      if (kind === 'book') {
        await refreshWorkspace(search, booksPage.pagination.offset)
        if (!item) await openBook(response.id)
        else await openBook(savedBookId)
      } else {
        const updatedBook = await apiRequest(`/books/${encodeURIComponent(savedBookId)}`)
        setBookDetail(updatedBook)
        if (kind === 'chapter' && !item) setSelectedChapterId(response.id)
        if (kind === 'scene' && !item) setSelectedChapterId(parentId)
        await refreshWorkspace(search, booksPage.pagination.offset)
      }
    } catch (error) {
      setFormError(error.message)
    } finally {
      setBusy(false)
    }
  }

  function changeView(nextView) {
    setView(nextView)
    setBookDetail(null)
    setMobileMenuOpen(false)
  }

  const pageTitle = view === 'library'
    ? 'Your library'
    : view === 'public'
      ? 'Public library'
      : view === 'profile'
        ? 'Your profile'
        : view === 'book'
          ? 'Book workspace'
          : view === 'reading'
            ? 'Now reading'
          : 'Overview'
  const backLabel = bookReturnView === 'public'
    ? 'Back to public books'
    : bookReturnView === 'overview'
      ? 'Back to overview'
      : bookReturnView === 'profile'
        ? 'Back to profile'
        : 'Back to library'

  if (loading) {
    return (
      <div className="boot-screen">
        <div className="brand-mark"><Icon name="book" size={22} /></div>
        <span className="loading-spinner" />
        <p>Opening your writing desk…</p>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="auth-page">
        <header className="auth-topbar">
          <a className="brand" href="/" onClick={(event) => event.preventDefault()}>
            <span className="brand-mark"><Icon name="book" size={21} /></span>
            <span>novelnote<span className="brand-period">.</span></span>
          </a>
          <span className="auth-top-note">A quiet place for big stories</span>
        </header>
        <main className="auth-layout">
          <section className="auth-intro">
            <div className="eyebrow"><span className="eyebrow-dot" /> YOUR NEXT CHAPTER STARTS HERE</div>
            <h1>Make room for<br /><em>your story.</em></h1>
            <p className="auth-lede">A thoughtful writing space to bring your books, chapters, and scenes together.</p>
            <img className="auth-illustration" src="/story-illustration.svg" alt="An open book surrounded by leaves and little stars" />
            <div className="auth-note">Your ideas, gathered in one lovely place.</div>
          </section>

          <section className="auth-card" aria-labelledby="auth-heading">
            <div className="auth-card-heading">
              <span className="auth-kicker">{authMode === 'login' ? 'WELCOME BACK' : 'START WRITING'}</span>
              <h2 id="auth-heading">{authMode === 'login' ? 'Sign in to your desk' : 'Create your account'}</h2>
              <p>{authMode === 'login' ? 'Pick up right where your imagination left off.' : 'Set up your space and start shaping a new story.'}</p>
            </div>
            <form className="form-stack" onSubmit={handleAuthSubmit}>
              {authMode === 'register' && (
                <label className="field">
                  <span>Your pen name</span>
                  <input autoComplete="username" name="username" minLength="3" maxLength="32" required placeholder="e.g. MaraWells" />
                </label>
              )}
              <label className="field">
                <span>Email address</span>
                <input autoComplete="email" name="email" type="email" required placeholder="you@example.com" />
              </label>
              <label className="field">
                <span>Password</span>
                <span className="password-input-wrap">
                  <input autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} name="password" type={passwordVisible ? 'text' : 'password'} minLength={authMode === 'register' ? 12 : 1} maxLength="128" required placeholder={authMode === 'register' ? 'At least 12 characters' : 'Your password'} />
                  <button className="password-toggle" type="button" onClick={() => setPasswordVisible(!passwordVisible)} aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible}>
                    <Icon name={passwordVisible ? 'eyeOff' : 'eye'} size={17} />
                  </button>
                </span>
              </label>
              {formError && <p className="form-error" role="alert">{formError}</p>}
              <button className="button button-primary button-wide" type="submit" disabled={authLoading}>
                {authLoading ? <><span className="button-spinner" /> Just a moment…</> : <>{authMode === 'login' ? 'Sign in' : 'Create account'} <Icon name="arrow" size={17} /></>}
              </button>
            </form>
            <p className="auth-switch">
              {authMode === 'login' ? 'New to NovelNote?' : 'Already have a writing desk?'}
              {' '}
              <button type="button" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setPasswordVisible(false); setFormError('') }}>
                {authMode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
          </section>
        </main>
        <footer className="auth-footer"><span>NovelNote</span><span>Made for the stories only you can tell.</span></footer>
        {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); changeView('overview') }}>
          <span className="brand-mark"><Icon name="book" size={21} /></span>
          <span>novelnote<span className="brand-period">.</span></span>
        </a>
        <button
          className="mobile-menu-toggle"
          type="button"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          <Icon name={mobileMenuOpen ? 'close' : 'menu'} size={22} />
        </button>
        <nav className={`main-nav ${mobileMenuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
          <button type="button" className={`nav-link ${view === 'overview' ? 'is-active' : ''}`} onClick={() => changeView('overview')}>
            <Icon name="grid" size={17} /> Overview
          </button>
          <button type="button" className={`nav-link ${view === 'public' || ((view === 'book' || view === 'reading') && bookReturnView === 'public') ? 'is-active' : ''}`} onClick={() => void showPublicLibrary()}>
            <Icon name="eye" size={18} /> Explore
          </button>
          <button type="button" className={`nav-link ${view === 'library' || (view === 'book' && bookReturnView === 'library') ? 'is-active' : ''}`} onClick={() => changeView('library')}>
            <Icon name="books" size={18} /> My library
          </button>
          <span className="nav-caption">YOUR WRITING SPACE</span>
        </nav>
        <div className="header-account" ref={accountMenuRef}>
          <button
            className="account-trigger"
            type="button"
            aria-label={`Open profile menu for ${user.username}`}
            aria-haspopup="true"
            aria-expanded={accountMenuOpen}
            aria-controls="account-popover"
            onClick={() => setAccountMenuOpen(!accountMenuOpen)}
          >
            <span className="account-copy">
              <span className="account-name">{user.username}</span>
              <span className="account-role">{user.role === 'ADMIN' ? 'Administrator' : user.role === 'READER' ? 'Reader' : 'Author'}</span>
            </span>
            <span className="user-avatar" aria-hidden="true">{initials(user.username)}</span>
          </button>
          {accountMenuOpen && (
            <div className="account-popover" id="account-popover">
              <div className="popover-identity">
                <span className="popover-avatar">{initials(user.username)}</span>
                <span><strong>{user.username}</strong><small>{user.email}</small></span>
              </div>
              <span className="popover-role"><Icon name="user" size={14} /> {user.role === 'ADMIN' ? 'Administrator' : user.role === 'READER' ? 'Reader' : 'Author'}</span>
              <button className="popover-profile-link" type="button" onClick={() => { changeView('profile'); setAccountMenuOpen(false) }}>
                View profile <Icon name="arrow" size={15} />
              </button>
              <button className="popover-signout" type="button" onClick={() => { setAccountMenuOpen(false); void handleLogout() }}>
                <Icon name="logout" size={16} /> Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="main-content">
        <div className="page-heading">
          <div>
            <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{pageTitle}</strong></div>
            <h1>{(view === 'book' || view === 'reading') && bookDetail ? bookDetail.title : pageTitle}</h1>
          </div>
          {canWrite && view !== 'book' && view !== 'reading' && view !== 'public' && (
            <button className="button button-primary" type="button" onClick={() => startCreate('book')}>
              <Icon name="plus" size={18} /> New book
            </button>
          )}
        </div>

        {view === 'book' && bookDetail ? (
          bookReturnView === 'public' ? (
            <PublicBookDetail
              book={bookDetail}
              coverColor={coverColors[bookDetail.id] || DEFAULT_COVER_COLOR}
              onBack={() => changeView('public')}
              onStartReading={startReading}
            />
          ) : (
            <BookWorkspace
              book={bookDetail}
              chapter={activeChapter}
              backLabel={backLabel}
              canWrite={canWrite}
              coverColor={coverColors[bookDetail.id] || DEFAULT_COVER_COLOR}
              busy={busy}
              onBack={() => changeView(bookReturnView)}
              onChooseChapter={setSelectedChapterId}
              onCreateChapter={() => startCreate('chapter', bookDetail.id)}
              onEditBook={() => startEdit('book', bookDetail)}
              onDeleteBook={() => setEditor({ kind: 'book', item: bookDetail, deleting: true })}
              onEditChapter={(item) => startEdit('chapter', item, bookDetail.id)}
              onDeleteChapter={(item) => setEditor({ kind: 'chapter', item, parentId: bookDetail.id, deleting: true })}
              onCreateScene={() => activeChapter && startCreate('scene', activeChapter.id)}
              onEditScene={(item) => startEdit('scene', item, activeChapter?.id)}
              onDeleteScene={(item) => setEditor({ kind: 'scene', item, parentId: activeChapter?.id, deleting: true })}
            />
          )
        ) : view === 'reading' && bookDetail ? (
          <ReadingView
            book={bookDetail}
            chapter={activeChapter}
            chapterNumber={activeChapterIndex + 1}
            onBack={() => setView('book')}
            onPrevious={() => moveReadingChapter(-1)}
            onNext={() => moveReadingChapter(1)}
            canGoPrevious={activeChapterIndex > 0}
            canGoNext={activeChapterIndex >= 0 && activeChapterIndex < bookDetail.chapters.length - 1}
          />
        ) : view === 'library' || view === 'public' ? (
          <LibraryView
            publicOnly={view === 'public'}
            books={view === 'public' ? sortedPublicBooks : sortedBooks}
            canWrite={canWrite}
            search={view === 'public' ? publicSearch : search}
            sortMode={sortMode}
            coverColors={coverColors}
            pagination={view === 'public' ? publicBooksPage.pagination : booksPage.pagination}
            busy={busy}
            onSearchChange={view === 'public' ? setPublicSearch : setSearch}
            onSearch={(event, queryText = view === 'public' ? publicSearch : search) => {
              event.preventDefault()
              const load = view === 'public' ? loadPublicBooks(queryText, 0) : loadBooks(queryText, 0)
              void load.catch((error) => setToast({ kind: 'error', text: error.message }))
            }}
            onSortChange={setSortMode}
            onOpenBook={openBook}
            onCreateBook={() => startCreate('book')}
            onPrevious={() => {
              const page = view === 'public' ? publicBooksPage.pagination : booksPage.pagination
              const load = view === 'public' ? loadPublicBooks(publicSearch, Math.max(0, page.offset - page.limit)) : loadBooks(search, Math.max(0, page.offset - page.limit))
              void load.catch((error) => setToast({ kind: 'error', text: error.message }))
            }}
            onNext={() => {
              const page = view === 'public' ? publicBooksPage.pagination : booksPage.pagination
              const load = view === 'public' ? loadPublicBooks(publicSearch, page.offset + page.limit) : loadBooks(search, page.offset + page.limit)
              void load.catch((error) => setToast({ kind: 'error', text: error.message }))
            }}
          />
        ) : view === 'profile' ? (
          <ProfileView user={user} dashboard={dashboard} />
        ) : (
          <OverviewView
            user={user}
            dashboard={dashboard}
            publicStats={publicStats}
            books={booksPage.data}
            coverColors={coverColors}
            canWrite={canWrite}
            busy={busy}
            onOpenBook={openBook}
            onGoLibrary={() => changeView('library')}
            onExplore={showPublicLibrary}
            onCreateBook={() => startCreate('book')}
          />
        )}
      </main>

      <footer className="site-footer">
        <span><span className="footer-brand">novelnote.</span> A little space for a lot of story.</span>
        <span>Keep going, one page at a time</span>
      </footer>

      {editor && (
        <EditorModal
          editor={editor}
          user={user}
          color={editor.item ? coverColors[editor.item.id] || DEFAULT_COVER_COLOR : DEFAULT_COVER_COLOR}
          error={formError}
          busy={busy}
          onClose={() => { if (!busy) { setEditor(null); setFormError('') } }}
          onSubmit={handleEditorSubmit}
        />
      )}
      {toast && <Toast toast={toast} onClose={() => setToast(null)} />}
    </div>
  )
}

function OverviewView({ user, dashboard, publicStats, books, coverColors, canWrite, busy, onOpenBook, onGoLibrary, onExplore, onCreateBook }) {
  const recentBooks = dashboard?.recentBooks?.length ? dashboard.recentBooks : books.slice(0, 3)

  return (
    <div className="overview-content">
      <section className="welcome-panel">
        <div className="welcome-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> YOUR CREATIVE HOME</span>
          <h2>Good to see you,<br /><em>{user.username}.</em></h2>
          <p>Every story begins somewhere. Yours is already taking shape.</p>
          <div className="welcome-actions">
            {canWrite && <button className="button button-light" type="button" onClick={onCreateBook}><Icon name="plus" size={17} /> Start a new book</button>}
            <button className="text-button text-button-light" type="button" onClick={onGoLibrary}>Browse your library <Icon name="arrow" size={16} /></button>
          </div>
        </div>
        <div className="welcome-art-wrap">
          <div className="welcome-art-orbit" />
          <img className="welcome-art" src="/story-illustration.svg" alt="" />
        </div>
      </section>

      <section className="public-stats-section">
        <div className="section-heading">
          <div><span className="section-kicker">STORIES SHARED WITH THE COMMUNITY</span><h2>Out in the world</h2></div>
          <button className="text-button" type="button" onClick={onExplore}>Explore public books <Icon name="arrow" size={16} /></button>
        </div>
        <div className="stats-grid public-stats-grid" aria-label="Public writing statistics">
          <StatCard icon="books" label="Public books" value={publicStats.publicBooks} note="stories to discover" tone="green" />
          <StatCard icon="chapter" label="Chapters" value={publicStats.publicChapters} note="shared story arcs" tone="peach" />
          <StatCard icon="scene" label="Scenes" value={publicStats.publicScenes} note="published moments" tone="lavender" />
          <StatCard icon="scene" label="Characters written" value={formatLargeCount(publicStats.charactersWritten)} note="across public scenes" tone="gold" />
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div><span className="section-kicker">PICK UP WHERE YOU LEFT OFF</span><h2>Your recent books</h2></div>
          <button className="text-button" type="button" onClick={onGoLibrary}>View all books <Icon name="arrow" size={16} /></button>
        </div>
        {recentBooks.length ? (
          <div className="book-grid book-grid-recent">
            {recentBooks.slice(0, 3).map((book, index) => (
              <BookCard key={book.id} book={book} color={coverColors[book.id] || DEFAULT_COVER_COLOR} index={index} busy={busy} onOpen={onOpenBook} />
            ))}
          </div>
        ) : (
          <EmptyState icon="books" title="Your first story is waiting" message="Create a book and give your ideas a home." action={canWrite ? <button className="button button-primary" type="button" onClick={onCreateBook}><Icon name="plus" size={17} /> Create a book</button> : null} />
        )}
      </section>
    </div>
  )
}

function formatLargeCount(value) {
  try {
    return new Intl.NumberFormat('en').format(BigInt(value || 0))
  } catch {
    return new Intl.NumberFormat('en').format(Number(value) || 0)
  }
}

function ProfileView({ user, dashboard }) {
  const summary = dashboard?.summary || { books: 0, chapters: 0, scenes: 0 }
  const createdLabel = user.createdAt ? formatDate(user.createdAt) : 'A NovelNote member'

  return (
    <div className="profile-content">
      <section className="profile-card">
        <span className="profile-avatar">{initials(user.username)}</span>
        <div className="profile-copy">
          <span className="section-kicker">YOUR WRITING IDENTITY</span>
          <h2>{user.username}</h2>
          <p>{user.email}</p>
          <div className="profile-meta">
            <span className="profile-role"><Icon name="user" size={14} /> {user.role === 'ADMIN' ? 'Administrator' : user.role === 'READER' ? 'Reader' : 'Author'}</span>
            <span>Here since {createdLabel}</span>
          </div>
        </div>
      </section>
      <section className="profile-stat-section">
        <div className="section-heading">
          <div><span className="section-kicker">YOUR PERSONAL COLLECTION</span><h2>Writing at a glance</h2></div>
        </div>
        <div className="stats-grid profile-stats-grid" aria-label="Your writing statistics">
          <StatCard icon="books" label="Books" value={summary.books} note="stories in your library" tone="green" />
          <StatCard icon="chapter" label="Chapters" value={summary.chapters} note="steps in your journey" tone="peach" />
          <StatCard icon="scene" label="Scenes" value={summary.scenes} note="moments brought to life" tone="lavender" />
        </div>
      </section>
    </div>
  )
}

function LibraryView({ publicOnly, books, canWrite, search, sortMode, coverColors, pagination, busy, onSearchChange, onSearch, onSortChange, onOpenBook, onCreateBook, onPrevious, onNext }) {
  const pageStart = pagination.total ? pagination.offset + 1 : 0
  const pageEnd = Math.min(pagination.offset + pagination.limit, pagination.total)

  return (
    <div className="library-content">
      <section className="library-banner">
        <div>
          <span className="section-kicker">{publicOnly ? 'DISCOVER COMMUNITY STORIES' : 'A HOME FOR EVERY IDEA'}</span>
          <h2>{publicOnly ? 'Stories out in the open.' : 'Your stories, all together.'}</h2>
          <p>{publicOnly ? 'Read books their authors chose to share.' : 'Open a book to shape its chapters and scenes.'}</p>
        </div>
        <div className="library-banner-mark"><Icon name="books" size={38} /></div>
      </section>
      <div className="library-toolbar">
        <form className="search-form" role="search" onSubmit={onSearch}>
          <Icon name="search" size={18} />
          <input aria-label="Search books" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Search title, author, or description…" />
          {search && <button type="button" className="search-clear" aria-label="Clear search" onClick={() => { onSearchChange(''); onSearch({ preventDefault() {} }, '') }}>×</button>}
        </form>
        <label className="sort-control"><span>Sort by</span>
          <select value={sortMode} onChange={(event) => onSortChange(event.target.value)}>
            <option value="recent">Recently updated</option>
            <option value="title">Title A–Z</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
      </div>
      <div className={`library-result-line ${publicOnly ? 'public-result-line' : ''}`}>
        <span>{pagination.total} {pagination.total === 1 ? 'book' : 'books'} {publicOnly ? 'shared with everyone' : 'in your library'}</span>
        {pagination.total > pagination.limit && <span>{pageStart}–{pageEnd} of {pagination.total}</span>}
      </div>
      {books.length ? (
        <>
          <div className="book-grid">
            {books.map((book, index) => <BookCard key={book.id} book={book} color={coverColors[book.id] || DEFAULT_COVER_COLOR} index={index} busy={busy} onOpen={onOpenBook} />)}
          </div>
          {pagination.total > pagination.limit && (
            <div className="pagination">
              <button className="button button-outline" type="button" onClick={onPrevious} disabled={pagination.offset === 0}>Previous</button>
              <span>Page {Math.floor(pagination.offset / pagination.limit) + 1} of {Math.ceil(pagination.total / pagination.limit)}</span>
              <button className="button button-outline" type="button" onClick={onNext} disabled={pagination.offset + pagination.limit >= pagination.total}>Next</button>
            </div>
          )}
        </>
      ) : (
        <EmptyState icon={publicOnly ? 'eye' : 'search'} title={search ? 'No matching books' : publicOnly ? 'No public books just yet' : 'A blank page is full of possibility'} message={search ? 'Try another title, author, or keyword.' : publicOnly ? 'When authors publish their work, it will appear here.' : 'Create your first book and begin building its world.'} action={canWrite && !publicOnly && !search ? <button className="button button-primary" type="button" onClick={onCreateBook}><Icon name="plus" size={17} /> Create a book</button> : null} />
      )}
    </div>
  )
}

function PublicBookDetail({ book, coverColor, onBack, onStartReading }) {
  return (
    <div className="public-detail-content">
      <button className="back-link" type="button" onClick={onBack}><Icon name="back" size={17} /> Back to Explore</button>
      <section className="public-book-hero">
        <div className="detail-cover" style={{ '--cover-accent': coverColor }}>
          <span className="cover-topline">A NOVELNOTE STORY</span>
          <Icon name="book" size={34} />
          <span className="cover-title">{book.title}</span>
          <span className="cover-author">{book.author}</span>
        </div>
        <div className="public-book-copy">
          <span className="visibility-pill is-public"><Icon name="eye" size={14} /> Public work</span>
          <span className="section-kicker">A STORY TO DISCOVER</span>
          <h2>{book.title}</h2>
          <p className="book-byline">by {book.author}</p>
          <p className="book-description">{book.description || 'The author has not added a description yet.'}</p>
          <span className="detail-count"><Icon name="chapter" size={16} /> {book.chapters?.length || 0} chapters</span>
        </div>
      </section>

      <section className="public-chapters-section">
        <div className="section-heading">
          <div><span className="section-kicker">CHOOSE YOUR STARTING POINT</span><h2>Chapters</h2></div>
        </div>
        {book.chapters?.length ? (
          <div className="public-chapter-list">
            {book.chapters.map((chapter, index) => (
              <article className="public-chapter-card" key={chapter.id}>
                <span className="chapter-number">{String(index + 1).padStart(2, '0')}</span>
                <div className="public-chapter-copy">
                  <h3>{chapter.title}</h3>
                  {chapter.summary && <p>{chapter.summary}</p>}
                </div>
                <button className="button button-outline" type="button" onClick={() => onStartReading(chapter.id)}>
                  Start here <Icon name="arrow" size={16} />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState icon="chapter" title="No chapters yet" message="This public book has not added any chapters to read." />
        )}
      </section>
    </div>
  )
}

function ReadingView({ book, chapter, chapterNumber, onBack, onPrevious, onNext, canGoPrevious, canGoNext }) {
  const chapterText = chapter?.scenes
    ?.map((scene) => scene.content.trim())
    .filter(Boolean)
    .join(' ')

  return (
    <div className="reading-view">
      <button className="back-link" type="button" onClick={onBack}><Icon name="back" size={17} /> Back to book details</button>
      {chapter ? (
        <article className="reading-sheet">
          <header className="reading-heading">
            <span className="section-kicker">{book.title} · CHAPTER {String(chapterNumber).padStart(2, '0')}</span>
            <h2>{chapter.title}</h2>
          </header>
          <div className="reading-text">{chapterText || 'This chapter is waiting for its first words.'}</div>
          <nav className="reading-navigation" aria-label="Chapter navigation">
            <button className="button button-outline" type="button" onClick={onPrevious} disabled={!canGoPrevious}>
              <Icon name="arrow" size={16} className="reading-previous-icon" /> Previous chapter
            </button>
            <span>Chapter {chapterNumber} of {book.chapters.length}</span>
            <button className="button button-primary" type="button" onClick={onNext} disabled={!canGoNext}>
              {canGoNext ? 'Next chapter' : 'End of book'} {canGoNext && <Icon name="arrow" size={16} />}
            </button>
          </nav>
          {!canGoNext && <p className="reading-end-note">You have reached the end of this book.</p>}
        </article>
      ) : (
        <EmptyState icon="chapter" title="No chapter selected" message="Return to the book details and choose a chapter to read." action={<button className="button button-outline" type="button" onClick={onBack}>Back to book details</button>} />
      )}
    </div>
  )
}

function BookWorkspace({ book, chapter, canWrite, coverColor, busy, backLabel, onBack, onChooseChapter, onCreateChapter, onEditBook, onDeleteBook, onEditChapter, onDeleteChapter, onCreateScene, onEditScene, onDeleteScene }) {
  return (
    <div className="workspace-content">
      <button className="back-link" type="button" onClick={onBack}><Icon name="back" size={17} /> {backLabel}</button>
      <section className="book-detail-banner">
        <div className="detail-cover" style={{ '--cover-accent': coverColor }}>
          <span className="cover-topline">A NOVELNOTE STORY</span>
          <Icon name="book" size={34} />
          <span className="cover-title">{book.title}</span>
          <span className="cover-author">{book.author}</span>
        </div>
        <div className="detail-book-copy">
          <div className="detail-status-row">
            <span className={`visibility-pill ${book.isPublic ? 'is-public' : ''}`}><Icon name={book.isPublic ? 'eye' : 'lock'} size={14} /> {book.isPublic ? 'Published' : 'Private draft'}</span>
            <span className="detail-date"><Icon name="clock" size={15} /> Updated {formatDate(book.updatedAt)}</span>
          </div>
          <h2>{book.title}</h2>
          <p className="book-byline">by {book.author}</p>
          <p className="book-description">{book.description || 'Every story starts with a single idea. Add a description to remember what this one is about.'}</p>
          <div className="detail-actions">
            {canWrite && <button className="button button-outline" type="button" onClick={onEditBook}><Icon name="edit" size={16} /> Edit book</button>}
            {canWrite && <button className="icon-button danger-icon" type="button" onClick={onDeleteBook} aria-label="Delete book" title="Delete book"><Icon name="trash" size={17} /></button>}
            <span className="detail-count"><Icon name="chapter" size={16} /> {book.chapters?.length || 0} chapters</span>
          </div>
        </div>
      </section>

      <div className="writing-grid">
        <section className="outline-panel">
          <div className="panel-heading">
            <div><span className="section-kicker">THE OUTLINE</span><h2>Chapters</h2></div>
            {canWrite && <button className="small-icon-button" type="button" onClick={onCreateChapter} aria-label="Add chapter" title="Add chapter"><Icon name="plus" size={18} /></button>}
          </div>
          {book.chapters?.length ? (
            <div className="chapter-list">
              {book.chapters.map((item, index) => (
                <div key={item.id} className={`chapter-row ${chapter?.id === item.id ? 'is-selected' : ''}`}>
                  <button className="chapter-select" type="button" onClick={() => onChooseChapter(item.id)}>
                    <span className="chapter-number">{String(index + 1).padStart(2, '0')}</span>
                    <span className="chapter-text"><strong>{item.title}</strong><small>{item.scenes?.length || 0} scenes</small></span>
                  </button>
                  {canWrite && <div className="chapter-actions">
                    <button className="mini-icon-button" type="button" onClick={() => onEditChapter(item)} aria-label={`Edit ${item.title}`}><Icon name="edit" size={15} /></button>
                    <button className="mini-icon-button danger-icon" type="button" onClick={() => onDeleteChapter(item)} aria-label={`Delete ${item.title}`}><Icon name="trash" size={15} /></button>
                  </div>}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState icon="chapter" title="No chapters yet" message="Break your book into its first chapter." action={canWrite ? <button className="button button-outline" type="button" onClick={onCreateChapter}><Icon name="plus" size={16} /> Add chapter</button> : null} />
          )}
          {book.chapters?.length > 0 && canWrite && <button className="add-chapter-link" type="button" onClick={onCreateChapter}><Icon name="plus" size={16} /> Add another chapter</button>}
        </section>

        <section className="scenes-panel">
          {chapter ? (
            <>
              <div className="panel-heading scene-panel-heading">
                <div><span className="section-kicker">CHAPTER {String(book.chapters.findIndex((item) => item.id === chapter.id) + 1).padStart(2, '0')}</span><h2>{chapter.title}</h2></div>
                {canWrite && <button className="button button-outline button-compact" type="button" onClick={onCreateScene}><Icon name="plus" size={16} /> Add scene</button>}
              </div>
              {chapter.summary && <p className="chapter-summary">{chapter.summary}</p>}
              {chapter.scenes?.length ? (
                <div className="scene-list">
                  {chapter.scenes.map((scene, index) => (
                    <article className="scene-card" key={scene.id}>
                      <div className="scene-order">{String(index + 1).padStart(2, '0')}</div>
                      <div className="scene-card-content">
                        <div className="scene-title-row"><h3>{scene.title}</h3>
                          {canWrite && <div className="scene-actions">
                            <button className="mini-icon-button" type="button" onClick={() => onEditScene(scene)} aria-label={`Edit ${scene.title}`}><Icon name="edit" size={15} /></button>
                            <button className="mini-icon-button danger-icon" type="button" onClick={() => onDeleteScene(scene)} aria-label={`Delete ${scene.title}`}><Icon name="trash" size={15} /></button>
                          </div>}
                        </div>
                        <p>{scene.content || 'This scene is ready for its first words.'}</p>
                        <span className="scene-word-count">{scene.content ? scene.content.trim().split(/\s+/).filter(Boolean).length : 0} words</span>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon="scene" title="This chapter is a blank page" message="Add the first scene and start writing." action={canWrite ? <button className="button button-primary" type="button" onClick={onCreateScene}><Icon name="plus" size={16} /> Write a scene</button> : null} />
              )}
            </>
          ) : (
            <EmptyState icon="chapter" title="Your outline starts here" message="Add a chapter to begin shaping the story." action={canWrite ? <button className="button button-primary" type="button" onClick={onCreateChapter}><Icon name="plus" size={16} /> Add first chapter</button> : null} />
          )}
          {busy && <div className="busy-indicator"><span className="loading-spinner" /> Saving your changes…</div>}
        </section>
      </div>
    </div>
  )
}

function BookCard({ book, color, index = 0, busy, onOpen }) {
  const chapterCount = book._count?.chapters ?? book.chapters?.length ?? 0

  return (
    <button className={`book-card card-entrance card-delay-${Math.min(index + 1, 3)}`} type="button" onClick={() => onOpen(book.id)} disabled={busy}>
      <div className="book-card-cover" style={{ '--cover-accent': color }}>
        <span className="cover-topline">NOVELNOTE EDITION</span>
        <Icon name="book" size={28} />
        <strong>{book.title}</strong>
        <span className="cover-author">{book.author}</span>
        <span className="cover-spine" />
      </div>
      <div className="book-card-meta">
        <div className="book-card-title-row"><h3>{book.title}</h3><span className={`visibility-dot ${book.isPublic ? 'is-public' : ''}`} title={book.isPublic ? 'Published' : 'Private'} /></div>
        <p>by {book.author}</p>
        <div className="book-card-foot">
          <span>{chapterCount} {chapterCount === 1 ? 'chapter' : 'chapters'}</span>
          <span>{formatDate(book.updatedAt)}</span>
        </div>
      </div>
    </button>
  )
}

function StatCard({ icon, label, value, note, tone }) {
  return (
    <article className={`stat-card stat-${tone}`}>
      <div className="stat-top"><span className="stat-icon"><Icon name={icon} size={19} /></span><span className="stat-label">{label}</span></div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-note">{note}</span>
    </article>
  )
}

function EmptyState({ icon, title, message, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} size={23} /></span>
      <h3>{title}</h3>
      <p>{message}</p>
      {action}
    </div>
  )
}

function EditorModal({ editor, user, color, error, busy, onClose, onSubmit }) {
  const { kind, item, deleting } = editor
  const title = deleting ? `Delete ${kind}?` : item ? `Edit ${kind}` : `Create a ${kind}`
  const initialAccent = color || DEFAULT_COVER_COLOR

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div className="modal-heading">
          <div><span className="section-kicker">{deleting ? 'REMOVE FROM YOUR STORY' : item ? 'MAKE IT YOUR OWN' : 'A NEW BEGINNING'}</span><h2 id="editor-title">{title}</h2></div>
          <button className="icon-button modal-close" type="button" onClick={onClose} aria-label="Close dialog" disabled={busy}><Icon name="close" size={19} /></button>
        </div>
        {deleting ? (
          <>
            <p className="delete-copy">This will permanently remove <strong>{item.title}</strong>{kind === 'book' ? ' and all of its chapters and scenes' : kind === 'chapter' ? ' and all of its scenes' : ''}. This action cannot be undone.</p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions"><button className="button button-outline" type="button" onClick={onClose} disabled={busy}>Keep it</button><button className="button button-danger" type="button" onClick={() => onSubmit({ preventDefault() {}, currentTarget: { elements: [] } })} disabled={busy}>{busy ? 'Removing…' : `Delete ${kind}`}</button></div>
          </>
        ) : (
          <form className="form-stack modal-form" onSubmit={onSubmit}>
            <label className="field"><span>{kind === 'book' ? 'Book title' : kind === 'chapter' ? 'Chapter title' : 'Scene title'}</span>
              <input autoFocus name="title" defaultValue={item?.title || ''} maxLength="200" required placeholder={kind === 'book' ? 'The name of your story' : kind === 'chapter' ? 'A chapter title' : 'A moment in your story'} />
            </label>
            {kind === 'book' && (
              <>
                <label className="field"><span>Author name</span><input name="author" defaultValue={item?.author || user.username} maxLength="120" required /></label>
                <label className="field"><span>Description <small>Optional</small></span><textarea name="description" rows="3" maxLength="10000" defaultValue={item?.description || ''} placeholder="What is this story about?" /></label>
                <div className="field-row">
                  <label className="field field-color"><span>Cover accent</span><span className="color-input-wrap"><input name="accentColor" type="color" defaultValue={initialAccent} /><small>Personalize its cover</small></span></label>
                  <label className="check-field"><input name="isPublic" type="checkbox" defaultChecked={Boolean(item?.isPublic)} /><span><strong>Publish this book</strong><small>Let Readers discover it</small></span></label>
                </div>
              </>
            )}
            {kind === 'chapter' && <label className="field"><span>Chapter summary <small>Optional</small></span><textarea name="summary" rows="4" maxLength="10000" defaultValue={item?.summary || ''} placeholder="A note about what happens in this chapter…" /></label>}
            {kind === 'scene' && <label className="field"><span>Scene text</span><textarea className="scene-editor" name="content" rows="10" maxLength="800000" defaultValue={item?.content || ''} placeholder="Let the scene unfold…" /></label>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions"><button className="button button-outline" type="button" onClick={onClose} disabled={busy}>Cancel</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : item ? 'Save changes' : `Create ${kind}`}</button></div>
          </form>
        )}
      </section>
    </div>
  )
}

function Toast({ toast, onClose }) {
  return (
    <div className={`toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'} aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}>
      <span className="toast-icon"><Icon name={toast.kind === 'error' ? 'close' : 'check'} size={17} /></span>
      <span>{toast.text}</span>
      <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={onClose}><Icon name="close" size={16} /></button>
    </div>
  )
}

export default App
