# 🦁 ERICA LIFE

한양대학교 ERICA 캠퍼스를 소개하고, 학생 생활에 도움이 되는 기능을 모은 웹사이트입니다.

🔗 **사이트 바로가기:** https://ju0yn.github.io/Test-Jaehong/

## 주요 기능

| 카테고리 | 설명 |
|---|---|
| 📚 **공부** | 과목별 공부 타이머. 오늘 목표·달성률, 최근 7일 그래프, 🔥 연속 공부 일수, 🍅 뽀모도로 알림, CSV 내보내기. 새로고침해도 타이머가 이어져요. (단축키: Enter 시작, Space 시작/일시정지) |
| 🗓️ **시간표** | 수업(요일·시간·학점·색상, 선택으로 강의실·교수님)을 넣으면 주간 시간표 완성. **요일마다 시간이 다른 수업**(예: 화 10:30 + 목 13:00)도 한 번에 추가, 색상 24개 + 직접 고르기. 겹치는 수업은 나란히 표시하고 경고, 오늘 요일·현재 시각·지금 듣는 수업 강조, 이른·늦은 수업에 맞춰 시간 범위 자동 확장, 토요일 수업 지원, **PNG 이미지 저장**, 인쇄, 백업 파일 저장·불러오기 |
| 🧮 **학점 계산기** | 학기별 과목·학점·성적(A+~F, P/NP, 미정)으로 전체·전공 평점(4.5 만점)과 이수 학점 계산. 학기별 평점 그래프, 성적 분포, **목표 평점까지 남은 학기에 필요한 평균** 계산, 시간표에서 과목 불러오기, 백업 파일 저장·불러오기 |
| 🍚 **맛집** | 정문 앞·한대앞역·중앙동(중앙역) 맛집 35곳(정문 앞 17곳)을 지도에 표시. 누르면 메뉴·가격·주소·영업시간·전화·도보 시간이 나와요. 검색, 정렬, 종류·가격 필터, ⭐ 즐겨찾기, 🎲 "오늘 뭐 먹지?" |
| 💬 **커뮤니티** | **에리카 광장** — 에브리타임 느낌의 익명 게시판 (초안). 게시판 8개(자유·비밀·새내기·정보·수업·맛집·장터·동아리), 익명/닉네임 글쓰기, 공감·스크랩, 익명 번호 댓글과 답글, HOT 게시판, 검색, 내 활동(쓴 글·댓글 단 글·스크랩). Firebase로 모든 방문자가 같은 글을 보고, 쓰기는 구글 로그인 후에 할 수 있어요 (설정이 없으면 이 브라우저에만 저장되는 체험 모드) |
| 🎮 **미니게임** | **에리카에서 살아남기** — 운명 뽑기(성별·집안·20살 이후 입학 나이)로 시작해 입학, 군대, 대학원, 취업, 결혼·출산, 은퇴를 거쳐 생을 마칠 때까지 선택하는 인생 시뮬레이션. 대학 시절은 1년에 4번(1학기·여름방학·2학기·겨울방학), 사회생활은 2번, 은퇴 후는 1번 선택. 학년마다 나오는 장면(새터 → 첫 성적표 → 3학년 진로 → 졸업 전야), 새터에서 만난 단짝 동기 이야기가 노년까지 이어짐. 질문 종류도 다양해요: 📖 이야기 · ❓ 퀴즈 · ⚖️ 딜레마 · 💬 카톡 메시지 · 🎲 운명 · 🎬 장면. **⚡ 자동 모드**로 모든 선택을 운에 맡기고 30초 안에 한 인생을 끝까지 볼 수도 있어요. ERICA 전체 학과 42개, 이벤트 280개, 자동 저장·이어하기, 명예의 전당, 결과 공유. 마지막엔 "당신의 인생은 N분의 1"! |
| 🏫 **캠퍼스 소개** | ERICA의 뜻, 숫자로 보는 ERICA, 학연산 클러스터, 연혁, 단과대학, 오시는 길 |

## 폴더 구조

