import { doc, getDoc } from 'firebase/firestore'
import { DELETED_USER } from '@shared/deletedUser'
import { db } from '../firebase'

// Promise도 캐시해서 동시에 들어온 기록들이 같은 uid를 중복 조회하지 않는다.
export function createUserNameLookup() {
  const names = new Map<string, Promise<string>>()
  return (uid: string): Promise<string> => {
    if (uid === DELETED_USER) return Promise.resolve('탈퇴한 가족') // 읽을 문서가 없다 — 읽으면 권한 오류로 그냥 「가족」이 된다
    const cached = names.get(uid)
    if (cached) return cached
    const result = getDoc(doc(db, 'users', uid)).then(snap => {
      const name: unknown = snap.data()?.displayName
      // 이름이 없는 계정(구글 이름 비공개 등)이면 「가족」 — 예전엔 오류를 던져 오늘 화면 기록 전체가 사라지고
      // 개발자용 문구 「팀원에게 확인해 주세요」가 보였다 (2026-10-18 점검 M2 의 남은 줄, 11/26 고침)
      if (typeof name !== 'string' || !name.trim()) return '가족'
      return name
    }).catch((error: unknown) => {
      const code = (error as { code?: string })?.code
      if (code === 'permission-denied' || code === 'firestore/permission-denied') return '가족'
      // 2026-11-29 점검 B11: 연결 등 다른 실패는 캐시에서 지워 다음에 다시 읽고, 이번엔 「가족」으로 보인다.
      // 예전엔 실패한 Promise 가 캐시에 남아 다음 스냅샷도 같은 오류였다 (화면을 나갔다 와야 풀렸다)
      names.delete(uid)
      return '가족'
    })
    names.set(uid, result)
    return result
  }
}
