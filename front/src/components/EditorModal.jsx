import { DEFAULT_COVER_COLOR } from '../lib/viewUtils'
import Icon from './Icon'

export default function EditorModal({ editor, user, color, error, busy, onClose, onSubmit }) {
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
