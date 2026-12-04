const API_ROOT = '/api'
const REFRESH_TOKEN_KEY = 'novelnote.refreshToken'

let accessToken = null
let refreshInFlight = null

export function getStoredRefreshToken() {
  return window.sessionStorage.getItem(REFRESH_TOKEN_KEY)
}

export function saveTokens(tokens) {
  accessToken = tokens.accessToken
  window.sessionStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken)
}

export function clearTokens() {
  accessToken = null
  window.sessionStorage.removeItem(REFRESH_TOKEN_KEY)
}

export async function renewSession() {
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

export async function apiRequest(path, { method = 'GET', body, authenticated = true, retry = true } = {}) {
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
