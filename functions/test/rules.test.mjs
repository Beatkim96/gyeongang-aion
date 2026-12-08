// Firestore 규칙 검증 — 에뮬레이터 위에서 「누가 뭘 못 하는지」를 확인한다.
// 실행: npm run test:rules  (Java 필요 · firebase emulators:exec 가 에뮬레이터를 띄웠다 내린다)
// 원칙: 허용 케이스 하나마다 그걸 깨는 거부 케이스를 같이 둔다 — 규칙은 「막는 것」이 본업이라서.
import { test as nodeTest, before as nodeBefore, after as nodeAfter, beforeEach as nodeBeforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, deleteField, collection, addDoc, serverTimestamp, query, where, orderBy, limit, writeBatch, arrayUnion, arrayRemove } from "firebase/firestore";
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
  members: [ME], createdAt: serverTimestamp(), ...over, // 초대 코드는 없다 — 서버만 (2026-11-29 L3)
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
test("dogs 만들기 — 나 혼자 멤버 · 체중 0~120", async () => {
  await assertSucceeds(setDoc(doc(me(), "dogs", "new1"), newDog()));
});
test("dogs 만들기 거부 — 멤버에 남을 끼워 넣기", async () => {
  await assertFails(setDoc(doc(me(), "dogs", "new2"), newDog({ members: [ME, OTHER] })));
  await assertFails(setDoc(doc(me(), "dogs", "new3"), newDog({ members: [OTHER] })));
  await assertFails(setDoc(doc(me(), "dogs", "new4"), newDog({ members: [] })));
});
test("dogs 만들기 거부 — 초대 코드는 화면이 못 넣는다 (2026-11-29 L3, 점검 b19 재현: 남의 코드로 개를 만들어 합류를 막던 길)", async () => {
  await assertFails(setDoc(doc(me(), "dogs", "new5"), newDog({ inviteCode: "ABC123" }))); // 이미 있는 개의 코드
  await assertFails(setDoc(doc(me(), "dogs", "new6"), newDog({ inviteCode: "ZZ9999" }))); // 형식이 맞아도
  await assertFails(setDoc(doc(me(), "dogs", "new7"), newDog({ inviteCode: 123456 })));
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
  // 11/26 진기 결정: 혼자인 관리자(members[0])는 화면에서 못 빠진다 — 서버 deleteDog 이 완전 삭제한다
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [] }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { inviteCode: "NEW999" }));
  await assertFails(updateDoc(doc(other(), "dogs", DOG), { weightKg: 9 }));
});
test("2026-11-26 점검 B1 — 가족 내보내기·코드 바꾸기는 서버만 (처음 등록한 사람도 화면에서는 못 한다)", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] });
  });
  // 처음 등록한 나(members[0])라도 가족을 직접 빼거나 코드를 바꾸지 못한다 — removeFamily · resetInviteCode 서버 함수가 한다
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [ME] }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { inviteCode: "NEW999" }));
  // 내보낸 사람의 users.dogs 는 남의 문서라 내가 못 고친다 — 그래서 서버 함수가 필요하다
  await assertFails(updateDoc(doc(me(), "users", FAMILY), { dogs: ["dog-else"] }));
  // 가족도 나를 빼지 못한다. 자기 자신만 빠질 수 있다 (11/19 「내 목록에서 빼기」)
  await assertFails(updateDoc(doc(family(), "dogs", DOG), { members: [FAMILY] }));
  // 관리자 넘기기도 서버만 (순서 바꾸기)
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [FAMILY, ME] }));
  // 11/26 진기 결정: 가족이 있는 관리자는 먼저 넘겨야 한다 — 「내 목록에서 빼기」 거부
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [FAMILY] }));
  // 2026-11-29 점검 B4: 가족의 「내 목록에서 빼기」도 이제 서버 leaveDog 만 — 화면에서 빠지면 자동 급여 주인·기록 알림이 정리되지 않았다
  await assertFails(updateDoc(doc(family(), "dogs", DOG), { members: [ME] }));
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [FAMILY, ME] });
  });
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [FAMILY] }));
  await assertFails(deleteDoc(doc(family(), "dogs", DOG))); // 혼자 남아도 화면에서 지우기는 안 된다 (서버 deleteDog)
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
test("records 지우기 — 내가 직접 남긴 것만 (11/19), 남의 기록은 안 된다", async () => {
  await assertFails(deleteDoc(doc(me(), "dogs", DOG, "records", "rec-other")));
  await assertSucceeds(deleteDoc(doc(me(), "dogs", DOG, "records", "rec-me")));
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

test("2026-11-25 낱말 검색 nameTokens — 없어도 되고, 있으면 목록 200개 이하", async () => {
  await assertSucceeds(addDoc(collection(me(), "foods"), food()));
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ nameTokens: ["사료", "사료b"] })));
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ nameTokens: [] })));
  await assertSucceeds(updateDoc(doc(me(), "foods", "food-me"), { nameTokens: ["사료", "사료a"] })); // 옛 문서에 나중에 붙이기
  await assertFails(addDoc(collection(me(), "foods"), food({ nameTokens: "사료" })));
  await assertFails(addDoc(collection(me(), "foods"), food({ nameTokens: [123] })));
  await assertFails(addDoc(collection(me(), "foods"), food({ nameTokens: ["가".repeat(13)] })));
  await assertFails(addDoc(collection(me(), "foods"), food({ nameTokens: Array.from({ length: 201 }, (_, i) => "t" + i) })));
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
  // 2026-11-29 L1: 직접 남긴 기록의 취소 표시는 이제 안 된다 (화면은 11/19 부터 「잘못 기록했어요」= 지우기). 취소 위장 막음
  await assertFails(updateDoc(mine, { cancelled: true, cancelledBy: ME }));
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
test("C weights 읽기는 멤버만", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "w1"), { kg: 8, at: new Date(), by: ME });
  });
  await assertSucceeds(getDoc(doc(me(), "dogs", DOG, "weights", "w1")));
  await assertSucceeds(getDocs(query(collection(me(), "dogs", DOG, "weights"), orderBy("at", "desc"), limit(100))));
  await assertFails(getDoc(doc(other(), "dogs", DOG, "weights", "w1")));
  await assertFails(getDocs(collection(stranger(), "dogs", DOG, "weights")));
});
// 2026-11-25 — 남긴 본인만 고치고 지운다. 고칠 땐 kg 만, 범위는 만들 때와 같다
test("weights 고치기 — 남긴 본인만, kg 만 · 0<kg<120, at·by·다른 칸은 못 바꾼다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "w1"), { kg: 8, at: new Date(), by: ME });
  });
  const mine = (db) => doc(db, "dogs", DOG, "weights", "w1");
  await assertSucceeds(updateDoc(mine(me()), { kg: 8.3 }));
  await assertSucceeds(updateDoc(mine(me()), { kg: 119.9 }));
  await assertFails(updateDoc(mine(family()), { kg: 9 }));                 // 같은 개를 키우는 가족이라도 남의 기록
  await assertFails(updateDoc(mine(other()), { kg: 9 }));                  // 멤버 아님
  await assertFails(updateDoc(mine(me()), { kg: 0 }));
  await assertFails(updateDoc(mine(me()), { kg: 120 }));
  await assertFails(updateDoc(mine(me()), { kg: "9" }));
  await assertFails(updateDoc(mine(me()), { by: FAMILY }));                // 남긴 사람을 못 바꾼다
  await assertFails(updateDoc(mine(me()), { kg: 9, at: new Date(0) }));   // 시각을 못 바꾼다
  await assertFails(updateDoc(mine(me()), { kg: 9, at: serverTimestamp() }));
  await assertFails(updateDoc(mine(me()), { kg: 9, note: "살쪘다" }));    // 다른 칸
  await assertFails(updateDoc(mine(me()), { kg: deleteField() }));
});
test("weights 지우기 — 남긴 본인이 아직 멤버일 때만", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "w1"), { kg: 8, at: new Date(), by: ME });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "w2"), { kg: 8, at: new Date(), by: OTHER });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "w3"), { kg: 8, at: new Date(), by: FAMILY });
  });
  await assertFails(deleteDoc(doc(family(), "dogs", DOG, "weights", "w1")));  // 가족이라도 남의 기록
  await assertFails(deleteDoc(doc(other(), "dogs", DOG, "weights", "w2")));   // 내가 남겼어도 멤버가 아니면
  await assertFails(deleteDoc(doc(anon(), "dogs", DOG, "weights", "w1")));
  await assertSucceeds(deleteDoc(doc(me(), "dogs", DOG, "weights", "w1")));
  await assertSucceeds(deleteDoc(doc(family(), "dogs", DOG, "weights", "w3")));
});
test("weights 최근 기록 고치기·지우기 — 개의 weightKg 도 한 번에 (WeightPage 와 같은 batch)", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "old"), { kg: 7.5, at: new Date(Date.now() - 864e5), by: ME });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "weights", "new"), { kg: 8, at: new Date(), by: ME });
  });
  const db = me();
  const edit = writeBatch(db);
  edit.update(doc(db, "dogs", DOG, "weights", "new"), { kg: 8.2 });
  edit.update(doc(db, "dogs", DOG), { weightKg: 8.2 });
  await assertSucceeds(edit.commit());
  const del = writeBatch(db);
  del.delete(doc(db, "dogs", DOG, "weights", "new"));
  del.update(doc(db, "dogs", DOG), { weightKg: 7.5 });
  await assertSucceeds(del.commit());
  // 가족이 내 기록을 지우려 하면 개 체중 바꾸기까지 통째로 거부
  const fdb = family();
  const bad = writeBatch(fdb);
  bad.delete(doc(fdb, "dogs", DOG, "weights", "old"));
  bad.update(doc(fdb, "dogs", DOG), { weightKg: 9 });
  await assertFails(bad.commit());
  let dogNow;
  await env.withSecurityRulesDisabled(async (ctx) => { dogNow = (await getDoc(doc(ctx.firestore(), "dogs", DOG))).data(); });
  if (dogNow.weightKg !== 7.5) throw new Error(`weightKg 가 ${dogNow.weightKg} — 거부된 batch 가 반쯤 들어갔다`);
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
test("walks 읽기는 멤버만(가족 포함), 고치기·지우기는 남긴 본인만", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "walks", "w1"), { minutes: 20, at: new Date(), by: ME });
  });
  await assertSucceeds(getDoc(doc(me(), "dogs", DOG, "walks", "w1")));
  await assertSucceeds(getDocs(query(collection(family(), "dogs", DOG, "walks"), where("at", ">=", new Date(Date.now() - 7 * 864e5)), orderBy("at", "desc"))));
  await assertSucceeds(addDoc(collection(family(), "dogs", DOG, "walks"), walk({ by: FAMILY })));
  await assertFails(getDoc(doc(other(), "dogs", DOG, "walks", "w1")));
  await assertFails(getDocs(collection(stranger(), "dogs", DOG, "walks")));
  await assertFails(updateDoc(doc(family(), "dogs", DOG, "walks", "w1"), { minutes: 40 })); // 가족이라도 남의 기록
  await assertFails(deleteDoc(doc(family(), "dogs", DOG, "walks", "w1")));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG, "walks", "w1"), { minutes: 40 }));
  await assertSucceeds(deleteDoc(doc(me(), "dogs", DOG, "walks", "w1")));
});
// 2026-11-25 — 고칠 땐 minutes 만, 범위는 만들 때와 같다 · 지우기는 아직 멤버인 본인만
test("walks 고치기 — 남긴 본인만, minutes 만 · 0<분≤600, at·by·다른 칸은 못 바꾼다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "walks", "w1"), { minutes: 20, at: new Date(), by: ME });
  });
  const mine = (db) => doc(db, "dogs", DOG, "walks", "w1");
  await assertSucceeds(updateDoc(mine(me()), { minutes: 0.5 }));
  await assertSucceeds(updateDoc(mine(me()), { minutes: 600 }));
  await assertFails(updateDoc(mine(other()), { minutes: 30 }));              // 멤버 아님
  await assertFails(updateDoc(mine(me()), { minutes: 0 }));
  await assertFails(updateDoc(mine(me()), { minutes: 601 }));
  await assertFails(updateDoc(mine(me()), { minutes: -10 }));
  await assertFails(updateDoc(mine(me()), { minutes: "30" }));
  await assertFails(updateDoc(mine(me()), { by: OTHER }));                   // 남긴 사람을 못 바꾼다
  await assertFails(updateDoc(mine(me()), { minutes: 30, at: new Date(0) })); // 시각을 못 바꾼다
  await assertFails(updateDoc(mine(me()), { minutes: 30, note: "많이 걸었다" })); // 다른 칸
});
test("walks 지우기 — 멤버에서 빠진 뒤엔 내 기록도 못 지운다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "walks", "w2"), { minutes: 20, at: new Date(), by: OTHER });
  });
  await assertFails(deleteDoc(doc(other(), "dogs", DOG, "walks", "w2")));
  await assertFails(deleteDoc(doc(anon(), "dogs", DOG, "walks", "w2")));
});

