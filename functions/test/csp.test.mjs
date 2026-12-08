// 보안 헤더 지킴이 (2026-11-26) — firebase.json Hosting 헤더 · web/index.html 인라인 스크립트. 실행: npm test
// index.html 의 인라인 테마 스크립트를 고치면 해시가 바뀌어 CSP 가 막는다 → 실패 메시지의 새 해시를
// firebase.json (그리고 배포에 쓰는 firebase.nopredeploy.json) script-src 에 바꿔 넣을 것
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../../web/index.html", import.meta.url), "utf8");
const firebase = JSON.parse(readFileSync(new URL("../../firebase.json", import.meta.url), "utf8"));
const all = firebase.hosting.headers.find((h) => h.source === "**").headers;
const get = (k) => all.find((h) => h.key === k)?.value;
const csp = all.find((h) => h.key.startsWith("Content-Security-Policy")).value;
const directive = (name) => csp.split(";").map((s) => s.trim()).find((s) => s.startsWith(name + " "));

test("CSP — 인라인 스크립트마다 sha256 해시가 script-src 에 있다", () => {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(inline.length > 0);
  for (const s of inline) {
    const hash = `'sha256-${createHash("sha256").update(s, "utf8").digest("base64")}'`;
    assert.ok(directive("script-src").includes(hash), `새 해시로 바꿀 것: ${hash}`);
  }
});

test("CSP — script-src 에 'unsafe-inline' · 'unsafe-eval' 없음, object-src 'none'", () => {
  assert.ok(!directive("script-src").includes("'unsafe-inline'"));
  assert.ok(!directive("script-src").includes("'unsafe-eval'"));
  assert.equal(directive("object-src"), "object-src 'none'");
});

test("CSP — 글꼴·스타일은 우리 사이트에서만 (2026-11-29 Pretendard 직접 제공, 처리방침 5항과 같은 내용)", () => {
  assert.doesNotMatch(html, /<link[^>]+href="https?:/);
  assert.equal(directive("style-src"), "style-src 'self' 'unsafe-inline'");
  assert.equal(directive("font-src"), "font-src 'self' data:");
});

test("CSP — 함수 리전(asia-northeast3)·Google 로그인 iframe 이 허용 목록에 있다", () => {
  assert.ok(directive("connect-src").includes("https://asia-northeast3-gyeongang-164e8.cloudfunctions.net"));
  // 로그인용 숨은 iframe: 지금은 공식 주소의 /__/auth/iframe (자기 출처), 옛 번들이 남은 탭은 firebaseapp.com
  assert.ok(/frame-src [^;]*'self'/.test(directive("frame-src")));
  assert.ok(directive("frame-src").includes("https://gyeongang-164e8.firebaseapp.com"));
  // 12/5: 공식 주소가 아닌 곳(미리보기 채널 · 옛 주소에 머무는 탭)에서는 로그인 iframe 이 다른 출처(gyeongang.com)라 'self' 로는 막힌다
  assert.ok(directive("frame-src").includes("https://gyeongang.com"));
  assert.ok(directive("script-src").includes("https://apis.google.com"));
});

test("Permissions-Policy — 카메라는 우리 사이트만(성분표 촬영), 마이크·위치는 막음", () => {
  const pp = get("Permissions-Policy");
  assert.ok(pp.includes("camera=(self)"));
  assert.ok(pp.includes("microphone=()"));
  assert.ok(pp.includes("geolocation=()"));
});

test("나머지 헤더 — nosniff · Referrer · 틀 막기 · 로그인 팝업용 COOP", () => {
  assert.equal(get("X-Content-Type-Options"), "nosniff");
  assert.equal(get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(get("X-Frame-Options"), "DENY");
  assert.equal(get("Cross-Origin-Opener-Policy"), "same-origin-allow-popups");
});
