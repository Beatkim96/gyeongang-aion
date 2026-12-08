// 견강하게 서버 함수 — 진기 담당 (백엔드)
//
// 왜 서버인가: AI 키가 브라우저로 가면 누구나 꺼내 쓴다. 키는 Secret Manager 에만 두고 이 함수가 대신 부른다.
// 사진은 저장하지 않는다 (스펙 3절) — 읽고 수치만 돌려준다. foods 저장은 사용자가 확인·수정한 뒤 화면에서 한다.
import "./globalOptions"; // 🔴 맨 처음 — 전역 옵션(인스턴스 상한)을 다른 모듈보다 먼저 (globalOptions.ts)
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { dueSlots, seoulDayHour, type DailyFeed } from "./autoFeed";
import { writeAutoRecord } from "./autoFeedWrite";
import { defineSecret } from "firebase-functions/params";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { isDeadTokenError, recipients, recordPush, reminderPush, REMINDER_WINDOW_H, shouldNotifyRecord, shouldRemind, walkPush, type PushText } from "./notify";
import Anthropic from "@anthropic-ai/sdk";
import { ALLOWED_MIME, type AllowedMime, readLabel as readLabelCore, isUnbilledFailure, labelFailure, imageMime } from "./label";
import { foodNameKey } from "./shared/foodKey";
import { canDelete, canManage, canRemove, hourKey, inviteCodeFrom, JOIN_FAILED_MESSAGE, joinTryCheck, transferredMembers } from "./family";
import { globalBudgetError, globalBudgetOk, globalUsagePath, labelReadsLimit } from "./globalBudget";
import { deleteDogData } from "./account";
import { randomBytes } from "node:crypto";
import { groupByDog, noticeId, noticesForDog, vaccinePush } from "./vaccines";
import type { Food, FoodKind, FoodMatch } from "./shared/types";

initializeApp();
const db = getFirestore();

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
const REGION = "asia-northeast3"; // 서울 — Firestore 와 같은 곳
// 한 사람 하루 상한 (서울 날짜 기준). null = 제한 없음.
// 11/26 운영 안전장치 — 시범 기간엔 무제한이었고(11/19 진기, API 키 여유), 남용 상한은 넉넉하게 20 (보통 사용자는 하루 1~3장).
// 10/31 결정은 3장이었다 (30장이면 1,000명에서 콘솔 한도 $50 초과, docs/business 수익구조) — 정식 출시 때 다시 정할 것.
// 횟수는 계속 센다 (비용 기록이 실험 보고서 근거). 이용 안내 8번 「서비스의 변경과 중단」(TermsPage)에 「하루 20장까지」라고 적혀 있으니 바꾸면 같이 고친다
const DAILY_LABEL_READS: number | null = 20;
const MAX_BASE64 = 7_000_000; // 약 5MB 사진. 폰 사진은 화면에서 줄여서 보내는 게 기본

/**
 * 예약 함수용 — 항목을 size 개씩 묶어 동시에 처리한다 (2026-11-29 점검 B16: 강아지마다 차례로 await 해서
 * 사용자가 늘면 기본 60초를 넘길 수 있었다). fn 안의 실패는 fn 이 잡는다 (한 마리 때문에 나머지가 멈추지 않게)
 */
async function inChunks<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}
const TICK_CHUNK = 20;

// 서버는 UTC 라 그냥 쓰면 한국 날짜와 하루 어긋난다
const seoulDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

