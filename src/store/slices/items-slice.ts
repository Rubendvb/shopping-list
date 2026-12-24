import type { StateCreator } from 'zustand'
import type { Item, PriceRecord, Priority, Unit } from '@/types'
import {
  genId,
  now,
  renameProductPrices,
  upsertProductPrice,
  MAX_PRICE_HISTORY,
} from '../helpers'
import type { AppStore } from '../store-types'

interface AddItemInput {
  listId: string
  name: string
  quantity?: number
  unit?: Unit
  /** reais — stored as cents */
  estimatedPrice?: number
  categoryId?: string
  storeId?: string
  priority?: Priority
  notes?: string
}

export interface ItemsSlice {
  items: Item[]
  /** Returns false when a duplicate name already exists in the same list */
  addItem: (data: AddItemInput) => boolean
  /** Returns false when the new name duplicates an existing item in the list */
  updateItem: (id: string, data: Partial<Omit<Item, 'id' | 'listId' | 'createdAt'>>) => boolean
  deleteItem: (id: string) => void
  /**
   * Puts a deleted item back exactly as it was, without touching the price tables.
   * Returns false when its list is gone or the item (same id or name) is already there.
   */
  restoreItem: (item: Item) => boolean
  reorderItems: (listId: string, orderedIds: string[]) => void
}

export const createItemsSlice: StateCreator<AppStore, [], [], ItemsSlice> = (set, get) => ({
  items: [],

  addItem: ({
    listId,
    name,
    quantity = 1,
    unit,
    estimatedPrice,
    categoryId,
    storeId,
    priority = 'MEDIUM',
    notes,
  }) => {
    const nameKey = name.toLowerCase().trim()
    const isDuplicate = get().items.some(
      (i) => i.listId === listId && i.name.toLowerCase().trim() === nameKey
    )
    if (isDuplicate) return false

    const existing = get().items.filter((i) => i.listId === listId)
    const maxOrder = existing.reduce((m, i) => Math.max(m, i.order ?? -1), -1)
    const t = now()
    const priceCents = estimatedPrice !== undefined ? Math.round(estimatedPrice * 100) : undefined

    const item: Item = {
      id: genId(),
      listId,
      name,
      quantity,
      unit,
      estimatedPrice: priceCents,
      categoryId,
      storeId,
      priority,
      isPurchased: false,
      order: maxOrder + 1,
      notes,
      createdAt: t,
      updatedAt: t,
    }

    const priceRecord: PriceRecord | null =
      storeId && priceCents !== undefined
        ? {
            id: genId(),
            productName: name,
            productKey: name.toLowerCase().trim(),
            storeId,
            price: priceCents,
            recordedAt: t,
          }
        : null

    set((s) => ({
      items: [...s.items, item],
      priceHistory: priceRecord
        ? [priceRecord, ...s.priceHistory].slice(0, MAX_PRICE_HISTORY)
        : s.priceHistory,
      productPrices:
        storeId && priceCents !== undefined
          ? upsertProductPrice(s.productPrices, name, storeId, priceCents, t)
          : s.productPrices,
    }))
    return true
  },

  updateItem: (id, data) => {
    const current = get().items.find((i) => i.id === id)
    if (!current) return false

    const newEstimatedPrice =
      'estimatedPrice' in data
        ? data.estimatedPrice !== undefined
          ? Math.round(data.estimatedPrice * 100)
          : undefined
        : current.estimatedPrice

    const newActualPrice =
      'actualPrice' in data
        ? data.actualPrice !== undefined
          ? Math.round(data.actualPrice * 100)
          : undefined
        : current.actualPrice

    const newStoreId = 'storeId' in data ? data.storeId : current.storeId
    const newName = data.name !== undefined ? data.name.trim() : current.name

    const oldProductKey = current.name.toLowerCase().trim()
    const newProductKey = newName.toLowerCase().trim()
    const nameChanged = oldProductKey !== newProductKey

    if (data.name !== undefined) {
      const isDuplicate = get().items.some(
        (i) =>
          i.id !== id &&
          i.listId === current.listId &&
          i.name.toLowerCase().trim() === newProductKey
      )
      if (isDuplicate) return false
    }

    // actualPrice takes priority — but only sync when it actually changed
    const shouldSyncActual =
      newStoreId != null && newActualPrice !== undefined && newActualPrice !== current.actualPrice

    // The edit dialog always resends the current price. When an item is only renamed to a
    // product that already has a price at this store, that is not a new price: recording it
    // would overwrite a possibly more recent one.
    const isRenameOntoKnownPrice =
      nameChanged &&
      newEstimatedPrice === current.estimatedPrice &&
      newStoreId === current.storeId &&
      get().productPrices.some((p) => p.productKey === newProductKey && p.storeId === newStoreId)

    const shouldSyncEstimated =
      !shouldSyncActual &&
      !isRenameOntoKnownPrice &&
      newStoreId != null &&
      newEstimatedPrice !== undefined &&
      (data.estimatedPrice !== undefined || 'storeId' in data)

    const shouldRecord = shouldSyncActual || shouldSyncEstimated
    const syncPrice = shouldSyncActual ? newActualPrice! : newEstimatedPrice

    const priceRecord: PriceRecord | null = shouldRecord
      ? {
          id: genId(),
          productName: newName,
          productKey: newProductKey,
          storeId: newStoreId!,
          price: syncPrice!,
          recordedAt: now(),
        }
      : null

    const updateTs = now()
    set((s) => {
      let newPriceHistory = nameChanged
        ? s.priceHistory.map((r) =>
            r.productKey === oldProductKey
              ? { ...r, productName: newName, productKey: newProductKey }
              : r
          )
        : s.priceHistory

      if (priceRecord) newPriceHistory = [priceRecord, ...newPriceHistory].slice(0, MAX_PRICE_HISTORY)

      let newProductPrices = nameChanged
        ? renameProductPrices(s.productPrices, oldProductKey, newName)
        : s.productPrices

      if (shouldRecord) {
        newProductPrices = upsertProductPrice(
          newProductPrices,
          newName,
          newStoreId!,
          syncPrice!,
          updateTs
        )
      }

      return {
        items: s.items.map((i) =>
          i.id !== id
            ? i
            : {
                ...i,
                ...data,
                estimatedPrice: newEstimatedPrice,
                actualPrice: newActualPrice,
                updatedAt: updateTs,
              }
        ),
        priceHistory: newPriceHistory,
        productPrices: newProductPrices,
      }
    })
    return true
  },

  deleteItem: (id) => {
    // priceHistory and productPrices are intentionally preserved — they are a global
    // price repository decoupled from individual list items (used by the Price Comparator).
    set((s) => ({ items: s.items.filter((i) => i.id !== id) }))
  },

  restoreItem: (item) => {
    const { lists, items } = get()
    const nameKey = item.name.toLowerCase().trim()
    const alreadyThere = items.some(
      (i) =>
        i.id === item.id ||
        (i.listId === item.listId && i.name.toLowerCase().trim() === nameKey)
    )
    if (alreadyThere || !lists.some((l) => l.id === item.listId)) return false

    set((s) => ({ items: [...s.items, item] }))
    return true
  },

  reorderItems: (listId, orderedIds) => {
    set((s) => ({
      items: s.items.map((item) => {
        if (item.listId !== listId) return item
        const idx = orderedIds.indexOf(item.id)
        return idx !== -1 ? { ...item, order: idx, updatedAt: now() } : item
      }),
    }))
  },
})
