// Firestore 규칙 검증 — 에뮬레이터 위에서 「누가 뭘 못 하는지」를 확인한다.
// 실행: npm run test:rules  (Java 필요 · firebase emulators:exec 가 에뮬레이터를 띄웠다 내린다)
// 원칙: 허용 케이스 하나마다 그걸 깨는 거부 케이스를 같이 둔다 — 규칙은 「막는 것」이 본업이라서.
import { test as nodeTest, before as nodeBefore, after as nodeAfter, beforeEach as nodeBeforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, collection, addDoc, serverTimestamp, query, where, orderBy, limit, writeBatch } from "firebase/firestore";
import foodKey from "../lib/shared/foodKey.js";
import toxicFoods from "../lib/shared/toxicFoods.js";
const { foodNameKey, foodKeyRange } = foodKey;
const { findToxic } = toxicFoods;

// 에뮬레이터 없이 `npm test` 로 돌면 전부 skip — 실패가 아니라 「안 돌렸다」로 보여야 한다
const HAS_EMULATOR = !!process.env.FIRESTORE_EMULATOR_HOST;
const SKIP = { skip: "Firestore 에뮬레이터 없음 — npm run test:rules 로 실행" };
const test = (name, fn) => (HAS_EMULATOR ? nodeTest(name, fn) : nodeTest(name, SKIP, fn));
const before = (fn) => HAS_EMULATOR && nodeBefore(fn);
const after = (fn) => HAS_EMULATOR && nodeAfter(fn);
const beforeEach = (fn) => HAS_EMULATOR && nodeBeforeEach(fn);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ME = "uid-me";
const OTHER = "uid-other";
const FAMILY = "uid-family"; // 나와 같은 개를 키우는 사람
const STRANGER = "uid-stranger"; // 다른 개만 키우는 사람
const DOG = "dog1";

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-gyeongang", // demo- 접두사 = 에뮬레이터 전용. 실제 프로젝트에는 절대 안 닿는다
    firestore: { rules: readFileSync(join(ROOT, "firestore.rules"), "utf8") },
  });
});
after(async () => env.cleanup());

// 매 테스트 전에 비우고, 「내가 멤버인 개」 하나를 규칙 없이 심어 둔다
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "dogs", DOG), {
      name: "콩이", weightKg: 8, birthYm: "2022-03", neutered: true, walkMinPerDay: 40,
      members: [ME], inviteCode: "ABC123", createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, "dogs", DOG, "records", "rec-me"), { by: ME, foodId: "f1", amountG: 100, at: serverTimestamp() });
    await setDoc(doc(db, "dogs", DOG, "records", "rec-other"), { by: OTHER, foodId: "f1", amountG: 100, at: serverTimestamp() });
    await setDoc(doc(db, "foods", "food-me"), { kind: "feed", productName: "사료A", nameKey: "사료a", toxic: false, createdBy: ME, createdAt: serverTimestamp() });
    await setDoc(doc(db, "usage", ME, "days", "2026-09-30"), { labelReads: 3 });
    await setDoc(doc(db, "users", ME), { displayName: "진기", dogs: [DOG] });
    await setDoc(doc(db, "users", OTHER), { displayName: "남", dogs: [] });
    await setDoc(doc(db, "users", FAMILY), { displayName: "가족", dogs: [DOG, "dog-else"] });
    await setDoc(doc(db, "users", STRANGER), { displayName: "모르는사람", dogs: ["dog-x"] });
  });
});

const me = () => env.authenticatedContext(ME).firestore();
const other = () => env.authenticatedContext(OTHER).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const family = () => env.authenticatedContext(FAMILY).firestore();
const stranger = () => env.authenticatedContext(STRANGER).firestore();

const newDog = (over = {}) => ({
  name: "새개", weightKg: 5, birthYm: "2024-01", neutered: false, walkMinPerDay: 30,
  members: [ME], inviteCode: "ZZ9999", createdAt: serverTimestamp(), ...over,
});

// ── users ──────────────────────────────────────────────────────────────
test("users — 쓰기는 본인만", async () => {
  await assertSucceeds(setDoc(doc(me(), "users", ME), { displayName: "진기", dogs: [DOG] }));
  await assertSucceeds(getDoc(doc(me(), "users", ME)));
  await assertFails(setDoc(doc(me(), "users", OTHER), { displayName: "x", dogs: [] }));
  await assertFails(setDoc(doc(family(), "users", ME), { displayName: "x" })); // 가족이라도 남의 문서는 못 쓴다
  await assertFails(getDoc(doc(anon(), "users", ME)));
});
test("users — 같은 개를 키우는 가족은 서로 이름을 읽는다, 남은 못 읽는다", async () => {
  await assertSucceeds(getDoc(doc(family(), "users", ME))); // 「오늘」 화면: 가족이 준 기록의 이름
  await assertSucceeds(getDoc(doc(me(), "users", FAMILY)));
  await assertFails(getDoc(doc(other(), "users", ME))); // dogs 가 빈 사람
  await assertFails(getDoc(doc(stranger(), "users", ME))); // 다른 개만 키우는 사람
  await assertFails(getDoc(doc(me(), "users", STRANGER)));
  await assertFails(getDoc(doc(env.authenticatedContext("uid-nodoc").firestore(), "users", ME))); // users 문서 자체가 없는 계정
});

