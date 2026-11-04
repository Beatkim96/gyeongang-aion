// 증상 정보 사전 — 🔴 출처 있는 고정 내용만. AI 로 만들지 않는다 (2026-10-27 설계 3절 · 교수님 피드백 3번 결정).
// 초안 원본: docs/research/2026-10-27_증상정보_출처.md (출처별 원문 구절이 거기 있다). 지금은 전부 reviewed: false.
// 규칙
//   - reviewed: true 인 항목만 화면에 보인다. 초안은 false 로 넣고, 진기·윤진님이 출처와 대조한 뒤 true 로 바꾼다
//   - 원인은 「예시」만 — 순서·확률·빈도를 적지 않는다
//   - 🔴 약 이름·용량 금지. 증상을 입력받아 판단하는 기능 없음 (목록에서 고르기만)
//   - 진단·처방·「괜찮다」 문장 금지 (수의사법)
//   - 조사 초안의 ⚠️ 항목(구토 금식 · 설사 담백식 · 기관 허탈 관리 · 음수량 1kg당 100ml)은 진기 결정 전이라 넣지 않았다
//   - 2026-10-27 점검으로 뺀 것: 설사 「원래 사료로 돌아가 천천히 바꾼다」(관찰이 아니라 급여 지시) · 구토 「물·음식을 너무 많이/적게 주지 않는다」(무엇을 하라는지 모호)
//   - Merck 「When to See a Veterinarian」 표(MERCK_WHEN)는 「즉시 / 24시간 안」 열 구분을 확인 못 해서 시간 표현 없이 옮겼다

export type SymptomSource = { title: string; url: string };

/** 「바로 동물병원에 가야 하는 신호」 한 줄 */
export type EmergencySign = {
  text: string;
  /** 출처 — 하나 이상 */
  sources: SymptomSource[];
  reviewed: boolean;
};

/** 증상 카드 하나 */
export type SymptomInfo = {
  id: string;
  name: string;
  /** 흔히 알려진 원인의 예시 — 순서·확률 없음 */
  causeExamples: string[];
  /** 집에서 지켜볼 것 */
  watchAtHome: string[];
  /** 병원에 가야 하는 신호 (이 증상에 붙은 것) */
  vetSigns: string[];
  /** 하지 말 것 — 출처에서 못 찾았으면 비워 둔다 */
  avoid: string[];
  sources: SymptomSource[];
  reviewed: boolean;
};

