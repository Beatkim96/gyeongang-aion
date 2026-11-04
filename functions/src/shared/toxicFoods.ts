// 🔴 위험 식품 고정 목록 — AI로 만들지 않는다 (스펙 6절). 목록에 없으면 「확인되지 않음 — 수의사 문의」.
// 출처: 윤진님 자료조사 (2026-09-30, `바탕화면\AI융합\자료조사`) — 대표 문헌
//   Cortinovis C, Caloni F. Household Food Items Toxic to Dogs and Cats. Front Vet Sci 2016;3:26. doi:10.3389/fvets.2016.00026
// 규칙
//   - note 는 「왜 위험한지」 한 줄만. 진단·처방 문장 금지 (수의사법)
//   - 🔴 중독량 숫자는 화면에 띄우지 않는다 — 「이만큼은 괜찮다」로 읽힐 수 있어서
//   - level: "toxic" = 독성 (출처 있음) · "caution" = 독은 아니지만 다치거나 탈이 날 수 있음 (뼈 = 손상·막힘, 날고기·날달걀 = 세균)

export type ToxicLevel = "toxic" | "caution";

export type ToxicFood = {
  /** 고정 id — 사람 음식 목록(humanFoods.ts 의 toxicId)이 이 값으로 연결한다 (2026-10-30 기능 4차 D). 바꾸지 말 것 */
  id: string;
  name: string;
  level: ToxicLevel;
  /** 사용자가 실제로 칠 이름들. 1글자는 단어가 정확히 같을 때만 잡는다 (「파」가 「파스타」에 걸리지 않게) */
  aliases: string[];
  /** 이 말이 들어 있으면 걸리지 않음 (「포도」 ≠ 「포도당」) */
  exclude?: string[];
  note: string;
  source: string;
};

const CORTINOVIS = "Cortinovis & Caloni (2016) Front Vet Sci 3:26";

