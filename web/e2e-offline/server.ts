// Firebase Hosting 흉내 — firebase.json 의 헤더와 SPA rewrite 를 그대로 읽어 쓰는 작은 정적 서버 (시험 전용).
// 배포(폴더 바꾸기) · 끊김(서버 내리기) · 받는 도중 끊김 · 느린 페이지를 시험에서 바로 만들 수 있다.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { Socket } from 'node:net'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

type Rule = { source: string; headers: { key: string; value: string }[] }
const hosting = JSON.parse(readFileSync(path.resolve(import.meta.dirname, '../../firebase.json'), 'utf8')).hosting as { headers: Rule[]; rewrites: { source: string; destination: string }[] }
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}
/** 시험에서만: 에뮬레이터 주소 두 개를 CSP 에 더한다 (나머지는 운영과 같다) */
const EMULATORS = 'http://127.0.0.1:9099 http://127.0.0.1:8085'

const matches = (source: string, p: string) => source === '**' || source === p || (source.endsWith('/**') && p.startsWith(source.slice(0, -2)))

export class HostingServer {
  root = ''
  /** 이 개수만큼 /assets 응답을 준 뒤로는 전부 끊는다 (받는 도중 끊김) */
  assetsLeft = Infinity
  /** 페이지(HTML) 응답을 이만큼 늦춘다 */
  pageDelayMs = 0
  /** 페이지(HTML) 응답의 상태 — 200 이 아니면 앱 대신 오류 글을 준다 */
  pageStatus = 200
  /** 응답을 멈춘다: silent = 머리글도 안 보냄 · body = 머리글과 본문 절반만. dest 는 부른 쪽 — 워커를 거친 요청은 미리 받기도 화면이 직접 부른 파일도 전부 empty 다 */
  stall: (p: string, dest: string) => 'silent' | 'body' | null = () => null
  /** 멈춘 요청 — ms 는 브라우저가 연결을 끊을 때까지 걸린 시간 (아직 안 끊었으면 null) */
  hung: { path: string; dest: string; mode: string; at: number; ms: number | null }[] = []
  /** 주소별로 응답을 바꿔치기 (옛 서비스 워커 등) */
  override = new Map<string, { type: string; body: string }>()
  /** 서비스 워커가 실제로 띄운 알림 (build.ts 의 RECORDER) */
  shown: unknown[] = []
  /** 알림 하나가 어디까지 갔나 — received · resolved · listed/notListed (기록만, 판정에는 안 쓴다) */
  pushSteps: { title: string; step: string }[] = []
  log: { method: string; path: string; bytes: number; dest: string }[] = []
  private server: Server | null = null
  private sockets = new Set<Socket>()
  readonly port: number

  constructor(port: number) { this.port = port }

  async up() {
    if (this.server) return
    const server = createServer((req, res) => { void this.handle(req, res) })
    server.on('connection', s => { this.sockets.add(s); s.on('close', () => this.sockets.delete(s)) })
    await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(this.port, '127.0.0.1', resolve) })
    this.server = server
  }

  /** 완전히 끊김 — 새 연결도, 열려 있던 연결도 */
  async down() {
    const server = this.server
    if (!server) return
    this.server = null
    const closed = new Promise<void>(resolve => server.close(() => resolve()))
    for (const s of this.sockets) s.destroy()
    await closed
  }

  bytes(filter: (p: string) => boolean = () => true) { return this.log.filter(l => filter(l.path)).reduce((a, l) => a + l.bytes, 0) }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const { pathname: p, search } = new URL(req.url!, 'http://x')
    if (p === '/__/shown') { this.shown.push(JSON.parse(decodeURIComponent(search.slice(1)))); res.writeHead(204).end(); return }
    if (p === '/__/push') { this.pushSteps.push(JSON.parse(decodeURIComponent(search.slice(1)))); res.writeHead(204).end(); return }
    const entry = { method: req.method!, path: p, bytes: 0, dest: String(req.headers['sec-fetch-dest'] ?? '') } // 서비스 워커의 미리 받기는 dest = empty
    this.log.push(entry)
    if (p.startsWith('/__/')) { // Hosting 이 직접 주는 로그인 주소
      res.writeHead(200, { 'content-type': 'text/html' }).end('<title>AUTH</title>AUTH-HANDLER')
      return
    }
    if (p.startsWith('/assets/') && this.assetsLeft-- <= 0) { res.socket?.destroy(); return }
    const headers: Record<string, string> = {}
    for (const rule of hosting.headers) if (matches(rule.source, p)) for (const h of rule.headers) headers[h.key.toLowerCase()] = h.value
    headers['content-security-policy'] = headers['content-security-policy'].replace(/(connect-src|frame-src) /g, `$1 ${EMULATORS} `)

    let file = path.join(this.root, p)
    // 없는 주소는 index.html — 헤더는 원래 주소 기준이라, 없어진 /assets/x.js 는 「1년 캐시 HTML」이 된다 (Hosting 과 같은 함정)
    if (p.endsWith('/') || !existsSync(file) || !statSync(file).isFile()) file = path.join(this.root, hosting.rewrites[0].destination)
    const other = this.override.get(p)
    let body = other ? Buffer.from(other.body) : readFileSync(file)
    headers['content-type'] = other?.type ?? TYPES[path.extname(file)] ?? 'application/octet-stream'
    if (/text|json|javascript/.test(headers['content-type']) && /gzip/.test(String(req.headers['accept-encoding']))) {
      body = gzipSync(body)
      headers['content-encoding'] = 'gzip'
    }
    headers.vary = 'Accept-Encoding, x-fh-requested-host' // Hosting 이 붙이는 값
    if (this.pageDelayMs && file.endsWith('.html')) await new Promise(r => setTimeout(r, this.pageDelayMs))
    const mode = this.stall(p, entry.dest)
    if (mode) {
      const h = { path: p, dest: entry.dest, mode, at: Date.now(), ms: null as number | null }
      this.hung.push(h)
      res.on('close', () => { h.ms = Date.now() - h.at })
      if (mode === 'body') res.writeHead(200, { ...headers, 'content-length': String(body.length) }).write(body.subarray(0, body.length >> 1))
      return
    }
    if (this.pageStatus !== 200 && file.endsWith('.html')) {
      res.writeHead(this.pageStatus, { 'content-type': 'text/html', 'cache-control': 'no-cache' }).end('SERVER-ERROR')
      return
    }
    entry.bytes = body.length
    res.writeHead(200, headers).end(body)
  }
}
