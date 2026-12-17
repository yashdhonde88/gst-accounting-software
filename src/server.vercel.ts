import * as Sentry from '@sentry/tanstackstart-react'
import handler from '@tanstack/react-start/server-entry'

import { sentryPrivacyOptions } from '#/features/analytics/options.ts'

// Node/Vercel entry: wraps the TanStack Start handler with @sentry/tanstackstart-react
// instead of @sentry/cloudflare. Dormant until VITE_PUBLIC_SENTRY_DSN is set.
if (import.meta.env.VITE_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_PUBLIC_SENTRY_DSN,
    environment: import.meta.env.MODE,
    ...sentryPrivacyOptions,
  })
}

export default Sentry.wrapFetchWithSentry(handler)