// ── 2026-11-25 예방접종 기록 dogs/{dogId}/vaccines ─────────────────────────
const vac = (over = {}) => ({ vaccineId: "dhpp", at: "2026-11-20", by: ME, createdAt: serverTimestamp(), ...over });
test("vaccines 만들기 — 멤버 · 본인 · 고정 백신 id · YYYY-MM-DD · 메모 100자 · 서버 시간 · 키 여섯만", async () => {
  const col = (db) => collection(db, "dogs", DOG, "vaccines");
  await assertSucceeds(addDoc(col(me()), vac()));
  await assertSucceeds(addDoc(col(me()), vac({ vaccineId: "rabies", nextDue: "2027-11-20", memo: "○○동물병원" })));
  await assertSucceeds(addDoc(col(me()), vac({ memo: "가".repeat(100) })));
  for (const id of ["lepto", "kennel", "influenza", "corona"]) await assertSucceeds(addDoc(col(me()), vac({ vaccineId: id })));
  await assertFails(addDoc(col(me()), vac({ vaccineId: "heartworm" })));   // 목록 밖
  await assertFails(addDoc(col(me()), vac({ at: "2026-1-20" })));
  await assertFails(addDoc(col(me()), vac({ at: "2026-13-01" })));
  await assertFails(addDoc(col(me()), vac({ at: new Date() })));           // 날짜는 글자로
  await assertFails(addDoc(col(me()), vac({ nextDue: "다음 주" })));
  await assertFails(addDoc(col(me()), vac({ memo: "가".repeat(101) })));
  await assertFails(addDoc(col(me()), vac({ memo: 3 })));
  await assertFails(addDoc(col(me()), vac({ by: OTHER })));                // 남 이름으로
  await assertFails(addDoc(col(me()), vac({ createdAt: new Date(0) })));   // 만든 시각은 서버 시간
  const { at, ...noAt } = vac();
  await assertFails(addDoc(col(me()), noAt));
  await assertFails(addDoc(col(me()), vac({ result: "정상" })));           // 다른 칸
  await assertFails(addDoc(col(other()), vac({ by: OTHER })));             // 멤버 아님
  await assertFails(addDoc(col(anon()), vac()));
});
test("vaccines 읽기는 멤버만(가족 포함), 고치기·지우기는 남긴 본인만", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] });
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "vaccines", "v1"), { vaccineId: "dhpp", at: "2026-11-20", by: ME, createdAt: new Date() });
  });
  const v1 = (db) => doc(db, "dogs", DOG, "vaccines", "v1");
  await assertSucceeds(getDoc(v1(me())));
  await assertSucceeds(getDocs(query(collection(family(), "dogs", DOG, "vaccines"), orderBy("at", "desc"))));
  await assertSucceeds(addDoc(collection(family(), "dogs", DOG, "vaccines"), vac({ by: FAMILY })));
  await assertFails(getDoc(v1(other())));
  await assertFails(getDocs(collection(stranger(), "dogs", DOG, "vaccines")));
  await assertFails(updateDoc(v1(family()), { memo: "고침" }));            // 가족이라도 남의 기록
  await assertFails(deleteDoc(v1(family())));
  await assertSucceeds(updateDoc(v1(me()), { at: "2026-11-21", nextDue: "2026-12-12", memo: "병원 날짜" }));
  await assertSucceeds(updateDoc(v1(me()), { nextDue: deleteField(), vaccineId: "rabies" }));
  await assertFails(updateDoc(v1(me()), { at: "어제" }));
  await assertFails(updateDoc(v1(me()), { vaccineId: "x" }));
  await assertFails(updateDoc(v1(me()), { by: FAMILY }));                  // 남긴 사람을 못 바꾼다
  await assertFails(updateDoc(v1(me()), { createdAt: new Date(0) }));
  await assertFails(updateDoc(v1(me()), { memo: "x", extra: 1 }));         // 다른 칸
  await assertSucceeds(deleteDoc(v1(me())));
});
test("vaccineNotices — 알림 보낸 표시는 서버만, 사용자는 못 읽고 못 쓴다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "vaccineNotices", "dog1_rabies_2026-11-28_d3"), { dogId: DOG });
  });
  await assertFails(getDoc(doc(me(), "vaccineNotices", "dog1_rabies_2026-11-28_d3")));
  await assertFails(setDoc(doc(me(), "vaccineNotices", "dog1_dhpp_2026-12-01_d0"), { dogId: DOG }));
  await assertFails(deleteDoc(doc(me(), "vaccineNotices", "dog1_rabies_2026-11-28_d3")));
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

