import React from 'react'
import { render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ListDetailClient } from './list-detail-client'
import type { Item, List } from '@/types'

// ─── next/navigation ─────────────────────────────────────────────────────────

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  notFound: () => {
    throw new Error('Not found')
  },
}))

// ─── use-mounted: skip SSR skeleton ──────────────────────────────────────────

vi.mock('@/hooks/use-mounted', () => ({ useMounted: () => true }))

// ─── use-toast: avoid side effects ───────────────────────────────────────────

vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }))

// ─── price-alert: no comparisons needed ──────────────────────────────────────

vi.mock('@/lib/price-alert', () => ({ getPriceAlert: () => null }))

// ─── DND-kit: pass-through wrappers ──────────────────────────────────────────

vi.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  PointerSensor: class {},
  KeyboardSensor: class {},
  useSensor: vi.fn(() => ({})),
  useSensors: vi.fn(() => []),
  closestCenter: null,
}))

vi.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useSortable: vi.fn(() => ({
    attributes: {},
    listeners: undefined,
    setNodeRef: vi.fn(),
    transform: null,
    transition: undefined,
    isDragging: false,
  })),
  sortableKeyboardCoordinates: vi.fn(),
  arrayMove: vi.fn(),
  verticalListSortingStrategy: null,
}))

// ─── Zustand store ────────────────────────────────────────────────────────────

const mockUpdateItem = vi.fn(() => true)

const MOCK_LIST: List = {
  id: 'list-1',
  name: 'Compras da semana',
  isCompleted: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'item-default',
    listId: 'list-1',
    name: 'Item',
    quantity: 1,
    priority: 'MEDIUM',
    isPurchased: false,
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

// Pending items sorted by priority+order: Arroz (0), Feijão (1). Purchased: Café (2).
const ITEM_NO_PRICE = makeItem({ id: 'item-no-price', name: 'Arroz', order: 0 })
const ITEM_WITH_PRICE = makeItem({
  id: 'item-with-price',
  name: 'Feijão',
  actualPrice: 500,
  order: 1,
})
const ITEM_PURCHASED = makeItem({ id: 'item-purchased', name: 'Café', isPurchased: true, order: 2 })

const mockState = {
  lists: [MOCK_LIST],
  items: [ITEM_NO_PRICE, ITEM_WITH_PRICE, ITEM_PURCHASED],
  categories: [],
  stores: [],
  productPrices: [],
  priceHistory: [],
  history: [],
  updateItem: mockUpdateItem,
  deleteItem: vi.fn(),
  completeList: vi.fn(),
  duplicateList: vi.fn(() => 'new-list-id'),
  reorderItems: vi.fn(),
  addItem: vi.fn(() => true),
  addList: vi.fn(),
  updateList: vi.fn(),
  deleteList: vi.fn(),
  addCategory: vi.fn(),
  deleteCategory: vi.fn(),
  addStore: vi.fn(),
  deleteStore: vi.fn(),
  updateProductPrice: vi.fn(),
  addProductPrice: vi.fn(),
  removeProductPrice: vi.fn(),
  importData: vi.fn(),
}

vi.mock('@/store/use-app-store', () => ({
  useAppStore: (selector: (s: typeof mockState) => unknown) => selector(mockState),
}))

// ─── helpers ─────────────────────────────────────────────────────────────────

function renderList() {
  return render(<ListDetailClient listId="list-1" />)
}

// Returns the toggle button for a given pending item by its position in the list.
// Items are sorted by priority+order: index 0 = first pending item.
function getPendingToggle(index: number) {
  return screen.getAllByRole('button', { name: 'Marcar como comprado' })[index]
}

// Returns the toggle button for the sole purchased item.
function getPurchasedToggle() {
  return screen.getByRole('button', { name: 'Desmarcar item' })
}

// ─── tests ───────────────────────────────────────────────────────────────────

describe('ListDetailClient — toggle intercept', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('opens MarkPurchasedDialog when toggling an item that has no actualPrice', async () => {
    const user = userEvent.setup()
    renderList()

    // index 0 = Arroz (ITEM_NO_PRICE, order 0)
    await user.click(getPendingToggle(0))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    // Item name appears inside the dialog description
    expect(within(dialog).getByText('Arroz')).toBeInTheDocument()
    // Store must not be called yet — user hasn't confirmed
    expect(mockUpdateItem).not.toHaveBeenCalled()
  })

  it('skips the dialog and calls updateItem directly when item already has actualPrice', async () => {
    const user = userEvent.setup()
    renderList()

    // index 1 = Feijão (ITEM_WITH_PRICE, order 1)
    await user.click(getPendingToggle(1))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mockUpdateItem).toHaveBeenCalledOnce()
    expect(mockUpdateItem).toHaveBeenCalledWith('item-with-price', { isPurchased: true })
  })

  it('skips the dialog and calls updateItem directly when unmarking a purchased item', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(getPurchasedToggle())

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mockUpdateItem).toHaveBeenCalledOnce()
    expect(mockUpdateItem).toHaveBeenCalledWith('item-purchased', { isPurchased: false })
  })

  it('marks the item as purchased with actualPrice when confirmed with a price', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(getPendingToggle(0))

    // Find the CurrencyInput inside the dialog specifically (AddItemForm also has one)
    const dialog = screen.getByRole('dialog')
    const input = within(dialog).getByPlaceholderText('R$ 0,00')

    // Type "1500" → CurrencyInput strips non-digits → 1500 cents = R$ 15,00
    fireEvent.change(input, { target: { value: '1500' } })
    await user.click(within(dialog).getByRole('button', { name: /confirmar com preço/i }))

    // 1500 cents / 100 = 15.0 reais passed to the store action
    expect(mockUpdateItem).toHaveBeenCalledOnce()
    expect(mockUpdateItem).toHaveBeenCalledWith(
      'item-no-price',
      expect.objectContaining({ isPurchased: true, actualPrice: 15 })
    )
  })

  it('marks the item as purchased without actualPrice when "Marcar sem preço" is chosen', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(getPendingToggle(0))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /marcar sem preço/i }))

    expect(mockUpdateItem).toHaveBeenCalledOnce()
    expect(mockUpdateItem).toHaveBeenCalledWith('item-no-price', { isPurchased: true })
  })

  it('cancelling the dialog leaves the item untouched and closes the dialog', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(getPendingToggle(0))
    const dialog = screen.getByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: /cancelar/i }))

    expect(mockUpdateItem).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('ListDetailClient — selection mode', () => {
  it('toggles the selection when clicking anywhere on the item, and once on the checkbox', async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(screen.getByRole('button', { name: 'Modo de seleção' }))
    expect(screen.getAllByRole('checkbox')[0]).not.toBeChecked()

    await user.click(screen.getByText('Arroz'))
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked()

    await user.click(screen.getByText('Arroz'))
    expect(screen.getAllByRole('checkbox')[0]).not.toBeChecked()

    await user.click(screen.getAllByRole('checkbox')[0])
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked()
  })
})
