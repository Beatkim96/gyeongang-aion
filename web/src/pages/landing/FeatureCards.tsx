// 「우리 개 밥그릇을 위한」 · 「보호자를 위한」 — 카드마다 키워드 색이 다르다.
import type { ReactNode } from 'react'
import { Badge, ProgressRing } from '../../components/ui'
import PhoneMock from './PhoneMock'
import bowl from '../../assets/3d/bowl.webp'
import camera from '../../assets/3d/camera.webp'
import scale from '../../assets/3d/scale.webp'
import notebook from '../../assets/3d/notebook.webp'
import envelope from '../../assets/3d/envelope.webp'
import magnifier from '../../assets/3d/magnifier.webp'

type CardData = { lines: string[]; keyword: string; color: 'accent' | 'orange' | 'green' | 'toxic'; icon: string; screen: ReactNode }

const Row = ({ left, right, dot }: { left: string; right: string; dot?: 'feed' | 'treat' }) => <span className="mock-line"><span>{dot && <i className={`mock-dot mock-dot-${dot}`} />}{left}</span><b className="num">{right}</b></span>

const FOR_DOG: CardData[] = [
  { lines: ['사진 한 장으로', '봉투에 적힌 숫자를', '그대로 옮겨주는'], keyword: '성분표 읽기', color: 'accent', icon: camera,
    screen: <><Row left="조단백" right="21.5%" /><Row left="조지방" right="13.0%" /><Row left="조섬유" right="3.0%" /></> },
  { lines: ['체중·나이·산책 시간으로', '계산해서 보여주는'], keyword: '하루 권장 열량', color: 'orange', icon: scale,
    screen: <><ProgressRing value={386} max={533} size={110} /><span className="small num">권장 533 kcal 중 386 kcal</span></> },
  { lines: ['누가 언제 줬는지', '가족이 함께 보는'], keyword: '가족 기록', color: 'green', icon: notebook,
    screen: <><Row dot="feed" left="08:00 사료 · 진기" right="158 kcal" /><Row dot="treat" left="14:20 간식 · 엄마" right="62 kcal" /><Row dot="feed" left="19:10 사료 · 아빠" right="158 kcal" /></> },
  { lines: ['고정 목록으로', '먼저 확인하는'], keyword: '위험 식품', color: 'toxic', icon: bowl,
    screen: <><span className="mock-search">건포도 쿠키</span><span className="mock-warn"><span><Badge tone="toxic">독성</Badge> <b>포도·건포도</b></span><span>목록에 있는 식품이에요</span></span><span className="mock-line"><span>닭뼈</span><Badge tone="caution">주의</Badge></span></> },
]

const FOR_OWNER: CardData[] = [
  { lines: ['초대 코드 하나로', '온 가족이 같이 보는'], keyword: '가족 초대', color: 'accent', icon: envelope,
    screen: <><span className="mock-codebox"><span className="muted">초대 코드</span><b className="num">A7K2QX</b></span><span className="btn btn-primary" style={{ minHeight: 36 }}>가족으로 합류</span></> },
  { lines: ['한 번 읽은 제품은', '이름만 검색해서'], keyword: '제품 다시 쓰기', color: 'green', icon: magnifier,
    screen: <><span className="mock-search">웰츠</span><span className="mock-line mock-picked"><span>웰츠 독 어덜트</span><b className="num">3500 kcal/kg</b></span><span className="mock-line"><span>웰츠 덴탈 껌</span><b className="num">3100 kcal/kg</b></span></> },
]

// tone: 'tint' 는 옅은 회색 띠 위에 흰 카드, 'plain' 은 흰 바탕 위에 회색 카드 (보드 L2 · L3)
function Cards({ title, titleIcon, tags, cards, tone }: { title: string; titleIcon: string; tags: string[]; cards: CardData[]; tone: 'tint' | 'plain' }) {
  return (
    <div className={`land-band land-band-${tone}`}>
      <section className="land-section">
        <h2 className="land-h2">{title}<img className="h2-icon" src={titleIcon} alt="" loading="lazy" /></h2>
        <p className="tags">{tags.map(t => <span key={t}># {t}</span>)}</p>
        <div className={`fcards fcards-${cards.length}`}>
          {cards.map(c => <article className="fcard" key={c.keyword}>
            <img className="fcard-icon" src={c.icon} alt="" loading="lazy" />
            <p>{c.lines.map(l => <span key={l}>{l}<br /></span>)}</p>
            <h3 className={`kw kw-${c.color}`}>{c.keyword}</h3>
            <PhoneMock><p className="muted small">예시</p>{c.screen}</PhoneMock>
          </article>)}
        </div>
      </section>
    </div>
  )
}

export default function FeatureCards() {
  return <>
    <Cards tone="tint" title="우리 개 밥그릇을 위한" titleIcon={bowl} tags={['성분표 읽기', '하루 권장 열량', '가족 기록', '위험 식품 확인']} cards={FOR_DOG} />
    <Cards tone="plain" title="보호자를 위한" titleIcon={envelope} tags={['가족 초대', '제품 다시 쓰기']} cards={FOR_OWNER} />
  </>
}