/** 성분표 사진 → 수치 (스펙 5절 readLabel) */
export const readLabel = onCall(
  // concurrency 5 (2026-11-29 보안 점검 L7) — 요청 하나가 7MB base64 + 디코딩 버퍼를 들고 있어서, 기본 80 이 몰리면 512MiB 가 넘쳐 인스턴스가 죽을 수 있었다.
  // 인스턴스 10개(globalOptions) × 5 = 동시 50. 넘치면 429 로 바로 실패한다
  { region: REGION, secrets: [ANTHROPIC_API_KEY], memory: "512MiB", timeoutSeconds: 120, concurrency: 5 },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");

    const imageBase64 = typeof request.data?.imageBase64 === "string" ? request.data.imageBase64 : "";
    const claimedMime = request.data?.mimeType as AllowedMime;
    if (!imageBase64) throw new HttpsError("invalid-argument", "사진이 없어요.", { reason: "photo" });
    if (!ALLOWED_MIME.includes(claimedMime)) throw new HttpsError("invalid-argument", "JPG·PNG·WEBP 사진만 올릴 수 있어요.", { reason: "photo" });
    if (imageBase64.length > MAX_BASE64) throw new HttpsError("invalid-argument", "사진이 너무 커요. 조금 줄여서 다시 올려주세요.", { reason: "photo" });
    // 🔴 2026-11-29 보안 점검 L2 — AI 를 부르기 「전에」 사진이 실제로 열리는지 본다. 깨진 base64 는 여기서 끝(횟수·AI 호출 없음).
    //    형식은 사진 자체에서 읽는다 (화면이 jpeg 라고 보낸 png 를 그대로 보내면 Anthropic 이 400 으로 거절한다)
    const mimeType = await imageMime(imageBase64);
    if (!mimeType) throw new HttpsError("invalid-argument", "사진을 열 수 없어요. 다른 사진으로 해 주세요.", { reason: "photo" });

    // 하루 횟수 — 트랜잭션으로 먼저 한 칸 잡는다 (동시에 여러 번 눌러도 못 넘게). 전체 하루 예산(globalBudget.ts · M3)도 같은 트랜잭션에서
    const day = seoulDay.format(new Date());
    const usageRef = db.doc(`usage/${uid}/days/${day}`);
    const globalRef = db.doc(globalUsagePath(day));
    await db.runTransaction(async (tx) => {
      const [snap, global] = await Promise.all([tx.get(usageRef), tx.get(globalRef)]);
      const used: number = snap.exists ? (snap.data()!.labelReads ?? 0) : 0;
      const readLimit = labelReadsLimit(day, DAILY_LABEL_READS);
      if (readLimit !== null && used >= readLimit) {
        throw new HttpsError("resource-exhausted", `성분표는 하루 ${readLimit}장까지 읽을 수 있어요. 오늘은 다 썼으니 내일 다시 찍어 주세요.`, { reason: "limit" });
      }
      if (!globalBudgetOk(global.data(), day)) throw globalBudgetError();
      tx.set(usageRef, { labelReads: used + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      tx.set(globalRef, { aiCalls: FieldValue.increment(1), labelReads: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    });

    const client = new Anthropic({ apiKey: ANTHROPIC_API_KEY.value() });
    try {
      const result = await readLabelCore(client, imageBase64, mimeType);
      // 같은 제품이 이미 foods 에 있으면 같이 돌려준다 — 화면이 「이미 등록된 제품이에요」 로 재사용을 권할 수 있게 (2026-10-05).
      // AI 호출은 이미 끝났으니 비용 절감은 아니고 중복 등록 방지. 호출 전에 피하려면 화면 5 의 nameKey 검색을 먼저 쓴다
      result.existing = await findExistingFoods(result.productName);
      // 비용·속도 기록 — 실험 보고서에 실사용 수치로 쓴다 (사진은 안 남김)
      await usageRef.set(
        {
          labelCostKrw: FieldValue.increment(result.meta.costKrw),
          labelFallbacks: FieldValue.increment(result.meta.fallback ? 1 : 0),
        },
        { merge: true },
      );
      await globalRef.set({ aiCostKrw: FieldValue.increment(result.meta.costKrw) }, { merge: true });
      return result;
    } catch (e) {
      // 원인을 남긴다 (2026-11-19 영문 실험 — 같은 사진에서 매번 「읽지 못했어요」가 났는데 로그에 이유가 없었다). 사진·키는 남기지 않는다
      logger.error("readLabel 실패", {
        kind: e instanceof Anthropic.APIError ? `api_${e.status}` : e instanceof Error ? e.name : typeof e,
        detail: e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300), // 「message」는 로거가 덮어써서 못 씀
      });
      // 요청이 Anthropic 에 닿기 전·닿아서 거절된 실패(API 오류)만 횟수를 돌려준다.
      // 응답을 받은 뒤의 실패(거절 응답·읽기 결과 해석 실패)는 이미 과금됐으니 돌려주지 않는다 —
      // 돌려주면 일부러 실패하는 사진으로 하루 상한을 우회해 비용을 올릴 수 있었다 (2026-10-18 점검)
      if (isUnbilledFailure(e)) {
        await usageRef.set({ labelReads: FieldValue.increment(-1) }, { merge: true });
        await globalRef.set({ aiCalls: FieldValue.increment(-1), labelReads: FieldValue.increment(-1) }, { merge: true });
      }
      const f = labelFailure(e);
      throw new HttpsError(f.code, f.message, { reason: f.reason });
    }
  },
);

/** 병원 기록 옮겨 적기 (2026-11-25) — 본체는 vetDocs.ts */
export { readVetDoc } from "./vetDocs";
export { callLabAccess, callLabTurn } from "./callLab";
/** 가족에서 빠지기 · 회원 탈퇴 (2026-11-29 점검 B4 · 법 점검 M8) — 본체는 account.ts */
export { leaveDog, deleteAccount } from "./account"; // A5-2 AI 전화 실험실 — 허용 uid(callLabConfig.ts)만

/** nameKey 가 같은 foods 최대 3개. 키가 비면(제품명 못 읽음) 빈 배열 */
async function findExistingFoods(productName: string | null): Promise<FoodMatch[]> {
  const key = foodNameKey(productName);
  if (!key) return [];
  // 사람 음식은 후보에서 뺀다 — 이름이 같은 「사람 음식」 문서를 고르면 사료가 사람 음식으로 기록됐다 (2026-10-18 점검 L3, 11/26 고침)
  const snap = await db.collection("foods").where("nameKey", "==", key).limit(6).get();
  return snap.docs.filter((d) => d.get("kind") !== "human").slice(0, 3).map((d) => {
    const f = d.data() as Food;
    return {
      foodId: d.id,
      productName: f.productName,
      brand: f.brand ?? null,
      kind: f.kind,
      kcalPerKg: f.kcalPerKg ?? null,
      kcalEstimated: f.kcalEstimated ?? null,
      createdBy: f.createdBy,
    };
  });
}

/**
 * 6자리 코드로 가족 합류 — 멤버가 아니면 개 문서를 못 읽으니(규칙) 서버가 대신 찾아서 넣어 준다.
 * 🔴 2026-11-29 보안 점검 H1 — 시도 횟수 상한(family.ts joinTryCheck: 한 시간 5번 · 하루 10번). 시도를 먼저 한 칸 잡고, 합류하면 돌려준다.
 *    틀렸을 땐 「없음」·「겹침」을 가리지 않고 같은 말(JOIN_FAILED_MESSAGE) — 코드가 있는지 새지 않게.
 *    2차 방어는 App Check 강제(12/19 예정). 코드 형식(6자리)은 그대로 — 화면·안내문·가족 카톡 습관을 안 바꾸려고. 상한이 있으면 6자리로 충분하다
 */
export const joinDog = onCall({ region: REGION }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const code = String(request.data?.inviteCode ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new HttpsError("invalid-argument", "초대 코드는 6자리예요.");

  const { day, hour } = seoulDayHour(new Date());
  const usageRef = db.doc(`usage/${uid}/days/${day}`);
  const hk = hourKey(hour);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(usageRef);
    const check = joinTryCheck(snap.data(), hour);
    if (!check.ok) throw new HttpsError("resource-exhausted", check.message);
    tx.set(usageRef, { joinTries: FieldValue.increment(1), joinTriesByHour: { [hk]: FieldValue.increment(1) }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  });

  const found = await db.collection("dogs").where("inviteCode", "==", code).limit(2).get();
  if (found.size !== 1) {
    logger.info("joinDog 실패", { found: found.size }); // uid·코드는 안 남긴다
    throw new HttpsError("not-found", JOIN_FAILED_MESSAGE);
  }

  const dogRef = found.docs[0].ref;
  await db.runTransaction(async (tx) => {
    // 찾은 뒤 코드가 바뀌었거나(초대 코드 바꾸기) 지워지는 중이면(deleteDogData 는 코드부터 없앤다) 들이지 않는다 —
    // 안 보면 곧 통째로 지워질 강아지에 가족이 들어간다 (2026-11-29 합친 결과 검토 #3)
    const dog = await tx.get(dogRef);
    if (!dog.exists || dog.get("inviteCode") !== code) throw new HttpsError("not-found", JOIN_FAILED_MESSAGE);
    tx.update(dogRef, { members: FieldValue.arrayUnion(uid) });
    tx.set(db.doc(`users/${uid}`), { dogs: FieldValue.arrayUnion(dogRef.id) }, { merge: true });
    // 맞힌 시도는 돌려준다 — 상한은 「틀린 횟수」
    tx.set(usageRef, { joinTries: FieldValue.increment(-1), joinTriesByHour: { [hk]: FieldValue.increment(-1) } }, { merge: true });
  });
  return { dogId: dogRef.id, name: found.docs[0].data().name as string };
});

/** 코드가 다른 개와 겹치지 않게 몇 번 뽑는다 (32^6 ≈ 10억이라 거의 한 번에 끝남) */
async function freshInviteCode(): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const code = inviteCodeFrom(randomBytes(6));
    const taken = await db.collection("dogs").where("inviteCode", "==", code).limit(1).get();
    if (taken.empty) return code;
  }
  throw new HttpsError("unavailable", "새 코드를 만들지 못했어요. 잠시 뒤 다시 해 주세요.");
}

