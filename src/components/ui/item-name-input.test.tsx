import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ItemNameInput } from './item-name-input'

const suggestion = (name: string) => ({ productKey: name.toLowerCase(), displayName: name })

it('clears the highlighted suggestion when the suggestions change', async () => {
  const props = { value: 'a', onChange: vi.fn(), onSelect: vi.fn(), onEnter: vi.fn() }
  const { rerender } = render(
    <ItemNameInput {...props} suggestions={[suggestion('Arroz'), suggestion('Alho')]} />
  )
  await userEvent.click(screen.getByRole('combobox'))
  await userEvent.keyboard('{ArrowDown}')
  expect(screen.getByRole('option', { name: 'Arroz' })).toHaveAttribute('aria-selected', 'true')

  rerender(<ItemNameInput {...props} suggestions={[suggestion('Abacate')]} />)
  expect(screen.getByRole('option', { name: 'Abacate' })).toHaveAttribute('aria-selected', 'false')

  await userEvent.keyboard('{Enter}')
  expect(props.onSelect).not.toHaveBeenCalled()
  expect(props.onEnter).toHaveBeenCalledOnce()
})

it('clears the whole field and keeps the focus on it', async () => {
  const props = { onChange: vi.fn(), onSelect: vi.fn(), suggestions: [], clearable: true }
  const { rerender } = render(<ItemNameInput {...props} value="Arroz" />)

  await userEvent.click(screen.getByRole('button', { name: 'Limpar nome' }))
  expect(props.onChange).toHaveBeenCalledExactlyOnceWith('')
  expect(screen.getByRole('combobox')).toHaveFocus()

  rerender(<ItemNameInput {...props} value="" />)
  expect(screen.queryByRole('button', { name: 'Limpar nome' })).not.toBeInTheDocument()
})
