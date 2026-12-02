const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue, Timestamp } = require("firebase-admin/firestore");

initializeApp();
const db = getFirestore();
const geminiApiKey = defineSecret("GEMINI_API_KEY");
const REGION = "asia-northeast3";
const MODEL = "gemini-3.7-flash";

function isAdmin(uid) {
  return db.doc("admins/" + uid).get().then((snap) => snap.exists);
}
function cleanText(value, max = 1200) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}
function requireAuth(request) {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError("unauthenticated", "로그인이 필요해요.");
  }
  return request.auth.uid;
}

exports.askAssistant = onCall({ region: REGION, secrets: [geminiApiKey], maxInstances: 5 }, async (request) => {
  const uid = requireAuth(request);
  const ownerUid = cleanText(request.data && request.data.ownerUid, 128);
  const question = cleanText(request.data && request.data.text, 1200);
  if (!ownerUid || !question) throw new HttpsError("invalid-argument", "질문을 입력해 주세요.");
  const admin = uid === ownerUid || await isAdmin(uid);
  if (!admin) throw new HttpsError("permission-denied", "이 대화에 접근할 수 없어요.");

  const conversationRef = db.doc("assistantConversations/" + ownerUid);
  const conversationSnap = await conversationRef.get();
  const requestHuman = request.data && request.data.requestHuman === true;
  const humanMode = requestHuman || (conversationSnap.exists && conversationSnap.get("humanMode") === true);
  const lastAt = conversationSnap.exists ? conversationSnap.get("lastVisitorAt") : null;
  if (lastAt && Date.now() - lastAt.toMillis() < 1800) {
    throw new HttpsError("resource-exhausted", "잠깐만 기다렸다가 다시 질문해 주세요.");
  }

  await conversationRef.set({
    ownerUid,
    status: humanMode ? "waiting" : "ai",
    humanMode,
    updatedAt: FieldValue.serverTimestamp(),
    lastVisitorAt: Timestamp.now(),
    lastPreview: question.slice(0, 100),
    createdAt: conversationSnap.exists ? conversationSnap.get("createdAt") || FieldValue.serverTimestamp() : FieldValue.serverTimestamp()
  }, { merge: true });

  const messagesRef = conversationRef.collection("messages");
  await messagesRef.add({
    role: "user", text: question, createdAt: FieldValue.serverTimestamp()
  });

  if (humanMode) {
    return { handoff: true, message: "관리자에게 전달했어요. 답변이 등록되면 이 채팅에서 확인할 수 있어요." };
  }

  const historySnap = await messagesRef.orderBy("createdAt", "desc").limit(12).get();
  const history = historySnap.docs.reverse()
    .filter((doc) => doc.get("role") === "user" || doc.get("role") === "assistant")
    .map((doc) => ({
      role: doc.get("role") === "assistant" ? "model" : "user",
      parts: [{ text: cleanText(doc.get("text"), 2000) }]
    }));

  const systemInstruction = `너는 한양대학교 ERICA 학생 생활 안내 사이트 'ERICA LIFE'의 AI 비서야.
한국어로 친절하고 간결하게 답해. 아래에 적힌 사이트 기능에 관해서는 구체적으로 안내해.
확인되지 않은 학사 일정, 등록금, 수강신청, 장학금, 학교 공식 정책, 실시간 영업정보는 절대 추측하지 마.
모르면 모른다고 말하고 관리자에게 연결을 제안해.
사용자가 사람 상담원/관리자를 요청하거나, 질문이 현재성·개인별 판단·민감한 행정사항을 필요로 하거나, 답을 확신할 수 없으면 답변 끝에 정확히 `[[HUMAN_HANDOFF]]`를 붙여.
AI가 공식 학교 직원인 것처럼 말하지 말고, ERICA LIFE는 학생 개인 프로젝트라는 점을 지켜.
사이트 기능:
- 공부 타이머: 과목별 공부 시간, 목표와 달성률, 최근 7일 그래프, 연속 공부, 뽀모도로, CSV 내보내기.
- 시간표: 요일/시간/학점/색상별 수업 입력, 겹침 표시, 현재 수업 강조, PNG 저장과 백업.
- 학점 계산기: 학기별/전공 평점, 성적 분포, 목표 평점 계산, 시간표 과목 불러오기.
- 맛집: 캠퍼스 주변 맛집 지도, 검색·정렬·필터·즐겨찾기·랜덤 추천. 영업 여부는 실시간 확인이 필요함.
- 커뮤니티: 8개 게시판, 구글 로그인 후 글/댓글/공감/스크랩, 익명/닉네임 기능.
- 미니게임: '에리카에서 살아남기' 인생 시뮬레이션, 42개 학과와 280개 이벤트, 자동 모드와 저장.
- 캠퍼스 소개: ERICA 소개, 학연산 클러스터, 연혁, 단과대학, 오시는 길.
개인 기록(공부·시간표·성적 등)은 사용자의 브라우저에 저장되며 AI가 접근할 수 없어. `;
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  let answer;
  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiApiKey.value() },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: history,
        generationConfig: { temperature: 0.45, maxOutputTokens: 700 }
      })
    });
    const payload = await response.json();
    if (!response.ok) {
      console.error("Gemini API error", response.status, payload && payload.error);
      throw new Error("AI service error");
    }
    answer = (payload.candidates && payload.candidates[0] && payload.candidates[0].content &&
      payload.candidates[0].content.parts || []).map((part) => part.text || "").join("").trim();
    if (!answer) throw new Error("Empty AI response");
  } catch (error) {
    console.error(error);
    throw new HttpsError("unavailable", "지금은 AI 답변을 받을 수 없어요. 잠시 후 다시 시도하거나 관리자에게 문의해 주세요.");
  }

  const handoff = answer.includes("[[HUMAN_HANDOFF]]");
  answer = answer.replace("[[HUMAN_HANDOFF]]", "").trim();
  await messagesRef.add({
    role: "assistant", text: answer, createdAt: FieldValue.serverTimestamp(), handoff
  });
  await conversationRef.set({
    status: handoff ? "waiting" : "ai",
    humanMode: handoff,
    updatedAt: FieldValue.serverTimestamp(),
    lastPreview: answer.slice(0, 100)
  }, { merge: true });
  return { handoff, message: answer };
});

