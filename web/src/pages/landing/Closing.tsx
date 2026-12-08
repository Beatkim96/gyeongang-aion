import { Link } from 'react-router-dom'
import { GoogleG } from '../../components/GoogleG'
import notebook from '../../assets/3d/notebook.webp'
import bowl from '../../assets/3d/bowl.webp'
import bag from '../../assets/3d/bag.webp'
import scale from '../../assets/3d/scale.webp'
import kibble from '../../assets/3d/kibble.webp'
import Wordmark from '../../components/Wordmark'

export default function Closing() {
  return <>
    <div className="closing-wrap">
      <div className="closing-art" aria-hidden="true">
        <img className="float c-notebook" src={notebook} alt="" loading="lazy" />
        <img className="float c-bowl" src={bowl} alt="" loading="lazy" />
        <img className="float c-bag" src={bag} alt="" loading="lazy" />
        <img className="float c-scale" src={scale} alt="" loading="lazy" />
        <img className="float c-kibble" src={kibble} alt="" loading="lazy" />
      </div>
      <section className="land-section center closing">
        <h2 className="land-h2 center">오늘 <span className="kw-accent">밥그릇</span>부터<br />기록해 보세요</h2>
        <p className="muted">가입은 Google 계정 하나면 돼요.</p>
        <Link className="btn btn-primary" to="/login"><span className="g-chip"><GoogleG /></span>Google로 시작하기</Link>
      </section>
    </div>
    <footer className="land-foot">
      <div><b className="brand"><Wordmark size="lg" /></b><p className="muted small">반려견 영양관리 웹 서비스</p></div>
      <p className="muted small">견강하게는 수의학적 진단이나 처방을 제공하지 않습니다.</p>
      <nav className="row small"><Link to="/terms">이용 안내</Link><Link to="/privacy">개인정보처리방침</Link><Link to="/help">도움말</Link><span className="muted">문의 goolguk1@gmail.com</span></nav>
    </footer>
  </>
}
