const AUTH_RETURN_STORAGE_KEY = 'brhbooks.auth-return'
const AUTH_RETURN_TTL_MS = 15 * 60_000
const AUTH_STATE_EVENT = 'brh:auth-state-changed'

const DISALLOWED_REDIRECT_PREFIXES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
]

/** Restricts post-auth redirects to safe in-app relative paths outside auth screens. */
export function sanitizeRedirectPath(
  target: string | null | undefined,
  fallback = '/app/dashboard',
): string {
  const trimmed = target?.trim()
  if (!trimmed) return fallback
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback
  }
  if (/[\r\n\0]/.test(trimmed)) {
    return fallback
  }
  const pathname = trimmed.split(/[?#]/, 1)[0] ?? trimmed
  if (
    DISALLOWED_REDIRECT_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return fallback
  }
  return trimmed
}

/** Splits a sanitized internal path into TanStack Router pathname, search, and hash. */
export function parseInternalPath(
  target: string | null | undefined,
  fallback = '/app/dashboard',
): {
  to: '/'
  search?: Record<string, string>
  hash?: string
} {
  const safe = sanitizeRedirectPath(target, fallback)
  const url = new URL(safe, 'http://app.local')
  const searchEntries = Array.from(url.searchParams.entries())
  return {
    to: url.pathname as '/',
    ...(searchEntries.length > 0
      ? { search: Object.fromEntries(searchEntries) }
      : {}),
    ...(url.hash ? { hash: url.hash.slice(1) } : {}),
  }
}

/** Extracts an optional `redirect` or `next` target from router search params. */
export function readRedirectFromSearch(
  search: unknown,
): string | undefined {
  if (!search || typeof search !== 'object') return undefined
  const record = search as Record<string, unknown>
  const candidate =
    typeof record.redirect === 'string'
      ? record.redirect
      : typeof record.next === 'string'
        ? record.next
        : undefined
  if (!candidate) return undefined
  const sanitized = sanitizeRedirectPath(candidate, '')
  return sanitized || undefined
}

/** Builds a `/login` or `/signup` search object preserving safe return paths. */
export function buildAuthRedirectSearch(
  target: string | null | undefined,
): { redirect?: string } | undefined {
  const sanitized = sanitizeRedirectPath(target, '')
  if (!sanitized || sanitized === '/app' || sanitized === '/app/') {
    return undefined
  }
  return { redirect: sanitized }
}

/** Persists a transient tool/page return path for auth links without altering hrefs. */
export function saveAuthReturnPath(path?: string): void {
  if (typeof window === 'undefined') return
  const candidate = path ?? `${window.location.pathname}${window.location.search}`
  const sanitized = sanitizeRedirectPath(candidate, '')
  if (!sanitized) return
  try {
    window.sessionStorage.setItem(
      AUTH_RETURN_STORAGE_KEY,
      JSON.stringify({ path: sanitized, savedAt: Date.now() }),
    )
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function peekAuthReturnPath(now = Date.now()): string | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    const raw = window.sessionStorage.getItem(AUTH_RETURN_STORAGE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as { path?: unknown; savedAt?: unknown }
    if (
      typeof parsed.path !== 'string' ||
      typeof parsed.savedAt !== 'number' ||
      now - parsed.savedAt > AUTH_RETURN_TTL_MS
    ) {
      window.sessionStorage.removeItem(AUTH_RETURN_STORAGE_KEY)
      return undefined
    }
    const sanitized = sanitizeRedirectPath(parsed.path, '')
    return sanitized || undefined
  } catch {
    return undefined
  }
}

export function consumeAuthReturnPath(now = Date.now()): string | undefined {
  const path = peekAuthReturnPath(now)
  clearAuthReturnPath()
  return path
}

export function clearAuthReturnPath(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(AUTH_RETURN_STORAGE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

/** Returns true when post-signup navigation should return to an unlocked tool or invite rather than onboarding. */
export function shouldReturnDirectlyAfterSignup(
  destination: string,
): boolean {
  const pathname = destination.split(/[?#]/, 1)[0] ?? destination
  return (
    pathname === '/tools' ||
    pathname.startsWith('/tools/') ||
    pathname === '/accept-invite' ||
    pathname === '/pricing'
  )
}

/** Broadcasts sign-in / sign-out state changes so marketing headers stay in sync immediately. */
export function notifyAuthStateChanged(hasSession: boolean): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent<{ hasSession: boolean }>(AUTH_STATE_EVENT, {
      detail: { hasSession },
    }),
  )
}

export function subscribeAuthStateChanged(
  listener: (hasSession: boolean) => void,
): () => void {
  if (typeof window === 'undefined') return () => undefined
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<{ hasSession?: boolean }>).detail
    if (typeof detail.hasSession === 'boolean') {
      listener(detail.hasSession)
    }
  }
  window.addEventListener(AUTH_STATE_EVENT, handler)
  return () => window.removeEventListener(AUTH_STATE_EVENT, handler)
}
