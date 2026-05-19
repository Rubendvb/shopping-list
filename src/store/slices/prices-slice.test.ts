import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createStore } from 'zustand/vanilla'
import { createPricesSlice } from './prices-slice'
import type { AppStore } from '../store-types'

function createTestStore() {
  return createStore<AppStore>()((set, get, api) => ({
    ...createPricesSlice(set, get, api),

    // ── stubs ───────────────────────────────────────────────────────────────
    lists: [],
    items: [],
    history: [],
    categories: [],
    stores: [],

    addList: vi.fn(),
    updateList: vi.fn(),
    deleteList: vi.fn(),
    completeList: vi.fn(),
    duplicateList: vi.fn(() => 'new-id'),

    addItem: vi.fn(() => true),
    updateItem: vi.fn(() => true),
    deleteItem: vi.fn(),
    reorderItems: vi.fn(),

    addCategory: vi.fn(),
    deleteCategory: vi.fn(),
    addStore: vi.fn(),
    deleteStore: vi.fn(),

    saveListAsTemplate: vi.fn(),
    deleteUserTemplate: vi.fn(),
    userTemplates: [],

    importData: vi.fn(),
  }))
}

function makeRecord(id: string, recordedAt: string) {
  return {
    id,
    productName: 'Arroz',
    productKey: 'arroz',
    storeId: 'store-1',
    price: 1000,
    recordedAt,
  }
}

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d.toISOString()
}

describe('cleanPriceHistory', () => {
  let store: ReturnType<typeof createTestStore>

  beforeEach(() => {
    store = createTestStore()
  })

  it('removes records older than the cutoff and returns the count', () => {
    store.setState({
      priceHistory: [
        makeRecord('r1', daysAgo(100)),
        makeRecord('r2', daysAgo(60)),
        makeRecord('r3', daysAgo(10)),
      ],
    })

    const removed = store.getState().cleanPriceHistory(90)

    expect(removed).toBe(1)
    const ids = store.getState().priceHistory.map((r) => r.id)
    expect(ids).not.toContain('r1')
    expect(ids).toContain('r2')
    expect(ids).toContain('r3')
  })

  it('keeps all records when none exceed the cutoff', () => {
    store.setState({
      priceHistory: [
        makeRecord('r1', daysAgo(10)),
        makeRecord('r2', daysAgo(20)),
      ],
    })

    const removed = store.getState().cleanPriceHistory(90)

    expect(removed).toBe(0)
    expect(store.getState().priceHistory).toHaveLength(2)
  })

  it('removes all records when all exceed the cutoff', () => {
    store.setState({
      priceHistory: [
        makeRecord('r1', daysAgo(200)),
        makeRecord('r2', daysAgo(150)),
      ],
    })

    const removed = store.getState().cleanPriceHistory(30)

    expect(removed).toBe(2)
    expect(store.getState().priceHistory).toHaveLength(0)
  })

  it('returns 0 and does not mutate state when history is empty', () => {
    store.setState({ priceHistory: [] })
    const historyBefore = store.getState().priceHistory

    const removed = store.getState().cleanPriceHistory(90)

    expect(removed).toBe(0)
    expect(store.getState().priceHistory).toBe(historyBefore)
  })

  it('does not touch productPrices', () => {
    store.setState({
      priceHistory: [makeRecord('r1', daysAgo(100))],
      productPrices: [
        { productKey: 'arroz', productName: 'Arroz', storeId: 'store-1', price: 1000, updatedAt: daysAgo(5) },
      ],
    })

    store.getState().cleanPriceHistory(30)

    expect(store.getState().productPrices).toHaveLength(1)
  })
})
