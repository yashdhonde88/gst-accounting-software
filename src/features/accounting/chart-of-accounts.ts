import { DomainError } from '#/lib/domain-error.ts'
import type { BusinessType } from '#/features/companies/company-service.ts'

export type LedgerAccountType =
  'asset' | 'liability' | 'equity' | 'income' | 'expense'

export type LedgerAccountMasterGroup = 'bank' | 'main_loan' | 'expense'

export type LedgerAccountPreset =
  | 'bank'
  | 'loan'
  | 'main'
  | 'expense'
  | 'income'

export const LEDGER_ACCOUNT_PRESETS: Record<
  LedgerAccountPreset,
  {
    label: string
    accountType: LedgerAccountType
    codeBase: number
    description: string
    placeholder: string
  }
> = {
  bank: {
    label: 'Bank account / Current account',
    accountType: 'asset',
    codeBase: 1011,
    description: 'Bank, current, savings, cash, or overdraft accounts.',
    placeholder: 'e.g. HDFC Current A/c',
  },
  loan: {
    label: 'Loan account',
    accountType: 'liability',
    codeBase: 2200,
    description: 'Business loans, term loans, or OD borrowings.',
    placeholder: 'e.g. SBI Term Loan',
  },
  main: {
    label: 'Main account / Capital account',
    accountType: 'equity',
    codeBase: 3010,
    description: 'Owner capital, drawings, or main control accounts.',
    placeholder: 'e.g. Owner Capital A/c',
  },
  expense: {
    label: 'Expense account',
    accountType: 'expense',
    codeBase: 5400,
    description: 'Rent, salary, electricity, freight, or indirect expenses.',
    placeholder: 'e.g. Office Rent',
  },
  income: {
    label: 'Income account',
    accountType: 'income',
    codeBase: 4100,
    description: 'Other operating income, commission, or interest received.',
    placeholder: 'e.g. Commission Income',
  },
}

export type LedgerAccountSystemKey =
  | 'sales'
  | 'purchase'
  | 'cash'
  | 'bank'
  | 'customer_receivable'
  | 'supplier_payable'
  | 'input_gst'
  | 'output_gst'
  | 'stock_in_hand'
  | 'expenses'
  | 'cogs'
  | 'opening_balance'
  | 'stock_adjustment'
  | 'rcm_gst_payable'

export type LedgerAccountRecord = {
  id: string
  companyId: string
  code: string
  name: string
  accountType: LedgerAccountType
  systemKey: LedgerAccountSystemKey | null
  isSystem: boolean
  createdAt: Date
}

export type SetupChartOfAccountsInput = {
  companyId: string
  businessType: BusinessType
}

export interface LedgerAccountRepository {
  listByCompanyId: (companyId: string) => Promise<Array<LedgerAccountRecord>>
  createMany: (
    accounts: Array<LedgerAccountRecord>,
  ) => Promise<Array<LedgerAccountRecord>>
}

export class ChartAlreadySetupError extends DomainError {
  constructor(companyId: string) {
    super(`Chart of accounts already exists for company: ${companyId}`)
    this.name = 'ChartAlreadySetupError'
  }
}

export class LedgerAccountDuplicateError extends DomainError {
  constructor(message: string) {
    super(message)
    this.name = 'LedgerAccountDuplicateError'
  }
}

export type CreateLedgerAccountInput = {
  companyId: string
  code: string
  name: string
  accountType: LedgerAccountType
}

type LedgerTemplate = {
  code: string
  name: string
  accountType: LedgerAccountType
  systemKey: LedgerAccountSystemKey
}

const sharedLedgers: Array<LedgerTemplate> = [
  { code: '1000', name: 'Cash', accountType: 'asset', systemKey: 'cash' },
  { code: '1010', name: 'Bank', accountType: 'asset', systemKey: 'bank' },
  {
    code: '1100',
    name: 'Customer Receivable',
    accountType: 'asset',
    systemKey: 'customer_receivable',
  },
  {
    code: '1200',
    name: 'Input GST',
    accountType: 'asset',
    systemKey: 'input_gst',
  },
  {
    code: '2000',
    name: 'Supplier Payable',
    accountType: 'liability',
    systemKey: 'supplier_payable',
  },
  {
    code: '2100',
    name: 'Output GST',
    accountType: 'liability',
    systemKey: 'output_gst',
  },
  {
    code: '3000',
    name: 'Opening Balance',
    accountType: 'equity',
    systemKey: 'opening_balance',
  },
  { code: '4000', name: 'Sales', accountType: 'income', systemKey: 'sales' },
  {
    code: '5000',
    name: 'Expenses',
    accountType: 'expense',
    systemKey: 'expenses',
  },
]

