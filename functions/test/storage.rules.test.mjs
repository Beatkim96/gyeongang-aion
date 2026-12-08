// Cloud Storage 규칙 검증 (2026-11-25 병원 기록 보관) — 에뮬레이터 위에서 「누가 뭘 못 하는지」.
// 실행: npm run test:storage-rules  (Storage 규칙이 Firestore dogs.members 를 보므로 firestore·storage 에뮬레이터 둘 다 띄운다)
// rules.test.mjs 와 같은 원칙: 허용 하나마다 그걸 깨는 거부를 같이 둔다.
import { test as nodeTest, before as nodeBefore, after as nodeAfter, beforeEach as nodeBeforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";
import { ref, uploadBytes, getBytes, deleteObject } from "firebase/storage";

// 에뮬레이터 없이 `npm test` 로 돌면 전부 skip
const HAS_EMULATOR = !!process.env.FIREBASE_STORAGE_EMULATOR_HOST && !!process.env.FIRESTORE_EMULATOR_HOST;
const SKIP = { skip: "Storage·Firestore 에뮬레이터 없음 — npm run test:storage-rules 로 실행" };
const test = (name, fn) => (HAS_EMULATOR ? nodeTest(name, fn) : nodeTest(name, SKIP, fn));
const before = (fn) => HAS_EMULATOR && nodeBefore(fn);
const after = (fn) => HAS_EMULATOR && nodeAfter(fn);
const beforeEach = (fn) => HAS_EMULATOR && nodeBeforeEach(fn);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ME = "uid-me";
const FAMILY = "uid-family";
const OTHER = "uid-other";
const DOG = "dog1";
const PATH = `vetDocs/${DOG}/v1/file.jpg`;
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const meta = (by = ME, contentType = "image/jpeg") => ({ contentType, customMetadata: { by } });

let env;
before(async () => {
  const rules = (f) => readFileSync(join(ROOT, f), "utf8");
  env = await initializeTestEnvironment({
    projectId: "demo-gyeongang",
    firestore: { rules: rules("firestore.rules") },
    storage: { rules: rules("storage.rules") },
  });
});
after(async () => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.clearStorage();
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), "dogs", DOG), { name: "콩이", weightKg: 8, members: [ME, FAMILY], inviteCode: "ABC123" }));
});

const st = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).storage();
const put = (uid, path = PATH, data = JPG, m = meta(uid)) => uploadBytes(ref(st(uid), path), data, m);
// 2026-11-29 M4 — 올리기 전에 같은 자리 vetDocs 문서가 있어야 한다 (화면은 문서를 먼저 쓴다). 시험에선 규칙 없이 심는다
const seedDoc = (docId, by = ME, file = "file.jpg", dogId = DOG) => env.withSecurityRulesDisabled((ctx) =>
  setDoc(doc(ctx.firestore(), "dogs", dogId, "vetDocs", docId), { kind: "진단서", date: "2026-11-20", storagePath: `vetDocs/${dogId}/${docId}/${file}`, by, createdAt: new Date() }));

test("올리기 — 멤버 · 본인 by · jpg(JPEG)/pdf(PDF) 만", async () => {
  for (const id of ["v1", "v3", "v4", "v5", "v6", "v7"]) await seedDoc(id, id === "v5" ? FAMILY : ME);
  await seedDoc("v2", FAMILY, "file.pdf"); await seedDoc("v8", ME, "file.png"); await seedDoc("v9", ME, "file.pdf");
  await assertSucceeds(put(ME));
  await assertSucceeds(put(FAMILY, `vetDocs/${DOG}/v2/file.pdf`, JPG, meta(FAMILY, "application/pdf")));
  await assertFails(put(OTHER, `vetDocs/${DOG}/v3/file.jpg`)); // 멤버 아님
  await assertFails(put(null, `vetDocs/${DOG}/v4/file.jpg`, JPG, meta("x")));
  await assertFails(put(ME, `vetDocs/${DOG}/v5/file.jpg`, JPG, meta(FAMILY))); // 남의 이름으로
  await assertFails(put(ME, `vetDocs/${DOG}/v6/file.jpg`, JPG, { contentType: "image/jpeg" })); // by 없음
  await assertFails(put(ME, `vetDocs/${DOG}/v7/file.jpg`, JPG, meta(ME, "image/png"))); // 이름과 형식이 다름
  await assertFails(put(ME, `vetDocs/${DOG}/v8/file.png`, JPG, meta(ME, "image/png")));
  await assertFails(put(ME, `vetDocs/${DOG}/v9/file.pdf`, JPG, meta(ME, "text/html")));
  await assertFails(put(ME, `vetDocs/dog-x/v10/file.jpg`)); // 없는(멤버 아닌) 강아지
  await assertFails(put(ME, `labels/${ME}/a.jpg`)); // 다른 경로는 닫힘
});

