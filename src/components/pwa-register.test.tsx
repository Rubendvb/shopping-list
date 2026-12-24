import { render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PwaRegister } from './pwa-register'

let pathname = '/dashboard'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

const postMessage = vi.fn()
const register = vi.fn(async () => ({}))

beforeEach(() => {
  pathname = '/dashboard'
  vi.clearAllMocks()
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { register, ready: Promise.resolve({ active: { postMessage } }) },
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

it('registers once and asks the service worker to keep every page that is opened', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  const { rerender } = render(<PwaRegister />)
  await waitFor(() =>
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'CACHE_PAGE', url: '/dashboard' })
  )
  pathname = '/dashboard/listas/l1'
  rerender(<PwaRegister />)
  await waitFor(() =>
    expect(postMessage).toHaveBeenLastCalledWith({ type: 'CACHE_PAGE', url: pathname })
  )
  expect(postMessage).toHaveBeenCalledTimes(2)
  expect(register).toHaveBeenCalledTimes(1)
})

it('does nothing outside production', async () => {
  render(<PwaRegister />)
  await Promise.resolve()
  expect(register).not.toHaveBeenCalled()
  expect(postMessage).not.toHaveBeenCalled()
})
