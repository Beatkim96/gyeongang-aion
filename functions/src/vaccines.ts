// 예방접종 알림 — 순수 로직 (2026-11-25 멘토 요청). 보내는 함수(vaccineTick)는 index.ts, 시험: test/vaccines.test.mjs
//
// 매일 아침(서울 9시) 강아지마다 다음 접종 예정일을 계산해서(shared/vaccines.ts nextDue)
// 「3일 전」과 「당일」에 한 번씩 가족 전원(알림 켠 기기)에게 보낸다.
// 🔴 기록이 있는 핵심 백신만 — 기록 없는 첫 접종 주령 날짜(basis first)로는 보내지 않는다 (이미 맞혔는데 안 적었을 수 있다)
// 🔴 선택 백신은 병원이 정한 날(nextDue)을 적었을 때만 — 근거 약한 주령 · 간격으로 계산한 날로는 안 보낸다 (11/29 점검 H3, shared nextDue 의 askVet)
// 🔴 두 번 안 보내기: vaccineNotices/{noticeId} 를 create 로 먼저 잡는다 (이미 있으면 건너뜀 — autoFeed 와 같은 방식). 규칙엔 블록이 없어 사용자는 못 읽고 못 쓴다
// 🔴 문구는 날짜 사실만 — 「꼭 맞히세요」「늦었어요」 없음
import { dueText, dueVaccines, isVaccineId, type VaccineDose } from "./shared/vaccines";
import type { PushText } from "./notify";

/** 예정일 며칠 전에 보내는지 — 3일 전 · 당일 */
export const NOTICE_DAYS_BEFORE = [3, 0] as const;

export type VaccineNotice = { dogId: string; vaccineId: string; name: string; due: string; daysLeft: number };

/** Firestore 문서 하나를 계산용 모양으로 — 이상한 문서는 버린다 (한 장 때문에 그 강아지 알림 전체가 멈추지 않게) */
export function toDose(data: unknown): VaccineDose | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (!isVaccineId(d.vaccineId) || typeof d.at !== "string") return null;
  return { vaccineId: d.vaccineId, at: d.at, nextDue: typeof d.nextDue === "string" ? d.nextDue : null };
}

/** 3일 전 묶음(1~3일 남음)인지 당일(0)인지 — 같은 묶음은 한 번만 (noticeId) */
export function noticeBucket(daysLeft: number): 3 | 0 {
  return daysLeft === 0 ? 0 : 3;
}

/**
 * 오늘 보낼 알림 — 예정일까지 1~3일 남았으면 「3일 전」 묶음, 오늘이면 「당일」 (지난 것은 홈 화면에만 보이고 알림은 안 간다).
 * 2026-11-29 점검 B16: 예전엔 「정확히 3일 뒤 · 오늘」만 봐서 그날 함수가 실패하면 그 알림은 영영 안 갔다 →
 * 3일 전 묶음은 1~3일 남은 동안 아직 안 보냈으면 보낸다 (문구는 실제 남은 날 수). 두 번 안 보내기는 noticeId 그대로
 */
export function noticesForDog(dog: { dogId: string; birthYm: unknown }, records: VaccineDose[], today: string): VaccineNotice[] {
  const birthYm = typeof dog.birthYm === "string" ? dog.birthYm : null;
  return dueVaccines(birthYm, records, today, Math.max(...NOTICE_DAYS_BEFORE))
    .filter((d) => d.daysLeft >= 0 && d.daysLeft <= Math.max(...NOTICE_DAYS_BEFORE))
    .map((d) => ({ dogId: dog.dogId, vaccineId: d.vaccineId, name: d.name, due: d.due, daysLeft: d.daysLeft }));
}

/** 같은 강아지 · 같은 백신 · 같은 예정일 · 같은 시점(3일 전/당일)은 한 번만 — 예정일이 바뀌면 새 알림 */
export function noticeId(n: Pick<VaccineNotice, "dogId" | "vaccineId" | "due" | "daysLeft">): string {
  return `${n.dogId}_${n.vaccineId}_${n.due}_d${noticeBucket(n.daysLeft)}`;
}

export function vaccinesLink(dogId: string): string {
  return `/dogs/${encodeURIComponent(dogId)}/vaccines`;
}

export function vaccinePush(input: { dogName: string } & Pick<VaccineNotice, "dogId" | "name" | "daysLeft">): PushText {
  return { title: "견강하게", body: `${input.dogName} · ${dueText(input.name, input.daysLeft)}`, link: vaccinesLink(input.dogId) };
}

/** 컬렉션 그룹으로 한꺼번에 읽은 기록을 강아지별로 묶는다 — path 는 dogs/{dogId}/vaccines/{id} */
export function groupByDog(docs: { path: string; data: unknown }[]): Map<string, VaccineDose[]> {
  const out = new Map<string, VaccineDose[]>();
  for (const d of docs) {
    const parts = d.path.split("/");
    if (parts.length !== 4 || parts[0] !== "dogs" || parts[2] !== "vaccines") continue;
    const dose = toDose(d.data);
    if (!dose) continue;
    const list = out.get(parts[1]) ?? [];
    list.push(dose);
    out.set(parts[1], list);
  }
  return out;
}
