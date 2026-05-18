import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createStore } from 'zustand/vanilla'
import { createItemsSlice } from './items-slice'
import type { AppStore } from '../store-types'

// ─── minimal test store ───────────────────────────────────────────────────────
// Bootstraps only the items slice plus the price state fields it reads/writes.
// All other slices are stubbed out with no-ops.

function createTestStore() {
  return createStore<AppStore>()((set, get, api) => ({
    ...createItemsSlice(set, get, api),

    // ── price state (read + written by items-slice) ─────────────────────────
    productPrices: [],
    priceHistory: [],

    // ── stubs ───────────────────────────────────────────────────────────────
    lists: [],
    history: [],
    categories: [],
    stores: [],

    addList: vi.fn(),
    updateList: vi.fn(),
    deleteList: vi.fn(),
    completeList: vi.fn(),
    duplicateList: vi.fn(() => 'new-id'),

    addCategory: vi.fn(),
    deleteCategory: vi.fn(),
    addStore: vi.fn(),
    deleteStore: vi.fn(),

    getProductBestPrice: vi.fn(() => null),
    updateProductPrice: vi.fn(),
    addProductPrice: vi.fn(() => true),
    removeProductPrice: vi.fn(),

    importData: vi.fn(),
  }))
}

// ─── helpers ──────────────────────────────────────────────────────────────────

type AddItemOverrides = Omit<Parameters<AppStore['addItem']>[0], 'listId'>

function addItem(store: ReturnType<typeof createTestStore>, overrides: AddItemOverrides) {
  return store.getState().addItem({ listId: 'list-1', quantity: 1, ...overrides })
}

function firstItem(store: ReturnType<typeof createTestStore>) {
  return store.getState().items[0]
}

// ─── updateItem — price field clearing ───────────────────────────────────────

describe('updateItem — clearing prices', () => {
  let store: ReturnType<typeof createTestStore>

  beforeEach(() => {
    store = createTestStore()
  })

  it('clears estimatedPrice when key is present with undefined value', () => {
    addItem(store, { name: 'Leite', estimatedPrice: 12 })
    const item = firstItem(store)
    expect(item.estimatedPrice).toBe(1200)

    store.getState().updateItem(item.id, { estimatedPrice: undefined })

    expect(firstItem(store).estimatedPrice).toBeUndefined()
  })

  it('preserves estimatedPrice when key is absent from the payload', () => {
    addItem(store, { name: 'Leite', estimatedPrice: 12 })
    const item = firstItem(store)

    store.getState().updateItem(item.id, { isPurchased: true })

    expect(firstItem(store).estimatedPrice).toBe(1200)
  })

  it('clears actualPrice when key is present with undefined value', () => {
    addItem(store, { name: 'Feijão' })
    const item = firstItem(store)
    store.getState().updateItem(item.id, { actualPrice: 10 })
    expect(firstItem(store).actualPrice).toBe(1000)

    store.getState().updateItem(item.id, { actualPrice: undefined })

    expect(firstItem(store).actualPrice).toBeUndefined()
  })

  it('preserves actualPrice when key is absent from the payload', () => {
    addItem(store, { name: 'Feijão' })
    const item = firstItem(store)
    store.getState().updateItem(item.id, { actualPrice: 10 })

    store.getState().updateItem(item.id, { isPurchased: false })

    expect(firstItem(store).actualPrice).toBe(1000)
  })
})

// ─── updateItem — productPrices sync ─────────────────────────────────────────

describe('updateItem — productPrices sync', () => {
  const STORE_ID = 'store-x'
  let store: ReturnType<typeof createTestStore>

  beforeEach(() => {
    store = createTestStore()
  })

  it('syncs actualPrice to productPrices when a new actualPrice is set', () => {
    addItem(store, { name: 'Arroz', estimatedPrice: 12, storeId: STORE_ID })
    const item = firstItem(store)

    store.getState().updateItem(item.id, { isPurchased: true, actualPrice: 15 })

    const entry = store.getState().productPrices.find(
      (p) => p.productKey === 'arroz' && p.storeId === STORE_ID
    )
    expect(entry?.price).toBe(1500)
  })

  it('records actualPrice in priceHistory when it changes', () => {
    addItem(store, { name: 'Arroz', storeId: STORE_ID })
    const item = firstItem(store)
    const historyBefore = store.getState().priceHistory.length

    store.getState().updateItem(item.id, { actualPrice: 15 })

    const records = store.getState().priceHistory
    expect(records.length).toBe(historyBefore + 1)
    expect(records[0].price).toBe(1500)
    expect(records[0].productKey).toBe('arroz')
  })

  it('syncs estimatedPrice when actualPrice is passed but unchanged', () => {
    addItem(store, { name: 'Sal', estimatedPrice: 8, storeId: STORE_ID })
    const item = firstItem(store)
    // Set an initial actualPrice
    store.getState().updateItem(item.id, { actualPrice: 9 })

    // Edit dialog: passes same actualPrice (unchanged) + new estimatedPrice
    store.getState().updateItem(item.id, { estimatedPrice: 7, actualPrice: 9 })

    const entry = store.getState().productPrices.find(
      (p) => p.productKey === 'sal' && p.storeId === STORE_ID
    )
    // estimatedPrice (7 reais = 700 cents) should win because actualPrice didn't change
    expect(entry?.price).toBe(700)
  })

  it('prefers actualPrice over estimatedPrice in productPrices when actualPrice changes', () => {
    addItem(store, { name: 'Sal', estimatedPrice: 8, storeId: STORE_ID })
    const item = firstItem(store)

    // Both prices in the same update, actualPrice is new
    store.getState().updateItem(item.id, { estimatedPrice: 7, actualPrice: 9 })

    const entry = store.getState().productPrices.find(
      (p) => p.productKey === 'sal' && p.storeId === STORE_ID
    )
    expect(entry?.price).toBe(900) // actualPrice (9 reais = 900 cents)
  })

  it('does not sync to productPrices when no store is set on the item', () => {
    addItem(store, { name: 'Pão' }) // no storeId
    const item = firstItem(store)

    store.getState().updateItem(item.id, { actualPrice: 5 })

    expect(store.getState().productPrices).toHaveLength(0)
  })

  it('does not sync to productPrices when prices are cleared', () => {
    addItem(store, { name: 'Óleo', estimatedPrice: 10, storeId: STORE_ID })
    const item = firstItem(store)
    const countBefore = store.getState().productPrices.length

    store.getState().updateItem(item.id, { estimatedPrice: undefined })

    expect(store.getState().productPrices.length).toBe(countBefore)
  })
})
