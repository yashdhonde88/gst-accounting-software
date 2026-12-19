/** Maps Better Auth sign-in failures to clear user-facing guidance. */
export function formatSignInErrorMessage(error: {
  message?: string
  status?: number
}) {
  const message = error.message?.trim() ?? ''
  if (/invalid email or password/i.test(message)) {
    return 'Incorrect email or password.'
  }
  if (/invalid origin/i.test(message)) {
    return 'Origin mismatch: ensure BETTER_AUTH_URL matches this site URL.'
  }
  if (
    (error.status !== undefined && error.status >= 500) ||
    /internal server error|database|relation|migrate|econnrefused|failed query|does not exist/i.test(
      message,
    )
  ) {
    return 'Sign-in could not connect to the database. Verify DATABASE_URL and run `bun run db:migrate`.'
  }
  return message || 'Unable to sign in.'
}
