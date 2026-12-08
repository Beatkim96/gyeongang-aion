// 건강 정보 묶음 (2026-11-26, A8 = A1 영양제 성분 + A2 동물병원 찾기 + A3 시기별 안내) — 화면 /health.
// 설계: docs/superpowers/specs/2026-11-26-health-info-design.md · 시험: functions/test/healthInfo.test.mjs
//
// 🔴 규칙 (CLAUDE.md 「하지 않는 것 — 법 때문」 · 증상 사전 symptoms.ts 와 같은 방식)
//   - 출처 원문을 옮긴 고정 내용만. AI 로 만들지 않는다. 문장마다 출처
//   - 🔄 2026-12-02 공개(reviewed: true) — 검수표 docs/review/2026-12-02_바꿔쓴문장_검수표.md, 진기가 최종 검수를 Claude 추천대로 맡김. 새로 넣는 줄은 다시 reviewed: false 로 넣는다 → reviewedOnly() 를 거친 것만 화면에 나간다.
//     원문을 우리말로 옮긴 문장이라 Claude 가 원문과 대조 검수 → 진기가 최종 검수한 뒤 true 로 바꾼다
//     (2026-11-26 독자 전환으로 「둘이 대조」 대체 · 시점은 공식 도메인 사기 직전 · 정식 배포 직전 — CLAUDE.md 「증상 정보」 줄)
//     원문을 그대로 옮긴 문장은 한 명 확인으로 공개. 검수 때 볼 점: docs/research/2026-11-29_공개전_검수_체크리스트.md
//   - 영양제: 「연골을 이루는 성분」 같은 사실까지. 효과·좋아짐·질병 관련 문장, 질병별 추천, 용량, 특정 제품 연결 없음
//   - 시기별 안내: 누구에게나 같은 일반 정보. 이 개에 대한 판정 없음. 약 이름·용량 없음
//   - 병원 찾기: 특정 병원을 고르지 않는다. 지도 검색 링크와 「전화로 확인할 것」만 (진료 분야·24시·입원 공공데이터가 없어서 — 설계 4절)
// 2026-11-27 진기 결정: 콘드로이틴 기능 문장 뺌 · Merck 「대체로 근거가 뒤따르지 못했다」 인용 유지 · NCCIH 는 「사람 대상 자료」 표시 ·
//   AAHA 주어 유지 — 원문(parasite-control · diagnostic-testing 페이지)을 받아 보니 구충·심장사상충·검사 문장은 다른 기관 인용이 아니라 AAHA 지침 본문, 「task force 의견 · 겉보기 건강한 개」 괄호도 원문에 있음
// ⚠️ 루테인은 원문 확인을 못 해서 넣지 않았다 (NEI 페이지에 성분 설명 문장이 없고, AOA 페이지는 열리지 않음)

import type { SymptomSource } from "./symptoms";

export type HealthSource = SymptomSource;

/** 출처 붙은 한 문장 */
export type SourcedLine = { text: string; sources: HealthSource[] };

/** 영양제 성분 하나 — 일반 설명만 */
export type SupplementInfo = {
  id: string;
  name: string;
  /** 다른 이름 — 봉투에 적힌 이름과 맞춰 보기용 */
  aka: string[];
  lines: SourcedLine[];
  reviewed: boolean;
};

export type GuideStageId = "social" | "puppy" | "young" | "adult" | "senior" | "all";

/** 시기별 안내 한 칸 */
export type LifeStageGuide = {
  id: GuideStageId;
  title: string;
  /** 이 시기가 언제인지 — 출처의 정의를 옮긴 것 */
  when: string;
  lines: SourcedLine[];
  reviewed: boolean;
};

