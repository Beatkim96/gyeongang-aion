// 인터뷰 근거 기능 4종 (2026-11-16 설계 docs/superpowers/specs/2026-11-16-interview-features-design.md) — 폰(420)·PC 로 돈다.
// 🔴 판정 문구 검사는 바뀐 화면 문구에도 그대로 (스펙 6절).
import { expect, request, test, type Page } from '@playwright/test'
import { login, noSideScroll, registerDog, reset, seedFood } from './helpers'

const FS = 'http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents'
const OWNER = { Authorization: 'Bearer owner' }
const JUDGE = /좋아요|많이 먹었|적게 먹었|살쪘|비만|추천|안전|괜찮아요|건강에 좋|더 먹이|덜 먹이/
const dogIdOf = (page: Page) => new URL(page.url()).searchParams.get('dog')!

test.beforeEach(async () => { await reset() })

test('4 안고 재기: 등록 화면에서 두 무게의 차이를 체중 칸에 넣는다 · 체중 기록 화면에도', async ({ page }) => {
  await login(page, 'hold@example.com', '안고재기'); await page.waitForURL(/\/dogs\/new/)
  await page.getByText('체중을 모르면 — 안고 재기').click()
  const box = page.locator('.hold-weigh')
  await expect(box).toContainText('두 칸을 모두 적으면 계산돼요')
  await box.getByLabel('안고 잰 몸무게 (kg)').fill('60')
  await box.getByLabel('내 몸무게 (kg)').fill('61')
  await expect(box).toContainText('안고 잰 값이 내 몸무게보다 커야 해요')
  await box.getByLabel('안고 잰 몸무게 (kg)').fill('65.3')
  await box.getByLabel('내 몸무게 (kg)').fill('60.8')
  await expect(box).toContainText('차이 4.5 kg')
  await box.getByRole('button', { name: '체중 칸에 넣기' }).click()
  await expect(page.locator('input[name=weightKg]')).toHaveValue('4.5')
  await expect(box.getByRole('button', { name: '체중 칸에 넣었어요' })).toBeVisible()
  await expect(box).toContainText('몇백 g 차이가 날 수 있어요')
  await noSideScroll(page)
  // 나머지를 채워 등록 — 안고 재기 칸(name 없음)은 저장 값에 섞이지 않는다
  await page.locator('input[name=name]').fill('콩이')
  await page.locator('input[name=birthYm]').fill('2021-03')
  await page.locator('input[name=walkMinPerDay]').fill('30')
  await page.getByRole('button', { name: /등록/ }).click()
  await page.waitForURL(/\/today/)
  await expect(page.locator('main')).toContainText('4.5 kg')
  // 체중 기록 화면 (입력칸이 상태값이라 onUse 로 바로 채워진다)
  await page.goto(`/dogs/${dogIdOf(page)}/weight`)
  await page.getByText('체중을 모르면 — 안고 재기').click()
  await page.getByLabel('안고 잰 몸무게 (kg)').fill('66')
  await page.getByLabel('내 몸무게 (kg)').fill('61.1')
  await page.getByRole('button', { name: '체중 칸에 넣기' }).click()
  await expect(page.getByLabel('체중 (kg)')).toHaveValue('4.9')
})

