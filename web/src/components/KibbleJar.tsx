// 홈(우리 강아지)의 사료통 — 오늘 먹은 열량 / 권장 비율만큼 사료가 쌓여 있다.
// v3 (2026-11-06, 진기 「다 채워 놓고 가려 놓은 것 같다 — 빈 통 + 알갱이 따로, 제대로」):
//   · jar_glass.webp  — 진짜 빈 유리통 (11/4 생성 empty_a 의 배경 제거본). 안쪽(캐비티)만 알파 18%→32% 라 뒤의 알갱이가 비쳐 보이고, 벽·테두리·뚜껑·바닥 띠는 그대로
//   · 알갱이 kibble_0..6.webp 를 캐비티 안에 **한 알씩** 쌓는다 — 줄마다 엇갈린 격자 + 흔들림 + 회전 + 크기 차이. 비율만큼 아래부터 N 알을 보여 주니
//     윗면이 저절로 울퉁불퉁하고, 21% 면 바닥에 한두 줄만 있다 (사진을 잘라 가리던 방식 폐기)
//   · 배치는 storageKey 로 시드를 만들어 **같은 강아지는 늘 같은 더미** (새로고침해도 알갱이가 안 섞인다). 규칙은 docs/design/2026-11-04/gen/jar/make_jar2.py 와 같다
//   · 🎬 기록하고 돌아오면 늘어난 알갱이만 뚜껑 아래에서 차례로 떨어져 제자리에 앉는다 (지난 높이는 sessionStorage['gg:jar:{dogId}:{date}']). 줄어들면 그냥 사라진다
//   · 움직임 줄이기(prefers-reduced-motion)면 바로 최종 상태
// 🔴 숫자만 그린다 — 넘어도 통은 가득에서 멈추고, 넘은 양은 화면이 숫자로 따로 적는다 (판정 없음).
// role="progressbar" 인 이유: e2e 가 getByRole('progressbar') 로 찾는다 (예전 ProgressRing 과 같은 속성).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import jarGlass from '../assets/3d/jar_glass.webp'

const SPRITES = Object.values(import.meta.glob('../assets/3d/kibble_*.webp', { eager: true, import: 'default' })) as string[]

// 그림(720×967) 기준. 캐비티 = 유리 안쪽 — 행마다 [y%, 왼쪽 x%, 오른쪽 x%] (make_jar2.py 가 잰 값. 그림을 바꾸면 다시 잰다)
const IMG_W = 720
const IMG_H = 967
const LID_BOTTOM = 19.48 // 뚜껑 아랫선 % — 알갱이는 여기서 떨어지기 시작한다
const ROWS: [number, number, number][] = [
  [23.39, 20.3, 80.14], [26.45, 17.15, 83.81], [29.51, 13.3, 87.66], [32.57, 10.32, 90.03], [35.64, 8.84, 91.51], [38.7, 7.7, 92.56],
  [41.76, 7.09, 93.18], [44.82, 7.0, 93.26], [47.88, 7.0, 93.18], [50.94, 7.0, 93.18], [54.01, 7.0, 93.18], [57.07, 7.0, 93.18],
  [60.13, 7.0, 93.18], [63.19, 7.09, 93.18], [66.25, 7.09, 93.18], [69.32, 7.26, 93.09], [72.38, 7.26, 93.09], [75.44, 7.26, 93.09],
  [78.5, 7.26, 93.18], [81.56, 7.7, 92.48], [84.63, 9.19, 91.25], [87.69, 12.51, 88.54], [90.75, 21.61, 79.27], [93.88, 49.96, 55.29],
]
const D = 8.2 // 알갱이 지름 (그림 폭 %)
const MIN_SHOWN = 0.04 // 0 이 아닌데 너무 적으면 몇 알은 보이게 (숫자는 칩·칸이 정확히 적는다)