const inventoryLedgers: Array<LedgerTemplate> = [
  {
    code: '1300',
    name: 'Stock In Hand',
    accountType: 'asset',
    systemKey: 'stock_in_hand',
  },
  {
    code: '5100',
    name: 'Purchase',
    accountType: 'expense',
    systemKey: 'purchase',
  },
  {
    code: '5200',
    name: 'Cost of Goods Sold',
    accountType: 'expense',
    systemKey: 'cogs',
  },
  {
    code: '5300',
    name: 'Stock Adjustment',
    accountType: 'expense',
    systemKey: 'stock_adjustment',
  },
]

/**
 * Ledgers most companies never need. They are not part of a new chart and are
 * created by `ensureSystemLedger` the first time a posting uses them.
 */
const onDemandLedgers: Array<LedgerTemplate> = [
  {
    code: '2110',
    name: 'GST Payable (Reverse Charge)',
    accountType: 'liability',
    systemKey: 'rcm_gst_payable',
  },
]

function templatesForBusinessType(
  businessType: BusinessType,
): Array<LedgerTemplate> {
  if (businessType === 'services') {
    return sharedLedgers
  }

  return [...sharedLedgers, ...inventoryLedgers].sort((left, right) =>
    left.code.localeCompare(right.code),
  )
}

function accountsFromTemplates(
  companyId: string,
  templates: Array<LedgerTemplate>,
  takenCodes: Set<string>,
): Array<LedgerAccountRecord> {
  const createdAt = new Date()

  return templates.map((template) => {
    let code = template.code
    while (takenCodes.has(code)) {
      code = String(Number(code) + 1)
    }
    takenCodes.add(code)

    return {
      id: crypto.randomUUID(),
      companyId,
      code,
      name: template.name,
      accountType: template.accountType,
      systemKey: template.systemKey,
      isSystem: true,
      createdAt,
    }
  })
}

export async function setupDefaultChartOfAccounts(
  repository: LedgerAccountRepository,
  input: SetupChartOfAccountsInput,
): Promise<Array<LedgerAccountRecord>> {
  const existingAccounts = await repository.listByCompanyId(input.companyId)

  if (existingAccounts.length > 0) {
    throw new ChartAlreadySetupError(input.companyId)
  }

  return repository.createMany(
    accountsFromTemplates(
      input.companyId,
      templatesForBusinessType(input.businessType),
      new Set(),
    ),
  )
}

/**
 * Adds any default system ledger an existing company lacks (for example the
 * Opening Balance ledger, which companies set up before it existed do not
 * have). Returns the company's full chart.
 */
export async function ensureSystemLedgers(
  repository: LedgerAccountRepository,
  input: SetupChartOfAccountsInput,
): Promise<Array<LedgerAccountRecord>> {
  const existingAccounts = await repository.listByCompanyId(input.companyId)
  const existingKeys = new Set(
    existingAccounts.map((account) => account.systemKey),
  )
  const missing = templatesForBusinessType(input.businessType).filter(
    (template) => !existingKeys.has(template.systemKey),
  )

  if (missing.length === 0) {
    return existingAccounts
  }

  const created = await repository.createMany(
    accountsFromTemplates(
      input.companyId,
      missing,
      new Set(existingAccounts.map((account) => account.code)),
    ),
  )

  return [...existingAccounts, ...created]
}

export class UnknownSystemLedgerError extends DomainError {
  constructor(systemKey: string) {
    super(`No default ledger exists for system key: ${systemKey}`)
    this.name = 'UnknownSystemLedgerError'
  }
}

/**
 * Returns the company's ledger for `systemKey`, creating it from the default
 * template first when the company was set up before that ledger existed.
 */