test('1 병원 양: 적어 두면 홈·이번 주·강아지 정보의 기준이 그 양의 열량으로, 지우면 권장으로', async ({ page }) => {
  await seedFood('vet-feed', { kind: 'feed', productName: '병원 사료 3800', nameKey: '병원사료3800', kcalPerKg: 3800, toxic: false, createdBy: 'seed' })
  await seedFood('vet-nokcal', { kind: 'feed', productName: '병원 열량모름', nameKey: '병원열량모름', kcalPerKg: null, toxic: false, createdBy: 'seed' })
  await seedFood('vet-treat', { kind: 'treat', productName: '병원 간식', nameKey: '병원간식', kcalPerKg: 3000, toxic: false, createdBy: 'seed' })
  await login(page, 'vet@example.com', '병원양'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  const stats = page.getByRole('group', { name: '오늘 열량' })
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 / 533 kcal')
  await expect(stats).toContainText('권장 섭취량')
  // 홈 「계산 근거 보기」 안의 링크로 들어간다 (#vet-plan)
  await page.getByText('계산 근거 보기').click()
  await page.getByRole('link', { name: '병원에서 받은 양 적기' }).click()
  await page.waitForURL(/\/edit#vet-plan/)
  const form = page.getByRole('form', { name: '병원에서 받은 양' })
  await expect(form).toBeInViewport()
  // 사료만 고를 수 있다
  await form.getByLabel('사료 검색').fill('병원')
  await expect(form.getByRole('button', { name: '병원 사료 3800', exact: true })).toBeVisible()
  await expect(form.getByRole('button', { name: '병원 간식', exact: true })).toHaveCount(0)
  await form.getByRole('button', { name: '병원 사료 3800', exact: true }).click()
  await form.getByLabel('하루 양 (g)').fill('40')
  await expect(form).toContainText('하루 152 kcal')
  await form.getByRole('button', { name: '병원 양 적용' }).click()
  await expect(form).toContainText('오늘 화면의 기준이 하루 152 kcal 로 바뀌어요')
  await noSideScroll(page)
  // 저장된 값 — foodId · amountG 만
  const raw = await (await request.newContext()).get(`${FS}/dogs/${dog}`, { headers: OWNER })
  const vet = (await raw.json()).fields.vetPlan.mapValue.fields
  expect(Object.keys(vet).sort()).toEqual(['amountG', 'foodId'])
  expect(vet.foodId.stringValue).toBe('vet-feed')
  // 홈: 기준이 152
  await page.goto(`/today?dog=${dog}`)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '0 / 152 kcal')
  await expect(stats).toContainText('병원에서 받은 양')
  await expect(stats).toContainText('152 kcal')
  await expect(stats).not.toContainText('권장 섭취량')
  const main = page.locator('main')
  await expect(main).toContainText('기준: 병원에서 받은 양 · 병원 사료 3800 하루 40 g')
  await expect(main).toContainText('권장 열량 533 kcal')
  await page.getByText('계산 근거 보기').click()
  await expect(main).toContainText('지금 기준은 병원에서 받은 양이에요 — 병원 사료 3800 하루 40 g = 152 kcal')
  expect(await page.locator('.say-card').innerText()).not.toMatch(JUDGE)
  await noSideScroll(page)
  // 한마디 — 기록을 하나 남기면 「병원 양까지 … 남았어요」 (권장이라는 말 대신)
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.getByLabel(/제품 검색/).fill('병원')
  await page.getByRole('button', { name: '병원 사료 3800', exact: true }).click()
  await expect(page.getByTestId('grams-line')).toHaveCount(0) // 병원 양이 있으면 「이 제품으로만 채우면 하루 몇 g」 줄은 숨긴다
  await page.getByLabel(/준 양/).fill('20')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  await expect(page.locator('.say-card')).toContainText('병원 양까지 76 kcal 남았어요')
  await expect(page.locator('.say-card')).toContainText('보리 병원 양 152 kcal 기준이에요')
  expect(await page.locator('.say-card').innerText()).not.toMatch(JUDGE)
  // 이번 주 · 강아지 정보
  await page.goto(`/stats?dog=${dog}`)
  await expect(page.getByRole('group', { name: '이번 주 요약' })).toContainText('하루 병원 양')
  await expect(page.getByRole('group', { name: '이번 주 요약' })).toContainText('152 kcal')
  await page.goto('/dogs')
  await expect(page.locator('main')).toContainText('하루 병원 양')
  // 열량 모르는 사료로 바꾸면 저장은 되고, 홈은 권장 그대로 + 이유 한 줄
  await page.goto(`/dogs/${dog}/edit`)
  await form.getByLabel('사료 검색').fill('병원')
  await form.getByRole('button', { name: '병원 열량모름', exact: true }).click()
  await expect(form).toContainText('이 사료는 열량을 몰라서 기준으로 쓸 수 없어요')
  await form.getByRole('button', { name: '병원 양 적용' }).click()
  await expect(form).toContainText('오늘 화면은 권장 열량을 그대로 써요')
  await page.goto(`/today?dog=${dog}`)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '76 / 533 kcal')
  await expect(page.locator('main')).toContainText('병원 양으로 적은 병원 열량모름은 열량을 몰라서, 권장 열량을 기준으로 해요')
  // 지우면 원래대로
  await page.goto(`/dogs/${dog}/edit`)
  await form.getByRole('button', { name: '병원 양 지우기' }).click()
  await expect(form).toContainText('다시 권장 열량을 기준으로 해요')
  await page.goto(`/today?dog=${dog}`)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '76 / 533 kcal')
  await expect(stats).toContainText('권장 섭취량')
})