function dogIdFrom(data: unknown): string {
  const dogId = String((data as { dogId?: unknown })?.dogId ?? "");
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(dogId)) throw new HttpsError("invalid-argument", "강아지를 찾을 수 없어요.");
  return dogId;
}

/**
 * 초대 코드 바꾸기 (2026-11-26 점검 B1) — 처음 등록한 사람(members[0])만. 규칙은 화면에서 inviteCode 를 못 바꾸게 막아 두었다.
 * 코드가 새어 나갔을 때 쓴다. 이미 들어온 가족은 그대로다 (빼려면 removeFamily)
 * 2026-11-29 L3 — 「처음 만들기」도 이것. 화면은 개를 만들 때 코드를 못 넣는다(규칙). 코드가 없는 개는 합류 대상이 아니다 → 대입할 칸도 줄어든다
 */
export const resetInviteCode = onCall({ region: REGION }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const dogRef = db.doc(`dogs/${dogIdFrom(request.data)}`);
  const code = await freshInviteCode();
  await db.runTransaction(async (tx) => {
    const dog = await tx.get(dogRef);
    if (!dog.exists) throw new HttpsError("not-found", "강아지를 찾을 수 없어요.");
    const check = canManage(dog.get("members"), uid);
    if (!check.ok) throw new HttpsError(check.code, check.message);
    tx.update(dogRef, { inviteCode: code });
  });
  return { inviteCode: code };
});

