import { createFileRoute } from '@tanstack/react-router'

import { AccountsPage } from '#/features/payments/components/accounts-page.tsx'

export const Route = createFileRoute('/app/accounts')({
  component: AccountsRoute,
})

function AccountsRoute() {
  return <AccountsPage />
}
