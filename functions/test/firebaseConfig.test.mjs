// firebase.nopredeploy.json 은 firebase.json 에서 hosting.predeploy(npm --prefix web ci · build) 만 뺀 배포용 설정 (2026-11-29 점검 D9).
// 헤더(CSP 등)나 규칙 경로를 한쪽만 고치면 배포 때 옛 값이 올라간다 → 두 파일이 「predeploy 만 다르다」를 시험으로 고정한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(`../../${name}`, import.meta.url), "utf8"));

test("firebase.nopredeploy.json = firebase.json 에서 hosting.predeploy 만 뺀 것", () => {
  const full = read("firebase.json");
  const lean = read("firebase.nopredeploy.json");
  assert.ok(Array.isArray(full.hosting.predeploy), "firebase.json 에 hosting predeploy 가 있어야 한다");
  assert.equal("predeploy" in lean.hosting, false, "nopredeploy 설정에는 hosting predeploy 가 없어야 한다");
  const { predeploy: _drop, ...hostingWithout } = full.hosting;
  assert.deepEqual(lean, { ...full, hosting: hostingWithout });
});

// 오프라인 서비스 워커 (2026-11-29) — 셋 중 하나라도 브라우저·CDN 에 남으면 옛 화면이 남거나 끄는 스위치가 늦게 닿는다.
// 규칙은 위에서 아래로 덮어쓴다 (/assets/** 만 1년)
test("서비스 워커 · 오프라인 목록 · index.html 은 no-cache, /assets 만 1년", () => {
  const { headers } = read("firebase.json").hosting;
  const cacheOf = (path) => headers
    .filter(({ source }) => source === "**" || source === path || (source.endsWith("/**") && path.startsWith(source.slice(0, -2))))
    .flatMap((rule) => rule.headers).filter((h) => h.key === "Cache-Control").at(-1)?.value;
  for (const path of ["/firebase-messaging-sw.js", "/offline-manifest.json", "/index.html", "/today"]) assert.equal(cacheOf(path), "no-cache", path);
  assert.match(cacheOf("/assets/index-abc.js"), /immutable/);
});