/**
 * 가족 내보내기 (2026-11-26 점검 B1) — 처음 등록한 사람만, 나 아닌 가족 한 명을. 한 트랜잭션으로:
 *  ① dogs.members 에서 뺀다  ② 그 사람 users.dogs 에서 뺀다(남의 users 문서라 서버가)  ③ 초대 코드를 바꾼다(같은 코드로 다시 못 들어오게)
 *  ④ 자동 급여를 그 사람이 설정했으면 「누가 줬는지」(setBy)를 내보낸 사람으로 넘긴다 — 안 그러면 이후 자동 기록이 빠진 사람 이름으로 쌓인다
 *  ⑤ 그 사람의 이 강아지 기록 알림(reminders/{uid}_{dogId})을 지운다 (reminderTick 도 멤버가 아니면 안 보내지만 문서가 남는다)
 * 그 사람이 남긴 기록은 지우지 않는다 — 가족의 기록이라 남는다 (기록자 이름은 「가족」으로 보인다)
 */
export const removeFamily = onCall({ region: REGION }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const dogRef = db.doc(`dogs/${dogIdFrom(request.data)}`);
  const target = String(request.data?.uid ?? "");
  if (!target || target.length > 128) throw new HttpsError("invalid-argument", "내보낼 사람을 찾을 수 없어요.");
  const code = await freshInviteCode();
  await db.runTransaction(async (tx) => {
    const dog = await tx.get(dogRef);
    if (!dog.exists) throw new HttpsError("not-found", "강아지를 찾을 수 없어요.");
    const check = canRemove(dog.get("members"), uid, target);
    if (!check.ok) throw new HttpsError(check.code, check.message);
    const feed = dog.get("dailyFeed") as DailyFeed | undefined;
    tx.update(dogRef, {
      members: FieldValue.arrayRemove(target),
      inviteCode: code,
      ...(feed?.setBy === target ? { "dailyFeed.setBy": uid } : {}),
    });
    tx.set(db.doc(`users/${target}`), { dogs: FieldValue.arrayRemove(dogRef.id) }, { merge: true });
    tx.delete(db.doc(`reminders/${target}_${dogRef.id}`));
  });
  return { inviteCode: code };
});

