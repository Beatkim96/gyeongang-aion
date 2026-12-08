// 낱말 검색칸 채우기 — nameTokens 가 없거나 계산값과 다른 foods 문서에 foodNameTokens(productName, brand) 를 넣는다 (2026-11-25).
// 왜: 「덴티」처럼 이름 중간 낱말로 찾으려고 nameTokens 를 새로 만들었는데, 그 전에 저장된 문서(공식 49개 + 사용자 등록)엔 없다.
//      없어도 nameKey 앞부분 검색으로는 계속 잡히지만, 중간 낱말 검색엔 안 걸린다.
//
// 실행 (functions 폴더에서, 먼저 npm run build):
//   node scripts/backfillNameTokens.mjs --emulator                          → 에뮬레이터(127.0.0.1:8085) 미리 보기 (읽기만)
//   node scripts/backfillNameTokens.mjs --emulator --write                  → 에뮬레이터에 쓰기
//   node scripts/backfillNameTokens.mjs --project gyeongang-164e8           → 운영 DB 미리 보기 (읽기만 — 바꿀 문서 수·예시 출력)
//   node scripts/backfillNameTokens.mjs --project gyeongang-164e8 --write   → 🔴 운영 DB 쓰기. 진기 확인 뒤에만. 프로젝트 이름을 직접 적어야 돈다
//                                                                              먼저 gcloud auth application-default login (REST 로 씀 — seedOfficialFoods.mjs 와 같은 이유)
//
// 규칙:
//  - nameTokens 칸 하나만 바꾼다 (updateMask). 다른 칸·createdAt 은 그대로
//  - 이미 계산값과 같으면 건너뛴다 → 여러 번 돌려도 같다
//  - 지운 문서에는 안 쓴다 (currentDocument.exists)
//  - 관리자 권한이라 규칙을 안 거치지만, 넣는 값은 화면과 같은 함수(shared/foodKey.ts)라 validFood 를 통과하는 모양이다
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HERE = dirname(fileURLToPath(import.meta.url));
const PROD_PROJECT = "gyeongang-164e8";

const args = process.argv.slice(2);
const has = (flag) => args.includes(flag);
const value = (flag) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
const write = has("--write");
const emulator = has("--emulator");

let fk;
try { fk = require("../lib/shared/foodKey.js"); }
catch { console.error(`먼저 빌드하세요: npm run build (${HERE}/../lib 없음)`); process.exit(1); }

if (!emulator && value("--project") !== PROD_PROJECT) {
  console.error(`에뮬레이터는 --emulator, 운영 DB 는 --project ${PROD_PROJECT} 를 직접 적어야 해요. 🔴 운영 쓰기는 진기 확인 뒤에만.`);
  process.exit(1);
}
const store = emulator ? emulatorStore() : await restStore();

const docs = await store.all();
const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
const todo = [];
for (const d of docs) {
  if (typeof d.productName !== "string") continue; // 모양이 깨진 문서는 손대지 않는다
  const tokens = fk.foodNameTokens(d.productName, typeof d.brand === "string" ? d.brand : null);
  if (!same(d.nameTokens, tokens)) todo.push({ id: d.id, productName: d.productName, tokens, had: Array.isArray(d.nameTokens) });
}
console.log(`${emulator ? "에뮬레이터" : "운영 DB"} foods ${docs.length}개 · 채울 것 ${todo.length}개 (새로 ${todo.filter((t) => !t.had).length} · 다시 계산 ${todo.filter((t) => t.had).length})`);
for (const t of todo.slice(0, 10)) console.log(`  ${t.id} · ${t.productName} → ${t.tokens.length}개 (${t.tokens.slice(0, 6).join(", ")}${t.tokens.length > 6 ? ", …" : ""})`);
if (todo.length > 10) console.log(`  … 외 ${todo.length - 10}개`);

if (!write) {
  console.log("\n미리 보기만 했어요 (아무것도 안 씀). 쓰려면 --write 를 붙이세요.");
  process.exit(0);
}
// 한 번에 200개씩 (Firestore commit 한도 500 보다 작게)
for (let i = 0; i < todo.length; i += 200) await store.patch(todo.slice(i, i + 200));
console.log(`\n${todo.length}개에 nameTokens 넣음.`);

/** 에뮬레이터 — firebase-admin */
function emulatorStore() {
  process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085";
  const { initializeApp } = require("firebase-admin/app");
  const { getFirestore } = require("firebase-admin/firestore");
  initializeApp({ projectId: value("--project") ?? PROD_PROJECT });
  const db = getFirestore();
  const foods = db.collection("foods");
  return {
    async all() {
      const snap = await foods.select("productName", "brand", "nameTokens").get();
      return snap.docs.map((s) => ({ id: s.id, productName: s.get("productName"), brand: s.get("brand"), nameTokens: s.get("nameTokens") }));
    },
    async patch(rows) {
      const batch = db.batch();
      for (const r of rows) batch.update(foods.doc(r.id), { nameTokens: r.tokens });
      await batch.commit();
    },
  };
}

/** 운영 DB — Firestore REST. firebase-admin 안의 인증 라이브러리가 이 PC(Node 24)에서 토큰을 못 받아서 (seedOfficialFoods.mjs 참고)
 *  인증은 gcloud auth application-default login 으로 받은 계정 */
async function restStore() {
  const { GoogleAuth } = require("google-auth-library");
  const token = await new GoogleAuth({ scopes: ["https://www.googleapis.com/auth/datastore"] }).getAccessToken();
  const doc = `projects/${PROD_PROJECT}/databases/(default)/documents`;
  const base = `https://firestore.googleapis.com/v1/${doc}`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const call = async (url, init) => {
    const r = await fetch(url, { headers, ...init });
    if (!r.ok) throw new Error(`Firestore ${r.status} ${await r.text()}`);
    return r.json();
  };
  const str = (v) => v?.stringValue;
  const list = (v) => v?.arrayValue ? (v.arrayValue.values ?? []).map((x) => x.stringValue) : undefined;
  return {
    async all() {
      const out = [];
      let pageToken = "";
      do {
        const q = new URLSearchParams({ pageSize: "300" });
        for (const f of ["productName", "brand", "nameTokens"]) q.append("mask.fieldPaths", f);
        if (pageToken) q.set("pageToken", pageToken);
        const page = await call(`${base}/foods?${q}`);
        for (const d of page.documents ?? []) {
          out.push({ id: d.name.split("/").pop(), productName: str(d.fields?.productName), brand: str(d.fields?.brand), nameTokens: list(d.fields?.nameTokens) });
        }
        pageToken = page.nextPageToken ?? "";
      } while (pageToken);
      return out;
    },
    async patch(rows) {
      const writes = rows.map((r) => ({
        update: { name: `${doc}/foods/${r.id}`, fields: { nameTokens: { arrayValue: { values: r.tokens.map((t) => ({ stringValue: t })) } } } },
        updateMask: { fieldPaths: ["nameTokens"] },
        currentDocument: { exists: true },
      }));
      await call(`${base}:commit`, { method: "POST", body: JSON.stringify({ writes }) });
    },
  };
}
