// 가족 관리 (2026-11-26 점검 B1) — 초대 코드 바꾸기 · 가족 내보내기. 순수 함수만 (서버 함수 본체는 index.ts).
//
// 누가 관리하나: dogs 문서에 「주인」 칸이 없다(스펙 3절). 대신 members[0] = 처음 등록한 사람이다 —
//   만들 때 규칙이 members == [나] 만 허락하고, 합류(joinDog)는 arrayUnion 으로 뒤에 붙인다.
//   🔴 11/26 진기 결정: 「다음 사람이 자동으로 이어받기」는 없다. 관리자는 가족이 있으면 먼저 「관리자 넘기기」(transferManager)를 해야 나갈 수 있고
//   (규칙이 members[0] 의 「내 목록에서 빼기」를 막는다), 혼자면 나가는 것이 곧 완전 삭제(deleteDog)다.
//   새 칸(ownerUid)을 만드는 길도 있었지만, 데이터 모델이 바뀌고 옛 문서를 다 채워야 해서 안 했다.
// 왜 서버인가: 내보낸 사람의 users/{uid}.dogs 에서 그 개를 빼야 한다. 남의 users 문서는 규칙상 본인만 쓴다.
//   안 빼면 그 사람 화면(useDogs)이 권한 없는 개 문서를 읽다가 목록 전체가 오류가 됐다.
//   초대 코드도 같이 바꾼다 — 그대로 두면 내보낸 사람이 같은 코드로 바로 다시 들어온다.

/**
 * 초대 코드 합류 시도 상한 (2026-11-29 보안 점검 H1) — uid 마다, 서울 시각 기준 한 시간 5번 · 하루 10번.
 * 전엔 제한이 없어 로그인만 하면 6자리(32^6 ≈ 10.7억)를 스크립트로 무한히 찍어, 맞으면 승인 없이 남의 가족이 됐다.
 * 시도를 「먼저」 한 칸 잡고(트랜잭션 — 동시에 여러 번 보내도 못 넘게), 합류에 성공하면 돌려준다 → 실제로는 「틀린 횟수」 상한.
 * 기록은 usage/{uid}/days/{day} 의 joinTries · joinTriesByHour.{HH} (성분표 횟수와 같은 문서, 본인은 읽기만)
 * 숫자: 가족이 코드를 잘못 옮겨 적어도 몇 번은 다시 해 볼 수 있게 5. 계정 하나로 하루 10번이면 한 번 맞힐 확률이 (코드 있는 개 수 / 10.7억) × 10
 */
export const JOIN_TRIES_PER_HOUR = 5;
export const JOIN_TRIES_PER_DAY = 10;

export type JoinUsage = { joinTries?: unknown; joinTriesByHour?: unknown } | undefined;
export type JoinTryCheck = { ok: true } | { ok: false; scope: "hour" | "day"; message: string };

const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
export const hourKey = (hour: number) => String(hour).padStart(2, "0");

/** 한 번 더 해 봐도 되나 — 오늘·이번 시간 시도 횟수를 본다 */
export function joinTryCheck(usage: JoinUsage, hour: number): JoinTryCheck {
  if (count(usage?.joinTries) >= JOIN_TRIES_PER_DAY) {
    return { ok: false, scope: "day", message: "초대 코드를 오늘 너무 여러 번 틀렸어요. 내일 다시 해 주세요." };
  }
  const byHour = (usage?.joinTriesByHour ?? {}) as Record<string, unknown>;
  if (count(byHour[hourKey(hour)]) >= JOIN_TRIES_PER_HOUR) {
    return { ok: false, scope: "hour", message: "초대 코드를 너무 여러 번 틀렸어요. 한 시간 뒤에 다시 해 주세요." };
  }
  return { ok: true };
}

/** 틀렸을 때 한 가지 말만 — 「없는 코드」와 「겹치는 코드」를 구분해 주면 코드가 있는지 없는지 새어 나간다 */
export const JOIN_FAILED_MESSAGE = "코드를 다시 확인해 주세요. 맞게 넣었는데도 안 되면 관리자에게 새 코드를 받아 주세요.";

/** 초대 코드 글자. 헷갈리는 0·O·1·I 는 뺐다. 코드는 서버(resetInviteCode)만 뽑는다 — 2026-11-29 L3 전엔 화면도 같은 글자로 뽑았다 */
export const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 0~255 바이트 6개 → 6자리 코드. 바이트는 crypto.randomBytes 로 받는다 */
export function inviteCodeFrom(bytes: ArrayLike<number>): string {
  let out = "";
  for (let i = 0; i < 6; i++) out += INVITE_ALPHABET[(bytes[i] ?? 0) % INVITE_ALPHABET.length];
  return out;
}

export type FamilyCheck = { ok: true } | { ok: false; code: "permission-denied" | "invalid-argument" | "not-found"; message: string };

/** 관리할 수 있나 — 처음 등록한 사람(members[0])만 */
export function canManage(members: unknown, caller: string): FamilyCheck {
  if (!Array.isArray(members) || !members.includes(caller)) return { ok: false, code: "permission-denied", message: "이 강아지의 가족이 아니에요." };
  if (members[0] !== caller) return { ok: false, code: "permission-denied", message: "처음 등록한 사람만 바꿀 수 있어요." };
  return { ok: true };
}