// ── dogs: read ─────────────────────────────────────────────────────────
test("dogs 읽기 — 멤버만", async () => {
  await assertSucceeds(getDoc(doc(me(), "dogs", DOG)));
  await assertFails(getDoc(doc(other(), "dogs", DOG)));
  await assertFails(getDoc(doc(anon(), "dogs", DOG)));
});

// ── dogs: create ───────────────────────────────────────────────────────
test("dogs 만들기 — 나 혼자 멤버 · 6자리 코드 · 체중 0~120", async () => {
  await assertSucceeds(setDoc(doc(me(), "dogs", "new1"), newDog()));
});
test("dogs 만들기 거부 — 멤버에 남을 끼워 넣기", async () => {
  await assertFails(setDoc(doc(me(), "dogs", "new2"), newDog({ members: [ME, OTHER] })));
  await assertFails(setDoc(doc(me(), "dogs", "new3"), newDog({ members: [OTHER] })));
  await assertFails(setDoc(doc(me(), "dogs", "new4"), newDog({ members: [] })));
});
test("dogs 만들기 거부 — 초대 코드 형식", async () => {
  await assertFails(setDoc(doc(me(), "dogs", "new5"), newDog({ inviteCode: "abc123" }))); // 소문자
  await assertFails(setDoc(doc(me(), "dogs", "new6"), newDog({ inviteCode: "ABC12" }))); // 5자리
  await assertFails(setDoc(doc(me(), "dogs", "new7"), newDog({ inviteCode: 123456 }))); // 숫자형
});
test("dogs 만들기 거부 — 체중 경계", async () => {
  await assertFails(setDoc(doc(me(), "dogs", "new8"), newDog({ weightKg: 0 })));
  await assertFails(setDoc(doc(me(), "dogs", "new9"), newDog({ weightKg: 120 })));
  await assertFails(setDoc(doc(me(), "dogs", "new10"), newDog({ weightKg: "5" })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "new11"), newDog({ weightKg: 0.5 })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "new12"), newDog({ weightKg: 119.9 })));
});
test("dogs 만들기 거부 — 로그인 안 함", async () => {
  await assertFails(setDoc(doc(anon(), "dogs", "new13"), newDog({ members: [] })));
});

// ── dogs: update / delete ──────────────────────────────────────────────
test("dogs 고치기 — 멤버는 정보만, 멤버 목록·초대 코드는 못 바꾼다", async () => {
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { weightKg: 9, walkMinPerDay: 60 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [ME, OTHER] })); // 합류는 joinDog 서버 함수만
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [] }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { inviteCode: "NEW999" }));
  await assertFails(updateDoc(doc(other(), "dogs", DOG), { weightKg: 9 }));
});
test("dogs 지우기 — 멤버라도 안 된다", async () => {
  await assertFails(deleteDoc(doc(me(), "dogs", DOG)));
});

// ── records ────────────────────────────────────────────────────────────
const rec = (over = {}) => ({ by: ME, foodId: "f1", amountG: 120, at: serverTimestamp(), ...over });
test("records 읽기 — 멤버만", async () => {
  await assertSucceeds(getDoc(doc(me(), "dogs", DOG, "records", "rec-me")));
  await assertFails(getDoc(doc(other(), "dogs", DOG, "records", "rec-me")));
});
test("records 쓰기 — 「누가 줬는지」는 본인만, 양은 0 초과 5000 이하", async () => {
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), rec()));
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), rec({ amountG: 5000 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ by: OTHER })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ amountG: 0 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ amountG: 5001 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ amountG: "120" })));
  await assertFails(addDoc(collection(other(), "dogs", DOG, "records"), rec({ by: OTHER }))); // 멤버 아님
});
test("records 고치기 — 내 기록만, by 를 남으로 못 돌린다", async () => {
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG, "records", "rec-me"), { amountG: 90 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG, "records", "rec-me"), { by: OTHER }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG, "records", "rec-other"), { amountG: 90 }));
});
test("records 지우기 — 안 된다", async () => {
  await assertFails(deleteDoc(doc(me(), "dogs", DOG, "records", "rec-me")));
});

// ── foods ──────────────────────────────────────────────────────────────
const food = (over = {}) => ({ kind: "feed", productName: "사료B", nameKey: "사료b", toxic: false, createdBy: ME, createdAt: serverTimestamp(), ...over });
test("foods 읽기 — 로그인만 하면 누구나, 안 하면 못 본다", async () => {
  await assertSucceeds(getDoc(doc(other(), "foods", "food-me")));
  await assertFails(getDoc(doc(anon(), "foods", "food-me")));
});
test("foods 올리기 — 올린 사람은 나 · kind 3종 · 제품명 문자열", async () => {
  await assertSucceeds(addDoc(collection(me(), "foods"), food()));
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ kind: "treat" })));
  await assertFails(addDoc(collection(me(), "foods"), food({ createdBy: OTHER })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kind: "snack" })));
  await assertFails(addDoc(collection(me(), "foods"), food({ productName: 123 })));
});
test("foods 올리기 — 위험 표시는 사람 음식에만 붙일 수 있다", async () => {
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ kind: "human", productName: "포도", nameKey: "포도", toxic: true })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kind: "feed", toxic: true })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kind: "treat", toxic: true })));
});
test("foods 고치기·지우기 — 올린 사람만 고치고, 아무도 못 지운다", async () => {
  await assertSucceeds(updateDoc(doc(me(), "foods", "food-me"), { productName: "사료A(수정)", nameKey: "사료a수정" }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { productName: "사료C" })); // nameKey 안 맞춤
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { createdBy: OTHER }));
  await assertFails(updateDoc(doc(other(), "foods", "food-me"), { productName: "x" }));
  await assertFails(deleteDoc(doc(me(), "foods", "food-me")));
});

