import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  isSuperAdminEmail,
  parseSuperAdminEmails,
} from '#/features/super-admin/super-admin-auth.ts'

describe('super-admin auth allowlist', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('parses comma-separated emails with trimming and lowercasing', () => {
    const parsed = parseSuperAdminEmails(
      ' Admin@BRHBooks.in , founder@example.com ,, ',
    )

    expect([...parsed]).toEqual(['admin@brhbooks.in', 'founder@example.com'])
  })

  it('fails closed when SUPER_ADMIN_EMAILS is unset or blank', () => {
    vi.stubEnv('SUPER_ADMIN_EMAILS', '')

    expect(isSuperAdminEmail('admin@brhbooks.in')).toBe(false)
    expect(isSuperAdminEmail(null)).toBe(false)
    expect(isSuperAdminEmail(undefined)).toBe(false)
  })

  it('matches case-insensitively against SUPER_ADMIN_EMAILS', () => {
    vi.stubEnv('SUPER_ADMIN_EMAILS', 'owner@brhbooks.in, ops@brhbooks.in')

    expect(isSuperAdminEmail('OWNER@brhbooks.in')).toBe(true)
    expect(isSuperAdminEmail('  ops@brhbooks.in  ')).toBe(true)
    expect(isSuperAdminEmail('user@brhbooks.in')).toBe(false)
  })
})
