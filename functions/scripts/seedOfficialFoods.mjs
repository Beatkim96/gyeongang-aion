// 제품 미리 등록 — functions/data/official_foods.json 의 「검수 2번 통과(checked2)」 줄만 foods 에 넣는다 (2026-10-28 기능 3차 5).
//
// 실행 (functions 폴더에서, 먼저 npm run build):
//   node scripts/seedOfficialFoods.mjs                       → 미리 보기(기본). DB 를 읽지도 쓰지도 않고 넣을 목록만 출력
//   node scripts/seedOfficialFoods.mjs --emulator --write    → 에뮬레이터(127.0.0.1:8085)에 넣기
//   node scripts/seedOfficialFoods.mjs --write --project gyeongang-164e8
//                                                            → 🔴 운영 DB 쓰기. 진기 확인 뒤에만. 프로젝트 이름을 직접 적어야 돈다
//                                                              먼저 gcloud auth application-default login (REST 로 씀 — 아래 restStore)
// 옵션: --file <경로> (기본 data/official_foods.json)
//
// 규칙:
//  - 형식 검사(숫자 범위는 validFood 와 같게, sourceUrl https, 필수 칸, 숫자마다 원문 구절)에 걸린 줄은 건너뛰고 이유를 출력
//  - 문서 id = official_<nameKey>. 같은 id 의 공식 제품이 있으면 덮어쓰기(갱신, createdAt 은 처음 값 유지)
//  - 같은 id 에 사용자 등록 제품(createdBy != "official")이 있으면 건드리지 않고 건너뛴다
//  - DB 에는 quotes·status·note 를 넣지 않는다 (대조용은 데이터 파일에만)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const PROD_PROJECT = "gyeongang-164e8";

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const value = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
const write = has("--write");
const emulator = has("--emulator");
const file = resolve(value("--file") ?? join(HERE, "..", "data", "official_foods.json"));

let lib;
try { lib = require("../lib/officialFoods.js"); }
catch { console.error("먼저 빌드하세요: npm run build"); process.exit(1); }

const rows = JSON.parse(readFileSync(file, "utf8"));
const plan = lib.planRows(rows);

console.log(`파일: ${file}`);
console.log(`전체 ${Array.isArray(rows) ? rows.length : 0}줄 · 넣을 것 ${plan.insert.length} · 형식 오류 ${plan.skipped.length} · 검수 전 ${plan.notReady.length}`);
for (const s of plan.notReady) console.log(`  [검수 전] ${s.index}번 ${s.productName} (status ${s.status})`);
for (const s of plan.skipped) console.log(`  [건너뜀] ${s.index}번 ${s.productName}\n      - ${s.reasons.join("\n      - ")}`);
for (const d of plan.insert) {
  const f = d.data;
  const energy = f.kcalPerKg != null ? `${f.kcalPerKg} kcal/kg` : f.kcalEstimated != null ? `추정 ${f.kcalEstimated} kcal/kg` : "열량 모름";
  console.log(`  [넣음] ${d.id} · ${f.brand} ${f.productName} · ${f.kind}${f.prescription ? " · 처방식" : ""} · ${energy}${f.gramsPerPiece != null ? ` · 1개 ${f.gramsPerPiece} g` : ""}`);
}

if (!write) {
  console.log("\n미리 보기만 했어요 (아무것도 안 씀). 넣으려면 --write (에뮬레이터는 --emulator --write).");
  process.exit(0);
}
if (!emulator && value("--project") !== PROD_PROJECT) {
  console.error(`\n운영 DB 에 쓰려면 --project ${PROD_PROJECT} 를 직접 적어야 해요. 🔴 진기 확인 뒤에만.`);
  process.exit(1);
}
const store = emulator ? emulatorStore() : await restStore();

