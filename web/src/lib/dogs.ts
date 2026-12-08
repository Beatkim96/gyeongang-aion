import { useEffect, useRef, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import type { Dog } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from './auth'
import { friendlyError } from './errors'

export type OwnedDog = Dog & { id: string }

/** 이만큼 지나도 못 불러오면 「연결을 확인해 주세요」를 같이 보인다 (2026-11-29 점검 B1) */
export const DOGS_STALL_MS = 6000
/** 캐시 값만 이만큼 이어지면 「연결이 끊겼어요」 띠 — 온라인에서도 첫 스냅샷은 잠깐 캐시라 바로 띄우면 깜빡인다 */
export const OFFLINE_AFTER_MS = 1500

type SnapLike = { exists(): boolean; metadata: { fromCache: boolean } }
/**
 * 이 스냅샷을 「정말 없음」으로 믿어도 되나 (2026-11-29 점검 B1).
 * 연결이 끊긴 채 열면 Firestore 는 캐시에서 「문서 없음」 스냅샷을 먼저 준다 — 그걸 「강아지 0마리」로 읽어
 * 홈이 「우리 개 등록」으로 튕겼고, 연결이 돌아와도 등록 화면에 남아 같은 강아지를 또 등록하게 됐다.
 * 캐시에서 온 「없음」은 서버 답이 아니다(= 'wait'). 서버가 「없음」이라고 답했을 때만 'missing'
 */
export function snapshotState(snap: SnapLike): 'exists' | 'missing' | 'wait' {
  if (snap.exists()) return 'exists'
  return snap.metadata.fromCache ? 'wait' : 'missing'
}

/**
 * 강아지가 없을 때 등록 화면으로 보내도 되나 — 서버가 「0마리」라고 확인해 준 때만 (2026-11-29 진기: 연결이 끊겼으면 등록 화면 말고 오늘 화면 틀 + 안내)
 */
export function shouldSendToRegister({ dogs, loading, offline, error }: { dogs: unknown[]; loading: boolean; offline: boolean; error: string }) {
  return !loading && !error && !offline && dogs.length === 0
}

const isPermissionDenied = (e: unknown) => {
  const code = (e as { code?: string })?.code
  return code === 'permission-denied' || code === 'firestore/permission-denied'
}
// 개 문서 한 칸: 강아지 · null(못 읽음 — 권한 없음이나 서버가 없다고 함) · 'cache-miss'(연결이 끊겨 캐시에도 없음 — 연결되면 채워진다)
type DogSlot = OwnedDog | null | 'cache-miss'

/**
 * 내 강아지 목록 — users/{uid}.dogs 의 id 마다 개 문서를 **실시간으로** 본다 (2026-11-29 점검 B7: 예전엔 getDoc 한 번이라
 * 가족이 빠지거나 체중을 바꿔도 새로고침 전까지 그대로였다).
 * - loading 은 처음 한 번 다 읽을 때까지만 true — 그 뒤 목록이 바뀌는 동안엔 마지막으로 다 읽은 목록을 그대로 보인다(깜빡임 없이)
 * - offline: 서버 확인 없이 캐시(IndexedDB, firebase.ts persistentLocalCache) 값만 보고 있는 중. 화면은 캐시 강아지로 그대로 그리고 띠만 띄운다.
 *   🔴 offline 이면 강아지가 0마리로 보여도 등록 화면으로 보내지 않는다 (shouldSendToRegister)
 * - stalled: 불러오는 중인 채로 DOGS_STALL_MS 가 지나면 true → 화면이 연결 안내를 같이 띄운다 (components/ui Loading slow)
 */
export function useDogs() {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [ids, setIds] = useState<string[] | null>(null)
  const [docs, setDocs] = useState<Record<string, DogSlot>>({})
  const [error, setError] = useState('')
  const [stalled, setStalled] = useState(false)
  const [cacheOnly, setCacheOnly] = useState(false)
  const [offline, setOffline] = useState(false)
  const last = useRef<{ uid: string; dogs: OwnedDog[] } | null>(null)
  // reload(): 예전 화면들이 서버 함수 뒤에 부르던 「다시 읽기」. 이제 개 문서를 실시간으로 봐서 꼭 필요하진 않지만, 구독을 새로 시작한다
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!uid) return
    setError('')
    // includeMetadataChanges: 캐시 값 → 서버 확인으로 바뀌는 것(값은 같고 fromCache 만 바뀜)도 받아야 띠를 내린다
    const unsubscribe = onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, profile => {
      setCacheOnly(profile.metadata.fromCache)
      // 캐시에도 내 문서가 없다(연결 끊긴 채 처음 연 기기) → 「0마리」가 아니라 「모름」. 목록은 비워 두고 offline 으로 둔다
      const next: string[] = snapshotState(profile) === 'wait' ? [] : profile.data()?.dogs ?? []
      setIds(prev => (prev && prev.join(',') === next.join(',') ? prev : next))
    }, e => setError(friendlyError(e)))
    return () => { unsubscribe(); setIds(null) }
  }, [uid, tick])

  const key = ids?.join(',') ?? null
  useEffect(() => {
    if (!uid || key === null) return
    const list = key ? key.split(',') : []
    // 목록에서 빠진 id 는 지운다 (남는 id 는 새 구독이 바로 같은 값을 다시 준다)
    setDocs(prev => Object.fromEntries(Object.entries(prev).filter(([id]) => list.includes(id))))
    const stops = list.map(id => onSnapshot(doc(db, 'dogs', id), snap => {
      const state = snapshotState(snap)
      setDocs(prev => ({ ...prev, [id]: state === 'exists' ? { ...snap.data() as Dog, id: snap.id } : state === 'wait' ? 'cache-miss' : null }))
    }, e => {
      // 한 마리를 못 읽어도(권한 없음) 나머지는 보인다 (2026-11-26 점검 B1). 다른 오류(연결 등)는 알린다
      if (isPermissionDenied(e)) setDocs(prev => ({ ...prev, [id]: null }))
      else setError(friendlyError(e))
    }))
    return () => stops.forEach(stop => stop())
  }, [uid, key, tick])

  const slots = ids?.map(id => docs[id]) ?? []
  const ready = uid !== null && ids !== null && slots.every(slot => slot !== undefined)
  if (ready) last.current = { uid, dogs: slots.flatMap(slot => slot && slot !== 'cache-miss' ? [slot] : []) }
  const shown = last.current && last.current.uid === uid ? last.current.dogs : null
  const dogs = shown ?? []
  const loading = shown === null && !error
  const missingFromCache = slots.includes('cache-miss')

  useEffect(() => {
    if (!loading) { setStalled(false); return }
    const timer = window.setTimeout(() => setStalled(true), DOGS_STALL_MS)
    return () => window.clearTimeout(timer)
  }, [loading])
  useEffect(() => {
    if (!(cacheOnly || missingFromCache)) { setOffline(false); return }
    const timer = window.setTimeout(() => setOffline(true), OFFLINE_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [cacheOnly, missingFromCache])

  // 캐시만 있는 동안엔 서버가 「0마리」라고 말한 게 아니다 — 띠가 뜨기 전 1.5초 사이에도 등록 화면으로 보내지 않게 offline 으로 친다
  const unconfirmed = cacheOnly || missingFromCache
  // settled: 지금 목록(ids)의 개 문서를 다 받았다 — 새로 등록한 강아지처럼 아직 오는 중이면 false (TodayPage 주소 바로잡기가 기다린다)
  // confirmed: 개 문서까지 다 받았고 서버가 확인한 목록이다 — 「예시 강아지가 아직 없다」처럼 없다는 걸 믿고 새로 만들 때 본다 (덜 온 목록을 믿으면 2마리가 생겼다, 2026-11-29)
  return { dogs, loading, stalled, settled: ready, confirmed: ready && !unconfirmed && !error, offline: offline || (unconfirmed && dogs.length === 0), offlineBanner: offline, error, reload: () => setTick(t => t + 1) }
}
