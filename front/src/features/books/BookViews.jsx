import EmptyState from '../../components/EmptyState'
import Icon from '../../components/Icon'
import { DEFAULT_COVER_COLOR, formatDate } from '../../lib/viewUtils'

export function LibraryView({ publicOnly, books, canWrite, search, sortMode, coverColors, pagination, busy, onSearchChange, onSearch, onSortChange, onOpenBook, onCreateBook, onPrevious, onNext }) {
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

export function PublicBookDetail({ book, coverColor, onBack, onStartReading }) {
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

export function ReadingView({ book, chapter, chapterNumber, onBack, onPrevious, onNext, canGoPrevious, canGoNext }) {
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

export function BookWorkspace({ book, chapter, canWrite, coverColor, busy, backLabel, onBack, onReadBook, onChooseChapter, onCreateChapter, onEditBook, onDeleteBook, onEditChapter, onDeleteChapter, onCreateScene, onEditScene, onDeleteScene }) {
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
            {book.chapters?.length > 0 && <button className="button button-outline" type="button" onClick={onReadBook}><Icon name="eye" size={16} /> Read book</button>}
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

export function BookCard({ book, color, index = 0, busy, onOpen }) {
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
