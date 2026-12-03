// 모든 페이지 공통 기능

// 1) 맨 위로 버튼: 아래로 스크롤하면 나타나요
(function () {
  const btn = document.createElement("button");
  btn.className = "to-top";
  btn.setAttribute("aria-label", "맨 위로");
  btn.textContent = "↑";
  btn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });
  document.body.appendChild(btn);
  const toggle = () => btn.classList.toggle("show", window.scrollY > 400);
  window.addEventListener("scroll", toggle, { passive: true });
  toggle();
})();

// 2) 좁은 화면에서 옆으로 밀어 보는 메뉴: 지금 페이지 메뉴를 가운데로 + 숨은 메뉴가 있으면 가장자리를 흐리게
(function () {
  const ul = document.querySelector(".nav ul");
  if (!ul) return;
  const active = ul.querySelector("a.active");
  if (active && ul.scrollWidth > ul.clientWidth) {
    ul.scrollLeft = active.offsetLeft - ul.offsetLeft - (ul.clientWidth - active.offsetWidth) / 2;
  }
  const edges = () => {
    ul.classList.toggle("more-left", ul.scrollLeft > 4);
    ul.classList.toggle("more-right", ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 4);
  };
  ul.addEventListener("scroll", edges, { passive: true });
  window.addEventListener("resize", edges);
  edges();
})();

// 3) 푸터에 올해 연도 표시
document.querySelectorAll("footer").forEach((f) => {
  f.innerHTML = f.innerHTML.replace("©", `© ${new Date().getFullYear()}`);
});


// 4) ERICA LIFE AI 비서 (Firebase 설정을 먼저 불러온 뒤 공통 위젯 실행)
(function () {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "css/assistant.css?v=20261203a";
  document.head.appendChild(css);

  const config = document.createElement("script");
  config.src = "js/firebase-config.js?v=20261202c";
  config.onload = () => {
    // 도우미(마크다운·내 기록·사이트 기능) → 비서 순서로 불러와요
    const tools = document.createElement("script");
    tools.src = "js/assistant-tools.js?v=20261203c";
    tools.onload = () => {
      const assistant = document.createElement("script");
      assistant.src = "js/assistant.js?v=20261203d";
      document.body.appendChild(assistant);
    };
    document.body.appendChild(tools);
  };
  config.onerror = () => console.warn("ERICA LIFE AI: Firebase 설정을 불러오지 못했습니다.");
  document.body.appendChild(config);
})();
