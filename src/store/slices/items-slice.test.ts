import { describe, it, expect, beforeEach } from 'vitest'
import { resetAppStore } from '@/test/reset-app-store'
import type { AppStore } from '../store-types'

// ─── helpers ──────────────────────────────────────────────────────────────────

type AddItemOverrides = Omit<Parameters<AppStore['addItem']>[0], 'listId'>

function addItem(store: ReturnType<typeof resetAppStore>, overrides: AddItemOverrides) {
  return store.getState().addItem({ listId: 'list-1', quantity: 1, ...overrides })
}

function firstItem(store: ReturnType<typeof resetAppStore>) {
  return store.getState().items[0]
}

// ─── updateItem — price field clearing ───────────────────────────────────────

describe('updateItem — clearing prices', () => {
  let store: ReturnType<typeof resetAppStore>

  beforeEach(() => {
    store = resetAppStore()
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
  let store: ReturnType<typeof resetAppStore>

  beforeEach(() => {
    store = resetAppStore()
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

// ─── updateItem — renaming onto an existing product ──────────────────────────

describe('updateItem — rename to a product that already has prices', () => {
  const OLD = '2026-01-01T00:00:00.000Z'
  const NEW = '2026-02-01T00:00:00.000Z'
  let store: ReturnType<typeof resetAppStore>

  function price(productName: string, storeId: string, cents: number, updatedAt: string) {
    return {
      productKey: productName.toLowerCase(),
      productName,
      storeId,
      price: cents,
      updatedAt,
    }
  }

  /** Prices of "arroz" as [storeId, cents], sorted by store. */
  function arrozPrices() {
    return store
      .getState()
      .productPrices.filter((p) => p.productKey === 'arroz')
      .map((p) => [p.storeId, p.price])
      .sort()
  }

  beforeEach(() => {
    store = resetAppStore()
    addItem(store, { name: 'Arros', estimatedPrice: 10, storeId: 'store-x' })
  })

  it('keeps one entry per store, preferring the most recent updatedAt', () => {
    store.setState({
      productPrices: [
        price('Arros', 'store-x', 1000, OLD),
        price('Arros', 'store-y', 1100, NEW),
        price('Arros', 'store-z', 1300, OLD),
        price('Arroz', 'store-x', 2000, NEW),
        price('Arroz', 'store-y', 2100, OLD),
        price('Feijão', 'store-x', 500, OLD),
      ],
    })

    store.getState().updateItem(firstItem(store).id, { name: 'Arroz' })

    expect(arrozPrices()).toEqual([
      ['store-x', 2000],
      ['store-y', 1100],
      ['store-z', 1300],
    ])
    expect(store.getState().productPrices).toHaveLength(4)
    expect(store.getState().productPrices.every((p) => p.productName !== 'Arros')).toBe(true)
  })

  it('does not overwrite the newer price when the edit dialog resends unchanged prices', () => {
    store.setState({
      productPrices: [
        price('Arros', 'store-x', 1000, OLD),
        price('Arroz', 'store-x', 2000, NEW),
      ],
    })
    const recordsBefore = store.getState().priceHistory.length

    store.getState().updateItem(firstItem(store).id, {
      name: 'Arroz',
      estimatedPrice: 10,
      actualPrice: undefined,
      storeId: 'store-x',
    })

    expect(arrozPrices()).toEqual([['store-x', 2000]])
    expect(store.getState().priceHistory).toHaveLength(recordsBefore)
  })

  it('records the price when it is changed together with the name', () => {
    store.setState({
      productPrices: [
        price('Arros', 'store-x', 1000, OLD),
        price('Arroz', 'store-x', 2000, NEW),
      ],
    })

    store.getState().updateItem(firstItem(store).id, {
      name: 'Arroz',
      estimatedPrice: 15,
      storeId: 'store-x',
    })

    expect(arrozPrices()).toEqual([['store-x', 1500]])
  })
})
