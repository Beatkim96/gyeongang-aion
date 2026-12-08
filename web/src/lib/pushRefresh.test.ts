// 2026-11-29 점검 B5 — 앱을 열 때 알림 토큰을 다시 받아 서버 문서를 새로 쓴다
import { beforeEach, describe, expect, it, vi } from 'vitest'

const setDoc = vi.fn(async (..._a: unknown[]) => undefined)
const deleteDoc = vi.fn(async (..._a: unknown[]) => undefined)
const getToken = vi.fn()
vi.mock('../firebase', () => ({ app: {}, db: {} }))
vi.mock('firebase/firestore', () => ({ doc: (...p: unknown[]) => p.slice(1).join('/'), serverTimestamp: () => 0, setDoc: (...a: unknown[]) => setDoc(...a), deleteDoc: (...a: unknown[]) => deleteDoc(...a) }))
vi.mock('firebase/messaging', () => ({ isSupported: async () => true, getMessaging: () => ({}), getToken: (...a: unknown[]) => getToken(...a) }))
const { refreshPush } = await import('./push')

const store = new Map<string, string>()
const KEY = 'gyeongang-push-token-u1'
beforeEach(() => {
  store.clear(); setDoc.mockClear(); deleteDoc.mockClear(); getToken.mockReset()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
  vi.stubGlobal('navigator', { userAgent: 'test', serviceWorker: { register: async () => ({}) } })
  vi.stubGlobal('window', { PushManager: class {}, Notification: {} })
  vi.stubGlobal('Notification', { permission: 'granted' })
})

describe('refreshPush', () => {
  it('서버가 지운 토큰 문서를 다시 만든다', async () => {
    store.set(KEY, 'old'); getToken.mockResolvedValue('old')
    await refreshPush('u1')
    expect(setDoc.mock.calls[0][0]).toBe('users/u1/pushTokens/old')
    expect(deleteDoc).not.toHaveBeenCalled()
  })
  it('토큰이 바뀌었으면 옛 문서를 지우고 새 토큰으로', async () => {
    store.set(KEY, 'old'); getToken.mockResolvedValue('new')
    await refreshPush('u1')
    expect(deleteDoc.mock.calls[0][0]).toBe('users/u1/pushTokens/old')
    expect(store.get(KEY)).toBe('new')
  })
  it('이 기기에서 켠 적이 없으면 아무것도 안 한다', async () => {
    await refreshPush('u1')
    expect(getToken).not.toHaveBeenCalled()
  })
})
