import { useAppStore } from '@/store/use-app-store'
import type { AppStore } from '@/store/store-types'

/**
 * Puts the real store back in its initial state, optionally with some data on top.
 * Tests get every slice with its real actions, so there are no mocks to update when an
 * action is added. Call it in `beforeEach`.
 */
export function resetAppStore(state: Partial<AppStore> = {}) {
  useAppStore.setState({ ...useAppStore.getInitialState(), ...state }, true)
  return useAppStore
}
