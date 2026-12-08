// 가족 알림 받기 (2026-10-28 기능 3차 2) — 폰(브라우저)마다 한 번 「알림 받기」로 허락하고 토큰을 저장한다.
// 토큰: users/{uid}/pushTokens/{token} = { createdAt, ua } (규칙: 본인만). 「알림 끄기」는 이 기기 토큰을 지운다.
// 아이폰은 홈 화면에 추가(설치)한 상태에서만 웹 푸시가 된다 → 설치 안 됐으면 설치 안내를 먼저.
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { app, db } from '../firebase'
import { isIos, isStandalone } from './pwa'
import { SW_URL } from './offlineApp'

/** 공개 VAPID 키 — 공개용이라 코드에 그대로 둔다 (설계 2026-10-28) */
export const VAPID_KEY = 'BKZAMx34gO49_-oZs1PEf1wGBeBgsUUI1iE0uCTxgGYYLRhUwtdM8NRGlBH8QSqX3x0D1sjBmlMrv7YmCoWUo-s'
const storeKey = (uid: string) => `gyeongang-push-token-${uid}`

export type PushState = 'unsupported' | 'needInstall' | 'denied' | 'off' | 'on'

/** 순수 함수 — 지금 이 기기에서 보일 상태 */
export function pushState({ ua, standalone, hasApis, permission, savedToken }: {
  ua: string; standalone: boolean; hasApis: boolean; permission: NotificationPermission | null; savedToken: boolean
}): PushState {
  if (isIos(ua) && !standalone) return 'needInstall' // 아이폰 사파리 탭에서는 푸시 API 자체가 없다
  if (!hasApis) return 'unsupported'
  if (permission === 'denied') return 'denied'
  return permission === 'granted' && savedToken ? 'on' : 'off'
}

function hasPushApis() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

function readSaved(uid: string): string | null {
  try { return localStorage.getItem(storeKey(uid)) } catch { return null }
}

export function currentPushState(uid: string): PushState {
  return pushState({
    ua: navigator.userAgent,
    standalone: isStandalone(),
    hasApis: hasPushApis(),
    permission: 'Notification' in window ? Notification.permission : null,
    savedToken: !!readSaved(uid),
  })
}

async function messaging() {
  const m = await import('firebase/messaging') // 알림을 켤 때만 불러온다 (첫 화면 무게를 늘리지 않게)
  if (!(await m.isSupported())) throw new Error('이 브라우저는 알림을 지원하지 않아요.')
  return { m, messaging: m.getMessaging(app) }
}

// ── 「알림 받기」 단계 (2026-12-02) ─────────────────────────────────────────
// 진기 폰(안드로이드 홈 화면 앱)에서 「켜는 중…」이 끝나지 않았다. 브라우저의 허용 요청 · 푸시 구독 · 저장은
// 응답이 안 오면 끝없이 기다릴 수 있다 → 단계마다 상한을 두고, 넘으면 어느 단계에서 멈췄는지 화면에 남긴다.
export type PushStep = 'permission' | 'worker' | 'token' | 'save'
export const PUSH_STEPS: PushStep[] = ['permission', 'worker', 'token', 'save']
/** 버튼에 보이는 글 */
export const PUSH_STEP_BUSY: Record<PushStep, string> = {
  permission: '허용을 기다리는 중…', worker: '알림 준비 중…', token: '알림 연결 중…', save: '저장 중…',
}
/** 단계 이름 (멈춘 곳 안내) */
export const PUSH_STEP_NAME: Record<PushStep, string> = {
  permission: '알림 허용', worker: '알림 준비', token: '알림 서버 연결', save: '등록 저장',
}
/** 단계마다 기다리는 상한. 허용은 사람이 누르는 시간이라 길게 */
export const PUSH_STEP_LIMIT_MS: Record<PushStep, number> = { permission: 30_000, worker: 20_000, token: 20_000, save: 15_000 }
const PUSH_STUCK_TEXT: Record<PushStep, string> = {
  permission: '알림 허용 답을 기다리다 멈췄어요. 허용 창이 안 보였다면 폰 설정에서 이 앱(또는 브라우저)의 알림을 켜고, 앱을 완전히 닫았다가 다시 열어 눌러 주세요.',
  worker: '알림 준비가 끝나지 않았어요. 앱을 완전히 닫았다가 다시 열어 눌러 주세요.',
  token: '알림 서버 연결이 끝나지 않았어요. 인터넷 연결을 확인하고, 앱을 완전히 닫았다가 다시 열어 눌러 주세요.',
  save: '알림 등록을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.',
}

