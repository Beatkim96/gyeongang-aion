// 함수마다 인스턴스 최대 10개 (2026-11-26 운영 안전장치 — AI:ON 본선 12/18 앞두고).
// 요청이 몰리거나 누가 성분표 읽기를 반복 호출해도 서버가 끝없이 늘어나지 않게. 다 차면 넘친 요청은 기다리지 않고 실패한다(429).
// 🔴 index.ts 맨 첫 import 로 둔다 — firebase-functions 는 함수를 「정의하는 순간」 전역 옵션을 읽어서, 다른 모듈(vetDocs.ts 등)보다 먼저 실행돼야 한다.
//    (index.ts 본문에서 호출하면 import 순서에 따라 일부 함수에 안 걸릴 수 있다 — 11/26 검수 때 따로 뺐다)
// App Check (2026-11-26): enforceAppCheck 는 callable(readLabel · joinDog · readVetDoc)에만 걸린다. 기본 false — appCheckConfig.ts
import { setGlobalOptions } from "firebase-functions/v2";
import { APP_CHECK_ENFORCE } from "./appCheckConfig";

setGlobalOptions({ maxInstances: 10, enforceAppCheck: APP_CHECK_ENFORCE });