type Piece = { x: number; y: number; s: number; rot: number; k: number }
const clamp01 = (n: number) => Math.min(Math.max(n, 0), 1)
const visible = (ratio: number) => (ratio <= 0 ? 0 : Math.max(ratio, MIN_SHOWN))
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
function mulberry32(seed: number) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
function cavityAt(y: number): [number, number] {
  for (let i = 0; i + 1 < ROWS.length; i++) {
    const [y1, l1, r1] = ROWS[i]; const [y2, l2, r2] = ROWS[i + 1]
    if (y >= y1 && y <= y2) { const t = (y - y1) / (y2 - y1); return [l1 + (l2 - l1) * t, r1 + (r2 - r1) * t] }
  }
  return y < ROWS[0][0] ? [ROWS[0][1], ROWS[0][2]] : [ROWS[ROWS.length - 1][1], ROWS[ROWS.length - 1][2]]
}
/** 아래→위로 쌓인 알갱이 목록 (가득 찼을 때 전부). 줄마다 엇갈림, 열 0.86D · 줄 0.70D 로 살짝 겹쳐야 더미로 보인다. 줄 안은 섞어서 윗줄이 부분만 차도 자연스럽게 */
function pack(seed: number): Piece[] {
  const rnd = mulberry32(seed); const out: Piece[] = []; const ky = IMG_W / IMG_H
  const wmax = Math.max(...ROWS.map(([, l, r]) => r - l))
  const floor = [...ROWS].reverse().find(([, l, r]) => r - l >= 0.85 * wmax)![0] // 바닥 둥근 모서리는 건너뛰고 거의 전폭인 줄부터
  let y = floor - D * 0.25; let row = 0
  while (y > ROWS[0][0] + D * 0.35) {
    const [l, r] = cavityAt(y); const xs: number[] = []
    for (let x = l + D * 0.5 + (row % 2 ? D * 0.48 : 0); x <= r - D * 0.45; x += D * 0.86) xs.push(x)
    const line = xs.map(x => ({ x: x + (rnd() * 0.24 - 0.12) * D, y: y + (rnd() * 0.2 - 0.1) * D * ky, s: D * (0.86 + rnd() * 0.22), rot: rnd() * 360, k: Math.floor(rnd() * SPRITES.length) }))
    for (let i = line.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [line[i], line[j]] = [line[j], line[i]] }
    out.push(...line); y -= D * 0.70 * ky; row++
  }
  return out
}
function readStored(key: string) {
  try { const v = Number(sessionStorage.getItem(key)); return Number.isFinite(v) ? clamp01(v) : 0 } catch { return 0 }
}
function writeStored(key: string, ratio: number) {
  try { sessionStorage.setItem(key, String(ratio)) } catch { /* 시크릿 창 등 — 저장 못 해도 그리는 데는 지장 없다 */ }
}

export default function KibbleJar({ value, max, storageKey, size = 200 }: { value: number; max: number; storageKey: string; size?: number }) {
  const ratio = max > 0 ? clamp01(value / max) : 0
  const pieces = useMemo(() => pack(hash(storageKey.split(':').slice(0, 3).join(':'))), [storageKey]) // 날짜까지 포함 — 날마다 더미 모양이 조금 다르다
  const total = pieces.length
  const count = (r: number) => Math.round(total * visible(r))
  // 처음엔 지난번에 보여준 높이(없으면 0)로 그리고, 바로 새 값으로 — 늘어난 알갱이는 떨어지는 애니메이션
  const [shown, setShown] = useState(() => count(readStored(storageKey)))
  const prevRef = useRef(shown)
  const [dropFrom, setDropFrom] = useState<number | null>(null) // 이 번호부터 떨어진다
  useEffect(() => {
    const target = count(ratio); const prev = prevRef.current
    prevRef.current = target; writeStored(storageKey, ratio)
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    setShown(target)
    // 늘어났을 때만 켜고, 여기서 끄지 않는다 — 개발 모드(StrictMode)는 마운트 효과를 두 번 돌려서 두 번째엔 prev === target 이라 끄면 연출이 취소된다 (11/6 확인). 끄는 건 타이머가
    if (reduce || target <= prev) return
    setDropFrom(prev)
    const t = window.setTimeout(() => setDropFrom(null), 1400 + 900)
    return () => window.clearTimeout(t)
  }, [ratio, storageKey]) // eslint-disable-line react-hooks/exhaustive-deps -- count 는 total 에만 의존
  const height = Math.round(size * IMG_H / IMG_W)
  return (
    <div className="jar" style={{ width: size, height }}
      role="progressbar" aria-label="오늘 먹은 열량" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-valuetext={`${Math.round(value)} / ${max} kcal`}>
      <div className="jar-pile" aria-hidden="true">
        {pieces.slice(0, shown).map((p, i) => {
          const drop = dropFrom != null && i >= dropFrom
          // 차례로 떨어지되 전체는 1.4초 안에 — 알갱이가 많으면 간격을 줄인다 (한꺼번에 와르르 X)
          const step = dropFrom == null ? 0 : Math.min(55, 1400 / Math.max(1, shown - dropFrom))
          const style = { left: `${p.x}%`, top: `${p.y}%`, width: `${p.s}%`, '--rot': `${p.rot}deg`, '--dy': `${(p.y - LID_BOTTOM) / 100 * height}px`, animationDelay: drop ? `${Math.round((i - dropFrom) * step)}ms` : undefined } as CSSProperties
          return <img key={i} className={`jar-piece${drop ? ' jar-piece-drop' : ''}`} src={SPRITES[p.k]} alt="" draggable={false} style={style} />
        })}
      </div>
      <img className="jar-glass" src={jarGlass} alt="" width={IMG_W} height={IMG_H} draggable={false} />
    </div>
  )
}
