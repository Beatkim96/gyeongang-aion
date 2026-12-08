// 「견강하게」 글자 로고 (11/11 멘토 「타이틀이 딱딱하고 작다 — 디자인 요소를」).
// 굵은 글자 + 아래 절반 노랑 형광펜 띠(사료통이 차오르는 것과 같은 뜻) + 끝에 작은 발바닥. 발바닥은 aria-hidden 이라 접근 가능한 이름은 「견강하게」 그대로 (e2e 가 이름으로 찾는다).
export default function Wordmark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`wordmark wordmark-${size}`}>견강하게<svg className="wordmark-paw" viewBox="-14 -14 28 28" aria-hidden="true"><g fill="currentColor"><ellipse cx="0" cy="5" rx="7.5" ry="6.2" /><circle cx="-8" cy="-3" r="2.9" /><circle cx="-3" cy="-7.4" r="3.1" /><circle cx="3" cy="-7.4" r="3.1" /><circle cx="8" cy="-3" r="2.9" /></g></svg></span>
}
