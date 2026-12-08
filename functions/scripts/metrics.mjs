// 실사용 테스트 숫자 뽑기 — 모든 개의 급여 기록에서 「누가·언제」만 읽어 재방문 표를 낸다.
// 실행: npm --prefix functions run metrics -- --exclude 팀원uid1,팀원uid2
// 자격: 한 번 `gcloud auth application-default login` (진기 계정). 읽기만 한다.
// 🔴 사람이 누른 기록만 센다 — 자동 기록(auto) 과 「안 줬어요」(cancelled) 는 뺀다. 자동 기록은 아무도 안 들어와도 쌓인다.
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import retention from "../lib/shared/retention.js";
const { returnTable, activeByDay } = retention;

const i = process.argv.indexOf("--exclude");
const exclude = new Set(i > 0 ? (process.argv[i + 1] ?? "").split(",").filter(Boolean) : []);

initializeApp({ credential: applicationDefault(), projectId: "gyeongang-164e8" });
const snap = await getFirestore().collectionGroup("records").get();
const events = [];
for (const doc of snap.docs) {
  const r = doc.data();
  if (r.auto === true || r.cancelled === true || !r.at?.toDate || r.by === "deleted-user" || exclude.has(r.by)) continue; // 탈퇴한 사람들은 한 사람으로 합쳐져 있어 뺀다
  events.push({ uid: r.by, at: r.at.toDate() });
}
const people = new Set(events.map((e) => e.uid)).size;
console.log(`기록 ${events.length}건 · 사람 ${people}명 (팀원 ${exclude.size}명 제외, 자동·취소 제외)\n`);
console.log("처음 기록한 날 | 사람 | 1일 뒤 | 3일 뒤 | 7일 뒤   (— 는 아직 그날이 안 옴)");
const cell = (n, due, users) => (due ? `${n}/${users}` : "—");
for (const r of returnTable(events, new Date())) {
  console.log(`${r.firstDay}     | ${String(r.users).padStart(3)}  | ${cell(r.back.d1, r.due.d1, r.users).padEnd(6)} | ${cell(r.back.d3, r.due.d3, r.users).padEnd(6)} | ${cell(r.back.d7, r.due.d7, r.users)}`);
}
console.log("\n날짜별 기록한 사람 수");
for (const d of activeByDay(events)) console.log(`${d.day}  ${"■".repeat(d.users)} ${d.users}`);
