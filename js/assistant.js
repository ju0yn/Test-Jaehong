// ERICA LIFE AI 비서 — Firebase AI Logic 무료 등급 + Firestore 실시간 상담
(async function initEricaAssistant() {
  if (!window.FIREBASE_CONFIG || window.__ERICA_ASSISTANT_READY) return;
  window.__ERICA_ASSISTANT_READY = true;
  const SDK = "13.4.0";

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
      <div class="ai-heading"><strong>ERICA LIFE 비서</strong><small>AI가 먼저 답하고, 필요하면 관리자가 도와드려요</small></div>
      <button type="button" data-close aria-label="닫기">×</button>
    </header>
    <div class="ai-messages" aria-live="polite"><div class="ai-bubble assistant"><span class="ai-role">ERICA AI</span>안녕하세요! ERICA LIFE 비서예요 😊\n사이트 이용이나 캠퍼스 생활에 관해 궁금한 점을 물어보세요.</div></div>
    <div class="ai-status">채팅 연결을 준비하고 있어요…</div>
    <div class="ai-tools">
      <button type="button" data-human>관리자에게 문의하기</button>
      <button type="button" data-admin-login>관리자 로그인</button>
      <button type="button" data-admin-queue hidden>관리자 문의함</button>
    </div>
    <div class="ai-admin"></div>
    <form class="ai-compose"><textarea rows="1" maxlength="1200" placeholder="궁금한 내용을 입력하세요." aria-label="질문 입력"></textarea><button type="submit">전송</button></form>
    <div class="ai-privacy">대화 내용은 답변 및 상담 목적으로 저장됩니다. 개인정보·학번 등 민감한 정보는 입력하지 마세요.</div>`;
  document.body.append(launcher, panel);

  const $ = (selector) => panel.querySelector(selector);
  const messages = $(".ai-messages");
  const status = $(".ai-status");
  const form = $(".ai-compose");
  const input = form.querySelector("textarea");
  const send = form.querySelector("button");
  const adminArea = $(".ai-admin");
  let auth, db, fs, authSdk, aiModel;
  let user = null, isAdmin = false, selectedOwner = null;
  let conversationOwner = null, stopMessages = null, stopQueue = null;
  let sending = false, humanMode = false;

  function setStatus(message) { status.textContent = message; }
  function bubble(role, value) {
    const el = document.createElement("div");
    el.className = "ai-bubble " + role;
    const label = document.createElement("span");
    label.className = "ai-role";
    label.textContent = role === "user" ? "나" : role === "admin" ? "관리자" : "ERICA AI";
    const body = document.createElement("span");
    body.textContent = value;
    el.append(label, body);
    messages.append(el);
    messages.scrollTop = messages.scrollHeight;
  }
  function showWelcome() {
    messages.innerHTML = "";
    bubble("assistant", "안녕하세요! ERICA LIFE 비서예요 😊\n궁금한 점을 편하게 물어보세요.");
  }
  function listenConversation(ownerUid) {
    if (stopMessages) stopMessages();
    conversationOwner = ownerUid;
    const q = fs.query(
      fs.collection(db, "assistantConversations", ownerUid, "messages"),
      fs.orderBy("createdAt", "asc")
    );
    stopMessages = fs.onSnapshot(q, (snap) => {
      messages.innerHTML = "";
      if (!snap.size) showWelcome();
      snap.docs.forEach((doc) => {
        const item = doc.data();
        if (["user", "assistant", "admin"].includes(item.role)) bubble(item.role, item.text || "");
      });
    }, (error) => {
      console.error("ERICA assistant conversation listener", error);
      setStatus("대화 내용을 불러오지 못했어요. 로그인 상태와 Firestore 규칙을 확인해 주세요.");
    });
  }
  function getSystemPrompt() {
    return `너는 한양대학교 ERICA 학생 생활 안내 사이트 'ERICA LIFE'의 AI 비서야.
항상 자연스럽고 친절한 한국어로 간결하게 답해.
확인되지 않은 학사 일정, 등록금, 수강신청, 장학금, 학교 공식 정책, 실시간 영업정보는 추측하지 말고 모른다고 밝혀.
사용자가 관리자/사람 상담을 요청하거나, 개인별 행정 판단 또는 최신 공식 정보가 필요하거나 답을 확신할 수 없으면 답변 끝에 정확히 [[HUMAN_HANDOFF]]를 붙여.
너는 학교 공식 직원이 아니며 ERICA LIFE는 학생 개인 프로젝트야.
사이트 기능 안내:
- 공부 타이머: 과목별 공부 시간, 목표·달성률, 최근 7일 그래프, 연속 공부, 뽀모도로, CSV 내보내기.
- 시간표: 요일/시간/학점/색상별 수업, 겹침 표시, 현재 수업 강조, PNG 저장과 백업.
- 학점 계산기: 학기별/전공 평점, 성적 분포, 목표 평점 계산, 시간표 과목 불러오기.
- 맛집: 캠퍼스 주변 맛집 지도, 검색·정렬·필터·즐겨찾기·랜덤 추천. 영업 여부는 실시간 확인이 필요해.
- 커뮤니티: 8개 게시판, 구글 로그인 후 글/댓글/공감/스크랩, 익명/닉네임 기능.
- 미니게임: '에리카에서 살아남기' 인생 시뮬레이션, 42개 학과와 280개 이벤트.
- 캠퍼스 소개: ERICA 소개, 학연산 클러스터, 연혁, 단과대학, 오시는 길.
공부·시간표·성적 등 개인 기록은 방문자의 브라우저에 저장되며 AI가 볼 수 없어.`;
  }
  function normalizeHistory(docs) {
    const result = [];
    docs.forEach((doc) => {
      const item = doc.data();
      if (!["user", "assistant", "admin"].includes(item.role)) return;
      const role = item.role === "user" ? "user" : "model";
      const previous = result[result.length - 1];
      if (previous && previous.role === role) previous.parts[0].text += "\n" + (item.text || "");
      else result.push({ role, parts: [{ text: (item.text || "").slice(0, 2000) }] });
    });
    while (result.length && result[0].role !== "user") result.shift();
    return result.slice(-12);
  }
  async function requestAI(question) {
    if (!aiModel) {
      throw new Error("AI 설정이 아직 완료되지 않았어요. Firebase 콘솔에서 AI Logic과 App Check를 설정해야 해요.");
    }
    const historyQuery = fs.query(
      fs.collection(db, "assistantConversations", conversationOwner, "messages"),
      fs.orderBy("createdAt", "desc"),
      fs.limit(13)
    );
    const snap = await fs.getDocs(historyQuery);
    const docs = snap.docs.reverse();
    if (docs.length) docs.pop(); // 방금 저장한 현재 질문은 sendMessage로 전달
    const history = normalizeHistory(docs);
    const chat = aiModel.startChat({ history });
    const result = await chat.sendMessage(question);
    return result.response.text().trim();
  }
  async function ensureConversation(uid, question, requestHuman) {
    const ref = fs.doc(db, "assistantConversations", uid);
    const snap = await fs.getDoc(ref);
    const existing = snap.exists() ? snap.data() : {};
    const nextHumanMode = requestHuman || existing.humanMode === true;
    if (existing.lastVisitorAt && Date.now() - existing.lastVisitorAt.toMillis() < 1800) {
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
      role: "user", text: question, createdAt: fs.serverTimestamp()
    });
    humanMode = nextHumanMode;
    return { ref, humanMode: nextHumanMode };
  }
  async function sendQuestion(value, requestHuman = false) {
    const question = value.trim();
    if (sending || !question || !auth || !auth.currentUser) return;
    sending = true;
    send.disabled = true;
    setStatus("답변을 준비하고 있어요…");
    try {
      const uid = auth.currentUser.uid;
      if (!conversationOwner || isAdmin) {
        if (isAdmin && !selectedOwner) throw new Error("관리자 문의함에서 방문자 대화를 먼저 선택해 주세요.");
        if (!isAdmin) { conversationOwner = uid; listenConversation(uid); }
      }
      const ownerUid = isAdmin ? selectedOwner : conversationOwner;
      const state = await ensureConversation(ownerUid, question, requestHuman);
      if (state.humanMode) {
        setStatus("관리자에게 전달했어요. 답변이 등록되면 이 채팅에서 확인할 수 있어요.");
        return;
      }
      const answerRaw = await requestAI(question);
      const handoff = answerRaw.includes("[[HUMAN_HANDOFF]]");
      const answer = answerRaw.replace("[[HUMAN_HANDOFF]]", "").trim() || "관리자에게 확인을 요청했어요.";
      await fs.addDoc(fs.collection(db, "assistantConversations", ownerUid, "messages"), {
        role: "assistant", text: answer, handoff, createdAt: fs.serverTimestamp()
      });
      await fs.setDoc(state.ref, {
        status: handoff ? "waiting" : "ai",
        humanMode: handoff,
        updatedAt: fs.serverTimestamp(),
        lastPreview: answer.slice(0, 100)
      }, { merge: true });
      humanMode = handoff;
      setStatus(handoff ? "정확한 안내를 위해 관리자에게 전달했어요." : "AI가 답변했어요 · 더 궁금한 점을 물어보세요.");
    } catch (error) {
      console.error("ERICA assistant send", error);
      setStatus(error.message || "전송하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      sending = false;
      send.disabled = false;
      input.focus();
    }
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
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const value = input.value;
    if (!value.trim()) return;
    input.value = "";
    await sendQuestion(value);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  $("[data-human]").addEventListener("click", () => sendQuestion("관리자 상담을 요청합니다.", true));
  $("[data-admin-login]").addEventListener("click", async () => {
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

    const appCheckSiteKey = (window.ERICA_APPCHECK_SITE_KEY || "").trim();
    if (appCheckSiteKey) {
      appCheckModule.initializeAppCheck(app, {
        provider: new appCheckModule.ReCaptchaV3Provider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true
      });
    }

    if (appCheckSiteKey) {
      const ai = aiModule.getAI(app, { backend: new aiModule.GoogleAIBackend() });
      aiModel = aiModule.getGenerativeModel(ai, {
        model: "gemini-3.6-flash",
        systemInstruction: getSystemPrompt(),
        generationConfig: { temperature: 0.45, maxOutputTokens: 700 }
      });
    } else {
      setStatus("AI 사용을 위해 Firebase App Check reCAPTCHA 키 설정이 필요해요.");
    }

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
        form.hidden = true;
        setStatus("관리자로 로그인했어요. 문의함에서 방문자에게 답변할 수 있어요.");
      } else {
        if (stopQueue) { stopQueue(); stopQueue = null; }
        adminArea.classList.remove("show");
        selectedOwner = null;
        $("[data-admin-queue]").hidden = true;
        $("[data-admin-login]").hidden = false;
        $("[data-human]").hidden = false;
        form.hidden = false;
        conversationOwner = current.uid;
        listenConversation(conversationOwner);
        if (aiModel) setStatus("AI 비서가 준비됐어요. 무엇이든 물어보세요!");
      }
    });
  } catch (error) {
    console.error("ERICA LIFE AI assistant init failed", error);
    setStatus("채팅 초기화에 실패했어요. Firebase 설정을 확인해 주세요.");
  }
})();
