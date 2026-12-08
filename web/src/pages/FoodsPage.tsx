// 음식 관리 — 내가 등록한 음식 목록 · 가족이 등록한 음식(우리 강아지에게 주는 것, 11/26) · 자주 주는 것에 추가/빼기 · 내 목록에서 숨기기.
// 🔴 「삭제」가 아니라 「숨기기」(2026-10-17 진기 결정): foods 는 모두가 같이 쓰는 공용 목록이라, 내가 숨겨도 다른 사람에게는 그대로 보인다.
// 2026-11-05 「유하게」(진기 「여전히 너무 딱딱해」): 인사 카드(비숑) · 알약 검색칸 · 아이콘 있는 둥근 카드 행 · 버튼은 역할대로(토글 / 조용한 보조 / 글자만).
//   접근성 이름(버튼 글자 · aria-label · 목록 이름)은 그대로 — e2e 가 그 이름으로 찾는다. 모양은 styles/screens.css 「음식 관리」 절.
import { useEffect, useMemo, useRef, useState } from 'react'
import { collection, onSnapshot, query, where } from 'firebase/firestore'
import type { Food } from '@shared'
import { db } from '../firebase'
import { useAuth } from '../lib/auth'
import { friendlyError } from '../lib/errors'
import { withoutHidden } from '../lib/hiddenFoods'
import { useDogs } from '../lib/dogs'
import { FAMILY_DAYS, useFamilyFoods } from '../lib/familyFoods'
import { setHiddenFood, setSavedFood, useSavedFoods } from '../lib/savedFoods'
import { Link, useSearchParams } from 'react-router-dom'
import AppLayout from '../components/AppLayout'
import FoodsTabs from '../components/FoodsTabs'
import FoodIcon from '../components/FoodIcon'
import { Button, Card, EmptyState, ErrorText, LinkButton, Loading } from '../components/ui'
import dogBowl from '../assets/3d/dog_bowl.webp'
import dogEmpty from '../assets/3d/dog_empty.webp'
import dogMagnifier from '../assets/3d/dog_magnifier.webp'

