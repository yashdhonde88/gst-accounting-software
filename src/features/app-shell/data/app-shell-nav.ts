import type { LucideIcon } from 'lucide-react'
import {
  ArchiveIcon,
  BanknoteIcon,
  BookOpenIcon,
  BookUserIcon,
  BoxIcon,
  BoxesIcon,
  BriefcaseBusinessIcon,
  Building2Icon,
  BuildingIcon,
  ClipboardListIcon,
  ContactIcon,
  CreditCardIcon,
  CuboidIcon,
  DatabaseIcon,
  FileBarChartIcon,
  FileSignatureIcon,
  FileTextIcon,
  LandmarkIcon,
  LayersIcon,
  LayoutDashboardIcon,
  ListTreeIcon,
  PackageCheckIcon,
  PackageIcon,
  ReceiptIcon,
  ReceiptIndianRupeeIcon,
  ReceiptTextIcon,
  Repeat2Icon,
  ScaleIcon,
  ScanTextIcon,
  Settings2Icon,
  ShoppingCartIcon,
  SparklesIcon,
  StoreIcon,
  TrendingUpIcon,
  TruckIcon,
  Undo2Icon,
  UploadIcon,
  UserRoundIcon,
  UsersIcon,
  WalletIcon,
  WarehouseIcon,
  WrenchIcon,
} from 'lucide-react'

import type { Capability } from '#/features/companies/membership-service.ts'

export type AppNavPath =
  | '/app/dashboard'
  | '/app/assistant'
  | '/app/masters/chart-of-accounts'
  | '/app/masters/companies'
  | '/app/masters/company-profile'
  | '/app/masters/parties'
  | '/app/masters/items'
  | '/app/masters/godowns'
  | '/app/accounting/journal'
  | '/app/sales'
  | '/app/sales/documents'
  | '/app/sales/recurring'
  | '/app/purchases'
  | '/app/purchase-orders'
  | '/app/purchase-grns'
  | '/app/payments'
  | '/app/bank-reconciliation'
  | '/app/expenses'
  | '/app/returns'
  | '/app/inventory'
  | '/app/imports'
  | '/app/ocr'
  | '/app/reports'
  | '/app/settings'

export type AppNavItem = {
  label: string
  path: AppNavPath
  search?: Record<string, string>
  icon: LucideIcon
  requiredCapability?: Capability
}

export type AppNavSubGroup = {
  kind: 'group'
  label: string
  icon: LucideIcon
  items: [AppNavItem, ...Array<AppNavItem>]
}

export type AppNavGroupChild = AppNavItem | AppNavSubGroup

export type AppNavSection =
  | ({ kind: 'link' } & AppNavItem)
  | {
      kind: 'group'
      label: string
      icon: LucideIcon
      items: [AppNavGroupChild, ...Array<AppNavGroupChild>]
    }

export function isAppNavSubGroup(
  entry: AppNavGroupChild,
): entry is AppNavSubGroup {
  return 'kind' in entry
}

export function navItemKey(item: Pick<AppNavItem, 'path' | 'search'>): string {
  if (!item.search) return item.path
  const params = new URLSearchParams(
    Object.entries(item.search).sort(([a], [b]) => a.localeCompare(b)),
  ).toString()
  return params ? `${item.path}?${params}` : item.path
}

