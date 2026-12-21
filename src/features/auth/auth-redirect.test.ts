// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest'

import {
  buildAuthRedirectSearch,
  clearAuthReturnPath,
  consumeAuthReturnPath,
  notifyAuthStateChanged,
  parseInternalPath,
  peekAuthReturnPath,
  readRedirectFromSearch,
  sanitizeRedirectPath,
  saveAuthReturnPath,
  shouldReturnDirectlyAfterSignup,
  subscribeAuthStateChanged,
} from '#/features/auth/auth-redirect.ts'

describe('auth-redirect', () => {
  afterEach(() => {
    clearAuthReturnPath()
  })

  test('allows safe internal paths and rejects open redirects or auth-page loops', () => {
    expect(sanitizeRedirectPath('/app/reports?fy=2026')).toBe(
      '/app/reports?fy=2026',
    )
    expect(sanitizeRedirectPath('/tools/gst-calculator')).toBe(
      '/tools/gst-calculator',
    )
    expect(sanitizeRedirectPath('https://evil.example/steal')).toBe(
      '/app/dashboard',
    )
    expect(sanitizeRedirectPath('//evil.example')).toBe('/app/dashboard')
    expect(sanitizeRedirectPath('/\\evil.example')).toBe('/app/dashboard')
    expect(sanitizeRedirectPath('/login?redirect=/app/sales')).toBe(
      '/app/dashboard',
    )
    expect(sanitizeRedirectPath('/signup')).toBe('/app/dashboard')
  })

  test('reads and builds sanitized search redirect params', () => {
    expect(readRedirectFromSearch({ redirect: '/accept-invite?token=abc' })).toBe(
      '/accept-invite?token=abc',
    )
    expect(readRedirectFromSearch({ next: '/app/sales/new' })).toBe(
      '/app/sales/new',
    )
    expect(readRedirectFromSearch({ redirect: '//evil.com' })).toBeUndefined()
    expect(buildAuthRedirectSearch('/app')).toBeUndefined()
    expect(buildAuthRedirectSearch('/app/reports')).toEqual({
      redirect: '/app/reports',
    })
  })

  test('parses internal paths with query and hash cleanly', () => {
    expect(
      parseInternalPath('/accept-invite?token=xyz&from=email#confirm'),
    ).toEqual({
      to: '/accept-invite',
      search: { token: 'xyz', from: 'email' },
      hash: 'confirm',
    })
  })

  test('stores, expires, and consumes transient tool return paths', () => {
    saveAuthReturnPath('/tools/gst-calculator?amount=1000')
    expect(peekAuthReturnPath(Date.now())).toBe(
      '/tools/gst-calculator?amount=1000',
    )
    expect(consumeAuthReturnPath(Date.now())).toBe(
      '/tools/gst-calculator?amount=1000',
    )
    expect(peekAuthReturnPath(Date.now())).toBeUndefined()

    saveAuthReturnPath('/tools/gstin-validator')
    expect(peekAuthReturnPath(Date.now() + 20 * 60_000)).toBeUndefined()
  })

  test('identifies tools, invites, and pricing as direct post-signup destinations', () => {
    expect(shouldReturnDirectlyAfterSignup('/tools')).toBe(true)
    expect(shouldReturnDirectlyAfterSignup('/tools/gst-calculator')).toBe(true)
    expect(shouldReturnDirectlyAfterSignup('/accept-invite?token=abc')).toBe(
      true,
    )
    expect(shouldReturnDirectlyAfterSignup('/pricing')).toBe(true)
    expect(shouldReturnDirectlyAfterSignup('/app/reports')).toBe(false)
  })

  test('broadcasts auth state transitions to listeners', () => {
    const events: Array<boolean> = []
    const unsubscribe = subscribeAuthStateChanged((hasSession) => {
      events.push(hasSession)
    })

    notifyAuthStateChanged(true)
    notifyAuthStateChanged(false)
    unsubscribe()
    notifyAuthStateChanged(true)

    expect(events).toEqual([true, false])
  })
})
