// 기능 4차 (2026-10-30 설계 docs/superpowers/specs/2026-10-30-v4-design.md) — 폰(420)·PC 로 돈다.
// 🔴 기대값은 고정 데이터(shared/{breeds,humanFoods,compare}.ts)에서 계산한다 — 조사 에이전트가 JSON 을 통째로 바꿔도 시험이 따라간다.
// 🔴 판정 문구 검사: 「추천」은 /foods/compare 의 제목에서만 허용 (설계 6).
import { expect, request, test, type Page } from '@playwright/test'
import { BREEDS } from '../../functions/src/shared/breeds'
import { HUMAN_FOODS, humanKcalPerKg } from '../../functions/src/shared/humanFoods'
import { COMPARE_ITEMS, COMPARE_PAGE_SIZE, filterCompare, filterMatch, proteinOptions, sortCompare, type CompareFilter } from '../../functions/src/shared/compare'
import { foodNameKey } from '../../functions/src/shared/foodKey'
import { growthKcal } from '../../functions/src/shared/nutrition'
import { login, noSideScroll, registerDog, reset, seedFood } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' }
const JUDGE = /좋아요|많이 먹었|적게 먹었|살쪘|비만|추천|안전|괜찮아요|건강에 좋/
const COMPARE_TITLE = '사료·간식 숫자 비교'
const dogIdOf = (page: Page) => new URL(page.url()).searchParams.get('dog')!