export const appNav: Array<AppNavSection> = [
  {
    kind: 'link',
    label: 'Ask AI',
    path: '/app/assistant',
    icon: SparklesIcon,
    requiredCapability: 'view_reports',
  },
  {
    kind: 'link',
    label: 'Dashboard',
    path: '/app/dashboard',
    icon: LayoutDashboardIcon,
  },
  {
    kind: 'group',
    label: 'Sales',
    icon: TrendingUpIcon,
    items: [
      { label: 'Sales invoices', path: '/app/sales', icon: FileTextIcon },
      {
        label: 'Quotations & orders',
        path: '/app/sales/documents',
        icon: FileSignatureIcon,
      },
      {
        label: 'Recurring invoices',
        path: '/app/sales/recurring',
        icon: Repeat2Icon,
      },
      { label: 'Returns', path: '/app/returns', icon: Undo2Icon },
    ],
  },
  {
    kind: 'group',
    label: 'Purchase',
    icon: ShoppingCartIcon,
    items: [
      { label: 'Purchase bills', path: '/app/purchases', icon: ReceiptIcon },
      { label: 'Scanned bills', path: '/app/ocr', icon: ScanTextIcon },
      {
        label: 'Purchase orders',
        path: '/app/purchase-orders',
        icon: ClipboardListIcon,
      },
      {
        label: 'Goods receipt (GRN)',
        path: '/app/purchase-grns',
        icon: PackageCheckIcon,
      },
    ],
  },
  {
    kind: 'group',
    label: 'Payments & banking',
    icon: WalletIcon,
    items: [
      {
        label: 'Receipts & payments',
        path: '/app/payments',
        icon: BanknoteIcon,
      },
      {
        label: 'Bank reconciliation',
        path: '/app/bank-reconciliation',
        icon: LandmarkIcon,
        requiredCapability: 'reconcile_bank',
      },
      { label: 'Expenses', path: '/app/expenses', icon: CreditCardIcon },
    ],
  },
  {
    kind: 'group',
    label: 'Inventory',
    icon: BoxesIcon,
    items: [
      { label: 'Items', path: '/app/masters/items', icon: PackageIcon },
      { label: 'Godowns', path: '/app/masters/godowns', icon: WarehouseIcon },
      { label: 'Stock', path: '/app/inventory', icon: LayersIcon },
    ],
  },
  {
    kind: 'group',
    label: 'Parties',
    icon: UsersIcon,
    items: [
      {
        label: 'Customers & suppliers',
        path: '/app/masters/parties',
        icon: ContactIcon,
      },
    ],
  },
  {
    kind: 'group',
    label: 'GST & reports',
    icon: ReceiptIndianRupeeIcon,
    items: [
      { label: 'Reports', path: '/app/reports', icon: FileBarChartIcon },
      { label: 'Journal', path: '/app/accounting/journal', icon: BookOpenIcon },
    ],
  },
  {
    kind: 'group',
    label: 'Masters',
    icon: DatabaseIcon,
    items: [
      {
        kind: 'group',
        label: 'Inventory',
        icon: ArchiveIcon,
        items: [
          { label: 'Items', path: '/app/masters/items', icon: BoxIcon },
          { label: 'Godowns', path: '/app/masters/godowns', icon: StoreIcon },
          { label: 'Stock', path: '/app/inventory', icon: CuboidIcon },
        ],
      },
      {
        kind: 'group',
        label: 'Account',
        icon: BookUserIcon,
        items: [
          {
            label: 'Customer',
            path: '/app/masters/parties',
            search: { type: 'customer' },
            icon: UserRoundIcon,
          },
          {
            label: 'Supplier',
            path: '/app/masters/parties',
            search: { type: 'supplier' },
            icon: TruckIcon,
          },
          {
            label: 'Expenses',
            path: '/app/masters/chart-of-accounts',
            search: { group: 'expense' },
            icon: ReceiptTextIcon,
          },
          {
            label: 'Bank account / Current account',
            path: '/app/masters/chart-of-accounts',
            search: { group: 'bank' },
            icon: BuildingIcon,
          },
          {
            label: 'Main account / Loan account',
            path: '/app/masters/chart-of-accounts',
            search: { group: 'main_loan' },
            icon: ScaleIcon,
          },
        ],
      },
      {
        label: 'Chart of accounts',
        path: '/app/masters/chart-of-accounts',
        icon: ListTreeIcon,
      },
      {
        label: 'Company profile',
        path: '/app/masters/company-profile',
        icon: Building2Icon,
      },
      {
        label: 'Companies',
        path: '/app/masters/companies',
        icon: BriefcaseBusinessIcon,
      },
    ],
  },
  {
    kind: 'group',
    label: 'Utilities',
    icon: WrenchIcon,
    items: [{ label: 'Import data', path: '/app/imports', icon: UploadIcon }],
  },
  {
    kind: 'link',
    label: 'Settings',
    path: '/app/settings',
    icon: Settings2Icon,
  },
]