// 출처 — 번호는 조사 초안의 S 번호
const CORNELL_ER: SymptomSource = { title: "Cornell Riney Canine Health Center — When to go to the ER (2025)", url: "https://riney.vet.cornell.edu/member-benefits-health-tips/when-to-go-to-the-er-june-2025" }; // S1
const CORNELL_VOMITING: SymptomSource = { title: "Cornell Riney Canine Health Center — Vomiting", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-topics/vomiting" }; // S2
const MERCK_VOMITING: SymptomSource = { title: "Merck Veterinary Manual (Pet Owner) — Vomiting in Dogs", url: "https://www.merckvetmanual.com/dog-owners/digestive-disorders-of-dogs/vomiting-in-dogs" }; // S3
const MERCK_GI: SymptomSource = { title: "Merck Veterinary Manual (Pet Owner) — Disorders of the Stomach and Intestines in Dogs", url: "https://www.merckvetmanual.com/dog-owners/digestive-disorders-of-dogs/disorders-of-the-stomach-and-intestines-in-dogs" }; // S4
const CORNELL_DIARRHEA: SymptomSource = { title: "Cornell Riney Canine Health Center — Diarrhea", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-topics/diarrhea" }; // S5
const MERCK_WHEN: SymptomSource = { title: "Merck Veterinary Manual — When to See a Veterinarian", url: "https://www.merckvetmanual.com/multimedia/table/when-to-see-a-veterinarian" }; // S6
const TAMU_EMERGENCY: SymptomSource = { title: "Texas A&M CVM Pet Talk — Recognizing a Pet Emergency", url: "https://vetmed.tamu.edu/news/pet-talk/recognizing-a-pet-emergency/" }; // S7
const CORNELL_RESP: SymptomSource = { title: "Cornell Riney Canine Health Center — Canine respiratory disease outbreaks", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-topics/canine-respiratory-disease-outbreaks" }; // S8
const CORNELL_TRACHEA: SymptomSource = { title: "Cornell Riney Canine Health Center — Tracheal collapse", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-topics/tracheal-collapse" }; // S9
const MERCK_LUNG: SymptomSource = { title: "Merck Veterinary Manual (Pet Owner) — Lung and Airway Disorders of Dogs", url: "https://www.merckvetmanual.com/dog-owners/lung-and-airway-disorders-of-dogs/introduction-to-lung-and-airway-disorders-of-dogs" }; // S10
const MERCK_ITCH: SymptomSource = { title: "Merck Veterinary Manual (Pet Owner) — Itching (Pruritus) in Dogs", url: "https://www.merckvetmanual.com/dog-owners/skin-disorders-of-dogs/itching-pruritus-in-dogs" }; // S11
const CORNELL_ALLERGY: SymptomSource = { title: "Cornell Riney Canine Health Center — Canine Allergies (2024)", url: "https://riney.vet.cornell.edu/member-benefits-health-tips/canine-allergies-february-0" }; // S12
const TAMU_ATOPIC: SymptomSource = { title: "Texas A&M CVM Pet Talk — Atopic Dermatitis", url: "https://vetmed.tamu.edu/news/pet-talk/atopic-dermatitis/" }; // S13
const CORNELL_FLEAS: SymptomSource = { title: "Cornell Riney Canine Health Center — Fleas", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-topics/fleas" }; // S14
const CORNELL_LIMP: SymptomSource = { title: "Cornell Riney Canine Health Center — Taking your limping dog to the veterinarian", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-information/what-to-expect-when-taking-your-limping-dog-to-the-veterinarian" }; // S15
const CORNELL_PUPD: SymptomSource = { title: "Cornell Riney Canine Health Center — Polyuria and Polydipsia (2024)", url: "https://riney.vet.cornell.edu/member-benefits-health-tips/polyuria-polydipsia-april-2024" }; // S16
const ASPCA_FOODS: SymptomSource = { title: "ASPCA — People Foods to Avoid Feeding Your Pets", url: "https://www.aspca.org/pet-care/animal-poison-control/people-foods-avoid-feeding-your-pets" }; // S17
const ASPCA_POISON: SymptomSource = { title: "ASPCA — What to Do if Your Pet Is Poisoned", url: "https://www.aspca.org/news/what-do-if-your-pet-poisoned" }; // S18
const ASPCA_EMERGENCY: SymptomSource = { title: "ASPCA — Emergency Care for Your Pet", url: "https://www.aspca.org/pet-care/general-pet-care/emergency-care-your-pet" }; // S19
const CORNELL_SEIZURE: SymptomSource = { title: "Cornell Riney Canine Health Center — Managing seizures", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-topics/managing-seizures" }; // S20
const CORNELL_GDV: SymptomSource = { title: "Cornell Riney Canine Health Center — Gastric dilatation volvulus (bloat)", url: "https://www.vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-topics/gastric-dilatation-volvulus-gdv-or-bloat" }; // S21

const sign = (text: string, ...sources: SymptomSource[]): EmergencySign => ({ text, sources, reviewed: false });

export const EMERGENCY_SIGNS: EmergencySign[] = [
  sign("숨쉬기 힘들어함 (잇몸·혀가 푸르스름함, 목을 길게 빼고 숨 쉼 포함)", CORNELL_ER, ASPCA_EMERGENCY),
  sign("갑자기 쓰러짐, 힘이 빠짐, 다리를 제대로 못 씀", CORNELL_ER, ASPCA_EMERGENCY),
  sign("독성 물질이나 소화 안 되는 물건(장난감·양말 등)을 삼킴", CORNELL_ER),
  sign("초콜릿·포도·약 등 독성 물질을 먹음", CORNELL_ER, ASPCA_FOODS),
  sign("경련(발작)이 5분 넘게 이어지거나, 짧은 간격으로 여러 번 반복됨", CORNELL_ER, CORNELL_SEIZURE),
  sign("처음 경련을 했음 (멈췄더라도 진료 필요)", CORNELL_ER, CORNELL_SEIZURE),
  sign("배가 부풀어 오르고, 토하려 하는데 아무것도 안 나옴", CORNELL_ER, CORNELL_GDV, MERCK_GI),
  sign("배가 부풀면서 안절부절못함, 침을 많이 흘림, 숨이 빨라짐", MERCK_GI, CORNELL_GDV),
  sign("24시간 안에 구토·설사가 반복됨 — 특히 피, 무기력, 밥 거부가 함께 있을 때", CORNELL_ER),
  sign("소변을 보려 하는데 잘 안 나옴", CORNELL_ER),
  sign("사고(차에 치임 등) 등 외상 — 겉으로 안 보이는 내부 손상이 있을 수 있음", CORNELL_ER),
  sign("심하게 아파함 (울부짖음, 떨림, 움직이지 못함)", CORNELL_ER),
  sign("눈을 다침", CORNELL_ER),
  sign("전선을 씹음", CORNELL_ER),
  sign("뱀에 물림", CORNELL_ER),
  sign("더위에 노출된 뒤 심한 헐떡임, 침 흘림, 기운 없음, 구토, 쓰러짐", CORNELL_ER),
  sign("벌레에 쏘이거나 원인 모를 노출 뒤 얼굴이 붓거나, 두드러기, 구토, 숨쉬기 힘들어함", CORNELL_ER),
  sign("잇몸이 창백함", ASPCA_EMERGENCY, CORNELL_GDV),
  sign("의식을 잃음", ASPCA_POISON, ASPCA_EMERGENCY),
  sign("피가 많이 남", ASPCA_POISON, ASPCA_EMERGENCY),
  sign("일어서지 못함, 마비된 것처럼 보임", ASPCA_EMERGENCY),
  sign("출산이 어려움, 발정기가 아닌데 생식기에서 피가 남", CORNELL_ER),
];

export const SYMPTOMS: SymptomInfo[] = [
  {
    id: "vomiting", name: "구토", reviewed: false,
    causeExamples: ["소화기 질환", "신장·간 기능 이상", "췌장염", "신경계 질환", "자극성 물질·독성 물질 섭취", "소화 안 되는 물건으로 장이 막힘"],
    watchAtHome: [
      "몇 번 토했는지, 하루 한두 번보다 많은지",
      "토사물에 피가 섞였는지, 커피 찌꺼기 같은 것이 보이는지",
      "기운이 없는지, 배를 아파하는지, 열이 있는지",
      "구토가 24시간 넘게 이어지는지",
      "일주일에 한 번이라도 반복되는지",
      "토하기 전 헛구역질이 있었는지 — 예고 없이 나오면 구토가 아닌 역류일 수 있음",
    ],
    vetSigns: [
      "토사물에 피, 또는 커피 찌꺼기 같은 것이 있음",
      "기운이 없거나, 배를 아파하거나, 열이 있음",
      "24시간 넘게 이어짐",
      "하루 한두 번보다 자주 토함",
      "탈수, 기운 없음, 체중 감소가 함께 있음",
      "토하려 하는데 아무것도 안 나오고 배가 부풂 — 바로 병원",
    ],
    avoid: [
      "구토를 대수롭지 않게 넘기지 않는다",
      "물을 끊지 않는다 (수의사가 수액을 주는 경우 제외)",
    ],
    sources: [CORNELL_VOMITING, MERCK_VOMITING, MERCK_GI],
  },
  {
    id: "diarrhea", name: "설사", reviewed: false,
    causeExamples: ["먹으면 안 되는 것을 먹음", "사료를 너무 빨리 바꿈", "스트레스 (병원 방문, 호텔링 등)", "장내 기생충", "바이러스 감염", "소화관의 감염·염증", "이물 섭취, 독성 물질, 알레르기"],
    watchAtHome: [
      "신선한 물을 항상 둔다",
      "자주 밖에 데리고 나간다",
      "변이 검거나 타르 같은지, 생피가 섞였는지",
      "구토가 함께 있는지",
      "밥을 계속 안 먹는지, 기운이 없는지",
      "이틀 넘게 묽은 변이 이어지는지",
    ],
    vetSigns: [
      "묽은 변이 이틀 넘게 이어짐",
      "변이 검고 타르 같거나 생피가 섞임",
      "구토가 함께 있음",
      "밥을 계속 안 먹음, 기운이 없음",
      "피가 섞이거나 냄새가 심하거나 참지 못하는 설사",
      "배변하려고 힘을 주는데 안 나옴",
    ],
    avoid: [
      "수의사 지시 없이 사람용 지사제·위장약을 주지 않는다",
      "설사가 나을 때까지 기름진 음식·간식을 많이 주지 않는다",
    ],
    sources: [CORNELL_DIARRHEA, MERCK_GI, MERCK_WHEN],
  },
  {
    id: "appetite_loss", name: "식욕 저하", reviewed: false,
    causeExamples: ["장이 막힘", "위궤양", "염증성 장질환", "소화관 종양", "호흡기 감염"],
    watchAtHome: [
      "밥을 안 먹은 시간이 얼마나 되는지",
      "물도 안 마시는지",
      "평소 잘 먹던 개가 갑자기 거부하는지",
      "구토·설사·무기력이 함께 있는지",
    ],
    vetSigns: [
      "24시간 넘게 안 먹거나 기운이 없음",
      "24시간 동안 먹지도 마시지도 않음",
      "구토와 함께 기운이 없거나 배를 아파함",
      "기침·숨쉬기 문제와 함께 식욕이 줄어듦",
    ],
    avoid: [],
    sources: [MERCK_WHEN, TAMU_EMERGENCY, MERCK_GI, CORNELL_RESP],
  },
  {
    id: "cough", name: "기침", reviewed: false,
    causeExamples: ["호흡기(기도·폐) 문제", "울혈성 심부전 등 다른 장기 문제", "호흡기 감염 (켄넬코프 등 전염성 호흡기 질환)", "기관 허탈"],
    watchAtHome: [
      "마른기침인지, 가래나 피가 섞이는지",
      "숨이 가쁘거나 얕은지, 숨 쉴 때 소리가 나는지",
      "콧물·눈곱, 재채기가 함께 있는지",
      "기운이 없거나 식욕이 줄었는지",
    ],
    vetSigns: [
      "숨쉬기 힘들어함 — 바로 병원",
      "잇몸·혀가 파랗게 변함 — 바로 병원",
      "기절함 — 바로 병원",
      "기침과 함께 기운이 없거나 식욕이 줄어듦",
      "기침이나 재채기가 계속됨",
    ],
    avoid: ["전염되지 않는다고 확실해질 때까지 다른 개와 만나게 하지 않는다"],
    sources: [CORNELL_RESP, CORNELL_TRACHEA, MERCK_LUNG],
  },
  {
    id: "itching", name: "가려움", reviewed: false,
    causeExamples: ["벼룩·진드기 등 기생충", "감염 (세균·효모)", "알레르기 — 벌레 물림, 음식, 꽃가루·곰팡이·먼지", "집먼지진드기, 동물 비듬 등 일 년 내내 있는 알레르기 원인"],
    watchAtHome: [
      "피부를 과하게 긁거나 깨물거나 핥는지",
      "가려움이 온몸인지 한 부위인지",
      "털 빠짐, 비듬, 냄새, 진물이 있는지",
      "얼굴·귀·발·겨드랑이·사타구니·엉덩이 쪽을 문지르거나 핥는지",
      "귀가 빨갛게 붓거나 고름이 나오는지",
      "꼬리 근처 등 쪽 털 빠짐·붉어짐, 벼룩 배설물(검은 가루)이 보이는지",
      "눈이 빨갛거나 재채기를 하는지",
    ],
    vetSigns: [
      "처음 나타난 가려움",
      "발진, 털이 과하게 빠짐, 머리를 계속 흔듦, 몸을 계속 씹거나 긁음",
    ],
    avoid: [],
    sources: [MERCK_ITCH, CORNELL_ALLERGY, TAMU_ATOPIC, CORNELL_FLEAS],
  },
  {
    id: "limping", name: "절뚝거림", reviewed: false,
    causeExamples: ["무릎 인대(전십자인대) 손상", "관절염 (고관절·팔꿈치·어깨)", "고관절·팔꿈치 이형성증", "슬개골 탈구", "힘줄·근육 손상", "척추·목 문제", "발 부상·감염", "뼈 종양"],
    watchAtHome: [
      "절뚝이는 모습을 영상으로 찍어 둔다 — 병원에서는 안 보일 수 있음",
      "언제 시작됐는지, 갑자기인지 서서히인지",
      "나아지는지, 나빠지는지, 다리를 바꿔 가며 저는지",
      "계단·점프·일어서기·운동을 힘들어하는지",
      "최근 활동·부상·생활 변화가 있었는지",
    ],
    vetSigns: [
      "하루 이틀 넘게 절뚝거림",
      "통증이 심하거나, 갑자기 생겼거나, 나빠짐",
      "피가 나거나, 24시간 넘게 이어짐",
      "휘청거림 등 걷는 데 문제가 있음, 관절이 부음",
    ],
    avoid: ["사람용 진통제를 주지 않는다 — 수의사와 먼저 상의"],
    sources: [CORNELL_LIMP, TAMU_EMERGENCY, MERCK_WHEN],
  },
  {
    id: "drinking_more", name: "물 많이 마심", reviewed: false,
    causeExamples: ["요로 감염", "당뇨병", "신장 질환", "부신 질환", "중성화하지 않은 암컷의 자궁축농증", "간 질환", "렙토스피라증", "통증·스트레스·더위", "초콜릿 섭취"],
    watchAtHome: [
      "물그릇을 얼마나 자주 채우는지",
      "밖에 나가자는 횟수가 늘었는지, 실내 실수가 있는지, 자는 동안 소변이 새는지",
    ],
    vetSigns: [
      "평소보다 물을 많이 마시거나 소변을 많이 본다고 느껴짐",
    ],
    avoid: ["물을 제한하지 않는다 — 진료 전까지는 필요한 물로 봐야 하고, 제한하면 탈수·전해질 이상이 생길 수 있음"],
    sources: [CORNELL_PUPD, MERCK_WHEN, ASPCA_FOODS],
  },
  {
    id: "lethargy", name: "무기력", reviewed: false,
    causeExamples: ["장이 막힘", "호흡기 감염", "자일리톨 섭취", "열사병", "내부 출혈·신경 질환·심장 문제"],
    watchAtHome: [
      "기운 없는 상태가 24시간 넘게 이어지는지",
      "평소보다 잠이 늘고 놀려고 하지 않는지",
      "밥을 안 먹는지",
      "구토·기침·숨쉬기 문제가 함께 있는지",
      "더운 곳에 있었는지, 무엇을 주워 먹었는지",
    ],
    vetSigns: [
      "24시간 넘게 기운이 없거나 밥을 안 먹음",
      "심한 무기력",
      "기운이 없으면서 구토가 24시간 넘음, 배를 아파함, 열이 있음",
      "기운이 없으면서 기침하거나 숨쉬기 힘들어함",
      "갑자기 쓰러지거나 힘이 빠짐 — 바로 병원",
    ],
    avoid: [],
    sources: [TAMU_EMERGENCY, MERCK_WHEN, CORNELL_RESP, CORNELL_ER],
  },
];

/** 화면에 보일 것만 — 검수(reviewed: true)를 거친 항목 */
export function reviewedOnly<T extends { reviewed: boolean }>(items: readonly T[]): T[] {
  return items.filter((item) => item.reviewed === true);
}

/** 매 증상 카드에 붙는 고정 문장 */
export const SYMPTOM_DISCLAIMER = "원인은 여러 가지일 수 있어 확실하지 않습니다. 진단과 치료는 수의사에게 받으세요.";

/** 지도 검색 링크 — 특정 병원을 고르지 않는다 */
export const HOSPITAL_SEARCH = [
  { label: "가까운 동물병원 찾기", url: `https://map.kakao.com/?q=${encodeURIComponent("동물병원")}` },
  { label: "24시 동물병원 찾기", url: `https://map.kakao.com/?q=${encodeURIComponent("24시 동물병원")}` },
] as const;
