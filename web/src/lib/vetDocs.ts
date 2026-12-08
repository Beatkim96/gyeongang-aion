// 병원 기록 파일 다루기 (2026-11-25) — Storage 는 이 화면에서만 써서 여기서 늦게 연다 (다른 화면 번들에 안 끼게).
// 🔴 파일은 getBlob 으로만 받는다 — 매번 storage.rules(가족만)를 거친다. getDownloadURL 은 주소만 알면 누구나 여는 링크라 쓰지 않는다.
//    그래서 버킷에 CORS 설정이 필요하다 (저장소 루트 storage.cors.json — 배포 전에 `gcloud storage buckets update gs://<버킷> --cors-file=storage.cors.json`)
import { connectStorageEmulator, deleteObject, getBlob, getStorage, ref, uploadBytes, type FirebaseStorage } from 'firebase/storage'
import { collection, deleteDoc, doc, runTransaction, serverTimestamp, writeBatch } from 'firebase/firestore'
import { VET_DOC_MAX_BYTES, vetDocStoragePath } from '@shared/vetDocs'
import { app, db } from '../firebase'
import type { VetDocPayload } from './vetDocForm'

let storage: FirebaseStorage | null = null
function vetStorage() {
  if (storage) return storage
  storage = getStorage(app)
  if (import.meta.env.VITE_USE_EMULATOR === '1') connectStorageEmulator(storage, '127.0.0.1', 9199)
  return storage
}

/** 옮겨 적기에 보낼 수 있는 PDF 크기 — 서버 MAX_VETDOC_BASE64(700만 자 ≈ 5MB) 안쪽 */
export const PDF_READ_MAX_BYTES = 5 * 1024 * 1024
/** 보관용 사진 긴 변 — 결과지 글자가 읽히는 정도. 성분표(1600)보다 조금 크게 */
const IMAGE_MAX_PX = 2000

export type PreparedFile = { isPdf: boolean; blob: Blob; base64: string; mimeType: 'image/jpeg' | 'application/pdf'; previewUrl: string }

const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

/**
 * 고른 파일 → 올릴 모양. 사진은 JPEG 로 다시 만들어(긴 변 2000px) 사진 속 위치 정보(EXIF) 같은 것도 빠진다.
 * PDF 는 그대로. 10MB 넘으면 거절
 */
export async function prepareVetFile(file: File): Promise<PreparedFile> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > VET_DOC_MAX_BYTES) throw new Error('PDF 가 10MB 보다 커요. 나눠서 올려 주세요.')
    return { isPdf: true, blob: file, base64: await toBase64(file), mimeType: 'application/pdf', previewUrl: URL.createObjectURL(file) }
  }
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, IMAGE_MAX_PX / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('사진을 열지 못했어요.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('사진을 열지 못했어요.')), 'image/jpeg', 0.88))
    if (blob.size > VET_DOC_MAX_BYTES) throw new Error('사진이 너무 커요.')
    return { isPdf: false, blob, base64: await toBase64(blob), mimeType: 'image/jpeg', previewUrl: URL.createObjectURL(blob) }
  } finally { URL.revokeObjectURL(url) }
}

/**
 * 저장 — 🔴 문서를 먼저 쓰고 파일을 올린다 (2026-11-29 보안 점검 M4). storage.rules 가 「같은 자리의 vetDocs 문서가 있고,
 * 올린 사람·파일 자리가 맞을 때만」 올리기를 받는다 — 전엔 문서 없이 아무 자리에나 10MB 씩 올릴 수 있었다.
 * 파일 올리기가 실패하면 방금 쓴 문서를 지운다 (파일 없는 기록이 남지 않게). 그 사이 잠깐 목록에 보일 수 있는데, 원본은 누를 때 받으니 문제없다.
 * 문서 id 를 먼저 만들어야 경로(vetDocs/{dogId}/{docId}/file.*)가 정해진다
 */
export async function saveVetDoc(dogId: string, uid: string, file: PreparedFile, payload: VetDocPayload): Promise<string> {
  const docRef = doc(collection(db, 'dogs', dogId, 'vetDocs'))
  const storagePath = vetDocStoragePath(dogId, docRef.id, file.isPdf)
  const fileRef = ref(vetStorage(), storagePath)
  // 트랜잭션 — 끊겨 있으면 대기열에 안 남고 실패한다. setDoc 이면 나중에 문서만 올라가 파일 없는 기록이 남는다 (2026-11-29 합친 결과 검토 #4)
  await runTransaction(db, async tx => { tx.set(docRef, { ...payload, storagePath, by: uid, createdAt: serverTimestamp() }) })
  try {
    await uploadBytes(fileRef, file.blob, { contentType: file.mimeType, customMetadata: { by: uid } })
  } catch (e) {
    await deleteDoc(docRef).catch(() => undefined)
    throw e
  }
  return docRef.id
}

/** 지우기 — 파일 먼저 (문서가 먼저 지워지고 파일 지우기가 실패하면 보이지 않는 파일이 남는다). 파일이 이미 없으면 그냥 넘어간다 */
export async function deleteVetDoc(dogId: string, docId: string, storagePath: string) {
  try { await deleteObject(ref(vetStorage(), storagePath)) } catch (e) {
    if ((e as { code?: string }).code !== 'storage/object-not-found') throw e
  }
  await deleteDoc(doc(db, 'dogs', dogId, 'vetDocs', docId))
}

/** 원본 받기 — 규칙(가족만)을 매번 거친다. 화면은 이걸 objectURL 로 바꿔 보여 준다 */
export function fetchVetFile(storagePath: string): Promise<Blob> {
  return getBlob(ref(vetStorage(), storagePath))
}

/** 옮겨 적은 체중을 체중 기록으로도 — WeightPage 「체중 남기기」와 같은 batch (기록은 오늘 시각으로, 개 체중도 같이) */
export async function addWeightFromVetDoc(dogId: string, uid: string, kg: number) {
  const batch = writeBatch(db)
  batch.set(doc(collection(db, 'dogs', dogId, 'weights')), { kg, at: serverTimestamp(), by: uid })
  batch.update(doc(db, 'dogs', dogId), { weightKg: kg })
  await batch.commit()
}