test("2026-10-18 점검 — 개를 만들 때도 dailyFeed 를 검사한다 (엉터리 값이면 자동 기록 전체가 멈췄다)", async () => {
  const good = { foodId: "f1", amountG: 100, times: ["morning"], morningHour: 8, eveningHour: 19, setBy: ME };
  await assertSucceeds(setDoc(doc(me(), "dogs", "df-ok"), newDog({ dailyFeed: good })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "df-none"), newDog()));
  await assertFails(setDoc(doc(me(), "dogs", "df-bad1"), newDog({ dailyFeed: { ...good, times: 5 } })));
  await assertFails(setDoc(doc(me(), "dogs", "df-bad2"), newDog({ dailyFeed: { morningHour: 8 } })));
  await assertFails(setDoc(doc(me(), "dogs", "df-bad3"), newDog({ dailyFeed: { ...good, setBy: OTHER } })));
});

test("2026-10-18 점검 — 공용 foods 는 만들 때도 고칠 때도 같은 모양·범위 검사", async () => {
  // 고치기: 열량은 1~9000 숫자만, 성분은 0~100, 모르는 칸·kind 바꿔치기·사료에 독성 표시는 거부
  await assertSucceeds(updateDoc(doc(me(), "foods", "food-me"), { kcalPerKg: 3500, crudeProtein: 26 }));
  await assertSucceeds(updateDoc(doc(me(), "foods", "food-me"), { kcalPerKg: null }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { kcalPerKg: 999999 }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { kcalPerKg: "abc" }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { crudeFat: 150 }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { kind: "snack" }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { toxic: true }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { isAdmin: true }));
  // 만들기: 모르는 칸 · 너무 긴 이름 · 범위 밖 숫자 거부
  await assertFails(addDoc(collection(me(), "foods"), food({ extra: 1 })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kcalEstimated: -5 })));
  const long = "가".repeat(101);
  await assertFails(addDoc(collection(me(), "foods"), food({ productName: long, nameKey: long })));
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ brand: "웰츠", target: "성견", crudeProtein: 26, crudeFat: 15, crudeFiber: 4.5, crudeAsh: 8, moisture: 10, kcalPerKg: null, kcalEstimated: 3463 })));
});

// ── usage ──────────────────────────────────────────────────────────────
test("usage — 본인만 읽고, 아무도 못 쓴다 (서버 함수만)", async () => {
  await assertSucceeds(getDoc(doc(me(), "usage", ME, "days", "2026-09-30")));
  await assertFails(getDoc(doc(other(), "usage", ME, "days", "2026-09-30")));
  await assertFails(setDoc(doc(me(), "usage", ME, "days", "2026-09-30"), { labelReads: 0 })); // 횟수 초기화 시도
});

test("foods nameKey — 제품명에서 소문자·영문·숫자·한글만 남긴 키와 같아야 한다 (재사용 검색용)", async () => {
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ productName: "Wealtz 독 어덜트 (2.1kg)", nameKey: "wealtz독어덜트21kg" })));
  await assertFails(addDoc(collection(me(), "foods"), food({ productName: "Wealtz 독 어덜트 (2.1kg)", nameKey: "Wealtz 독 어덜트 (2.1kg)" })));
  await assertFails(addDoc(collection(me(), "foods"), food({ productName: "사료B", nameKey: "사료c" })));
  const noKey = food(); delete noKey.nameKey;
  await assertFails(addDoc(collection(me(), "foods"), noKey));
});

// ── dailyFeed · 자동 기록 ──────────────────────────────────────────────
const dailyFeed = (over = {}) => ({ foodId: "f1", amountG: 80, times: ["morning", "evening"], morningHour: 8, eveningHour: 19, setBy: ME, ...over });
test("dailyFeed 설정 — 멤버가 본인을 setBy 로. 남의 uid·이상한 시각·빈 끼니는 거부", async () => {
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { dailyFeed: dailyFeed() }));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { dailyFeed: dailyFeed({ times: ["morning"], morningHour: 7 }) }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { dailyFeed: dailyFeed({ setBy: OTHER }) }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { dailyFeed: dailyFeed({ morningHour: 24 }) }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { dailyFeed: dailyFeed({ times: [] }) }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { dailyFeed: dailyFeed({ times: ["lunch"] }) }));
  await assertFails(updateDoc(doc(other(), "dogs", DOG), { dailyFeed: dailyFeed({ setBy: OTHER }) })); // 멤버 아님
});
test("자동 기록 — 화면에서는 auto 를 못 붙이고, 가족 누구나 취소 표시만 할 수 있다", async () => {
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), { by: ME, foodId: "f1", amountG: 80, at: serverTimestamp(), auto: true }));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "records", "auto_2026-10-05_morning"), { by: OTHER, foodId: "f1", amountG: 80, at: serverTimestamp(), auto: true });
  });
  const rec = (ctx) => doc(ctx, "dogs", DOG, "records", "auto_2026-10-05_morning");
  await assertSucceeds(updateDoc(rec(me()), { cancelled: true, cancelledBy: ME, cancelledAt: serverTimestamp() })); // 설정자가 아니어도 취소 표시 OK
  await assertFails(updateDoc(rec(me()), { cancelled: true, cancelledBy: OTHER }));   // 남 이름으로 취소 못 함
  await assertFails(updateDoc(rec(me()), { cancelled: true, cancelledBy: ME, amountG: 999 })); // 취소 외 다른 칸은 못 건드림
  await assertFails(updateDoc(rec(me()), { by: ME })); // 자동 기록을 내 기록으로 바꿔치기 못 함
});

