# ERICA LIFE AI 비서 설정

AI 비서는 GitHub Pages 프런트엔드와 Firebase Functions 백엔드로 동작합니다. Gemini 키는 서버 Secret으로만 보관하며 브라우저 코드에 넣지 않습니다.

## 사전 준비
- Firebase 프로젝트 `erica-life`의 Blaze 요금제 및 결제 계정 (Cloud Functions 배포에 필요할 수 있음)
- Firebase CLI 설치 및 해당 프로젝트 접근 권한
- Google AI Studio에서 발급한 Gemini API 키
- Firebase Authentication에서 **익명(Anonymous)** 및 **Google** 로그인 제공자 활성화
- Authentication → 설정 → 승인된 도메인에 `ju0yn.github.io` 등록
- Firestore 데이터베이스 활성화

## 배포
저장소 루트에서 실행합니다.

```bash
npm install -g firebase-tools
firebase login
firebase use erica-life
firebase functions:secrets:set GEMINI_API_KEY
# 프롬프트에 Gemini API 키를 붙여 넣습니다. 키를 GitHub나 프런트엔드 파일에 저장하지 마세요.
cd functions
npm install
cd ..
firebase deploy --only functions,firestore:rules
```

함수는 `asia-northeast3` (서울) 리전에 배포됩니다. 모델은 Gemini 3.7 Flash를 사용합니다.

## 관리자
기존 커뮤니티에서 사용하는 것과 동일하게 Firestore의 `admins/{Firebase Auth UID}` 문서가 관리자 권한의 기준입니다. 관리자 계정으로 한 번 로그인한 후 UID를 확인하고 해당 문서를 만들어 주세요. 브라우저가 보내는 관리자 여부는 서버에서 신뢰하지 않습니다.

## 동작
- 방문자는 익명 인증으로 대화를 시작합니다. 브라우저별 익명 UID에 대화가 연결됩니다.
- AI 답변은 서버 함수가 Gemini에 요청하고 Firestore에 저장합니다.
- 방문자가 관리자 상담을 요청하거나 AI가 사람의 확인이 필요하다고 판단하면 관리자 문의함으로 넘어갑니다.
- 관리자 페이지는 AI 비서 위젯의 **관리자 로그인 → 관리자 문의함**에서 열고, 대화를 선택해 답변할 수 있습니다.
- 관리자가 대화를 AI 모드로 전환하면 다음 질문부터 AI가 답변합니다.
- 대화 기록은 해당 방문자와 관리자만 읽을 수 있습니다.

## 비용과 운영 주의
Gemini 호출 및 Firebase Functions/Firestore 사용량에 따라 비용이 발생할 수 있습니다. Firebase 및 Google Cloud의 예산 알림과 사용량 한도를 설정하세요. 공개 웹사이트이므로 App Check, CAPTCHA 또는 별도 rate limiting을 추가하기 전까지 악성 요청이나 비용 급증 위험이 남아 있습니다. 현재 함수에는 기본적인 사용자별 짧은 전송 간격 제한만 있습니다.
