// 화면 캡처용 — 자동 시험이 아니라 눈으로 보기 위한 스크립트. SHOTS=1 일 때만 돈다.
//   cd web && SHOTS=1 npm run test:e2e -- shots   (에뮬레이터 + 개발 서버는 test:e2e 가 띄움)
// 결과: SHOTS_DIR (기본 ../docs/design/2026-11-04/shots) 에 {프로젝트}-{화면}-{밝게|어둡게}.png
import { test, type Page } from '@playwright/test'
import { login, registerDog, reset, seedFood } from './helpers'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = process.env.SHOTS_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../docs/design/2026-11-04/shots')
test.skip(process.env.SHOTS !== '1', 'SHOTS=1 일 때만')

async function shot(page: Page, name: string, project: string) {
  await page.waitForTimeout(700) // 차오르는 연출·그림 로드가 끝난 뒤
  await page.screenshot({ path: path.join(DIR, `${project}-${name}-light.png`), fullPage: true })
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await page.waitForTimeout(150)
  await page.screenshot({ path: path.join(DIR, `${project}-${name}-dark.png`), fullPage: true })
  await page.evaluate(() => { delete document.documentElement.dataset.theme })
}

test('캡처', async ({ page }, info) => {
  test.setTimeout(240_000)
  const p = info.project.name
  await reset()
  await seedFood('seed-a', { kind: 'feed', productName: '샘플 사료 어덜트', nameKey: '샘플사료어덜트', kcalPerKg: 3600, toxic: false, createdBy: 'seed' })
  await seedFood('seed-b', { kind: 'treat', productName: '치킨 고구마말이', nameKey: '치킨고구마말이', kcalPerKg: 2700, gramsPerPiece: 5, toxic: false, createdBy: 'seed' })
  await login(page, 'shot@example.com', '찬보')
  await registerDog(page, '몽이')
  // 음식 관리 목록은 내가 등록한 것만 보인다 → 강아지 문서의 members[0] 로 uid 를 알아내 세 종류를 내 이름으로 심는다
  const docs = (await (await fetch('http://127.0.0.1:8085/v1/projects/gyeongang-164e8/databases/(default)/documents/dogs', { headers: { Authorization: 'Bearer owner' } })).json()).documents as { fields: { members: { arrayValue: { values: { stringValue: string }[] } } } }[]
  const uid = docs[0].fields.members.arrayValue.values[0].stringValue
  await seedFood('mine-a', { kind: 'feed', productName: '로얄캐닌 미니 인도어 어덜트', nameKey: '로얄캐닌미니인도어어덜트', kcalPerKg: 3800, toxic: false, createdBy: uid })
  await seedFood('mine-b', { kind: 'treat', productName: '포켄스 덴티페어리', nameKey: '포켄스덴티페어리', kcalPerKg: 3100, gramsPerPiece: 12, toxic: false, createdBy: uid })
  await seedFood('mine-c', { kind: 'human', productName: '고구마(찐 것)', nameKey: '고구마찐것', kcalPerKg: 1280, toxic: false, createdBy: uid })
  await shot(page, 'home-empty', p)
  // 기록 화면 (비어 있을 때)
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await shot(page, 'record', p)
  await page.getByLabel(/제품 검색/).fill('샘플')
  await page.getByRole('button', { name: '샘플 사료 어덜트', exact: true }).click()
  await page.getByLabel(/준 양/).fill('80')
  await shot(page, 'record-picked', p)
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  await shot(page, 'home-1', p)
  // 두 번째 기록 → 차오르는 연출 중간 캡처
  await page.getByRole('link', { name: '식사 기록하기' }).first().click()
  await page.waitForURL(/records\/new/)
  await page.getByLabel(/제품 검색/).fill('치킨')
  await page.getByRole('button', { name: '치킨 고구마말이', exact: true }).click()
  await page.getByLabel(/준 양/).fill('15')
  await page.locator('button[type=submit]').click()
  await page.waitForURL(/\/today/)
  await page.waitForTimeout(350)
  await page.screenshot({ path: path.join(DIR, `${p}-home-filling.png`), fullPage: false })
  await shot(page, 'home-2', p)
  for (const [name, url] of [['scan', '/foods/scan'], ['foods', '/foods/manage'], ['compare', '/foods/compare'], ['find', '/foods/find'], ['stats', '/stats'], ['dogs', '/dogs'], ['me', '/me'], ['help', '/help']] as const) {
    await page.goto(url)
    await page.waitForTimeout(900) // onSnapshot 이 열려 있어 networkidle 은 안 온다
    await shot(page, name, p)
  }
  await page.goto('/dogs')
  await page.getByRole('link', { name: '체중 기록' }).first().click()
  await page.waitForURL(/weight/)
  await shot(page, 'weight', p)
  await page.goto('/dogs')
  await page.getByRole('link', { name: '정보 고치기' }).first().click()
  await page.waitForURL(/edit/)
  await shot(page, 'edit', p)
})