/** 서울 기준 n 달 전 "YYYY-MM" */
function monthsAgo(n: number) {
  const [y, m] = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' }).format(new Date()).split('-').map(Number)
  const t = y * 12 + (m - 1) - n
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`
}

test.beforeEach(async () => { await reset() })

test('C 견종·강아지 성장식: 견종을 고르면 「다 크면 몇 kg?」에 보통 체중, 고친 값으로 국내 표준 성장식 · 견종 정보', async ({ page }) => {
  const breed = BREEDS.find(b => b.adultKgTypical != null && b.sizeGroup)!
  await login(page, 'puppy@example.com', '강아지'); await page.waitForURL(/\/dogs\/new/)
  await page.locator('input[name=name]').fill('콩이')
  await page.locator('input[name=weightKg]').fill('5')
  // 12개월 이상이면 칸이 없다
  await page.locator('input[name=birthYm]').fill(monthsAgo(14))
  await expect(page.getByLabel('다 크면 몇 kg? (선택)')).toHaveCount(0)
  await page.locator('input[name=birthYm]').fill(monthsAgo(6))
  await expect(page.getByLabel('다 크면 몇 kg? (선택)')).toBeVisible()
  await page.locator('input[name=walkMinPerDay]').fill('30')
  // 견종 목록 (datalist) — 목록 값을 적으면 보통 체중이 들어간다
  expect(await page.locator('#breed-list option').count()).toBe(BREEDS.length)
  await page.locator('input[name=breed]').fill(breed.nameKo)
  await expect(page.getByLabel('다 크면 몇 kg? (선택)')).toHaveValue(String(breed.adultKgTypical))
  await page.getByLabel('다 크면 몇 kg? (선택)').fill('10')
  await noSideScroll(page)
  await page.getByRole('button', { name: /등록/ }).click()
  await page.waitForURL(/\/today/)
  // 5 kg · 다 크면 10 kg → p 0.5 → (254.1 − 67.5) × 5^0.75 ≈ 624
  const kcal = Math.round(growthKcal(5, 10))
  expect(kcal).toBe(624)
  const main = page.locator('main')
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', `0 / ${kcal} kcal`)
  await expect(page.getByRole('group', { name: '오늘 열량' })).toContainText(`${kcal} kcal`)
  await page.getByText('계산 근거 보기').click()
  await expect(main).toContainText('성장기 계산(국내 표준 표 2-7b)')
  await expect(main).toContainText('성장기에는 국내 영양표준 표 2-7b 의 성장식(현재 체중과 다 컸을 때 체중의 비율)으로 계산해요. 다 컸을 때 체중을 모르면 AAHA 지침의 성장 계수를 대신 써요.')
  await expect(main).toContainText('성견 하루 권장량은 국립축산과학원 반려동물 사료 영양표준(2024) 표 2-6 과 같은 값이에요 (출처 FEDIAF 2025).')
  await noSideScroll(page)
  // 저장된 값
  const dog = dogIdOf(page)
  const raw = await (await request.newContext()).get(`${FS}/dogs/${dog}`, { headers: OWNER })
  const fields = (await raw.json()).fields as Record<string, { integerValue?: string; doubleValue?: number; stringValue?: string }>
  expect(Number(fields.expectedAdultKg.integerValue ?? fields.expectedAdultKg.doubleValue)).toBe(10)
  expect(fields.breed.stringValue).toBe(breed.nameKo)
  // 강아지 정보(/dogs — 홈 강아지 카드의 ›): 접힘 「견종 정보」 — 크기·체중 범위·출처, 판정 없음
  await page.getByRole('link', { name: '강아지 정보' }).click()
  const info = page.locator('details[aria-label="견종 정보"]')
  await info.locator('summary').click()
  await expect(info).toContainText(`${breed.adultKgMin}~${breed.adultKgMax} kg`)
  await expect(info).toContainText(breed.sizeGroup)
  await expect(info.getByRole('link', { name: breed.sources[0].title })).toHaveAttribute('href', breed.sources[0].url)
  // 판정 문구 없음 — 출처 링크 글자(문헌 제목 그대로, 예: 국립축산과학원 「반려견 비만 진단과 예방 관리 방법」)는 빼고 본다
  const mainText = await page.locator('main').evaluate(el => { const c = el.cloneNode(true) as HTMLElement; c.querySelectorAll('details[aria-label="견종 정보"] a').forEach(a => a.remove()); return c.innerText })
  expect(mainText).not.toMatch(JUDGE)
  expect(mainText).not.toMatch(/질병|유전|살찌/)
  await noSideScroll(page)
  // 정보 고치기: 값이 채워져 있고, 비우면 기존 AAHA 계수로
  await page.getByRole('link', { name: '정보 고치기' }).click()
  await expect(page.getByLabel('다 크면 몇 kg? (선택)')).toHaveValue('10')
  await page.getByLabel('다 크면 몇 kg? (선택)').fill('')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.waitForURL(/\/dogs\?dog=/)
  await page.getByRole('link', { name: '오늘 보기' }).click()
  await page.getByText('계산 근거 보기').click()
  await expect(page.locator('main')).toContainText('예상 성체 체중을 넣으면 국내 표준 성장식(표 2-7b)으로 계산해요')
})

test('C 다 큰 개는 「다 크면 몇 kg?」 칸이 없고 목록에 없는 견종도 그대로 적힌다', async ({ page }) => {
  await login(page, 'adult@example.com', '성견'); await registerDog(page, '보리')
  await page.getByRole('link', { name: '강아지 정보' }).click()   // 홈 강아지 카드의 ›
  await page.getByRole('link', { name: '정보 고치기' }).click()
  await expect(page.getByLabel('다 크면 몇 kg? (선택)')).toHaveCount(0)
  await page.locator('input[name=breed]').fill('우리집 믹스')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.waitForURL(/\/dogs\?dog=/)
  await expect(page.locator('details[aria-label="견종 정보"]')).toHaveCount(0) // 목록에 없으면 접힘도 없다
})

test('D 사람 음식: 종류 → 품목 → g 이면 kcal 자동, 위험 식품은 고르는 순간 경고, 「목록에 없어요」로 직접 입력', async ({ page }) => {
  const plain = HUMAN_FOODS.find(f => !f.toxicId && f.kcalPer100g != null)!
  const toxicItem = HUMAN_FOODS.find(f => f.toxicId)
  await login(page, 'human@example.com', '사람음식'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByRole('button', { name: '사람 음식' }).click()
  const kinds = page.getByRole('group', { name: '음식 종류' })
  await kinds.getByRole('button', { name: plain.category, exact: true }).click()
  await page.getByRole('region', { name: '품목' }).getByRole('button', { name: plain.name, exact: true }).click()
  await expect(page.getByLabel('음식 이름')).toHaveValue(plain.name)
  await page.getByLabel(/준 양/).fill('100')
  const kcal = Math.round(100 / 1000 * humanKcalPerKg(plain)!)
  await expect(page.locator('main')).toContainText(`약 ${kcal} kcal`)
  await noSideScroll(page)
  await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
  await expect(page.locator('.feed')).toContainText(plain.name)
  await expect(page.locator('.feed')).toContainText(`${kcal} kcal`)
  await expect(page.locator('main')).not.toContainText('열량을 모르는 기록')
  const list = await (await request.newContext()).get(`${FS}/dogs/${dog}/records`, { headers: OWNER })
  const recs = (await list.json()).documents as { fields: Record<string, { stringValue?: string }> }[]
  expect(recs[0].fields.humanFoodId.stringValue).toBe(plain.id)
  // 위험 식품: 고르는 순간 경고, 버튼은 「그래도 기록하기」
  if (toxicItem) {
    await page.getByRole('link', { name: '식사 기록하기' }).first().click()
    await page.getByRole('button', { name: '사람 음식' }).click()
    await kinds.getByRole('button', { name: toxicItem.category, exact: true }).click()
    await page.getByRole('region', { name: '품목' }).getByRole('button', { name: toxicItem.name, exact: true }).click()
    await expect(page.locator('.warn')).toBeVisible()
    await expect(page.getByRole('button', { name: '그래도 기록하기' })).toBeVisible()
    // 목록에 없어요 → 이름 칸이 비고 직접 적는다 (열량 모름)
    await page.getByRole('button', { name: '목록에 없어요' }).click()
    await expect(page.getByLabel('음식 이름')).toHaveValue('')
    await page.getByLabel('음식 이름').fill('집에서 만든 닭죽')
    await page.getByLabel(/준 양/).fill('30')
    await expect(page.locator('main')).toContainText('목록에 없는 사람 음식은 열량을 계산하지 않아요')
    await page.locator('button[type=submit]').click(); await page.waitForURL(/\/today/)
    await expect(page.locator('main')).toContainText('열량을 모르는 기록 1개')
  }
  await expect(page.locator('main')).not.toContainText(JUDGE)
})

test('E 숫자로 비교: 탭으로 들어가고, 정렬 기준대로 줄 서고, 처방식 뱃지 · 어떻게 골랐나요 · 기록하기, 「추천」은 제목에만', async ({ page }) => {
  // 첫 사료 하나는 공식 제품 문서가 있다고 친다 → 「기록하기」가 그 제품으로 바로 간다
  const firstFeed = sortCompare(COMPARE_ITEMS, 'feed', 'pricePer1000kcal')[0]
  const key = foodNameKey(firstFeed.productName)
  await seedFood(`official_${key}`, { kind: 'feed', productName: firstFeed.productName, nameKey: key, kcalPerKg: 3600, toxic: false, createdBy: 'official', sourceUrl: 'https://maker.example.com/x', sourceCheckedAt: '2026-10-30', prescription: false })
  await login(page, 'compare@example.com', '비교'); await registerDog(page, '보리')
  await page.getByRole('navigation', { name: '메뉴' }).getByRole('link', { name: '음식', exact: true }).click()
  const tabs = page.getByRole('navigation', { name: '공용 제품 보기' })
  await expect(tabs.getByRole('link', { name: '조건으로 찾기' })).toBeVisible()
  await tabs.getByRole('link', { name: '숫자로 비교' }).click()
  await expect(page).toHaveURL(/\/foods\/compare/)
  await expect(page.getByRole('heading', { level: 1, name: COMPARE_TITLE })).toBeVisible()
  const rows = page.getByRole('list', { name: '비교 목록' }).getByRole('listitem')
  const firstPage = (n: number) => Math.min(n, COMPARE_PAGE_SIZE) // 11/29 P5: 20줄씩 그리고 「더 보기」
  // 처음 줄은 인기순(판매 순위 1위부터) — 2026-11-25
  const feeds = sortCompare(COMPARE_ITEMS, 'feed', 'popularity')
  await expect(rows).toHaveCount(firstPage(feeds.length))
  await expect(rows.first()).toContainText(feeds[0].productName)
  if (feeds.length > COMPARE_PAGE_SIZE) {
    await page.getByRole('button', { name: /^더 보기/ }).click()
    await expect(rows).toHaveCount(feeds.length)
    await expect(page.getByRole('button', { name: /^더 보기/ })).toHaveCount(0)
  }
  if (feeds.some(f => f.prescription)) await expect(rows.filter({ hasText: '처방식' })).toHaveCount(feeds.filter(f => f.prescription).length)
  // 정렬: 조단백 많은 순 · 내림차순 토글 · 수분 뺀 값
  await page.getByLabel('줄 세우는 기준').selectOption('crudeProtein')
  await expect(rows.first()).toContainText(sortCompare(COMPARE_ITEMS, 'feed', 'crudeProtein')[0].productName)
  await page.getByRole('group', { name: '줄 세우는 방향' }).getByRole('button', { name: '적은 순' }).click()
  await expect(rows.first()).toContainText(sortCompare(COMPARE_ITEMS, 'feed', 'crudeProtein', { dir: 'asc' })[0].productName)
  // 12/5: 성분 보기 방식 · 거르기는 「조건 더 고르기」에 접혀 있다. 펼친 채로 조건을 바꿔도 닫히지 않는다
  await expect(page.getByRole('group', { name: '성분 숫자 보기' })).toBeHidden()
  await page.getByText('조건 더 고르기').click()
  await page.getByRole('group', { name: '성분 숫자 보기' }).getByRole('button', { name: /수분 뺀 값/ }).click()
  await expect(rows.first()).toContainText(sortCompare(COMPARE_ITEMS, 'feed', 'crudeProtein', { dir: 'asc', basis: 'dm' })[0].productName)
  await page.getByRole('group', { name: '성분 숫자 보기' }).getByRole('button', { name: '봉투 그대로' }).click()
  await page.getByRole('group', { name: '줄 세우는 방향' }).getByRole('button', { name: '많은 순' }).click()
  // 11/25 필터: 성견 + 원료 하나 빼기 — 줄 세운 순서 그대로 거른다. 모르는 제품은 「정보 없음」, 숨기기를 켜면 빠진다
  const adultF: CompareFilter = { lifeStage: 'adult' }
  await page.getByRole('group', { name: '생애주기' }).getByRole('button', { name: '성견' }).click()
  let want = filterCompare(sortCompare(COMPARE_ITEMS, 'feed', 'crudeProtein'), adultF)
  await expect(rows).toHaveCount(firstPage(want.length))
  await expect(rows.first()).toContainText(want[0].productName)
  const firstProtein = proteinOptions(COMPARE_ITEMS, 'feed')[0]
  if (firstProtein) {
    await page.getByRole('group', { name: '빼고 볼 원료' }).getByRole('button', { name: `${firstProtein} 빼기` }).click()
    adultF.exclude = [firstProtein]
    want = filterCompare(sortCompare(COMPARE_ITEMS, 'feed', 'crudeProtein'), adultF)
    await expect(rows).toHaveCount(firstPage(want.length))
  }
  const unknownN = want.filter(i => filterMatch(i, adultF).match === 'unknown').length
  await expect(rows.locator('.badge', { hasText: '정보 없음' })).toHaveCount(want.slice(0, COMPARE_PAGE_SIZE).filter(i => filterMatch(i, adultF).match === 'unknown').length) // 줄마다 「대상 · 원료」 줄에도 「정보 없음」이 있어서 뱃지만 센다
  await page.getByLabel('모르는 제품 숨기기').check()
  await expect(rows).toHaveCount(firstPage(want.length - unknownN))
  await noSideScroll(page)
  await page.getByRole('button', { name: '조건 지우기' }).click()
  await expect(rows).toHaveCount(firstPage(feeds.length))
  await expect(page.getByRole('group', { name: '생애주기' })).toBeVisible() // 조건을 지워도 펼친 칸은 그대로
  // 12/5: 제품 줄은 이름 · 고른 숫자만 — 가격 · 출처 · 대상 · 원료는 「자세히」 안
  const firstRow = rows.first()
  await expect(firstRow.getByRole('link', { name: '가격 출처' })).toBeHidden()
  await firstRow.locator('summary').click()
  await expect(firstRow.getByRole('link', { name: '가격 출처' })).toBeVisible()
  await expect(firstRow.getByRole('link', { name: '성분 출처' })).toBeVisible()
  await expect(firstRow).toContainText('대상')
  await noSideScroll(page)
  // 간식 탭
  await page.getByRole('button', { name: '간식', exact: true }).click()
  const treats = sortCompare(COMPARE_ITEMS, 'treat', 'crudeProtein')
  await expect(rows).toHaveCount(firstPage(treats.length))
  if (treats.length) await expect(rows.first()).toContainText(treats[0].productName)
  // 어떻게 골랐나요
  const how = page.locator('details[aria-label="어떻게 골랐나요"]')
  await how.locator('summary').click()
  await expect(how).toContainText('AAFCO')
  await expect(how).toContainText('가격 조사일')
  // 판정 문구는 없다 (11/16 제목에서도 「추천」을 뺐다)
  const text = (await page.locator('main').innerText()).replace(COMPARE_TITLE, '')
  expect(text).not.toMatch(JUDGE)
  await noSideScroll(page)
  // 어둡게도 옆으로 안 밀린다
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await noSideScroll(page)
  await page.evaluate(() => { delete document.documentElement.dataset.theme })
  // 기록하기 — 공식 제품이 있으면 그 제품, 없으면 이름으로 검색해 둔 기록 화면
  await page.getByRole('button', { name: '사료', exact: true }).click()
  await page.getByLabel('줄 세우는 기준').selectOption('pricePer1000kcal')
  await page.getByRole('link', { name: `${firstFeed.productName} 기록하기` }).click()
  await expect(page).toHaveURL(new RegExp(`food=official_`))
  await expect(page.getByText('선택한 제품:')).toContainText(firstFeed.productName)
  const other = feeds.find(f => f.id !== firstFeed.id)
  if (other) {
    await page.goto('/foods/compare')
    await page.getByRole('link', { name: `${other.productName} 기록하기` }).click()
    await expect(page.getByLabel(/제품 검색/)).toHaveValue(other.productName)
  }
})

test('A·B 추정 열량 줄 · 계산 근거의 국내 표준 문구 (다 큰 개)', async ({ page }) => {
  await seedFood('est', { kind: 'feed', productName: '추정 사료', nameKey: '추정사료', kcalPerKg: null, kcalEstimated: 3573, toxic: false, createdBy: 'seed' })
  await login(page, 'basis@example.com', '근거'); await registerDog(page, '보리')
  await page.getByText('계산 근거 보기').click()
  const main = page.locator('main')
  await expect(main).toContainText('성견 하루 권장량은 국립축산과학원 반려동물 사료 영양표준(2024) 표 2-6 과 같은 값이에요 (출처 FEDIAF 2025).')
  await expect(main).toContainText('국내 영양표준(국립축산과학원 2024)에 실린 NRC 식으로 계산해요')
  await expect(main).not.toContainText('성장기 계산')
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('추정')
  await page.getByRole('button', { name: '추정 사료', exact: true }).click()
  await expect(page.locator('main')).toContainText('국내 영양표준(국립축산과학원 2024)에 실린 NRC 식으로 계산')
  await noSideScroll(page)
})
