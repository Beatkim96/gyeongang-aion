// 빌드가 끝나면 dist/offline-manifest.json 을 만든다 (2026-11-29) — 서비스 워커(public/firebase-messaging-sw.js)가
// 끊겼을 때 쓸 파일을 이 목록대로 미리 받아 sha256 까지 맞춰 본다. 설명: docs/ops/2026-11-29_오프라인_서비스워커.md
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import type { Plugin } from 'vite'

/** 홈 화면 — 여기서 (나중에 받는 조각은 빼고) 이어진 코드가 쓰는 그림까지 저장한다 */
const HOME = 'src/pages/TodayPage.tsx'
/** 저장하지 않는 화면 조각 — 운영자만 쓰는 실험실 */
const SKIP_PAGES = ['src/pages/CallLabPage.tsx']
/** 저장하지 않는 스타일 — 제목 글꼴(주아) 선언 174개. 글꼴 파일(woff2 81개)도 저장하지 않는다: 없으면 본문 글꼴로 보인다 */
const SKIP_CSS = /\/fonts-jua-[^/]+\.css$/

export interface OfflineFile { url: string; sha256: string }
export type OfflineManifest = { enabled: false } | { enabled: true; build: string; files: OfflineFile[] }

/** 서비스 워커의 끄는 스위치를 읽는다 — 줄이 없거나 모양이 바뀌었으면 빌드를 멈춘다 */
export function readSwitch(swSource: string): boolean {
  const found = /^const OFFLINE_APP = (true|false)\r?$/m.exec(swSource)
  if (!found) throw new Error('firebase-messaging-sw.js 에서 「const OFFLINE_APP = true|false」 줄을 찾지 못했다')
  return found[1] === 'true'
}

export function offlineManifest(): Plugin {
  let publicDir = ''
  return {
    name: 'gg-offline-manifest',
    apply: 'build',
    configResolved(config) { publicDir = config.publicDir },
    writeBundle(options, bundle) {
      const outDir = options.dir!
      const write = (m: OfflineManifest) => writeFileSync(path.join(outDir, 'offline-manifest.json'), JSON.stringify(m))
      if (!readSwitch(readFileSync(path.join(publicDir, 'firebase-messaging-sw.js'), 'utf8'))) {
        write({ enabled: false })
        this.info('오프라인 기능이 꺼진 빌드 (OFFLINE_APP = false)')
        return
      }
      const chunks = Object.values(bundle).filter(f => f.type === 'chunk')
      const pageOf = (id: string | null) => id?.replaceAll('\\', '/') ?? ''
      const home = chunks.find(c => pageOf(c.facadeModuleId).endsWith(HOME))
      if (!home) throw new Error(`홈 화면 조각을 찾지 못했다: ${HOME}`)

      const urls = new Set<string>(['index.html'])
      for (const c of chunks) if (!SKIP_PAGES.some(p => pageOf(c.facadeModuleId).endsWith(p))) urls.add(c.fileName)
      for (const name of Object.keys(bundle)) if (name.endsWith('.css') && !SKIP_CSS.test(`/${name}`)) urls.add(name)
      // 그림: 홈에서 정적으로 이어진 조각에 이름이 나오는 것만. 소개 화면 그림이 든 첫 묶음(entry)은 뺀다
      const images = Object.keys(bundle).filter(name => name.endsWith('.webp'))
      const seen = new Set<string>()
      const visit = (name: string) => {
        const c = bundle[name]
        if (seen.has(name) || c?.type !== 'chunk' || c.isEntry) return
        seen.add(name)
        for (const image of images) if (c.code.includes(path.posix.basename(image))) urls.add(image)
        c.imports.forEach(visit)
      }
      visit(home.fileName)

      let raw = 0
      let gzip = 0
      const files = [...urls].sort().map((name): OfflineFile => {
        const bytes = readFileSync(path.join(outDir, name)) // 실제로 올라가는 파일 그대로
        raw += bytes.length
        gzip += name.endsWith('.webp') ? bytes.length : gzipSync(bytes).length
        return { url: `/${name}`, sha256: createHash('sha256').update(bytes).digest('hex') }
      })
      const build = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 16)
      write({ enabled: true, build, files })
      this.info(`오프라인 저장 목록 ${files.length}개 · 원본 ${Math.round(raw / 1000)} kB · 압축 ${Math.round(gzip / 1000)} kB (${build})`)
    },
  }
}
