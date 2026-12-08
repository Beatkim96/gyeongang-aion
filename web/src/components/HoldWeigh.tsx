// 「체중을 모르면」 — 안고 재기 계산 (2026-11-16 인터뷰 근거 기능 4). 체중 칸 바로 아래 접힘.
// 결과는 onUse 로 체중 칸에 넣어 줄 뿐 저장하지 않는다. 문구는 사실만 (판정 없음).
import { useState } from 'react'
import { holdWeigh } from '../lib/holdWeigh'

const REASON = { empty: '두 칸을 모두 적으면 계산돼요', notBigger: '안고 잰 값이 내 몸무게보다 커야 해요', tooBig: '차이가 120 kg 을 넘어요. 숫자를 다시 확인해 주세요' } as const

export default function HoldWeigh({ onUse }: { onUse: (kg: number) => void }) {
  const [withDog, setWithDog] = useState('')
  const [alone, setAlone] = useState('')
  const [used, setUsed] = useState<number | null>(null)
  const r = holdWeigh(withDog, alone)
  return <details className="more hold-weigh">
    <summary>체중을 모르면 — 안고 재기</summary>
    <div className="stack hold-weigh-body">
      <p className="muted small">강아지를 안고 체중계에 올라간 값에서 내 몸무게를 빼요.</p>
      <div className="hold-weigh-row">
        <label>안고 잰 몸무게 (kg)<input type="number" inputMode="decimal" min="0" step="any" value={withDog} onChange={e => { setWithDog(e.target.value); setUsed(null) }} /></label>
        <label>내 몸무게 (kg)<input type="number" inputMode="decimal" min="0" step="any" value={alone} onChange={e => { setAlone(e.target.value); setUsed(null) }} /></label>
      </div>
      {r.ok
        ? <div className="hold-weigh-result"><span>차이 <b className="num">{r.kg} kg</b></span>
            <button type="button" className="btn btn-secondary" onClick={() => { onUse(r.kg); setUsed(r.kg) }}>{used === r.kg ? '체중 칸에 넣었어요' : '체중 칸에 넣기'}</button></div>
        : <p className="muted small" role="status">{REASON[r.reason]}</p>}
      <p className="muted small">집 체중계는 보통 0.1 kg 단위라, 작은 강아지는 몇백 g 차이가 날 수 있어요.</p>
    </div>
  </details>
}
