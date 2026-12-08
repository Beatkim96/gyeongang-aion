// 구매처 제휴 링크(A7, 2026-11-27)가 받는 호스트 — genData.mjs 가 빌드 전에 compare.json 의 buy 링크를 이걸로 검사한다.
// 🔴 functions/src/shared/compare.ts 의 AFFILIATE_HOSTS 와 같아야 한다 (functions 시험 nutrition.test.mjs 가 둘을 비교).
// 바꾸는 법 · 이유: docs/ops/affiliate_links.md · docs/research/2026-11-27_제휴링크_정책.md
export const AFFILIATE_HOSTS = {
  coupang: ["link.coupang.com", "coupa.ng"],
  naver: ["naver.me"],
};

/** 효과 낱말 — 제품명에 있으면 buy 금지 (2026-11-29 점검 M1). 🔴 compare.ts 의 EFFICACY_NAME_WORDS 와 같아야 한다 (시험이 비교) */
export const EFFICACY_NAME_WORDS = [
  "관절", "튼튼", "다이어트", "체중", "체형", "비만", "슬림", "라이트", "웨이트", "새티어티", "light", "weight", "satiety", "조인트", "joint", "모빌리티", "mobility",
  "센서티브", "sensitive", "알러지", "알레르기", "알러제닉", "allerg", "저자극", "아토피",
  "덴티", "덴탈", "덴타", "denta", "denti", "치석", "치아", "구강", "잇몸", "입 냄새",
  "면역", "피부", "모질", "피모", "스킨", "skin", "눈물", "눈 건강", "소화", "다이제스", "digest", "가스트로", "gastro", "장 건강", "유산균",
  "신장", "레날", "renal", "요로", "비뇨", "유리너리", "urinary", "결석", "심장", "간 건강", "헤파틱", "hepatic", "당뇨", "카밍", "calming",
  "카디악", "cardiac", "더마", "derma", "구취", "슬개골", "프로바이오틱", "probiotic", "이뮨", "immun", "키드니", "kidney", "anxiety", "diabet",
];
/** 비교 전에 이름에서 떼는 말. 🔴 compare.ts 의 EFFICACY_EXEMPT 와 같아야 한다 (시험이 비교) */
export const EFFICACY_EXEMPT = [
  "사이언스\\s*다이어트", "딜라이트", "하이라이트", "브라이트", "delight", "highlight", "lightly", "치아\\s*씨드",
  "(?:^|[^가-힣])(?:한우|소|닭|오리|양|돼지|칠면조)\\s*심장(?=\\s*(?:$|육포|져키|저키|큐브|트릿|슬라이스|간식))",
];
/** 제품명에 든 효과 낱말 — compare.ts efficacyWordsIn 과 같은 일 */
export function efficacyWordsIn(name) {
  const n = EFFICACY_EXEMPT.reduce((s, p) => s.replace(new RegExp(p, "g"), " | "), name.normalize("NFKC").toLowerCase());
  return EFFICACY_NAME_WORDS.filter((w) => new RegExp(w.replace(" ", "\\s*")).test(n));
}

/** 틀린 buy 칸마다 한 줄. 빈 배열이면 통과 */
export function checkBuyLinks(raw) {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? raw.items : null;
  if (!Array.isArray(list)) return [];
  const errors = [];
  list.forEach((row, i) => {
    const buy = row && typeof row === "object" ? row.buy : undefined;
    if (buy === undefined || buy === null) return;
    const name = `compare[${i}] ${String(row.productName ?? "")}`;
    if (typeof buy !== "object" || Array.isArray(buy)) { errors.push(`${name}: buy 는 객체`); return; }
    if (row.prescription === true) { errors.push(`${name}: 처방식 제품에는 구매처 링크를 넣지 않음`); return; }
    const words = efficacyWordsIn(String(row.productName ?? ""));
    if (words.length) { errors.push(`${name}: 제품명에 효과 낱말(${words.join(" · ")})이 있어 구매처 링크를 넣지 않음`); return; }
    for (const [k, v] of Object.entries(buy)) {
      if (k === "checkedAt") continue;
      if (!(k in AFFILIATE_HOSTS)) { errors.push(`${name}: buy.${k} — 모르는 칸 (coupang · naver · checkedAt 만)`); continue; }
      if (v === undefined || v === null || v === "") continue;
      let ok = false;
      try {
        const u = new URL(String(v));
        // compare.ts 의 isAffiliateUrl 과 같은 검사 — 글자 그대로 https://호스트/ 로 시작, 공백 · 제어 문자 · 비ASCII · 역슬래시 없음
        ok = typeof v === "string" && v.length <= 300 && /^[!-~]+$/.test(v) && !v.includes("\\")
          && u.protocol === "https:" && !u.username && !u.password && !u.port && AFFILIATE_HOSTS[k].includes(u.hostname)
          && v.toLowerCase().startsWith(`https://${u.hostname}/`);
      } catch { ok = false; }
      if (!ok) errors.push(`${name}: buy.${k} = ${String(v)} — https 이고 호스트가 ${AFFILIATE_HOSTS[k].join(" · ")} 중 하나여야 함`);
    }
  });
  return errors;
}
