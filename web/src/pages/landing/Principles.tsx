import scale from '../../assets/3d/scale.webp'
import magnifier from '../../assets/3d/magnifier.webp'
import camera from '../../assets/3d/camera.webp'
import notebook from '../../assets/3d/notebook.webp'

const CARDS = [
  { title: '숫자만 보여줘요', line: '권장 533 kcal 중 386 kcal 처럼요.', img: magnifier },
  { title: '사진은 저장하지 않아요', line: '견강하게는 숫자만 읽고 사진은 남기지 않아요.', img: camera },
  { title: '위험 식품은 고정 목록으로', line: '목록에 없으면 없다고 말해요.', img: notebook },
]

export default function Principles() {
  return (
    <section className="land-blue">
      <div className="land-blue-top">
        <div><h2>견강하게는<br />판단하지 않아요.</h2><p>좋다 나쁘다 대신, 숫자를 있는 그대로 보여드려요.</p></div>
        <img src={scale} alt="" width="336" height="400" loading="lazy" />
      </div>
      <div className="pcards">{CARDS.map(c => <article className="card" key={c.title}><img src={c.img} alt="" loading="lazy" /><h3>{c.title}</h3><p className="muted">{c.line}</p></article>)}</div>
    </section>
  )
}
