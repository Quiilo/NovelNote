import Icon from '../../components/Icon'
import Toast from '../../components/Toast'

export default function AuthPage({
  authMode,
  setAuthMode,
  passwordVisible,
  setPasswordVisible,
  authLoading,
  formError,
  setFormError,
  onSubmit,
  onContinueAsGuest,
  toast,
  onCloseToast,
}) {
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
          <div className="auth-note">Your ideas, gathered in one lovely place.</div>
        </section>

        <section className="auth-card" aria-labelledby="auth-heading">
          <div className="auth-card-heading">
            <span className="auth-kicker">{authMode === 'login' ? 'WELCOME BACK' : 'START WRITING'}</span>
            <h2 id="auth-heading">{authMode === 'login' ? 'Sign in to your desk' : 'Create your account'}</h2>
            <p>{authMode === 'login' ? 'Pick up right where your imagination left off.' : 'Set up your space and start shaping a new story.'}</p>
          </div>
          <form className="form-stack" onSubmit={onSubmit}>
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
            <div className="auth-form-actions">
              <button className="button button-primary" type="submit" disabled={authLoading}>
                {authLoading ? <><span className="button-spinner" /> Just a moment…</> : <>{authMode === 'login' ? 'Sign in' : 'Create account'} <Icon name="arrow" size={17} /></>}
              </button>
              <button className="button button-outline guest-continue" type="button" onClick={onContinueAsGuest}>
                Or continue as a guest
              </button>
            </div>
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
      {toast && <Toast toast={toast} onClose={onCloseToast} />}
    </div>
  )
}
