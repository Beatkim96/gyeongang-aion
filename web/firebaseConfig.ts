// 견강하게 Firebase 웹 설정 — 찬보 화면에서 그대로 import.
// apiKey 는 브라우저 공개용이라 비밀이 아니다. 실제 보안은 firestore.rules 와 서버 함수가 맡는다.
export const firebaseConfig = {
  apiKey: "AIzaSyBTqf0ckSXBfkcTBfnCJ5sRuLUQvd5CbQI",
  // 2026-12-04 구글 로그인 창에 「gyeongang.com(으)로 이동」이 뜨게 공식 주소로. 로그인 창은 이 주소의 /__/auth/handler 를 쓴다 (Firebase Hosting 예약 경로)
  // 🔴 바꾸려면 먼저 구글 콘솔 OAuth 클라이언트의 「승인된 리디렉션 URI」에 https://<주소>/__/auth/handler 가 있어야 한다 — 없으면 로그인 전체가 redirect_uri_mismatch
  authDomain: "gyeongang.com",
  projectId: "gyeongang-164e8",
  storageBucket: "gyeongang-164e8.firebasestorage.app",
  messagingSenderId: "1056085953003",
  appId: "1:1056085953003:web:b4ec468ac62e152344f1ae",
};

/** 서버 함수 리전 — getFunctions(app, FUNCTIONS_REGION) */
export const FUNCTIONS_REGION = "asia-northeast3";
