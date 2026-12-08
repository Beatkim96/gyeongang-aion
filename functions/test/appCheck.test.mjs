// App Check 강제 설정값 — 기본 꺼짐, 정확히 "true" 일 때만 켜짐. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import cfg from "../lib/appCheckConfig.js";

const { appCheckEnforced } = cfg;

test("App Check 강제 — 비었거나 다른 값이면 꺼짐", () => {
  assert.equal(appCheckEnforced(undefined), false);
  assert.equal(appCheckEnforced(""), false);
  assert.equal(appCheckEnforced("false"), false);
  assert.equal(appCheckEnforced("1"), false); // 오타·애매한 값으로 실수로 켜지지 않게
  assert.equal(appCheckEnforced("yes"), false);
});

test("App Check 강제 — true (대소문자·앞뒤 공백 무시) 일 때만 켜짐", () => {
  assert.equal(appCheckEnforced("true"), true);
  assert.equal(appCheckEnforced(" TRUE "), true);
});
