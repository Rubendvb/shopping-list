import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { GlobalSearch } from './global-search'
import { useGlobalSearch } from '@/hooks/use-global-search'
import { resetAppStore } from '@/test/reset-app-store'

const push = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))

beforeEach(() => {
  push.mockClear()
  useGlobalSearch.setState({ isOpen: false })
  const store = resetAppStore()
  const listId = store.getState().addList({ name: 'Feira' })
  store.getState().addItem({ listId, name: 'Arroz' })
})

const openSearch = () => act(() => useGlobalSearch.getState().open())

it('starts empty again after being closed with Esc', async () => {
  render(<GlobalSearch />)
  openSearch()
  await userEvent.type(screen.getByRole('textbox'), 'arr')
  expect(screen.getByText('Arroz')).toBeInTheDocument()

  await userEvent.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  openSearch()
  expect(screen.getByRole('textbox')).toHaveValue('')
})

it('starts empty again after navigating to a result', async () => {
  render(<GlobalSearch />)
  openSearch()
  await userEvent.type(screen.getByRole('textbox'), 'arr')
  await userEvent.click(screen.getByText('Arroz'))
  expect(push).toHaveBeenCalledOnce()

  openSearch()
  expect(screen.getByRole('textbox')).toHaveValue('')
})
