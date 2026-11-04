// 음식 관리 — 내가 등록한 음식 목록 · 자주 주는 것에 추가/빼기 · 내 목록에서 숨기기.
// 🔴 「삭제」가 아니라 「숨기기」(2026-10-17 진기 결정): foods 는 모두가 같이 쓰는 공용 목록이라, 내가 숨겨도 다른 사람에게는 그대로 보인다.
import { useEffect, useRef, useState } from 'react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import type { Food } from '@shared'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { withoutHidden } from '../lib/hiddenFoods'
import { setHiddenFood, setSavedFood, useSavedFoods } from '../lib/savedFoods'
import { Link, useSearchParams } from 'react-router-dom'
import AppLayout from '../components/AppLayout'
import FoodsTabs from '../components/FoodsTabs'
import { Button, Card, EmptyState, ErrorText, Field, LinkButton, Loading } from '../components/ui'

type Item = Food & { id: string }
export default function FoodsPage() {
  const { user } = useAuth()
  const { ids: savedIds, hiddenIds, loading: savedLoading, error: savedError } = useSavedFoods()
  const [params] = useSearchParams()
  const [foods, setFoods] = useState<Item[] | null>(null)
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<Item | null>(null)
  const lock = useRef(false)
  useEffect(() => {
    setFoods(null); setError('')
    if (!user) return
    return onSnapshot(query(collection(db, 'foods'), where('createdBy', '==', user.uid)), snap => {
      setFoods(snap.docs.map(d => ({ ...d.data() as Item, id: d.id })).sort((a, b) => a.productName.localeCompare(b.productName, 'ko')))
      setError('')
    }, e => setError(friendlyError(e)))
  }, [user])
  async function run(task: () => Promise<unknown>) {
    if (!user || lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await task() } catch (e) { setError(friendlyError(e)) } finally { lock.current = false; setBusy(false) }
  }
  const hide = () => run(async () => { await setHiddenFood(user!.uid, pending!.id, true); setPending(null) })
  const unhide = (food: Item) => run(() => setHiddenFood(user!.uid, food.id, false))
  const toggleSaved = (food: Item) => run(() => setSavedFood(user!.uid, food.id, !savedIds.includes(food.id)))
  const visible = foods ? withoutHidden(foods, hiddenIds, f => f.id) : null
  const hiddenOnes = foods?.filter(f => hiddenIds.includes(f.id)) ?? []
  const items = visible?.filter(f => f.productName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  return <AppLayout title="음식 관리">
    {/* 상단 탭 「조건으로 찾기 | 숫자로 비교」 (2026-10-30 기능 4차 E) — 공용 제품을 보는 두 화면으로 간다 */}
    <FoodsTabs />
    <p className="muted small">내가 등록한 음식을 관리해요. 숨기면 내 검색과 자주 주는 것에서만 빠지고, 다른 사용자에게는 그대로 보여요. 기존 급여 기록은 유지돼요.</p>
    <LinkButton to={`/foods/scan${params.get('dog') ? `?${new URLSearchParams({ dog: params.get('dog')! })}` : ''}`}>음식 등록하기</LinkButton>
    <ErrorText message={error || savedError} />
    {pending && <Card tone="blush">
      <p className="break"><b>{pending.productName}</b>을 내 목록에서 숨길까요?</p>
      <p className="small">내 검색과 자주 주는 것에서 빠져요. 다른 사용자에게는 그대로 보이고, 기존 급여 기록과 자동 급여 설정도 유지돼요. 아래 「숨긴 음식」에서 다시 보이게 할 수 있어요.</p>
      <div className="row"><Button variant="danger" disabled={busy} onClick={() => void hide()}>{busy ? '숨기는 중…' : '숨기기 확인'}</Button><Button variant="secondary" disabled={busy} onClick={() => setPending(null)}>취소</Button></div>
    </Card>}
    <Card>
      <Field label="등록한 음식 검색"><input value={search} onChange={e => setSearch(e.target.value)} /></Field>
      {!visible ? !error && <Loading /> : items?.length === 0 ? <EmptyState title={visible.length === 0 ? '아직 등록한 음식이 없어요.' : '검색 결과가 없어요.'} /> : <ul className={`food-management ${items && items.length > 5 ? 'food-management-scroll' : ''}`} aria-label="등록한 음식 목록" tabIndex={items && items.length > 5 ? 0 : undefined}>{items?.map(food => <li key={food.id}>
        <div><b className="break">{food.productName}</b><p className="muted small">{food.kind === 'feed' ? '사료' : food.kind === 'treat' ? '간식' : '사람 음식'} · {(food.kcalPerKg ?? food.kcalEstimated) == null ? '열량 정보 없음' : `${food.kcalPerKg ?? food.kcalEstimated} kcal/kg`}</p></div>
        <div className="food-management-actions">
          {food.kind !== 'human' && <Link className="btn btn-secondary" aria-label={`${food.productName} 수치 고치기`} to={`/foods/scan?${new URLSearchParams({ edit: food.id, ...(params.get('dog') ? { dog: params.get('dog')! } : {}) })}`}>수치 고치기</Link>}
          <Button variant="secondary" aria-label={`${food.productName} ${savedIds.includes(food.id) ? '자주 주는 것에서 빼기' : '자주 주는 것에 추가'}`} aria-pressed={savedIds.includes(food.id)} disabled={busy || savedLoading || Boolean(savedError)} onClick={() => void toggleSaved(food)}>{savedIds.includes(food.id) ? '자주 주는 것에서 빼기' : '자주 주는 것에 추가'}</Button>
          <Button variant="danger" aria-label={`${food.productName} 숨기기`} disabled={busy} onClick={() => setPending(food)}>숨기기</Button>
        </div>
      </li>)}</ul>}
    </Card>
    {hiddenOnes.length > 0 && <details className="basis">
      <summary>숨긴 음식 ({hiddenOnes.length})</summary>
      <ul className="food-management" aria-label="숨긴 음식 목록">{hiddenOnes.map(food => <li key={food.id}>
        <div><b className="break">{food.productName}</b></div>
        <div className="food-management-actions"><Button variant="secondary" aria-label={`${food.productName} 다시 보이기`} disabled={busy} onClick={() => void unhide(food)}>다시 보이기</Button></div>
      </li>)}</ul>
    </details>}
  </AppLayout>
}