// 출처 — 2026-11-26 페이지를 열어 문장을 대조했다 (원문 구절은 각 항목 옆 주석)
const NCCIH_GC: HealthSource = { title: "NCCIH (미국 국립보건원 · 사람 대상 자료) — Glucosamine and Chondroitin for Osteoarthritis (2023)", url: "https://www.nccih.nih.gov/health/glucosamine-and-chondroitin-for-osteoarthritis" };
const NCCIH_O3: HealthSource = { title: "NCCIH (미국 국립보건원 · 사람 대상 자료) — Omega-3 Supplements: What You Need To Know (2024)", url: "https://www.nccih.nih.gov/health/omega3-supplements-what-you-need-to-know" };
const NCCIH_PRO: HealthSource = { title: "NCCIH (미국 국립보건원 · 사람 대상 자료) — Probiotics: Usefulness and Safety (2019)", url: "https://www.nccih.nih.gov/health/probiotics-usefulness-and-safety" };
const FDA_XYLITOL: HealthSource = { title: "미국 FDA — Paws Off Xylitol; It's Dangerous for Dogs (2025)", url: "https://www.fda.gov/consumers/consumer-updates/paws-xylitol-its-dangerous-dogs" };
const MERCK_NUTRA: HealthSource = { title: "Merck Veterinary Manual — Nutraceuticals and Dietary Supplements in Veterinary Patients (Robinson, 2022 · 2025 갱신)", url: "https://www.merckvetmanual.com/management-and-nutrition/complementary-and-alternative-veterinary-medicine/nutraceuticals-and-dietary-supplements" };
const AVSAB: HealthSource = { title: "AVSAB (미국 수의동물행동학회) — Position Statement on Puppy Socialization (2008)", url: "https://avsab.org/wp-content/uploads/2019/01/Puppy-Socialization-Position-Statement-FINAL.pdf" };
const AAHA_STAGES: HealthSource = { title: "AAHA 2019 Canine Life Stage Guidelines — Canine Life Stage Definitions", url: "https://www.aaha.org/resources/life-stage-canine-2019/canine-life-stage-definitions/" };
const AAHA_PARASITE: HealthSource = { title: "AAHA 2019 Canine Life Stage Guidelines — Parasite Control", url: "https://www.aaha.org/resources/life-stage-canine-2019/parasite-control/" };
const AAHA_TESTS: HealthSource = { title: "AAHA 2019 Canine Life Stage Guidelines — Diagnostic Testing for Each Life Stage", url: "https://www.aaha.org/resources/life-stage-canine-2019/diagnostic-testing-for-each-life-stage/" };
const AAHA_DENTAL: HealthSource = { title: "AAHA 2019 Canine Life Stage Guidelines — Dental Care", url: "https://www.aaha.org/resources/life-stage-canine-2019/dental-care-2/" };

const line = (text: string, ...sources: HealthSource[]): SourcedLine => ({ text, sources });

// ── A1 영양제 성분 ──────────────────────────────────────────────
export const SUPPLEMENTS: SupplementInfo[] = [
  {
    id: "glucosamine", name: "글루코사민", aka: ["glucosamine"], reviewed: true,
    lines: [
      // "Glucosamine and chondroitin are constituents of cartilage, a component of the joints."
      line("관절의 한 부분인 연골을 이루는 성분 중 하나예요.", NCCIH_GC),
      // "Glucosamine is a building block for molecules called glycosaminoglycans that are part of the structure of cartilage."
      line("연골 구조의 일부인 글리코사미노글리칸이라는 분자를 만드는 재료예요.", NCCIH_GC),
    ],
  },
  {
    id: "chondroitin", name: "콘드로이틴", aka: ["chondroitin", "콘드로이친"], reviewed: true,
    lines: [
      line("관절의 한 부분인 연골을 이루는 성분 중 하나예요.", NCCIH_GC),
      // 「연골이 눌리는 힘을 버티는 데 관여」(원문 "plays a role in its resistance to compression")는 기능 설명이라 뺐다 — 2026-11-27 진기 결정. 「연골을 이루는 성분」까지만
    ],
  },
  {
    id: "omega3", name: "오메가3 지방산", aka: ["EPA", "DHA", "피시오일", "fish oil"], reviewed: true,
    lines: [
      // "Omega-3s (short for omega-3 fatty acids) are a kind of fat found in foods and in the human body."
      line("음식과 사람 몸속에 있는 지방의 한 종류예요.", NCCIH_O3),
      // "EPA and DHA are found in seafood, especially cold-water fish such as salmon, mackerel, and tuna."
      line("EPA · DHA 는 해산물, 특히 연어 · 고등어 · 참치 같은 찬물 생선에 들어 있어요.", NCCIH_O3),
      // "ALA (alpha-linolenic acid), is found in certain plant oils, such as flaxseed, soybean, and canola oils."
      line("ALA(알파리놀렌산)는 아마씨유 · 콩기름 · 카놀라유 같은 식물성 기름에 들어 있어요.", NCCIH_O3),
      // "Fish oil supplements contain EPA and DHA." / "Algal oils are a vegetarian source of DHA; some also contain EPA."
      line("피시오일 제품에는 EPA · DHA 가, 조류(藻類) 오일에는 DHA 가 들어 있어요.", NCCIH_O3),
    ],
  },
  {
    id: "probiotics", name: "프로바이오틱스 (유산균)", aka: ["probiotics", "유산균", "프리바이오틱스"], reviewed: true,
    lines: [
      // "Probiotics are live microorganisms ..." (뒤의 "intended to have health benefits" 는 효과 문장이라 옮기지 않음)
      line("살아 있는 미생물이에요.", NCCIH_PRO),
      // "The most common are bacteria that belong to groups called Lactobacillus and Bifidobacterium." / "... yeasts such as Saccharomyces boulardii."
      line("가장 흔한 것은 락토바실러스 · 비피도박테리움 무리의 세균이고, 사카로마이세스 불라르디 같은 효모도 쓰여요.", NCCIH_PRO),
      // "Prebiotics are nondigestible food components ..." (뒤의 "stimulate the growth ..." 는 옮기지 않음)
      line("이름이 비슷한 프리바이오틱스는 소화되지 않는 식품 성분을 말해요.", NCCIH_PRO),
    ],
  },
];

