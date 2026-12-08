// 흔들린 사진 감지 (2026-11-19 영문 실험 — 결과 c:\MJC\실습\AI융합\results\en_1119\결과.md)
// 흔들림은 한 방향으로만 번진다 → 네 방향(0·45·90·135도) 밝기 차의 상위 1% 값을 비교해 「가장 약한 방향 / 가장 센 방향」이 낮으면 흔들린 것.
// 그냥 선명도(라플라시안)는 사진 내용·표 크기에 따라 수십 배 달라서 못 썼다 (원본인데 25, 흔들렸는데 494).
// 잰 값: 원본 82장(영문 20 + 국내 62) 최저 0.59 · 흔들림 2% 이상 대부분 0.5 아래 → 기준 0.5 (오탐 0). 막지 않고 묻기만 한다
export const SHAKE_RATIO_BELOW = 0.5

/** 회색조 픽셀(0~255 정수) → 방향 비율 0~1. 1 에 가까울수록 고르게 선명 */
export function directionalRatio(gray: Uint8ClampedArray | number[], w: number, h: number): number {
  if (w < 3 || h < 3) return 1
  const hist = [0, 1, 2, 3].map(() => new Uint32Array(256))
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      hist[0][Math.abs(gray[i + 1] - gray[i - 1])]++              // 가로
      hist[1][Math.abs(gray[i + w + 1] - gray[i - w - 1])]++      // 대각 ↘
      hist[2][Math.abs(gray[i + w] - gray[i - w])]++              // 세로
      hist[3][Math.abs(gray[i + w - 1] - gray[i - w + 1])]++      // 대각 ↙
    }
  }
  const total = (w - 2) * (h - 2)
  const p99 = (hs: Uint32Array) => {
    let seen = 0
    for (let v = 0; v < 256; v++) { seen += hs[v]; if (seen >= total * 0.99) return v }
    return 255
  }
  const e = hist.map(p99)
  const max = Math.max(...e)
  return max === 0 ? 1 : Math.min(...e) / max
}

/** 캔버스(앱이 보내는 사진) → 방향 비율. 긴 변 1024 로 줄여서 잰다 (실험과 같은 조건) */
export function shakeRatio(source: HTMLCanvasElement): number {
  const scale = Math.min(1, 1024 / Math.max(source.width, source.height))
  const w = Math.max(1, Math.round(source.width * scale)), h = Math.max(1, Math.round(source.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return 1
  ctx.drawImage(source, 0, 0, w, h)
  const { data } = ctx.getImageData(0, 0, w, h)
  const gray = new Uint8ClampedArray(w * h)
  for (let i = 0; i < gray.length; i++) gray[i] = Math.round(0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2])
  return directionalRatio(gray, w, h)
}
