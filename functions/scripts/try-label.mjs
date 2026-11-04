// 서버의 성분표 읽기 코드를 사진 한 장으로 바로 돌려보는 스크립트 (Firebase 없이).
// 사용 (PowerShell, C:\gyeongang\functions 에서):
//   $env:ANTHROPIC_API_KEY = "sk-ant-..."     ← 🔴 이 창에서만. 사용자 환경변수로 등록 금지 (Claude Code가 그 키로 과금됨)
//   npm run try -- ..\..\MJC\실습\AI융합\sample_photos\sample_hills_en.jpg
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import label from "../lib/label.js";

const file = process.argv[2];
if (!file) {
  console.error("사진 경로를 주세요:  npm run try -- 사진.jpg");
  process.exit(1);
}
const MIME = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };
const mimeType = MIME[extname(file).toLowerCase()];
if (!mimeType) {
  console.error("JPG·PNG·WEBP·GIF 만 됩니다");
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.error('API 키가 없어요. 이 창에서만:  $env:ANTHROPIC_API_KEY = "sk-ant-..."');
  process.exit(1);
}

const result = await label.readLabel(new Anthropic(), readFileSync(file).toString("base64"), mimeType);
const { meta, ...fields } = result;
console.log(JSON.stringify(fields, null, 2));
console.error(
  `\n# ${meta.model} · 입력 ${meta.inputTokens} / 출력 ${meta.outputTokens} 토큰 · ${(meta.ms / 1000).toFixed(1)}초 · 약 ${meta.costKrw.toFixed(1)}원` +
    (meta.fallback ? " · 2단 재시도 됨" : ""),
);
