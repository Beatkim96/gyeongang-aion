// 2026-11-25 예방접종 — 기록 남기기 · 다음 예정일 계산 · 병원 날짜 덮어쓰기 · 홈 「다음 접종」 · 고치기 · 지우기
import { expect, request, test } from '@playwright/test'
import { login, noSideScroll, registerDog, reset } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' }
const JUDGE = /좋아요|추천|안전|괜찮아요|꼭 맞|늦었|반드시/

// 서울 날짜 YYYY-MM-DD 에서 일 · 달 더하기 (shared/vaccines.ts 와 같은 UTC 계산)
const seoulToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const plusDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
const minusYear = (ymd: string) => `${Number(ymd.slice(0, 4)) - 1}${ymd.slice(4)}`.replace(/-02-29$/, '-02-28')

test.beforeEach(async () => { await reset() })

test('예방접종: 강아지 정보 → 기록 → 홈에 「다음 접종」 · 병원 날짜가 먼저 · 고치기 · 지우기', async ({ page }) => {
  await login(page, 'vac@example.com', '접종'); await registerDog(page, '보리')
  const today = seoulToday()
  const dogId = new URL(page.url()).searchParams.get('dog') ?? ''
  // 기록이 없으면 홈에 안 뜬다
  await expect(page.getByRole('group', { name: '다음 접종' })).toHaveCount(0)

  await page.goto('/dogs')
  await page.getByRole('link', { name: '예방접종' }).first().click()
  await page.waitForURL(/\/dogs\/[^/]+\/vaccines$/)
  const main = page.locator('main')
  await expect(main).toContainText('접종 일정은 병원마다 다를 수 있어요. 수의사와 정한 일정이 먼저예요')
  await noSideScroll(page)

  // 광견병 — 1년 주기라, 1년 전 + 5일에 맞았다고 적으면 예정일이 5일 남는다
  const form = page.getByRole('form', { name: '접종 기록 남기기' })
  await form.getByLabel('백신').selectOption('rabies')
  const at = plusDays(minusYear(today), 5)
  await form.getByLabel('맞은 날').fill(at)
  await form.getByLabel('메모 (선택)').fill('동네 동물병원')
  await form.getByRole('button', { name: '접종 남기기' }).click()
  await expect(main).toContainText('광견병 기록을 남겼어요')
  const records = page.getByRole('list', { name: '접종 기록 목록' })
  await expect(records).toContainText(at)
  await expect(records).toContainText('동네 동물병원')
  const next = page.getByRole('list', { name: '다음 접종 목록' })
  await expect(next).toContainText(`마지막 ${at}`)
  await expect(next).toContainText('5일 남음')

  // 저장된 문서 모양 — 스펙대로 날짜 글자 · 남긴 사람
  const api = await request.newContext()
  const list = await (await api.get(`${FS}/dogs/${dogId}/vaccines`, { headers: OWNER })).json()
  const f = list.documents[0].fields
  expect(f.vaccineId.stringValue).toBe('rabies')
  expect(f.at.stringValue).toBe(at)
  expect(f.memo.stringValue).toBe('동네 동물병원')
  expect(f.nextDue).toBeUndefined()

  // 홈 — 14일 안이라 「다음 접종」이 뜬다 (날짜 사실만)
  await page.goto(`/today?dog=${dogId}`)
  const card = page.getByRole('group', { name: '다음 접종' })
  await expect(card).toContainText('광견병 추가 접종 예정일이 5일 남았어요')
  await expect(card).not.toContainText(JUDGE)
  await noSideScroll(page)

  // 병원 날짜로 고치기 — 30일 뒤로 적으면 계산보다 먼저 써서 홈에서 빠진다
  await card.getByRole('link', { name: '예방접종 보기' }).click()
  await page.getByRole('button', { name: `${at} 광견병 기록 고치기` }).click()
  const edit = page.getByRole('form', { name: '접종 기록 고치기' })
  await edit.getByLabel('다음 접종일 (선택)').fill(plusDays(today, 30))
  await edit.getByRole('button', { name: '고친 내용 저장' }).click()
  await expect(main).toContainText('기록을 고쳤어요')
  await expect(next).toContainText(`병원에서 정한 날 ${plusDays(today, 30)}`)
  await expect(next).toContainText('30일 남음')
  await page.goto(`/today?dog=${dogId}`)
  await expect(page.locator('main')).toContainText('보리')
  await expect(page.getByRole('group', { name: '다음 접종' })).toHaveCount(0)

  // 지우기 — 확인 창 뒤 목록에서 빠진다
  await page.goto(`/dogs/${dogId}/vaccines`)
  page.once('dialog', d => d.accept())
  await page.getByRole('button', { name: `${at} 광견병 기록 지우기` }).click()
  await expect(main).toContainText('기록을 지웠어요')
  await expect(main).toContainText('아직 접종 기록이 없어요')
  await expect(main).not.toContainText(JUDGE)
  await api.dispose()
})

test('예방접종: 출처에 적힌 일정에 출처 · 핵심/선택 표시, 미래 날짜는 못 남긴다', async ({ page }) => {
  await login(page, 'vac2@example.com', '일정'); await registerDog(page, '콩이')
  const dogId = new URL(page.url()).searchParams.get('dog') ?? ''
  await page.goto(`/dogs/${dogId}/vaccines`)
  const plan = page.getByLabel('출처에 적힌 일정')
  await expect(plan).toContainText('종합백신 · 핵심')
  await expect(plan).toContainText('광견병 · 핵심')
  await expect(plan).toContainText('켄넬코프 · 선택')
  await page.getByRole('heading', { name: '출처에 적힌 일정' }).click() // 12/5: 일정 블록은 접혀 있다
  await plan.getByText('광견병 · 핵심').click()
  await expect(plan).toContainText('가축전염병 예방법 제15조')
  await expect(plan.getByRole('link', { name: /WSAVA 2024/ }).first()).toHaveAttribute('href', /wsava\.org/)
  // 선택 백신은 날짜 없이 — 맞힐지부터 병원과 정한다 (11/29 점검 H3). 「권장」이라는 우리 말도 없다
  const next = page.getByRole('list', { name: '다음 접종 목록' })
  await expect(next.locator('li', { hasText: '켄넬코프' })).toContainText('기록 없음 — 맞힐지는 병원과 정해요')
  await expect(next.locator('li', { hasText: '코로나 장염' })).toContainText('기록 없음 — 맞힐지는 병원과 정해요')
  await expect(next).not.toContainText('권장')
  const form = page.getByRole('form', { name: '접종 기록 남기기' })
  await form.getByLabel('맞은 날').fill(plusDays(seoulToday(), 2))
  await expect(form.getByRole('button', { name: '접종 남기기' })).toBeDisabled()
  await expect(form).toContainText('맞은 날은 오늘까지 고를 수 있어요')
})