export async function ensureSystemLedger(
  repository: LedgerAccountRepository,
  companyId: string,
  systemKey: LedgerAccountSystemKey,
): Promise<LedgerAccountRecord> {
  const existingAccounts = await repository.listByCompanyId(companyId)
  const existing = existingAccounts.find(
    (account) => account.systemKey === systemKey,
  )
  if (existing) {
    return existing
  }

  const template = [
    ...sharedLedgers,
    ...inventoryLedgers,
    ...onDemandLedgers,
  ].find(
    (entry) => entry.systemKey === systemKey,
  )
  if (!template) {
    throw new UnknownSystemLedgerError(systemKey)
  }

  try {
    const [created] = await repository.createMany(
      accountsFromTemplates(
        companyId,
        [template],
        new Set(existingAccounts.map((account) => account.code)),
      ),
    )
    return created
  } catch (error) {
    // Another request may have created it a moment ago (unique system key).
    const raced = (await repository.listByCompanyId(companyId)).find(
      (account) => account.systemKey === systemKey,
    )
    if (raced) {
      return raced
    }
    throw error
  }
}

export async function listLedgerAccountsByCompany(
  repository: LedgerAccountRepository,
  companyId: string,
): Promise<Array<LedgerAccountRecord>> {
  const accounts = await repository.listByCompanyId(companyId)

  return [...accounts].sort((left, right) =>
    left.code.localeCompare(right.code),
  )
}

const BANK_ACCOUNT_NAME_PATTERN =
  /\b(bank|current|savings|overdraft|cc\s*a\/c|od\s*a\/c|cash)\b/i
const MAIN_LOAN_NAME_PATTERN =
  /\b(loan|borrowing|capital|main|finance|mortgage|term\s*loan|od\s*loan)\b/i

function numericCode(code: string): number | null {
  const parsed = Number.parseInt(code.trim(), 10)
  return Number.isFinite(parsed) ? parsed : null
}

/** Filters chart-of-accounts ledgers into the Account master sub-sections. */
export function matchesLedgerAccountMasterGroup(
  account: Pick<LedgerAccountRecord, 'code' | 'name' | 'accountType' | 'systemKey'>,
  group: LedgerAccountMasterGroup,
): boolean {
  const code = numericCode(account.code)
  if (group === 'expense') {
    return account.accountType === 'expense'
  }
  if (group === 'bank') {
    if (account.systemKey === 'bank' || account.systemKey === 'cash') {
      return true
    }
    return (
      account.accountType === 'asset' &&
      ((code !== null && code >= 1000 && code < 1100) ||
        BANK_ACCOUNT_NAME_PATTERN.test(account.name))
    )
  }
  // main_loan: equity/capital/main accounts and loan liabilities
  if (account.accountType === 'equity') {
    return true
  }
  return (
    account.accountType === 'liability' &&
    ((code !== null && code >= 2200 && code < 3000) ||
      MAIN_LOAN_NAME_PATTERN.test(account.name))
  )
}

/** Suggests the next unused ledger code in the preset's standard range. */
export function nextLedgerCodeForPreset(
  accounts: ReadonlyArray<Pick<LedgerAccountRecord, 'code'>>,
  preset: LedgerAccountPreset,
): string {
  const taken = new Set(accounts.map((account) => account.code.trim()))
  let candidate = LEDGER_ACCOUNT_PRESETS[preset].codeBase
  while (taken.has(String(candidate))) {
    candidate += 1
  }
  return String(candidate)
}

export async function createCustomLedgerAccount(
  repository: LedgerAccountRepository,
  input: CreateLedgerAccountInput,
): Promise<LedgerAccountRecord> {
  const code = input.code.trim()
  const name = input.name.trim()
  if (!code) {
    throw new DomainError('Account code is required.')
  }
  if (!name) {
    throw new DomainError('Account name is required.')
  }

  const existing = await repository.listByCompanyId(input.companyId)
  if (existing.some((account) => account.code.trim() === code)) {
    throw new LedgerAccountDuplicateError(
      `Account code "${code}" is already in use.`,
    )
  }
  if (
    existing.some(
      (account) => account.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    throw new LedgerAccountDuplicateError(
      `An account named "${name}" already exists.`,
    )
  }

  const [created] = await repository.createMany([
    {
      id: crypto.randomUUID(),
      companyId: input.companyId,
      code,
      name,
      accountType: input.accountType,
      systemKey: null,
      isSystem: false,
      createdAt: new Date(),
    },
  ])
  return created
}