/**
 * 관리자 넘기기 (2026-11-26 진기 결정) — 관리자(members[0])가 가족 한 명을 골라 맨 앞으로. 나는 가족으로 남는다.
 * 관리자는 가족이 있으면 이걸 먼저 해야 「내 목록에서 빼기」를 할 수 있다 (규칙이 members[0] 의 빠지기를 막는다)
 */
export const transferManager = onCall({ region: REGION }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const dogRef = db.doc(`dogs/${dogIdFrom(request.data)}`);
  const target = String(request.data?.uid ?? "");
  if (!target || target.length > 128) throw new HttpsError("invalid-argument", "넘길 사람을 찾을 수 없어요.");
  await db.runTransaction(async (tx) => {
    const dog = await tx.get(dogRef);
    if (!dog.exists) throw new HttpsError("not-found", "강아지를 찾을 수 없어요.");
    const members = dog.get("members");
    const check = canRemove(members, uid, target); // 관리자만 · 나 아닌 · 가족인 사람 — 내보내기와 같은 조건
    if (!check.ok) throw new HttpsError(check.code, check.message);
    tx.update(dogRef, { members: transferredMembers(members as string[], target) });
  });
  return { ok: true };
});

/**
 * 강아지 완전 삭제 (2026-11-26 진기 결정) — 혼자(members == [나]) 쓰는 강아지를 「내 목록에서 빼기」하면 이걸 부른다. 예시 강아지도 같다.
 * 지우는 것: family.ts DOG_REFERENCING_COLLECTIONS 주석 목록. 되돌릴 수 없다 (화면이 두 번 묻는다).
 * 순서: 확인 → Storage → 가리키는 문서 → 개 문서·하위 전부 → 내 users.dogs. 중간에 실패해도 다시 부르면 이어서 지운다
 * (users.dogs 를 마지막에 빼서, 실패하면 목록에 남아 다시 누를 수 있다)
 */
export const deleteDog = onCall({ region: REGION, timeoutSeconds: 300 }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const dogId = dogIdFrom(request.data);
  const dogRef = db.doc(`dogs/${dogId}`);
  const dog = await dogRef.get();
  if (dog.exists) {
    const check = canDelete(dog.get("members"), uid);
    if (!check.ok) throw new HttpsError(check.code, check.message);
    await deleteDogData(dogId, uid); // account.ts — 탈퇴(deleteAccount)도 같은 걸 쓴다
  } else {
    // 이미 지워졌는데 내 목록에만 남은 경우 — 남의 개 id 로 목록 정리만 하는 건 해가 없다
    const mine = await db.doc(`users/${uid}`).get();
    if (!((mine.get("dogs") as unknown[] | undefined) ?? []).includes(dogId)) throw new HttpsError("not-found", "강아지를 찾을 수 없어요.");
  }
  await db.doc(`users/${uid}`).set({ dogs: FieldValue.arrayRemove(dogId) }, { merge: true });
  logger.info("deleteDog", { dogId });
  return { ok: true };
});

