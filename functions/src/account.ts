// 가족에서 빠지기(leaveDog) · 회원 탈퇴(deleteAccount) — 2026-11-29 점검 B4 · 법 점검 M8.
//
// leaveDog: 예전엔 화면이 writeBatch 로 members 와 내 users.dogs 만 뺐다 → 자동 급여 주인(dailyFeed.setBy)이 나간 사람으로 남아
//   그 사람 이름으로 자동 기록이 계속 쌓였고, 그 사람 reminders 문서도 남았다. 내보내기(removeFamily)처럼 서버가 한 트랜잭션으로 정리한다.
//   규칙의 「화면에서 빠지기」 허용 줄은 지웠다 (firestore.rules dogs) — 정리 없이 빠지는 길이 남지 않게.
// deleteAccount: 「계정 삭제(탈퇴)」 화면(/me/delete — 도움말에서 들어온다, 2026-12-08). 순서와 이유는 함수 주석.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { getFirestore, FieldValue, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { getAuth } from "firebase-admin/auth";
import { accountPlan, canDelete, canLeave, DELETED_USER, DOG_REFERENCING_COLLECTIONS, dogStoragePrefix, feedOwnerAfterLeave, type AccountDog } from "./family";

const REGION = "asia-northeast3";

/**
 * 강아지 하나를 완전히 지운다 — deleteDog 과 deleteAccount 가 같이 쓴다.
 * 🔴 「나 혼자」 확인과 초대 코드 없애기를 한 트랜잭션으로 — 확인한 뒤 가족이 들어오면 그 가족의 강아지까지 지워진다.
 * 순서: 확인 + 초대 코드 없애기 → Storage → 가리키는 문서 → 개 문서·하위 전부. 중간에 실패해도 다시 부르면 이어서 지운다
 */
export async function deleteDogData(dogId: string, uid: string): Promise<void> {
  const db = getFirestore();
  const dogRef = db.doc(`dogs/${dogId}`);
  // 지우는 동안 누가 초대 코드로 들어오지 못하게 먼저 코드를 없앤다 (joinDog 은 코드로 찾는다)
  await db.runTransaction(async (tx) => {
    const dog = await tx.get(dogRef);
    const check = canDelete(dog.get("members"), uid);
    if (!check.ok) throw new HttpsError(check.code, check.message);
    // 자동 급여도 같이 끈다 — 안 그러면 하위 기록을 훑고 간 뒤 정각 자동 급여가 기록을 만들어, 강아지 없이 기록만 남을 수 있다 (2026-11-29 검토)
    tx.update(dogRef, { inviteCode: FieldValue.delete(), dailyFeed: FieldValue.delete() });
  });
  await getStorage().bucket().deleteFiles({ prefix: dogStoragePrefix(dogId) });
  for (const name of DOG_REFERENCING_COLLECTIONS) {
    const refs = await db.collection(name).where("dogId", "==", dogId).get();
    const writer = db.bulkWriter();
    refs.docs.forEach((d) => void writer.delete(d.ref));
    await writer.close();
  }
  await db.recursiveDelete(dogRef);
}

/** 트랜잭션 안에서 uid 를 그 강아지 가족에서 뺀다 — members · 자동 급여 주인 · 내 users.dogs · 내 기록 알림 */
async function leaveInTx(tx: Transaction, dogRef: DocumentReference, uid: string) {
  const dog = await tx.get(dogRef);
  if (!dog.exists) throw new HttpsError("not-found", "강아지를 찾을 수 없어요.");
  const members = dog.get("members");
  const check = canLeave(members, uid);
  if (!check.ok) throw new HttpsError(check.code, check.message);
  const nextOwner = feedOwnerAfterLeave(members as string[], uid, dog.get("dailyFeed.setBy"));
  tx.update(dogRef, { members: FieldValue.arrayRemove(uid), ...(nextOwner ? { "dailyFeed.setBy": nextOwner } : {}) });
  tx.set(dogRef.firestore.doc(`users/${uid}`), { dogs: FieldValue.arrayRemove(dogRef.id) }, { merge: true });
  tx.delete(dogRef.firestore.doc(`reminders/${uid}_${dogRef.id}`));
}

/** 가족 강아지에 남은 기록에서 uid 가 들어가는 칸 (병원 서류는 파일이 있어 따로). 🔴 새로 uid 를 저장하는 칸이 생기면 여기와 firestore.indexes.json 에도 */
export const AUTHOR_FIELDS = [
  ["records", "by"], ["records", "cancelledBy"], ["weights", "by"], ["walks", "by"], ["vaccines", "by"], ["scoops", "by"],
] as const;
const AUTHOR_PAGE = 300;