/** 내보낼 수 있나 — 관리자만, 자기 자신은 안 됨(그건 「내 목록에서 빼기」), 대상이 가족이어야 */
export function canRemove(members: unknown, caller: string, target: string): FamilyCheck {
  const manage = canManage(members, caller);
  if (!manage.ok) return manage;
  if (!target || target === caller) return { ok: false, code: "invalid-argument", message: "나는 「내 목록에서 빼기」로 빠질 수 있어요." };
  if (!(members as unknown[]).includes(target)) return { ok: false, code: "not-found", message: "이미 가족 목록에 없어요." };
  return { ok: true };
}

/** 관리자 넘기기 — 대상이 맨 앞, 나머지는 원래 순서 그대로 (나는 두 번째 이후로) */
export function transferredMembers(members: string[], target: string): string[] {
  return [target, ...members.filter((m) => m !== target)];
}

/** 완전 삭제할 수 있나 — 멤버가 나 혼자일 때만. 가족이 있으면 관리자는 넘기고, 가족은 「내 목록에서 빼기」 */
export function canDelete(members: unknown, caller: string): FamilyCheck | { ok: false; code: "failed-precondition"; message: string } {
  if (!Array.isArray(members) || !members.includes(caller)) return { ok: false, code: "permission-denied", message: "이 강아지의 가족이 아니에요." };
  if (members.length !== 1) return { ok: false, code: "failed-precondition", message: "함께하는 가족이 있으면 지울 수 없어요. 관리자를 넘기고 내 목록에서 빼 주세요." };
  return { ok: true };
}

/**
 * 강아지 완전 삭제 대상 (2026-11-26 진기 결정) — 서버 deleteDog 이 이 목록대로 지운다. 하나를 새로 만들면 여기도 추가할 것.
 *  - dogs/{dogId} 와 그 아래 하위 컬렉션 전부 (recursiveDelete — records · weights · walks · vaccines · vetDocs · scoops, 앞으로 생길 것 포함)
 *  - Storage vetDocs/{dogId}/ 아래 파일 전부 (병원 서류 사진·PDF)
 *  - 최상위에서 그 개를 가리키는 문서: reminders(dogId) · vaccineNotices(dogId)
 *  - 지운 사람 users/{uid}.dogs 에서 그 id
 */
export const DOG_REFERENCING_COLLECTIONS = ["reminders", "vaccineNotices"] as const;
export const dogStoragePrefix = (dogId: string) => `vetDocs/${dogId}/`;

/**
 * 「내 목록에서 빼기」 할 수 있나 (2026-11-29 점검 B4 — 화면 쓰기에서 서버 leaveDog 으로 옮김).
 * 가족(관리자 아님)만. 관리자는 가족이 있으면 먼저 넘기고, 혼자면 deleteDog (11/26 진기 결정 그대로)
 */
export function canLeave(members: unknown, caller: string): FamilyCheck | { ok: false; code: "failed-precondition"; message: string } {
  if (!Array.isArray(members) || !members.includes(caller)) return { ok: false, code: "not-found", message: "이미 가족 목록에 없어요." };
  if (members[0] === caller) {
    return members.length === 1
      ? { ok: false, code: "failed-precondition", message: "혼자 쓰는 강아지는 「완전히 지우기」로 지울 수 있어요." }
      : { ok: false, code: "failed-precondition", message: "관리자는 먼저 그 강아지의 「가족」 화면에서 관리자를 넘겨야 빠질 수 있어요." };
  }
  return { ok: true };
}

/**
 * 빠지는 사람이 자동 급여 주인(dailyFeed.setBy)이면 누구로 넘기나 — 관리자(members[0])에게.
 * 그대로 두면 나간 사람 이름으로 자동 기록이 계속 쌓인다 (removeFamily 는 내보낸 관리자에게 넘긴다 — 같은 사람이다)
 */
export function feedOwnerAfterLeave(members: string[], leaving: string, setBy: string | undefined): string | null {
  if (setBy !== leaving) return null;
  return members.find((m) => m !== leaving) ?? null;
}

export type AccountDog = { id: string; name: string; members: string[] };
/**
 * 회원 탈퇴 계획 (2026-11-29 법 점검 M8) — 내 강아지마다 무엇을 하나.
 *  - 나 혼자 → 완전 삭제 (deleteDog 과 같다)
 *  - 가족 있고 내가 관리자 → 🔴 막는다. 먼저 관리자를 넘겨야 탈퇴할 수 있다.
 *    「다음 사람에게 자동으로 넘기기」 대신 막는 쪽을 골랐다: 11/26 진기 결정(자동 이어받기 없음)과 같고,
 *    누구에게 넘길지(초대 코드·내보내기 권한을 갖게 됨)를 본인이 고르게 하는 게 안전하다. 탈퇴는 되돌릴 수 없어 실수로 넘어가면 못 바로잡는다
 *  - 가족 있고 내가 가족 → 빠지기 (leaveDog 과 같은 정리)
 * 막힌 강아지가 하나라도 있으면 아무것도 지우지 않는다 (서버가 계획을 먼저 세우고 다 되는 경우에만 시작)
 */
export function accountPlan(dogs: AccountDog[], uid: string): { remove: string[]; leave: string[]; blocked: string[] } {
  const remove: string[] = [], leave: string[] = [], blocked: string[] = [];
  for (const dog of dogs) {
    if (!dog.members.includes(uid)) continue;
    if (dog.members.length === 1) remove.push(dog.id);
    else if (dog.members[0] === uid) blocked.push(dog.name);
    else leave.push(dog.id);
  }
  return { remove, leave, blocked };
}

export { DELETED_USER } from "./shared/deletedUser";
