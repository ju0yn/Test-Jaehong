// ERICA LIFE AI 비서: Firebase Auth + Callable Functions + Firestore 실시간 상담
(async function initEricaAssistant() {
  if (!window.FIREBASE_CONFIG || window.__ERICA_ASSISTANT_READY) return;
  window.__ERICA_ASSISTANT_READY = true;
  const SDK = "13.4.0";
  try {
    const [appSdk, authSdk, fs, fn] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-firestore.js`),
      import(`https://www.gstatic.com/firebasejs/${SDK}/firebase-functions.js`)
    ]);
    const app = appSdk.getApps().length ? appSdk.getApp() : appSdk.initializeApp(window.FIREBASE_CONFIG);
    const auth = authSdk.getAuth(app);
    const db = fs.getFirestore(app);
    const functions = fn.getFunctions(app, "asia-northeast3");
    const ask = fn.httpsCallable(functions, "askAssistant");
    const reply = fn.httpsCallable(functions, "adminReply");
    const setMode = fn.httpsCallable(functions, "setAssistantMode");

    const launcher = document.createElement("button");
    launcher.className = "ai-launcher"; launcher.type = "button";
    launcher.setAttribute("aria-label", "ERICA LIFE AI 비서 열기"); launcher.textContent = "🤖";
    const panel = document.createElement("section");
    panel.className = "ai-panel"; panel.setAttribute("aria-label", "ERICA LIFE AI 비서");
    panel.innerHTML = `
      <header class="ai-head"><div class="ai-mark">🦁</div><div class="ai-heading"><strong>ERICA LIFE 비서</strong><small>AI가 먼저 답하고, 필요하면 관리자가 도와드려요</small></div><button type="button" data-close aria-label="닫기">×</button></header>
      <div class="ai-messages" aria-live="polite"><div class="ai-bubble assistant"><span class="ai-role">ERICA AI</span>안녕하세요! ERICA LIFE 비서예요 😊\n사이트 이용이나 캠퍼스 생활에 관해 궁금한 점을 물어보세요.</div></div>
      <div class="ai-status">AI가 답변 중 · 모르는 내용은 관리자에게 연결해 드려요.</div>
      <div class="ai-tools"><button type="button" data-human>관리자에게 문의하기</button><button type="button" data-admin-login>관리자 로그인</button><button type="button" data-admin-queue hidden>관리자 문의함</button></div>
      <div class="ai-admin"></div>
      <form class="ai-compose"><textarea rows="1" maxlength="1200" placeholder="궁금한 내용을 입력하세요." aria-label="질문 입력"></textarea><button type="submit">전송</button></form>
      <div class="ai-privacy">대화 내용은 답변 및 상담 목적으로 저장됩니다. 개인정보·학번 등 민감한 정보는 입력하지 마세요.</div>`;
    document.body.append(launcher, panel);
    const $ = (s) => panel.querySelector(s);
    const messages = $(".ai-messages"), status = $(".ai-status"), form = $(".ai-compose");
    const input = form.querySelector("textarea"), send = form.querySelector("button");
    const adminArea = $(".ai-admin");
    let user = null, isAdmin = false, selectedOwner = null, stopMessages = null, stopQueue = null;
    let conversationOwner = null, sending = false;

    function bubble(role, text) {
      const el = document.createElement("div");
      el.className = "ai-bubble " + role;
      const label = document.createElement("span"); label.className = "ai-role";
      label.textContent = role === "user" ? "나" : role === "admin" ? "관리자" : "ERICA AI";
      const body = document.createElement("span"); body.textContent = text;
      el.append(label, body); messages.append(el); messages.scrollTop = messages.scrollHeight;
    }
    function listenConversation(ownerUid) {
      if (stopMessages) stopMessages();
      conversationOwner = ownerUid;
      const q = fs.query(fs.collection(db, "assistantConversations", ownerUid, "messages"), fs.orderBy("createdAt", "asc"));
      stopMessages = fs.onSnapshot(q, (snap) => {
        messages.innerHTML = "";
        if (!snap.size) bubble("assistant", "안녕하세요! ERICA LIFE 비서예요 😊\n궁금한 점을 편하게 물어보세요.");
        snap.docs.forEach((d) => {
          const x = d.data();
          if (["user", "assistant", "admin"].includes(x.role)) bubble(x.role, x.text || "");
        });
      }, (error) => { console.error(error); status.textContent = "대화 내용을 불러오지 못했어요."; });
    }
    function setStatus(text) { status.textContent = text; }
    async function ensureAnonymous() {
      if (!auth.currentUser) await authSdk.signInAnonymously(auth);
      return auth.currentUser;
    }
    async function sendQuestion(text, requestHuman = false) {
      if (sending || !text.trim()) return;
      sending = true; send.disabled = true; setStatus("답변을 준비하고 있어요…");
      try {
        const current = await ensureAnonymous();
        if (!conversationOwner) { conversationOwner = current.uid; listenConversation(conversationOwner); }
        const result = await ask({ ownerUid: conversationOwner, text: text.trim(), requestHuman });
        setStatus(result.data && result.data.handoff ? "관리자에게 전달했어요. 답변을 기다려 주세요." : "AI가 답변했어요 · 더 궁금한 점을 물어보세요.");
      } catch (error) {
        console.error(error);
        setStatus(error.message || "전송하지 못했어요. 잠시 후 다시 시도해 주세요.");
      } finally { sending = false; send.disabled = false; input.focus(); }
    }
    function renderQueue(snap) {
      adminArea.innerHTML = "";
      const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => {
        const av = a.updatedAt && a.updatedAt.toMillis ? a.updatedAt.toMillis() : 0;
        const bv = b.updatedAt && b.updatedAt.toMillis ? b.updatedAt.toMillis() : 0;
        return bv-av;
      });
      if (!docs.length) {
        const empty = document.createElement("div"); empty.textContent = "대기 중인 문의가 없어요."; adminArea.append(empty); return;
      }
      docs.forEach((item) => {
        const button = document.createElement("button");
        button.className = item.id === selectedOwner ? "selected" : "";
        const statusLabel = item.status === "waiting" ? "🔔 상담 대기" : item.status === "open" ? "🧑 관리자 상담" : "🤖 AI 대화";
        button.textContent = statusLabel + " · " + (item.lastPreview || "새 대화").slice(0,58);
        button.addEventListener("click", () => {
          selectedOwner = item.id; listenConversation(item.id);
          setStatus("관리자 상담 중 · 방문자에게 실시간으로 표시됩니다.");
          adminArea.querySelectorAll("button").forEach((b) => b.classList.remove("selected"));
          button.classList.add("selected");
          if (isAdmin) appendAdminControls();
        });
        adminArea.append(button);
      });
      if (selectedOwner && !docs.some((d) => d.id === selectedOwner)) selectedOwner = null;
    }
    function startAdminQueue() {
      if (stopQueue) stopQueue();
      const q = fs.query(fs.collection(db, "assistantConversations"), fs.orderBy("updatedAt", "desc"), fs.limit(50));
      stopQueue = fs.onSnapshot(q, renderQueue, (e) => { console.error(e); setStatus("관리자 문의함을 불러오지 못했어요."); });
      adminArea.classList.add("show");
    }

    launcher.addEventListener("click", () => { panel.classList.toggle("open"); if (panel.classList.contains("open")) input.focus(); });
    $("[data-close]").addEventListener("click", () => panel.classList.remove("open"));
    form.addEventListener("submit", async (event) => {
      event.preventDefault(); const text = input.value.trim(); if (!text) return;
      input.value = ""; await sendQuestion(text);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); form.requestSubmit(); }
    });
    $("[data-human]").addEventListener("click", async () => {
      const promptText = "관리자 상담을 요청합니다.";
      await sendQuestion(promptText, true);
    });
    $("[data-admin-login]").addEventListener("click", async () => {
      try {
        const provider = new authSdk.GoogleAuthProvider();
        await authSdk.signInWithPopup(auth, provider);
        if (!isAdmin) { setStatus("등록된 관리자가 아니에요. 방문자 모드로 계속 이용할 수 있어요."); return; }
        $("[data-admin-queue]").hidden = false;
        setStatus("관리자로 로그인했어요. 문의함을 열어 확인해 주세요.");
      } catch (e) { console.error(e); setStatus("관리자 로그인을 완료하지 못했어요."); }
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
        try { await reply({ ownerUid: selectedOwner, text: field.value.trim() }); field.value = ""; setStatus("답변을 전송했어요."); }
        catch (e) { console.error(e); setStatus("답변을 보내지 못했어요."); }
      }
      if (target.matches("[data-ai-mode]") && selectedOwner) {
        try { await setMode({ ownerUid: selectedOwner, humanMode: false }); setStatus("AI 자동 답변으로 전환했어요."); }
        catch (e) { console.error(e); setStatus("전환하지 못했어요."); }
      }
    });

    function appendAdminControls() {
      if (!isAdmin || !selectedOwner) return;
      const previous = adminArea.querySelector(".ai-admin-reply");
      if (previous) previous.remove();
      const controls = document.createElement("div"); controls.className = "ai-admin-reply";
      const field = document.createElement("input"); field.placeholder = "방문자에게 답변하기"; field.maxLength = 2000;
      const sendBtn = document.createElement("button"); sendBtn.type = "button"; sendBtn.dataset.sendAdmin = "1"; sendBtn.textContent = "답변";
      const modeBtn = document.createElement("button"); modeBtn.type = "button"; modeBtn.dataset.aiMode = "1"; modeBtn.textContent = "AI로 전환";
      controls.append(field, sendBtn, modeBtn); adminArea.append(controls);
    }
    const oldRenderQueue = renderQueue;
    renderQueue = function(snap) {
      oldRenderQueue(snap);
      appendAdminControls();
    };

    authSdk.onAuthStateChanged(auth, async (current) => {
      user = current; isAdmin = false;
      if (!current) {
        try { await authSdk.signInAnonymously(auth); } catch (e) { console.error(e); setStatus("채팅 연결을 위해 익명 로그인을 활성화해야 해요."); }
        return;
      }
      try {
        const adminDoc = await fs.getDoc(fs.doc(db, "admins", current.uid));
        isAdmin = adminDoc.exists();
      } catch (e) { isAdmin = false; }
      if (isAdmin) {
        $("[data-admin-queue]").hidden = false;
        setStatus("관리자로 로그인했어요. 문의함에서 방문자에게 답변할 수 있어요.");
        if (!selectedOwner && conversationOwner && conversationOwner !== current.uid) listenConversation(conversationOwner);
      } else {
        if (stopQueue) { stopQueue(); stopQueue = null; }
        adminArea.classList.remove("show");
        conversationOwner = current.uid;
        listenConversation(conversationOwner);
        $("[data-admin-queue]").hidden = true;
      }
    });
  } catch (error) {
    console.error("ERICA LIFE AI assistant init failed", error);
  }
})();
