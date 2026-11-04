// 견강하게 Firebase 웹 설정 — 찬보 화면에서 그대로 import.
// apiKey 는 브라우저 공개용이라 비밀이 아니다. 실제 보안은 firestore.rules 와 서버 함수가 맡는다.
export const firebaseConfig = {
  apiKey: "AIzaSyBTqf0ckSXBfkcTBfnCJ5sRuLUQvd5CbQI",
  authDomain: "gyeongang-164e8.firebaseapp.com",
  projectId: "gyeongang-164e8",
  storageBucket: "gyeongang-164e8.firebasestorage.app",
  messagingSenderId: "1056085953003",
  appId: "1:1056085953003:web:b4ec468ac62e152344f1ae",
};

/** 서버 함수 리전 — getFunctions(app, FUNCTIONS_REGION) */
export const FUNCTIONS_REGION = "asia-northeast3";
