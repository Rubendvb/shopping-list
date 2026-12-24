import { describe, expect, it } from 'vitest'
import { getPriceAlert } from './price-alert'
import type { ProductPrice, Store } from '@/types'

const STORES: Store[] = [
  { id: 'a', name: 'Assaí', isDefault: true },
  { id: 'b', name: 'Mundial', isDefault: true },
  { id: 'c', name: 'Prezunic', isDefault: true },
]

function price(storeId: string, cents: number, productKey = 'arroz'): ProductPrice {
  return {
    productKey,
    productName: productKey,
    storeId,
    price: cents,
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

const alertFor = (cents: number, storeId: string | undefined, prices: ProductPrice[]) =>
  getPriceAlert('Arroz', cents, storeId, prices, STORES)

describe('getPriceAlert', () => {
  it('returns null without a price from another store', () => {
    expect(alertFor(1000, 'a', [])).toBeNull()
    expect(alertFor(1000, 'a', [price('a', 500)])).toBeNull()
    expect(alertFor(1000, 'a', [price('b', 500, 'feijão')])).toBeNull()
  })

  it('returns null without a name or a price to compare', () => {
    const prices = [price('b', 500)]
    expect(getPriceAlert('  ', 1000, 'a', prices, STORES)).toBeNull()
    expect(alertFor(0, 'a', prices)).toBeNull()
  })

  it('matches the product name ignoring case and surrounding spaces', () => {
    expect(getPriceAlert(' ARROZ ', 400, 'a', [price('b', 500)], STORES)).toEqual({
      status: 'best',
    })
  })

  it('reports the best price when cheaper than every other store', () => {
    expect(alertFor(400, 'a', [price('b', 500), price('c', 600)])).toEqual({ status: 'best' })
  })

  it('reports a tie with all the stores at the lowest price', () => {
    expect(alertFor(500, 'a', [price('b', 500), price('c', 500)])).toEqual({
      status: 'tie',
      tiedStoreNames: ['Mundial', 'Prezunic'],
    })
  })

  it('reports where it is cheaper and how much is saved', () => {
    expect(alertFor(900, 'a', [price('b', 500), price('c', 700)])).toEqual({
      status: 'above',
      betterStoreNames: ['Mundial'],
      savings: 400,
      bestPrice: 500,
    })
  })

  it('compares with every store when the item has none', () => {
    expect(alertFor(900, undefined, [price('a', 500)])).toMatchObject({
      status: 'above',
      betterStoreNames: ['Assaí'],
    })
  })

  it('returns null when the cheaper store no longer exists', () => {
    expect(alertFor(900, 'a', [price('apagada', 500)])).toBeNull()
  })
})