export const TOXIC_FOODS: ToxicFood[] = [
  {
    id: "onion-garlic",
    name: "양파·마늘 (부추속 채소)",
    level: "toxic",
    aliases: ["양파", "마늘", "파", "대파", "쪽파", "실파", "부추", "달래", "양파즙", "마늘분말", "양파가루"],
    note: "적혈구를 파괴하는 성분이 있고, 익히거나 말려도 없어지지 않음",
    source: `${CORTINOVIS}; Salgado et al. (2011) J Venom Anim Toxins`,
  },
  {
    id: "grape-raisin",
    name: "포도·건포도",
    level: "toxic",
    aliases: ["포도", "건포도", "청포도", "샤인머스캣", "거봉", "머스캣", "커런트", "포도주스"],
    exclude: ["포도당"],
    note: "급성 신부전 사례가 보고됨. 먹어도 되는 양이 개마다 크게 달라 정해져 있지 않음",
    source: `${CORTINOVIS}; Eubig et al. (2005) J Vet Intern Med`,
  },
  {
    id: "chocolate-caffeine",
    name: "초콜릿·카페인 (메틸잔틴)",
    level: "toxic",
    aliases: ["초콜릿", "초코", "코코아", "카카오", "커피", "에스프레소", "녹차", "홍차", "말차", "에너지음료", "콜라"],
    exclude: ["콜라겐", "콜라비"], // 2026-10-18 점검: 「콜라겐 츄」「콜라비」가 콜라로 걸렸다
    note: "테오브로민·카페인 성분 — 다크초콜릿·카카오 함량이 높을수록 위험",
    source: `${CORTINOVIS}; ASPCA Animal Poison Control Center`,
  },
  {
    id: "xylitol",
    name: "자일리톨",
    level: "toxic",
    aliases: ["자일리톨", "무설탕 껌", "무설탕껌", "무설탕 사탕", "자일리톨 껌"],
    note: "적은 양으로도 혈당이 급격히 떨어진 사례가 보고됨",
    source: `${CORTINOVIS}; Dunayer & Gwaltney-Brant (2006) JAVMA`,
  },
  {
    id: "macadamia",
    name: "마카다미아",
    level: "toxic",
    aliases: ["마카다미아", "마카다미아 너트"],
    note: "원인 성분은 밝혀지지 않았지만 적은 양에도 중독 증상이 나타날 수 있음",
    source: `${CORTINOVIS}; Hansen et al. (2000) Vet Hum Toxicol`,
  },
  {
    id: "alcohol-dough",
    name: "술·익히지 않은 반죽 (에탄올)",
    level: "toxic",
    aliases: ["술", "맥주", "소주", "와인", "막걸리", "양주", "빵반죽", "빵 반죽", "피자반죽", "피자 반죽", "생반죽"],
    exclude: ["맥주효모"], // 2026-10-18 점검: 강아지 영양제 「맥주효모」가 술로 걸렸다
    note: "알코올 — 익히지 않은 반죽은 배 속에서 발효하며 알코올이 생김",
    source: `${CORTINOVIS}; Houston & Head (1993) Can Vet J`,
  },
  {
    // 2026-10-07 윤진님 자료(독성식품 목록.hwp 7번)로 출처 확인. ASPCA 원문은 「날 뼈」를 들어 말하고 위험은 「손상·폐색」뿐이라
    // 이름을 「익힌 뼈」→「뼈」로 넓히고, 원문에 없는 「익히면 날카롭게 쪼개져」는 뺐다
    id: "bone",
    name: "뼈",
    level: "caution",
    aliases: ["뼈", "익힌 뼈", "날뼈", "닭뼈", "갈비뼈", "갈비 뼈", "생선뼈", "생선 가시", "족발 뼈"],
    note: "독성은 아니지만 소화기관을 다치게 하거나 막을 수 있음",
    source: "ASPCA Animal Poison Control Center — People Foods to Avoid Feeding Your Pets (Raw/Undercooked Meat, Eggs, and Bones)",
  },
  {
    // 2026-10-14 진기 결정. 뼈와 같은 ASPCA 항목에 날고기·날달걀이 같이 있어서, 뼈만 올리면 출처를 골라 쓴 셈이 된다.
    // 🔴 독성이 아니다 — 세균(병원체)·취급 위생 문제이고 사람에게도 해당한다. 생식하는 집을 「틀렸다」고 말하지 않는다: 사실 한 줄만.
    // ✅ 원문 대조 (2026-10-14 00:45, aspca.org 페이지를 직접 내려받아 확인):
    //   "Raw meat and raw eggs can contain bacteria such as Salmonella and E. coli that can be harmful to pets and humans alike."
    //   뼈: "Dogs/cats might sustain injury or obstruction to the gastrointestinal tract when ingesting bones, which could be serious and require surgery."
    //   같은 항목의 「날달걀의 효소가 비타민 흡수를 방해」 문장은 한 줄 규칙 때문에 싣지 않았다
    // 「생」 한 글자는 별칭에 넣지 않는다 (「생선구이」「생크림」이 걸린다). 조사: docs/research/2026-10-14_영양_산책보정과_생식.md
    id: "raw-meat-egg",
    name: "날고기·날달걀",
    level: "caution",
    aliases: ["날고기", "생고기", "생닭", "생소고기", "생돼지고기", "생오리", "육회", "날달걀", "생달걀", "날계란", "생계란", "생식"],
    exclude: ["생식빵"], // 2026-10-18 점검: 「생식빵」이 생식으로 걸렸다
    note: "살모넬라·대장균 같은 세균이 있을 수 있고, 반려동물과 사람 모두에게 해로울 수 있음",
    source: "ASPCA Animal Poison Control Center — People Foods to Avoid Feeding Your Pets (Raw/Undercooked Meat, Eggs, and Bones)",
  },
  {
    // 2026-10-31 진기 요청 「날생선 중 위험한 게 있는지 찾아보고, 아니면 경고 빼자」 → ASPCA 엔 생선이 없어 10/30 에 뗐던 것을 AVMA 로 다시 연결.
    // ✅ 원문 대조 (2026-10-31, AVMA 2012 Resolution #5 PDF — vin.com/Download/VNS/Resolution_5_raw_food_1.pdf):
    //   "Animal-source proteins of concern include beef, pork, poultry, fish, and other meat ... as well as milk* and eggs."
    //   "Never feed inadequately treated animal-source protein to cats and dogs"
    // 🔴 독성이 아니다 — 날고기와 같은 세균 문제. 연어중독병(Merck)은 미국 북서부 태평양 연안 지역 병이라 한국 경고 문구엔 쓰지 않는다
    // 「회」 한 글자는 낱말이 정확히 같을 때만 잡힌다 (matches 규칙). 조사: 2026-10-31 날생선 조사 (Merck · FDA · AKC 대조)
    id: "raw-fish",
    name: "날생선",
    level: "caution",
    aliases: ["날생선", "생선회", "회", "사시미", "생연어", "연어회", "광어회", "우럭회", "참치회", "방어회", "물회"],
    note: "익히지 않은 생선은 날고기처럼 세균이 있을 수 있어, 미국수의사회가 개·고양이에게 주지 말라고 권고함",
    source: "AVMA (2012) Policy — Raw or Undercooked Animal-Source Protein in Cat and Dog Diets (Resolution #5)",
  },
];

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
const tokens = (s: string) => s.toLowerCase().split(/[\s,·/()]+/).filter(Boolean);

function matches(query: string, t: ToxicFood): boolean {
  // 제외어는 「그 부분만 지우고」 나머지를 다시 대조한다 (2026-10-18).
  // 예전엔 제외어가 하나라도 있으면 항목을 통째로 껐다 → 「포도와 포도당」의 포도가 안 걸렸다
  // 띄어쓰기를 걷어낸 꼴에서 지우므로 「맥주효모」「맥주 효모」 둘 다 빠진다. 지운 자리는 「|」로 남겨 앞뒤가 붙어 새 낱말이 되지 않게
  const ex = (t.exclude ?? []).map(norm);
  let q = norm(query);
  for (const x of ex) q = q.split(x).join("|");
  const words = tokens(query).filter((w) => !ex.some((x) => norm(w).includes(x)));
  return [t.name, ...t.aliases].some((alias) => {
    const a = norm(alias);
    return a.length <= 1 ? words.includes(a) : q.includes(a);
  });
}

/** 이름으로 찾기 — 못 찾으면 null (= 안전하다는 뜻이 아님. NOT_IN_LIST_MESSAGE 를 보여줄 것) */
export function findToxic(query: string): ToxicFood | null {
  if (!norm(query)) return null;
  return TOXIC_FOODS.find((t) => matches(query, t)) ?? null;
}

/** id 로 찾기 — 사람 음식 목록의 toxicId 용. 없는 id 면 null */
export function toxicById(id: string | null | undefined): ToxicFood | null {
  return id ? TOXIC_FOODS.find((t) => t.id === id) ?? null : null;
}

export const NOT_IN_LIST_MESSAGE = "확인되지 않음 — 수의사에게 문의하세요";