// 이 절의 시험은 FAMILY 를 DOG 멤버로 넣고 시작한다 (기본 beforeEach 는 ME 혼자)
const addFamily = () => env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] }));

// ── 2026-11-16 인터뷰 근거 기능 1 — 병원에서 받은 양 dogs.vetPlan ─────────────────
test("vetPlan — foodId·amountG 만, g 은 0 초과 5000 이하, 지울 수 있다", async () => {
  await addFamily();
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-vp1"), newDog({ vetPlan: { foodId: "f1", amountG: 40 } })));
  await assertFails(setDoc(doc(me(), "dogs", "dog-vp2"), newDog({ vetPlan: { foodId: "f1", amountG: 0 } })));
  await assertFails(setDoc(doc(me(), "dogs", "dog-vp3"), newDog({ vetPlan: { foodId: "f1", amountG: 40, kcal: 999 } }))); // 다른 칸 못 넣음
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { vetPlan: { foodId: "f1", amountG: 5000 } }));
  await assertSucceeds(updateDoc(doc(family(), "dogs", DOG), { vetPlan: { foodId: "f2", amountG: 35.5 } })); // 가족도 고칠 수 있다
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { vetPlan: { foodId: "f1", amountG: 5000.1 } }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { vetPlan: { foodId: "", amountG: 40 } }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { vetPlan: { amountG: 40 } }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { vetPlan: { foodId: "f1", amountG: "40" } }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { vetPlan: 40 }));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { vetPlan: deleteField() }));
  await assertFails(updateDoc(doc(other(), "dogs", DOG), { vetPlan: { foodId: "f1", amountG: 40 } })); // 멤버 아님
});

