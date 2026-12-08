// 화면에 보여줄 에러 문구 — 브라우저·Firebase 가 내는 영어를 한국어로. (Prom 뼈대 재사용, 문구는 견강하게용으로)
// 1) 사이트를 열어둔 채 새 버전이 배포되면, 옛 화면은 이제 없는 옛 파일을 찾다가 실패한다 → 새로고침 안내
// 2) 서버 함수(readLabel · joinDog)가 보낸 메시지는 이미 한국어라 그대로 둔다
// 3) 시간 초과·네트워크·권한처럼 Firebase 가 영어로 내보내는 것은 code 를 보고 바꾼다
export const STALE = /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;
const HANGUL = /[가-힣]/;

// 알림 등록 실패 — 브라우저가 code 없이 영어(「Registration failed - permission denied」 등)를 던진다 (2026-11-27 운영 점검에서 화면에 그대로 뜬 것)
const PUSH_FAILED = "이 브라우저에서 알림 등록이 안 됐어요. 브라우저의 알림 허용을 확인하고 다시 눌러 주세요. 시크릿 창이나 일부 브라우저에서는 알림을 받을 수 없어요.";
const PUSH_BLOCKED = "이 사이트의 알림이 차단돼 있어요. 브라우저 설정에서 알림을 허용하면 켤 수 있어요.";
const PUSH_RAW = /Registration failed|push service|PushManager|subscribe|AbortError|NotAllowedError/i;

const BY_CODE: Record<string, string> = {
  "deadline-exceeded": "시간이 너무 오래 걸렸어요. 잠시 뒤 다시 눌러 주세요.",
  unavailable: "연결이 불안정해요. 인터넷을 확인하고 다시 눌러 주세요.",
  // 하루 상한 — 서버가 「하루 20장까지」 같은 한국어 문구를 보내므로 보통은 그게 뜬다. 이건 문구가 없을 때만 (숫자는 서버 한 곳에)
  "resource-exhausted": "오늘 쓸 수 있는 횟수를 다 썼어요. 내일 다시 해 주세요.",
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
  "auth/unauthorized-domain": "이 주소에서는 로그인할 수 없어요. gyeongang.com 에서 열어 주세요.",
  // 알림 받기 (firebase/messaging 은 code 가 "messaging/…")
  "messaging/permission-blocked": PUSH_BLOCKED,
  "messaging/permission-default": PUSH_BLOCKED,
  "messaging/token-subscribe-failed": PUSH_FAILED,
  "messaging/failed-service-worker-registration": PUSH_FAILED,
  "messaging/unsupported-browser": "이 브라우저에서는 알림을 받을 수 없어요.",
};

export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (STALE.test(msg)) return "사이트가 업데이트됐어요. 새로고침 후 다시 눌러 주세요.";
  if (HANGUL.test(msg)) return msg;
  const code = typeof (e as { code?: unknown })?.code === "string" ? (e as { code: string }).code : null;
  if (!code || /^\d+$/.test(code)) {
    // DOMException 은 code 가 숫자라 이름·문구로 본다. 영어 원문은 화면에 그대로 내보내지 않는다
    if (PUSH_RAW.test(msg) || PUSH_RAW.test((e as { name?: string })?.name ?? "")) return PUSH_FAILED;
    return "문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.";
  }
  const known = BY_CODE[code.replace(/^(functions|firestore)\//, "")];
  // 2026-11-29 점검 B18: 예전엔 「(functions/internal)」 같은 영문 코드를 뒤에 붙였다 — 보호자에겐 뜻이 없어 뺐다 (원인은 콘솔 로그로 본다)
  if (known) return known;
  console.warn("알 수 없는 오류 코드", code);
  return code.includes("internal") ? "서버에서 문제가 생겼어요. 잠시 뒤 다시 시도해 주세요." : "문제가 생겼어요. 잠시 뒤 다시 시도해 주세요.";
}
