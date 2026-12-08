// 음식 아이콘 고르기 (2026-11-05 진기 「사료·간식·사람 음식에 아이콘」). 제품마다 그림을 그릴 순 없으니(사용자가 등록하는 제품이 계속 늘어난다)
// 종류(kind) 안에서 이름의 낱말로 묶음을 고른다. 묶음 = assets/food/{key}.webp 한 장. 낱말 목록은 2026-11-05 공식 49 + 사람 음식 80 이름을 보고 뽑음.
// 🔴 판정 아님 — 그림은 「어떤 음식인지」만 나타낸다. 독성·주의는 Badge 가 따로 붙는다.
export type FoodIconKey =
  | 'feed_dry' | 'feed_soft'
  | 'treat_dental' | 'treat_chew' | 'treat_jerky' | 'treat_biscuit' | 'treat_freeze' | 'treat_default'
  | 'human_meat' | 'human_fish' | 'human_veg' | 'human_fruit' | 'human_egg' | 'human_dairy' | 'human_grain' | 'human_default'

export const FOOD_ICON_KEYS: FoodIconKey[] = [
  'feed_dry', 'feed_soft',
  'treat_dental', 'treat_chew', 'treat_jerky', 'treat_biscuit', 'treat_freeze', 'treat_default',
  'human_meat', 'human_fish', 'human_veg', 'human_fruit', 'human_egg', 'human_dairy', 'human_grain', 'human_default',
]

type Rule = [FoodIconKey, RegExp]
// 앞에 있는 규칙이 이긴다 — 「고구마말이」는 간식 kind 라 human_veg 로 안 간다 (kind 먼저 가르기 때문)
const RULES: Record<'feed' | 'treat' | 'human', Rule[]> = {
  feed: [
    ['feed_soft', /말랑|소프트|습식|캔|파우치|화식|스팀|런사료|soft|wet/i],
  ],
  treat: [
    ['treat_dental', /덴탈|덴티|치석|껌|스틱|dental/i],
    ['treat_chew', /츄|오래 ?먹는|chew|뼈|본\b|bone/i],
    ['treat_jerky', /져키|저키|육포|말이|슬라이스|스테이크|안심|가슴살|jerky/i],
    ['treat_biscuit', /비스킷|비스켓|쿠키|과자|크래커|biscuit|cookie/i],
    ['treat_freeze', /동결|프리즈|freeze/i],
  ],
  human: [
    ['human_egg', /달걀|계란|메추리알/],
    ['human_dairy', /요거트|요구르트|치즈|우유|산양유|yogurt|cheese|milk/i],
    ['human_fish', /연어|황태|북어|멸치|고등어|어묵|참치|생선|김\b|조미김|salmon|fish/i],
    ['human_meat', /닭|소고기|돼지|오리|양고기|간\b|햄|소시지|치킨|모래주머니|근위|beef|pork|chicken|duck|lamb/i],
    ['human_fruit', /사과|바나나|블루베리|수박|배\b|배\(|딸기|참외|망고|복숭아|귤|감\b|감\(|키위|파인애플|포도|건포도|apple|banana|berry|grape/i],
    ['human_grain', /밥|오트밀|식빵|빵|보리|옥수수|rice|oat|bread/i],
    ['human_veg', /고구마|당근|오이|브로콜리|양배추|호박|감자|시금치|파프리카|무\b|무\(|토마토|양파|마늘|대파|두부|potato|carrot/i],
  ],
}

export function foodIconKey(kind: 'feed' | 'treat' | 'human' | undefined, name: string): FoodIconKey {
  const k = kind ?? 'feed'
  for (const [key, re] of RULES[k]) if (re.test(name)) return key
  return k === 'feed' ? 'feed_dry' : k === 'treat' ? 'treat_default' : 'human_default'
}
