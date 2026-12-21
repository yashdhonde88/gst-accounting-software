import { describe, expect, test } from 'vitest'

import {
  appNav,
  filterAppNav,
  isAppNavPathActive,
  isAppNavSubGroup,
} from '#/features/app-shell/data/app-shell-nav.ts'
import type { AppNavSection } from '#/features/app-shell/data/app-shell-nav.ts'

/** Every icon in the sidebar, labelled by where it is rendered. */
function iconUsages(sections: Array<AppNavSection>) {
  return sections.flatMap((section) =>
    section.kind === 'link'
      ? [{ icon: section.icon, label: section.label }]
      : [
          { icon: section.icon, label: `${section.label} (group)` },
          ...section.items.flatMap((entry) =>
            isAppNavSubGroup(entry)
              ? [
                  {
                    icon: entry.icon,
                    label: `${section.label} › ${entry.label} (group)`,
                  },
                  ...entry.items.map((item) => ({
                    icon: item.icon,
                    label: `${section.label} › ${entry.label} › ${item.label}`,
                  })),
                ]
              : [
                  {
                    icon: entry.icon,
                    label: `${section.label} › ${entry.label}`,
                  },
                ],
          ),
        ],
  )
}

describe('appNav icons', () => {
  test('no icon is reused anywhere in the sidebar', () => {
    const seen = new Map<unknown, string>()
    const duplicates: Array<string> = []

    for (const usage of iconUsages(appNav)) {
      const previous = seen.get(usage.icon)
      if (previous) {
        duplicates.push(`${usage.label} reuses the icon from ${previous}`)
        continue
      }
      seen.set(usage.icon, usage.label)
    }

    expect(duplicates).toEqual([])
  })

  test('a group never reuses the icon of one of its own children', () => {
    const collisions = appNav
      .filter((section) => section.kind === 'group')
      .flatMap((section) =>
        section.items.flatMap((entry) =>
          isAppNavSubGroup(entry)
            ? [
                ...(entry.icon === section.icon
                  ? [`${section.label} › ${entry.label}`]
                  : []),
                ...entry.items
                  .filter(
                    (item) =>
                      item.icon === entry.icon || item.icon === section.icon,
                  )
                  .map(
                    (item) =>
                      `${section.label} › ${entry.label} › ${item.label}`,
                  ),
              ]
            : entry.icon === section.icon
              ? [`${section.label} › ${entry.label}`]
              : [],
        ),
      )

    expect(collisions).toEqual([])
  })
})

describe('Masters submenus', () => {
  test('includes Inventory and Account groups with all required account master entries', () => {
    expect(
      appNav.some(
        (section) => section.kind === 'group' && section.label === 'Inventory',
      ),
    ).toBe(false)

    const masters = appNav.find(
      (section) => section.kind === 'group' && section.label === 'Masters',
    )
    expect(masters?.kind).toBe('group')
    if (!masters || masters.kind !== 'group') return

    const inventory = masters.items.find(
      (entry) => isAppNavSubGroup(entry) && entry.label === 'Inventory',
    )
    const account = masters.items.find(
      (entry) => isAppNavSubGroup(entry) && entry.label === 'Account',
    )

    expect(inventory && isAppNavSubGroup(inventory)).toBe(true)
    if (inventory && isAppNavSubGroup(inventory)) {
      expect(inventory.items.map((item) => item.label)).toEqual([
        'Items',
        'Godowns',
        'Stock',
      ])
    }

    expect(account && isAppNavSubGroup(account)).toBe(true)
    if (account && isAppNavSubGroup(account)) {
      expect(account.items.map((item) => item.label)).toEqual([
        'Customer',
        'Supplier',
        'Expenses',
        'Bank account / Current account',
        'Main account / Loan account',
      ])
    }
  })

  test('matches search-scoped master items accurately for active highlights', () => {
    expect(
      isAppNavPathActive(
        '/app/masters/parties',
        '/app/masters/parties',
        { type: 'customer' },
        { type: 'customer' },
      ),
    ).toBe(true)
    expect(
      isAppNavPathActive(
        '/app/masters/parties',
        '/app/masters/parties',
        { type: 'supplier' },
        { type: 'customer' },
      ),
    ).toBe(false)
    expect(
      isAppNavPathActive(
        '/app/masters/chart-of-accounts',
        '/app/masters/chart-of-accounts',
        undefined,
        { group: 'bank' },
      ),
    ).toBe(false)
    expect(
      isAppNavPathActive(
        '/app/masters/chart-of-accounts',
        '/app/masters/chart-of-accounts',
        { group: 'bank' },
        { group: 'bank' },
      ),
    ).toBe(true)
  })
})

describe('Accounts section', () => {
  test('replaces Payments & banking with Receipt, Payment, and Expenses', () => {
    expect(
      appNav.some(
        (section) =>
          section.kind === 'group' && section.label === 'Payments & banking',
      ),
    ).toBe(false)

    const accounts = appNav.find(
      (section) => section.kind === 'group' && section.label === 'Accounts',
    )
    expect(accounts?.kind).toBe('group')
    if (!accounts || accounts.kind !== 'group') return

    expect(accounts.items.map((item) => item.label)).toEqual([
      'Receipt',
      'Payment',
      'Expenses',
    ])
    expect(
      isAppNavPathActive('/app/payments', '/app/payments', {
        mode: 'receipts',
      }),
    ).toBe(true)
    expect(
      isAppNavPathActive(
        '/app/payments',
        '/app/payments',
        { mode: 'payments' },
        { mode: 'payments' },
      ),
    ).toBe(true)
    expect(
      isAppNavPathActive(
        '/app/payments',
        '/app/payments',
        { mode: 'receipts' },
        { mode: 'payments' },
      ),
    ).toBe(false)
  })
})

describe('Ask AI entry', () => {
  test('sits at the top of the sidebar for members who can view reports', () => {
    expect(filterAppNav(appNav, ['view_reports'])[0]).toMatchObject({
      label: 'Ask AI',
      path: '/app/assistant',
    })
    expect(
      filterAppNav(appNav, ['post_sales']).some(
        (section) => section.kind === 'link' && section.path === '/app/assistant',
      ),
    ).toBe(false)
  })
})
