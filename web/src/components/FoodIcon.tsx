// 음식 아이콘 한 장 (2026-11-05). 그림은 assets/food/{key}.webp — 비숑 세트와 같은 그림체로 힉스필드에서 뽑은 것.
// 그림 파일이 아직 없으면(생성 전·새 묶음) 종류별 단색 SVG 로 대신한다 → 빌드가 깨지지 않는다.
import { foodIconKey, type FoodIconKey } from '../lib/foodIcon'

const files = import.meta.glob('../assets/food/*.webp', { eager: true, import: 'default' }) as Record<string, string>
const src = (key: FoodIconKey) => files[`../assets/food/${key}.webp`]

const FALLBACK: Record<'feed' | 'treat' | 'human', string> = {
  feed: 'M3 10h18a1 1 0 0 1 1 1 8 8 0 0 1-4.5 7.2V20a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-1.8A8 8 0 0 1 2 11a1 1 0 0 1 1-1z',
  treat: 'M7 6a3 3 0 0 1 5 2h0a3 3 0 1 1 5-2 3 3 0 0 1-1 5.8v.4A3 3 0 1 1 12 16h0a3 3 0 1 1-4-3.8v-.4A3 3 0 0 1 7 6z',
  human: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm0 3a5 5 0 1 1 0 10 5 5 0 0 1 0-10z',
}

export default function FoodIcon({ kind, name, size = 40, className = '' }: { kind?: 'feed' | 'treat' | 'human'; name: string; size?: number; className?: string }) {
  const key = foodIconKey(kind, name)
  const url = src(key)
  const k = kind ?? 'feed'
  return url
    ? <img className={`food-ico food-ico-${k} ${className}`} src={url} alt="" width={size} height={size} draggable={false} />
    : <span className={`food-ico food-ico-${k} food-ico-fallback ${className}`} style={{ width: size, height: size }} aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d={FALLBACK[k]} /></svg></span>
}