function flattenGroupChildren(
  items: ReadonlyArray<AppNavGroupChild>,
): Array<AppNavItem> {
  return items.flatMap((entry) =>
    isAppNavSubGroup(entry) ? entry.items : [entry],
  )
}

export const appNavItems: Array<AppNavItem> = appNav.flatMap((section) =>
  section.kind === 'link'
    ? [{ label: section.label, path: section.path, icon: section.icon }]
    : flattenGroupChildren(section.items),
)

export function filterAppNav(
  sections: Array<AppNavSection>,
  capabilities: Array<Capability>,
): Array<AppNavSection> {
  const capabilitySet = new Set(capabilities)

  function allowItem(item: AppNavItem) {
    return (
      !item.requiredCapability || capabilitySet.has(item.requiredCapability)
    )
  }

  return sections
    .map((section) => {
      if (section.kind === 'link') {
        return allowItem(section) ? section : null
      }

      const items = section.items
        .map((child): AppNavGroupChild | null => {
          if (isAppNavSubGroup(child)) {
            const subItems = child.items.filter(allowItem)
            if (subItems.length === 0) return null
            return {
              ...child,
              items: subItems as [AppNavItem, ...Array<AppNavItem>],
            }
          }
          return allowItem(child) ? child : null
        })
        .filter((child): child is AppNavGroupChild => child !== null)

      if (items.length === 0) return null

      return {
        ...section,
        items: items as [AppNavGroupChild, ...Array<AppNavGroupChild>],
      }
    })
    .filter((section): section is AppNavSection => section !== null)
}

function searchRecord(search: unknown): Record<string, unknown> {
  return search && typeof search === 'object'
    ? (search as Record<string, unknown>)
    : {}
}

export function isAppNavPathActive(
  pathname: string,
  path: AppNavPath,
  itemSearch?: Record<string, string>,
  currentSearch?: unknown,
) {
  const normalizedPathname = pathname.replace(/\/$/, '') || '/'
  const search = searchRecord(currentSearch)

  if (itemSearch) {
    if (normalizedPathname !== path) return false
    return Object.entries(itemSearch).every(
      ([key, value]) => search[key] === value,
    )
  }

  if (path === '/app/sales') {
    return (
      normalizedPathname === path ||
      (normalizedPathname.startsWith('/app/sales/') &&
        !normalizedPathname.startsWith('/app/sales/documents') &&
        !normalizedPathname.startsWith('/app/sales/recurring'))
    )
  }

  if (path === '/app/sales/documents' || path === '/app/sales/recurring') {
    return (
      normalizedPathname === path || normalizedPathname.startsWith(`${path}/`)
    )
  }

  if (path === '/app/purchases') {
    return (
      normalizedPathname === path || normalizedPathname.startsWith(`${path}/`)
    )
  }

  if (path === '/app/masters/chart-of-accounts') {
    return normalizedPathname === path && !search.group
  }

  if (path === '/app/masters/parties') {
    return (
      normalizedPathname === path &&
      search.type !== 'customer' &&
      search.type !== 'supplier'
    )
  }

  // Sibling routes under /app/masters/ must not prefix-match each other.
  if (path.startsWith('/app/masters/')) {
    return normalizedPathname === path
  }

  return (
    normalizedPathname === path || normalizedPathname.startsWith(`${path}/`)
  )
}

export function navLinkActiveOptions(
  path: AppNavPath,
  itemSearch?: Record<string, string>,
) {
  if (itemSearch) {
    return { exact: true, includeSearch: true } as const
  }

  if (
    path === '/app/sales' ||
    path === '/app/sales/documents' ||
    path === '/app/purchases'
  ) {
    return undefined
  }

  return { exact: true } as const
}
