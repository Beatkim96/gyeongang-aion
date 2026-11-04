import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { firebaseConfig, FUNCTIONS_REGION } from '../firebaseConfig';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const functions = getFunctions(app, FUNCTIONS_REGION);
export const googleAuthProvider = new GoogleAuthProvider();

if (import.meta.env.VITE_USE_EMULATOR === '1') {
  // disableWarnings: 에뮬레이터가 화면 맨 아래에 띄우는 경고 띠가 폰의 아래 탭을 덮어 e2e 가 메뉴를 못 눌렀다 (2026-10-17). 시험 환경에서만 쓰는 줄
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}