exports.adminReply = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const uid = requireAuth(request);
  if (!(await isAdmin(uid))) throw new HttpsError("permission-denied", "관리자만 답변할 수 있어요.");
  const ownerUid = cleanText(request.data && request.data.ownerUid, 128);
  const message = cleanText(request.data && request.data.text, 2000);
  if (!ownerUid || !message) throw new HttpsError("invalid-argument", "답변 내용을 입력해 주세요.");
  const ref = db.doc("assistantConversations/" + ownerUid);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "대화를 찾을 수 없어요.");
  await ref.collection("messages").add({
    role: "admin", text: message, adminUid: uid, createdAt: FieldValue.serverTimestamp()
  });
  await ref.set({
    status: "open", humanMode: true, updatedAt: FieldValue.serverTimestamp(),
    lastPreview: message.slice(0, 100)
  }, { merge: true });
  return { success: true };
});

exports.setAssistantMode = onCall({ region: REGION, maxInstances: 5 }, async (request) => {
  const uid = requireAuth(request);
  if (!(await isAdmin(uid))) throw new HttpsError("permission-denied", "관리자만 변경할 수 있어요.");
  const ownerUid = cleanText(request.data && request.data.ownerUid, 128);
  const humanMode = request.data && request.data.humanMode === true;
  if (!ownerUid) throw new HttpsError("invalid-argument", "대화를 선택해 주세요.");
  const ref = db.doc("assistantConversations/" + ownerUid);
  if (!(await ref.get()).exists) throw new HttpsError("not-found", "대화를 찾을 수 없어요.");
  await ref.set({
    humanMode, status: humanMode ? "open" : "ai", updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });
  return { success: true };
});
