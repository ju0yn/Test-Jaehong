// ---------- Firebase 설정 ----------
// 비어 있으면(null) 커뮤니티 글이 각자 브라우저에만 저장돼요.
// Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹)에 나오는 firebaseConfig 값을 아래처럼 넣으면
// 모든 방문자가 같은 글을 보게 돼요. (이 값들은 원래 웹페이지에 공개되는 값이라 올려도 괜찮아요.
// 실제 보안은 firestore.rules 의 보안 규칙이 지켜요.)
//
// window.FIREBASE_CONFIG = {
//   apiKey: "...",
//   authDomain: "....firebaseapp.com",
//   projectId: "...",
//   storageBucket: "...",
//   messagingSenderId: "...",
//   appId: "...",
// };
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDkVbB4REnUUajB7kfavSQR_JyDroA4ABM",
  authDomain: "erica-life.firebaseapp.com",
  projectId: "erica-life",
  storageBucket: "erica-life.firebasestorage.app",
  messagingSenderId: "105753426575",
  appId: "1:105753426575:web:416396f08bcc7c29e7cefa",
};

// Firebase AI Logic은 App Check(reCAPTCHA v3)로 보호합니다.
// Firebase 콘솔 > App Check에서 사이트 키를 발급한 뒤 아래에 입력하세요.
window.ERICA_APPCHECK_SITE_KEY = "";
