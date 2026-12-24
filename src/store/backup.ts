import type {
  Category,
  Item,
  ItemSummary,
  List,
  PriceRecord,
  Priority,
  ProductPrice,
  PurchaseHistory,
  Store,
  Unit,
} from '@/types'
import type { TemplateItem, UserTemplate } from '@/lib/templates'
import { migrateState, STORE_VERSION, type PersistedState } from './migrations'
import type { ImportDataInput } from './store-types'

// ─── validation ──────────────────────────────────────────────────────────────
// Parsers return the typed value or throw InvalidBackupError. They must keep accepting
// everything older versions of the app could have exported: free-text units, missing
// optional fields and references to categories/stores that were deleted.

export class InvalidBackupError extends Error {
  constructor(readonly path: string) {
    super(`Invalid backup at "${path}"`)
  }
}

type Parser<T> = (value: unknown, path: string) => T

function check<T>(isValid: (value: unknown) => boolean): Parser<T> {
  return (value, path) => {
    if (!isValid(value)) throw new InvalidBackupError(path)
    return value as T
  }
}

const string = check<string>((v) => typeof v === 'string')
const boolean = check<boolean>((v) => typeof v === 'boolean')
const number = check<number>((v) => Number.isFinite(v))
const integer = check<number>((v) => Number.isInteger(v))
const cents = check<number>((v) => Number.isInteger(v) && (v as number) >= 0)
const date = check<string>((v) => typeof v === 'string' && !Number.isNaN(Date.parse(v)))
const priority = check<Priority>((v) => v === 'LOW' || v === 'MEDIUM' || v === 'HIGH')
/** Legacy free-text units are valid: they are normalized on display by normalizeUnit(). */
const unit = check<Unit>((v) => typeof v === 'string')

/** `null` counts as absent. */
function optional<T>(parse: Parser<T>): Parser<T | undefined> {
  return (value, path) => (value === undefined || value === null ? undefined : parse(value, path))
}

function array<T>(parse: Parser<T>): Parser<T[]> {
  return (value, path) => {
    if (!Array.isArray(value)) throw new InvalidBackupError(path)
    return value.map((v, i) => parse(v, `${path}[${i}]`))
  }
}

/** Fields not listed in the shape are kept as they are. */
function record<T>(shape: { [K in keyof T]-?: Parser<T[K]> }): Parser<T> {
  return (value, path) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw new InvalidBackupError(path)
    }
    const result = { ...value } as T
    for (const key in shape) {
      const parsed = shape[key]((value as T)[key], `${path}.${key}`)
      if (parsed === undefined) delete result[key]
      else result[key] = parsed
    }
    return result
  }
}

const parseList = record<List>({
  id: string,
  name: string,
  description: optional(string),
  budget: optional(cents),
  isCompleted: boolean,
  createdAt: date,
  updatedAt: date,
})

const parseItem = record<Item>({
  id: string,
  listId: string,
  name: string,
  quantity: number,
  unit: optional(unit),
  estimatedPrice: optional(cents),
  actualPrice: optional(cents),
  categoryId: optional(string),
  storeId: optional(string),
  priority,
  isPurchased: boolean,
  order: optional(number),
  notes: optional(string),
  createdAt: date,
  updatedAt: date,
})

const parseCategory = record<Category>({
  id: string,
  name: string,
  icon: string,
  color: string,
  isDefault: boolean,
})

const parseHistory = record<PurchaseHistory>({
  id: string,
  listId: string,
  listName: string,
  totalEstimated: integer,
  totalActual: integer,
  itemCount: number,
  itemsSummary: array(
    record<ItemSummary>({
      name: string,
      quantity: number,
      unit: optional(unit),
      estimatedPrice: optional(cents),
      actualPrice: optional(cents),
      isPurchased: boolean,
      category: optional(string),
      storeId: optional(string),
    })
  ),
  completedAt: date,
})

const parseStore = record<Store>({
  id: string,
  name: string,
  color: optional(string),
  icon: optional(string),
  isDefault: boolean,
})

const parsePriceRecord = record<PriceRecord>({
  id: string,
  productName: string,
  productKey: string,
  storeId: string,
  price: cents,
  recordedAt: date,
})

const parseProductPrice = record<ProductPrice>({
  productKey: string,
  productName: string,
  storeId: string,
  price: cents,
  updatedAt: date,
})

const parseUserTemplate = record<UserTemplate>({
  id: string,
  name: string,
  description: optional(string),
  items: array(
    record<TemplateItem>({
      name: string,
      quantity: number,
      unit: optional(unit),
      categoryId: optional(string),
      priority,
    })
  ),
  createdAt: date,
})

interface BackupFile extends ImportDataInput {
  schemaVersion?: number
}

const parseBackupFile = record<BackupFile>({
  schemaVersion: optional(check<number>((v) => Number.isInteger(v) && (v as number) >= 0)),
  lists: array(parseList),
  items: array(parseItem),
  categories: array(parseCategory),
  history: array(parseHistory),
  stores: optional(array(parseStore)),
  priceHistory: optional(array(parsePriceRecord)),
  productPrices: optional(array(parseProductPrice)),
  userTemplates: optional(array(parseUserTemplate)),
})

// ─── import / export ─────────────────────────────────────────────────────────

/**
 * Backups exported before `schemaVersion` existed are identified by the fields they carry.
 * Assuming version 0 for all of them would rebuild `productPrices` from `priceHistory`,
 * undoing price edits and product merges (which never write to the history).
 */
function inferSchemaVersion(file: BackupFile): number {
  if (file.productPrices) return 5
  if (file.stores || file.priceHistory) return 4
  return 0
}

/**
 * Validates the content of a backup file and upgrades it to the current schema.
 * Throws InvalidBackupError when any record is malformed.
 */
export function parseBackup(raw: unknown): { data: ImportDataInput; schemaVersion: number } {
  const file = parseBackupFile(raw, 'backup')
  const schemaVersion = file.schemaVersion ?? inferSchemaVersion(file)
  const state = migrateState(file, schemaVersion)
  return {
    schemaVersion,
    data: {
      lists: state.lists,
      items: state.items,
      categories: state.categories,
      history: state.history,
      stores: state.stores,
      priceHistory: state.priceHistory,
      productPrices: state.productPrices,
      // From the file, not from the migrated state: the v6 step turns "absent" into [],
      // which would erase the current templates instead of preserving them.
      userTemplates: file.userTemplates,
    },
  }
}

export function buildBackup(state: PersistedState) {
  return {
    version: 2,
    schemaVersion: STORE_VERSION,
    exportedAt: new Date().toISOString(),
    lists: state.lists,
    items: state.items,
    categories: state.categories,
    history: state.history,
    stores: state.stores,
    priceHistory: state.priceHistory,
    productPrices: state.productPrices,
    userTemplates: state.userTemplates,
  }
}
