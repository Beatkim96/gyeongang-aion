// PWA 아이콘 만들기 (2026-10-28 기능 3차 1) — 3D 점토 강아지 「빼꼼」(dog_peek) 얼굴을 하늘색 바탕에 놓는다.
// 🔴 진기 10/28: 아이콘은 강아지 얼굴로 (처음엔 「지금 로고」였는데 favicon.svg 가 Vite 기본 번개 그림이라 바꿈).
// 원본: docs/design/2026-10-13/assets/dog_peek.png (1024px, git 밖) — 없으면 web/src/assets/3d/dog_peek.webp 로.
// 실행: cd functions && node scripts/makePwaIcons.mjs   (sharp 는 functions 의존성)
import sharp from "sharp";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const BIG = join(ROOT, "docs", "design", "2026-10-13", "assets", "dog_peek.png");
const SRC = existsSync(BIG) ? BIG : join(ROOT, "web", "src", "assets", "3d", "dog_peek.webp");
const OUT = join(ROOT, "web", "public", "icons");
mkdirSync(OUT, { recursive: true });
const SKY = { r: 0xcf, g: 0xe6, b: 0xff, alpha: 1 }; // tokens.css --sky (밝게). 아이콘은 테마를 못 따라가서 한 색

// 그림의 은은한 빛 번짐(반투명 테두리)은 바탕색 위에서 뿌옇게 보여서 덜어 낸다 — 거의 불투명한 부분만 남김
async function dogOnly() {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 3; i < data.length; i += 4) data[i] = data[i] < 140 ? 0 : data[i] < 220 ? Math.round(((data[i] - 140) / 80) * 255) : 255;
  return sharp(data, { raw: info }).trim().png().toBuffer();
}
const dog = await dogOnly();

/** size 정사각형 하늘색 바탕 가운데에 강아지를 폭 ratio 로 */
async function icon(file, size, ratio) {
  const inner = await sharp(dog).resize({ width: Math.round(size * ratio), height: Math.round(size * ratio), fit: "inside" }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: SKY } })
    .composite([{ input: inner, gravity: "center" }])
    .png()
    .toFile(join(OUT, file));
  console.log("만듦", file);
}

await icon("icon-192.png", 192, 0.82);
await icon("icon-512.png", 512, 0.82);
// maskable — 안드로이드가 동그라미·네모로 잘라도 얼굴이 남게 가운데 64% 안에 (안전 영역 80% 원)
await icon("icon-maskable-512.png", 512, 0.64);
await icon("apple-touch-icon-180.png", 180, 0.8);
// 브라우저 탭 아이콘 (예전 favicon.svg 는 Vite 기본 그림이었다)
await icon("favicon-64.png", 64, 0.9);
