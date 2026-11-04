// 견강하게 서버 함수 — 진기 담당 (백엔드)
//
// 왜 서버인가: AI 키가 브라우저로 가면 누구나 꺼내 쓴다. 키는 Secret Manager 에만 두고 이 함수가 대신 부른다.
// 사진은 저장하지 않는다 (스펙 3절) — 읽고 수치만 돌려준다. foods 저장은 사용자가 확인·수정한 뒤 화면에서 한다.
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { logger } from "firebase-functions";
import { autoRecordId, dueSlots, seoulDayHour, type DailyFeed } from "./autoFeed";
import { defineSecret } from "firebase-functions/params";
import { initializeApp } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { isDeadTokenError, recipients, recordPush, shouldNotifyRecord, walkPush, type PushText } from "./notify";
import Anthropic from "@anthropic-ai/sdk";
import { ALLOWED_MIME, type AllowedMime, readLabel as readLabelCore, isUnbilledFailure } from "./label";
import { foodNameKey } from "./shared/foodKey";
import type { Food, FoodKind, FoodMatch } from "./shared/types";

initializeApp();
const db = getFirestore();

const ANTHROPIC_API_KEY = defineSecret("ANTHROPIC_API_KEY");
const REGION = "asia-northeast3"; // 서울 — Firestore 와 같은 곳
const DAILY_LABEL_READS = 3; // 한 사람 하루 3장 (2026-10-31 진기 — 30장이면 1,000명에서 콘솔 한도 $50 초과, docs/business 수익구조)
const MAX_BASE64 = 7_000_000; // 약 5MB 사진. 폰 사진은 화면에서 줄여서 보내는 게 기본

// 서버는 UTC 라 그냥 쓰면 한국 날짜와 하루 어긋난다
const seoulDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

