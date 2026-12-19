import { describe, expect, test } from 'vitest'

import { formatSignInErrorMessage } from '#/features/auth/sign-in-error.ts'

describe('formatSignInErrorMessage', () => {
  test('maps invalid password, origin mismatch, and DB/500 failures cleanly', () => {
    expect(
      formatSignInErrorMessage({ message: 'Invalid email or password' }),
    ).toBe('Incorrect email or password.')

    expect(formatSignInErrorMessage({ message: 'Invalid origin' })).toContain(
      'BETTER_AUTH_URL',
    )

    expect(formatSignInErrorMessage({ status: 500 })).toContain('db:migrate')

    expect(formatSignInErrorMessage({})).toBe('Unable to sign in.')
  })
})
