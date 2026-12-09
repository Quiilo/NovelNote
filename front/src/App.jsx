import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import EditorModal from './components/EditorModal'
import Icon from './components/Icon'
import Toast from './components/Toast'
import AuthPage from './features/auth/AuthPage'
import AdminUsersView from './features/admin/AdminUsersView'
import { BookWorkspace, LibraryView, PublicBookDetail, ReadingView } from './features/books/BookViews'
import { OverviewView, ProfileView } from './features/dashboard/DashboardViews'
import { apiRequest, clearTokens, getStoredRefreshToken, renewSession, saveTokens } from './lib/api'
import { DEFAULT_COVER_COLOR, initials, loadCoverColors, saveCoverColor } from './lib/viewUtils'

function App() {
  const [user, setUser] = useState(null)
  const [isGuest, setIsGuest] = useState(false)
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
  const isAdmin = user?.role === 'ADMIN'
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

  async function loadBooks(queryText = search, offset = 0, ownerOnly = Boolean(user && user.role !== 'ADMIN')) {
    const params = new URLSearchParams({ limit: '9', offset: String(offset) })
    if (queryText.trim()) params.set('q', queryText.trim())
    if (ownerOnly) params.set('owner', 'me')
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
      const response = await apiRequest(`/books/${encodeURIComponent(bookId)}`, { authenticated: !isGuest })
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

  function continueAsGuest() {
    setIsGuest(true)
    setView('public')
    setBookDetail(null)
    setMobileMenuOpen(false)
    void showPublicLibrary()
  }

  useEffect(() => {
    let active = true

    async function initialize() {
      try {
        const hasRefreshToken = Boolean(getStoredRefreshToken())
        let ownerOnly = false
        if (hasRefreshToken) {
          const renewed = await renewSession()
          if (renewed && active) {
            const profile = await apiRequest('/users/me')
            setUser(profile)
            ownerOnly = profile.role !== 'ADMIN'
            const overview = await apiRequest('/users/me/dashboard')
            setDashboard(overview)
            setUser(overview.profile)
            ownerOnly = overview.profile.role !== 'ADMIN'
          }
        }
        if (active) {
          const bookParams = new URLSearchParams({ limit: '9', offset: '0' })
          if (ownerOnly) bookParams.set('owner', 'me')
          const [library, stats] = await Promise.all([
            apiRequest(`/books?${bookParams.toString()}`),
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
      await loadBooks('', 0, response.user.role !== 'ADMIN')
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
      setIsGuest(false)
      setDashboard(null)
      setBookDetail(null)
      setView('overview')
      try {
        await loadBooks('', 0, false)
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
        : view === 'admin'
          ? 'Admin users'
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

  if (!user && !isGuest) {
    return (
      <AuthPage
        authMode={authMode}
        setAuthMode={setAuthMode}
        passwordVisible={passwordVisible}
        setPasswordVisible={setPasswordVisible}
        authLoading={authLoading}
        formError={formError}
        setFormError={setFormError}
        onSubmit={handleAuthSubmit}
        onContinueAsGuest={continueAsGuest}
        toast={toast}
        onCloseToast={() => setToast(null)}
      />
    )
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); isGuest ? void showPublicLibrary() : changeView('overview') }}>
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
          {!isGuest && <button type="button" className={`nav-link ${view === 'overview' ? 'is-active' : ''}`} onClick={() => changeView('overview')}>
            <Icon name="grid" size={17} /> Overview
          </button>}
          <button type="button" className={`nav-link ${view === 'public' || ((view === 'book' || view === 'reading') && bookReturnView === 'public') ? 'is-active' : ''}`} onClick={() => void showPublicLibrary()}>
            <Icon name="eye" size={18} /> Explore
          </button>
          {!isGuest && <button type="button" className={`nav-link ${view === 'library' || (view === 'book' && bookReturnView === 'library') ? 'is-active' : ''}`} onClick={() => changeView('library')}>
            <Icon name="books" size={18} /> My library
          </button>}
          {isAdmin && <button type="button" className={`nav-link ${view === 'admin' ? 'is-active' : ''}`} onClick={() => changeView('admin')}>
            <Icon name="user" size={17} /> Admin
          </button>}
          <span className="nav-caption">{isGuest ? 'BROWSING AS A GUEST' : 'YOUR WRITING SPACE'}</span>
        </nav>
        {isGuest ? (
          <button className="button button-outline guest-signin" type="button" onClick={() => { setIsGuest(false); setAuthMode('login'); setView('overview') }}>
            Sign in
          </button>
        ) : <div className="header-account" ref={accountMenuRef}>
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
        </div>}
      </header>

      <main className="main-content">
        <div className="page-heading">
          <div>
            <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{pageTitle}</strong></div>
            <h1>{(view === 'book' || view === 'reading') && bookDetail ? bookDetail.title : pageTitle}</h1>
          </div>
          {canWrite && view !== 'overview' && view !== 'profile' && view !== 'admin' && view !== 'book' && view !== 'reading' && view !== 'public' && (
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
              onReadBook={() => {
                if (bookDetail.chapters?.[0]) startReading(bookDetail.chapters[0].id)
              }}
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
        ) : view === 'admin' && isAdmin ? (
          <AdminUsersView currentUserId={user.id} />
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

export default App