// ── 2026-11-16 인터뷰 근거 기능 2 — 숟가락 무게 dogs/{id}/scoops/{foodId} · records.scoops ──
const scoop = (over = {}) => ({ grams: 12, by: ME, at: serverTimestamp(), ...over });
test("scoops — 멤버만, 본인·서버 시각·0.1~500 g, 다시 재기(덮어쓰기)는 되고 지우기는 안 된다", async () => {
  await addFamily();
  const ref = (db) => doc(db, "dogs", DOG, "scoops", "f1");
  await assertSucceeds(setDoc(ref(me()), scoop()));
  await assertSucceeds(getDoc(ref(family())));
  await assertSucceeds(setDoc(ref(family()), scoop({ by: FAMILY, grams: 0.1 })));
  await assertSucceeds(setDoc(ref(me()), scoop({ grams: 500 })));
  await assertFails(setDoc(ref(me()), scoop({ grams: 0.09 })));
  await assertFails(setDoc(ref(me()), scoop({ grams: 501 })));
  await assertFails(setDoc(ref(me()), scoop({ by: FAMILY }))); // 남의 이름으로
  await assertFails(setDoc(ref(me()), scoop({ at: new Date(0) }))); // 서버 시각만
  await assertFails(setDoc(ref(me()), scoop({ note: "x" }))); // 다른 칸
  await assertFails(setDoc(ref(other()), scoop({ by: OTHER }))); // 멤버 아님
  await assertFails(getDoc(ref(other())));
  await assertFails(deleteDoc(ref(me())));
});
test("records.scoops — 있으면 숫자 0 초과 100 이하, 만들 때·고칠 때 같이", async () => {
  const col = collection(me(), "dogs", DOG, "records");
  await assertSucceeds(addDoc(col, rec({ scoops: 2 })));
  await assertSucceeds(addDoc(col, rec({ scoops: 0.5 })));
  await assertFails(addDoc(col, rec({ scoops: 0 })));
  await assertFails(addDoc(col, rec({ scoops: 101 })));
  await assertFails(addDoc(col, rec({ scoops: "2" })));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG, "records", "rec-me"), { scoops: 3 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG, "records", "rec-me"), { scoops: -1 }));
});

// ── 2026-11-16 인터뷰 근거 기능 3 — 기록 잊었을 때 알림 reminders/{uid}_{dogId} ──
const reminder = (over = {}) => ({ uid: ME, dogId: DOG, hours: [8, 19], updatedAt: serverTimestamp(), ...over });
test("reminders — 본인·멤버인 강아지만, 시각 1~3개(0~23 정수), id 는 uid_dogId", async () => {
  await addFamily();
  const ref = (db, id = `${ME}_${DOG}`) => doc(db, "reminders", id);
  await assertSucceeds(getDoc(ref(me()))); // 아직 안 켰어도 내 것은 읽힌다 (없음)
  await assertFails(getDoc(ref(family(), `${ME}_${DOG}`))); // 남의 것은 없어도 못 읽는다
  await assertSucceeds(setDoc(ref(me()), reminder()));
  await assertSucceeds(getDoc(ref(me())));
  await assertSucceeds(setDoc(ref(me()), reminder({ hours: [0, 12, 23] })));
  await assertFails(setDoc(ref(me()), reminder({ hours: [] })));
  await assertFails(setDoc(ref(me()), reminder({ hours: [1, 2, 3, 4] })));
  await assertFails(setDoc(ref(me()), reminder({ hours: [24] })));
  await assertFails(setDoc(ref(me()), reminder({ hours: [7.5] })));
  await assertFails(setDoc(ref(me()), reminder({ hours: ["8"] })));
  await assertFails(setDoc(ref(me()), reminder({ updatedAt: new Date(0) })));
  await assertFails(setDoc(ref(me(), `${ME}_other-dog`), reminder({ dogId: "other-dog" }))); // 없는(멤버 아닌) 강아지
  await assertFails(setDoc(ref(me(), `${FAMILY}_${DOG}`), reminder())); // id 가 내 것이 아님
  await assertFails(setDoc(ref(me()), reminder({ uid: FAMILY }))); // 남의 알림
  await assertFails(getDoc(ref(family()))); // 같은 가족도 남의 알림은 못 본다
  await assertFails(setDoc(ref(other(), `${OTHER}_${DOG}`), reminder({ uid: OTHER }))); // 멤버 아님
  await assertFails(deleteDoc(ref(family())));
  await assertSucceeds(deleteDoc(ref(me()))); // 끄기
});

// ── 2026-11-19 강아지 등록 제거 = 멤버에서 나만 빠지기 · 예시 강아지 ──────────────
test("dogs 멤버 빠지기 — 화면에서는 아무도 못 한다 (11/29 점검 B4: 서버 leaveDog 만)", async () => {
  await addFamily();
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [ME] })); // 가족을 뺄 수는 없다
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [], name: "바꿈" })); // 다른 칸과 같이는 안 된다
  await assertFails(updateDoc(doc(other(), "dogs", DOG), { members: [ME] })); // 멤버 아님
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [FAMILY] })); // 11/26: 관리자(members[0])는 넘기기 전엔 못 빠진다
  await assertFails(updateDoc(doc(family(), "dogs", DOG), { members: [ME] })); // 11/29: 가족도 화면에서는 못 빠진다 — 자동 급여 주인·기록 알림 정리가 빠졌다
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { members: [] })); // 11/26: 혼자 남은 관리자도 화면에서는 못 빠진다 (서버 deleteDog)
  await assertFails(deleteDoc(doc(me(), "dogs", DOG)));
});
test("예시 강아지 — sample 칸이 있어도 만들 수 있다", async () => {
  await assertSucceeds(setDoc(doc(me(), "dogs", "dog-sample"), newDog({ sample: true, breed: "포메라니안", sex: "male", weightKg: 4.5 })));
});

