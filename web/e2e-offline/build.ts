// 시험용 빌드 4벌 (globalSetup) — 실제 빌드 설정 그대로에, 어느 빌드의 어느 조각이 실행됐는지 남기는 줄만 더한다.
//   A · B · C : 서로 다른 세 번의 배포 (모든 화면 조각의 해시가 다르다)
//   OFF      : 끄는 스위치를 내린 배포
import { appendFileSync, cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { build, type Plugin } from 'vite'

const WEB = path.resolve(import.meta.dirname, '..')
export const OUT = path.join(WEB, 'node_modules/.tmp/offline-builds') // git 에 안 올라가는 곳

/** 서비스 워커 끝에 붙이는 기록 — showNotification 이 「성공으로 끝난 뒤」 그 내용을 시험 서버에 알린다.
 *  🔴 getNotifications() 목록은 판정에 쓰지 않는다 — 가끔 목록에서 빠지는 일이 있었고 원인을 못 찾았다. 그래서 이 시험은 「목록에 남았는지」는 보장하지 않는다
 *  (docs/ops/2026-11-29_오프라인_서비스워커.md 「원인을 못 찾은 것」)
 *  판정에는 안 쓰지만 다시 생기면 바로 알 수 있게 받음(received) · 성공(resolved) · 목록(listed) 셋을 따로 적어 둔다.
 *  목록은 성공 뒤 딱 한 번만 읽는다 — 알림을 띄우는 사이에 읽으면 크로미움이 그 알림을 목록에서 지울 수 있다 (같은 문서) */
export const RECORDER = `
;(() => {
  const note = (title, step) => fetch('/__/push?' + encodeURIComponent(JSON.stringify({ title, step }))).catch(() => undefined)
  self.addEventListener('push', e => note(e.data.json().data.title, 'received'))
  const real = ServiceWorkerRegistration.prototype.showNotification
  ServiceWorkerRegistration.prototype.showNotification = async function (title, options) {
    await real.call(this, title, options)
    fetch('/__/shown?' + encodeURIComponent(JSON.stringify({ title, body: options.body, link: options.data.link }))).catch(() => undefined)
    note(title, 'resolved')
    this.getNotifications().then(all => note(title, all.some(n => n.title === title) ? 'listed' : 'notListed'), () => note(title, 'listFailed'))
  }
})()
`

const mark = (label: string): Plugin => ({
  name: 'gg-mark-build',
  enforce: 'pre',
  transform(code, id) {
    const file = id.replaceAll('\\', '/').split('?')[0]
    if (file.endsWith('/src/main.tsx')) return `window.__build = ${JSON.stringify(label)};\n${code}`
    const page = /\/src\/pages\/([A-Za-z]+Page)\.tsx$/.exec(file)?.[1]
    return page ? `${code}\n;(window.__pages ??= {})[${JSON.stringify(page)}] = ${JSON.stringify(label)};\n` : null
  },
})

export default async function buildAll() {
  process.env.VITE_USE_EMULATOR = '1'
  rmSync(OUT, { recursive: true, force: true })
  const offPublic = path.join(OUT, 'public-off')
  cpSync(path.join(WEB, 'public'), offPublic, { recursive: true })
  const swFile = path.join(offPublic, 'firebase-messaging-sw.js')
  const on = readFileSync(swFile, 'utf8')
  const off = on.replace('const OFFLINE_APP = true', 'const OFFLINE_APP = false') // 문서에 적은 「끄는 방법」과 같은 한 줄
  if (on === off) throw new Error('끄는 스위치 줄을 찾지 못했다')
  writeFileSync(swFile, off)

  for (const label of ['A', 'B', 'C', 'OFF']) {
    await build({
      root: WEB, configFile: path.join(WEB, 'vite.config.ts'), logLevel: 'error',
      publicDir: label === 'OFF' ? offPublic : path.join(WEB, 'public'),
      plugins: [mark(label)],
      build: { outDir: path.join(OUT, label), emptyOutDir: true },
    })
    appendFileSync(path.join(OUT, label, 'firebase-messaging-sw.js'), RECORDER)
    if (!existsSync(path.join(OUT, label, 'offline-manifest.json'))) throw new Error(`${label}: 목록 파일이 없다`)
  }
}
