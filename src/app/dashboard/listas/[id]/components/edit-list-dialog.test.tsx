import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { EditListDialog } from './edit-list-dialog'
import { useAppStore } from '@/store/use-app-store'
import { resetAppStore } from '@/test/reset-app-store'
import type { List } from '@/types'

const T = '2026-05-01T12:00:00.000Z'
const LIST: List = {
  id: 'l1',
  name: 'Feira',
  description: 'Semanal',
  budget: 5000,
  isCompleted: false,
  createdAt: T,
  updatedAt: T,
}

beforeEach(() => {
  resetAppStore({ lists: [LIST] })
})

it('discards unsaved changes when reopened', async () => {
  const props = { list: LIST, onOpenChange: vi.fn() }
  const { rerender } = render(<EditListDialog {...props} open />)
  await userEvent.type(screen.getByDisplayValue('Feira'), ' editada')
  expect(screen.getByDisplayValue('Feira editada')).toBeInTheDocument()

  rerender(<EditListDialog {...props} open={false} />)
  rerender(<EditListDialog {...props} open />)

  expect(screen.getByDisplayValue('Feira')).toBeInTheDocument()
  expect(screen.getByDisplayValue('Semanal')).toBeInTheDocument()
})

it('shows the current data when the list changed while closed', () => {
  const props = { onOpenChange: vi.fn() }
  const { rerender } = render(<EditListDialog {...props} list={LIST} open={false} />)
  rerender(<EditListDialog {...props} list={{ ...LIST, name: 'Mercado' }} open />)
  expect(screen.getByDisplayValue('Mercado')).toBeInTheDocument()
})

it('saves the edited fields and closes', async () => {
  const onOpenChange = vi.fn()
  render(<EditListDialog list={LIST} open onOpenChange={onOpenChange} />)
  await userEvent.type(screen.getByDisplayValue('Feira'), ' grande')
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

  expect(useAppStore.getState().lists[0]).toMatchObject({ name: 'Feira grande', budget: 5000 })
  expect(onOpenChange).toHaveBeenCalledWith(false)
})