// ── 2026-11-25 병원 기록 dogs/{id}/vetDocs/{docId} (파일 쪽은 storage.rules.test.mjs) ──
const vetDoc = (id, over = {}) => ({
  kind: "검진 결과지", date: "2026-11-20", clinic: "튼튼 동물병원",
  storagePath: `vetDocs/${DOG}/${id}/file.jpg`, by: ME, createdAt: serverTimestamp(),
  extracted: { weightKg: 6.2, bodyCondition: "5/9", prescriptionFood: "처방 사료 A", dailyAmountG: 80, nextVisit: "2026-12-10", notes: "하루 두 번 나눠 주세요" },
  ...over,
});
const without = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));
test("vetDocs 만들기 — 멤버 · 본인 · 서버 시각 · 종류 넷 · 날짜 형식 · 경로는 자기 자리 jpg/pdf 만", async () => {
  await addFamily();
  const ref = (db, id) => doc(db, "dogs", DOG, "vetDocs", id);
  await assertSucceeds(setDoc(ref(me(), "v1"), vetDoc("v1")));
  await assertSucceeds(setDoc(ref(me(), "v2"), without(vetDoc("v2", { kind: "진단서", storagePath: `vetDocs/${DOG}/v2/file.pdf` }), "clinic", "extracted")));
  await assertSucceeds(setDoc(ref(family(), "v3"), vetDoc("v3", { by: FAMILY, kind: "처방전", extracted: {} })));
  await assertSucceeds(setDoc(ref(me(), "v4"), vetDoc("v4", { kind: "기타" })));
  await assertFails(setDoc(ref(me(), "x1"), vetDoc("x1", { kind: "소견서" }))); // 종류 밖
  await assertFails(setDoc(ref(me(), "x2"), vetDoc("x2", { date: "2026/11/20" })));
  await assertFails(setDoc(ref(me(), "x2b"), without(vetDoc("x2b"), "date"))); // 날짜는 꼭
  await assertFails(setDoc(ref(me(), "x3"), vetDoc("x3", { by: FAMILY }))); // 남의 이름으로
  await assertFails(setDoc(ref(me(), "x4"), vetDoc("x4", { createdAt: new Date(0) })));
  await assertFails(setDoc(ref(me(), "x5"), vetDoc("x5", { storagePath: `vetDocs/${DOG}/other/file.jpg` }))); // 다른 문서의 파일
  await assertFails(setDoc(ref(me(), "x6"), vetDoc("x6", { storagePath: "vetDocs/dog-x/x6/file.jpg" }))); // 다른 강아지의 파일
  await assertFails(setDoc(ref(me(), "x7"), vetDoc("x7", { storagePath: `vetDocs/${DOG}/x7/file.png` })));
  await assertFails(setDoc(ref(me(), "x8"), vetDoc("x8", { diagnosis: "슬개골 탈구" }))); // 정해 둔 칸 밖
  await assertFails(setDoc(ref(me(), "x9"), vetDoc("x9", { clinic: "가".repeat(61) })));
  await assertFails(setDoc(ref(me(), "x10"), vetDoc("x10", { clinic: "" })));
  await assertFails(setDoc(ref(other(), "x11"), vetDoc("x11", { by: OTHER }))); // 멤버 아님
  await assertFails(setDoc(ref(anon(), "x12"), vetDoc("x12")));
});
test("vetDocs 옮긴 항목 — 칸 여섯 개만, 숫자 범위 · 글자 길이 · 날짜 형식", async () => {
  const ref = (id) => doc(me(), "dogs", DOG, "vetDocs", id);
  const ex = (id, extracted) => setDoc(ref(id), vetDoc(id, { extracted }));
  await assertSucceeds(ex("e1", { weightKg: 119.9, dailyAmountG: 5000 }));
  await assertFails(ex("e2", { weightKg: 0 }));
  await assertFails(ex("e3", { weightKg: 120 }));
  await assertFails(ex("e4", { weightKg: "6.2" }));
  await assertFails(ex("e5", { dailyAmountG: 0 }));
  await assertFails(ex("e6", { dailyAmountG: 5001 }));
  await assertFails(ex("e7", { bodyCondition: "가".repeat(21) }));
  await assertFails(ex("e8", { prescriptionFood: "가".repeat(101) }));
  await assertFails(ex("e9", { notes: "가".repeat(201) }));
  await assertFails(ex("e10", { nextVisit: "12월 10일" }));
  await assertFails(ex("e11", { diagnosis: "비만" })); // 진단 칸은 없다
  await assertFails(setDoc(ref("e12"), vetDoc("e12", { extracted: "6.2kg" })));
});
test("vetDocs 읽기는 멤버(가족 포함)만, 고치기·지우기는 올린 본인만", async () => {
  await addFamily();
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "dogs", DOG, "vetDocs", "v1"), vetDoc("v1")));
  const ref = (db) => doc(db, "dogs", DOG, "vetDocs", "v1");
  await assertSucceeds(getDoc(ref(me())));
  await assertSucceeds(getDoc(ref(family())));
  await assertSucceeds(getDocs(query(collection(family(), "dogs", DOG, "vetDocs"), orderBy("date", "desc"))));
  await assertFails(getDoc(ref(other())));
  await assertFails(getDoc(ref(stranger())));
  await assertFails(getDoc(ref(anon())));
  await assertFails(updateDoc(ref(family()), { clinic: "바꿈" })); // 가족이라도 남이 올린 것은 못 고친다
  await assertFails(deleteDoc(ref(family())));
  await assertSucceeds(updateDoc(ref(me()), { clinic: "새 병원", date: "2026-11-21", kind: "진단서", extracted: { weightKg: 6.3 } }));
  await assertSucceeds(updateDoc(ref(me()), { extracted: deleteField(), clinic: deleteField() }));
  await assertFails(updateDoc(ref(me()), { storagePath: `vetDocs/${DOG}/v1/file.pdf` })); // 파일은 못 바꾼다
  await assertFails(updateDoc(ref(me()), { by: FAMILY }));
  await assertFails(updateDoc(ref(me()), { createdAt: new Date(0) }));
  await assertFails(updateDoc(ref(me()), { extracted: { weightKg: 500 } }));
  await assertFails(updateDoc(ref(me()), { date: "어제" }));
  await assertSucceeds(deleteDoc(ref(me())));
});
test("vetDocs — 멤버에서 빠진 뒤엔 내가 올린 것도 못 읽고 못 지운다", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "dogs", DOG, "vetDocs", "v1"), vetDoc("v1"));
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [FAMILY] });
  });
  await assertFails(getDoc(doc(me(), "dogs", DOG, "vetDocs", "v1")));
  await assertFails(deleteDoc(doc(me(), "dogs", DOG, "vetDocs", "v1")));
});

