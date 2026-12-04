import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import StatCard from '../../components/StatCard'
import { DEFAULT_COVER_COLOR, formatDate, formatLargeCount, initials } from '../../lib/viewUtils'
import { BookCard } from '../books/BookViews'

export function OverviewView({ user, dashboard, publicStats, books, coverColors, canWrite, busy, onOpenBook, onGoLibrary, onExplore, onCreateBook }) {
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

export function ProfileView({ user, dashboard }) {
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
