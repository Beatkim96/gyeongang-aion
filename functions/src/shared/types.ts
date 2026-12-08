// 견강하게 데이터 모델 — 개발 스펙 3절에서 출발 (필드 이름의 기준은 이 파일). 바꾸면 규칙·시험도 같은 PR에서.
// 화면(프론트)도 이 파일을 그대로 import 한다.

/** Firestore Timestamp 를 프론트·서버 양쪽에서 쓰려고 최소 모양만 적음 */
export type TimestampLike = { toDate(): Date };

// users/{uid}
export type User = {
  displayName: string;
  dogs: string[]; // dogId 목록
  createdAt: TimestampLike;
  /** 「자주 주는 것」— 사용자가 음식 관리에서 직접 고른 foodId (2026-10-14 찬보) */
  frequentFoodIds?: string[];
  /** 「내 목록에서 숨기기」— 공용 foods 는 지우지 않고 내 검색에서만 뺀다 (2026-10-17 진기 결정) */
  hiddenFoodIds?: string[];
};

// users/{uid}/pushTokens/{token} — 가족 알림을 받을 기기. 문서 id 가 FCM 토큰. 본인만 읽고 쓰고 지운다 (규칙).
// 「알림 끄기」는 그 기기 토큰 문서를 지운다. 서버(notifyFamily)는 「등록 안 됨/만료」 토큰을 지운다.
// 2026-10-28 진기 결정 (기능 3차 2)
export type PushToken = {
  createdAt: TimestampLike; // 서버 시간만 (규칙: request.time)
  ua: string; // 어느 기기·브라우저인지 (300자 이하) — 진기가 콘솔에서 알아보기용
};

export type FeedTime = "morning" | "evening";
export type DogSex = "male" | "female";

// dogs/{dogId}
export type Dog = {
  name: string;
  weightKg: number;
  birthYm: string; // "2022-03"
  neutered: boolean;
  walkMinPerDay: number; // 활동량은 단어가 아니라 산책 시간(분)으로
  breed?: string; // 2세 미만이면 필수
  /** 성별 (선택). 표시만 하고 권장 열량 계산에는 쓰지 않는다. 규칙: 있으면 두 값 중 하나.
   *  2026-10-28 진기 결정 (기능 3차 4) */
  sex?: DogSex;
  /** 다 크면 몇 kg — 예상 성체 체중 (선택, 0.5~100). 성장기(생후 12개월 미만에 입력)에만 쓰고, 있으면 하루 권장을 NRC 성장식으로 계산한다
   *  (shared/nutrition.ts growthKcal). 견종을 고르면 그 견종의 보통 성체 체중이 기본값. 규칙: 있으면 숫자 0.5~100, 만들 때·고칠 때.
   *  2026-10-30 진기 결정 (기능 4차 C) */
  expectedAdultKg?: number;
  /** 병원에서 받은 하루 양 (선택). 있으면 홈·이번 주의 기준(분모)을 권장 열량 대신 이 양의 열량으로 쓴다 (shared/nutrition.ts vetPlanKcal).
   *  열량 = amountG × 그 제품 kcalPerKg(없으면 kcalEstimated) / 1000 — 제품 열량을 모르면 권장 열량을 그대로 쓴다.
   *  규칙: 있으면 foodId 문자열(1~100자) · amountG 0 초과 5000 이하. 2026-11-16 진기 결정(인터뷰 4/4 가 양을 병원에서 받음) */
  vetPlan?: { foodId: string; amountG: number };
  /** 예시 강아지 (2026-11-19 캡스톤 경진대회 — 처음 오는 분이 바로 써 보게). 계정마다 1마리, 「예시 강아지로 시작하기」로만 만든다. 계산·화면은 일반 강아지와 같다. */
  sample?: boolean;
  members: string[]; // uid 목록 (가족 공유)
  inviteCode?: string; // 6자리. 🔴 서버(resetInviteCode)만 쓴다 — 2026-11-29 L3 부터 새 개는 관리자가 「초대 코드 만들기」를 누를 때까지 없다
  /** 매일 주는 사료 설정 — 서버가 매시 정각에 보고 해당 끼니 기록을 자동으로 넣는다 (10/5 결정, autoFeed.ts) */
  dailyFeed?: {
    foodId: string;
    amountG: number;
    times: FeedTime[];
    morningHour: number; // 0~23 정시. 기본 DEFAULT_MORNING_HOUR
    eveningHour: number; // 기본 DEFAULT_EVENING_HOUR
    setBy: string; // 🔴 자동 기록의 「누가 줬는지」는 설정한 사람 (진기 결정 10/5). 규칙이 본인 uid 만 허용
  };
  createdAt: TimestampLike;
};