/** 영양제 칸 아래 일반 주의 — 이것도 검수 뒤 공개 */
export const SUPPLEMENT_NOTES: (SourcedLine & { reviewed: boolean })[] = [
  // "This sugar substitute, found in some human foods and dental products, can be poisonous to your dog." + 목록 "children's and adult chewable vitamins", "dietary supplements"
  { ...line("사람이 먹는 씹어 먹는 비타민이나 건강기능식품 중에는 자일리톨이 든 것이 있어요. 자일리톨은 개에게 독이 될 수 있어요.", FDA_XYLITOL), reviewed: true },
  // "Such economic success has, for the most part, not been accompanied by scientific evidence of efficacy."
  { ...line("Merck 수의 매뉴얼은 동물용 영양제 시장이 커졌지만 대체로 과학적 근거가 뒤따르지 못했다고 적고 있어요.", MERCK_NUTRA), reviewed: true },
];

/** 영양제 칸에 늘 붙는 고정 문장 (우리 말 — 판단 없음) */
export const SUPPLEMENT_DISCLAIMER = "성분이 무엇인지에 대한 일반 설명이에요. 견강하게는 특정 영양제를 골라 드리지 않고, 주는 양도 정하지 않아요. 영양제는 수의사와 상의해 주세요.";

// ── A3 시기별 안내 ──────────────────────────────────────────────
export const GUIDE_STAGES: LifeStageGuide[] = [
  {
    id: "social", title: "생후 3개월까지", when: "강아지 사회화에서 가장 중요한 시기", reviewed: true,
    lines: [
      // "THE PRIMARY AND MOST IMPORTANT time for puppy socialization is the first three months of life. During this time puppies should be exposed to as many new people, animals, stimuli and environments as can be achieved safely and without causing overstimulation ..."
      line("AVSAB 는 생후 첫 3개월을 사회화에서 가장 중요한 시기로 보고, 이 시기에 지나친 자극으로 겁먹거나 피하지 않는 선에서 안전하게, 되도록 많은 새로운 사람 · 동물 · 자극 · 환경을 겪게 하라고 적고 있어요.", AVSAB),
      // "In general, puppies can start puppy socialization classes as early as 7-8 weeks of age. Puppies should receive a minimum of one set of vaccines at least 7 days prior to the first class and a first deworming."
      line("퍼피 클래스(사회화 교실)는 보통 생후 7~8주부터 다닐 수 있고, 첫 수업 7일 전까지 백신을 한 번 이상 맞고 첫 구충을 마치라고 적고 있어요.", AVSAB),
      // "Visits to dog parks or other areas that are not sanitized and/or are highly trafficked by dogs of unknown vaccination or disease status should be avoided."
      line("소독되지 않는 곳, 접종 · 건강 상태를 모르는 개가 많이 다니는 곳(예: 반려견 놀이터)은 피하라고 적고 있어요.", AVSAB),
      // "... deworming beginning as soon as 2 wk of age and repeated every 2 wk until routine monthly treatment is initiated ..."
      line("AAHA 지침은 강아지 구충을 빠르면 생후 2주부터 시작해 2주마다 하다가 매달 하는 구충으로 넘어간다고 적고 있어요.", AAHA_PARASITE),
      // "... starting heartworm preventive in puppies as early as label allows, generally no later than 8 wk of age ..., and continuing year-round for the life of the dog"
      line("AAHA 지침은 심장사상충 약을 제품 표시가 허용하는 가장 이른 때, 보통 늦어도 생후 8주에는 시작해 평생 1년 내내 이어 가라고 적고 있어요.", AAHA_PARASITE),
      // 표 "Fecal testing for parasites — Puppy: 4 in the first year"
      line("대변 기생충 검사는 첫해에 4번으로 표에 적혀 있어요.", AAHA_TESTS),
    ],
  },
  {
    id: "puppy", title: "강아지 시기", when: "빠른 성장이 끝날 때까지 — 보통 6~9개월, 견종 · 크기에 따라 달라요", reviewed: true,
    lines: [
      // Table 1 "Puppy — From birth to cessation of rapid growth (~6–9 months, varying with breed and size)"
      line("AAHA 지침은 태어나서 빠른 성장이 끝날 때까지(약 6~9개월, 견종 · 크기에 따라 다름)를 강아지 시기로 나눠요.", AAHA_STAGES),
      // "Puppies should be handled from birth, learning to accept manipulation of all body parts."
      line("AVSAB 는 태어날 때부터 몸 곳곳을 만지는 데 익숙해지게 하라고 적고 있어요.", AVSAB),
      // "Puppies that are used to being crated will be less stressed if they must be hospitalized or be confined for travel by plane or car."
      line("크레이트(이동장)에 익숙한 강아지는 입원하거나 이동할 때 스트레스를 덜 받는다고 적고 있어요.", AVSAB),
      // "... owners of puppies that have passed this milestone are strongly encouraged to continue to socialize ... However, owners of puppies displaying fear should seek veterinary guidance."
      line("생후 3개월이 지나도 할 수 있는 만큼 여러 사람 · 동물 · 장소를 계속 겪게 하고, 겁을 보이는 강아지는 수의사에게 도움을 받으라고 적고 있어요.", AVSAB),
    ],
  },
  {
    id: "young", title: "어린 성견", when: "다 자랄 때까지 — 대부분 3~4살", reviewed: true,
    lines: [
      // "Young adult — From cessation of rapid growth to completion of physical and social maturation, which occurs in most dogs by 3 to 4 years of age"
      line("빠른 성장이 끝난 뒤 몸과 사회성이 다 자랄 때까지를 어린 성견으로 나누고, 대부분 3~4살에 다 자란다고 적고 있어요.", AAHA_STAGES),
      // "Heartworm testing beginning at 7–12 mo of age allows early detection and treatment." / 표 "Heartworm — Young Adult: Annually"
      line("심장사상충 검사는 생후 7~12개월에 시작하고, 그 뒤 매년 하도록 적고 있어요.", AAHA_PARASITE, AAHA_TESTS),
      // 표 "Fecal testing for parasites — Young Adult: 1–4 times/yr based on use of preventive product and lifestyle"
      line("대변 기생충 검사는 1년에 1~4번 — 기생충 약을 쓰는지와 생활 방식에 따라 다르다고 표에 적혀 있어요.", AAHA_TESTS),
    ],
  },
  {
    id: "adult", title: "성견", when: "다 자란 뒤 노령기 전까지 — 나이는 견종 · 크기마다 달라요", reviewed: true,
    lines: [
      // "Mature adult — From completion of physical and social maturation until the last 25% of estimated lifespan (breed and size dependent)"
      line("다 자란 뒤 추정 수명의 마지막 25% 전까지를 성견으로 나누고, 견종 · 크기에 따라 다르다고 적고 있어요.", AAHA_STAGES),
      // 표 "CBC — Mature Adult: Annually" · "Chemistry — Minimum annually" · "Urinalysis — Annually" · "Heartworm / Tick-borne disease — Annually"
      line("혈액 검사(혈구 · 생화학)와 소변 검사, 심장사상충 · 진드기 매개 질환 검사를 1년에 한 번(생화학은 최소 1년에 한 번)으로 표에 적고 있어요 (겉보기에 건강한 개 기준, 지침 위원회 의견).", AAHA_TESTS),
    ],
  },
  {
    id: "senior", title: "노령기", when: "추정 수명의 마지막 25%부터 — 견종 수명으로 가늠해요", reviewed: true,
    lines: [
      // "Senior — From the last 25% of estimated lifespan through end-of-life." / "... an individual dog's lifespan, generally predicted by breed lifespan ..."
      line("추정 수명의 마지막 25%부터를 노령기로 나누고, 수명은 보통 견종 수명으로 가늠한다고 적고 있어요. 그래서 견강하게도 몇 살부터라고 정하지 않아요.", AAHA_STAGES),
      // 표 "CBC — Senior: Every 6–12 mo" · "Chemistry — Comprehensive every 6–12 mo" · "Urinalysis — Every 6–12 mo"
      line("혈액 검사와 소변 검사를 6~12개월마다로 표에 적고 있어요 (겉보기에 건강한 개 기준, 지침 위원회 의견).", AAHA_TESTS),
    ],
  },
  {
    id: "all", title: "모든 시기", when: "나이와 관계없이", reviewed: true,
    lines: [
      // "dental care must be incorporated into each dog's preventive healthcare plan and discussed at every visit"
      line("AAHA 지침은 치아 관리를 개마다 건강관리 계획에 넣고, 병원에 갈 때마다 이야기해야 한다고 적고 있어요.", AAHA_DENTAL),
      // "Discuss avoidance of hard toys, bones, and chews that could damage teeth"
      line("이를 상하게 할 수 있는 딱딱한 장난감 · 뼈 · 껌은 피하는 것을 이야기하라고 적고 있어요.", AAHA_DENTAL),
    ],
  },
];