// ── callLab (A5-2 AI 전화 실험실 · 2026-11-27) ────────────────────────────
test("callLab — 본인 것만 읽고 지운다, 쓰기는 아무도(서버 함수만)", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "callLab", "lab-me"), { uid: ME, mode: "sim", turns: [{ role: "agent", text: "안녕하세요" }] });
    await setDoc(doc(ctx.firestore(), "callLab", "lab-other"), { uid: OTHER, mode: "manual", turns: [] });
  });
  await assertSucceeds(getDoc(doc(me(), "callLab", "lab-me")));
  await assertSucceeds(getDocs(query(collection(me(), "callLab"), where("uid", "==", ME))));
  await assertFails(getDocs(collection(me(), "callLab"))); // 조건 없이 전체 목록은 안 된다
  await assertFails(getDoc(doc(me(), "callLab", "lab-other")));
  await assertFails(getDoc(doc(other(), "callLab", "lab-me")));
  await assertFails(getDoc(doc(family(), "callLab", "lab-me"))); // 가족이라도 못 본다
  await assertFails(getDoc(doc(anon(), "callLab", "lab-me")));
  await assertFails(setDoc(doc(me(), "callLab", "lab-new"), { uid: ME, mode: "manual", turns: [] })); // 본인도 직접 못 만든다
  await assertFails(updateDoc(doc(me(), "callLab", "lab-me"), { turns: [] }));
  await assertFails(deleteDoc(doc(other(), "callLab", "lab-me")));
  await assertSucceeds(deleteDoc(doc(me(), "callLab", "lab-me")));
});

test("2026-11-29 점검 B8 — 생년월은 30년 안 · 산책은 0~600분, 바꿀 때만 검사", async () => {
  const year = new Date().getFullYear();
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { birthYm: "1970-01" }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { birthYm: `${year + 2}-01` }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { birthYm: "2020-13" }));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { birthYm: `${year - 30}-01` }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { walkMinPerDay: 601 }));
  await assertFails(updateDoc(doc(me(), "dogs", DOG), { walkMinPerDay: -1 }));
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { walkMinPerDay: 600 }));
  // 옛 문서에 범위 밖 값이 있어도 다른 칸(체중)은 고칠 수 있다
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "dogs", DOG), { birthYm: "1960-01", walkMinPerDay: 9999 });
  });
  await assertSucceeds(updateDoc(doc(me(), "dogs", DOG), { weightKg: 7 }));
  await assertFails(setDoc(doc(me(), "dogs", "b8-old"), newDog({ birthYm: "1970-01" })));
  await assertFails(setDoc(doc(me(), "dogs", "b8-walk"), newDog({ walkMinPerDay: 601 })));
});

// ── 2026-11-29 보안 점검 수정 (docs/audit/2026-11-29_보안수정.md) — 점검 때 임시 시험 번호(a1·b3·u1…)를 정식 시험으로 ──
test("2026-11-29 M1 — users.dogs 에 남의 개 id 를 못 적는다 (점검 u1·u2·u3 재현: 적어 넣고 가족 문서 읽기)", async () => {
  await addFamily();
  // u1: 나간 사람(OTHER)이 dogId 만 알고 자기 dogs 에 적기 → 거부
  await assertFails(updateDoc(doc(other(), "users", OTHER), { dogs: [DOG] }));
  await assertFails(setDoc(doc(other(), "users", OTHER), { displayName: "남", dogs: [DOG] }));
  await assertFails(setDoc(doc(other(), "users", OTHER), { dogs: [DOG] }, { merge: true }));
  // u2·u3: 그래서 관리자 문서 읽기·목록 조회도 못 한다
  await assertFails(getDoc(doc(other(), "users", ME)));
  await assertFails(getDocs(query(collection(other(), "users"), where("dogs", "array-contains", DOG))));
  // 처음 만들 때도 dogs 는 빈 목록만
  const fresh = () => env.authenticatedContext("uid-new").firestore();
  await assertFails(setDoc(doc(fresh(), "users", "uid-new"), { displayName: "새", dogs: [DOG], createdAt: serverTimestamp() }));
  await assertSucceeds(setDoc(doc(fresh(), "users", "uid-new"), { displayName: "새", dogs: [], createdAt: serverTimestamp() }));
  // 내가 멤버인 개는 붙일 수 있다 (화면: 개 만든 뒤 arrayUnion)
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "dogs", "dog-mine2"), { name: "둘째", members: [ME], weightKg: 5 }));
  await assertSucceeds(updateDoc(doc(me(), "users", ME), { dogs: arrayUnion("dog-mine2") }));
  // 한 번에 둘 붙이기 · 사이에 끼우기 · 바꿔치기(하나 빼고 하나 넣기)는 거부
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "dogs", "dog-mine3"), { name: "셋째", members: [ME], weightKg: 5 }));
  await assertFails(updateDoc(doc(me(), "users", ME), { dogs: [DOG, "dog-mine2", "dog-mine3", "dog-else"] }));
  await assertFails(updateDoc(doc(me(), "users", ME), { dogs: ["dog-mine3", DOG, "dog-mine2"] }));
  await assertFails(updateDoc(doc(me(), "users", ME), { dogs: [DOG, "dog-else"] }));
  // 빼기는 언제나 (LeaveDog batch · 지워진 개 정리)
  await assertSucceeds(updateDoc(doc(me(), "users", ME), { dogs: arrayRemove("dog-mine2") }));
  await assertSucceeds(updateDoc(doc(me(), "users", ME), { dogs: [] }));
});
test("2026-11-29 M1 — 개 만들기와 목록 붙이기를 한 batch 로 해도 된다 (쓰기 뒤 상태로 본다)", async () => {
  const db = me();
  const b = writeBatch(db);
  b.set(doc(db, "dogs", "dog-batch"), newDog());
  b.update(doc(db, "users", ME), { dogs: arrayUnion("dog-batch") });
  await assertSucceeds(b.commit());
});
test("2026-11-29 M4 — users 는 정해 둔 칸·길이만 (점검 u7 재현: 모르는 칸에 900KB)", async () => {
  await assertFails(updateDoc(doc(me(), "users", ME), { junk: "x".repeat(900_000) }));
  await assertFails(updateDoc(doc(me(), "users", ME), { displayName: "가".repeat(201) }));
  await assertFails(updateDoc(doc(me(), "users", ME), { createdAt: new Date(0) }));
  await assertFails(updateDoc(doc(me(), "users", ME), { frequentFoodIds: Array.from({ length: 501 }, (_, i) => "f" + i) }));
  await assertFails(updateDoc(doc(me(), "users", ME), { hiddenFoodIds: ["x".repeat(60_001)] }));
  await assertFails(updateDoc(doc(me(), "users", ME), { hiddenFoodIds: [{ big: 1 }] }));
  await assertSucceeds(setDoc(doc(me(), "users", ME), { displayName: "진기2" }, { merge: true })); // ensureUserDoc
  await assertSucceeds(setDoc(doc(me(), "users", ME), { frequentFoodIds: arrayUnion("food-me") }, { merge: true })); // savedFoods
  await assertSucceeds(setDoc(doc(me(), "users", ME), { hiddenFoodIds: arrayUnion("food-x"), frequentFoodIds: arrayRemove("food-x") }, { merge: true }));
  await assertSucceeds(deleteDoc(doc(me(), "users", ME)));
  await assertFails(setDoc(doc(me(), "users", ME), { displayName: "진기", createdAt: new Date(0) })); // 다시 만들 때도 서버 시간만
});

