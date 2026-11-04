// 기기 시간대와 무관하게 서울의 오늘 00:00을 사용한다.
export function seoulDate(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}
export function seoulDayStart(date: string) { return new Date(`${date}T00:00:00+09:00`) }
