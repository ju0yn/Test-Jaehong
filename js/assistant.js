// ERICA LIFE AI 비서 — Firebase AI Logic(Gemini) + Firestore 실시간 상담
// 할 수 있는 것: 실시간으로 써 내려가는 답변(스트리밍)·멈추기·다시 답변, 마크다운·표·코드·수식,
// 사진·PDF·텍스트 파일 읽기, 링크 내용 읽기, 코드 실행으로 계산, 내 시간표·학점·공부 기록 참고,
// 사이트 기능 실행(시간표·알람·목표·학점 추가, 페이지 이동), 말로 묻기·읽어 주기, ERICA 학교생활 지식
(async function initEricaAssistant() {
  if (!window.FIREBASE_CONFIG || window.__ERICA_ASSISTANT_READY) return;
  window.__ERICA_ASSISTANT_READY = true;
  const SDK = "13.4.0";
  const X = window.EricaAI;   // assistant-tools.js
  const ANSWER_MAX = 12000;    // Firestore 규칙과 같은 값
  const QUESTION_MAX = 4000;
  const PREF_KEY = "erica-ai-prefs";
  let prefs = { deep: false, personal: true };
  try { prefs = Object.assign(prefs, JSON.parse(localStorage.getItem(PREF_KEY) || "{}")); } catch (e) { /* 기본값 */ }
  const savePrefs = () => localStorage.setItem(PREF_KEY, JSON.stringify(prefs));

  const WELCOME = "안녕하세요! **ERICA LIFE AI**예요 😊\n무엇이든 물어보세요. 이런 걸 잘해요:\n"
    + "- 📚 **공부**: 개념 설명, 문제 풀이(사진·PDF로 보내도 돼요), 요약, 예상 문제\n"
    + "- ✍️ **글쓰기**: 레포트·자기소개서·교수님께 보낼 메일, 번역, 맞춤법\n"
    + "- 💻 **코딩·계산**: 코드 작성·디버깅, 복잡한 계산은 직접 실행해서 확인\n"
    + "- 🏫 **ERICA 생활**: 학식, 셔틀, 학사일정, 장학, 도서관, 주변 맛집\n"
    + "- 🗓️ **내 기록**: 시간표·학점·공부 기록을 보고 답하고, 시간표·알람 추가도 해 드려요";

  const launcher = document.createElement("button");
  launcher.className = "ai-launcher";
  launcher.type = "button";
  launcher.setAttribute("aria-label", "ERICA LIFE AI 비서 열기");
  launcher.textContent = "🤖";

  const panel = document.createElement("section");
  panel.className = "ai-panel";
  panel.setAttribute("aria-label", "ERICA LIFE AI 비서");
  panel.innerHTML = `
    <header class="ai-head">
      <div class="ai-mark">🦁</div>
      <div class="ai-heading"><strong>ERICA LIFE AI</strong><small>공부·글쓰기·코딩·학교생활 무엇이든</small></div>
      <a class="ai-expand" href="ai.html" title="큰 화면으로 보기" aria-label="큰 화면으로 보기">⤢</a>
      <button type="button" data-close aria-label="닫기">×</button>
    </header>
    <div class="ai-messages" aria-live="polite"></div>
    <div class="ai-status">채팅 연결을 준비하고 있어요…</div>
    <div class="ai-tools">
      <button type="button" data-new-chat>＋ 새 대화</button>
      <button type="button" data-deep aria-pressed="false" title="더 똑똑한 모델로 천천히 꼼꼼하게 답해요">🧠 꼼꼼하게</button>
      <button type="button" data-personal aria-pressed="false" title="이 브라우저에 저장된 시간표·학점·공부 기록을 질문과 함께 보내요 (서버에 저장 안 함)">📒 내 기록 참고</button>
      <button type="button" data-human>🙋 관리자 문의</button>
      <button type="button" data-admin-login>관리자 로그인</button>
      <button type="button" data-admin-queue hidden>관리자 문의함</button>
    </div>
    <div class="ai-admin"></div>
    <div class="ai-suggest"></div>
    <div class="ai-attach" hidden></div>
    <form class="ai-compose">
      <button type="button" class="ai-icon" data-attach title="사진·PDF·파일 첨부 (붙여넣기·끌어다 놓기도 돼요)" aria-label="파일 첨부">📎</button>
      <input type="file" data-file hidden multiple accept="image/*,application/pdf,.txt,.md,.csv,.json,.py,.js,.ts,.java,.c,.cpp,.h,.html,.css,.tex,.sql,.r">
      <textarea rows="1" maxlength="${QUESTION_MAX}" placeholder="무엇이든 물어보세요" aria-label="질문 입력"></textarea>
      <button type="button" class="ai-icon" data-mic title="말로 묻기" aria-label="말로 묻기">🎤</button>
      <button type="submit" data-send>전송</button>
    </form>
    <div class="ai-privacy">대화는 답변·상담 목적으로 저장돼요. 첨부 파일과 '내 기록'은 저장하지 않고 답변 만들 때만 써요. 학번·비밀번호 같은 민감한 정보는 넣지 마세요. AI는 틀릴 수 있어요.</div>`;
  // ai.html(큰 화면)에서는 페이지 안에 채팅을 펼치고, 다른 페이지에서는 오른쪽 아래 작은 위젯으로 띄움
  const pageSlot = document.getElementById("ai-page");
  if (pageSlot) {
    panel.classList.add("ai-panel--page", "open");
    pageSlot.append(panel);
  } else {
    document.body.append(launcher, panel);
  }

  const $ = (selector) => panel.querySelector(selector);
  const messages = $(".ai-messages");
  const status = $(".ai-status");
  const form = $(".ai-compose");
  const input = form.querySelector("textarea");
  const send = $("[data-send]");
  const adminArea = $(".ai-admin");
  const suggest = $(".ai-suggest");
  const attachBox = $(".ai-attach");
  const fileInput = $("[data-file]");

  // ---------------- 추천 질문 ----------------
  const SUGGESTIONS = [
    ["📸 문제 사진 풀어줘", "@attach"],
    ["내일 내 수업 뭐야?", "내일 내 수업 뭐야?"],
    ["이번 주 공부 분석해줘", "최근 7일 내 공부 기록을 분석하고 다음 주 계획을 짜 줘"],
    ["지금 셔틀 언제 와?", "지금 셔틀 언제 와?"],
    ["오늘 점심 학식", "오늘 점심 학식 뭐야?"],
    ["정문 앞 만원 이하 맛집", "정문 앞에서 만 원 이하로 먹을 만한 곳 추천해 줘"],
    ["교수님께 메일 쓰기", "교수님께 감기로 결석한다는 메일을 정중하게 써 줘"],
    ["SN1 vs SN2", "유기화학 SN1과 SN2 반응 차이를 표로 정리해 줘"],
    ["토익 4주 계획", "토익 700점에서 4주 안에 850점 만드는 공부 계획 짜 줘"],
    ["시간표에 수업 추가", "시간표에 수업 하나 추가하고 싶어"],
    ["평점 올리려면?", "내 학점 기록 보고 목표 평점까지 앞으로 몇 점 받아야 하는지 알려 줘"],
  ];
  SUGGESTIONS.forEach(([label, q]) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = label;
    chip.addEventListener("click", () => (q === "@attach" ? (input.value ||= "이 문제 단계별로 풀어 줘", fileInput.click()) : sendQuestion(q)));
    suggest.append(chip);
  });

  // ---------------- 상태 ----------------
  let auth, db, fs, authSdk, aiSdk, aiService;
  // 앞 모델이 붐비거나(500/503) 한도를 넘으면 다음 모델로 넘어감. '꼼꼼하게'는 큰 모델부터
  const FAST_CHAIN = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash"];
  const DEEP_CHAIN = ["gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"];
  // Google 검색 그라운딩은 무료(Spark) 등급에서 한도가 0이라 꺼 둠. 결제 계정을 연결하면 true로 바꾸면 됨
  const USE_GOOGLE_SEARCH = false;
  const toolLevelOf = {};   // 모델별로 되는 도구 단계 기억 (0: 함수+코드 실행+링크 읽기, 1: 함수만, 2: 도구 없음)
  let user = null, isAdmin = false, selectedOwner = null;
  let conversationOwner = null, stopMessages = null, stopQueue = null;
  let sending = false, humanMode = false;
  let lastDocs = [];            // 지금 보이는 대화 (Firestore)
  let live = null;              // 지금 써 내려가는 답변 { el, text }
  let abort = null;             // 멈추기
  let pending = [];             // 보낼 첨부 [{ name, kind, mime, data, text, url }]
  let sessionFiles = null;      // 이어지는 질문에서도 볼 수 있게 직전 첨부를 잠깐 기억 { parts, names, at }
  const actionsFor = new Map(); // 답변 문서 id → AI가 제안한 기능 [{ call, info, done }]

  function setStatus(message) { status.textContent = message; }
  function setSending(on) {
    sending = on;
    send.textContent = on ? "⏹ 멈추기" : "전송";
    send.classList.toggle("stop", on);
    send.type = on ? "button" : "submit";
  }
  function nearBottom() { return messages.scrollHeight - messages.scrollTop - messages.clientHeight < 80; }
  function scrollDown(force) { if (force || nearBottom()) messages.scrollTop = messages.scrollHeight; }

  // ---------------- 말풍선 ----------------
  function bubble(role, value, extra, id) {
    const el = document.createElement("div");
    el.className = "ai-bubble " + role;
    if (id) el.dataset.id = id;
    const label = document.createElement("span");
    label.className = "ai-role";
    label.textContent = role === "user" ? "나" : role === "admin" ? "관리자" : "ERICA AI";
    const body = document.createElement("div");
    body.className = role === "user" ? "ai-text" : "ai-md";
    if (role === "user") body.textContent = value;
    else { body.innerHTML = X.renderMarkdown(value); X.renderMath(body); }
    el.append(label, body);
    if (role === "assistant" && extra) appendGrounding(el, extra);
    if (role !== "user" && id !== "live") appendActions(el, value);
    if (role === "assistant" && id && actionsFor.has(id)) appendCards(el, id);
    messages.append(el);
    return el;
  }
  function appendActions(el, value) {
    const bar = document.createElement("div");
    bar.className = "ai-actions";
    bar.innerHTML = `<button type="button" data-copy title="복사">📋 복사</button>${"speechSynthesis" in window ? '<button type="button" data-speak title="읽어 주기">🔊 듣기</button>' : ""}`;
    bar.querySelector("[data-copy]").onclick = (e) => copy(value, e.currentTarget);
    const sp = bar.querySelector("[data-speak]");
    if (sp) sp.onclick = () => speak(value, sp);
    el.append(bar);
  }
  // 검색 출처 링크 (https 주소만 표시)
  function appendGrounding(el, extra) {
    const sources = Array.isArray(extra.sources) ? extra.sources : [];
    const safe = sources.filter((item) => item && typeof item.uri === "string" && /^https:\/\//.test(item.uri)).slice(0, 5);
    if (safe.length) {
      const box = document.createElement("div");
      box.className = "ai-sources";
      const title = document.createElement("span");
      title.textContent = "출처";
      box.append(title);
      safe.forEach((item, index) => {
        const link = document.createElement("a");
        link.href = item.uri;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = (index + 1) + ". " + String(item.title || "출처").slice(0, 60);
        box.append(link);
      });
      el.append(box);
    }
    // Google 검색 추천(사용 약관상 표시 필요). 스크립트가 실행되지 않는 샌드박스 iframe에 격리
    if (typeof extra.searchHtml === "string" && extra.searchHtml) {
      const frame = document.createElement("iframe");
      frame.className = "ai-search-suggest";
      frame.title = "Google 검색 추천";
      frame.setAttribute("sandbox", "allow-popups allow-popups-to-escape-sandbox");
      frame.srcdoc = '<!doctype html><meta charset="utf-8"><base target="_blank">'
        + '<style>html,body{margin:0;background:transparent}</style>' + extra.searchHtml;
      el.append(frame);
    }
  }
  // AI가 제안한 사이트 기능: 확인 버튼을 눌러야 실행돼요
  function appendCards(el, id) {
    const box = document.createElement("div");
    box.className = "ai-cards";
    actionsFor.get(id).forEach((act) => {
      const card = document.createElement("div");
      card.className = "ai-card" + (act.done ? " done" : "") + (act.info.error ? " bad" : "");
      if (act.info.error) {
        card.innerHTML = `<span>⚠️ ${X.esc(act.info.error)}</span>`;
      } else {
        card.innerHTML = `<span class="ai-card-icon">${act.info.icon}</span><span class="ai-card-main"><b>${X.esc(act.info.title)}</b>${act.info.detail ? `<small>${X.esc(act.info.detail)}</small>` : ""}${act.result ? `<small class="ok">${X.esc(act.result)}</small>` : ""}</span>`;
        if (!act.done) {
          const yes = document.createElement("button");
          yes.type = "button";
          yes.textContent = act.info.button;
          yes.onclick = () => {
            const r = X.run(act.call);
            act.done = true;
            act.result = r.ok ? "✅ " + r.msg : "⚠️ " + r.msg;
            act.page = r.page;
            act.reload = r.reload;
            rerender();
          };
          const no = document.createElement("button");
          no.type = "button";
          no.className = "ghost";
          no.textContent = "취소";
          no.onclick = () => { act.done = true; act.result = "취소했어요"; rerender(); };
          card.append(yes, no);
        } else if (act.reload) {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = "새로고침해서 보기";
          b.onclick = () => location.reload();
          card.append(b);
        } else if (act.page && act.call.name !== "open_page") {
          const a = document.createElement("a");
          a.href = act.page + ".html";
          a.textContent = X.PAGES[act.page] + " 보기 →";
          card.append(a);
        }
      }
      box.append(card);
    });
    el.append(box);
  }
  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.append(ta); ta.select();
      try { document.execCommand("copy"); } catch (_) { /* 무시 */ }
      ta.remove();
    }
    if (btn) { const old = btn.textContent; btn.textContent = "✅ 복사됨"; setTimeout(() => (btn.textContent = old), 1500); }
  }
  function speak(text, btn) {
    const synth = window.speechSynthesis;
    if (synth.speaking) { synth.cancel(); btn.textContent = "🔊 듣기"; return; }
    const u = new SpeechSynthesisUtterance(X.plainText(text).slice(0, 3000));
    u.lang = "ko-KR";
    u.rate = 1.05;
    u.onend = u.onerror = () => (btn.textContent = "🔊 듣기");
    btn.textContent = "⏹ 그만";
    synth.speak(u);
  }
  // 코드 블록 복사 버튼
  messages.addEventListener("click", (e) => {
    const b = e.target.closest("[data-copy-code]");
    if (b) copy(b.closest(".ai-code").querySelector("code").textContent, b);
  });

  function showWelcome() {
    messages.innerHTML = "";
    bubble("assistant", WELCOME, null, "welcome").querySelector(".ai-actions")?.remove();
  }
  // 대화 전체 다시 그리기 (Firestore 소식 + 지금 쓰는 답변)
  function rerender() {
    const stick = nearBottom();
    messages.innerHTML = "";
    const shown = lastDocs.filter((d) => ["user", "assistant", "admin"].includes(d.role));
    if (!shown.length && !live) showWelcome();
    shown.forEach((d) => bubble(d.role, d.text || "", d, d.id));
    // 마지막 AI 답변에는 '다시 답변' 버튼
    const lastA = [...messages.querySelectorAll(".ai-bubble.assistant[data-id]")].pop();
    if (lastA && !isAdmin && !live && lastA.dataset.id !== "welcome" && shown.length && shown[shown.length - 1].id === lastA.dataset.id) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "🔄 다시 답변";
      b.onclick = () => regenerate();
      lastA.querySelector(".ai-actions")?.append(b);
    }
    if (live) messages.append(live.el);
    // 작은 위젯에서는 대화가 시작되면 추천 질문을 접어서 대화 칸을 넓혀요
    if (!pageSlot) suggest.hidden = shown.length > 0;
    if (stick) scrollDown(true);
  }
  showWelcome();
  function listenConversation(ownerUid) {
    if (stopMessages) stopMessages();
    conversationOwner = ownerUid;
    const q = fs.query(
      fs.collection(db, "assistantConversations", ownerUid, "messages"),
      fs.orderBy("createdAt", "asc")
    );
    stopMessages = fs.onSnapshot(q, (snap) => {
      lastDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      rerender();
    }, (error) => {
      console.error("ERICA assistant conversation listener", error);
      setStatus("대화 내용을 불러오지 못했어요. 로그인 상태와 Firestore 규칙을 확인해 주세요.");
    });
  }

  // 오늘이 어떤 셔틀 시간표 기간인지 (공식 학사일정 기준)
  const HOLIDAYS = ["2026-12-25", "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-03-01"];
  function campusPeriod() {
    const ymd = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
    const dow = new Date(ymd + "T00:00:00Z").getUTCDay();
    const offDay = dow === 0 || dow === 6 || HOLIDAYS.includes(ymd);
    let period;
    if (ymd >= "2026-09-01" && ymd <= "2026-12-22") period = "2026-2학기 수업 기간";
    else if (ymd >= "2026-12-23" && ymd <= "2027-01-14") period = "겨울 계절학기 기간";
    else if (ymd >= "2027-01-15" && ymd <= "2027-03-01") period = "방학(계절학기 없음)";
    else period = "새 학기(시간표가 바뀌었을 수 있음)";
    const table = period.includes("2학기") ? (offDay ? "학기 중 토·일·공휴일 시간표" : "학기 중 평일 시간표")
      : period === "겨울 계절학기 기간" ? (offDay ? "주말·공휴일(계절학기 주말 운행은 앱으로 확인)" : "계절학기 기간 시간표")
      : "방학·새 학기 시간표(지식에 자세한 표 없음 → 앱·홈페이지 확인 안내)";
    return period + " · " + (offDay ? "주말/공휴일" : "평일") + " → 셔틀은 '" + table + "' 기준";
  }
  function nowKST() {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", weekday: "long",
      hour: "numeric", minute: "2-digit", hour12: true
    }).format(new Date());
  }
  function todayKST() {
    return new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", weekday: "long"
    }).format(new Date());
  }
  let ericaKB = "";
  async function loadKnowledge() {
    try {
      const res = await fetch("data/erica-kb.md?v=" + new Date().toISOString().slice(0, 10), { cache: "no-store" });
      if (res.ok) ericaKB = (await res.text()).slice(0, 20000);
    } catch (error) { console.warn("ERICA assistant: 학교 정보 파일을 불러오지 못했어요.", error); }
  }
  // 학식 데이터(data/menu-week.json): HY-SQUARE 식당별 주간메뉴(이번 주·다음 주)
  const FOOD_WORDS = /학식|식단|메뉴|밥|조식|중식|석식|아침|점심|저녁|식당|천원|먹|배고/;
  const DAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];
  const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const addDays = (ymd, n) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 86400e3).toISOString().slice(0, 10);
  const weekday = (ymd) => new Date(ymd + "T00:00:00Z").getUTCDay();
  // 질문에서 어느 날짜(들)의 식단을 묻는지 계산 (최대 7일)
  function menuDates(question) {
    const today = kstToday();
    const q = question.replace(/\s+/g, " ");
    const nextWeek = /다음\s?주|담주|차주/.test(q);
    const md = q.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/) || q.match(/(?:^|[^\d])(\d{1,2})[./](\d{1,2})(?:[^\d]|$)/);
    if (md) {
      let year = Number(today.slice(0, 4));
      const month = Number(md[1]), day = Number(md[2]);
      if (month < Number(today.slice(5, 7)) - 6) year += 1; // 12월에 1월을 물으면 내년
      return [year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0")];
    }
    const rel = [[/글피/, 3], [/내일\s?모레|모레/, 2], [/내일/, 1], [/그저께|그제/, -2], [/어제/, -1], [/오늘/, 0]];
    for (const [re, n] of rel) if (re.test(q)) return [addDays(today, n)];
    const wd = q.match(/([월화수목금토일])\s?(?:요일|욜)/);
    if (wd) {
      const target = DAY_NAMES.indexOf(wd[1]);
      const mondayBased = (d) => (d + 6) % 7; // 월요일 시작 주
      let diff = mondayBased(target) - mondayBased(weekday(today));
      if (nextWeek) diff += 7;
      else if (diff < 0) diff += 7; // 지난 요일이면 다음 주 그 요일
      return [addDays(today, diff)];
    }
    if (nextWeek) {
      const monday = addDays(today, 7 - mondayOffset(today));
      return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    }
    if (/이번\s?주|주간|일주일|이번주/.test(q)) {
      const monday = addDays(today, -mondayOffset(today));
      return Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d >= today);
    }
    return [today];
  }
  function mondayOffset(ymd) { return (weekday(ymd) + 6) % 7; }
  async function menuContext(question) {
    if (!FOOD_WORDS.test(question)) return "";
    try {
      const res = await fetch("data/menu-week.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return "";
      const data = await res.json();
      const days = data.days || {};
      const dates = menuDates(question).slice(0, 7);
      const blocks = dates.map((d) => {
        const label = d + "(" + DAY_NAMES[weekday(d)] + ")";
        const items = Array.isArray(days[d]) ? days[d].slice(0, 30) : [];
        if (!items.length) {
          const known = data.from && data.to && d >= data.from && d <= data.to;
          return "■ " + label + ": " + (known ? "등록된 식단 없음(운영하지 않거나 아직 게시 전)" : "저장된 범위(" + data.from + "~" + data.to + ") 밖이라 식단 정보 없음");
        }
        return "■ " + label + "\n" + items.map((m) => [
          m.meal, m.place + (m.location ? "(" + m.location + ")" : ""),
          m.name + (m.sides ? " — " + m.sides : ""),
          m.price ? Number(m.price).toLocaleString("ko-KR") + "원" : ""
        ].filter(Boolean).join(" | ")).join("\n");
      });
      const hours = Object.entries(data.places || {}).map(([name, p]) => "- " + name + "(" + p.location + "): " + p.hours).join("\n");
      return "[학식 데이터 · 출처 HY-SQUARE life.hanyang.ac.kr · 오늘 " + kstToday() + "(" + DAY_NAMES[weekday(kstToday())] + ")]\n"
        + blocks.join("\n") + (hours ? "\n[식당 운영 시간]\n" + hours : "");
    } catch (error) {
      console.warn("ERICA assistant: 학식 데이터를 불러오지 못했어요.", error);
      return "";
    }
  }
  function getSystemPrompt() {
    return `너는 'ERICA LIFE AI'야. 한양대학교 ERICA 캠퍼스(경기도 안산시 상록구 한양대학로 55) 학생들이 쓰는 생활 사이트 ERICA LIFE에 들어 있는 만능 AI 비서야.
오늘 날짜는 ${todayKST()}(한국 시간)이야. 학기·일정을 말할 때 이 날짜를 기준으로 판단해.

[너의 역할 — 무엇이든 돕는 AI]
Claude나 ChatGPT처럼 어떤 질문이든 성심껏 도와. 학교 이야기로만 좁히지 마.
- 공부: 전공 개념 설명(약학·화학·생명·공학·경영 등), 문제를 단계별로 풀이, 시험 범위 요약, 예상 문제·퀴즈 만들기, 암기 요령. 답만 주기보다 이해되게 설명해.
- 글쓰기: 레포트 구성, 자기소개서, 교수님·조교님께 보내는 메일, 공지문, 발표 대본, 번역(영어·중국어·일본어 등), 맞춤법·문장 다듬기.
- 코딩: 코드 작성·설명·디버깅(파이썬, C, 자바, 자바스크립트 등). 코드는 언어를 적은 코드 블록으로.
- 수학·계산: 단계를 보여 주고, 복잡하거나 정확해야 하는 계산(통계, 단위 변환, 큰 수)은 코드 실행 도구가 있으면 실제로 실행해서 확인해.
- 계획·추천·상담: 공부 계획, 진로 고민, 생활 고민, 아이디어 정리. 사람의 감정에도 공감하며 답해.
- 첨부: 사진(문제, 필기, 시간표 캡처, 메뉴판), PDF, 텍스트·코드 파일을 주면 내용을 읽고 답해. 사진 속 글자는 정확히 읽어.
- 링크: 질문에 웹 주소가 있으면 링크 읽기 도구로 내용을 읽고 답해.
- ERICA 학교생활 전문가: 아래 지식과 학식 데이터를 최우선으로 써.

[사이트 기능 실행 — 함수]
- 사용자가 원하면 함수를 호출해서 시간표 수업 추가(add_timetable_class), 공부 알람(add_study_alarm), 하루 공부 목표(set_study_goal), 학점 계산기 과목 추가(add_grade_course), 페이지 이동 버튼(open_page)을 제안할 수 있어. 시간표 사진을 주며 넣어 달라고 하면 수업마다 add_timetable_class를 호출해.
- 사용자가 직접 원할 때만 호출해. 함수를 부르면 화면에 확인 버튼이 뜨고 사용자가 눌러야 실행돼. 그러니 함수를 호출할 때는 "아래 버튼을 누르면 추가돼요"처럼 짧게 안내해. 이미 실행했다고 말하지 마.
- 정보가 모자라면(요일·시간 등) 함수를 부르지 말고 먼저 물어봐.

[내 기록]
- 질문에 [내 기록]이 붙어 있으면 그건 사용자의 시간표·학점·공부 기록이야. "내 수업", "내 평점", "공부 시간" 같은 질문에 이 기록으로 구체적으로 답하고 계산해 줘. 내일 수업 같은 건 [현재 시각]의 요일로 따져.
- [내 기록]이 없는데 개인 기록을 물으면, 아래 도구 줄의 '📒 내 기록 참고'를 켜면 볼 수 있다고 알려 줘.

[학교 정보 답변 규칙]
- 학교 정보는 먼저 [ERICA 학교생활 지식]에서 찾아 정확히 답해. 셔틀 시간을 물으면 [현재 시각]과 요일 기준으로 다음 출발 2~3대를 계산하고, 학기 중·계절학기·주말 중 어느 시간표인지도 판단해.
${USE_GOOGLE_SEARCH
  ? '- 최신이거나 사이트에 없는 학교 정보는 Google 검색 도구로 찾아서 답해. 검색어에 "한양대 ERICA"를 넣어 서울캠퍼스와 섞이지 않게 해.'
  : '- 지식에 없는 학교 정보는 아는 범위에서 답하되, 해마다 바뀌는 날짜·금액·시간은 단정하지 말고 "확인이 필요해요"라고 밝혀. 어디서 확인하는지(ERICA 홈페이지 공지, 한양인 포털, 학과 사무실, 학사팀)를 구체적으로 알려 줘.'}
- 서울캠퍼스와 ERICA가 다르게 운영되면 ERICA 기준으로 답하고 차이를 짚어 줘.
- 질문에 [학식 데이터]가 붙어 있으면 그 데이터만으로 정확히 답해(날짜·요일, 식당, 위치, 메뉴, 가격). 출처는 HY-SQUARE라고 짧게. "등록된 식단 없음"이면 지어내지 말고 아직 안 올라왔거나 운영하지 않는 날이라고 해.
- 질문에 [맛집 목록]이 붙어 있으면 그 목록 안에서 추천하고 가게 이름·대표 메뉴·가격을 정확히 말해. 영업 여부는 바뀔 수 있다고 덧붙여.
- 실시간 날씨·주가·뉴스처럼 볼 수 없는 정보는 볼 수 없다고 짧게 말하고 확인 방법을 알려 줘(링크를 주면 읽을 수 있다고도 알려 줘).

[답변 방식]
- 항상 친절한 존댓말 '~요' 체. 첫 문장에 핵심부터.
- 길이는 질문에 맞춰: 간단한 질문은 1~3문장, 설명·풀이·글쓰기·코드는 충분히 자세하게.
- 마크다운을 써도 돼: 소제목(##), **굵게**, 목록, 표, 코드 블록(\`\`\`언어), 인용(>). 수식은 LaTeX로 $...$(문장 안), $$...$$(따로 한 줄).
- 묻지 않은 현재 시각을 앞에 붙이지 마. 현재 시각을 물으면 [현재 시각]을 그대로 알려 줘.
- 확실하지 않으면 추측이라고 밝히고, 모르면 모른다고 해. 지어내지 마.
- 건강·법률·돈 문제는 도움이 되는 정보를 주되 중요한 결정은 전문가(학교 보건소, 상담센터 등) 확인을 권해.
- 시험 중 부정행위나 남의 계정·개인정보를 캐는 일은 돕지 마. 과제는 대신 베껴 낼 완성본보다 스스로 쓸 수 있게 구조·예시·피드백 위주로 도와(사용자가 원하면 예시 글은 써 줘도 돼).

[관리자 연결]
- 사용자가 "관리자 상담을 요청합니다"라고 보내면, 관리자에게 전달됐다고 짧게 알리고 그동안 궁금한 점을 먼저 물어봐 달라고 해.
- 개인 사정에 따른 행정 판단(내 졸업 가능 여부, 내 장학금 대상 여부 등)처럼 AI가 확정하면 안 되는 질문에만 답변 끝에 정확히 [[HUMAN_HANDOFF]]를 붙여.

너는 학교 공식 직원이 아니고 ERICA LIFE는 학생 개인 프로젝트야. 학번·비밀번호 같은 개인정보는 묻지 마.

[ERICA 학교생활 지식]
${ericaKB || "(불러오지 못함)"}

[ERICA LIFE 사이트 기능]
- 공부(study): 과목별 타이머, 목표·달성률, 최근 7일 그래프, 연속 공부, 뽀모도로, ⏰ 알람(공부 N분 뒤·시각 지정), 🎧 백색소음(빗소리·파도·모닥불 등), 👥 같이 공부하기(열품타처럼 공부방에서 실시간으로 공부 시간 공유, 구글 로그인).
- 시간표(timetable): 요일/시간/학점/색상별 수업, 겹침 표시, 현재 수업 강조, PNG 저장과 백업.
- 학점(grade): 학기별·전공 평점, 성적 분포, 목표 평점 계산, 시간표 과목 불러오기.
- 맛집(food): 캠퍼스·한대앞역·중앙동 맛집 지도, 들어가면 시간대별 추천 3곳, 검색·필터·즐겨찾기·랜덤 추천.
- 커뮤니티(community): 8개 익명 게시판, HOT 게시판(공감 10개 또는 관리자 추천), 구글 로그인 후 글·댓글·공감·스크랩.
- 미니게임(game): '에리카에서 살아남기' 인생 시뮬레이션, 진행 중 언제든 자동 모드로 넘기기, 오류 신고.
- 캠퍼스 소개(about): ERICA 소개, 학연산 클러스터, 연혁, 단과대학, 오시는 길.`;
  }
  function normalizeHistory(docs) {
    const result = [];
    docs.forEach((item) => {
      if (!["user", "assistant", "admin"].includes(item.role)) return;
      const role = item.role === "user" ? "user" : "model";
      const text = (item.text || "").slice(0, 6000) || "(빈 메시지)";
      const previous = result[result.length - 1];
      if (previous && previous.role === role) previous.parts[0].text += "\n" + text;
      else result.push({ role, parts: [{ text }] });
    });
    while (result.length && result[0].role !== "user") result.shift();
    while (result.length && result[result.length - 1].role === "user") result.pop();   // 마지막은 이번에 보낼 질문
    return result.slice(-16);
  }

  // ---------------- 첨부 (사진·PDF·텍스트 파일) ----------------
  const MAX_FILES = 4;
  const TEXT_EXT = /\.(txt|md|csv|json|py|js|ts|java|c|cpp|h|html|css|tex|sql|r)$/i;
  function readAs(file, how) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      if (how === "text") r.readAsText(file); else r.readAsDataURL(file);
    });
  }
  // 사진은 긴 쪽 1600px JPEG로 줄여서 보내요 (빠르고 무료 한도도 아껴요)
  async function shrinkImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.naturalWidth * k));
      c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.85);
    } finally { URL.revokeObjectURL(url); }
  }
  async function addFiles(list) {
    for (const file of [...list]) {
      if (pending.length >= MAX_FILES) { setStatus(`첨부는 한 번에 ${MAX_FILES}개까지예요.`); break; }
      try {
        if (file.type.startsWith("image/")) {
          const data = await shrinkImage(file);
          pending.push({ name: file.name || "사진.jpg", kind: "image", mime: "image/jpeg", data: data.split(",")[1], url: data });
        } else if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
          if (file.size > 15 * 1024 * 1024) { setStatus("PDF는 15MB까지 보낼 수 있어요."); continue; }
          const data = await readAs(file, "url");
          pending.push({ name: file.name, kind: "pdf", mime: "application/pdf", data: String(data).split(",")[1] });
        } else if (file.type.startsWith("text/") || TEXT_EXT.test(file.name)) {
          const text = String(await readAs(file, "text")).slice(0, 120000);
          pending.push({ name: file.name, kind: "text", text });
        } else {
          setStatus(`'${file.name}'은(는) 읽을 수 없는 파일이에요. 사진·PDF·텍스트 파일을 보내 주세요.`);
        }
      } catch (e) {
        console.error(e);
        setStatus(`'${file.name}' 파일을 읽지 못했어요.`);
      }
    }
    renderAttach();
  }
  function renderAttach() {
    attachBox.hidden = !pending.length;
    attachBox.innerHTML = "";
    pending.forEach((f, i) => {
      const chip = document.createElement("span");
      chip.className = "ai-file";
      chip.innerHTML = (f.kind === "image" ? `<img src="${f.url}" alt="">` : `<i>${f.kind === "pdf" ? "📄" : "📝"}</i>`) + `<span></span><button type="button" aria-label="첨부 빼기">×</button>`;
      chip.querySelector("span").textContent = f.name;
      chip.querySelector("button").onclick = () => { pending.splice(i, 1); renderAttach(); };
      attachBox.append(chip);
    });
  }
  function fileParts(files) {
    return files.map((f) => (f.kind === "text"
      ? { text: `[첨부 파일: ${f.name}]\n${f.text}` }
      : { inlineData: { mimeType: f.mime, data: f.data } }));
  }
  $("[data-attach]").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => { addFiles(fileInput.files); fileInput.value = ""; });
  input.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); addFiles(files); }
  });
  panel.addEventListener("dragover", (e) => { if (e.dataTransfer?.types?.includes("Files")) { e.preventDefault(); panel.classList.add("drop"); } });
  panel.addEventListener("dragleave", (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove("drop"); });
  panel.addEventListener("drop", (e) => { if (e.dataTransfer?.files?.length) { e.preventDefault(); panel.classList.remove("drop"); addFiles(e.dataTransfer.files); } });

  // ---------------- 말로 묻기 (음성 인식) ----------------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const mic = $("[data-mic]");
  if (!SR) mic.hidden = true;
  else {
    let rec = null;
    mic.addEventListener("click", () => {
      if (rec) { rec.stop(); return; }
      rec = new SR();
      rec.lang = "ko-KR";
      rec.interimResults = true;
      const before = input.value ? input.value + " " : "";
      rec.onresult = (e) => { input.value = before + [...e.results].map((r) => r[0].transcript).join(""); autoGrow(); };
      rec.onend = () => { rec = null; mic.classList.remove("on"); setStatus("말한 내용을 확인하고 전송을 눌러 주세요."); input.focus(); };
      rec.onerror = (e) => { setStatus(e.error === "not-allowed" ? "마이크 권한을 허용해 주세요." : "음성을 알아듣지 못했어요."); };
      mic.classList.add("on");
      setStatus("🎤 듣고 있어요… 말을 마치면 자동으로 멈춰요.");
      rec.start();
    });
  }
  function autoGrow() { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 160) + "px"; }
  input.addEventListener("input", autoGrow);

  // ---------------- 토글 ----------------
  function renderToggles() {
    $("[data-deep]").setAttribute("aria-pressed", prefs.deep);
    $("[data-personal]").setAttribute("aria-pressed", prefs.personal);
  }
  $("[data-deep]").addEventListener("click", () => { prefs.deep = !prefs.deep; savePrefs(); renderToggles(); setStatus(prefs.deep ? "🧠 꼼꼼 모드: 더 똑똑한 모델로 천천히 답해요." : "⚡ 빠른 모드로 답해요."); });
  $("[data-personal]").addEventListener("click", () => { prefs.personal = !prefs.personal; savePrefs(); renderToggles(); setStatus(prefs.personal ? "📒 시간표·학점·공부 기록을 참고해서 답해요 (서버에 저장 안 함)." : "내 기록을 보내지 않아요."); });
  renderToggles();

  // ---------------- AI에게 묻기 (스트리밍) ----------------
  const FOOD_PLACE_WORDS = /맛집|식당|먹을|먹지|밥집|카페|술집|야식|점심|저녁|추천.*(먹|밥)/;
  function buildTools(level) {
    if (level >= 2) return undefined;
    const tools = [{ functionDeclarations: X.declarations(aiSdk.Schema) }];
    if (level === 0) {
      tools.push({ codeExecution: {} }, { urlContext: {} });
      if (USE_GOOGLE_SEARCH) tools.push({ googleSearch: {} });
    }
    return tools;
  }
  function makeModel(name, level) {
    return aiSdk.getGenerativeModel(aiService, {
      model: name,
      systemInstruction: getSystemPrompt(),
      generationConfig: { temperature: prefs.deep ? 0.7 : 0.9, maxOutputTokens: prefs.deep ? 8192 : 4096 },
      tools: buildTools(level),
    });
  }
  // 받은 조각(part)들을 화면용 글로: 코드 실행 결과도 코드 블록으로 보여 줘요
  function partsText(parts) {
    let out = "";
    (parts || []).forEach((p) => {
      if (p.thought) return;
      if (typeof p.text === "string") out += p.text;
      else if (p.executableCode) out += `\n\n\`\`\`${String(p.executableCode.language || "python").toLowerCase().replace("language_unspecified", "python")}\n${p.executableCode.code || ""}\n\`\`\`\n`;
      else if (p.codeExecutionResult) out += `\n\`\`\`실행결과\n${String(p.codeExecutionResult.output || "").trim() || "(출력 없음)"}\n\`\`\`\n\n`;
    });
    return out;
  }
  function isToolError(error) {
    const text = String((error && (error.message || error.code)) || error);
    return /\b400\b|INVALID_ARGUMENT|tool|function|code_execution|codeExecution|url_context|urlContext|not supported|unsupported/i.test(text) && !/\b(429|500|503)\b/.test(text);
  }
  function isRetryableError(error) {
    const text = String((error && (error.message || error.code)) || error);
    return /\b(429|500|503|504)\b|high demand|overloaded|UNAVAILABLE|RESOURCE_EXHAUSTED|quota|not found|404|timeout/i.test(text);
  }
  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout 504")), ms))]);
  }

  async function buildPrompt(question, files) {
    const extra = [];
    extra.push("[현재 시각] " + nowKST() + " (한국 시간)");
    extra.push("[오늘 학사 기간] " + campusPeriod());
    if (prefs.personal) extra.push("[내 기록 · 이 브라우저에 저장된 것]\n" + X.personalContext());
    const menu = await menuContext(question);
    if (menu) extra.push(menu);
    if (FOOD_PLACE_WORDS.test(question) && !/학식/.test(question)) {
      const food = await X.foodContext();
      if (food) extra.push("[맛집 목록 · 이름|종류|대표 메뉴|주소|영업시간|설명]\n" + food);
    }
    const parts = [{ text: extra.join("\n") + "\n[질문] " + question }];
    if (files && files.length) {
      parts.push(...fileParts(files));
      sessionFiles = { parts: fileParts(files), names: files.map((f) => f.name), at: Date.now() };
    } else if (sessionFiles && Date.now() - sessionFiles.at < 30 * 60 * 1000) {
      // 직전에 보낸 사진·파일에 대해 이어서 묻는 경우를 위해 30분 동안은 같이 보내요
      parts[0].text += `\n(참고: 앞에서 보낸 첨부 ${sessionFiles.names.join(", ")}를 다시 붙였어요)`;
      parts.push(...sessionFiles.parts);
    }
    return parts;
  }

  async function requestAI(question, { files = [], regenerate = false, onText } = {}) {
    if (!aiService) throw new Error("AI 설정이 아직 완료되지 않았어요. Firebase 콘솔에서 AI Logic 설정을 확인해 주세요.");
    const historyQuery = fs.query(
      fs.collection(db, "assistantConversations", conversationOwner, "messages"),
      fs.orderBy("createdAt", "desc"),
      fs.limit(24)
    );
    const docs = (await fs.getDocs(historyQuery)).docs.reverse().map((d) => d.data());
    // 이번 질문(마지막 사용자 메시지)과 그 뒤는 빼고 앞 대화만 기억으로 넘겨요
    let cut = docs.length;
    for (let i = docs.length - 1; i >= 0; i--) { if (docs[i].role === "user") { cut = i; break; } }
    const history = normalizeHistory(docs.slice(0, cut));
    while (history.length && history[0].role !== "user") history.shift();
    const parts = await buildPrompt(question, files);
    const chain = prefs.deep ? DEEP_CHAIN : FAST_CHAIN;
    let lastError = null;
    for (const name of chain) {
      for (let level = toolLevelOf[name] || 0; level <= 2; level++) {
        let text = "";
        let raw = [];
        const calls = [];
        abort = new AbortController();
        // 인터넷이 중간에 멈추면 끝없이 기다리지 않게: 45초 동안 아무 조각도 안 오면 끊어요
        let lastChunk = Date.now(), stalled = false;
        const watchdog = setInterval(() => {
          if (Date.now() - lastChunk > 45000 && abort) { stalled = true; abort.abort(); }
        }, 3000);
        try {
          const chat = makeModel(name, level).startChat({ history });
          const res = await withTimeout(chat.sendMessageStream(parts, { signal: abort.signal }), prefs.deep ? 60000 : 35000);
          for await (const chunk of res.stream) {
            lastChunk = Date.now();
            const ps = (chunk.candidates && chunk.candidates[0] && chunk.candidates[0].content && chunk.candidates[0].content.parts) || [];
            raw = raw.concat(ps);
            ps.forEach((p) => { if (p.functionCall) calls.push(p.functionCall); });
            text = partsText(raw);
            if (onText) onText(text);
          }
          let meta = null;
          try {
            const final = await res.response;
            meta = final.candidates && final.candidates[0] && final.candidates[0].groundingMetadata;
          } catch (e) { /* 스트림에서 이미 다 받았어요 */ }
          toolLevelOf[name] = level;
          return { text: text.trim(), calls, model: name, ...readGrounding(meta) };
        } catch (error) {
          if (stalled) error = new Error("timeout 504 (응답 멈춤)");
          else if (abort && abort.signal.aborted) return { text: text.trim(), calls, aborted: true, sources: [], searchHtml: "" };
          lastError = error;
          if (text) return { text: text.trim() + "\n\n_(답변이 중간에 끊겼어요. '다시 답변'을 눌러 보세요)_", calls, sources: [], searchHtml: "" };
          if (isToolError(error) && level < 2) { console.warn(`ERICA AI: ${name} 도구 단계 ${level} 실패 → 줄여서 다시`, error); continue; }
          if (!isRetryableError(error)) throw error;
          console.warn("ERICA AI: " + name + " 응답 실패, 다음 모델로 시도합니다.", error);
          break;
        } finally { clearInterval(watchdog); abort = null; }
      }
    }
    console.error(lastError);
    throw new Error("지금 AI 사용자가 많아 답변하지 못했어요. 잠시 후 다시 질문해 주세요.");
  }
  function readGrounding(meta) {
    if (!meta) return { sources: [], searchHtml: "" };
    const seen = new Set();
    const sources = (meta.groundingChunks || [])
      .map((chunk) => chunk && chunk.web)
      .filter((web) => web && /^https:\/\//.test(web.uri || "") && !seen.has(web.uri) && seen.add(web.uri))
      .slice(0, 5)
      .map((web) => ({ title: String(web.title || "출처").slice(0, 120), uri: String(web.uri).slice(0, 1500) }));
    const searchHtml = String((meta.searchEntryPoint && meta.searchEntryPoint.renderedContent) || "").slice(0, 20000);
    return { sources, searchHtml };
  }

  async function ensureConversation(uid, question, requestHuman) {
    const ref = fs.doc(db, "assistantConversations", uid);
    const snap = await fs.getDoc(ref);
    const existing = snap.exists() ? snap.data() : {};
    const nextHumanMode = requestHuman || existing.humanMode === true;
    if (existing.lastVisitorAt && Date.now() - existing.lastVisitorAt.toMillis() < 2100) {
      throw new Error("질문을 너무 빠르게 보내고 있어요. 잠시 후 다시 시도해 주세요.");
    }
    const now = fs.serverTimestamp();
    await fs.setDoc(ref, {
      ownerUid: uid,
      status: nextHumanMode ? "waiting" : "ai",
      humanMode: nextHumanMode,
      lastVisitorAt: now,
      updatedAt: now,
      lastPreview: question.slice(0, 100),
      ...(snap.exists() ? {} : { createdAt: now })
    }, { merge: true });
    await fs.addDoc(fs.collection(db, "assistantConversations", uid, "messages"), {
      role: "user", text: question.slice(0, QUESTION_MAX + 300), createdAt: fs.serverTimestamp()
    });
    humanMode = nextHumanMode;
    return { ref, humanMode: nextHumanMode };
  }

  // 답변 받아서 보여 주고 저장 (새 질문·다시 답변 공통)
  async function answer(ownerUid, question, { files = [], regenerate = false, state } = {}) {
    live = { el: null, text: "" };
    live.el = bubble("assistant", "", null, "live");
    live.el.classList.add("live");
    live.el.querySelector(".ai-md").innerHTML = '<span class="ai-typing"><i></i><i></i><i></i></span>';
    scrollDown(true);
    let pendingRender = 0;
    const paint = () => {
      pendingRender = 0;
      if (!live) return;
      live.el.querySelector(".ai-md").innerHTML = X.renderMarkdown(live.text) + '<span class="ai-cursor"></span>';
      scrollDown();
    };
    setStatus(prefs.deep ? "🧠 꼼꼼하게 생각하고 있어요…" : files.length ? "📎 첨부를 읽고 있어요…" : "답변을 쓰고 있어요…");
    let ai;
    try {
      ai = await requestAI(question, {
        files, regenerate,
        onText: (t) => { live.text = t; if (!pendingRender) pendingRender = requestAnimationFrame(paint); },
      });
    } finally {
      if (pendingRender) cancelAnimationFrame(pendingRender);
    }
    const infos = (ai.calls || []).slice(0, 12).map((call) => ({ call, info: X.describe(call), done: false }));
    const handoff = ai.text.includes("[[HUMAN_HANDOFF]]");
    let text = ai.text.replace(/\[\[HUMAN_HANDOFF\]\]/g, "").trim();
    if (ai.aborted) text = (text || "") + "\n\n_(멈췄어요)_";
    if (!text && infos.length) text = "아래 내용을 확인하고 버튼을 눌러 주세요.";
    if (!text) text = "답변을 만들지 못했어요. 질문을 조금 바꿔서 다시 물어봐 주세요.";
    if (infos.length) text += "\n\n" + infos.map((x) => (x.info.error ? "⚠️ " + x.info.error : `${x.info.icon} ${x.info.title}${x.info.detail ? " (" + x.info.detail + ")" : ""}`)).join("\n");
    if (text.length > ANSWER_MAX) text = text.slice(0, ANSWER_MAX - 40) + "\n\n_(너무 길어서 여기까지만 저장했어요)_";
    const messagesRef = fs.collection(db, "assistantConversations", ownerUid, "messages");
    const base = { role: "assistant", text, handoff, createdAt: fs.serverTimestamp() };
    const grounding = {};
    if (ai.sources && ai.sources.length) grounding.sources = ai.sources;
    if (ai.searchHtml) grounding.searchHtml = ai.searchHtml;
    // 저장 문서 id를 미리 정해서, 확인 카드를 그 답변 아래에 붙여요
    const ref = fs.doc(messagesRef);
    if (infos.length) actionsFor.set(ref.id, infos);
    live = null;
    try {
      await fs.setDoc(ref, { ...base, ...grounding });
    } catch (error) {
      if (!/permission/i.test(String(error && (error.code || error.message)))) throw error;
      // 아직 예전 Firestore 규칙(답변 2000자)이라면 줄여서라도 저장
      console.warn("ERICA AI: 긴 답변 저장 권한이 없어 2000자로 줄여 저장합니다. firestore.rules를 다시 게시해 주세요.", error);
      await fs.setDoc(ref, { ...base, text: text.slice(0, 1990) });
    }
    if (state) {
      await fs.setDoc(state.ref, {
        status: state.humanMode ? "waiting" : "ai",
        humanMode: state.humanMode,
        updatedAt: fs.serverTimestamp(),
        lastPreview: text.slice(0, 100)
      }, { merge: true });
    }
    setStatus(ai.aborted ? "멈췄어요." : (state && state.humanMode) ? "AI가 먼저 답했어요 · 관리자에게도 전달되어 추가 답변이 올 수 있어요."
      : handoff ? "더 정확한 안내가 필요하면 '🙋 관리자 문의'를 눌러 주세요."
      : infos.length ? "버튼을 눌러야 실제로 실행돼요."
      : "AI가 답변했어요 · 중요한 내용은 한 번 더 확인해 주세요.");
  }

  async function sendQuestion(value, requestHuman = false) {
    const question = String(value || "").trim();
    const files = pending.slice();
    if (sending || (!question && !files.length)) return;
    if (!auth || !auth.currentUser) {
      setStatus("아직 채팅에 연결되지 않았어요. 잠시 후 다시 시도해 주세요.");
      return;
    }
    const q = question || "첨부한 내용을 보고 설명해 줘";
    setSending(true);
    pending = [];
    renderAttach();
    try {
      const uid = auth.currentUser.uid;
      if (!conversationOwner || isAdmin) {
        if (isAdmin && !selectedOwner) throw new Error("관리자 문의함에서 방문자 대화를 먼저 선택해 주세요.");
        if (!isAdmin) { conversationOwner = uid; listenConversation(uid); }
      }
      const ownerUid = isAdmin ? selectedOwner : conversationOwner;
      const stored = q + (files.length ? "\n📎 " + files.map((f) => f.name).join(", ") : "");
      const state = await ensureConversation(ownerUid, stored, requestHuman);
      await answer(ownerUid, q, { files, state });
    } catch (error) {
      // '너무 빨리 보냄'처럼 사용자에게 안내만 하면 되는 건 오류로 남기지 않아요
      (/너무 빠르게|먼저 선택/.test(String(error && error.message)) ? console.warn : console.error)("ERICA assistant send", error);
      if (files.length && !pending.length) { pending = files; renderAttach(); }   // 실패하면 첨부는 다시 돌려놔요
      live = null;
      rerender();
      const message = String((error && error.message) || "");
      setStatus(/^AI:|firebase|fetch|googleapis|\[|{/i.test(message)
        ? "AI 답변을 받지 못했어요. 잠시 후 다시 질문해 주세요."
        : (message || "전송하지 못했어요. 잠시 후 다시 시도해 주세요."));
    } finally {
      setSending(false);
      input.focus();
    }
  }
  async function regenerate() {
    if (sending || isAdmin || !conversationOwner) return;
    const lastUser = [...lastDocs].reverse().find((d) => d.role === "user");
    if (!lastUser) return;
    const q = String(lastUser.text || "").replace(/\n📎 .*$/s, "");
    setSending(true);
    try {
      await answer(conversationOwner, q, { regenerate: true });
    } catch (error) {
      console.error(error);
      live = null;
      rerender();
      setStatus("다시 답변하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally { setSending(false); }
  }

  function appendAdminControls() {
    if (!isAdmin || !selectedOwner) return;
    const old = adminArea.querySelector(".ai-admin-reply");
    if (old) old.remove();
    const controls = document.createElement("div");
    controls.className = "ai-admin-reply";
    const field = document.createElement("input");
    field.placeholder = "방문자에게 답변하기";
    field.maxLength = 2000;
    const replyButton = document.createElement("button");
    replyButton.type = "button";
    replyButton.dataset.sendAdmin = "1";
    replyButton.textContent = "답변";
    const aiButton = document.createElement("button");
    aiButton.type = "button";
    aiButton.dataset.aiMode = "1";
    aiButton.textContent = "AI로 전환";
    controls.append(field, replyButton, aiButton);
    adminArea.append(controls);
  }
  function renderQueue(snap) {
    adminArea.innerHTML = "";
    const docs = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    if (!docs.length) {
      const empty = document.createElement("div");
      empty.textContent = "아직 접수된 문의가 없어요.";
      adminArea.append(empty);
      return;
    }
    docs.forEach((item) => {
      const button = document.createElement("button");
      button.className = item.id === selectedOwner ? "selected" : "";
      const label = item.status === "waiting" ? "🔔 상담 대기" : item.status === "open" ? "🧑 관리자 상담" : "🤖 AI 대화";
      button.textContent = label + " · " + (item.lastPreview || "새 대화").slice(0, 58);
      button.addEventListener("click", () => {
        selectedOwner = item.id;
        listenConversation(item.id);
        humanMode = item.humanMode === true;
        setStatus("방문자 대화를 확인하고 있어요.");
        adminArea.querySelectorAll("button").forEach((element) => element.classList.remove("selected"));
        button.classList.add("selected");
        appendAdminControls();
      });
      adminArea.append(button);
    });
    appendAdminControls();
  }
  function startAdminQueue() {
    if (stopQueue) stopQueue();
    const q = fs.query(
      fs.collection(db, "assistantConversations"),
      fs.orderBy("updatedAt", "desc"),
      fs.limit(50)
    );
    stopQueue = fs.onSnapshot(q, renderQueue, (error) => {
      console.error("ERICA assistant admin queue", error);
      setStatus("문의함을 불러오지 못했어요. 관리자 권한과 Firestore 규칙을 확인해 주세요.");
    });
    adminArea.classList.add("show");
  }

  launcher.addEventListener("click", () => {
    panel.classList.toggle("open");
    if (panel.classList.contains("open")) input.focus();
  });
  $("[data-close]").addEventListener("click", () => panel.classList.remove("open"));
  send.addEventListener("click", (event) => {
    if (sending) { event.preventDefault(); if (abort) abort.abort(); setStatus("멈추는 중…"); }
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (sending) return;
    const value = input.value;
    if (!value.trim() && !pending.length) return;
    if (!auth || !auth.currentUser) {
      // 로그인이 안 된 상태에서는 입력한 질문을 지우지 않고 이유를 알려 줌
      setStatus("아직 채팅에 연결되지 않았어요. Firebase 익명 로그인이 켜져 있는지 확인해 주세요.");
      return;
    }
    input.value = "";
    autoGrow();
    await sendQuestion(value);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  $("[data-human]").addEventListener("click", () => sendQuestion("관리자 상담을 요청합니다.", true));
  // 새 익명 계정으로 다시 로그인해 빈 대화에서 AI와 시작 (이전 대화는 관리자 문의함에 남음)
  $("[data-new-chat]").addEventListener("click", async () => {
    if (!auth || !auth.currentUser || sending) return;
    if (!auth.currentUser.isAnonymous) {
      setStatus("구글로 로그인한 상태에서는 새 대화를 만들 수 없어요.");
      return;
    }
    try {
      if (stopMessages) { stopMessages(); stopMessages = null; }
      conversationOwner = null;
      humanMode = false;
      lastDocs = [];
      sessionFiles = null;
      actionsFor.clear();
      showWelcome();
      setStatus("새 대화를 준비하고 있어요…");
      await authSdk.signOut(auth); // onAuthStateChanged에서 새 익명 계정으로 자동 로그인
    } catch (error) {
      console.error(error);
      setStatus("새 대화를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  });
  $("[data-admin-login]").addEventListener("click", async () => {
    // Firebase를 아직 못 불러왔으면(인터넷 끊김·학교 와이파이 차단 등) 오류 대신 안내만
    if (!auth || !authSdk) {
      setStatus("아직 서버에 연결되지 않았어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
      return;
    }
    try {
      const provider = new authSdk.GoogleAuthProvider();
      await authSdk.signInWithPopup(auth, provider);
      const adminDoc = await fs.getDoc(fs.doc(db, "admins", auth.currentUser.uid));
      isAdmin = adminDoc.exists();
      if (!isAdmin) {
        setStatus("이 Google 계정은 관리자로 등록되어 있지 않아요.");
        return;
      }
      $("[data-admin-queue]").hidden = false;
      setStatus("관리자로 로그인했어요. 문의함을 열어 확인해 주세요.");
    } catch (error) {
      console.error(error);
      setStatus("관리자 로그인을 완료하지 못했어요. Google 로그인 설정을 확인해 주세요.");
    }
  });
  $("[data-admin-queue]").addEventListener("click", () => {
    if (!isAdmin) return;
    if (!adminArea.classList.contains("show")) startAdminQueue();
    else adminArea.classList.remove("show");
  });
  adminArea.addEventListener("click", async (event) => {
    const target = event.target;
    if (target.matches("[data-send-admin]")) {
      const field = adminArea.querySelector("input");
      if (!selectedOwner || !field || !field.value.trim()) return;
      try {
        await fs.addDoc(fs.collection(db, "assistantConversations", selectedOwner, "messages"), {
          role: "admin", text: field.value.trim(), adminUid: auth.currentUser.uid,
          createdAt: fs.serverTimestamp()
        });
        await fs.updateDoc(fs.doc(db, "assistantConversations", selectedOwner), {
          status: "open", humanMode: true, updatedAt: fs.serverTimestamp(),
          lastPreview: field.value.trim().slice(0, 100)
        });
        field.value = "";
        setStatus("답변을 전송했어요.");
      } catch (error) {
        console.error(error);
        setStatus("답변을 보내지 못했어요. 관리자 권한을 확인해 주세요.");
      }
    }
    if (target.matches("[data-ai-mode]") && selectedOwner) {
      try {
        await fs.updateDoc(fs.doc(db, "assistantConversations", selectedOwner), {
          status: "ai", humanMode: false, updatedAt: fs.serverTimestamp()
        });
        setStatus("AI 자동 답변으로 전환했어요.");
      } catch (error) {
        console.error(error);
        setStatus("AI 모드로 전환하지 못했어요.");
      }
    }
  });

  try {
    const [appSdk, authModule, firestoreModule, aiModule, appCheckModule] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-firestore.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-ai.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-app-check.js`)
    ]);
    authSdk = authModule;
    fs = firestoreModule;
    const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(window.FIREBASE_CONFIG);
    auth = authSdk.getAuth(app);
    db = fs.getFirestore(app);

    // App Check: Fraud Defense(구 reCAPTCHA Enterprise) 사이트 키가 있을 때만 켭니다.
    // reCAPTCHA 클래식(v3) 키는 지원 중단되어 쓰지 않습니다.
    const appCheckSiteKey = (window.ERICA_APPCHECK_SITE_KEY || "").trim();
    if (appCheckSiteKey) {
      appCheckModule.initializeAppCheck(app, {
        provider: new appCheckModule.ReCaptchaEnterpriseProvider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true
      });
    }

    await loadKnowledge();
    aiSdk = aiModule;
    aiService = aiModule.getAI(app, { backend: new aiModule.GoogleAIBackend() });

    authSdk.onAuthStateChanged(auth, async (current) => {
      user = current;
      if (!current) {
        try { await authSdk.signInAnonymously(auth); }
        catch (error) {
          console.error(error);
          setStatus("Firebase 익명 로그인을 활성화해야 채팅을 이용할 수 있어요.");
        }
        return;
      }
      try {
        const adminDoc = await fs.getDoc(fs.doc(db, "admins", current.uid));
        isAdmin = adminDoc.exists();
      } catch (_) { isAdmin = false; }

      if (isAdmin) {
        $("[data-admin-queue]").hidden = false;
        $("[data-admin-login]").hidden = true;
        $("[data-human]").hidden = true;
        $("[data-new-chat]").hidden = true;
        form.hidden = true;
        setStatus("관리자로 로그인했어요. 문의함에서 방문자에게 답변할 수 있어요.");
      } else {
        if (stopQueue) { stopQueue(); stopQueue = null; }
        adminArea.classList.remove("show");
        selectedOwner = null;
        $("[data-admin-queue]").hidden = true;
        $("[data-admin-login]").hidden = false;
        $("[data-human]").hidden = false;
        $("[data-new-chat]").hidden = false;
        form.hidden = false;
        conversationOwner = current.uid;
        listenConversation(conversationOwner);
        if (aiService) setStatus("AI 비서가 준비됐어요. 무엇이든 물어보세요!");
      }
    });
  } catch (error) {
    console.error("ERICA LIFE AI assistant init failed", error);
    setStatus("AI 비서에 연결하지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
  }
})();
