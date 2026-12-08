// 위험 식품 고정 목록 그대로 보여주는 화면. 🔴 목록에 글자를 더하거나 고치지 않고, 중독량 숫자는 띄우지 않는다.
import { useState } from 'react'
import { NOT_IN_LIST_MESSAGE, TOXIC_FOODS } from '@shared'
import FoodsTabs from '../components/FoodsTabs'
import AppLayout from '../components/AppLayout'
import dogStop from '../assets/3d/dog_stop.webp'
import FoodWarning from '../components/FoodWarning'
import { Badge, Card, Field } from '../components/ui'

// 독성 먼저, 주의 나중. 같은 단계끼리는 목록 순서 그대로 (sort 는 안정 정렬)
const ORDER = { toxic: 0, caution: 1 } as const
const FOODS = [...TOXIC_FOODS].sort((a, b) => ORDER[a.level] - ORDER[b.level])

export default function ToxicFoodsPage() {
  const [name, setName] = useState('')
  const q = name.replace(/\s/g, '')
  const shown = q ? FOODS.filter(f => [f.name, ...f.aliases].some(n => n.replace(/\s/g, '').includes(q) || q.includes(n.replace(/\s/g, '')))) : FOODS
  return <AppLayout title="위험 식품 목록" pet={dogStop}>
    {/* 12/6: 「음식」 위쪽 버튼으로 들어오는 화면이라 같은 버튼 줄을 여기에도 — 없으면 찾기 · 비교로 바로 못 돌아간다 */}
    <FoodsTabs />
    <div className="cols">
    <div className="stack">
      <Card tone="sky">
        <p>사람 음식을 기록할 때 이 목록과 먼저 대조해요. 목록은 고정이고 AI 로 만들지 않아요.</p>
        <Field label="음식 이름으로 찾기"><input placeholder="예: 포도, 초콜릿" value={name} onChange={e => setName(e.target.value)} /></Field>
        <FoodWarning name={name} />
      </Card>
      {/* 11/16 개편: 카드 하나에 한 품목씩 + 다른 이름·출처가 매번 펼쳐져 있어 훑기 어려웠다 → 한 카드 안 목록, 다른 이름·출처는 「자세히」 안 (출처는 그대로 다 있다).
          검색칸에 적으면 이름·다른 이름이 맞는 것만 남긴다 — 목록에 없는 음식에 대해서는 아무 판단도 덧붙이지 않는다 */}
      <Card>
        <p className="muted small num" role="status">{shown.length === FOODS.length ? `${FOODS.length}개 · 독성 먼저` : `${shown.length}개 찾음`}</p>
        <ul className="toxic-list">{shown.map(food => <li key={food.name} className={`toxic-item toxic-item-${food.level}`}>
          <div className="row toxic-head"><Badge tone={food.level}>{food.level === 'toxic' ? '독성' : '주의'}</Badge><h2 className="break">{food.name}</h2></div>
          <p>{food.note}</p>
          <details className="more">
            <summary>다른 이름 · 출처</summary>
            <p className="muted small break">이런 이름으로도 찾아요: {food.aliases.join(', ')}</p>
            <p className="muted small break">출처: {food.source}</p>
          </details>
        </li>)}</ul>
        {shown.length === 0 && <p className="muted">「{name.trim()}」은(는) 이 목록에 없어요.</p>}
      </Card>
      <Card tone="butter">
        <p><b>목록에 없다고 먹여도 된다는 뜻은 아니에요.</b></p>
        <p className="muted small">{NOT_IN_LIST_MESSAGE}</p>
      </Card>
    </div>
    {/* 11/5: 돋보기만 덩그러니 있던 오른쪽 장식 카드는 뺐다 (진기 「뜬금없다」) — 이 화면의 비숑은 제목 옆 dog_stop */}
    </div>
  </AppLayout>
}