// dogs/{dogId}/records/{recId}
export type FeedRecord = {
  by: string; // 🔴 누가 줬는지
  foodId: string;
  amountG: number;
  at: TimestampLike;
  auto?: boolean; // 서버가 dailyFeed 로 넣은 기록. 문서 id 는 auto_YYYY-MM-DD_morning 처럼 고정 (하루 한 끼니 한 번)
  cancelled?: boolean; // 「안 줬어요」 — 자동 기록은 가족 누구나 취소 표시 가능. 지우진 않는다
  cancelledBy?: string;
  cancelledAt?: TimestampLike;
  /** 「개」로 적은 기록의 개수 (0 초과 100 이하, 표시용). 열량 계산은 언제나 amountG = pieces × 제품 gramsPerPiece.
   *  2026-10-27 진기 결정 (기능 2차 D) */
  pieces?: number;
  /** 사람 음식 목록(shared/humanFoods.ts)에서 고른 품목 id (표시용, 문자열 60자 이하). 열량은 foodId 가 가리키는 foods 문서의 kcalPerKg 로 계산한다.
   *  2026-10-30 진기 결정 (기능 4차 D) */
  humanFoodId?: string;
  /** 「숟가락」으로 적은 기록의 숟가락 수 (0 초과 100 이하, 표시용). 열량 계산은 언제나 amountG = scoops × dogs/{id}/scoops/{foodId}.grams.
   *  2026-11-16 진기 결정(인터뷰: 숟가락으로 말하는 집) */
  scoops?: number;
};

// dogs/{dogId}/weights/{id} — 체중 기록. 남기면 dogs/{id}.weightKg 도 같은 값으로 바꾼다 (권장 열량이 따라 바뀐다).
// 2026-10-27 진기 결정 (기능 2차 C). 고치기(kg 만)·지우기는 남긴 본인만 (2026-11-25 규칙)
export type WeightRecord = {
  kg: number; // 0 초과 120 미만 — dogs.weightKg 와 같은 범위
  at: TimestampLike; // 서버 시간만 (규칙: request.time)
  by: string; // 🔴 누가 쟀는지 — 본인만
};

// dogs/{dogId}/walks/{id} — 산책 기록. 오늘·이번 주(7일) 화면에만 보인다. 🔴 권장 열량 계산에는 쓰지 않는다 (계산은 dogs.walkMinPerDay).
// 2026-10-28 진기 결정 (기능 3차 3). 고치기(minutes 만)·지우기는 남긴 본인만 (2026-11-25 규칙 — 체중 기록과 같은 모양)
export type WalkRecord = {
  minutes: number; // 0 초과 600 이하
  at: TimestampLike; // 서버 시간만 (규칙: request.time)
  by: string; // 🔴 누가 산책했는지 — 본인만
};

export const DEFAULT_MORNING_HOUR = 8;
export const DEFAULT_EVENING_HOUR = 19;

export type FoodKind = "feed" | "treat" | "human";

