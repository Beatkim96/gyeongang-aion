import { Link } from 'react-router-dom'
import { GoogleG } from '../../components/GoogleG'
import { ProgressRing } from '../../components/ui'
import PhoneMock from './PhoneMock'
import dogBowl from '../../assets/3d/dog_bowl.webp'
import bag from '../../assets/3d/bag.webp'
import scale from '../../assets/3d/scale.webp'
import kibble from '../../assets/3d/kibble.webp'

export default function Hero() {
  return (
    <section className="hero">
      <div className="hero-text">
        <p className="hero-kicker">반려견 영양관리 웹 서비스</p>
        <h1 className="hero-title">견강하게</h1>
        <p className="hero-sub">봉투 한 장이면, 오늘 몇 kcal.<br />성분표를 찍으면 숫자를 읽고, 하루 권장 열량 옆에 보여 드려요.</p>
        <Link className="btn btn-secondary" to="/login"><GoogleG />Google로 시작하기</Link>
      </div>
      <div className="hero-art" aria-hidden="true">
        <img className="float f-bag" src={bag} alt="" width="296" height="400" />
        <PhoneMock tilt>
          <p className="muted small">오늘 · 예시</p>
          <ProgressRing value={386} max={533} size={150} />
          <b className="num">권장 533 kcal 중 386 kcal</b>
          <span className="mock-row" /><span className="mock-row short" />
        </PhoneMock>
        <img className="float f-bowl" src={dogBowl} alt="" width="440" height="408" />
        <img className="float f-scale" src={scale} alt="" width="336" height="400" />
        <img className="float f-kibble" src={kibble} alt="" width="400" height="267" />
      </div>
    </section>
  )
}
