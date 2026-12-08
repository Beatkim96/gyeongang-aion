// Playwright 없이 크로미움을 띄워 다룬다 — Playwright 는 서비스 워커에 디버거를 붙이는데, 붙어 있으면 크로미움이 쉬는 워커를 끄지 않는다.
// 여기서는 탭에만 붙고 워커 상태는 「ServiceWorker」 소식으로만 본다 → 워커가 정말 놓여서 꺼지는지 볼 수 있다.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { chromium } from '@playwright/test'

type Message = { id?: number; method?: string; params?: Record<string, unknown>; result?: Record<string, unknown>; error?: { message: string } }
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class RawBrowser {
  private id = 0
  private waiting = new Map<number, { resolve: (r: Record<string, unknown>) => void; reject: (e: Error) => void }>()
  private session = ''
  /** 우리 워커의 상태가 바뀐 때 (running · stopped …) — 크로미움 안의 다른 워커 소식도 오므로 파일 이름으로 거른다 */
  status: { at: number; running: string }[] = []
  /** 걸러 낸 다른 워커 (진단용) */
  others = new Set<string>()
  private proc: ChildProcess
  private ws: WebSocket
  private profile: string

  private constructor(proc: ChildProcess, ws: WebSocket, profile: string) { this.proc = proc; this.ws = ws; this.profile = profile }

  static async launch(profile: string) {
    const proc = spawn(chromium.executablePath(), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-sync', 'about:blank'], { stdio: 'ignore' })
    const portFile = path.join(profile, 'DevToolsActivePort')
    try {
      for (let i = 0; i < 100 && !(existsSync(portFile) && readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100)
      const [port, wsPath] = readFileSync(portFile, 'utf8').trim().split('\n')
      const socket = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`)
      await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('크로미움에 못 붙었다')) })
      const browser = new RawBrowser(proc, socket, profile)
      socket.onmessage = e => browser.receive(JSON.parse(String(e.data)) as Message)
      const { targetInfos } = await browser.send('Target.getTargets', {}, false) as { targetInfos: { type: string; targetId: string }[] }
      const { sessionId } = await browser.send('Target.attachToTarget', { targetId: targetInfos.find(t => t.type === 'page')!.targetId, flatten: true }, false)
      browser.session = sessionId as string
      await browser.send('ServiceWorker.enable')
      return browser
    } catch (e) { proc.kill(); throw e }
  }

  private receive(m: Message) {
    if (m.id) {
      const w = this.waiting.get(m.id)
      this.waiting.delete(m.id)
      if (m.error) w?.reject(new Error(m.error.message))
      else w?.resolve(m.result ?? {})
    } else if (m.method === 'ServiceWorker.workerVersionUpdated') {
      for (const v of (m.params as { versions: { runningStatus: string; status: string; scriptURL: string }[] }).versions) {
        if (!v.scriptURL.endsWith('/firebase-messaging-sw.js')) this.others.add(v.scriptURL)
        else if (v.status === 'activated') this.status.push({ at: Date.now(), running: v.runningStatus })
      }
    }
  }

  private send(method: string, params: Record<string, unknown> = {}, inPage = true) {
    const id = ++this.id
    return new Promise<Record<string, unknown>>((resolve, reject) => {
      this.waiting.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params, ...(inPage ? { sessionId: this.session } : {}) }))
    })
  }

  async goto(url: string) { await this.send('Page.navigate', { url }) }

  async eval<T>(expression: string): Promise<T> {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }) as { result: { value: T }; exceptionDetails?: { text: string } }
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text)
    return r.result.value
  }

  /** 이 시각 뒤에 워커가 꺼진 때 (지금 켜져 있으면 null) */
  stoppedAfter(t: number) {
    const last = this.status.at(-1)
    return last && last.running === 'stopped' && last.at > t ? last.at : null
  }

  async close() {
    const exited = this.proc.exitCode === null ? new Promise<boolean>(r => { this.proc.once('exit', () => r(true)) }) : Promise.resolve(true)
    await Promise.race([this.send('Browser.close', {}, false).catch(() => undefined), sleep(2000)])
    if (!await Promise.race([exited, sleep(5000).then(() => false)])) this.proc.kill() // 우리가 띄운 것만
    this.ws.close()
    rmSync(this.profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
  }
}