test("올리기 — 10MB 넘으면 안 된다", async () => {
  await seedDoc("big", ME, "file.pdf"); await seedDoc("v1");
  await assertFails(put(ME, `vetDocs/${DOG}/big/file.pdf`, new Uint8Array(10 * 1024 * 1024 + 1), meta(ME, "application/pdf")));
  await assertSucceeds(put(ME));
  // 덮어쓰기(같은 자리 두 번째 업로드)는 운영에선 update → 거절이지만, Storage 에뮬레이터는 create 로 봐서 통과시킨다 (11/25 확인) — 여기선 검사하지 않는다
});

test("읽기 — 멤버(가족 포함)만", async () => {
  await env.withSecurityRulesDisabled((ctx) => uploadBytes(ref(ctx.storage(), PATH), JPG, meta(ME)));
  await assertSucceeds(getBytes(ref(st(ME), PATH)));
  await assertSucceeds(getBytes(ref(st(FAMILY), PATH)));
  await assertFails(getBytes(ref(st(OTHER), PATH)));
  await assertFails(getBytes(ref(st(null), PATH)));
});

test("2026-11-29 M4 — 문서 없이 · 남의 문서 자리 · 문서와 다른 파일 이름으로는 못 올린다 (점검 s1·s2 재현)", async () => {
  await assertFails(put(ME, `vetDocs/${DOG}/nodoc/file.jpg`)); // s1: 문서 없이 아무 docId 로
  await assertFails(put(ME, `vetDocs/${DOG}/nodoc2/file.pdf`, new Uint8Array(9.9 * 1024 * 1024), meta(ME, "application/pdf"))); // s2: 9.9MB 쌓기
  await seedDoc("famdoc", FAMILY);
  await assertFails(put(ME, `vetDocs/${DOG}/famdoc/file.jpg`)); // 가족이 쓴 문서 자리에 내가 올리기
  await seedDoc("jpgdoc", ME, "file.jpg");
  await assertFails(put(ME, `vetDocs/${DOG}/jpgdoc/file.pdf`, JPG, meta(ME, "application/pdf"))); // 문서는 jpg 인데 pdf 로
  await assertSucceeds(put(ME, `vetDocs/${DOG}/jpgdoc/file.jpg`));
});

test("2026-11-29 M2 — 빠진 사람이 올린 파일은 관리자가 지운다, 관리자 아닌 가족·아직 가족인 사람 것은 안 된다", async () => {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY, OTHER] }, { merge: true }));
  await env.withSecurityRulesDisabled((ctx) => uploadBytes(ref(ctx.storage(), PATH), JPG, meta(FAMILY)));
  await assertFails(deleteObject(ref(st(ME), PATH))); // 아직 가족인 사람 것 — 관리자도 안 됨
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, OTHER] }, { merge: true })); // FAMILY 가 빠짐
  await assertFails(deleteObject(ref(st(OTHER), PATH))); // 관리자 아닌 가족은 안 됨
  await assertFails(deleteObject(ref(st(FAMILY), PATH))); // 빠진 본인도 안 됨 (멤버 아님)
  await assertSucceeds(deleteObject(ref(st(ME), PATH))); // 관리자(members[0])
});

test("지우기 — 올린 본인만, 멤버에서 빠지면 못 지운다", async () => {
  await env.withSecurityRulesDisabled((ctx) => uploadBytes(ref(ctx.storage(), PATH), JPG, meta(ME)));
  await assertFails(deleteObject(ref(st(FAMILY), PATH)));
  await assertFails(deleteObject(ref(st(OTHER), PATH)));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "dogs", DOG), { members: [FAMILY] }, { merge: true }));
  await assertFails(deleteObject(ref(st(ME), PATH)));
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "dogs", DOG), { members: [ME, FAMILY] }, { merge: true }));
  await assertSucceeds(deleteObject(ref(st(ME), PATH)));
});