// ── PR #3 흐름 (docs/PR3_LABEL_RECORD.md) — 찬보 화면이 보낼 그대로를 먼저 통과시켜 본다 ──────────
// 여기서 깨지면 화면이 permission-denied 를 만난다. 지시문의 저장 모양을 바꾸면 이 테스트도 같이.
const labelFood = (productName, over = {}) => ({
  kind: "feed", productName, nameKey: foodNameKey(productName), brand: "샘플", target: "성견",
  crudeProtein: 21.5, crudeFat: 13, crudeFiber: 3, crudeAsh: 5.5, moisture: 10,
  kcalPerKg: null, kcalEstimated: 3503, toxic: false, createdBy: ME, createdAt: serverTimestamp(), ...over,
});
const humanFood = (name) => ({
  kind: "human", productName: name, nameKey: foodNameKey(name), kcalPerKg: null,
  toxic: findToxic(name)?.level === "toxic", createdBy: ME, createdAt: serverTimestamp(),
});

test("PR3 성분표 저장 — 확인 폼 그대로 · 열량을 몰라도 저장된다", async () => {
  await assertSucceeds(addDoc(collection(me(), "foods"), labelFood("샘플 사료 어덜트")));
  // 봉투에 열량이 적힌 제품: kcalEstimated 없이, 브랜드·대상도 빈 채로
  const printed = labelFood("샘플 캔", { kcalPerKg: 850 });
  delete printed.kcalEstimated; delete printed.brand; delete printed.target;
  await assertSucceeds(addDoc(collection(me(), "foods"), printed));
  // 성분이 모자라 추정도 못 하는 제품: kcalPerKg null · kcalEstimated 없음
  const unknown = labelFood("성분 모자란 간식", { kind: "treat" });
  delete unknown.kcalEstimated; delete unknown.crudeAsh; delete unknown.moisture;
  await assertSucceeds(addDoc(collection(me(), "foods"), unknown));
});

test("PR3 nameKey — 실제 제품명들에서 화면 함수(foodNameKey)와 규칙(foodKey)이 같은 키를 낸다", async () => {
  const names = [
    "ZEAL 강아지 에어드라이사료 치킨&연어", "로얄캐닌 독 엑스스몰 에이징 12+ 1.5KG", "시저 캔- 14세 이상 쇠고기, 현미와 야채",
    "펫큐리안 고 사료 go 솔루션 LID 칠면조", "NOW 나우 프레쉬 올브리드 어덜트 3lb", "(리뉴얼) 인섹트도그 하이포알러지 미니",
    "Hill's Science Diet® Adult 1-6", "잘먹잘싸 그레인프리 눈물/피부/모질", "네츄럴코어 어드밴티지 덕 앤 치킨 (2kg)", "무설탕 껌",
  ];
  for (const n of names) await assertSucceeds(addDoc(collection(me(), "foods"), labelFood(n)));
});

test("PR3 사람 음식 — 독성만 toxic:true, 주의·목록 밖은 false 로 저장된다", async () => {
  const grape = humanFood("포도"), bone = humanFood("닭뼈"), plain = humanFood("삶은 고구마");
  if (grape.toxic !== true || bone.toxic !== false || plain.toxic !== false) throw new Error("findToxic 매핑이 지시문과 다르다");
  await assertSucceeds(addDoc(collection(me(), "foods"), grape));
  await assertSucceeds(addDoc(collection(me(), "foods"), bone));
  await assertSucceeds(addDoc(collection(me(), "foods"), plain));
  await assertFails(addDoc(collection(me(), "foods"), { ...humanFood("포도"), kind: "treat" })); // 간식으로 올리면서 위험 표시 — 거부
});

test("PR3 제품 찾기 — 앞부분 검색 · 같은 이름 찾기 · 로그인 안 하면 못 찾는다", async () => {
  await assertSucceeds(addDoc(collection(me(), "foods"), labelFood("샘플 사료 어덜트")));
  await assertSucceeds(addDoc(collection(me(), "foods"), humanFood("포도")));
  const r = foodKeyRange("샘플");
  const found = await assertSucceeds(getDocs(query(collection(other(), "foods"), where("nameKey", ">=", r.lo), where("nameKey", "<=", r.hi), limit(10))));
  if (found.size !== 1) throw new Error(`앞부분 검색 결과 ${found.size}개 (1개여야 함)`);
  const same = await assertSucceeds(getDocs(query(collection(other(), "foods"), where("nameKey", "==", foodNameKey("포도")))));
  if (same.size !== 1 || same.docs[0].data().kind !== "human") throw new Error("사람 음식 재사용 검색이 안 된다");
  await assertFails(getDocs(query(collection(anon(), "foods"), where("nameKey", "==", "포도"))));
});