```
Test-Jaehong/
├── index.html        # 메인 페이지
├── study.html        # 공부 타이머
├── timetable.html    # 시간표
├── grade.html        # 학점 계산기
├── community.html    # 커뮤니티 (에리카 광장)
├── food.html         # 맛집 지도
├── game.html         # 미니게임
├── about.html        # 캠퍼스 소개
├── 404.html          # 없는 주소로 들어왔을 때 보여주는 페이지
├── favicon.svg       # 브라우저 탭 아이콘
├── css/
│   ├── style.css     # 모든 스타일을 불러오는 파일 (+ Pretendard 웹폰트)
│   ├── base.css      # 색상 변수, 기본 스타일, 접근성
│   ├── nav.css       # 상단 메뉴
│   ├── hero.css      # 메인 화면
│   ├── layout.css    # 공통 레이아웃, 카드, 맨 위로 버튼
│   ├── study.css / food.css / game.css / about.css   # 페이지별 스타일
│   ├── timetable.css / grade.css / community.css     # 시간표·학점 계산기·커뮤니티 스타일
│   └── responsive.css  # 모바일 대응
├── js/
│   ├── common.js     # 모든 페이지 공통 (맨 위로 버튼, 연도 표시)
│   ├── study.js      # 공부 타이머 기능
│   ├── timetable.js  # 시간표 (그리기·겹침 처리·이미지 저장·백업)
│   ├── grade.js      # 학점 계산기 (평점·그래프·목표 평점·백업)
│   ├── community-data.js   # 커뮤니티 게시판 목록·예시 글
│   ├── community-local.js  # 커뮤니티 저장소: 이 브라우저에만 저장 (Firebase 설정이 없을 때)
│   ├── community-cloud.js  # 커뮤니티 저장소: Firebase (모두에게 공개)
│   ├── firebase-config.js  # Firebase 설정값 (비어 있으면 브라우저 저장 모드)
│   ├── community.js  # 커뮤니티 화면 (목록·글 보기·글쓰기·댓글·검색·신고)
│   ├── food-data.js  # 맛집 데이터 (메뉴·가격·좌표·영업시간)
│   ├── food.js       # 맛집 지도 기능
│   ├── game-data.js  # 미니게임 학과·집안·이벤트 데이터
│   ├── game-story.js # 미니게임 이야기 이벤트 (학년별 장면, 단짝 동기 이야기, 퀴즈·딜레마·카톡·운명)
│   ├── game.js       # 미니게임 진행 로직 (저장·명예의 전당·⚡ 자동 모드 포함)
│   └── about.js      # 캠퍼스 소개 애니메이션
├── vendor/leaflet/   # 지도 라이브러리 (Leaflet 1.9.4)
└── images/
    ├── main.jpg      # 메인 첫 화면 배경 사진: 캠퍼스 전경
    └── campus.jpg    # 캠퍼스 소개 첫 화면 사진: ERICA 정문 (Roci xu, CC BY-SA 4.0, Wikimedia Commons)
```

> 공부 기록, 시간표, 성적, 맛집 즐겨찾기, 게임 저장·명예의 전당은 모두 **각자의 브라우저(localStorage)**에 저장돼요. 서버로 전송되지 않아요.

## AI 비서

사이트 오른쪽 아래의 🤖 버튼에서 ERICA LIFE AI 비서를 이용할 수 있어요. AI가 먼저 답하고, 필요한 경우 관리자 상담으로 연결합니다. Firebase Functions와 Gemini API 키 설정 방법은 [`AI_ASSISTANT_SETUP.md`](AI_ASSISTANT_SETUP.md)를 참고하세요. AI 비서 기능은 백엔드 설정과 배포를 마친 뒤 사용할 수 있어요.

## 직접 수정하기

- **캠퍼스 사진 바꾸기:** `images/main.jpg`를 바꾸면 메인 화면 배경이, `images/campus.jpg`를 바꾸면 캠퍼스 소개 첫 화면이 바뀌어요. (다른 사진을 쓸 때는 저작권과 출처 표시를 확인하세요)
- **맛집 추가하기:** `js/food-data.js`의 `restaurants` 목록에 이름, 종류, 가격, 좌표(lat/lng)를 추가하세요.
- **미니게임 이벤트 추가하기:** `js/game-data.js`의 `EVENTS` 목록에 새 이벤트를 추가하세요.

## 커뮤니티를 모두에게 공개하기 (Firebase)

`js/firebase-config.js`가 비어 있으면 커뮤니티 글은 각자 브라우저에만 저장돼요. 아래처럼 설정하면 모든 방문자가 같은 글을 봐요.

1. [Firebase 콘솔](https://console.firebase.google.com)에서 프로젝트를 만들고 **웹 앱**을 등록해요.
2. 나오는 `firebaseConfig` 값을 `js/firebase-config.js`의 `window.FIREBASE_CONFIG`에 넣어요.
3. **Firestore Database**를 만들어요 (위치: asia-northeast3 서울, 프로덕션 모드).
4. Firestore → **규칙** 탭에 저장소의 `firestore.rules` 내용을 통째로 붙여 넣고 게시해요.
5. **Authentication** → 로그인 방법에서 **Google**을 켜고, 설정 → 승인된 도메인에 `ju0yn.github.io`를 추가해요.
6. (관리자 지정) 사이트에서 한 번 로그인한 뒤, Authentication → 사용자 목록에서 내 **사용자 UID**를 복사해요. Firestore에서 `admins` 컬렉션을 만들고, 문서 ID를 그 UID로 해서 빈 문서를 추가하면 신고 목록과 관리자 삭제 기능이 보여요.

익명 보호: 글·댓글에는 계정 ID를 저장하지 않고, `계정ID|글ID`를 SHA-256으로 바꾼 값만 저장해요. 같은 글 안에서만 같은 사람임을 알 수 있어서(익명1, 익명2…) 다른 글과는 연결되지 않아요. 보안 규칙이 같은 방식으로 계산해 위조를 막아요.

## 사용 기술

- HTML / CSS / JavaScript (별도 설치 없이 동작)
- [Leaflet](https://leafletjs.com/) + [OpenStreetMap](https://www.openstreetmap.org/) (OSM France HOT 타일) — 맛집 지도
- [Pretendard](https://github.com/orioncactus/pretendard) — 웹폰트
- [Firebase](https://firebase.google.com/) (Firestore, Authentication) — 커뮤니티 공개 모드
- GitHub Pages — 배포

## 실행 방법

`index.html`을 브라우저로 열면 바로 실행됩니다.
