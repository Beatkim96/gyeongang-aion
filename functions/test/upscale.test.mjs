// 작은 사진 확대 — 실험 조건(긴 변 700px 미만 → 2배, PNG) 그대로 동작하는지. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import label from "../lib/label.js";

const { upscaleIfSmall, UPSCALE_BELOW_PX, UPSCALE_FACTOR } = label;
const png = async (w, h) => (await sharp({ create: { width: w, height: h, channels: 3, background: "#fff" } }).png().toBuffer()).toString("base64");
const jpg = async (w, h) => (await sharp({ create: { width: w, height: h, channels: 3, background: "#fff" } }).jpeg().toBuffer()).toString("base64");

test("확대 — 긴 변 700 미만이면 2배 PNG, 그 이상이면 원본 그대로", async () => {
  const small = await upscaleIfSmall(await png(339, 360), "image/png"); // yj01 크기
  assert.equal(small.upscaled, true);
  assert.equal(small.mimeType, "image/png");
  const m = await sharp(Buffer.from(small.imageBase64, "base64")).metadata();
  assert.deepEqual([m.width, m.height], [339 * UPSCALE_FACTOR, 360 * UPSCALE_FACTOR]);

  const big = await upscaleIfSmall(await jpg(1024, 537), "image/jpeg"); // t10 크기 (≥700 → 그대로)
  assert.equal(big.upscaled, false);
  assert.equal(big.mimeType, "image/jpeg");

  const edge = await upscaleIfSmall(await png(UPSCALE_BELOW_PX, 100), "image/png"); // 딱 700 → 확대 안 함
  assert.equal(edge.upscaled, false);
});

test("확대 — 깨진 데이터는 원본 그대로 돌려주고 터지지 않는다", async () => {
  const r = await upscaleIfSmall("bm90IGFuIGltYWdl", "image/jpeg");
  assert.equal(r.upscaled, false);
  assert.equal(r.imageBase64, "bm90IGFuIGltYWdl");
});
