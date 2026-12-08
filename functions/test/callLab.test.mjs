// AI 전화 실험실 (A5-2) — 🔴 실제 Anthropic 호출 없음. 가짜 parse 를 넣어 요청 모양·고지·거르기·허용 uid 를 본다. 실행: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import callLab from "../lib/callLab.js";
import config from "../lib/callLabConfig.js";
import telephony from "../lib/telephony.js";

const {
  agentTurnCore, staffTurnCore, guardAgentLine, toMessages, cleanTurns, cleanBooking, parseLabRequest, agentSystemPrompt, staffSystemPrompt,
  AI_DISCLOSURE, SAFE_LINE, CALL_LAB_MODEL, CALL_LAB_EFFORT, MAX_LAB_TURNS, DAILY_CALL_LAB_TURNS, SIM_PRESETS,
} = callLab;
const { canUseCallLab, CALL_LAB_UIDS } = config;

const memo = { dogName: "콩이", breed: "말티즈", reason: "symptom", observedIds: ["vomiting"], since: "어제부터", wantTime: "morning", wantDate: "2026-11-28" };
const emptyBooking = { status: "none", date: null, time: null, bring: [], clinicRequests: [], ownerToConfirm: [] };

/** 가짜 parse — 받은 요청을 적어 두고 정해 둔 답을 준다 */
function fakeParse(output, extra = {}) {
  const calls = [];
  const fn = async (params) => {
    calls.push(params);
    return { parsed_output: output, stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: 200 }, model: CALL_LAB_MODEL, ...extra };
  };
  return { fn, calls };
}

test("허용 uid — 목록이 비어 있으면 아무도 못 쓴다 (운영 기본값)", () => {
  // 🔴 운영자만 — 늘어나면 일부러 시험을 고치게 상한을 둔다. 공개 저장소 정리본엔 빈 배열로
  assert.ok(CALL_LAB_UIDS.length <= 2, "허용 uid 는 운영자만");
  for (const u of CALL_LAB_UIDS) assert.match(u, /^[A-Za-z0-9]{20,40}$/);
  assert.equal(canUseCallLab("anyone"), false);
  assert.equal(canUseCallLab(undefined), false);
  assert.equal(canUseCallLab("", [""]), false);
  assert.equal(canUseCallLab("u1", ["u1"]), true);
  assert.equal(canUseCallLab("u2", ["u1"]), false);
});

test("전화망 — 꺼져 있고 어댑터 없음", () => {
  assert.equal(telephony.TELEPHONY_ENABLED, false);
  assert.equal(telephony.getTelephonyAdapter(), null);
});

test("guardAgentLine — 첫 마디에 AI 고지가 없으면 붙인다, 있으면 그대로", () => {
  const a = guardAgentLine("콩이 진료 예약 문의드려요.", true);
  assert.ok(a.say.startsWith(AI_DISCLOSURE));
  assert.deepEqual(a.guarded, ["disclosure_added"]);
  const b = guardAgentLine(`${AI_DISCLOSURE} 콩이 예약 문의예요.`, true);
  assert.deepEqual(b.guarded, []);
  const c = guardAgentLine("네, 토요일 10시 괜찮아요.", false); // 예약 말 「괜찮아요」 는 막지 않는다
  assert.deepEqual(c, { say: "네, 토요일 10시 괜찮아요.", guarded: [] });
});

test("guardAgentLine — 판정·약 낱말이 있으면 마디를 통째로 안전 문장으로", () => {
  for (const bad of ["장염이 의심돼요", "위험한 상태는 아니에요", "약을 반 알 먹였어요", "비만 때문일 수 있어요"]) {
    const r = guardAgentLine(bad, false);
    assert.equal(r.say, SAFE_LINE, bad);
    assert.ok(r.guarded.includes("blocked_words"));
  }
  const first = guardAgentLine("구토는 장염 가능성이 있어요", true);
  assert.ok(first.say.startsWith(AI_DISCLOSURE) && first.say.endsWith(SAFE_LINE));
  assert.equal(guardAgentLine("   ", false).say, SAFE_LINE);
});

test("guardAgentLine — 예약 말은 막지 않는다 (「예약을」 안의 「약을」, 「준비만」 안의 「비만」)", () => {
  for (const ok of ["콩이 진료 예약을 하고 싶어서 전화드렸습니다.", "네, 예약을 잡아 주세요.", "예약은 토요일 오전이 좋습니다.", "접종 수첩만 준비만 하면 될까요?", "진단서는 보호자께 확인한 뒤 다시 연락드리겠습니다.", "그 시간 좋을 것 같아요."]) {
    assert.deepEqual(guardAgentLine(ok, false), { say: ok, guarded: [] }, ok);
  }
});

