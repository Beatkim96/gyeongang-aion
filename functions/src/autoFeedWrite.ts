// 자동 급여 기록 한 건 쓰기 — 강아지를 다시 읽는 것과 쓰는 것을 한 트랜잭션으로 (2026-11-29 검토).
// 전엔 강아지 목록을 한 번에 읽어 둔 값으로 썼다 → 그사이 주인이 빠지거나 탈퇴하면 예전 uid 로 기록이 생겼고,
// 탈퇴가 이미 uid 를 지운 뒤라면 계정이 없어 다시 지울 수도 없었다. 강아지가 지워진 뒤 기록만 생기는 것도 막는다.
import { FieldValue, type DocumentReference } from "firebase-admin/firestore";
import { autoRecordId, dueSlots } from "./autoFeed";
import type { Dog } from "./shared/types";

type Slot = ReturnType<typeof dueSlots>[number];

/** 썼으면 true. 그사이 강아지가 없어졌거나 설정이 꺼지고 바뀌어 지금 끼니가 아니거나, 이미 기록이 있으면 false */
export async function writeAutoRecord(dogRef: DocumentReference, day: string, hour: number, slot: Slot): Promise<boolean> {
  const ref = dogRef.collection("records").doc(autoRecordId(day, slot));
  return dogRef.firestore.runTransaction(async (tx) => {
    const [dog, existing] = await Promise.all([tx.get(dogRef), tx.get(ref)]);
    const feed = dog.get("dailyFeed") as Dog["dailyFeed"];
    if (!feed || existing.exists || !dueSlots(feed, hour).includes(slot)) return false;
    tx.create(ref, { by: feed.setBy, foodId: feed.foodId, amountG: feed.amountG, at: FieldValue.serverTimestamp(), auto: true });
    return true;
  });
}
