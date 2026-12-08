// 가족 관리 · 강아지 완전 삭제 — 실제 서버 함수를 에뮬레이터에서 돌린다 (2026-11-26 진기 결정).
// 실행: npm run test:family-emu  (auth · firestore · functions · storage 에뮬레이터를 띄운다. 함수는 lib/ 를 읽으니 먼저 빌드)
// 흐름: A 등록 → B·C 초대 합류 → 코드 바꾸기 → 관리자 넘기기 → 관리자 나가기 차단 → 내보내기 → 혼자 남은 사람 삭제 → 하위 데이터·파일이 없어졌는지
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { initializeApp as initClient, deleteApp } from "firebase/app";
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, updateDoc, addDoc, collection, serverTimestamp, writeBatch, arrayRemove } from "firebase/firestore";
import { getFunctions, connectFunctionsEmulator, httpsCallable } from "firebase/functions";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const HAS = !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_STORAGE_EMULATOR_HOST;
const PROJECT = "demo-gyeongang";
const BUCKET = `${PROJECT}.appspot.com`;
const opts = HAS ? {} : { skip: "에뮬레이터 없음 — npm run test:family-emu 로 실행" };

let admin, adb, bucket;
const apps = [];
async function account(name) {
  const app = initClient({ projectId: PROJECT, apiKey: "fake-key", storageBucket: BUCKET }, `${name}-${Date.now()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8085);
  const fns = getFunctions(app, "asia-northeast3");
  connectFunctionsEmulator(fns, "127.0.0.1", 5001);
  const cred = await createUserWithEmailAndPassword(auth, `${name}-${Date.now()}@example.com`, "password123");
  await updateProfile(cred.user, { displayName: name });
  await setDoc(doc(db, "users", cred.user.uid), { displayName: name, dogs: [], createdAt: serverTimestamp() });
  const call = (fn, data) => httpsCallable(fns, fn)(data).then((r) => r.data);
  return { uid: cred.user.uid, email: cred.user.email, db, call };
}
const codeOf = (e) => String(e?.code ?? "").replace(/^functions\//, "");
async function rejects(promise, code) {
  try { await promise; } catch (e) { assert.equal(codeOf(e), code, `기대 ${code}, 실제 ${e?.code} ${e?.message}`); return; }
  assert.fail(`${code} 로 거절돼야 하는데 통과했다`);
}

before(async () => {
  if (!HAS) return;
  const { initializeApp } = require("firebase-admin/app");
  admin = initializeApp({ projectId: PROJECT, storageBucket: BUCKET }, "emu-admin");
  initializeApp({ projectId: PROJECT, storageBucket: BUCKET }); // 탈퇴 본체를 직접 부르는 시험용 기본 앱
  adb = require("firebase-admin/firestore").getFirestore(admin);
  bucket = require("firebase-admin/storage").getStorage(admin).bucket();
});
after(async () => {
  for (const app of apps) await deleteApp(app).catch(() => undefined);
});

test("가족 관리 전체 흐름 → 혼자 남은 사람이 지우면 하위 데이터·서류 파일까지 사라진다", opts, async () => {
  const A = await account("가나");
  const B = await account("다라");
  const C = await account("마바");

  // A 등록 (화면과 같은 모양) — A 가 관리자(members[0]). 2026-11-29 L3: 초대 코드는 화면이 못 넣는다(규칙) → 서버가 만든다
  await rejects(addDoc(collection(A.db, "dogs"), {
    name: "보리", weightKg: 8, birthYm: "2022-03", neutered: true, walkMinPerDay: 40,
    members: [A.uid], inviteCode: "AAA234", createdAt: serverTimestamp(),
  }), "permission-denied");
  const dogRef = await addDoc(collection(A.db, "dogs"), {
    name: "보리", weightKg: 8, birthYm: "2022-03", neutered: true, walkMinPerDay: 40,
    members: [A.uid], createdAt: serverTimestamp(),
  });
  const dogId = dogRef.id;
  await updateDoc(doc(A.db, "users", A.uid), { dogs: [dogId] });
  await rejects(B.call("resetInviteCode", { dogId }), "permission-denied"); // 가족 아닌 사람은 코드도 못 만든다
  const { inviteCode: first } = await A.call("resetInviteCode", { dogId }); // 「초대 코드 만들기」
  assert.match(first, /^[A-Z0-9]{6}$/);

  // ① 초대 합류 — B, C
  assert.equal((await B.call("joinDog", { inviteCode: first })).dogId, dogId);
  await C.call("joinDog", { inviteCode: first });
  // 맞힌 시도는 횟수에서 돌려준다 (H1 — 상한은 「틀린 횟수」)
  const bDay = (await adb.collection(`usage/${B.uid}/days`).get()).docs[0];
  assert.equal(bDay.get("joinTries"), 0);

  // ② 코드 바꾸기 — 관리자만. 예전 코드로는 못 들어온다
  await rejects(B.call("resetInviteCode", { dogId }), "permission-denied");
  const { inviteCode } = await A.call("resetInviteCode", { dogId });
  assert.match(inviteCode, /^[A-Z0-9]{6}$/);
  assert.notEqual(inviteCode, first);
  await rejects(B.call("joinDog", { inviteCode: first }), "not-found");

  // ③ 관리자 나가기 차단 — 가족이 있으면 넘기기 전엔 「내 목록에서 빼기」 거부, 삭제도 거부
  await rejects(updateDoc(doc(A.db, "dogs", dogId), { members: [B.uid, C.uid] }), "permission-denied");
  await rejects(A.call("deleteDog", { dogId }), "failed-precondition");

  // ④ 관리자 넘기기 — A → B. 가족이 아닌 B 는 못 넘긴다
  await rejects(B.call("transferManager", { dogId, uid: C.uid }), "permission-denied");
  await A.call("transferManager", { dogId, uid: B.uid });
  assert.deepEqual((await adb.doc(`dogs/${dogId}`).get()).get("members"), [B.uid, A.uid, C.uid]);
  // 이제 B 가 관리자라 B 의 빠지기가 막히고, A 는 가족이라 빠질 수 있다(아래 ⑥)
  await rejects(updateDoc(doc(B.db, "dogs", dogId), { members: [A.uid, C.uid] }), "permission-denied");

  // ⑤ 내보내기 — B 가 C 를. C 의 users.dogs 에서도 빠지고 C 는 개를 못 읽는다. 코드도 바뀐다
  const afterRemove = await B.call("removeFamily", { dogId, uid: C.uid });
  assert.notEqual(afterRemove.inviteCode, inviteCode);
  assert.deepEqual((await adb.doc(`users/${C.uid}`).get()).get("dogs"), []);
  await rejects(getDoc(doc(C.db, "dogs", dogId)), "permission-denied");

  // 지워질 데이터를 심는다 — 하위 컬렉션 6종 · 병원 서류 파일 · 그 개를 가리키는 최상위 문서
  const d = adb.doc(`dogs/${dogId}`);
  await d.collection("records").doc("r1").set({ by: B.uid, foodId: "f1", amountG: 80, at: new Date() });
  await d.collection("weights").doc("w1").set({ kg: 8, at: new Date(), by: B.uid });
  await d.collection("walks").doc("k1").set({ minutes: 30, at: new Date(), by: B.uid });
  await d.collection("vaccines").doc("v1").set({ vaccineId: "dhpp", at: "2026-11-01", by: B.uid, createdAt: new Date() });
  await d.collection("scoops").doc("f1").set({ grams: 12, by: B.uid, at: new Date() });
  await d.collection("vetDocs").doc("doc1").set({ kind: "진단서", date: "2026-11-01", storagePath: `vetDocs/${dogId}/doc1/file.jpg`, by: B.uid, createdAt: new Date() });
  await bucket.file(`vetDocs/${dogId}/doc1/file.jpg`).save(Buffer.from([0xff, 0xd8, 0xff]), { contentType: "image/jpeg", metadata: { metadata: { by: B.uid } } });
  await bucket.file(`vetDocs/${dogId}-other/keep.jpg`).save(Buffer.from([1]), { contentType: "image/jpeg" }); // 이름이 비슷한 다른 개 파일은 남아야 한다
  await adb.doc(`reminders/${B.uid}_${dogId}`).set({ uid: B.uid, dogId, hours: [20], updatedAt: new Date() });
  await adb.doc(`vaccineNotices/n-${dogId}`).set({ dogId, vaccineId: "dhpp", due: "2026-12-01", daysLeft: 3 });
  await adb.doc(`vaccineNotices/n-keep`).set({ dogId: "other-dog", vaccineId: "dhpp", due: "2026-12-01", daysLeft: 3 });

  // ⑥ 가족 A 는 빠질 수 있다 — 서버 leaveDog (2026-11-29 점검 B4). 화면에서 직접 빼는 건 이제 규칙이 막는다.
  //    A 가 켠 자동 급여는 관리자 B 에게 넘어가고, A 의 기록 알림은 지워진다
  await adb.doc(`dogs/${dogId}`).update({ dailyFeed: { foodId: "f1", amountG: 80, times: ["morning"], morningHour: 8, eveningHour: 19, setBy: A.uid } });
  await adb.doc(`reminders/${A.uid}_${dogId}`).set({ uid: A.uid, dogId, hours: [20], updatedAt: new Date() });
  const batch = writeBatch(A.db);
  batch.update(doc(A.db, "dogs", dogId), { members: arrayRemove(A.uid) });
  batch.update(doc(A.db, "users", A.uid), { dogs: arrayRemove(dogId) });
  await rejects(batch.commit(), "permission-denied");
  await rejects(B.call("leaveDog", { dogId }), "failed-precondition"); // 관리자는 못 빠진다
  await A.call("leaveDog", { dogId });
  assert.deepEqual((await d.get()).get("members"), [B.uid]);
  assert.equal((await d.get()).get("dailyFeed.setBy"), B.uid, "자동 급여 주인은 관리자에게");
  assert.equal((await adb.doc(`reminders/${A.uid}_${dogId}`).get()).exists, false, "빠진 사람 기록 알림");
  assert.deepEqual((await adb.doc(`users/${A.uid}`).get()).get("dogs"), []);
  await rejects(A.call("leaveDog", { dogId }), "not-found"); // 두 번 눌러도 안전

  // ⑦ 혼자 남은 관리자 B — 화면에서 빠지기는 막히고, deleteDog 으로 완전 삭제
  await rejects(updateDoc(doc(B.db, "dogs", dogId), { members: [] }), "permission-denied");
  await rejects(C.call("deleteDog", { dogId }), "permission-denied"); // 남은 못 지운다
  await B.call("deleteDog", { dogId });

  assert.equal((await d.get()).exists, false, "개 문서");
  for (const sub of ["records", "weights", "walks", "vaccines", "scoops", "vetDocs"]) {
    assert.equal((await d.collection(sub).get()).size, 0, `하위 ${sub}`);
  }
  const [files] = await bucket.getFiles({ prefix: `vetDocs/${dogId}/` });
  assert.equal(files.length, 0, "병원 서류 파일");
  assert.equal((await bucket.file(`vetDocs/${dogId}-other/keep.jpg`).exists())[0], true, "다른 개 파일은 남는다");
  assert.equal((await adb.doc(`reminders/${B.uid}_${dogId}`).get()).exists, false, "기록 알림");
  assert.equal((await adb.doc(`vaccineNotices/n-${dogId}`).get()).exists, false, "접종 알림 표시");
  assert.equal((await adb.doc("vaccineNotices/n-keep").get()).exists, true, "다른 개 알림 표시는 남는다");
  assert.deepEqual((await adb.doc(`users/${B.uid}`).get()).get("dogs"), [], "내 목록");
  // 두 번 불러도 안전 (이미 지워짐 → 목록에도 없으니 not-found)
  await rejects(B.call("deleteDog", { dogId }), "not-found");
});

test("예시 강아지도 같은 규칙 — 혼자면 deleteDog 으로 지워진다", opts, async () => {
  const A = await account("예시");
  const ref = await addDoc(collection(A.db, "dogs"), {
    name: "포미 (예시)", weightKg: 4.5, birthYm: "2023-11", neutered: true, walkMinPerDay: 30, sample: true,
    members: [A.uid], createdAt: serverTimestamp(),
  });
  await updateDoc(doc(A.db, "users", A.uid), { dogs: [ref.id] });
  await adb.doc(`dogs/${ref.id}/records/r1`).set({ by: A.uid, foodId: "f1", amountG: 30, at: new Date() });
  await A.call("deleteDog", { dogId: ref.id });
  assert.equal((await adb.doc(`dogs/${ref.id}`).get()).exists, false);
  assert.equal((await adb.collection(`dogs/${ref.id}/records`).get()).size, 0);
});

// 회원 탈퇴 (2026-11-29 법 점검 M8) — 관리자인 강아지에 가족이 있으면 막고, 넘긴 뒤엔 혼자 강아지 삭제 · 가족 강아지에서 빠지기 · 내 것 정리 · 계정 삭제
test("회원 탈퇴 — 막기 → 넘기기 → 탈퇴, 남는 것·지워지는 것", opts, async () => {
  const A = await account("탈퇴자");
  const B = await account("가족");
  // A 혼자 강아지 + A 가 관리자인 가족 강아지 + B 가 관리자인 강아지(A 는 가족)
  const solo = await addDoc(collection(A.db, "dogs"), { name: "혼자", weightKg: 4, birthYm: "2023-01", neutered: true, walkMinPerDay: 30, members: [A.uid], createdAt: serverTimestamp() });
  const boss = await addDoc(collection(A.db, "dogs"), { name: "보리", weightKg: 8, birthYm: "2022-03", neutered: true, walkMinPerDay: 40, members: [A.uid], createdAt: serverTimestamp() });
  const theirs = await addDoc(collection(B.db, "dogs"), { name: "콩이", weightKg: 6, birthYm: "2021-05", neutered: false, walkMinPerDay: 50, members: [B.uid], createdAt: serverTimestamp() });
  // 규칙(M1)이 한 번에 한 마리만 붙이게 한다 — 화면처럼 하나씩
  await updateDoc(doc(A.db, "users", A.uid), { dogs: [solo.id] });
  await updateDoc(doc(A.db, "users", A.uid), { dogs: [solo.id, boss.id] });
  await updateDoc(doc(B.db, "users", B.uid), { dogs: [theirs.id] });
  const bossCode = (await A.call("resetInviteCode", { dogId: boss.id })).inviteCode; // 코드는 서버만 만든다 (L3)
  const theirsCode = (await B.call("resetInviteCode", { dogId: theirs.id })).inviteCode;
  await B.call("joinDog", { inviteCode: bossCode });
  await A.call("joinDog", { inviteCode: theirsCode });

  // A 의 흔적 — 공용 제품 셋(B 가 쓰는 것 · 가족 강아지에 A 가 남긴 기록이 쓰는 것 · 혼자 강아지만 쓰던 것), 의견, 알림 토큰, 기록 알림, 사용 횟수
  await setDoc(doc(A.db, "foods", "a-used"), { kind: "feed", productName: "쓰는 사료", nameKey: "쓰는사료", toxic: false, createdBy: A.uid, createdAt: serverTimestamp() });
  await setDoc(doc(A.db, "foods", "a-family"), { kind: "treat", productName: "가족 간식", nameKey: "가족간식", toxic: false, createdBy: A.uid, createdAt: serverTimestamp() });
  await setDoc(doc(A.db, "foods", "a-solo"), { kind: "treat", productName: "혼자 간식", nameKey: "혼자간식", toxic: false, createdBy: A.uid, createdAt: serverTimestamp() });
  await setDoc(doc(A.db, "foods", "a-saved"), { kind: "treat", productName: "찜한 간식", nameKey: "찜한간식", toxic: false, createdBy: A.uid, createdAt: serverTimestamp() });
  await adb.doc(`users/${B.uid}`).update({ frequentFoodIds: ["a-saved"] });
  await adb.doc("dogs/left-before").set({ name: "예전", members: [B.uid], dailyFeed: { foodId: "f1", amountG: 10, times: ["morning"], morningHour: 8, eveningHour: 19, setBy: A.uid } });
  await adb.doc(`dogs/${theirs.id}/records/b1`).set({ by: B.uid, foodId: "a-used", amountG: 50, at: new Date() });
  await adb.doc(`dogs/${theirs.id}/records/a1`).set({ by: A.uid, foodId: "a-family", amountG: 10, at: new Date() });
  await adb.doc(`dogs/${solo.id}/records/s1`).set({ by: A.uid, foodId: "a-solo", amountG: 10, at: new Date() });
  await addDoc(collection(A.db, "feedback"), { by: A.uid, text: "탈퇴 시험 의견", path: "/me", createdAt: serverTimestamp() });
  await adb.doc(`users/${A.uid}/pushTokens/tok-a`).set({ createdAt: new Date(), ua: "test" });
  await adb.doc(`reminders/${A.uid}_${theirs.id}`).set({ uid: A.uid, dogId: theirs.id, hours: [20], updatedAt: new Date() });
  await adb.doc(`usage/${A.uid}/days/2026-11-29`).set({ labelReads: 2 });
  await adb.doc(`dogs/${theirs.id}`).update({ dailyFeed: { foodId: "a-used", amountG: 80, times: ["morning"], morningHour: 8, eveningHour: 19, setBy: A.uid } });

  // 가족 강아지(theirs)와 예전에 나간 강아지(left-before)에 남은 uid — 기록·취소 표시·체중·산책·접종·숟가락·병원 서류(파일 메타데이터까지)
  const traces = [];
  for (const id of [theirs.id, "left-before"]) {
    for (const [group, data] of Object.entries({
      weights: { kg: 6, at: new Date() }, walks: { minutes: 20, at: new Date() }, vaccines: { vaccineId: "rabies", at: "2026-05-01" }, scoops: { grams: 12, at: new Date() },
    })) {
      await adb.doc(`dogs/${id}/${group}/mine`).set({ ...data, by: A.uid });
      traces.push([`dogs/${id}/${group}/mine`, { ...data }]);
    }
    await adb.doc(`dogs/${id}/records/auto_1`).set({ by: B.uid, foodId: "f1", amountG: 10, at: new Date(), auto: true, cancelled: true, cancelledBy: A.uid });
    const storagePath = `vetDocs/${id}/v1/file.pdf`;
    await adb.doc(`dogs/${id}/vetDocs/v1`).set({ kind: "기타", date: "2026-05-01", storagePath, by: A.uid, createdAt: new Date() });
    await bucket.file(storagePath).save("A 서류", { contentType: "application/pdf", metadata: { metadata: { by: A.uid, keep: "그대로" } } });
    await adb.doc(`dogs/${id}/vetDocs/vb`).set({ kind: "기타", date: "2026-05-01", storagePath: `vetDocs/${id}/vb/file.pdf`, by: B.uid, createdAt: new Date() });
    await bucket.file(`vetDocs/${id}/vb/file.pdf`).save("B 서류", { contentType: "application/pdf", metadata: { metadata: { by: B.uid } } });
  }
  // 한 번에 바꾸는 묶음(300)보다 많아도 전부
  for (let i = 0; i < 310; i += 155) {
    const many = adb.batch();
    for (let n = i; n < i + 155; n++) many.set(adb.doc(`dogs/left-before/records/m${n}`), { by: A.uid, foodId: "f1", amountG: 10, at: new Date() });
    await many.commit();
  }

  // 병원 서류 선택이 이상한 값이면 거절 (아무것도 안 지움)
  await rejects(A.call("deleteAccount", { confirm: A.email, vetDocs: "all" }), "invalid-argument");
  // 확인 칸이 틀리면 거절
  await rejects(A.call("deleteAccount", { confirm: "아무개" }), "invalid-argument");
  // ① 보리의 관리자인데 가족(B)이 있다 → 막힘, 아무것도 안 지워짐
  await rejects(A.call("deleteAccount", { confirm: A.email }), "failed-precondition");
  assert.equal((await adb.doc(`dogs/${solo.id}`).get()).exists, true, "막히면 혼자 강아지도 그대로");
  // ② 관리자를 넘기고 다시 (이메일은 대소문자 무시)
  await A.call("transferManager", { dogId: boss.id, uid: B.uid });
  const res = await A.call("deleteAccount", { confirm: A.email.toUpperCase(), vetDocs: "keep" });
  assert.equal(res.removedDogs, 1);
  assert.equal(res.leftDogs, 2);

  assert.equal((await adb.doc(`dogs/${solo.id}`).get()).exists, false, "혼자 강아지는 완전 삭제");
  assert.equal((await adb.collection(`dogs/${solo.id}/records`).get()).size, 0);
  for (const id of [boss.id, theirs.id]) assert.deepEqual((await adb.doc(`dogs/${id}`).get()).get("members"), [B.uid], "가족 강아지에서는 빠짐");
  assert.equal((await adb.doc(`dogs/${theirs.id}`).get()).get("dailyFeed.setBy"), B.uid, "자동 급여 주인 넘김");
  assert.equal((await adb.doc(`dogs/${theirs.id}/records/a1`).get()).exists, true, "가족 강아지에 남긴 기록은 남는다");
  const a1 = await adb.doc(`dogs/${theirs.id}/records/a1`).get();
  assert.equal(a1.get("by"), "deleted-user", "누가 남겼는지만 지움");
  assert.equal(a1.get("amountG"), 10, "기록 내용은 그대로");
  assert.equal((await adb.doc(`dogs/${theirs.id}/records/b1`).get()).get("by"), B.uid, "남의 기록은 그대로");
  for (const [path, data] of traces) {
    const snap = await adb.doc(path).get();
    assert.equal(snap.get("by"), "deleted-user", path);
    for (const [k, v] of Object.entries(data)) if (!(v instanceof Date)) assert.equal(snap.get(k), v, `${path} ${k}`);
  }
  for (const id of [theirs.id, "left-before"]) {
    const auto = await adb.doc(`dogs/${id}/records/auto_1`).get();
    assert.equal(auto.get("cancelledBy"), "deleted-user", "취소한 사람");
    assert.equal(auto.get("by"), B.uid, "자동 기록의 준 사람은 그대로");
    assert.equal((await adb.doc(`dogs/${id}/vetDocs/v1`).get()).get("by"), "deleted-user", "남긴 서류의 올린 사람");
    const [meta] = await bucket.file(`vetDocs/${id}/v1/file.pdf`).getMetadata();
    assert.equal(meta.metadata.by, "deleted-user", "파일 메타데이터의 올린 사람");
    assert.equal(meta.metadata.keep, "그대로", "다른 메타데이터는 그대로");
    assert.equal(meta.contentType, "application/pdf");
    assert.equal((await bucket.file(`vetDocs/${id}/vb/file.pdf`).getMetadata())[0].metadata.by, B.uid, "남의 파일은 그대로");
  }
  for (const [group, field] of [["records", "by"], ["records", "cancelledBy"], ["weights", "by"], ["walks", "by"], ["vaccines", "by"], ["scoops", "by"], ["vetDocs", "by"]]) {
    assert.equal((await adb.collectionGroup(group).where(field, "==", A.uid).get()).size, 0, `${group}.${field} 에 uid 가 남지 않음`);
  }
  assert.equal((await adb.doc("foods/a-used").get()).get("createdBy"), "deleted-user", "남이 쓰는 제품은 남기고 등록자만 지움");
  assert.equal((await adb.doc("foods/a-family").get()).get("createdBy"), "deleted-user", "가족 강아지 기록이 쓰는 제품도 남김");
  assert.equal((await adb.doc("foods/a-saved").get()).get("createdBy"), "deleted-user", "남의 「자주 주는 것」에 있는 제품도 남김");
  assert.equal((await adb.doc("dogs/left-before").get()).get("dailyFeed.setBy"), B.uid, "예전에 나간 강아지의 자동 기록 주인");
  assert.equal((await adb.doc("foods/a-solo").get()).exists, false, "혼자 강아지만 쓰던 제품은 지움");
  const fb = await adb.collection("feedback").where("text", "==", "탈퇴 시험 의견").get();
  assert.equal(fb.size, 1);
  assert.equal(fb.docs[0].get("by"), "deleted-user", "의견은 남기고 보낸 사람만 지움");
  assert.equal((await adb.doc(`users/${A.uid}`).get()).exists, false, "내 문서");
  assert.equal((await adb.collection(`users/${A.uid}/pushTokens`).get()).size, 0, "알림 토큰");
  assert.equal((await adb.doc(`reminders/${A.uid}_${theirs.id}`).get()).exists, false, "기록 알림");
  assert.equal((await adb.collection(`usage/${A.uid}/days`).get()).size, 0, "사용 횟수");
  const { getAuth: adminAuth } = require("firebase-admin/auth");
  await assert.rejects(adminAuth(admin).getUser(A.uid), (e) => e.code === "auth/user-not-found", "로그인 계정");
});

test("회원 탈퇴 — 병원 서류 「지우기」는 내 것만 파일까지, 선택이 없으면(예전 화면) 남긴다", opts, async () => {
  const B = await account("남는가족");
  for (const [vetDocs, stays] of [["delete", false], [undefined, true]]) {
    const A = await account(`서류-${vetDocs ?? "없음"}`);
    const dog = `vet-${vetDocs ?? "none"}-${Date.now()}`;
    await adb.doc(`dogs/${dog}`).set({ name: "콩이", members: [B.uid, A.uid] });
    for (const [id, by] of [["mine", A.uid], ["mine2", B.uid]]) { // mine2 — 앞 글자가 같은 이웃 문서는 건드리지 않는다
      await adb.doc(`dogs/${dog}/vetDocs/${id}`).set({ kind: "기타", date: "2026-05-01", storagePath: `vetDocs/${dog}/${id}/file.pdf`, by, createdAt: new Date() });
      await bucket.file(`vetDocs/${dog}/${id}/file.pdf`).save("서류", { contentType: "application/pdf", metadata: { metadata: { by } } });
    }
    // 예전에 빠진 강아지(나는 가족이 아님)의 서류도 같은 선택을 따른다
    await adb.doc(`dogs/${dog}-old`).set({ name: "예전", members: [B.uid] });
    await adb.doc(`dogs/${dog}-old/vetDocs/mine`).set({ kind: "기타", date: "2026-05-01", storagePath: `vetDocs/${dog}-old/mine/file.pdf`, by: A.uid, createdAt: new Date() });
    await bucket.file(`vetDocs/${dog}-old/mine/file.pdf`).save("서류", { contentType: "application/pdf", metadata: { metadata: { by: A.uid } } });
    // 파일이 없는 문서(올리다 만 것)가 있어도 멈추지 않는다
    await adb.doc(`dogs/${dog}/vetDocs/nofile`).set({ kind: "기타", date: "2026-05-01", storagePath: `vetDocs/${dog}/nofile/file.pdf`, by: A.uid, createdAt: new Date() });
    await A.call("deleteAccount", { confirm: A.email, ...(vetDocs ? { vetDocs } : {}) });
    for (const id of ["mine", "nofile"]) assert.equal((await adb.doc(`dogs/${dog}/vetDocs/${id}`).get()).exists, stays, `${id} 문서 (${vetDocs})`);
    assert.equal((await bucket.file(`vetDocs/${dog}/mine/file.pdf`).exists())[0], stays, `파일 (${vetDocs})`);
    assert.equal((await adb.doc(`dogs/${dog}-old/vetDocs/mine`).get()).exists, stays, `예전 강아지 문서 (${vetDocs})`);
    assert.equal((await bucket.file(`vetDocs/${dog}-old/mine/file.pdf`).exists())[0], stays, `예전 강아지 파일 (${vetDocs})`);
    assert.equal((await adb.doc(`dogs/${dog}/vetDocs/mine2`).get()).get("by"), B.uid, "남의 서류는 그대로");
    assert.equal((await bucket.file(`vetDocs/${dog}/mine2/file.pdf`).exists())[0], true, "남의 파일은 그대로");
    assert.equal((await adb.collectionGroup("vetDocs").where("by", "==", A.uid).get()).size, 0, "uid 가 남지 않음");
  }
});

// 실제 탈퇴 본체(deleteAccountData)를 일부러 실패시킨다. 조회·파일 실패만 흉내 내고 나머지는 전부 에뮬레이터
async function seedLeaver(label, files = 3) {
  const A = await account(label);
  const B = await account(`${label}-가족`);
  const solo = adb.doc(`dogs/${label}-solo-${Date.now()}`);
  const shared = adb.doc(`dogs/${label}-shared-${Date.now()}`);
  await solo.set({ name: "혼자", members: [A.uid] });
  await solo.collection("records").doc("r").set({ by: A.uid, foodId: "f1", amountG: 10, at: new Date() });
  await shared.set({ name: "함께", members: [B.uid, A.uid] });
  await shared.collection("records").doc("r").set({ by: A.uid, foodId: "f1", amountG: 10, at: new Date() });
  for (let i = 0; i < files; i++) {
    const storagePath = `vetDocs/${shared.id}/v${i}/file.pdf`;
    await shared.collection("vetDocs").doc(`v${i}`).set({ kind: "기타", date: "2026-05-01", storagePath, by: A.uid, createdAt: new Date() });
    await bucket.file(storagePath).save("서류", { contentType: "application/pdf", metadata: { metadata: { by: A.uid } } });
  }
  return { A, B, solo, shared };
}
const authAlive = (uid) => require("firebase-admin/auth").getAuth(admin).getUser(uid).then(() => true, (e) => { if (e.code === "auth/user-not-found") return false; throw e; });
/** 파일을 nth 번째로 고칠 때 실패하는 가짜 버킷 — 나머지는 진짜 */
function failingBucket(nth) {
  let n = 0;
  return {
    deleteFiles: (o) => bucket.deleteFiles(o),
    getFiles: async (o) => {
      const [list] = await bucket.getFiles(o);
      return [list.map((f) => ({ metadata: f.metadata, setMetadata: (m) => (++n === nth ? Promise.reject(new Error("시험: 저장소 실패")) : f.setMetadata(m)) }))];
    },
  };
}

test("회원 탈퇴 — 색인이 없는 것처럼 조회 하나가 실패하면, 강아지·기록·서류·계정 모두 그대로 (7개 조회 각각)", opts, async () => {
  const { deleteAccountData, AUTHOR_FIELDS } = require("../lib/account.js");
  const { A, solo, shared } = await seedLeaver("probe", 1);
  const asked = new Set();
  for (const [g, f] of [...AUTHOR_FIELDS, ["vetDocs", "by"]]) {
    const probe = async (group, field, uid) => {
      asked.add(`${group}.${field}`);
      assert.equal(uid, A.uid);
      if (group === g && field === f) throw Object.assign(new Error("9 FAILED_PRECONDITION: index not ready"), { code: 9 });
    };
    await assert.rejects(deleteAccountData(A.uid, "delete", { probe }), (e) => e.code === "unavailable", `${g}.${f}`);
    assert.equal((await solo.get()).exists, true, `혼자 강아지 (${g}.${f})`);
    assert.equal((await solo.collection("records").doc("r").get()).exists, true);
    assert.equal((await shared.get()).get("members").includes(A.uid), true, "가족에서 안 빠짐");
    assert.equal((await shared.collection("records").doc("r").get()).get("by"), A.uid);
    assert.equal((await shared.collection("vetDocs").doc("v0").get()).get("by"), A.uid);
    assert.equal((await bucket.file(`vetDocs/${shared.id}/v0/file.pdf`).exists())[0], true);
    assert.equal((await adb.doc(`users/${A.uid}`).get()).exists, true);
    assert.equal(await authAlive(A.uid), true);
  }
  assert.equal(asked.size, 7);
});

test("회원 탈퇴 — 「남기기」로 파일을 바꾸다 실패하면 계정이 남고, 「지우기」로 바꿔 다시 하면 서류가 전부 지워진다", opts, async () => {
  const { deleteAccountData } = require("../lib/account.js");
  const { A, B, shared } = await seedLeaver("switch");
  await assert.rejects(deleteAccountData(A.uid, "keep", { bucket: failingBucket(2) }), /시험: 저장소 실패/);
  assert.equal(await authAlive(A.uid), true, "로그인 계정이 남아 다시 할 수 있다");
  assert.equal((await adb.doc(`users/${A.uid}`).get()).exists, true);
  const [first] = await bucket.file(`vetDocs/${shared.id}/v0/file.pdf`).getMetadata();
  assert.equal(first.metadata.by, "deleted-user", "첫 파일은 이미 바뀐 상태여야 의미 있는 시험");
  for (let i = 0; i < 3; i++) assert.equal((await shared.collection("vetDocs").doc(`v${i}`).get()).get("by"), A.uid, "문서는 아직 그대로라 다시 찾는다");
  await A.call("deleteAccount", { confirm: A.email, vetDocs: "delete" }); // 화면이 부르는 진짜 함수로 다시
  assert.equal((await shared.collection("vetDocs").get()).size, 0);
  assert.equal((await bucket.getFiles({ prefix: `vetDocs/${shared.id}/` }))[0].length, 0);
  assert.equal((await shared.collection("records").doc("r").get()).get("by"), "deleted-user");
  assert.deepEqual((await shared.get()).get("members"), [B.uid]);
  assert.equal(await authAlive(A.uid), false);
});

test("회원 탈퇴 — 「남기기」로 실패한 뒤 「남기기」로 다시 하면 이어서 끝난다 (두 번 바뀌거나 빠지는 것 없음)", opts, async () => {
  const { deleteAccountData } = require("../lib/account.js");
  const { A, solo, shared } = await seedLeaver("resume");
  await assert.rejects(deleteAccountData(A.uid, "keep", { bucket: failingBucket(3) }), /시험: 저장소 실패/);
  assert.equal((await solo.get()).exists, false, "혼자 강아지는 이미 지워진 상태에서 다시 한다");
  // 두 개는 이미 바뀌었다 → 다시 할 때는 남은 하나만 바꿔야 한다 (처음부터 다시 하면 시간 초과가 되풀이된다)
  const changed = [];
  const counting = {
    deleteFiles: (o) => bucket.deleteFiles(o),
    getFiles: async (o) => [(await bucket.getFiles(o))[0].map((f) => ({ metadata: f.metadata, setMetadata: (m) => { changed.push(f.name); return f.setMetadata(m); } }))],
  };
  await deleteAccountData(A.uid, "keep", { bucket: counting });
  assert.deepEqual(changed, [`vetDocs/${shared.id}/v2/file.pdf`]);
  for (let i = 0; i < 3; i++) {
    assert.equal((await shared.collection("vetDocs").doc(`v${i}`).get()).get("by"), "deleted-user");
    assert.equal((await bucket.file(`vetDocs/${shared.id}/v${i}/file.pdf`).getMetadata())[0].metadata.by, "deleted-user");
  }
  assert.equal((await adb.collectionGroup("vetDocs").where("by", "==", A.uid).get()).size, 0);
  assert.equal(await authAlive(A.uid), false);
});

test("강아지 삭제와 자동 급여가 겹쳐도 기록만 남지 않는다 (겹치게 20번)", opts, async () => {
  const { deleteDogData } = require("../lib/account.js");
  const { writeAutoRecord } = require("../lib/autoFeedWrite.js");
  let written = 0; // 한 번도 안 쓰면 겹친 적이 없는 빈 시험이다
  for (let n = 0; n < 20; n++) {
    const ref = adb.doc(`dogs/race-${n}-${Date.now()}`);
    await ref.set({ name: "겹침", members: ["solo"], inviteCode: "ZZZZZZ", dailyFeed: { foodId: "f1", amountG: 10, times: ["morning"], morningHour: 8, eveningHour: 19, setBy: "solo" } });
    for (let i = 0; i < 5; i++) await ref.collection("walks").doc(`w${i}`).set({ by: "solo", minutes: 5 });
    // 삭제가 도는 내내 자동 급여를 계속 시도한다
    let running = true;
    const feeding = (async () => { while (running) if (await writeAutoRecord(ref, "2026-11-29", 8, "morning").catch(() => false)) written++; })();
    await deleteDogData(ref.id, "solo").finally(() => { running = false; });
    await feeding;
    assert.equal((await ref.get()).exists, false);
    assert.equal((await ref.collection("records").get()).size, 0, `${n}번째: 강아지 없이 기록만 남음`);
  }
  assert.ok(written > 0, "자동 급여가 삭제와 겹쳐 실제로 쓴 적이 있어야 한다");
});

test("자동 급여 — 쓰기 직전의 주인으로 적고, 겹쳐도 한 번, 설정이 꺼졌거나 강아지가 없으면 안 쓴다", opts, async () => {
  const { writeAutoRecord } = require("../lib/autoFeedWrite.js");
  const feed = { foodId: "f1", amountG: 40, times: ["morning"], morningHour: 8, eveningHour: 19, setBy: "old-owner" };
  const ref = adb.doc(`dogs/auto-${Date.now()}`);
  await ref.set({ name: "콩이", members: ["new-owner"], dailyFeed: feed });
  await ref.get(); // 예약 함수가 목록을 읽은 시점
  await ref.update({ "dailyFeed.setBy": "new-owner" }); // 그 뒤 주인이 빠져 넘어감
  const wrote = await Promise.all([writeAutoRecord(ref, "2026-11-29", 8, "morning"), writeAutoRecord(ref, "2026-11-29", 8, "morning")]);
  assert.equal(wrote.filter(Boolean).length, 1, "겹쳐 돌아도 한 번");
  const rows = await ref.collection("records").get();
  assert.equal(rows.size, 1);
  assert.equal(rows.docs[0].get("by"), "new-owner");
  assert.equal(rows.docs[0].get("amountG"), 40);
  assert.equal(rows.docs[0].get("auto"), true);
  assert.equal(await writeAutoRecord(ref, "2026-11-29", 8, "morning"), false, "이미 있음");
  assert.equal(await writeAutoRecord(ref, "2026-11-30", 9, "morning"), false, "지금 끼니가 아님");
  const { FieldValue } = require("firebase-admin/firestore");
  await ref.update({ dailyFeed: FieldValue.delete() });
  assert.equal(await writeAutoRecord(ref, "2026-12-01", 8, "morning"), false, "꺼짐");
  const gone = adb.doc(`dogs/gone-${Date.now()}`);
  assert.equal(await writeAutoRecord(gone, "2026-11-29", 8, "morning"), false, "없는 강아지");
  assert.equal((await gone.collection("records").get()).size, 0);
});

test("회원 탈퇴 — 강아지 0마리여도 된다", opts, async () => {
  const A = await account("빈탈퇴");
  await A.call("deleteAccount", { confirm: A.email });
  assert.equal((await adb.doc(`users/${A.uid}`).get()).exists, false);
});

test("2026-11-29 H1 — 초대 코드를 틀리면 한 시간 5번에서 막히고, 「없음」·「겹침」을 가르지 않는다", opts, async () => {
  const A = await account("관리");
  const D = await account("대입");
  const ref = await addDoc(collection(A.db, "dogs"), {
    name: "콩", weightKg: 5, birthYm: "2022-03", neutered: false, walkMinPerDay: 20, members: [A.uid], createdAt: serverTimestamp(),
  });
  await updateDoc(doc(A.db, "users", A.uid), { dogs: [ref.id] });
  const { inviteCode } = await A.call("resetInviteCode", { dogId: ref.id });
  // 겹치는 코드(관리자 권한으로만 만들 수 있음)도 「없음」과 같은 답
  await adb.doc("dogs/dup1").set({ name: "x", members: ["u1"], inviteCode: "DUP234" });
  await adb.doc("dogs/dup2").set({ name: "y", members: ["u2"], inviteCode: "DUP234" });
  const messages = new Set();
  for (const code of ["ZZZZZ2", "ZZZZZ3", "DUP234", "ZZZZZ4", "ZZZZZ5"]) {
    try { await D.call("joinDog", { inviteCode: code }); assert.fail("통과하면 안 된다"); }
    catch (e) { assert.equal(codeOf(e), "not-found"); messages.add(e.message); }
  }
  assert.equal(messages.size, 1, "틀린 이유마다 다른 말이면 코드가 있는지 새어 나간다");
  // 6번째 — 맞는 코드라도 이번 시간엔 막힌다
  await rejects(D.call("joinDog", { inviteCode }), "resource-exhausted");
  assert.equal((await adb.doc(`dogs/${ref.id}`).get()).get("members").includes(D.uid), false);
  // 형식이 틀린 건 조회도 안 하고 횟수도 안 센다
  await rejects(D.call("joinDog", { inviteCode: "12" }), "invalid-argument");
});
