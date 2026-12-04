import { useEffect, useState } from 'react'
import { apiRequest } from '../../lib/api'

export default function AdminUsersView({ currentUserId }) {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function loadUsers() {
    const response = await apiRequest('/admin/users')
    setUsers(response.data)
  }

  useEffect(() => {
    let active = true
    apiRequest('/admin/users')
      .then((response) => {
        if (active) setUsers(response.data)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  async function handleCreateAdministrator(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)

    const formElement = event.currentTarget
    const form = new FormData(formElement)
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: {
          email: form.get('email'),
          username: form.get('username'),
          password: form.get('password'),
        },
      })
      formElement.reset()
      setNotice('Administrator account created.')
      await loadUsers()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteUser(user) {
    if (user.id === currentUserId || !window.confirm(`Delete ${user.username} and all of their books? This cannot be undone.`)) return

    setError('')
    setNotice('')
    try {
      await apiRequest(`/admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' })
      setNotice(`${user.username} and their books were deleted.`)
      await loadUsers()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <div className="admin-content">
      <section className="library-banner">
        <div>
          <span className="section-kicker">ADMINISTRATOR TOOLS</span>
          <h2>Manage accounts</h2>
          <p>Create administrators or remove accounts and their writing.</p>
        </div>
      </section>

      <section className="admin-create-panel">
        <div className="section-heading">
          <div><span className="section-kicker">PRIVILEGED ACCESS</span><h2>Add an administrator</h2></div>
        </div>
        <form className="admin-create-form" onSubmit={handleCreateAdministrator}>
          <label className="field"><span>Email address</span><input name="email" type="email" maxLength="254" required /></label>
          <label className="field"><span>Username</span><input name="username" minLength="3" maxLength="32" pattern="[A-Za-z0-9_]+" required /></label>
          <label className="field"><span>Initial password</span><input name="password" type="password" minLength="12" maxLength="128" required /></label>
          <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create administrator'}</button>
        </form>
        <p className="admin-help">Use a unique strong password and share it with the new administrator through a secure channel.</p>
      </section>

      <section className="admin-users-panel">
        <div className="section-heading">
          <div><span className="section-kicker">ACCOUNT DIRECTORY</span><h2>Users</h2></div>
          <span className="admin-user-count">{users.length} total</span>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="admin-notice" role="status">{notice}</p>}
        {loading ? (
          <div className="busy-indicator"><span className="loading-spinner" /> Loading users…</div>
        ) : users.length ? (
          <div className="admin-user-list">
            {users.map((user) => (
              <article className="admin-user-row" key={user.id}>
                <div className="admin-user-identity">
                  <strong>{user.username}</strong>
                  <span>{user.email}</span>
                </div>
                <span className={`admin-role-badge role-${user.role.toLowerCase()}`}>{user.role}</span>
                <span className="admin-user-date">Joined {new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(user.createdAt))}</span>
                <button
                  className="button button-outline admin-delete-user"
                  type="button"
                  onClick={() => void handleDeleteUser(user)}
                  disabled={user.id === currentUserId}
                  title={user.id === currentUserId ? 'You cannot delete your own account' : `Delete ${user.username}`}
                >
                  Delete user
                </button>
              </article>
            ))}
          </div>
        ) : (
          <p>No accounts were found.</p>
        )}
      </section>
    </div>
  )
}
