// 한글 IME 조합 재현 (11/6 진기 「제품 검색 글자 겹침」 3번째 보고) — CDP 로 조합 이벤트를 흉내 내 「어덜트」를 치며 칸을 단계마다 찍는다. PROBE=1 일 때만.
import { test } from '@playwright/test'
import { login, registerDog, reset } from './helpers'
test.skip(process.env.PROBE !== '1', 'PROBE=1 일 때만')
test.use({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
test('IME 조합', async ({ page }) => {
  await reset(); await login(page, 'ime@example.com', '진기'); await registerDog(page, '막시무스')
  const dogId = new URL(page.url()).searchParams.get('dog')!
  await page.goto(`/records/new?dog=${dogId}`)
  const input = page.getByLabel(/제품 검색/)
  await input.click()
  const cdp = await page.context().newCDPSession(page)
  const steps: [string, string][] = [['comp', 'ㅇ'], ['comp', '어'], ['comp', '얻'], ['commit', '어'], ['comp', 'ㄷ'], ['comp', '더'], ['comp', '덜'], ['comp', '덜ㅌ'], ['commit', '덜'], ['comp', 'ㅌ'], ['comp', '트'], ['commit', '트']]
  let k = 0
  for (const [kind, text] of steps) {
    if (kind === 'comp') await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length })
    else await cdp.send('Input.insertText', { text })
    await page.waitForTimeout(350)
    const v = await input.inputValue()
    console.log(`step ${k} ${kind} ${text} → value=「${v}」`)
    await input.screenshot({ path: `../docs/design/2026-11-05/qa2/_ime_${String(k).padStart(2, '0')}_${kind}.png` }); k++
  }
})
