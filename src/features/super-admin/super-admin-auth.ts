/** Parses comma-separated Super Admin emails from `SUPER_ADMIN_EMAILS`. */
export function parseSuperAdminEmails(
  raw: string | undefined = process.env.SUPER_ADMIN_EMAILS,
): Set<string> {
  if (!raw) return new Set()
  return new Set(
    raw
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  )
}

/** Returns true only when `email` matches an entry in `SUPER_ADMIN_EMAILS`. */
export function isSuperAdminEmail(
  email: string | null | undefined,
  allowlist: Set<string> = parseSuperAdminEmails(),
): boolean {
  const normalized = email?.trim().toLowerCase()
  if (!normalized) return false
  return allowlist.has(normalized)
}