/** 시기별 칸에 늘 붙는 고정 문장 */
export const STAGE_DISCLAIMER = "누구에게나 같은 일반 정보예요. 우리 강아지에게 맞는 일정은 동물병원과 정해 주세요.";

/** 「강아지 정보」에서 그 개의 월령 칸으로 바로 가는 링크용 — 칸을 고를 뿐, 개에 대한 판정은 아니다.
 *  노령기는 견종 수명에 따라 달라 나이로 정하지 않는다 → 4살 이상은 「성견」 칸(바로 아래가 노령기) */
export function guideStageForMonths(months: number): GuideStageId | null {
  if (!Number.isFinite(months) || months < 0) return null;
  if (months < 3) return "social";
  if (months < 9) return "puppy";
  if (months < 48) return "young";
  return "adult";
}

// ── A2 동물병원 찾기 ────────────────────────────────────────────
const kakao = (q: string) => `https://map.kakao.com/?q=${encodeURIComponent(q)}`;

/** 조건별 지도 검색 — 검색어가 병원 이름 · 소개에 들어간 곳이 나온다. 특정 병원을 고르지 않는다 */
export const HOSPITAL_CONDITION_SEARCH = [
  { label: "24시 동물병원 찾기", query: "24시 동물병원" },
  { label: "야간 진료 동물병원 찾기", query: "야간 동물병원" },
  { label: "입원 되는 동물병원 찾기", query: "동물병원 입원" },
  { label: "일요일 · 공휴일 동물병원 찾기", query: "일요일 동물병원" },
].map((s) => ({ ...s, url: kakao(s.query) }));