test("PR3 기록 — 저장 시각만 쓰고, 가족이 넣은 기록도 「오늘」 쿼리에 같이 나온다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] }); // 합류는 원래 joinDog 가 한다
  });
  const food1 = await assertSucceeds(addDoc(collection(me(), "foods"), humanFood("포도")));
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), { by: ME, foodId: food1.id, amountG: 20, at: serverTimestamp() }));
  await assertSucceeds(addDoc(collection(family(), "dogs", DOG, "records"), { by: FAMILY, foodId: "food-me", amountG: 45, at: serverTimestamp() }));
  await assertFails(addDoc(collection(family(), "dogs", DOG, "records"), { by: ME, foodId: "food-me", amountG: 45, at: serverTimestamp() })); // 가족이 내 이름으로
  const today = await assertSucceeds(getDocs(query(collection(me(), "dogs", DOG, "records"), where("at", ">=", new Date(Date.now() - 86400000)), orderBy("at", "desc"))));
  if (today.size !== 4) throw new Error(`오늘 기록 ${today.size}개 (심어둔 2 + 방금 2 = 4여야 함)`);
  await assertFails(getDocs(query(collection(stranger(), "dogs", DOG, "records"), where("at", ">=", new Date(0)))));
});

// ── feedback (2026-10-10) — 「불편한 점 알려주기」. 쓰기만 되고 아무도 못 읽는다 (진기가 콘솔에서 본다) ──
const fb = (over = {}) => ({ by: ME, text: "기록 추가에서 g 을 몰라서 못 넣었어요", path: "/records/new", createdAt: serverTimestamp(), ...over });
test("feedback — 로그인한 본인만 쓸 수 있고, 아무도 읽거나 고치지 못한다", async () => {
  const ref = await assertSucceeds(addDoc(collection(me(), "feedback"), fb()));
  await assertFails(getDoc(doc(me(), "feedback", ref.id)));          // 쓴 사람도 못 읽는다
  await assertFails(getDocs(collection(me(), "feedback")));
  await assertFails(updateDoc(doc(me(), "feedback", ref.id), { text: "고침" }));
  await assertFails(deleteDoc(doc(me(), "feedback", ref.id)));
  await assertFails(addDoc(collection(anon(), "feedback"), fb()));   // 로그인 안 함
  await assertFails(addDoc(collection(me(), "feedback"), fb({ by: OTHER }))); // 남 이름으로
});
test("feedback — 빈 글 · 공백만 · 1001자 · 긴 주소 · 다른 칸은 거부", async () => {
  await assertFails(addDoc(collection(me(), "feedback"), fb({ text: "" })));
  await assertFails(addDoc(collection(me(), "feedback"), fb({ text: "   " })));
  await assertFails(addDoc(collection(me(), "feedback"), fb({ text: "가".repeat(1001) })));
  await assertSucceeds(addDoc(collection(me(), "feedback"), fb({ text: "가".repeat(1000) })));
  await assertFails(addDoc(collection(me(), "feedback"), fb({ text: 123 })));
  await assertFails(addDoc(collection(me(), "feedback"), fb({ path: "/".padEnd(201, "a") })));
  await assertFails(addDoc(collection(me(), "feedback"), fb({ admin: true })));
});
test("feedback — createdAt 은 서버 시간만: 없거나 · 문자열이거나 · 클라이언트가 고른 시간은 거부", async () => {
  const { createdAt, ...noTime } = fb();
  await assertFails(addDoc(collection(me(), "feedback"), noTime));
  await assertFails(addDoc(collection(me(), "feedback"), fb({ createdAt: "x" })));
  await assertFails(addDoc(collection(me(), "feedback"), fb({ createdAt: new Date(0) })));
  await assertSucceeds(addDoc(collection(me(), "feedback"), fb()));
});

// ── 2026-10-27 기능 2차 D — 간식 「개」 단위 ─────────────────────────────
test("D foods.gramsPerPiece — 0.1~500 숫자만, 고치기는 등록한 사람만", async () => {
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ kind: "treat", gramsPerPiece: 5 })));
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ kind: "treat", gramsPerPiece: 0.1 })));
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ kind: "treat", gramsPerPiece: 500 })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kind: "treat", gramsPerPiece: 0.05 })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kind: "treat", gramsPerPiece: 501 })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kind: "treat", gramsPerPiece: "5" })));
  await assertFails(addDoc(collection(me(), "foods"), food({ kind: "treat", gramsPerPiece: 0 })));
  await assertSucceeds(updateDoc(doc(me(), "foods", "food-me"), { gramsPerPiece: 4.5 }));
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { gramsPerPiece: 600 }));
  await assertFails(updateDoc(doc(other(), "foods", "food-me"), { gramsPerPiece: 4.5 })); // 남이 등록한 제품
});
test("D records.pieces — 만들 때 0 초과 100 이하 숫자만", async () => {
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), rec({ amountG: 15, pieces: 3 })));
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), rec({ amountG: 50, pieces: 100 })));
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), rec({ amountG: 2.5, pieces: 0.5 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ pieces: 0 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ pieces: -1 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ pieces: 101 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ pieces: "3" })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "records"), rec({ pieces: null })));
});
test("records 고치기 — 양·개수 범위는 만들 때와 같다", async () => {
  const mine = doc(me(), "dogs", DOG, "records", "rec-me");
  await assertSucceeds(updateDoc(mine, { amountG: 15, pieces: 3 }));
  await assertSucceeds(updateDoc(mine, { cancelled: true, cancelledBy: ME })); // 취소 표시는 그대로 된다
  await assertFails(updateDoc(mine, { pieces: 101 }));
  await assertFails(updateDoc(mine, { pieces: 0 }));
  await assertFails(updateDoc(mine, { amountG: 0 }));
  await assertFails(updateDoc(mine, { amountG: 5001 }));
});

