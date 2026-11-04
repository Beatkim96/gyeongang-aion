// 가족 알림 받기 (2026-10-28 기능 3차 2) — 폰(브라우저)마다 한 번 「알림 받기」로 허락하고 토큰을 저장한다.
// 토큰: users/{uid}/pushTokens/{token} = { createdAt, ua } (규칙: 본인만). 「알림 끄기」는 이 기기 토큰을 지운다.
// 아이폰은 홈 화면에 추가(설치)한 상태에서만 웹 푸시가 된다 → 설치 안 됐으면 설치 안내를 먼저.
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { app, db } from '../firebase'
import { isIos, isStandalone } from './pwa'

/** 공개 VAPID 키 — 공개용이라 코드에 그대로 둔다 (설계 2026-10-28) */
export const VAPID_KEY = 'BKZAMx34gO49_-oZs1PEf1wGBeBgsUUI1iE0uCTxgGYYLRhUwtdM8NRGlBH8QSqX3x0D1sjBmlMrv7YmCoWUo-s'
const SW_URL = '/firebase-messaging-sw.js'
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

/** 「알림 받기」 — 허락 → 서비스 워커 등록 → 토큰 저장 */
export async function enablePush(uid: string): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  const registration = await navigator.serviceWorker.register(SW_URL)
  const { m, messaging: msg } = await messaging()
  const token = await m.getToken(msg, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
  if (!token) throw new Error('알림 토큰을 받지 못했어요. 잠시 뒤 다시 해 주세요.')
  await setDoc(doc(db, 'users', uid, 'pushTokens', token), { createdAt: serverTimestamp(), ua: navigator.userAgent.slice(0, 300) })
  try { localStorage.setItem(storeKey(uid), token) } catch { /* 저장 못 해도 알림은 온다 — 다음에 「켜기」가 다시 보일 뿐 */ }
  return 'on'
}

/** 「알림 끄기」 — 이 기기 토큰만 지운다 (다른 폰은 그대로) */
export async function disablePush(uid: string): Promise<PushState> {
  const token = readSaved(uid)
  if (token) await deleteDoc(doc(db, 'users', uid, 'pushTokens', token))
  try { localStorage.removeItem(storeKey(uid)) } catch { /* 무시 */ }
  try { const { m, messaging: msg } = await messaging(); await m.deleteToken(msg) } catch { /* 토큰 문서를 지웠으니 서버는 더 안 보낸다 */ }
  return 'off'
}
