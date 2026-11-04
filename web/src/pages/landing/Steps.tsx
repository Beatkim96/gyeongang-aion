// 「세 단계」 — 그림만이 아니라 그 단계에서 실제로 보게 되는 화면 조각을 같이 보여준다 (2026-10-13).
import type { ReactNode } from 'react'
import dogLabel from '../../assets/3d/dog_label.webp'
import notebook from '../../assets/3d/notebook.webp'
import dogBowl from '../../assets/3d/dog_bowl.webp'

const Line = ({ left, right }: { left: string; right: string }) => <span className="mock-line"><span>{left}</span><b className="num">{right}</b></span>

const STEPS: { n: number; name: string; line: string; img: string; piece: ReactNode }[] = [
  { n: 1, name: '찍기', line: '사료 봉투 뒷면 성분표를 찍어요', img: dogLabel,
    piece: <><span className="small">성분표 사진</span><span className="btn btn-primary step-pill">성분표 찍기</span></> },
  { n: 2, name: '확인하기', line: '읽은 숫자를 보고 틀린 곳만 고쳐요', img: notebook,
    piece: <><Line left="조단백" right="21.5%" /><Line left="조지방" right="13.0%" /><Line left="열량" right="3,503 kcal/kg" /></> },
  { n: 3, name: '비교하기', line: '하루 권장 열량과 나란히 봐요', img: dogBowl,
    piece: <><b className="num step-big">386 kcal</b><span className="small num">권장 533 kcal 중</span></> },
]

export default function Steps() {
  return (
    <div className="land-sky" id="how">
      <section className="land-section">
        <h2 className="land-h2 center">세 단계면 끝나요</h2>
        {/* step-art 는 그림 밑에 받침대(동그란 단)를 깔기 위한 틀 */}
        <ol className="steps">{STEPS.map(s => <li key={s.n}>
          <div className="step-art"><img src={s.img} alt="" loading="lazy" /></div>
          <p className="step-name"><b className="step-n num">{s.n}</b>{s.name}</p>
          <p className="muted">{s.line}</p>
          <div className="step-piece" aria-hidden="true"><span className="muted small">예시</span>{s.piece}</div>
        </li>)}</ol>
      </section>
    </div>
  )
}
