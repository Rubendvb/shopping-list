import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Runs the real public/sw.js against in-memory versions of the browser APIs it uses.
const source = readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8')
const ORIGIN = 'https://app.test'

type Req = { url: string; mode: string }
type Res = { ok: boolean; status: number; body: string; clone: () => Res }

function response(status: number, body: string): Res {
  const res: Res = { ok: status >= 200 && status < 300, status, body, clone: () => res }
  return res
}
const urlOf = (req: Req | string) => new URL(typeof req === 'string' ? req : req.url, ORIGIN).href

let stored: Map<string, Map<string, Res>>
let listeners: Record<string, (event: unknown) => void>
const fetchMock = vi.fn<(req: Req | string) => Promise<Res>>()

const caches = {
  keys: async () => [...stored.keys()],
  delete: async (name: string) => stored.delete(name),
  open: async (name: string) => {
    if (!stored.has(name)) stored.set(name, new Map())
    const entries = stored.get(name)!
    return {
      keys: async () => [...entries.keys()].map((url) => ({ url, mode: 'cors' })),
      match: async (req: Req | string) => entries.get(urlOf(req)),
      put: async (req: Req | string, res: Res) => void entries.set(urlOf(req), res),
      delete: async (req: Req | string) => entries.delete(urlOf(req)),
    }
  },
  match: async (req: Req | string) =>
    [...stored.values()].map((entries) => entries.get(urlOf(req))).find(Boolean),
}

async function dispatch(type: string, request?: Req, data?: unknown): Promise<Res | undefined> {
  const pending: Promise<unknown>[] = []
  let answer: Promise<Res> | undefined
  listeners[type]({
    request,
    data,
    waitUntil: (p: Promise<unknown>) => pending.push(p),
    respondWith: (p: Promise<Res>) => (answer = p),
  })
  const res = await answer
  await Promise.all(pending)
  await new Promise((resolve) => setTimeout(resolve))
  return res
}

const page = (url: string): Req => ({ url: ORIGIN + url, mode: 'navigate' })
const asset = (url: string): Req => ({ url: ORIGIN + url, mode: 'no-cors' })

beforeEach(() => {
  stored = new Map()
  listeners = {}
  fetchMock.mockReset()
  const self = {
    location: { origin: ORIGIN },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] = fn),
  }
  new Function('self', 'caches', 'fetch', source)(self, caches, fetchMock)
})

describe('service worker', () => {
  it('opens the last good page offline, not an error page seen after it', async () => {
    fetchMock.mockResolvedValueOnce(response(200, 'Início'))
    await dispatch('fetch', page('/dashboard'))

    fetchMock.mockResolvedValueOnce(response(503, 'erro'))
    expect((await dispatch('fetch', page('/dashboard')))?.body).toBe('erro')

    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    expect((await dispatch('fetch', page('/dashboard')))?.body).toBe('Início')
  })

  it('asks the server again for an asset that failed, and caches it once it works', async () => {
    const chunk = asset('/_next/static/chunks/app.js')
    fetchMock.mockResolvedValueOnce(response(503, 'erro'))
    await dispatch('fetch', chunk)
    fetchMock.mockResolvedValueOnce(response(200, 'código'))
    expect((await dispatch('fetch', chunk))?.body).toBe('código')
    expect((await dispatch('fetch', chunk))?.body).toBe('código')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('on update removes errors cached by the previous version and keeps the good pages', async () => {
    fetchMock.mockResolvedValueOnce(response(200, 'Início'))
    await dispatch('fetch', page('/dashboard'))
    const [cacheName] = await caches.keys()
    stored.get(cacheName)!.set(`${ORIGIN}/dashboard/listas`, response(500, 'erro'))

    await dispatch('activate')

    expect([...stored.get(cacheName)!.keys()]).toEqual([`${ORIGIN}/dashboard`])
  })

  it('falls back to the home page for a page that was never cached', async () => {
    fetchMock.mockResolvedValueOnce(response(200, 'Início'))
    await dispatch('fetch', page('/dashboard'))
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    expect((await dispatch('fetch', page('/')))?.body).toBe('Início')
  })

  describe('page opened by a click inside the app', () => {
    const cachePage = (url: string) => dispatch('message', undefined, { type: 'CACHE_PAGE', url })

    it('is available offline', async () => {
      fetchMock.mockResolvedValueOnce(response(200, 'Feira'))
      await cachePage('/dashboard/listas/l1')
      fetchMock.mockRejectedValueOnce(new TypeError('offline'))
      expect((await dispatch('fetch', page('/dashboard/listas/l1')))?.body).toBe('Feira')
    })

    it('keeps the last good copy when the server fails or the device is offline', async () => {
      fetchMock.mockResolvedValueOnce(response(200, 'Feira'))
      await cachePage('/dashboard/listas/l1')
      fetchMock.mockResolvedValueOnce(response(503, 'erro'))
      await cachePage('/dashboard/listas/l1')
      fetchMock.mockRejectedValueOnce(new TypeError('offline'))
      await cachePage('/dashboard/listas/l1')

      fetchMock.mockRejectedValueOnce(new TypeError('offline'))
      expect((await dispatch('fetch', page('/dashboard/listas/l1')))?.body).toBe('Feira')
    })
  })
})