/** 성분표 사진 → 수치 (스펙 5절 readLabel) */
export const readLabel = onCall(
  { region: REGION, secrets: [ANTHROPIC_API_KEY], memory: "512MiB", timeoutSeconds: 120 },
  async (request) => {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");

    const imageBase64 = typeof request.data?.imageBase64 === "string" ? request.data.imageBase64 : "";
    const mimeType = request.data?.mimeType as AllowedMime;
    if (!imageBase64) throw new HttpsError("invalid-argument", "사진이 없어요.");
    if (!ALLOWED_MIME.includes(mimeType)) throw new HttpsError("invalid-argument", "JPG·PNG·WEBP 사진만 올릴 수 있어요.");
    if (imageBase64.length > MAX_BASE64) throw new HttpsError("invalid-argument", "사진이 너무 커요. 조금 줄여서 다시 올려주세요.");

    // 하루 횟수 — 트랜잭션으로 먼저 한 칸 잡는다 (동시에 여러 번 눌러도 못 넘게)
    const usageRef = db.doc(`usage/${uid}/days/${seoulDay.format(new Date())}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(usageRef);
      const used: number = snap.exists ? (snap.data()!.labelReads ?? 0) : 0;
      if (used >= DAILY_LABEL_READS) {
        throw new HttpsError("resource-exhausted", `오늘은 ${DAILY_LABEL_READS}장까지 읽을 수 있어요. 내일 다시 해주세요.`);
      }
      tx.set(usageRef, { labelReads: used + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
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
      return result;
    } catch (e) {
      // 요청이 Anthropic 에 닿기 전·닿아서 거절된 실패(API 오류)만 횟수를 돌려준다.
      // 응답을 받은 뒤의 실패(거절 응답·읽기 결과 해석 실패)는 이미 과금됐으니 돌려주지 않는다 —
      // 돌려주면 일부러 실패하는 사진으로 하루 상한을 우회해 비용을 올릴 수 있었다 (2026-10-18 점검)
      if (isUnbilledFailure(e)) await usageRef.set({ labelReads: FieldValue.increment(-1) }, { merge: true });
      if (e instanceof Anthropic.RateLimitError) throw new HttpsError("unavailable", "지금 요청이 몰려요. 잠시 뒤 다시 해주세요.");
      if (e instanceof Anthropic.AuthenticationError) throw new HttpsError("internal", "서버 설정 문제예요. 관리자에게 알려주세요.");
      if (e instanceof Anthropic.BadRequestError) throw new HttpsError("invalid-argument", "사진을 읽을 수 없어요. 다른 사진으로 해주세요.");
      if (e instanceof Anthropic.APIError) throw new HttpsError("internal", `읽지 못했어요 (${e.status}).`);
      if (e instanceof Error && e.message === "refusal") throw new HttpsError("internal", "이 사진은 읽을 수 없어요.");
      throw new HttpsError("internal", "읽지 못했어요. 다시 시도해 주세요.");
    }
  },
);

/** nameKey 가 같은 foods 최대 3개. 키가 비면(제품명 못 읽음) 빈 배열 */
async function findExistingFoods(productName: string | null): Promise<FoodMatch[]> {
  const key = foodNameKey(productName);
  if (!key) return [];
  const snap = await db.collection("foods").where("nameKey", "==", key).limit(3).get();
  return snap.docs.map((d) => {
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

/** 6자리 코드로 가족 합류 — 멤버가 아니면 개 문서를 못 읽으니(규칙) 서버가 대신 찾아서 넣어 준다 */
export const joinDog = onCall({ region: REGION }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  const code = String(request.data?.inviteCode ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new HttpsError("invalid-argument", "초대 코드는 6자리예요.");

  const found = await db.collection("dogs").where("inviteCode", "==", code).limit(2).get();
  if (found.empty) throw new HttpsError("not-found", "그 코드의 강아지가 없어요.");
  if (found.size > 1) throw new HttpsError("failed-precondition", "코드가 겹쳐요. 등록한 사람에게 새 코드를 받아 주세요.");

  const dogRef = found.docs[0].ref;
  await db.runTransaction(async (tx) => {
    tx.update(dogRef, { members: FieldValue.arrayUnion(uid) });
    tx.set(db.doc(`users/${uid}`), { dogs: FieldValue.arrayUnion(dogRef.id) }, { merge: true });
  });
  return { dogId: dogRef.id, name: found.docs[0].data().name as string };
});

/**
 * dailyFeed 자동 기록 — 매시 정각(서울)에 돌면서, 그 시각이 아침/저녁으로 설정된 개에게 기록을 넣는다.
 * 「누가 줬는지」는 설정한 사람(setBy). 문서 id 가 고정이라(auto_날짜_끼니) 함수가 겹쳐 돌아도 한 번만 들어간다.
 * 기록은 지우지 않고, 「안 줬어요」는 가족 누구나 cancelled 표시로 (규칙).
 */
export const autoFeedTick = onSchedule(
  { schedule: "0 * * * *", timeZone: "Asia/Seoul", region: REGION, retryCount: 1 },
  async () => {
    const { day, hour } = seoulDayHour(new Date());
    // 이 시각이 아침이거나 저녁인 개만 — 두 쿼리 (Firestore 의 OR 는 색인이 번거로워서)
    const [m, e] = await Promise.all([
      db.collection("dogs").where("dailyFeed.morningHour", "==", hour).get(),
      db.collection("dogs").where("dailyFeed.eveningHour", "==", hour).get(),
    ]);
    const dogs = new Map([...m.docs, ...e.docs].map((d) => [d.id, d]));
    let written = 0;
    for (const d of dogs.values()) {
      // 개 하나의 문서가 이상해도 나머지 개는 계속 넣는다 (2026-10-18 점검 — 한 마리 때문에 그 시각 전체가 멈췄다)
      try {
        const feed = d.data().dailyFeed as DailyFeed | undefined;
        if (!feed) continue;
        for (const slot of dueSlots(feed, hour)) {
          const ref = d.ref.collection("records").doc(autoRecordId(day, slot));
          try {
            await ref.create({ by: feed.setBy, foodId: feed.foodId, amountG: feed.amountG, at: FieldValue.serverTimestamp(), auto: true });
            written++;
          } catch (err: unknown) {
            // ALREADY_EXISTS(6) = 이미 넣음 → 정상. 그 외는 로그만 남기고 다음 끼니로
            if ((err as { code?: number }).code !== 6) logger.error("autoFeed 기록 실패", { dog: d.id, slot, err: String(err) });
          }
        }
      } catch (err: unknown) {
        logger.error("autoFeed 개 처리 실패", { dog: d.id, err: String(err) });
      }
    }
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