/** 탈퇴할 때 내가 올린 병원 서류를 어떻게 할지. 값이 없으면(예전 화면 — 「기록은 남는다」고 안내했다) 남긴다. 다른 값은 거절 */
export function vetDocsChoice(v: unknown): "delete" | "keep" | null {
  if (v === undefined || v === null) return "keep";
  return v === "delete" || v === "keep" ? v : null;
}

const mineIn = (group: string, field: string, uid: string) => getFirestore().collectionGroup(group).where(field, "==", uid);

/** 🔴 아무것도 지우기 전에 — uid 를 찾는 컬렉션 그룹 조회가 다 되는지(색인). 하나라도 안 되면 여기서 멈춘다: 나중에 실패하면 uid 가 남은 채 되돌릴 수 없다 */
type Probe = (group: string, field: string, uid: string) => Promise<unknown>;
const probeQuery: Probe = (group, field, uid) => mineIn(group, field, uid).limit(1).get();
async function checkAuthorQueries(uid: string, probe: Probe): Promise<void> {
  try {
    await Promise.all([...AUTHOR_FIELDS, ["vetDocs", "by"] as const].map(([group, field]) => probe(group, field, uid)));
  } catch (e) {
    logger.error("deleteAccount 준비 조회 실패 — 아무것도 지우지 않고 멈춤", { err: String(e).slice(0, 300) });
    throw new HttpsError("unavailable", "지금은 탈퇴를 처리할 수 없어요. 잠시 뒤 다시 해 주세요.");
  }
}

/**
 * 가족 강아지(예전에 빠진 강아지 포함)에 남은 내 uid 를 「탈퇴한 가족」 표식으로 바꾼다 (2026-11-29 진기). 되돌릴 수 없다.
 * 바뀐 문서는 조회에서 빠지므로 빌 때까지 되풀이한다 — 중간에 실패해도 다시 부르면 남은 것부터 이어진다.
 * 쓰기가 하나라도 실패하면 던진다 → 로그인 계정이 남아 다시 시도할 수 있다
 * 병원 서류 「남기기」는 두 단계 — ① 파일을 전부 바꾸고 ② 문서를 한꺼번에(300개씩) 바꾼다. ① 에서 실패하면 문서에 uid 가 그대로라
 * 「지우기」로 바꿔 다시 해도 전부 찾는다 (전엔 서류마다 파일 → 문서라, 이미 바뀐 서류는 못 찾았다). ② 뒤에 실패하면 여전히 못 바꾼다
 */
async function clearAuthor(uid: string, vetDocs: "delete" | "keep", bucket: Bucket): Promise<{ records: number; vetDocs: number }> {
  let records = 0, docs = 0;
  for (const [group, field] of AUTHOR_FIELDS) {
    for (;;) {
      const snap = await mineIn(group, field, uid).limit(AUTHOR_PAGE).get();
      if (snap.empty) break;
      const batch = getFirestore().batch();
      snap.docs.forEach((d) => batch.update(d.ref, { [field]: DELETED_USER }));
      await batch.commit();
      records += snap.size;
    }
  }
  for (;;) {
    const mine = (await mineIn("vetDocs", "by", uid).select().get()).docs.map((d) => d.ref); // 문서 자리만
    if (mine.length === 0) break;
    for (const ref of mine) {
      const dogId = ref.parent.parent?.id;
      if (!dogId) throw new Error("병원 서류 자리를 알 수 없음");
      // 파일 자리는 문서에 적힌 값이 아니라 문서 자리에서 만든다 (다른 파일을 건드리지 않게). 파일 먼저 — 실패하면 문서로 다시 찾는다
      const prefix = `${dogStoragePrefix(dogId)}${ref.id}/`;
      if (vetDocs === "delete") {
        await bucket.deleteFiles({ prefix });
        await ref.delete();
      } else {
        const [files] = await bucket.getFiles({ prefix });
        // PATCH 라 by 만 바뀌고 다른 정보는 합쳐져 남는다 (구글 문서 「merged into the data for the parent object」 docs.cloud.google.com/storage/docs/json_api/v1/how-tos/performance)
        // 이미 바꾼 파일은 건너뛴다 — 서류가 아주 많아 시간 초과가 나도 다시 누르면 이어진다
        for (const file of files) if (file.metadata.metadata?.by !== DELETED_USER) await file.setMetadata({ metadata: { by: DELETED_USER } });
      }
    }
    if (vetDocs === "keep") {
      for (let i = 0; i < mine.length; i += AUTHOR_PAGE) {
        const batch = getFirestore().batch();
        mine.slice(i, i + AUTHOR_PAGE).forEach((ref) => batch.update(ref, { by: DELETED_USER }));
        await batch.commit();
      }
    }
    docs += mine.length;
  }
  return { records, vetDocs: docs };
}

