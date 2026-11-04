// 화면에 보여줄 에러 문구 — 브라우저·Firebase 가 내는 영어를 한국어로. (Prom 뼈대 재사용, 문구는 견강하게용으로)
// 1) 사이트를 열어둔 채 새 버전이 배포되면, 옛 화면은 이제 없는 옛 파일을 찾다가 실패한다 → 새로고침 안내
// 2) 서버 함수(readLabel · joinDog)가 보낸 메시지는 이미 한국어라 그대로 둔다
// 3) 시간 초과·네트워크·권한처럼 Firebase 가 영어로 내보내는 것은 code 를 보고 바꾼다
export const STALE = /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;
const HANGUL = /[가-힣]/;

const BY_CODE: Record<string, string> = {
  "deadline-exceeded": "시간이 너무 오래 걸렸어요. 잠시 뒤 다시 눌러 주세요.",
  unavailable: "연결이 불안정해요. 인터넷을 확인하고 다시 눌러 주세요.",
  "resource-exhausted": "오늘 읽을 수 있는 3장을 다 썼어요. 내일 다시 찍어 주세요.",
  "permission-denied": "저장할 수 없어요. 이 강아지의 가족이 아니거나 입력이 맞지 않아요. 새로고침 후 다시 해 주세요.",
  unauthenticated: "로그인이 풀렸어요. 새로고침하고 다시 로그인해 주세요.",
  "not-found": "찾을 수 없어요. 초대 코드를 다시 확인해 주세요.",
  "invalid-argument": "입력이 올바르지 않아요.",
  "auth/web-storage-unsupported": "이 브라우저에서는 로그인할 수 없어요. 크롬·사파리로 열어 주세요.",
  // Google 로그인 팝업 (firebase/auth 는 code 가 "auth/…")
  "auth/popup-closed-by-user": "로그인 창이 닫혔어요. 다시 눌러 주세요.",
  "auth/cancelled-popup-request": "로그인 창이 닫혔어요. 다시 눌러 주세요.",
  "auth/popup-blocked": "브라우저가 팝업을 막았어요. 팝업을 허용하고 다시 눌러 주세요.",
  "auth/network-request-failed": "연결이 불안정해요. 인터넷을 확인하고 다시 눌러 주세요.",
  "auth/unauthorized-domain": "이 주소에서는 로그인할 수 없어요. gyeongang-164e8.web.app 에서 열어 주세요.",
};

export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (STALE.test(msg)) return "사이트가 업데이트됐어요. 새로고침 후 다시 눌러 주세요.";
  if (HANGUL.test(msg)) return msg;
  const code = typeof (e as { code?: unknown })?.code === "string" ? (e as { code: string }).code : null;
  if (!code) return msg;
  const known = BY_CODE[code.replace(/^(functions|firestore)\//, "")];
  return known ?? `문제가 생겼어요. 잠시 뒤 다시 시도해 주세요. (${code})`;
}