/** 진료 분야로 찾기 */
export const HOSPITAL_FIELD_SEARCH = [
  { label: "치과", query: "동물병원 치과" },
  { label: "안과", query: "동물병원 안과" },
  { label: "피부과", query: "동물병원 피부과" },
  { label: "정형외과", query: "동물병원 정형외과" },
  { label: "CT · MRI", query: "동물병원 CT MRI" },
  { label: "한방", query: "동물병원 한방" },
].map((s) => ({ ...s, url: kakao(s.query) }));

/** 가기 전에 전화로 확인할 것 — 건강 판단이 아니라 병원 운영 확인 */
export const HOSPITAL_PHONE_CHECKS = [
  "지금 진료하는지 — 진료 시간, 야간 · 휴일 진료",
  "24시간이라면, 밤에도 수의사가 병원에 있는지",
  "입원이 되는지, 밤에 입원한 강아지를 누가 돌보는지",
  "보려는 진료(예: 치과 · 안과)를 보는 수의사가 있는지, 예약이 필요한지",
  "진료비가 대략 얼마인지, 야간 · 휴일에 달라지는지",
] as const;

export const HOSPITAL_SEARCH_NOTE = "카카오맵 검색으로 열려요. 검색어가 병원 이름이나 소개에 들어간 곳이 나오고, 지도 정보는 바뀔 수 있어요. 특정 병원을 골라 드리지 않아요.";