test("2026-11-29 M5 — dogs 고치기는 정해 둔 칸만, 형식 검사 (점검 b1·b2·b3·b4 재현)", async () => {
  await addFamily();
  const d = (db) => doc(db, "dogs", DOG);
  await assertFails(updateDoc(d(family()), { sample: true })); // b1
  await assertFails(updateDoc(d(family()), { createdAt: new Date(0) })); // b2
  await assertFails(updateDoc(d(family()), { ownerUid: FAMILY })); // b2
  await assertFails(updateDoc(d(family()), { managerUid: FAMILY }));
  await assertFails(updateDoc(d(family()), { name: 123 })); // b3
  await assertFails(updateDoc(d(family()), { birthYm: { y: 2020 } })); // b3
  await assertFails(updateDoc(d(family()), { birthYm: "2020-13" }));
  await assertFails(updateDoc(d(family()), { neutered: "yes" }));
  await assertFails(updateDoc(d(family()), { walkMinPerDay: -1 }));
  await assertFails(updateDoc(d(family()), { walkMinPerDay: 601 }));
  await assertFails(updateDoc(d(family()), { name: "x".repeat(900_000) })); // b4
  await assertFails(updateDoc(d(family()), { name: "" }));
  await assertFails(updateDoc(d(family()), { breed: "가".repeat(61) }));
  await assertFails(updateDoc(d(family()), { name: deleteField() })); // 꼭 있어야 하는 칸은 못 지운다
  await assertFails(updateDoc(d(family()), { neutered: deleteField() }));
  // DogEditPage 가 보내는 모양은 그대로 된다
  await assertSucceeds(updateDoc(d(family()), { name: "콩이2", birthYm: "2021-04", neutered: false, walkMinPerDay: 0, breed: "말티즈", sex: "female" }));
  await assertSucceeds(updateDoc(d(family()), { breed: deleteField(), sex: deleteField() }));
});
test("2026-11-29 M5 — 예시 강아지는 만들 때만 sample:true, 다른 값·나중에 바꾸기는 안 된다", async () => {
  await assertSucceeds(setDoc(doc(me(), "dogs", "s1"), newDog({ sample: true })));
  await assertFails(setDoc(doc(me(), "dogs", "s2"), newDog({ sample: "yes" })));
  await assertFails(setDoc(doc(me(), "dogs", "s3"), newDog({ sample: false })));
  await assertFails(updateDoc(doc(me(), "dogs", "s1"), { sample: deleteField() }));
});
test("2026-11-29 M4 — dogs 만들기는 정해 둔 칸만 · 이름·생년월·산책 형식 · 서버 시간 (점검 b20 재현)", async () => {
  await assertFails(setDoc(doc(me(), "dogs", "m1"), newDog({ junk: "x".repeat(900_000) }))); // b20
  await assertFails(setDoc(doc(me(), "dogs", "m2"), newDog({ ownerUid: ME })));
  await assertFails(setDoc(doc(me(), "dogs", "m3"), newDog({ createdAt: new Date(0) })));
  await assertFails(setDoc(doc(me(), "dogs", "m4"), newDog({ name: "가".repeat(41) })));
  await assertFails(setDoc(doc(me(), "dogs", "m5"), newDog({ birthYm: "2024/01" })));
  await assertFails(setDoc(doc(me(), "dogs", "m6"), newDog({ walkMinPerDay: "30" })));
  const noName = newDog(); delete noName.name;
  await assertFails(setDoc(doc(me(), "dogs", "m7"), noName));
  // DogRegistration · ensureSampleDog 가 보내는 모양
  await assertSucceeds(setDoc(doc(me(), "dogs", "m8"), newDog({ name: "포미 (예시)", breed: "포메라니안", sex: "male", sample: true })));
  await assertSucceeds(setDoc(doc(me(), "dogs", "m9"), newDog({ expectedAdultKg: 6 })));
});