/** 삼성 인터넷 — 2026-12-02 진기 폰(주소창 · 바로가기 앱 둘 다)에서 알림 허용 창이 뜨지 않았고, 같은 폰 크롬에서는 바로 켜졌다 */
const SAMSUNG_PERMISSION_TEXT = '알림 허용 답을 기다리다 멈췄어요. 삼성 인터넷에서 허용 창이 뜨지 않았다면, 크롬에서 gyeongang.com 을 열어 「알림 받기」를 눌러 주세요. 알림은 켠 브라우저로 와요.'
/** 멈춘 단계 안내 — 삼성 인터넷의 허용 단계만 따로 */
export function pushStuckText(step: PushStep, ua: string): string {
  return step === 'permission' && /SamsungBrowser/i.test(ua) ? SAMSUNG_PERMISSION_TEXT : PUSH_STUCK_TEXT[step]
}

/** 어느 단계에서 멈췄거나 실패했는지 — timedOut 이면 상한을 넘김, 아니면 그 단계에서 난 오류(cause) */
export class PushStepError extends Error {
  readonly step: PushStep
  readonly timedOut: boolean
  readonly cause: unknown
  constructor(step: PushStep, timedOut: boolean, cause?: unknown) {
    super(timedOut ? pushStuckText(step, typeof navigator === 'undefined' ? '' : navigator.userAgent) : `${PUSH_STEP_NAME[step]} 단계에서 실패`)
    this.name = 'PushStepError'
    this.step = step; this.timedOut = timedOut; this.cause = cause
  }
}

/** 한 단계 — 상한 안에 끝나지 않으면 PushStepError(timedOut). 실패도 단계를 붙여 던진다 */
export async function pushStep<T>(step: PushStep, work: () => Promise<T>, onStep?: (s: PushStep) => void): Promise<T> {
  onStep?.(step)
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new PushStepError(step, true)), PUSH_STEP_LIMIT_MS[step]) })
  try {
    return await Promise.race([work().catch(e => { throw new PushStepError(step, false, e) }), limit])
  } finally { clearTimeout(timer) }
}

/** 「알림 받기」 — 허락 → 서비스 워커 → 토큰 → 저장. onStep 으로 지금 단계를 알린다 */
export async function enablePush(uid: string, onStep?: (s: PushStep) => void): Promise<PushState> {
  // 이미 허용했으면 다시 묻지 않는다 — 묻는 창이 안 뜨는 환경에서 여기서 멈추지 않게
  const permission = Notification.permission === 'granted'
    ? 'granted'
    : await pushStep('permission', () => Notification.requestPermission(), onStep)
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  const { registration, m, msg } = await pushStep('worker', async () => {
    const registration = await navigator.serviceWorker.register(SW_URL)
    // 구독은 활성 워커가 있어야 된다 — 막 설치 중이면 활성이 될 때까지 (이 단계 상한 안에서)
    if (!registration.active) await navigator.serviceWorker.ready
    const { m, messaging: msg } = await messaging()
    return { registration, m, msg }
  }, onStep)
  const token = await pushStep('token', () => m.getToken(msg, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration }), onStep)
  if (!token) throw new PushStepError('token', false, new Error('알림 토큰을 받지 못했어요. 잠시 뒤 다시 해 주세요.'))
  await pushStep('save', () => setDoc(doc(db, 'users', uid, 'pushTokens', token), { createdAt: serverTimestamp(), ua: navigator.userAgent.slice(0, 300) }), onStep)
  try { localStorage.setItem(storeKey(uid), token) } catch { /* 저장 못 해도 알림은 온다 — 다음에 「켜기」가 다시 보일 뿐 */ }
  return 'on'
}

