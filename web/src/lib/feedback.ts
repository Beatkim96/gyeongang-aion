import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

/** 규칙이 받는 모양 그대로: by · text(1~1000자) · path(200자 이하) · createdAt */
export async function sendFeedback(uid: string, text: string, path: string): Promise<void> {
  await addDoc(collection(db, 'feedback'), { by: uid, text: text.trim().slice(0, 1000), path: path.slice(0, 200), createdAt: serverTimestamp() })
}
