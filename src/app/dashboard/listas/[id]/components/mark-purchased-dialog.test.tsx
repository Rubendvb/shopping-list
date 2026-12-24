import { render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { MarkPurchasedDialog } from './mark-purchased-dialog'
import type { Item } from '@/types'

function makeItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'item-1',
    listId: 'list-1',
    name: 'Arroz',
    quantity: 2,
    priority: 'MEDIUM',
    isPurchased: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

// formatCurrency uses Intl which may produce a non-breaking space between "R$" and the number.
// Normalise whitespace before asserting.
function normalizeValue(v: string) {
  return v.replace(/\s/g, ' ')
}

describe('MarkPurchasedDialog', () => {
  const onConfirm = vi.fn()
  const onCancel = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders nothing when item is null', () => {
    const { container } = render(
      <MarkPurchasedDialog item={null} onConfirm={onConfirm} onCancel={onCancel} />
    )
    expect(container).toBeEmptyDOMElement()
  })

  it('renders the item name in the description', () => {
    render(
      <MarkPurchasedDialog
        item={makeItem({ name: 'Feijão' })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    // Item name appears inside the dialog description
    expect(within(screen.getByRole('dialog')).getByText('Feijão')).toBeInTheDocument()
  })

  it('pre-fills the price input with estimatedPrice when provided', () => {
    // estimatedPrice = 1990 cents = R$ 19,90
    render(
      <MarkPurchasedDialog
        item={makeItem({ estimatedPrice: 1990 })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    const input = screen.getByPlaceholderText('R$ 0,00') as HTMLInputElement
    expect(normalizeValue(input.value)).toBe('R$ 19,90')
  })

  it('starts with empty price when estimatedPrice is undefined', () => {
    render(<MarkPurchasedDialog item={makeItem()} onConfirm={onConfirm} onCancel={onCancel} />)
    expect(screen.getByPlaceholderText('R$ 0,00')).toHaveValue('')
  })

  it('"Confirmar com preço" button is disabled when price is empty', () => {
    render(<MarkPurchasedDialog item={makeItem()} onConfirm={onConfirm} onCancel={onCancel} />)
    expect(screen.getByRole('button', { name: /confirmar com preço/i })).toBeDisabled()
  })

  it('"Confirmar com preço" button is enabled when price is set', () => {
    render(
      <MarkPurchasedDialog
        item={makeItem({ estimatedPrice: 500 })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    expect(screen.getByRole('button', { name: /confirmar com preço/i })).toBeEnabled()
  })

  it('clicking "Confirmar com preço" calls onConfirm with item id and price in cents', async () => {
    const user = userEvent.setup()
    render(
      <MarkPurchasedDialog
        item={makeItem({ estimatedPrice: 1000 })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    await user.click(screen.getByRole('button', { name: /confirmar com preço/i }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onConfirm).toHaveBeenCalledWith('item-1', 1000, undefined)
  })

  it('clicking "Marcar sem preço" calls onConfirm with item id and undefined', async () => {
    const user = userEvent.setup()
    render(<MarkPurchasedDialog item={makeItem()} onConfirm={onConfirm} onCancel={onCancel} />)
    await user.click(screen.getByRole('button', { name: /marcar sem preço/i }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onConfirm).toHaveBeenCalledWith('item-1', undefined, undefined)
  })

  it('clicking "Cancelar" calls onCancel and does not call onConfirm', async () => {
    const user = userEvent.setup()
    render(<MarkPurchasedDialog item={makeItem()} onConfirm={onConfirm} onCancel={onCancel} />)
    await user.click(screen.getByRole('button', { name: /cancelar/i }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('pressing Enter in the price input triggers confirmation', () => {
    render(
      <MarkPurchasedDialog
        item={makeItem({ estimatedPrice: 750 })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    fireEvent.keyDown(screen.getByPlaceholderText('R$ 0,00'), { key: 'Enter' })
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(onConfirm).toHaveBeenCalledWith('item-1', 750, undefined)
  })

  it('shows the estimated price hint when the user clears the price', async () => {
    const user = userEvent.setup()
    render(
      <MarkPurchasedDialog
        item={makeItem({ estimatedPrice: 1000 })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    // Hint is hidden while price matches estimatedPrice
    expect(screen.queryByText(/estimado/i)).not.toBeInTheDocument()

    // Clearing the field sets price to undefined → hint appears
    await user.clear(screen.getByPlaceholderText('R$ 0,00'))
    expect(screen.getByText(/estimado/i)).toBeInTheDocument()
  })

  it('resets the price when a different item is shown', () => {
    const { rerender } = render(
      <MarkPurchasedDialog
        item={makeItem({ id: 'item-1', estimatedPrice: 1000 })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    const getInputValue = () =>
      normalizeValue((screen.getByPlaceholderText('R$ 0,00') as HTMLInputElement).value)

    expect(getInputValue()).toBe('R$ 10,00')

    rerender(
      <MarkPurchasedDialog
        item={makeItem({ id: 'item-2', name: 'Sal', estimatedPrice: 300 })}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    )
    expect(getInputValue()).toBe('R$ 3,00')
  })
})
