export const MOBILE_AUTH_SCHEME = 'hisaabkro'

export function getMobileAuthScheme() {
  return MOBILE_AUTH_SCHEME
}

export function getMobileTrustedOrigins() {
  return [
    `${MOBILE_AUTH_SCHEME}://`,
    'exp://',
    'http://localhost:8081',
    'http://127.0.0.1:8081',
    'http://10.0.2.2:8081',
  ]
}

export function getVercelTrustedOrigins(
  env: Record<string, string | undefined> = process.env,
) {
  const hosts = [
    env.VERCEL_URL,
    env.VERCEL_BRANCH_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
  return hosts
    .map((host) => host?.trim())
    .filter((host): host is string => Boolean(host))
    .map((host) =>
      host.startsWith('http://') || host.startsWith('https://')
        ? host
        : `https://${host}`,
    )
}

export function mergeTrustedOrigins(
  baseOrigins: Array<string>,
  extraOrigins: Array<string>,
) {
  return [...new Set([...baseOrigins, ...extraOrigins])]
}