function dogIdFrom(data: unknown): string {
  const dogId = String((data as { dogId?: unknown })?.dogId ?? "");
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(dogId)) throw new HttpsError("invalid-argument", "강아지를 찾을 수 없어요.");
  return dogId;
}

/** 「내 목록에서 빼기」 — 관리자가 아닌 가족만 (관리자는 넘기기 / 혼자면 deleteDog) */
export const leaveDog = onCall({ region: REGION }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const db = getFirestore();
  const dogRef = db.doc(`dogs/${dogIdFrom(request.data)}`);
  await db.runTransaction((tx) => leaveInTx(tx, dogRef, uid));
  return { ok: true };
});

/** 확인 칸에 적은 글자가 내 이메일이나 이름과 같은가 — 앞뒤 공백 무시, 이메일은 대소문자 무시 */
export function confirmMatches(typed: unknown, email: string | undefined, name: string | undefined): boolean {
  const t = typeof typed === "string" ? typed.trim() : "";
  if (!t) return false;
  return (!!email && t.toLowerCase() === email.trim().toLowerCase()) || (!!name && t === name.trim());
}

/**
 * 회원 탈퇴 (2026-11-29 법 점검 M8). 화면이 확인 칸(이메일 또는 이름)을 받아 부른다. 되돌릴 수 없다.
 *  ① 계획: 내가 멤버인 강아지 전부(members array-contains — users.dogs 에 빠진 것도)를 보고, 관리자인데 가족이 있는 강아지가 있으면 🔴 전부 멈춤
 *  ② 혼자인 강아지 → deleteDogData (deleteDog 과 같음) · 가족 강아지 → 빠지기 (leaveDog 과 같은 정리)
 *  ③ 공용 제품(foods, createdBy == 나): 다른 사람이 기록·병원 양·자동 급여·「자주 주는 것」에 쓰면 남기고 등록자만 지움, 아무도 안 쓰면 삭제
 *     (기록 검사는 records 컬렉션 그룹 foodId 색인 — firestore.indexes.json. 색인이 없으면 안전하게 「남기고 등록자만 지움」)
 *  ④ 의견(feedback): 내용은 남기고 보낸 사람(by)만 지움 · 실험실 대화(callLab) · 기록 알림(reminders) · 사용 횟수(usage/{uid}) 삭제
 *  ⑤ 가족 강아지(예전에 빠진 강아지 포함)에 남은 기록의 uid → 「탈퇴한 가족」 표식, 내가 올린 병원 서류는 고른 대로 삭제 또는 표식 (clearAuthor)
 *     빠지기(②)보다 뒤, 거의 마지막에 — 빠지는 순간 돌던 자동 급여가 예전 uid 로 기록을 하나 더 남길 수 있어서
 *  ⑥ users/{uid} 와 그 아래(pushTokens 알림 토큰) 삭제 → ⑦ 마지막에 로그인 계정(Auth) 삭제
 * 가족 강아지에 내가 남긴 기록은 가족의 기록이라 남고 누가 남겼는지만 지운다 (화면 「탈퇴한 가족」) — 처리방침 3항.
 * 중간에 실패하면 Auth 계정이 남아 있으니 다시 눌러 이어서 지울 수 있다 (모든 단계가 다시 해도 안전)
 */
export const deleteAccount = onCall({ region: REGION, timeoutSeconds: 540, memory: "512MiB" }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const token = request.auth!.token as { email?: string; name?: string };
  if (!confirmMatches(request.data?.confirm, token.email, token.name)) {
    throw new HttpsError("invalid-argument", "확인 칸에 내 이메일이나 이름을 똑같이 적어 주세요.");
  }
  const vetDocs = vetDocsChoice(request.data?.vetDocs);
  if (!vetDocs) throw new HttpsError("invalid-argument", "병원 서류를 지울지 남길지 다시 골라 주세요.");
  return deleteAccountData(uid, vetDocs);
});

type Bucket = ReturnType<ReturnType<typeof getStorage>["bucket"]>;