test("2026-10-27 점검 — 남이 켠 자동 급여가 있어도 가족은 체중·정보를 고칠 수 있다 (dailyFeed 는 바꿀 때만 본인)", async () => {
  const feed = { foodId: "f1", amountG: 80, times: ["morning"], morningHour: 8, eveningHour: 19, setBy: ME };
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY], dailyFeed: feed });
  });
  const dogAs = (db) => doc(db, "dogs", DOG);
  // 체중 기록 + 개 체중을 한 번에 (WeightPage 와 같은 batch)
  const fdb = family(); // batch 안의 문서는 같은 인스턴스여야 한다 (family() 는 부를 때마다 새로 만든다)
  const b = writeBatch(fdb);
  b.set(doc(collection(fdb, "dogs", DOG, "weights")), { kg: 9.2, at: serverTimestamp(), by: FAMILY });
  b.update(dogAs(fdb), { weightKg: 9.2 });
  await assertSucceeds(b.commit());
  await assertSucceeds(updateDoc(dogAs(family()), { name: "보리2" }));
  // 가족이 dailyFeed 를 바꾸면 setBy 는 본인이어야 한다
  await assertFails(updateDoc(dogAs(family()), { dailyFeed: { ...feed, amountG: 90 } }));
  await assertSucceeds(updateDoc(dogAs(family()), { dailyFeed: { ...feed, amountG: 90, setBy: FAMILY } }));
  await assertFails(updateDoc(dogAs(family()), { dailyFeed: { ...feed, amountG: 0, setBy: FAMILY } }));
});
test("2026-10-27 점검 — 개 체중 고치기도 0 초과 120 미만 숫자만", async () => {
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { weightKg: 8.5 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { weightKg: 0 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { weightKg: 120 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { weightKg: "9" }));
});

// ── 2026-10-27 기능 2차 C — 체중 기록 dogs/{dogId}/weights ─────────────────
const weight = (over = {}) => ({ kg: 8.4, at: serverTimestamp(), by: ME, ...over });
test("C weights 만들기 — 멤버 · 본인 · 0<kg<120 · 서버 시간 · 키 셋만", async () => {
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "weights"), weight()));
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ kg: 0.5 })));
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ kg: 119.9 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ by: OTHER })));      // 남 이름으로
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ kg: 0 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ kg: 120 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ kg: -3 })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ kg: "8" })));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ at: new Date(0) }))); // 지난 시각을 고를 수 없다
  const { at, ...noTime } = weight();
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), noTime));
  const { kg, ...noKg } = weight();
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), noKg));
  await assertFails(addDoc(collection(me(), "dogs", DOG, "weights"), weight({ note: "살쪘다" })));  // 다른 칸
  await assertFails(addDoc(collection(other(), "dogs", DOG, "weights"), weight({ by: OTHER })));   // 멤버 아님
  await assertFails(addDoc(collection(anon(), "dogs", DOG, "weights"), weight()));
});
test("C weights 읽기는 멤버만, 고치기·지우기는 아무도 못 한다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "w1"), { kg: 8, at: new Date(), by: ME });
  });
  await assertSucceeds(getDoc(doc(me(), "dogs", DOG, "weights", "w1")));
  await assertSucceeds(getDocs(query(collection(me(), "dogs", DOG, "weights"), orderBy("at", "desc"), limit(100))));
  await assertFails(getDoc(doc(other(), "dogs", DOG, "weights", "w1")));
  await assertFails(getDocs(collection(stranger(), "dogs", DOG, "weights")));
  await assertFails(updateDoc(doc(me(), "dogs", DOG, "weights", "w1"), { kg: 9 }));
  await assertFails(deleteDoc(doc(me(), "dogs", DOG, "weights", "w1")));
});
test("C 체중을 남기면서 개의 weightKg 도 같이 바꾼다 (한 번에)", async () => {
  const db = me();
  const batch = writeBatch(db);
  batch.set(doc(collection(db, "dogs", DOG, "weights")), weight({ kg: 9.2 }));
  batch.update(doc(db, "dogs", DOG), { weightKg: 9.2 });
  await assertSucceeds(batch.commit());
  const odb = other();
  const bad = writeBatch(odb);
  bad.set(doc(collection(odb, "dogs", DOG, "weights")), weight({ by: OTHER, kg: 9.2 }));
  bad.update(doc(odb, "dogs", DOG), { weightKg: 9.2 });
  await assertFails(bad.commit());
});