const autoId = "auto_2026-11-30_morning";
test("2026-11-29 L1 — 기록 만들기: auto_ 자리 선점 · 칸 위장 · 먼 시각 거부 (점검 a1·a4·a5·a6·a9 재현)", async () => {
  const r = (id) => doc(me(), "dogs", DOG, "records", id);
  await assertFails(setDoc(r(autoId), rec())); // a1 — 서버 자동 기록 자리를 미리 차지
  await assertFails(setDoc(r("auto_x"), rec()));
  await assertFails(setDoc(r("c1"), rec({ cancelled: true, cancelledBy: OTHER }))); // a4
  await assertFails(setDoc(r("c2"), rec({ source: "server" })));
  await assertFails(setDoc(r("c3"), rec({ junk: "x".repeat(900_000) }))); // a6
  await assertFails(setDoc(r("c4"), rec({ at: new Date("2099-01-01") }))); // a5·a9 — 미래 기록이면 기록 알림이 멈춘다
  await assertFails(setDoc(r("c5"), rec({ at: new Date(Date.now() - 8 * 24 * 3600 * 1000) }))); // 7일보다 옛날
  await assertFails(setDoc(r("c6"), rec({ at: "2026-11-29" })));
  await assertFails(setDoc(r("c7"), rec({ foodId: "" })));
  const noFood = rec(); delete noFood.foodId;
  await assertFails(setDoc(r("c8"), noFood));
  await assertSucceeds(setDoc(r("ok1"), rec({ at: new Date(Date.now() - 60_000) }))); // 1분 전은 된다
  // 오프라인 기록은 기기 시계 — 조금 빠른 시계(10분 안)는 받고, 그보다 앞서면 거부
  await assertSucceeds(setDoc(r("ok2"), rec({ at: new Date(Date.now() + 5 * 60_000) })));
  await assertFails(setDoc(r("c9"), rec({ at: new Date(Date.now() + 15 * 60_000) })));
  await assertSucceeds(setDoc(r("auto-ish"), rec())); // auto_ 로 시작하지만 않으면
  await assertSucceeds(addDoc(collection(me(), "dogs", DOG, "records"), rec({ pieces: 2, scoops: 1, humanFoodId: "apple" }))); // RecordNewPage 모양
});
test("2026-11-29 L1 — 자동 기록: by 본인도 auto 칸을 못 지우고(그 뒤 삭제도 못 함), 취소 시각은 서버 시간만 (점검 a10·a14·a15 재현)", async () => {
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), "dogs", DOG, "records", autoId), { by: ME, foodId: "f1", amountG: 80, at: serverTimestamp(), auto: true }));
  const a = doc(me(), "dogs", DOG, "records", autoId);
  await assertFails(updateDoc(a, { auto: deleteField() })); // a14
  await assertFails(updateDoc(a, { amountG: 90 })); // 자동 기록은 by 본인도 양을 못 바꾼다
  await assertFails(deleteDoc(a)); // a15
  await assertFails(updateDoc(a, { cancelled: true, cancelledBy: ME, cancelledAt: "아무 글자" })); // a10
  await assertFails(updateDoc(a, { cancelled: true, cancelledBy: ME, cancelledAt: new Date(0) }));
  await assertSucceeds(updateDoc(a, { cancelled: true, cancelledBy: ME, cancelledAt: serverTimestamp() })); // TodayPage 「안 줬어요」
  await assertSucceeds(updateDoc(a, { cancelled: false, cancelledBy: ME, cancelledAt: serverTimestamp() }));
});
test("2026-11-29 L1 — 내 기록 고치기는 음식·양 칸만 (취소 위장·시각 바꾸기 거부)", async () => {
  const r = doc(me(), "dogs", DOG, "records", "rec-me");
  await assertFails(updateDoc(r, { cancelled: true, cancelledBy: OTHER }));
  await assertFails(updateDoc(r, { at: new Date("2099-01-01") }));
  await assertFails(updateDoc(r, { junk: 1 }));
  await assertSucceeds(updateDoc(r, { amountG: 50, pieces: 1 }));
});

test("2026-11-29 M2 — 빠진 사람이 남긴 체중·산책·접종·병원 서류는 관리자가 지운다 (점검 v1·v2·v3 재현)", async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await updateDoc(doc(db, "dogs", DOG), { members: [ME, FAMILY, OTHER] });
    await setDoc(doc(db, "dogs", DOG, "weights", "w1"), { kg: 8, at: serverTimestamp(), by: FAMILY });
    await setDoc(doc(db, "dogs", DOG, "walks", "k1"), { minutes: 30, at: serverTimestamp(), by: FAMILY });
    await setDoc(doc(db, "dogs", DOG, "vaccines", "x1"), { vaccineId: "dhpp", at: "2026-11-01", by: FAMILY, createdAt: serverTimestamp() });
    await setDoc(doc(db, "dogs", DOG, "vetDocs", "d1"), vetDoc("d1", { by: FAMILY }));
  });
  const subs = [["weights", "w1"], ["walks", "k1"], ["vaccines", "x1"], ["vetDocs", "d1"]];
  // 아직 가족인 동안엔 관리자도 못 지운다 (지우기 = 올린 본인 원칙)
  for (const [c, id] of subs) await assertFails(deleteDoc(doc(me(), "dogs", DOG, c, id)));
  await env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, OTHER] })); // FAMILY 가 빠짐
  const edit = { weights: { kg: 9 }, walks: { minutes: 10 }, vaccines: { memo: "x" }, vetDocs: { clinic: "x" } };
  for (const [c, id] of subs) {
    await assertFails(deleteDoc(doc(other(), "dogs", DOG, c, id))); // 관리자 아닌 가족은 안 됨
    await assertFails(deleteDoc(doc(family(), "dogs", DOG, c, id))); // v2 — 빠진 본인은 멤버가 아니라 안 됨
    await assertFails(updateDoc(doc(me(), "dogs", DOG, c, id), edit[c])); // 관리자도 고치기는 안 됨
    await assertSucceeds(deleteDoc(doc(me(), "dogs", DOG, c, id))); // v1·v3 — 관리자(members[0])
  }
});

test("2026-11-29 M4 — foods nameTokens 뒤 칸 크기 · 글자 아닌 칸 거부 (점검 f7 재현), L4 createdAt 은 서버 시간만 (f6)", async () => {
  await assertFails(addDoc(collection(me(), "foods"), food({ nameTokens: ["사료", "x".repeat(900_000)] }))); // f7
  await assertFails(addDoc(collection(me(), "foods"), food({ nameTokens: Array.from({ length: 200 }, () => "가".repeat(13)) })));
  await assertSucceeds(addDoc(collection(me(), "foods"), food({ nameTokens: Array.from({ length: 200 }, (_, i) => String(i).padStart(12, "가")) }))); // 최대 200 × 12
  await assertFails(updateDoc(doc(me(), "foods", "food-me"), { nameTokens: ["a", "x".repeat(5000)] }));
  await assertFails(addDoc(collection(me(), "foods"), food({ createdAt: new Date(0) }))); // f6
  await assertFails(addDoc(collection(me(), "foods"), food({ createdAt: new Date("2099-01-01") })));
});
