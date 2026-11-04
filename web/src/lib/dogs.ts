import { useEffect, useState } from 'react'
import { doc, getDoc, onSnapshot } from 'firebase/firestore'
import type { Dog } from '@shared/types'
import { db } from '../firebase'
import { useAuth } from './auth'
import { friendlyError } from './errors'

export type OwnedDog = Dog & { id: string }
export function useDogs() {
  const { user } = useAuth()
  const [dogs, setDogs] = useState<OwnedDog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!user) return
    let active = true
    let revision = 0
    setLoading(true)
    setError('')
    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), async profile => {
      const current = ++revision
      try {
        const ids: string[] = profile.data()?.dogs ?? []
        const snapshots = await Promise.all(ids.map(id => getDoc(doc(db, 'dogs', id))))
        if (active && current === revision) {
          setDogs(snapshots.filter(snap => snap.exists()).map(snap => ({ ...snap.data() as Dog, id: snap.id })))
          setLoading(false)
        }
      } catch (e) {
        if (active && current === revision) { setError(friendlyError(e)); setLoading(false) }
      }
    }, e => { if (active) { setError(friendlyError(e)); setLoading(false) } })
    return () => { active = false; unsubscribe() }
  }, [user])
  return { dogs, loading, error }
}