// ── 2026-10-28 기능 3차 4 — 성별 dogs.sex ───────────────────────────────
test("성별 — 만들 때·고칠 때 male/female 만, 없어도 된다, 지울 수 있다", async () => {
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-sex1"), newDog({ sex: "male" })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-sex2"), newDog({ sex: "female" })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-sex3"), newDog()));
  await assertFails(setDoc(doc(me(), "dogs", "dog-sex4"), newDog({ sex: "수컷" })));
  await assertFails(setDoc(doc(me(), "dogs", "dog-sex5"), newDog({ sex: null })));
  await assertFails(setDoc(doc(me(), "dogs", "dog-sex6"), newDog({ sex: true })));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { sex: "female" }));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { sex: "male" }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { sex: "unknown" }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { sex: "" }));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { sex: deleteField() }));
  await assertFails(updateDoc(doc(other(), "dogs", DOG), { sex: "male" })); // 멤버 아님
});

// ── 2026-10-28 기능 3차 3 — 산책 기록 dogs/{dogId}/walks ─────────────────
const walk = (over = {}) => ({ minutes: 30, at: serverTimestamp(), by: ME, ...over });
test("walks 만들기 — 멤버 · 본인 · 0<분≤600 · 서버 시간 · 키 셋만", async () => {
  const col = (db) => collection(db, "dogs", DOG, "walks");
  await assertSucceeds(addDoc(col(me()), walk()));
  await assertSucceeds(addDoc(col(me()), walk({ minutes: 0.5 })));
  await assertSucceeds(addDoc(col(me()), walk({ minutes: 600 })));
  await assertFails(addDoc(col(me()), walk({ minutes: 0 })));
  await assertFails(addDoc(col(me()), walk({ minutes: 601 })));
  await assertFails(addDoc(col(me()), walk({ minutes: -10 })));
  await assertFails(addDoc(col(me()), walk({ minutes: "30" })));
  await assertFails(addDoc(col(me()), walk({ by: OTHER })));          // 남 이름으로
  await assertFails(addDoc(col(me()), walk({ at: new Date(0) })));    // 지난 시각을 고를 수 없다
  const { at, ...noTime } = walk();
  await assertFails(addDoc(col(me()), noTime));
  const { minutes, ...noMin } = walk();
  await assertFails(addDoc(col(me()), noMin));
  await assertFails(addDoc(col(me()), walk({ note: "많이 걸었다" }))); // 다른 칸
  await assertFails(addDoc(col(other()), walk({ by: OTHER })));       // 멤버 아님
  await assertFails(addDoc(col(anon()), walk()));
});
test("walks 읽기는 멤버만(가족 포함), 고치기·지우기는 아무도 못 한다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "walks", "w1"), { minutes: 20, at: new Date(), by: ME });
  });
  await assertSucceeds(getDoc(doc(me(), "dogs", DOG, "walks", "w1")));
  await assertSucceeds(getDocs(query(collection(family(), "dogs", DOG, "walks"), where("at", ">=", new Date(Date.now() - 7 * 864e5)), orderBy("at", "desc"))));
  await assertSucceeds(addDoc(collection(family(), "dogs", DOG, "walks"), walk({ by: FAMILY })));
  await assertFails(getDoc(doc(other(), "dogs", DOG, "walks", "w1")));
  await assertFails(getDocs(collection(stranger(), "dogs", DOG, "walks")));
  await assertFails(updateDoc(doc(me(), "dogs", DOG, "walks", "w1"), { minutes: 40 }));
  await assertFails(deleteDoc(doc(me(), "dogs", DOG, "walks", "w1")));
});

// ── 2026-10-28 기능 3차 2 — 가족 알림 토큰 users/{uid}/pushTokens/{token} ─────
const TOKEN = "fcm-token_abc:123-XYZ";
const pushToken = (over = {}) => ({ createdAt: serverTimestamp(), ua: "Mozilla/5.0 test", ...over });
test("pushTokens — 본인만 만들고 읽고 지운다, 가족·남·로그인 안 함은 못 한다", async () => {
  await assertSucceeds(setDoc(doc(me(), "users", ME, "pushTokens", TOKEN), pushToken()));
  await assertSucceeds(setDoc(doc(me(), "users", ME, "pushTokens", TOKEN), pushToken())); // 같은 기기에서 다시 켜기
  await assertSucceeds(getDoc(doc(me(), "users", ME, "pushTokens", TOKEN)));
  await assertSucceeds(getDocs(collection(me(), "users", ME, "pushTokens")));
  await assertFails(getDoc(doc(family(), "users", ME, "pushTokens", TOKEN)));   // 가족이라도 못 읽는다
  await assertFails(getDocs(collection(family(), "users", ME, "pushTokens")));
  await assertFails(setDoc(doc(family(), "users", ME, "pushTokens", "t2"), pushToken())); // 남의 기기 끼워 넣기
  await assertFails(deleteDoc(doc(family(), "users", ME, "pushTokens", TOKEN)));
  await assertFails(getDoc(doc(anon(), "users", ME, "pushTokens", TOKEN)));
  await assertSucceeds(deleteDoc(doc(me(), "users", ME, "pushTokens", TOKEN))); // 알림 끄기
});
test("pushTokens — 칸은 createdAt(서버 시간)·ua(300자 이하)만", async () => {
  const ref = () => doc(me(), "users", ME, "pushTokens", TOKEN);
  await assertFails(setDoc(ref(), pushToken({ createdAt: new Date(0) })));
  await assertFails(setDoc(ref(), pushToken({ ua: 3 })));
  await assertFails(setDoc(ref(), pushToken({ ua: "x".repeat(301) })));
  await assertFails(setDoc(ref(), pushToken({ dogs: ["dog1"] })));
  const { ua, ...noUa } = pushToken();
  await assertFails(setDoc(ref(), noUa));
  await assertFails(setDoc(doc(me(), "users", ME, "pushTokens", "t".repeat(401)), pushToken()));
});