test("guardAgentLine — 띄어쓰기로 빠져나가지 못하고, 약 얘기는 조사만 달라도 막힌다", () => {
  for (const bad of ["장염이 의 심됩니다", "약 을 먹였다고 합니다", "약은 안 먹였어요", "먹는 약이 있어요", "상태가 심각해 보입니다", "스트레스 때문인것 같아요"]) {
    assert.equal(guardAgentLine(bad, false).say, SAFE_LINE, bad);
  }
});

test("guardAgentLine — 첫 마디에 「AI」 글자만 있고 상담원이라고 안 밝혔으면 고지를 붙인다", () => {
  const r = guardAgentLine("안녕하세요, KAIST 근처 사는 콩이 보호자 대신 전화드려요.", true);
  assert.ok(r.say.startsWith(AI_DISCLOSURE));
  assert.deepEqual(r.guarded, ["disclosure_added"]);
});

test("toMessages — 말할 쪽이 assistant, 첫 줄·마지막 줄은 user", () => {
  assert.deepEqual(toMessages([], "agent").map((m) => m.role), ["user"]);
  const turns = [{ role: "agent", text: "안녕하세요" }, { role: "staff", text: "네 말씀하세요" }];
  assert.deepEqual(toMessages(turns, "agent").map((m) => m.role), ["user", "assistant", "user"]);
  assert.deepEqual(toMessages(turns.slice(0, 1), "staff").map((m) => [m.role, m.content]), [["user", "안녕하세요"]]);
  assert.equal(toMessages(turns, "staff"), null); // 직원이 방금 말했으면 직원 차례 아님
  // 같은 쪽이 이어지면 합친다
  const merged = toMessages([{ role: "staff", text: "a" }, { role: "staff", text: "b" }], "agent");
  assert.deepEqual(merged.map((m) => m.content), ["a\nb"]); // 직원이 먼저 말했으면 연결 안내 없이
});

test("cleanTurns — 역할·글자·개수", () => {
  assert.deepEqual(cleanTurns([{ role: "agent", text: "  안녕  하세요 " }]), [{ role: "agent", text: "안녕 하세요" }]);
  assert.equal(cleanTurns([{ role: "vet", text: "x" }]), null);
  assert.equal(cleanTurns([{ role: "agent", text: "" }]), null);
  assert.equal(cleanTurns("x"), null);
  assert.equal(cleanTurns(Array.from({ length: MAX_LAB_TURNS + 1 }, (_, i) => ({ role: i % 2 ? "staff" : "agent", text: "a" }))), null);
  assert.equal(cleanTurns([{ role: "staff", text: "가".repeat(1000) }])[0].text.length, 300);
});

test("parseLabRequest — 차례·모드·메모 검사", () => {
  assert.equal(typeof parseLabRequest({ memo: {}, turns: [] }), "string"); // 이름 없음
  const ok = parseLabRequest({ memo, turns: [], mode: "manual" });
  assert.equal(ok.speaker, "agent");
  assert.equal(ok.sessionId, null);
  assert.equal(typeof parseLabRequest({ memo, turns: [], speaker: "staff", mode: "sim" }), "string"); // 상담원이 먼저
  assert.equal(typeof parseLabRequest({ memo, turns: [{ role: "agent", text: "a" }], speaker: "staff", mode: "manual" }), "string"); // 수동 모드에선 AI 직원 없음
  assert.equal(typeof parseLabRequest({ memo, turns: [{ role: "agent", text: "a" }], speaker: "agent" }), "string"); // 두 번 연달아
  assert.equal(parseLabRequest({ memo, turns: [{ role: "agent", text: "a" }], speaker: "staff", mode: "sim", preset: "full" }).preset, "full");
  assert.equal(parseLabRequest({ memo, turns: [], preset: "evil" }).preset, "kind");
  assert.equal(typeof parseLabRequest({ memo, turns: [], sessionId: "../usage/x" }), "string");
  assert.equal(parseLabRequest({ memo, turns: [], sessionId: "abcDEF1234567890" }).sessionId, "abcDEF1234567890");
  const full = Array.from({ length: MAX_LAB_TURNS }, (_, i) => ({ role: i % 2 ? "staff" : "agent", text: "a" }));
  assert.match(parseLabRequest({ memo, turns: full }), /마디까지/);
});

