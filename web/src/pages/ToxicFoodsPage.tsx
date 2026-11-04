// 위험 식품 고정 목록 그대로 보여주는 화면. 🔴 목록에 글자를 더하거나 고치지 않고, 중독량 숫자는 띄우지 않는다.
import { useState } from 'react'
import { NOT_IN_LIST_MESSAGE, TOXIC_FOODS } from '@shared'
import AppLayout from '../components/AppLayout'
import FoodWarning from '../components/FoodWarning'
import { Badge, Card, Field } from '../components/ui'
import magnifier from '../assets/3d/magnifier.webp'

// 독성 먼저, 주의 나중. 같은 단계끼리는 목록 순서 그대로 (sort 는 안정 정렬)
const ORDER = { toxic: 0, caution: 1 } as const
const FOODS = [...TOXIC_FOODS].sort((a, b) => ORDER[a.level] - ORDER[b.level])

export default function ToxicFoodsPage() {
  const [name, setName] = useState('')
  return <AppLayout title="위험 식품 목록">
    <div className="cols">
    <div className="stack">
      <Card tone="sky">
        <p>사람 음식을 기록할 때 이 목록과 먼저 대조해요. 목록은 고정이고 AI 로 만들지 않아요.</p>
        <Field label="음식 이름으로 찾기"><input value={name} onChange={e => setName(e.target.value)} /></Field>
        <FoodWarning name={name} />
      </Card>
      {FOODS.map(food => <Card key={food.name}>
        <div className="row"><Badge tone={food.level}>{food.level === 'toxic' ? '독성' : '주의'}</Badge><h2 className="break">{food.name}</h2></div>
        <p>{food.note}</p>
        <p className="muted small break">이런 이름으로도 찾아요: {food.aliases.join(', ')}</p>
        <p className="muted small break">출처: {food.source}</p>
      </Card>)}
      <Card tone="butter">
        <p><b>목록에 없다고 먹여도 된다는 뜻은 아니에요.</b></p>
        <p className="muted small">{NOT_IN_LIST_MESSAGE}</p>
      </Card>
    </div>
    <Card tone="blush" className="side-art">
      <img className="art" src={magnifier} alt="" width="355" height="400" style={{ width: 130 }} />
    </Card>
    </div>
  </AppLayout>
}
