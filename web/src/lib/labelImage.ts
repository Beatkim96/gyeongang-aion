// 사진은 메모리에서만 처리하고 저장하지 않는다.
// shake = 흔들림 방향 비율 (lib/shake.ts) — SHAKE_RATIO_BELOW 보다 낮으면 화면이 「다시 찍을까요?」를 묻는다 (2026-11-19)
import { shakeRatio } from './shake'

export async function labelImage(file: File): Promise<{ dataUrl: string; shake: number }> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.naturalWidth * scale)
    canvas.height = Math.round(image.naturalHeight * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('사진을 읽지 못했어요.')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return { dataUrl: canvas.toDataURL('image/jpeg', 0.85), shake: shakeRatio(canvas) }
  } finally { URL.revokeObjectURL(url) }
}