test("agentTurnCore — 모델·노력·대체·구조화 출력으로 부르고, 메모 사실이 시스템 프롬프트에 들어간다", async () => {
  const { fn, calls } = fakeParse({ say: `${AI_DISCLOSURE} 콩이 진료 예약 문의드려요.`, done: false, booking: emptyBooking });
  const r = await agentTurnCore(fn, memo, [], new Date(2026, 10, 27));
  assert.equal(calls.length, 1);
  const p = calls[0];
  assert.equal(p.model, CALL_LAB_MODEL);
  assert.equal(p.output_config.effort, CALL_LAB_EFFORT);
  assert.ok(p.output_config.format, "구조화 출력");
  assert.equal(p.fallbacks, "default");
  assert.deepEqual(p.betas, ["server-side-fallback-2026-07-01"]);
  assert.equal(p.thinking, undefined); // Opus 5.5 는 thinking 칸을 보내지 않는다 (disabled 는 400)
  assert.equal(p.temperature, undefined);
  assert.match(p.system, /콩이 \/ 말티즈/);
  assert.match(p.system, /토함/);
  assert.match(p.system, /보호자께 확인한 뒤 다시 연락/);
  assert.equal(p.messages.at(-1).role, "user");
  assert.deepEqual(r.guarded, []);
  assert.equal(r.meta.model, CALL_LAB_MODEL);
  assert.ok(r.meta.costKrw > 0, "가격표에 모델이 있어야 비용이 0 으로 새지 않는다");
});

test("agentTurnCore — 모델이 판정 말을 하면 서버가 바꾸고, 예약 칸은 모양만 남긴다", async () => {
  const { fn } = fakeParse({
    say: "구토는 위염 의심이 있어요", done: false,
    booking: { status: "confirmed", date: "11월 28일", time: "10:00", bring: ["접종 수첩", " "], clinicRequests: [], ownerToConfirm: ["먹는 약"] },
  });
  const r = await agentTurnCore(fn, memo, [{ role: "agent", text: AI_DISCLOSURE }, { role: "staff", text: "어떤 증상이에요?" }]);
  assert.equal(r.say, SAFE_LINE);
  assert.deepEqual(r.booking, { status: "confirmed", date: null, time: "10:00", bring: ["접종 수첩"], clinicRequests: [], ownerToConfirm: ["먹는 약"] });
});

test("agentTurnCore — 거절·모양 틀림·차례 틀림은 오류", async () => {
  await assert.rejects(agentTurnCore(fakeParse(null, { stop_reason: "refusal" }).fn, memo, []), /refusal/);
  await assert.rejects(agentTurnCore(fakeParse({ say: 3 }).fn, memo, []), /parse_failed/);
  await assert.rejects(agentTurnCore(fakeParse({}).fn, memo, [{ role: "agent", text: "a" }]), /bad_order/);
});

test("staffTurnCore — 프리셋 성격이 시스템 프롬프트에, 대화는 직원 쪽에서 본 모양", async () => {
  const { fn, calls } = fakeParse({ say: "네, 그날은 예약이 꽉 찼어요.", hangUp: false });
  const r = await staffTurnCore(fn, "full", [{ role: "agent", text: `${AI_DISCLOSURE} 예약 문의예요.` }]);
  assert.equal(r.say, "네, 그날은 예약이 꽉 찼어요.");
  assert.ok(calls[0].system.includes(SIM_PRESETS.full.desc));
  assert.deepEqual(calls[0].messages.map((m) => m.role), ["user"]);
});

test("프롬프트 — 상담원 규칙에 고지·판정 금지·약 금지가 있다, 시뮬레이터는 가상 병원", () => {
  const s = agentSystemPrompt(memo);
  for (const must of [AI_DISCLOSURE, "건강 상태를 판단", "약 이름", "보호자께 확인"]) assert.ok(s.includes(must), must);
  for (const k of Object.keys(SIM_PRESETS)) assert.match(staffSystemPrompt(k), /가상 동물병원/);
});

test("cleanBooking — 날짜·시각 형식, 목록 6개·80자", () => {
  const r = cleanBooking({ status: "pending_owner", date: "2026-11-28", time: "25:00", bring: Array(10).fill("가".repeat(100)), clinicRequests: [], ownerToConfirm: [] });
  assert.equal(r.date, "2026-11-28");
  assert.equal(r.time, null);
  assert.equal(r.bring.length, 6);
  assert.equal(r.bring[0].length, 80);
});

test("하루 상한은 정해진 숫자", () => {
  assert.equal(DAILY_CALL_LAB_TURNS, 200);
});