// foods/{foodId} — 공용
export type Food = {
  kind: FoodKind;
  productName: string;
  nameKey: string; // 🔴 foodNameKey(productName) — 같은 제품 찾기용. 규칙이 productName 과 맞는지 검사한다 (2026-10-05)
  /** 🔴 foodNameTokens(productName, brand) — 낱말 검색용 (「덴티」처럼 이름 중간 낱말로 찾기). 저장하는 곳마다 같이 넣는다.
   *  예전 문서엔 없을 수 있다(그땐 nameKey 앞부분 검색으로만 잡힌다). 2026-11-25 진기 승인 */
  nameTokens?: string[];
  brand?: string;
  target?: string;
  crudeProtein?: number; // %
  crudeFat?: number;
  crudeFiber?: number;
  crudeAsh?: number;
  moisture?: number;
  kcalPerKg?: number | null; // 봉투에 표기된 값만. 없으면 null
  kcalEstimated?: number; // 미표기일 때 공식 추정값
  /** 1개 무게 (g, 0.1~500) — 간식을 「개」로 기록할 때 g 으로 바꾸는 값. 등록한 사람이 성분표 확인 폼에서 적는다 (AI 가 읽지 않는다).
   *  2026-10-27 진기 결정 (기능 2차 D) */
  gramsPerPiece?: number;
  toxic: boolean; // 🔴 AI가 아니라 고정 목록에서
  /** 등록한 사람 uid. 제조사 공식 표기를 옮겨 넣은 제품은 "official" (관리자 스크립트만 — 규칙상 사용자는 못 만들고 못 고친다) */
  createdBy: string | typeof OFFICIAL_CREATOR;
  createdAt: TimestampLike;
  // ── 공식 제품만 쓰는 칸 (createdBy == "official"). 관리자 스크립트(functions/scripts/seedOfficialFoods.mjs)만 쓴다 —
  //    규칙의 validFood 키 목록에 없어서 사용자는 이 칸을 못 쓴다. 2026-10-28 진기 결정 (기능 3차 5)
  /** 성분을 옮겨 적은 제조사(또는 공식 수입사) 페이지 — https */
  sourceUrl?: string;
  /** 그 페이지를 확인한 날 "YYYY-MM-DD" (서울) */
  sourceCheckedAt?: string;
  /** 제조사가 처방식(Veterinary/Prescription Diet)으로 파는 제품. 🔴 어떤 질병용인지는 적지 않는다 */
  prescription?: boolean;
};

/** 공식 제품의 createdBy 값 (2026-10-28 기능 3차 5) */
export const OFFICIAL_CREATOR = "official";

/** readLabel 이 돌려주는 「이미 등록된 같은 제품」 요약 — 화면에서 고를 수 있을 만큼만 */
export type FoodMatch = {
  foodId: string;
  productName: string;
  brand: string | null;
  kind: FoodKind;
  kcalPerKg: number | null;
  kcalEstimated: number | null;
  createdBy: string; // 「OO님이 등록」 표시용 (uid) — 공용 데이터라 남이 올린 것일 수 있다
};

/** 성분 5개 — kcal 추정에 필요한 최소 세트 */
export type Guaranteed = Pick<Food, "crudeProtein" | "crudeFat" | "crudeFiber" | "crudeAsh" | "moisture">;

/** readLabel 이 돌려주는 값 (스펙 5절 계약 + 확인용 부가 정보) */
export type LabelResult = {
  productName: string | null;
  brand: string | null;
  target: string | null;
  kind: "feed" | "treat" | null;
  crudeProtein: number | null;
  crudeFat: number | null;
  crudeFiber: number | null;
  crudeAsh: number | null;
  moisture: number | null;
  calcium: number | null;
  phosphorus: number | null;
  kcalPerKg: number | null; // 봉투에 없으면 null
  kcalUnitNote: string | null; // kcal/100g 처럼 다른 단위로 적혀 있으면 원문
  readable: boolean;
  /** 미표기일 때 서버가 공식으로 계산해서 붙여 줌 (AI 아님) */
  kcalEstimated: number | null;
  /** 탄수화물 추정 % (g/100g) — 공식 (AI 아님). 성분 5개가 다 있어야 나옴 */
  carbEstimated: number | null;
  /** 이미 foods 에 같은 제품(nameKey 일치)이 있으면 그 목록 (최대 3). 화면은 「이미 등록된 제품이에요 — 이 값 쓸까요?」 로 보여준다 */
  existing: FoodMatch[];
  /** 어떤 모델이 읽었는지 · 비용 확인용 */
  meta: {
    model: string;
    fallback: boolean;
    inputTokens: number;
    outputTokens: number;
    ms: number;
    costKrw: number; // 1달러 1,400원 기준
    upscaled?: boolean; // 작은 사진이라 서버가 2배로 키워서 읽었는지 (10/5)
  };
};

// feedback/{id} — 화면의 「불편한 점 알려주기」. 규칙상 쓰기만 된다 (2026-10-10)
export type Feedback = {
  by: string;
  text: string; // 1~1000자
  path: string; // 보낸 화면 주소 (쿼리 포함, 200자 이하)
  createdAt: TimestampLike;
};
