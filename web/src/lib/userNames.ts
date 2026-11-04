import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'

// Promise도 캐시해서 동시에 들어온 기록들이 같은 uid를 중복 조회하지 않는다.
export function createUserNameLookup() {
  const names = new Map<string, Promise<string>>()
  return (uid: string): Promise<string> => {
    const cached = names.get(uid)
    if (cached) return cached
    const result = getDoc(doc(db, 'users', uid)).then(snap => {
      const name: unknown = snap.data()?.displayName
      if (typeof name !== 'string' || !name.trim()) throw new Error('급여자 이름을 찾을 수 없어요. 팀원에게 확인해 주세요.')
      return name
    }).catch((error: unknown) => {
      const code = (error as { code?: string })?.code
      if (code === 'permission-denied' || code === 'firestore/permission-denied') return '가족'
      throw error
    })
    names.set(uid, result)
    return result
  }
}