/** 멈춘 곳 안내 한 줄 — 「2/4 알림 준비 · 알림 허용: 허용됨」 (원인 찾기용. 영어 원문은 넣지 않는다) */
export function pushStepDetail(e: PushStepError, permission: NotificationPermission | null): string {
  const perm = permission === 'granted' ? '허용됨' : permission === 'denied' ? '차단됨' : permission === 'default' ? '아직 안 정함' : '알 수 없음'
  // 오류 코드, 없으면 이름(AbortError 같은 DOMException). 원인 찾기용으로 짧은 식별자만 — 영어 문장은 넣지 않는다
  const c = e.cause as { code?: unknown; name?: unknown } | undefined
  const id = typeof c?.code === 'string' ? c.code : typeof c?.name === 'string' && c.name !== 'Error' ? c.name : ''
  const code = id ? ` · ${id.slice(0, 60)}` : ''
  return `멈춘 곳: ${PUSH_STEPS.indexOf(e.step) + 1}/4 ${PUSH_STEP_NAME[e.step]}${e.timedOut ? '(시간 초과)' : ''} · 알림 허용: ${perm}${code}`
}

/**
 * 로그아웃 전에 이 기기 토큰을 지운다 (2026-11-29 보안 점검 L5) — 전엔 로그아웃해도 토큰 문서가 남아
 * 로그아웃한 폰에 가족 기록 알림이 계속 왔고, 같은 기기에 다른 계정이 로그인해도 앞사람 알림이 왔다.
 * 이 기기에 켠 적이 없으면 아무것도 안 한다(알림 모듈도 안 불러옴). 인터넷이 끊겨도 로그아웃이 막히지 않게 3초만 기다린다
 */
export async function forgetPushOnSignOut(uid: string, waitMs = 3000): Promise<void> {
  if (!readSaved(uid)) return
  await Promise.race([
    disablePush(uid).catch(() => undefined),
    new Promise(resolve => setTimeout(resolve, waitMs)),
  ])
}

/** 「알림 끄기」 — 이 기기 토큰만 지운다 (다른 폰은 그대로) */
export async function disablePush(uid: string): Promise<PushState> {
  const token = readSaved(uid)
  if (token) await deleteDoc(doc(db, 'users', uid, 'pushTokens', token))
  try { localStorage.removeItem(storeKey(uid)) } catch { /* 무시 */ }
  try { const { m, messaging: msg } = await messaging(); await m.deleteToken(msg) } catch { /* 토큰 문서를 지웠으니 서버는 더 안 보낸다 */ }
  return 'off'
}

/**
 * 앱을 열 때 — 이 기기가 알림을 켜 둔 상태면(권한 granted + 저장된 토큰) 토큰을 다시 받아 서버 문서를 새로 쓴다 (2026-11-29 점검 B5).
 * 서버가 죽은 토큰 문서를 지웠거나(isDeadTokenError) 브라우저가 토큰을 바꿨는데 localStorage 에 옛 토큰만 남으면
 * 「받고 있어요」로 보이는데 알림은 안 왔다. 실패해도 조용히 — 다음에 열 때 또 한다
 */
export async function refreshPush(uid: string): Promise<void> {
  const saved = readSaved(uid)
  if (!saved || !hasPushApis() || Notification.permission !== 'granted') return
  try {
    const registration = await navigator.serviceWorker.register(SW_URL)
    const { m, messaging: msg } = await messaging()
    const token = await m.getToken(msg, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
    if (!token) { forgetLocalPush(uid); return }
    if (token !== saved) await deleteDoc(doc(db, 'users', uid, 'pushTokens', saved)).catch(() => undefined)
    await setDoc(doc(db, 'users', uid, 'pushTokens', token), { createdAt: serverTimestamp(), ua: navigator.userAgent.slice(0, 300) })
    try { localStorage.setItem(storeKey(uid), token) } catch { /* 무시 */ }
  } catch (e) { console.warn('알림 토큰 새로 받기 실패', e) }
}

/** 이 기기에 남은 알림 토큰 사본만 지운다 — 탈퇴 뒤 (서버 문서는 deleteAccount 가 지웠다) */
export function forgetLocalPush(uid: string): void {
  try { localStorage.removeItem(storeKey(uid)) } catch { /* 무시 */ }
}