// ── 2026-10-28 기능 3차 5 — 제품 미리 등록 (공식 표기) ─────────────────────
const officialFood = (over = {}) => ({
  kind: "feed", productName: "공식 사료", nameKey: "공식사료", crudeProtein: 26, kcalPerKg: 3700, toxic: false,
  createdBy: "official", createdAt: serverTimestamp(), sourceUrl: "https://example.com/p", sourceCheckedAt: "2026-10-28", prescription: false, ...over,
});
test("공식 제품 — 사용자는 createdBy official 로 못 만들고, sourceUrl·sourceCheckedAt·prescription 칸도 못 쓴다", async () => {
  await assertFails(setDoc(doc(me(), "foods", "official_x"), officialFood()));
  const { sourceUrl, sourceCheckedAt, prescription, ...plain } = officialFood();
  await assertFails(setDoc(doc(me(), "foods", "f-x1"), { ...plain, createdBy: "official" }));
  await assertSucceeds(setDoc(doc(me(), "foods", "f-x2"), { ...plain, createdBy: ME })); // 같은 모양을 내 이름으로는 된다
  await assertFails(setDoc(doc(me(), "foods", "f-x3"), { ...plain, createdBy: ME, sourceUrl: "https://example.com" }));
  await assertFails(setDoc(doc(me(), "foods", "f-x4"), { ...plain, createdBy: ME, sourceCheckedAt: "2026-10-28" }));
  await assertFails(setDoc(doc(me(), "foods", "f-x5"), { ...plain, createdBy: ME, prescription: true }));
  // uid 가 하필 "official" 인 계정이 생겨도 못 만든다
  const off = env.authenticatedContext("official").firestore();
  await assertFails(setDoc(doc(off, "foods", "f-x6"), { ...plain, createdBy: "official" }));
});
test("공식 제품 — 로그인하면 누구나 읽지만 아무도 고치거나 지울 수 없다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "foods", "official_공식사료"), officialFood());
  });
  await assertSucceeds(getDoc(doc(me(), "foods", "official_공식사료")));
  await assertSucceeds(getDoc(doc(other(), "foods", "official_공식사료")));
  await assertFails(getDoc(doc(anon(), "foods", "official_공식사료")));
  await assertFails(updateDoc(doc(me(), "foods", "official_공식사료"), { crudeProtein: 30 }));
  await assertFails(updateDoc(doc(me(), "foods", "official_공식사료"), { createdBy: ME }));
  await assertFails(deleteDoc(doc(me(), "foods", "official_공식사료")));
  const off = env.authenticatedContext("official").firestore();
  await assertFails(updateDoc(doc(off, "foods", "official_공식사료"), { crudeProtein: 30 }));
  // 공식 제품으로 기록하는 건 된다 (기록은 foodId 만 본다)
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), { by: ME, foodId: "official_공식사료", amountG: 80, at: serverTimestamp() }));
});

// ── 2026-10-30 기능 4차 C — 예상 성체 체중 dogs.expectedAdultKg ─────────────────
test("expectedAdultKg — 만들 때·고칠 때 0.5~100 숫자만, 없어도 된다, 지울 수 있다", async () => {
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-ea1"), newDog({ expectedAdultKg: 10 })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-ea2"), newDog({ expectedAdultKg: 0.5 })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-ea3"), newDog({ expectedAdultKg: 100 })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-ea4"), newDog()));
  await assertFails(setDoc(doc(me(), "dogs", "dog-ea5"), newDog({ expectedAdultKg: 0.4 })));
  await assertFails(setDoc(doc(me(), "dogs", "dog-ea6"), newDog({ expectedAdultKg: 100.1 })));
  await assertFails(setDoc(doc(me(), "dogs", "dog-ea7"), newDog({ expectedAdultKg: "10" })));
  await assertFails(setDoc(doc(me(), "dogs", "dog-ea8"), newDog({ expectedAdultKg: null })));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { expectedAdultKg: 4.5 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { expectedAdultKg: 0 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { expectedAdultKg: 101 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { expectedAdultKg: true }));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { expectedAdultKg: deleteField() }));
  await assertFails(updateDoc(doc(other(), "dogs", DOG), { expectedAdultKg: 5 })); // 멤버 아님
});

// ── 2026-10-30 기능 4차 D — 사람 음식 품목 records.humanFoodId ───────────────────
test("humanFoodId — 있으면 문자열 60자 이하, 만들 때·고칠 때 같이", async () => {
  const col = collection(me(), "dogs", DOG, "records");
  await assertSucceeds(addDoc(col, rec({ humanFoodId: "apple" })));
  await assertSucceeds(addDoc(col, rec({ humanFoodId: "x".repeat(60) })));
  await assertSucceeds(addDoc(col, rec()));
  await assertFails(addDoc(col, rec({ humanFoodId: "x".repeat(61) })));
  await assertFails(addDoc(col, rec({ humanFoodId: 3 })));
  await assertFails(addDoc(col, rec({ humanFoodId: null })));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG, "records", "rec-me"), { humanFoodId: "egg-boiled" }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG, "records", "rec-me"), { humanFoodId: ["a"] }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG, "records", "rec-me"), { humanFoodId: "y".repeat(61) }));
});