let written = 0;
let kept = 0;
for (const d of plan.insert) {
  const cur = await store.get(d.id);
  if (cur && cur.createdBy !== "official") {
    console.log(`  [건너뜀] ${d.id} — 같은 id 에 사용자 등록 제품이 있어서 건드리지 않음`);
    kept++;
    continue;
  }
  // set (merge 없이) — 공식 표기에서 빠진 칸은 지워지도록 통째로 바꾼다. createdAt 만 처음 값 유지
  await store.set(d.id, d.data, cur?.createdAt ?? null);
  written++;
}
console.log(`\n${emulator ? "에뮬레이터" : "운영 DB"}에 ${written}개 넣음${kept ? ` · ${kept}개는 사용자 제품이라 건너뜀` : ""}.`);

// 파일에 없는 공식 문서 — 이름을 바꾸면 id 가 바뀌어 옛 문서가 남는다. 지우진 않고 알려만 준다
// (지우기 전에 records.foodId · dogs.dailyFeed.foodId · users.frequentFoodIds/hiddenFoodIds 에서 쓰는지 확인할 것 — 2026-10-31 브랜드 붙일 때 그렇게 21개 지움)
const ids = new Set(plan.insert.map((d) => d.id));
const stale = (await store.officialIds()).filter((id) => !ids.has(id));
if (stale.length) console.log(`⚠️ 파일에 없는 공식 문서 ${stale.length}개: ${stale.join(", ")}`);

/** 에뮬레이터 — firebase-admin */
function emulatorStore() {
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085";
  const { initializeApp } = require("firebase-admin/app");
  const { getFirestore, FieldValue } = require("firebase-admin/firestore");
  initializeApp({ projectId: value("--project") ?? PROD_PROJECT });
  const foods = getFirestore().collection("foods");
  return {
    async get(id) { const s = await foods.doc(id).get(); return s.exists ? { createdBy: s.get("createdBy"), createdAt: s.get("createdAt") ?? null } : null; },
    set: (id, data, createdAt) => foods.doc(id).set({ ...data, createdAt: createdAt ?? FieldValue.serverTimestamp() }),
    async officialIds() { return (await foods.where("createdBy", "==", "official").select().get()).docs.map((s) => s.id); },
  };
}

/** 운영 DB — Firestore REST. 2026-10-31: firebase-admin 안의 인증 라이브러리가 이 PC(Node 24)에서 토큰을 못 받아
 *  (「Premature close」) REST 로 바꿨다. 인증은 gcloud auth application-default login 으로 받은 계정 */
async function restStore() {
  const { GoogleAuth } = require("google-auth-library");
  const token = await new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/datastore"] }).getAccessToken();
  const doc = `projects/${PROD_PROJECT}/databases/(default)/documents`;
  const base = `https://firestore.googleapis.com/v1/${doc}`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const call = async (url, init) => {
    const r = await fetch(url, { headers, ...init });
    if (!r.ok && r.status !== 404) throw new Error(`Firestore ${r.status} ${await r.text()}`);
    return r.status === 404 ? null : r.json();
  };
  const toValue = (v) =>
    v == null ? { nullValue: null }
    : typeof v === "boolean" ? { booleanValue: v }
    : typeof v === "number" ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
    : typeof v === "string" ? { stringValue: v }
    : Array.isArray(v) ? { arrayValue: { values: v.map(toValue) } }
    : { mapValue: { fields: toFields(v) } };
  const toFields = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, toValue(v)]));
  return {
    async get(id) {
      const d = await call(`${base}/foods/${encodeURIComponent(id)}`);
      return d ? { createdBy: d.fields?.createdBy?.stringValue, createdAt: d.fields?.createdAt ?? null } : null;
    },
    async set(id, data, createdAt) {
      const fields = toFields(data);
      const write = { update: { name: `${doc}/foods/${id}`, fields } };
      if (createdAt) fields.createdAt = createdAt; // REST 값 그대로 돌려 넣음
      else write.updateTransforms = [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }];
      await call(`${base}:commit`, { method: "POST", body: JSON.stringify({ writes: [write] }) });
    },
    async officialIds() {
      const rows = await call(`${base}:runQuery`, { method: "POST", body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "foods" }], select: { fields: [] }, where: { fieldFilter: { field: { fieldPath: "createdBy" }, op: "EQUAL", value: { stringValue: "official" } } } } }) });
      return rows.filter((x) => x.document).map((x) => x.document.name.split("/").pop());
    },
  };
}
