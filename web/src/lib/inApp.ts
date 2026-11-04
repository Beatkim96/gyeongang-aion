// 앱 안 브라우저 대응. (Prom 에서 가져옴 — 진기 작성분)
// 단톡에서 링크를 누르면 카톡 안에서 열리는데, 거기선 구글이 로그인을 막는다 (앱 안 웹뷰 로그인 금지).
// 카톡은 「kakaotalk://web/openExternal?url=…」 을 받으면 그 페이지를 폰 기본 브라우저로 열어준다.
// 인스타·네이버 같은 다른 앱은 이런 길이 제각각이라 넘기지 못하고, 로그인 화면에서 안내만 한다.
const ua0 = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent)

export function isKakaoInApp(ua: string = ua0()): boolean {
  return /KAKAOTALK/i.test(ua)
}

export function isOtherInApp(ua: string = ua0()): boolean {
  return !isKakaoInApp(ua) && /Instagram|FBAN|FBAV|NAVER\(inapp|Line\/|DaumApps/i.test(ua)
}

export function externalOpenUrl(url: string): string {
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
}

/** 지금 페이지를 기본 브라우저로 다시 연다 */
export function openInExternalBrowser(): void {
  window.location.href = externalOpenUrl(window.location.href)
}