/**
 * dailyFeed 자동 기록 — 매시 정각(서울)에 돌면서, 그 시각이 아침/저녁으로 설정된 개에게 기록을 넣는다.
 * 「누가 줬는지」는 설정한 사람(setBy). 문서 id 가 고정이라(auto_날짜_끼니) 함수가 겹쳐 돌아도 한 번만 들어간다.
 * 기록은 지우지 않고, 「안 줬어요」는 가족 누구나 cancelled 표시로 (규칙).
 */
export const autoFeedTick = onSchedule(
  { schedule: "0 * * * *", timeZone: "Asia/Seoul", region: REGION, retryCount: 1, timeoutSeconds: 540 },
  async () => {
    const { day, hour } = seoulDayHour(new Date());
    // 이 시각이 아침이거나 저녁인 개만 — 두 쿼리 (Firestore 의 OR 는 색인이 번거로워서)
    const [m, e] = await Promise.all([
      db.collection("dogs").where("dailyFeed.morningHour", "==", hour).get(),
      db.collection("dogs").where("dailyFeed.eveningHour", "==", hour).get(),
    ]);
    const dogs = new Map([...m.docs, ...e.docs].map((d) => [d.id, d]));
    let written = 0;
    await inChunks([...dogs.values()], TICK_CHUNK, async (d) => {
      // 개 하나의 문서가 이상해도 나머지 개는 계속 넣는다 (2026-10-18 점검 — 한 마리 때문에 그 시각 전체가 멈췄다)
      try {
        const feed = d.data().dailyFeed as DailyFeed | undefined;
        if (!feed) return;
        for (const slot of dueSlots(feed, hour)) {
          try {
            if (await writeAutoRecord(d.ref, day, hour, slot)) written++;
          } catch (err: unknown) {
            // ALREADY_EXISTS(6) = 이미 넣음 → 정상. 그 외는 로그만 남기고 다음 끼니로
            if ((err as { code?: number }).code !== 6) logger.error("autoFeed 기록 실패", { dog: d.id, slot, err: String(err) });
          }
        }
      } catch (err: unknown) {
        logger.error("autoFeed 개 처리 실패", { dog: d.id, err: String(err) });
      }
    });
    logger.info("autoFeedTick", { day, hour, dogs: dogs.size, written });
  },
);

// ── 가족 알림 (2026-10-28 기능 3차 2) ─────────────────────────────────────────
// 그 강아지의 멤버가 기록(사료·간식·사람 음식) 또는 산책을 「새로 남기면」, 남긴 사람을 뺀 멤버 전원에게 웹 푸시.
// 🔴 만들 때만 — 취소 표시·고치기는 update 라 안 걸리고, 체중(weights)은 트리거가 없다. 자동 기록(auto)은 notify.ts 에서 거른다.
// 🔴 배포는 사람이 (진기). 토큰: users/{uid}/pushTokens/{token} — 「등록 안 됨/만료」면 그 토큰 문서를 지운다.
// 서비스 워커(firebase-messaging-sw.js)가 data 를 읽어 직접 알림을 띄운다 — 그래서 notification 이 아니라 data 로 보낸다.

async function displayName(uid: string): Promise<string> {
  const snap = await db.doc(`users/${uid}`).get();
  const name = snap.get("displayName");
  return typeof name === "string" && name.trim() ? name.trim() : "가족";
}