test('2 숟가락: 처음 고를 때 그 자리에서 무게를 재고, 숟가락 수로 기록 · 목록·자주 주는 것에 숟가락으로', async ({ page }) => {
  await seedFood('spoon', { kind: 'feed', productName: '숟가락 사료', nameKey: '숟가락사료', kcalPerKg: 3500, toxic: false, createdBy: 'seed' })
  await login(page, 'spoon@example.com', '숟가락'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByLabel(/제품 검색/).fill('숟가락')
  await page.getByRole('button', { name: '숟가락 사료', exact: true }).click()
  await page.getByLabel(/준 양/).fill('36')
  // 아직 안 쟀으면 단위는 그대로, 재는 칸이 열린다
  await page.getByRole('button', { name: '숟가락', exact: true }).click()
  const setup = page.getByRole('group', { name: '숟가락 무게 재기' })
  await expect(setup).toBeVisible()
  await expect(page.getByLabel('준 양 (g)')).toBeVisible()
  await setup.getByLabel('숟가락 1번 (g)').fill('501')
  await setup.getByRole('button', { name: '저장' }).click()
  await expect(setup).toContainText('0.1~500 g 사이로 적어 주세요')
  await setup.getByLabel('숟가락 1번 (g)').fill('12')
  await setup.getByRole('button', { name: '저장' }).click()
  await expect(setup).toHaveCount(0)
  // 적어 둔 36 g 이 숟가락 수로 바뀐다
  await expect(page.getByLabel('준 양 (숟가락)')).toHaveValue('3')
  await expect(page.locator('main')).toContainText('우리 집 숟가락 1번 = 12 g')
  await page.getByLabel('준 양 (숟가락)').fill('2')
  await expect(page.locator('main')).toContainText('24 g 으로 기록해요')
  await expect(page.locator('main')).toContainText('약 84 kcal') // 24 g × 3500 / 1000
  await noSideScroll(page)
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuetext', '84 / 533 kcal')
  await expect(page.locator('main')).toContainText('2숟가락 (24 g)')
  // 저장된 값 — amountG 는 g, scoops 는 표시용 · 숟가락 무게는 강아지 아래
  const api = await request.newContext()
  const scoopDoc = await (await api.get(`${FS}/dogs/${dog}/scoops/spoon`, { headers: OWNER })).json()
  expect(scoopDoc.fields.grams.integerValue ?? scoopDoc.fields.grams.doubleValue).toBe('12')
  // 자주 주는 것 → 숟가락으로 다시 열린다
  const quick = page.getByRole('link', { name: /숟가락 사료 2숟가락/ })
  await expect(quick).toBeVisible()
  await quick.click()
  await page.waitForURL(/records\/new/)
  await expect(page.getByLabel('준 양 (숟가락)')).toHaveValue('2')
})

test('3 기록 알림: 강아지 알림 화면에서 켜고·시각 바꾸고·끈다 (본인 문서만)', async ({ page }) => {
  await login(page, 'remind@example.com', '알림'); await registerDog(page, '보리')
  const dog = dogIdOf(page)
  await page.goto(`/dogs/${dog}/alerts`)
  const card = page.getByRole('group', { name: '기록 알림' })
  // 꺼져 있으면 버튼 하나만 — 누르면 시각 고르기가 펼쳐진다
  await expect(card.getByLabel('알림 시각 1')).toHaveCount(0)
  await card.getByRole('button', { name: '기록 알림 설정' }).click()
  await expect(card).toContainText('지금은 꺼져 있어요')
  await expect(card).toContainText('위 「가족 알림」에서 이 폰의 알림을 먼저 켜 주세요')
  await expect(card.getByLabel('알림 시각 1')).toHaveValue('19')
  await card.getByRole('button', { name: '시각 추가' }).click()
  await card.getByLabel('알림 시각 2').selectOption('8')
  await card.getByRole('button', { name: '기록 알림 켜기' }).click()
  await expect(card).toContainText('지금 8시 · 19시에 확인하고 있어요')
  expect(await card.innerText()).not.toMatch(JUDGE)
  await noSideScroll(page)
  const api = await request.newContext()
  const raw = await (await api.get(`${FS}/reminders/${encodeURIComponent(`${await uidOf(page)}_${dog}`)}`, { headers: OWNER })).json()
  expect(raw.fields.hours.arrayValue.values.map((v: { integerValue: string }) => Number(v.integerValue))).toEqual([8, 19])
  // 다시 열어도 남아 있다
  await page.reload()
  await expect(page.getByRole('group', { name: '기록 알림' })).toContainText('지금 8시 · 19시에 확인하고 있어요')
  await page.getByRole('group', { name: '기록 알림' }).getByRole('button', { name: '기록 알림 끄기' }).click()
  // 끈 직후엔 한 문장만 — 「지금은 꺼져 있어요. 기록 알림을 껐어요.」로 겹쳤다 (2026-12-06)
  await expect(page.getByRole('group', { name: '기록 알림' }).getByRole('status')).toHaveText('기록 알림을 껐어요.')
  await page.reload()
  await expect(page.getByRole('group', { name: '기록 알림' }).getByRole('button', { name: '기록 알림 설정' })).toBeVisible()
})

/** 로그인한 사람의 uid — Auth 에뮬레이터가 브라우저에 남긴 값에서 */
async function uidOf(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const dbs = await indexedDB.databases()
    const name = dbs.find(d => d.name === 'firebaseLocalStorageDb')?.name
    if (!name) throw new Error('로그인 정보 없음')
    return new Promise<string>((resolve, reject) => {
      const open = indexedDB.open(name)
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const get = open.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll()
        get.onsuccess = () => resolve((get.result as { value: { uid?: string } }[]).find(r => r.value?.uid)!.value.uid!)
        get.onerror = () => reject(get.error)
      }
    })
  })
}
