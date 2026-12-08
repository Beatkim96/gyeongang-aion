import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { initializeFirestore, connectFirestoreEmulator, persistentLocalCache, persistentMultipleTabManager, memoryLocalCache, terminate, clearIndexedDbPersistence, waitForPendingWrites } from 'firebase/firestore';
import type { Functions, HttpsCallableResult } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'firebase/app-check';
import { firebaseConfig, FUNCTIONS_REGION } from '../firebaseConfig';
import { appCheckMode } from './lib/appCheckMode';

export const app = initializeApp(firebaseConfig);

// App Check (2026-11-26) — 사이트 키가 없으면 꺼짐(지금 그대로). 🔴 다른 서비스보다 먼저: 첫 요청부터 토큰이 붙게
// 규칙은 lib/appCheckMode.ts · 켜는 순서는 docs/ops/2026-11-26_AppCheck_CSP.md
const appCheckSetup = appCheckMode(import.meta.env);
if (appCheckSetup.on) {
  if (appCheckSetup.debugToken !== null) {
    // 에뮬레이터 전용 — SDK 가 이 전역값을 보고 reCAPTCHA 대신 디버그 토큰을 쓴다
    (globalThis as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckSetup.debugToken;
  }
  initializeAppCheck(app, {
    provider: appCheckSetup.provider === 'v3'
      ? new ReCaptchaV3Provider(appCheckSetup.siteKey)
      : new ReCaptchaEnterpriseProvider(appCheckSetup.siteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

export const auth = getAuth(app);
// 오프라인 캐시 (2026-11-29 진기 B1) — 본 화면을 이 브라우저(IndexedDB)에 남겨, 연결이 끊긴 채 열어도 마지막으로 본 강아지·기록이 바로 뜬다.
// 연결이 끊긴 동안 남긴 기록은 대기열에 두었다가 연결되면 올라간다. 로그아웃·탈퇴 때 clearLocalCache() 로 지운다 (처리방침 7항).
// IndexedDB 를 못 쓰는 브라우저(일부 시크릿 창)는 메모리 캐시로 — 예전과 같다
function localCache() {
  try { return typeof indexedDB === 'undefined' ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }); }
  catch { return memoryLocalCache(); }
}
export const db = initializeFirestore(app, { localCache: localCache() });

// 다른 탭이 열려 있으면 캐시를 못 지운다(SDK 가 거절) → 표시를 남기고 다음에 열 때, 다른 Firestore 호출보다 먼저 지운다
const CLEAR_LATER = 'gg:clear-firestore-cache';
const setClearLater = (on: boolean) => { try { if (on) localStorage.setItem(CLEAR_LATER, '1'); else localStorage.removeItem(CLEAR_LATER); } catch { /* 무시 */ } };
function wantsClear() { try { return localStorage.getItem(CLEAR_LATER) === '1'; } catch { return false; } }
if (wantsClear()) clearIndexedDbPersistence(db).then(() => setClearLater(false)).catch(() => undefined);

/** 아직 서버에 안 올라간 기록이 없나 — waitMs 안에 다 올라가면 true. 로그아웃은 대기열까지 지우므로 먼저 본다 */
export function pendingWritesDone(waitMs = 3000): Promise<boolean> {
  return Promise.race([
    waitForPendingWrites(db).then(() => true, () => false),
    new Promise<boolean>(resolve => setTimeout(() => resolve(false), waitMs)),
  ]);
}

/** 이 브라우저의 Firestore 캐시(IndexedDB)를 지운다 — 로그아웃·탈퇴 뒤. db 를 멈추므로 부른 뒤엔 페이지를 새로 연다 */
export async function clearLocalCache(): Promise<void> {
  setClearLater(true);
  try { await terminate(db); await clearIndexedDbPersistence(db); setClearLater(false); }
  catch (e) { console.warn('캐시를 지금 못 지웠다(다른 탭이 열려 있음) — 다음에 열 때 지운다', e); }
}
export const googleAuthProvider = new GoogleAuthProvider();
// 로그인할 때마다 계정 고르기 화면 (2026-11-29 진기 발견). 이게 없으면 브라우저에 구글 계정이 하나만 로그인돼 있을 때 묻지 않고 그 계정으로
// 들어가서, 앱에서 로그아웃해도 다른 계정을 고를 수 없었다 (같이 쓰는 폰·PC 에서 남의 계정으로 들어감)
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

if (import.meta.env.VITE_USE_EMULATOR === '1') {
  // disableWarnings: 에뮬레이터가 화면 맨 아래에 띄우는 경고 띠가 폰의 아래 탭을 덮어 e2e 가 메뉴를 못 눌렀다 (2026-10-17). 시험 환경에서만 쓰는 줄
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
}

// 서버 함수(callable) — 쓰는 화면에서 처음 부를 때 SDK 를 받는다 (2026-11-29 점검 P1: 첫 화면 묶음에서 functions SDK 를 뺐다)
let functionsReady: Promise<{ fns: Functions; m: typeof import('firebase/functions') }> | null = null;
function loadFunctions() {
  functionsReady ??= import('firebase/functions').then(m => {
    const fns = m.getFunctions(app, FUNCTIONS_REGION);
    if (import.meta.env.VITE_USE_EMULATOR === '1') m.connectFunctionsEmulator(fns, '127.0.0.1', 5001);
    return { fns, m };
  });
  return functionsReady;
}
/** httpsCallable 과 같은 모양 — `const readLabel = callable<Req, Res>('readLabel')` 뒤 `await readLabel(data)` → { data } */
export function callable<Req = unknown, Res = unknown>(name: string, options?: { timeout?: number }): (data: Req) => Promise<HttpsCallableResult<Res>> {
  return async (data: Req) => {
    const { fns, m } = await loadFunctions();
    return m.httpsCallable<Req, Res>(fns, name, options)(data);
  };
}
