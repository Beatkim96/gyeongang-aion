// 고정 데이터(JSON) → 프론트·서버가 같이 import 하는 TS 로 (2026-10-30 기능 4차 C·D·E).
//
// 왜 생성 스크립트인가: functions 의 tsconfig 가 rootDir=src 라 src 밖의 data/*.json 을 import 하면 tsc 가 거부하고,
// firebase.json 의 functions.ignore 에 data 가 있어 배포본에도 JSON 이 안 올라간다. 그래서 JSON 내용을 TS 파일에 박아 넣는다.
// 실행: node functions/scripts/genData.mjs  (functions 의 prebuild·pretest, web 의 prebuild·pretest 가 자동으로 돈다)
//
// 🔴 여기서는 형식을 검사하지 않는다 — 검사·건너뛰기·경고는 shared/{breeds,humanFoods,compare}.ts 의 parse 함수가 한다.
//    (조사 에이전트가 JSON 을 통째로 바꿔도 코드가 돌아야 해서: 깨진 줄은 건너뛰고 console.warn)
// 생성된 파일은 커밋한다 — vite 개발 서버·e2e 는 이 스크립트 없이 바로 import 한다. JSON 을 고쳤으면 다시 돌려 둘 것.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkBuyLinks } from "./affiliateHosts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, "..", "data");
const OUT = join(HERE, "..", "src", "shared", "data");

/** [JSON 파일, 생성할 TS 파일] */
const FILES = [
  ["breeds.json", "breeds.gen.ts"],
  ["human_foods.json", "humanFoods.gen.ts"],
  ["compare.json", "compare.gen.ts"],
];

mkdirSync(OUT, { recursive: true });
for (const [jsonName, tsName] of FILES) {
  const src = join(DATA, jsonName);
  if (!existsSync(src)) { console.warn(`[genData] ${jsonName} 없음 — 건너뜀`); continue; }
  let parsed;
  try { parsed = JSON.parse(readFileSync(src, "utf8")); }
  catch (e) { console.error(`[genData] ${jsonName} 이 JSON 이 아님: ${e.message}`); process.exitCode = 1; continue; }
  // 🔴 구매처 제휴 링크는 여기서 멈춘다 (A7) — 다른 칸과 달리 「건너뛰고 경고」가 아니라 빌드 · 시험 실패. 엉뚱한 주소로 광고가 나가면 안 돼서
  if (jsonName === "compare.json") {
    const bad = checkBuyLinks(parsed);
    if (bad.length) { console.error(`[genData] compare.json 구매처 링크 ${bad.length}건이 틀림 — 생성 안 함\n` + bad.join("\n")); process.exitCode = 1; continue; }
  }
  const body = [
    `// 🔴 자동 생성 — functions/data/${jsonName} 에서 (node functions/scripts/genData.mjs). 손으로 고치지 말 것.`,
    `//    내용을 바꾸려면 JSON 을 고치고 다시 생성한다. 형식 검사는 이 파일을 읽는 shared 모듈이 한다.`,
    `export const RAW: unknown = ${JSON.stringify(parsed, null, 2)};`,
    "",
  ].join("\n");
  const dst = join(OUT, tsName);
  if (existsSync(dst) && readFileSync(dst, "utf8") === body) continue; // 안 바뀌었으면 건드리지 않는다 (vite 가 다시 안 돌게)
  writeFileSync(dst, body, "utf8");
  console.log(`[genData] ${jsonName} → src/shared/data/${tsName} (${Array.isArray(parsed) ? parsed.length + "줄" : "객체"})`);
}