/** 받는 사람마다 따로 — 한 사람의 실패(토큰 없음·전송 오류)가 나머지를 막지 않는다 */
async function sendToFamily(dogId: string, uids: string[], push: PushText, tag: string) {
  const results = await Promise.allSettled(uids.map(async (uid) => {
    const tokens = await db.collection(`users/${uid}/pushTokens`).get();
    if (tokens.empty) return 0;
    const res = await getMessaging().sendEach(tokens.docs.map((t) => ({
      token: t.id,
      data: { title: push.title, body: push.body, link: push.link, tag },
      webpush: { headers: { Urgency: "high", TTL: String(60 * 60 * 24) } },
    })));
    await Promise.all(res.responses.map(async (r, i) => {
      if (!r.success && isDeadTokenError(r.error?.code)) await tokens.docs[i].ref.delete().catch(() => undefined);
      else if (!r.success) logger.warn("notifyFamily 전송 실패", { dog: dogId, uid, code: r.error?.code });
    }));
    return res.successCount;
  }));
  const sent = results.reduce((sum, r) => sum + (r.status === "fulfilled" ? r.value : 0), 0);
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) logger.error("notifyFamily 받는 사람 처리 실패", { dog: dogId, failed });
  logger.info("notifyFamily", { dog: dogId, recipients: uids.length, sent });
}

const notifyFamilyRecord = onDocumentCreated(
  { document: "dogs/{dogId}/records/{recId}", region: REGION },
  async (event) => {
    const rec = event.data?.data();
    if (!rec || !shouldNotifyRecord(rec) || typeof rec.by !== "string") return;
    const dogId = event.params.dogId;
    const dog = await db.doc(`dogs/${dogId}`).get();
    const to = recipients(dog.get("members"), rec.by);
    if (to.length === 0) return;
    const [byName, food] = await Promise.all([
      displayName(rec.by),
      typeof rec.foodId === "string" && rec.foodId ? db.doc(`foods/${rec.foodId}`).get() : Promise.resolve(null),
    ]);
    const foodData = food?.exists ? (food.data() as Partial<Food>) : null;
    const push = recordPush({
      dogId,
      dogName: String(dog.get("name") ?? "강아지"),
      byName,
      productName: typeof foodData?.productName === "string" ? foodData.productName : "알 수 없는 제품",
      kind: (foodData?.kind as FoodKind | undefined) ?? null,
      amountG: Number(rec.amountG),
      pieces: typeof rec.pieces === "number" ? rec.pieces : null,
      scoops: typeof rec.scoops === "number" ? rec.scoops : null,
    });
    await sendToFamily(dogId, to, push, `rec_${event.params.recId}`);
  },
);

const notifyFamilyWalk = onDocumentCreated(
  { document: "dogs/{dogId}/walks/{walkId}", region: REGION },
  async (event) => {
    const walk = event.data?.data();
    if (!walk || typeof walk.by !== "string") return;
    const dogId = event.params.dogId;
    const dog = await db.doc(`dogs/${dogId}`).get();
    const to = recipients(dog.get("members"), walk.by);
    if (to.length === 0) return;
    const push = walkPush({ dogId, dogName: String(dog.get("name") ?? "강아지"), byName: await displayName(walk.by), minutes: Number(walk.minutes) });
    await sendToFamily(dogId, to, push, `walk_${event.params.walkId}`);
  },
);

/** 배포 이름: notifyFamily-record · notifyFamily-walk. 둘 다 올리려면 `firebase deploy --only functions:notifyFamily` (🔴 사람이) */
export const notifyFamily = { record: notifyFamilyRecord, walk: notifyFamilyWalk };

/**
 * 기록 잊었을 때 알림 (2026-11-16 인터뷰 근거 기능 3) — 매시 정각(서울). reminders/{uid}_{dogId} 중 hours 에 지금 시각이 있는 것만.
 * 그 강아지의 최근 3시간 기록(취소 제외, 자동 포함)이 없으면 그 사람 기기로만 보낸다. 한 문서가 이상해도 나머지는 계속.
 * 🔴 배포는 사람이 (진기). autoFeedTick 과 같은 정시라, 그 시각에 자동 급여가 잡힌 강아지는 건너뛴다 (shouldRemind)
 */