type Item = Food & { id: string }
const KIND_LABEL = { feed: '사료', treat: '간식', human: '사람 음식' } as const
const kindOf = (food: Food): keyof typeof KIND_LABEL => food.kind === 'treat' ? 'treat' : food.kind === 'human' ? 'human' : 'feed'
const kcalText = (food: Food) => { const n = food.kcalPerKg ?? food.kcalEstimated; return n == null ? '열량 정보 없음' : `${n} kcal/kg` }
/** 토글 알약 안의 작은 하트 — 눌리면 채워진다 (screens.css .btn-fav) */
const HEART = <svg className="fav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
// 11/16 개편: 폰에서는 줄마다 글자 버튼 셋이 두세 줄로 접혔다 → 아이콘 버튼 한 줄 (이름은 aria-label 로 그대로, 넓은 화면은 글자도 보인다)
const PENCIL = <svg className="fav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>
const EYE_OFF = <svg className="fav-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 3l18 18" /><path d="M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a15 15 0 0 1-2.6 3.2M6.6 7.6C4.4 9.1 3 12 3 12s4 6 9 6a8.6 8.6 0 0 0 3.4-.7" /></svg>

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
  const { dogs } = useDogs()
  const mineIds = useMemo(() => foods ? new Set(foods.map(f => f.id)) : null, [foods])
  // 가족(또는 공식 목록)이 등록했지만 우리 강아지에게 주는 음식 — 여기서도 고정할 수 있게 (2026-11-26 점검 B2)
  const familyFoods = useFamilyFoods(dogs, savedIds, mineIds)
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
  const hiddenOnes = [...(foods ?? []), ...(familyFoods ?? [])].filter(f => hiddenIds.includes(f.id))
  const matches = (f: Item) => f.productName.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  const items = visible?.filter(matches)
  const familyItems = familyFoods ? withoutHidden(familyFoods, hiddenIds, f => f.id).filter(matches) : []
  const dogQuery: Record<string, string> = params.get('dog') ? { dog: params.get('dog')! } : {}
  /** 음식 한 줄 — mine 이면 「수치 고치기」도 (foods 고치기는 올린 사람만, 규칙) */
  const row = (food: Item, mine: boolean) => {
    const saved = savedIds.includes(food.id)
    const kind = kindOf(food)
    return <li key={food.id} className="food-row">
      <FoodIcon kind={food.kind} name={food.productName} size={44} />
      <div className="food-row-main">
        <b className="break">{food.productName}</b>
        <p className="food-row-sub"><span className={`kind-chip kind-chip-${kind}`}>{KIND_LABEL[kind]}</span><span className="muted small num">{kcalText(food)}</span></p>
      </div>
      <div className="food-management-actions food-row-actions">
        {mine && food.kind !== 'human' && <Link className="btn btn-secondary btn-quiet" aria-label={`${food.productName} 수치 고치기`} to={`/foods/scan?${new URLSearchParams({ edit: food.id, ...dogQuery })}`}>{PENCIL}<span className="btn-label">수치 고치기</span></Link>}
        <Button variant="secondary" className="btn-fav" aria-label={`${food.productName} ${saved ? '자주 주는 것에서 빼기' : '자주 주는 것에 추가'}`} aria-pressed={saved} disabled={busy || savedLoading || Boolean(savedError)} onClick={() => void toggleSaved(food)}>{HEART}<span className="btn-label">{saved ? '자주 주는 것에서 빼기' : '자주 주는 것에 추가'}</span></Button>
        <Button variant="secondary" className="btn-ghost" aria-label={`${food.productName} 숨기기`} disabled={busy} onClick={() => setPending(food)}>{EYE_OFF}<span className="btn-label">숨기기</span></Button>
      </div>
    </li>
  }
  return <AppLayout title="음식 관리">
    {/* 상단 탭 「조건으로 찾기 | 숫자로 비교」 (2026-10-30 기능 4차 E) — 공용 제품을 보는 두 화면으로 간다 */}
    <FoodsTabs />
    {/* 인사 카드 — 설명 한 줄 + 「숨기기는 어떻게 되나요」 접기 + 등록 버튼. PC 는 비숑이 오른쪽, 폰은 왼쪽에 작게 */}
    <Card className="foods-hello">
      <img className="foods-hello-dog" src={dogBowl} alt="" />
      <div className="foods-hello-text">
        <b>내가 등록한 음식이에요</b>
        <p className="muted small">숨겨도 다른 사용자에게는 그대로 보여요.</p>
        <details className="more">
          <summary>숨기기는 어떻게 되나요</summary>
          <p>숨기면 내 검색과 자주 주는 것에서만 빠지고, 다른 사용자에게는 그대로 보여요. 기존 급여 기록은 유지돼요.</p>
        </details>
      </div>
      <LinkButton to={`/foods/scan${params.get('dog') ? `?${new URLSearchParams(dogQuery)}` : ''}`}>음식 등록하기</LinkButton>
    </Card>
    <ErrorText message={error || savedError} />
    {pending && <Card tone="blush" className="foods-confirm">
      <p className="break"><b>{pending.productName}</b>을 내 목록에서 숨길까요?</p>
      <p className="small">내 검색과 자주 주는 것에서 빠져요. 다른 사용자에게는 그대로 보이고, 기존 급여 기록과 자동 급여 설정도 유지돼요. 아래 「숨긴 음식」에서 다시 보이게 할 수 있어요.</p>
      <div className="row"><Button variant="danger" disabled={busy} onClick={() => void hide()}>{busy ? '숨기는 중…' : '숨기기 확인'}</Button><Button variant="secondary" disabled={busy} onClick={() => setPending(null)}>취소</Button></div>
    </Card>}
    {/* 검색 — 알약 모양, 목록 카드 밖. 라벨 글자 「등록한 음식 검색」은 화면에서만 숨긴다 (e2e getByLabel) */}
    <label className="foods-search">
      <span className="sr-only">등록한 음식 검색</span>
      <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="이름으로 찾기" />
    </label>
    <Card className="foods-card">
      {!visible ? !error && <Loading />
        : items?.length === 0 ? <EmptyState title={visible.length === 0 ? '아직 등록한 음식이 없어요.' : '검색 결과가 없어요.'}><img className="art foods-empty-art" src={visible.length === 0 ? dogEmpty : dogMagnifier} alt="" /></EmptyState>
        : <ul className={`food-management foods-list ${items && items.length > 5 ? 'food-management-scroll' : ''}`} aria-label="등록한 음식 목록" tabIndex={items && items.length > 5 ? 0 : undefined}>{items?.map(food => row(food, true))}</ul>}
    </Card>
    {familyItems.length > 0 && <Card className="foods-card">
      <h2 className="small">우리 강아지가 먹는 다른 음식</h2>
      <p className="muted small">가족이나 다른 사용자가 등록한 음식 중 최근 {FAMILY_DAYS}일 안에 준 것 · 자동 급여 · 병원 하루 양에 쓰는 것이에요. 여기서도 자주 주는 것에 넣을 수 있어요.</p>
      <ul className={`food-management foods-list ${familyItems.length > 5 ? 'food-management-scroll' : ''}`} aria-label="가족이 등록한 음식 목록" tabIndex={familyItems.length > 5 ? 0 : undefined}>{familyItems.map(food => row(food, false))}</ul>
    </Card>}
    {hiddenOnes.length > 0 && <details className="basis">
      <summary>숨긴 음식 ({hiddenOnes.length})</summary>
      <ul className="food-management foods-list" aria-label="숨긴 음식 목록">{hiddenOnes.map(food => <li key={food.id} className="food-row food-row-hidden">
        <FoodIcon kind={food.kind} name={food.productName} size={44} />
        <div className="food-row-main"><b className="break">{food.productName}</b><p className="food-row-sub"><span className={`kind-chip kind-chip-${kindOf(food)}`}>{KIND_LABEL[kindOf(food)]}</span></p></div>
        <div className="food-management-actions food-row-actions"><Button variant="secondary" aria-label={`${food.productName} 다시 보이기`} disabled={busy} onClick={() => void unhide(food)}>다시 보이기</Button></div>
      </li>)}</ul>
    </details>}
  </AppLayout>
}
