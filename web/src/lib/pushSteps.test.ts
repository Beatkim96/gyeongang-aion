// 2026-12-02 — 「알림 받기」가 「켜는 중…」에서 끝나지 않던 문제: 단계마다 상한, 멈춘 단계를 알린다
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const setDoc = vi.fn(async (..._a: unknown[]) => undefined)
const getToken = vi.fn()
vi.mock('../firebase', () => ({ app: {}, db: {} }))
vi.mock('firebase/firestore', () => ({ doc: (...p: unknown[]) => p.slice(1).join('/'), serverTimestamp: () => 0, setDoc: (...a: unknown[]) => setDoc(...a), deleteDoc: async () => undefined }))
vi.mock('firebase/messaging', () => ({ isSupported: async () => true, getMessaging: () => ({}), getToken: (...a: unknown[]) => getToken(...a) }))
const { enablePush, PushStepError, pushStepDetail, pushStuckText, PUSH_STEP_LIMIT_MS } = await import('./push')

const never = () => new Promise<never>(() => {})
const store = new Map<string, string>()
let requestPermission: ReturnType<typeof vi.fn<() => Promise<NotificationPermission>>>
let notification: { permission: NotificationPermission; requestPermission: () => Promise<NotificationPermission> }
let register: ReturnType<typeof vi.fn<(...a: unknown[]) => Promise<{ active: object | null }>>>

beforeEach(() => {
  store.clear(); setDoc.mockReset(); setDoc.mockResolvedValue(undefined); getToken.mockReset()
  requestPermission = vi.fn<() => Promise<NotificationPermission>>(async () => { notification.permission = 'granted'; return 'granted' as const })
  notification = { permission: 'default', requestPermission: () => requestPermission() }
  register = vi.fn<(...a: unknown[]) => Promise<{ active: object | null }>>(async () => ({ active: {} }))
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) })
  vi.stubGlobal('navigator', { userAgent: 'test', serviceWorker: { register: (...a: unknown[]) => register(...a), ready: Promise.resolve({}) } })
  vi.stubGlobal('Notification', notification)
})
afterEach(() => { vi.useRealTimers() })

/** 상한까지 시간을 흘려 보내고 결과를 받는다 */
async function settle<T>(p: Promise<T>, ms: number) {
  const out = p.then(v => ({ v }), e => ({ e }))
  await vi.advanceTimersByTimeAsync(ms)
  return out
}

describe('enablePush 단계', () => {
  it('끝까지 가면 단계를 차례로 알리고 토큰을 저장한다', async () => {
    getToken.mockResolvedValue('tok')
    const steps: string[] = []
    expect(await enablePush('u1', s => steps.push(s))).toBe('on')
    expect(steps).toEqual(['permission', 'worker', 'token', 'save'])
    expect(setDoc.mock.calls[0][0]).toBe('users/u1/pushTokens/tok')
    expect(store.get('gyeongang-push-token-u1')).toBe('tok')
  })

  it('이미 허용했으면 다시 묻지 않는다 (묻는 창이 안 뜨는 환경에서 멈추지 않게)', async () => {
    notification.permission = 'granted'; getToken.mockResolvedValue('tok')
    const steps: string[] = []
    expect(await enablePush('u1', s => steps.push(s))).toBe('on')
    expect(requestPermission).not.toHaveBeenCalled()
    expect(steps).toEqual(['worker', 'token', 'save'])
  })

  it('허용 답이 끝내 안 오면 30초 뒤 「알림 허용」 단계에서 멈췄다고 알린다', async () => {
    vi.useFakeTimers(); requestPermission.mockImplementation(never)
    const r = await settle(enablePush('u1'), PUSH_STEP_LIMIT_MS.permission)
    expect(r).toMatchObject({ e: { step: 'permission', timedOut: true } })
    expect(register).not.toHaveBeenCalled()
  })

  it('알림 서버 연결이 안 끝나면 그 단계에서 멈추고, 저장은 하지 않는다', async () => {
    vi.useFakeTimers(); notification.permission = 'granted'; getToken.mockImplementation(never)
    const r = await settle(enablePush('u1'), PUSH_STEP_LIMIT_MS.token + 1000)
    expect(r).toMatchObject({ e: { step: 'token', timedOut: true } })
    expect(setDoc).not.toHaveBeenCalled()
    expect(store.size).toBe(0)
  })

  it('저장이 안 끝나면 「등록 저장」 단계 — 이 기기에는 켰다고 남기지 않는다', async () => {
    vi.useFakeTimers(); notification.permission = 'granted'; getToken.mockResolvedValue('tok'); setDoc.mockImplementation(never)
    const r = await settle(enablePush('u1'), PUSH_STEP_LIMIT_MS.save + 1000)
    expect(r).toMatchObject({ e: { step: 'save', timedOut: true } })
    expect(store.size).toBe(0)
  })

  it('워커가 아직 활성이 아니면 활성이 될 때까지 기다린 뒤 토큰을 받는다', async () => {
    notification.permission = 'granted'; register.mockResolvedValue({ active: null }); getToken.mockResolvedValue('tok')
    let readyDone = false
    vi.stubGlobal('navigator', { userAgent: 'test', serviceWorker: { register: (...a: unknown[]) => register(...a), ready: Promise.resolve().then(() => { readyDone = true }) } })
    getToken.mockImplementation(async () => { expect(readyDone).toBe(true); return 'tok' })
    expect(await enablePush('u1')).toBe('on')
  })

  it('단계에서 난 오류는 원래 오류를 품고, 안내 줄에 단계 · 허용 상태 · 코드가 나온다', async () => {
    notification.permission = 'granted'
    getToken.mockRejectedValue(Object.assign(new Error('x'), { code: 'messaging/token-subscribe-failed' }))
    const e = await enablePush('u1').catch(x => x)
    expect(e).toBeInstanceOf(PushStepError)
    expect(e).toMatchObject({ step: 'token', timedOut: false })
    expect(pushStepDetail(e, 'granted')).toBe('멈춘 곳: 3/4 알림 서버 연결 · 알림 허용: 허용됨 · messaging/token-subscribe-failed')
  })

  it('코드 없는 브라우저 오류는 이름만 남기고, 영어 문장은 넣지 않는다', async () => {
    notification.permission = 'granted'
    getToken.mockRejectedValue(Object.assign(new Error('Registration failed - push service error'), { name: 'AbortError' }))
    const e = await enablePush('u1').catch(x => x)
    expect(pushStepDetail(e, 'granted')).toBe('멈춘 곳: 3/4 알림 서버 연결 · 알림 허용: 허용됨 · AbortError')
    // 이름이 그냥 Error 면 아무것도 붙이지 않는다
    expect(pushStepDetail(new PushStepError('save', false, new Error('y')), 'default')).toBe('멈춘 곳: 4/4 등록 저장 · 알림 허용: 아직 안 정함')
  })

  it('삼성 인터넷에서 허용 단계가 멈추면 크롬으로 켜라고 안내한다 (다른 단계 · 다른 브라우저는 그대로)', () => {
    const SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36'
    const CHROME = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36'
    expect(pushStuckText('permission', SAMSUNG)).toContain('크롬에서 gyeongang.com 을 열어')
    expect(pushStuckText('permission', CHROME)).toContain('폰 설정에서')
    expect(pushStuckText('token', SAMSUNG)).toBe(pushStuckText('token', CHROME))
  })

  it('거절하면 오류가 아니라 차단 상태로 돌아간다', async () => {
    requestPermission.mockResolvedValue('denied')
    expect(await enablePush('u1')).toBe('denied')
  })
})