export const reminderTick = onSchedule(
  { schedule: "0 * * * *", timeZone: "Asia/Seoul", region: REGION, retryCount: 0, timeoutSeconds: 540 },
  async () => {
    const { hour } = seoulDayHour(new Date());
    const due = await db.collection("reminders").where("hours", "array-contains", hour).get();
    const since = Timestamp.fromMillis(Date.now() - REMINDER_WINDOW_H * 60 * 60 * 1000);
    let sent = 0;
    await inChunks(due.docs, TICK_CHUNK, async (r) => {
      try {
        const uid = r.get("uid"), dogId = r.get("dogId");
        if (typeof uid !== "string" || typeof dogId !== "string") return;
        const dog = await db.doc(`dogs/${dogId}`).get();
        if (!dog.exists) return;
        const feed = dog.get("dailyFeed") as DailyFeed | undefined;
        const autoFeedHours = feed ? feed.times.map((t) => (t === "morning" ? feed.morningHour : feed.eveningHour)) : [];
        const recent = await dog.ref.collection("records").where("at", ">=", since).get();
        if (!shouldRemind({ members: dog.get("members"), uid, records: recent.docs.map((d) => d.data()), autoFeedHours, hour })) return;
        await sendToFamily(dogId, [uid], reminderPush({ dogId, dogName: String(dog.get("name") ?? "강아지") }), `reminder-${dogId}`);
        sent++;
      } catch (err: unknown) {
        logger.error("reminderTick 처리 실패", { id: r.id, err: String(err) });
      }
    });
    logger.info("reminderTick", { hour, due: due.size, sent });
  },
);

/**
 * 예방접종 알림 (2026-11-25 멘토 요청) — 매일 9시(서울). 다음 접종 예정일이 3일 뒤이거나 오늘이면 그 강아지 가족 전원(알림 켠 기기)에게 한 번.
 * 계산은 shared/vaccines.ts nextDue (기록이 있는 백신만), 고르기·문구는 vaccines.ts. 🔴 배포는 사람이 (진기)
 * 기록은 컬렉션 그룹으로 한 번에 읽는다 — 거르는 조건이 없어 색인이 필요 없다. 기록이 아주 많아지면 강아지별로 나눠 읽을 것
 * 두 번 안 보내기: vaccineNotices/{noticeId} 를 create — 이미 있으면(ALREADY_EXISTS) 건너뜀. 함수가 겹쳐 돌아도 한 번만
 */
export const vaccineTick = onSchedule(
  { schedule: "0 9 * * *", timeZone: "Asia/Seoul", region: REGION, retryCount: 1, timeoutSeconds: 540 },
  async () => {
    const { day } = seoulDayHour(new Date());
    const snap = await db.collectionGroup("vaccines").get();
    const byDog = groupByDog(snap.docs.map((d) => ({ path: d.ref.path, data: d.data() })));
    let sent = 0;
    await inChunks([...byDog], TICK_CHUNK, async ([dogId, records]) => {
      try {
        const dog = await db.doc(`dogs/${dogId}`).get();
        if (!dog.exists) return;
        const to = recipients(dog.get("members"), "");
        if (to.length === 0) return;
        for (const n of noticesForDog({ dogId, birthYm: dog.get("birthYm") }, records, day)) {
          try {
            await db.doc(`vaccineNotices/${noticeId(n)}`).create({ ...n, at: FieldValue.serverTimestamp() });
          } catch (err: unknown) {
            if ((err as { code?: number }).code === 6) continue; // 이미 보냄
            throw err;
          }
          await sendToFamily(dogId, to, vaccinePush({ ...n, dogName: String(dog.get("name") ?? "강아지") }), `vaccine-${noticeId(n)}`);
          sent++;
        }
      } catch (err: unknown) {
        logger.error("vaccineTick 처리 실패", { dog: dogId, err: String(err) });
      }
    });
    logger.info("vaccineTick", { day, dogs: byDog.size, sent });
  },
);