/** 탈퇴 본체 — 확인 칸은 위 deleteAccount 가 먼저 본다. 🔴 함수로 내보내지 않는다(index.ts 에 없음). deps 는 시험에서 조회·파일 실패를 만들 때만 */
export async function deleteAccountData(uid: string, vetDocs: "delete" | "keep", deps: { probe?: Probe; bucket?: Bucket } = {}) {
  const db = getFirestore();

  // ① 계획
  const mine = await db.collection("dogs").where("members", "array-contains", uid).get();
  const dogs: AccountDog[] = mine.docs.map((d) => ({ id: d.id, name: String(d.get("name") ?? "강아지"), members: (d.get("members") as string[]) ?? [] }));
  const plan = accountPlan(dogs, uid);
  if (plan.blocked.length > 0) {
    throw new HttpsError("failed-precondition", `${plan.blocked.join(", ")}의 관리자예요. 「건강」에서 그 강아지의 「가족」 화면으로 가서 먼저 다른 가족에게 관리자를 넘겨 주세요.`, { reason: "manager", dogs: plan.blocked });
  }
  await checkAuthorQueries(uid, deps.probe ?? probeQuery);

  // ② 강아지
  // 빠지기 먼저 — 그사이 내가 관리자가 됐으면 여기서 멈춘다. 되돌릴 수 없는 삭제는 그다음
  for (const dogId of plan.leave) await db.runTransaction((tx) => leaveInTx(tx, db.doc(`dogs/${dogId}`), uid));
  for (const dogId of plan.remove) await deleteDogData(dogId, uid);
  // 예전 방식(화면에서 빠지기)으로 이미 나간 강아지에 남은 자동 기록 주인도 관리자에게 (점검 B4 의 남은 데이터)
  for (const d of (await db.collection("dogs").where("dailyFeed.setBy", "==", uid).get()).docs) {
    const owner = (d.get("members") as string[] | undefined)?.find((m) => m !== uid);
    if (owner) await d.ref.update({ "dailyFeed.setBy": owner });
  }

  // ③ 공용 제품
  const foods = await db.collection("foods").where("createdBy", "==", uid).get();
  let kept = 0, removed = 0;
  for (const food of foods.docs) {
    if (await foodInUse(food.id, uid)) { await food.ref.update({ createdBy: DELETED_USER }); kept++; }
    else { await food.ref.delete(); removed++; }
  }

  // ④ 의견 · 실험실 · 알림 · 사용 횟수
  const writer = db.bulkWriter();
  (await db.collection("feedback").where("by", "==", uid).get()).docs.forEach((d) => void writer.update(d.ref, { by: DELETED_USER }));
  (await db.collection("callLab").where("uid", "==", uid).get()).docs.forEach((d) => void writer.delete(d.ref));
  (await db.collection("reminders").where("uid", "==", uid).get()).docs.forEach((d) => void writer.delete(d.ref));
  await writer.close();
  await db.recursiveDelete(db.doc(`usage/${uid}`));

  // ⑤ 가족 강아지에 남은 내 uid 와 병원 서류
  const cleared = await clearAuthor(uid, vetDocs, deps.bucket ?? getStorage().bucket());

  // ⑥ 내 문서와 알림 토큰 → ⑦ 로그인 계정
  await db.recursiveDelete(db.doc(`users/${uid}`));
  await getAuth().deleteUser(uid).catch((e: unknown) => {
    if ((e as { code?: string })?.code !== "auth/user-not-found") throw e;
  });
  logger.info("deleteAccount", { removedDogs: plan.remove.length, leftDogs: plan.leave.length, foodsKept: kept, foodsRemoved: removed, authorCleared: cleared.records, vetDocs: cleared.vetDocs, vetDocsChoice: vetDocs });
  return { ok: true, removedDogs: plan.remove.length, leftDogs: plan.leave.length };
}

/** 이 제품을 누가 쓰고 있나 — 기록 · 병원 양 · 자동 급여 · 남의 「자주 주는 것」 (탈퇴하는 사람 혼자인 강아지는 ②에서 이미 지워져 안 걸린다) */
async function foodInUse(foodId: string, uid: string): Promise<boolean> {
  const db = getFirestore();
  const [vet, feed, saved] = await Promise.all([
    db.collection("dogs").where("vetPlan.foodId", "==", foodId).limit(1).get(),
    db.collection("dogs").where("dailyFeed.foodId", "==", foodId).limit(1).get(),
    db.collection("users").where("frequentFoodIds", "array-contains", foodId).limit(2).get(),
  ]);
  if (!vet.empty || !feed.empty || saved.docs.some((d) => d.id !== uid)) return true;
  try {
    return !(await db.collectionGroup("records").where("foodId", "==", foodId).limit(1).get()).empty;
  } catch (e) {
    // 컬렉션 그룹 색인이 아직 없으면(FAILED_PRECONDITION) 쓰는 중으로 본다 — 지우는 것보다 남기는 게 안전하다
    logger.warn("foodInUse 색인 없음 — 남김", { err: String(e).slice(0, 200) });
    return true;
  }
}
