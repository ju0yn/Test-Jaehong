# ERICA LIFE AI 비서 — 무료(Spark) 설정

이 구현은 **Firebase AI Logic + Gemini Developer API 무료 등급**을 사용합니다. 별도 서버 함수나 Gemini API 키를 브라우저에 넣지 않습니다. Firebase AI Logic 프록시와 App Check가 요청을 보호합니다.

## 1. Firebase AI Logic 활성화
1. [Firebase Console](https://console.firebase.google.com/)에서 프로젝트 `erica-life`를 선택합니다.
2. **AI Services → AI Logic → Get started**로 이동합니다.
3. Gemini API 제공자로 **Gemini Developer API**를 선택합니다. Agent Platform/Vertex AI는 선택하지 않습니다.
4. 설정 마법사를 완료하고 Firebase AI Logic API를 활성화합니다.
5. 프로젝트는 Spark 요금제를 유지합니다. Gemini Developer API 무료 등급에서 제공하는 모델·요청량 한도 내에서 이용할 수 있습니다.

## 2. App Check 설정 (필수)
AI Logic은 App Check 보호를 사용합니다.
1. Firebase Console의 **App Check → Apps**에서 이 웹 앱을 등록합니다.
2. reCAPTCHA v3 공급자를 선택해 사이트 키를 발급합니다. 사이트 도메인에 `ju0yn.github.io`를 등록합니다.
3. 저장소의 `js/firebase-config.js`에서 다음 값에 발급받은 **사이트 키**를 입력합니다.

```js
window.ERICA_APPCHECK_SITE_KEY = "여기에-reCAPTCHA-v3-사이트-키";
```

사이트 키는 공개 클라이언트 키입니다. reCAPTCHA **비밀 키**를 저장소에 올리면 안 됩니다.
4. Firebase Console의 **App Check → APIs**에서 Firebase AI Logic이 Enforced 상태인지 확인합니다.

## 3. Authentication 설정
Firebase Console → Authentication → Sign-in method에서 다음 제공자를 활성화합니다.
- **Anonymous**: 방문자가 회원가입 없이 AI 비서 채팅을 시작
- **Google**: 관리자 로그인

Authentication → Settings → Authorized domains에 `ju0yn.github.io`가 등록되어 있는지도 확인합니다.

## 4. Firestore 규칙 게시
Firebase Console → Firestore Database → Rules에서 저장소의 `firestore.rules` 전체 내용을 붙여 넣고 **Publish**를 누릅니다.
이 규칙은 방문자가 자신의 대화만 읽고 쓸 수 있도록 제한하며, `admins/{uid}`에 등록된 관리자만 전체 문의 목록과 메시지를 확인하고 답변하도록 합니다.

기존 커뮤니티 규칙도 포함되어 있으므로 파일 전체를 게시해야 합니다.

## 5. 관리자 지정
1. 관리자 계정으로 사이트의 AI 비서에서 **관리자 로그인**을 누릅니다.
2. Google 계정의 Firebase Auth UID를 확인합니다.
3. Firestore에 `admins/{UID}` 문서를 생성합니다. 문서 내용은 빈 문서여도 됩니다.
4. 다시 로그인하면 **관리자 문의함**이 표시됩니다.

## 6. 확인
- GitHub Pages 배포 후 페이지 오른쪽 아래에 🤖 버튼이 표시됩니다.
- 익명 방문자가 질문하면 AI 답변이 채팅에 나타나고 대화가 Firestore에 저장됩니다.
- 방문자가 관리자 상담을 요청하거나 AI가 사람의 확인이 필요하다고 판단하면 관리자 문의함에 표시됩니다.
- 관리자는 대화를 선택해 답변하고, 필요하면 AI 자동 답변으로 전환할 수 있습니다.

## 비용과 제한
- Firebase AI Logic 자체는 무료이며, Gemini Developer API의 무료 등급은 결제 계정 연결 없이 Spark 프로젝트에서 사용할 수 있습니다.
- 무료 등급은 모델별 요청량·속도 한도가 있습니다. 한도 초과 시 잠시 답변이 제한될 수 있습니다.
- Firestore도 Spark 무료 사용량 내에서 이용합니다. 무료 사용량을 초과하는 기능이나 모델은 사용하지 않도록 주의하세요.
- Gemini Developer API 무료 등급에는 데이터 사용 관련 약관이 적용될 수 있습니다. 민감한 개인정보·학번·성적 등은 입력하지 않도록 안내합니다.
- Firebase App Check는 무단 호출을 줄이는 보호 장치이며, 무료 한도 내 사용을 보장하거나 완전한 악용 방지를 보장하지는 않습니다.

## 기술 구성
- 브라우저: Firebase Web SDK 13.4.0
- AI: Firebase AI Logic / Gemini Developer API / `gemini-3.6-flash`
- 대화 저장: Cloud Firestore
- 방문자 인증: Firebase Anonymous Auth
- 관리자 인증: Firebase Google Auth + 기존 `admins/{uid}` 문서
- 서버 함수, 서버 비밀키, Blaze 요금제: 사용하지 않음
