// 에리카에서 살아남기 — 게임 엔진 + 화면
// 흐름: 운명 뽑기 → 학과 선택 → (매년) 이벤트 선택 → 1년 경과(수입·지출·건강·사망 판정) → … → 엔딩
// 운으로 갈린 결과의 확률을 모두 곱해서 마지막에 "당신의 인생은 N분의 1"을 보여줘요.

let S = null; // 현재 인생 상태

// ---------------- 공통 도구 ----------------
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function clampP(x) { return clamp(x, 0.02, 0.95); }

function weightedPick(list, w) {
  const total = list.reduce((a, x) => a + w(x), 0);
  let r = Math.random() * total;
  for (const x of list) { r -= w(x); if (r <= 0) return x; }
  return list[list.length - 1];
}

// 받침에 따라 조사 고르기: j("지우", "과", "와") → "지우와"
function j(word, withBatchim, without) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const has = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (has ? withBatchim : without);
}

// 만원 단위 → "3억 2,000만원"
function won(m) {
  const neg = m < 0;
  m = Math.abs(Math.round(m));
  const eok = Math.floor(m / 10000), man = m % 10000;
  const s = eok ? `${eok.toLocaleString()}억${man ? ` ${man.toLocaleString()}만` : ""}` : `${man.toLocaleString()}만`;
  return (neg ? "-" : "") + s + "원";
}

// 큰 수를 한국식으로: 1.2억, 3.4조, 5경 …
function koreanNumber(n) {
  if (!isFinite(n)) return "무한";
  const units = [["해", 1e20], ["경", 1e16], ["조", 1e12], ["억", 1e8], ["만", 1e4]];
  if (n >= 1e24) return `10^${Math.floor(Math.log10(n))}`;
  for (const [u, v] of units) if (n >= v) return `${(n / v).toFixed(n / v >= 100 ? 0 : 1)}${u}`;
  return Math.round(n).toLocaleString();
}

const netWorth = () => S.money + (S.house ? S.house.value : 0);
const kidsUnder = (age) => S.children.filter((c) => S.age - c.born < age).length;

// ---------------- 인생 만들기 ----------------
function rollLife() {
  const gender = Math.random() < 0.5 ? "남" : "여";
  const fam = weightedPick(FAMILIES, (f) => f.p);
  const ent = weightedPick(ENROLL_AGES, (a) => a.w);
  S = {
    name: "에리카인", gender, family: fam, enrollAge: ent.age, age: ent.age,
    health: rnd(55, 90), happy: rnd(50, 80), smart: rnd(30, 80), looks: rnd(30, 80), social: rnd(30, 70),
    money: fam.money, gpa: 3.0, spec: 0,
    phase: "start", dept: null, univYear: 0, degree: "고졸",
    military: gender === "남" ? "todo" : "none", milYears: 0, afterMil: null,
    gradType: null, gradYears: 0,
    job: null, startup: null, jobs: [], pension: 0,
    partner: null, married: false, spouseIncome: 0, divorces: 0, weddingCost: 0, dink: false,
    children: [], grandkids: 0, house: null,
    prob: 0.5 * fam.p * (ent.w / 100),
    slot: 0, turn: 0, seen: {}, count: {}, lastTurn: {}, log: [], badges: new Set(), dead: false, cause: null,
    f: {}, friend: null, quietSeen: [], // f: 이어지는 이야기의 진행 상황, friend: 새터에서 만나는 단짝 동기
  };
  // 늦게 입학한 남학생은 이미 군대를 다녀왔을 수 있어요
  if (gender === "남" && ent.age >= 23) {
    const served = Math.random() < 0.6;
    S.prob *= served ? 0.6 : 0.4;
    if (served) { S.military = "done"; S.badges.add("🎖️ 군필"); }
  }
  return S;
}

function beginLife(deptIndex) {
  S.dept = DEPTS[deptIndex];
  S.prob *= 1 / DEPTS.length;
  apply(S.dept.bonus);
  S.phase = "univ";
  // 대학 생활을 함께할 단짝 동기 (내 이름과 다른 이름으로)
  S.friend = pick(NAMES.filter((n) => n !== S.name));
  S.f.dream = pick(FRIEND_DREAMS);
  log(`${S.enrollAge}살, ${j(S.name, "이", "가")} 한양대 ERICA ${S.dept.name}에 입학했다. 🎓`);
}

// 이벤트의 제목·본문·선택지는 글자, 함수(S를 받아 글자), 배열(나올 때마다 다른 문장) 중 하나예요
function val(x, ev) {
  if (typeof x === "function") return x(S);
  if (Array.isArray(x)) return x[((ev && S.count[ev.id]) || 0) % x.length];
  return x;
}

function apply(fx) {
  if (!fx) return;
  for (const [k, v] of Object.entries(fx)) S[k] = (S[k] || 0) + v;
  ["health", "happy", "smart", "looks", "social"].forEach((k) => (S[k] = clamp(Math.round(S[k]), 0, 100)));
  S.spec = clamp(Math.round(S.spec), 0, 200);
  S.gpa = clamp(Math.round(S.gpa * 100) / 100, 0, 4.5);
}

function log(text, important = false) {
  S.log.push({ age: S.age, text, important });
}

// ---------------- 상태를 바꾸는 사건들 (이벤트 데이터에서 호출) ----------------
// 새 연인 만들기: 내 이름, 이번 인생에서 만났던 사람, 최근 인생들에서 만난 이름은 피해요
const RECENT_NAMES_KEY = "erica-game-recent-names";
function setPartner(S) {
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(RECENT_NAMES_KEY) || "[]"); } catch (e) { /* 저장소를 못 쓰는 환경 */ }
  S.metNames = S.metNames || [];
  const avoid = new Set([S.name, ...S.metNames, ...recent]);
  const pool = NAMES.filter((n) => !avoid.has(n));
  const name = pick(pool.length ? pool : NAMES);
  S.partner = { name, years: 0 };
  S.metNames.push(name);
  try { localStorage.setItem(RECENT_NAMES_KEY, JSON.stringify([name, ...recent.filter((n) => n !== name)].slice(0, 20))); } catch (e) { /* 무시 */ }
}
function breakUp(S) { S.partner = null; }
function marry(S) {
  S.married = true;
  S.marriedAt = S.age;
  S.spouseIncome = pick([0, 2500, 3500, 5000]);
  S.weddingCost = { gold: 0, silver: 1500, normal: 3000, dirt: 3000 }[S.family.key];
  S.money -= S.weddingCost;
  S.badges.add("💍 결혼");
}
function divorce(S) {
  S.lastGain = Math.round(Math.max(0, netWorth()) / 2);
  S.money -= S.lastGain;
  S.married = false; S.partner = null; S.spouseIncome = 0; S.divorces++;
  S.badges.add("💔 돌싱");
}
function addChild(S) {
  const twins = Math.random() < 0.02;
  S.prob *= twins ? 0.02 : 0.98;
  const n = twins ? 2 : 1;
  const born = [];
  for (let i = 0; i < n; i++) {
    const gender = Math.random() < 0.5 ? "아들" : "딸";
    S.prob *= 0.5;
    S.children.push({ gender, born: S.age, uni: false, married: false });
    born.push(gender);
  }
  S.lastBirthMsg = twins ? `쌍둥이(${born.join("·")})가 태어났다!! 👶👶` : `${born[0]}이 태어났다! 👶`;
  if (S.children.length >= 3) S.badges.add("👨‍👩‍👧‍👦 다둥이 부모");
}
function kidUni(S, erica) {
  const c = S.children.find((k) => S.age - k.born >= 19 && S.age - k.born <= 20 && !k.uni);
  c.uni = true; S.lastKid = c;
  if (erica) S.badges.add("🦁 2대째 에리카");
}
function kidMarry(S) {
  const c = S.children.find((k) => S.age - k.born >= 27 && !k.married);
  c.married = true; S.lastKid = c;
}
function inherit(S) {
  const amt = Math.round(S.family.inherit * (0.7 + Math.random() * 0.6));
  S.money += amt;
  S.inheritMsg = amt > 0 ? `부모님께 ${won(amt)}을 물려받았다. 감사한 마음뿐이다.` : "물려받은 건 따뜻한 추억뿐이다.";
}
function die(S, cause) { S.dead = true; S.cause = cause; }

// ---------------- 직업 ----------------
const CORP_RANKS = ["사원", "대리", "과장", "차장", "부장", "임원"];
const JOB_TYPES = {
  big:      { label: "대기업",      salary: 5200, ranks: CORP_RANKS, retire: 60, promoEvery: 4 },
  mid:      { label: "중견기업",    salary: 3800, ranks: CORP_RANKS, retire: 60, promoEvery: 4 },
  small:    { label: "중소기업",    salary: 3000, ranks: CORP_RANKS, retire: 60, promoEvery: 3 },
  public:   { label: "공무원",      salary: 3200, ranks: ["9급", "8급", "7급", "6급", "5급", "4급"], retire: 60, promoEvery: 4, pension: 2600 },
  research: { label: "국책연구소",  salary: 5000, ranks: ["연구원", "선임연구원", "책임연구원", "수석연구원"], retire: 61, promoEvery: 5 },
  prof:     { label: "대학",        salary: 7000, ranks: ["조교수", "부교수", "정교수"], retire: 65, promoEvery: 6, pension: 3000 },
  pharm:    { label: "약국",        salary: 5500, ranks: ["근무약사", "관리약사", "약국장"], retire: 70, promoEvery: 6 },
};

function makeJob(type) {
  const T = JOB_TYPES[type];
  const d = S.dept;
  const degMul = S.degree === "박사" ? 1.3 : S.degree === "석사" ? 1.12 : 1;
  let title, org = "";
  if (type === "public") title = "공무원";
  else if (type === "prof") {
    const home = Math.random() < 0.3; // 30% 확률로 모교 교수
    S.prob *= home ? 0.3 : 0.7;
    org = home ? "한양대 ERICA" : "대학";
    title = `${org} 교수`;
  } else if (type === "research") { org = "국책연구소"; title = "국책연구소 연구원"; }
  else if (type === "pharm") title = "약사";
  else title = d.titles?.[type] || `${T.label} ${d.role}`;
  return { type, title, org, salary: Math.round(T.salary * degMul), ranks: T.ranks, rank: 0, years: 0, sincePromo: 0,
           retireAge: T.retire, promoEvery: T.promoEvery, pension: T.pension || 1500 };
}

// 화면에 보여줄 직함: "대기업 개발자 과장", "7급 공무원", "한양대 ERICA 정교수", "관리약사"
function jobName(job) {
  const rank = job.ranks[job.rank];
  if (job.type === "public") return `${rank} 공무원`;
  if (job.type === "pharm") return rank;
  if (job.org) return `${job.org} ${rank}`;
  return `${job.title} ${rank}`;
}

function startJob(type) {
  S.job = makeJob(type);
  S.phase = "work";
  S.jobs.push(S.job.title);
}
function promote(S) {
  if (S.job.rank < S.job.ranks.length - 1) {
    S.job.rank++;
    S.job.salary = Math.round(S.job.salary * 1.1);
  }
  S.job.sincePromo = 0;
  if (S.job.ranks[S.job.rank] === "임원") S.badges.add("👔 임원 승진");
  if (S.job.ranks[S.job.rank] === "정교수") S.badges.add("🎓 정교수");
}
function loseJob(S) { S.job = null; S.phase = "jobhunt"; }

// ---------------- 매년 반드시 나오는 이벤트 ----------------
function forcedEvent() {
  const d = S.dept;
  if (netWorth() < -30000) return bankruptcyEvent();
  if (S.phase === "univ") {
    if (d.lions && S.univYear >= 1 && !S.seen.chooseMajor) return chooseMajorEvent();
    if (S.univYear >= (d.years || 4)) return graduationEvent();
    if (S.military === "todo" && S.univYear >= 1 && S.univYear <= 2 && !S.seen.enlistAsk) return enlistAskEvent();
  }
  if (S.phase === "military" && S.milYears >= 2) return dischargeEvent();
  if (S.phase === "grad") {
    if (S.gradType === "master" && S.gradYears >= 2) return masterDoneEvent();
    if (S.gradType === "phd" && S.gradYears >= 5) return phdDoneEvent();
  }
  // 60살이 넘도록 취업 준비만 하던 인생은 구직을 내려놓고 은퇴해요 (80살에 대기업 신입 합격 같은 일이 없게)
  if (S.phase === "jobhunt" && S.age >= 60) return retireEvent();
  if (S.phase === "jobhunt" && (Math.random() < 0.75 || !S.seen.jobhunt)) return jobhuntEvent();
  if (S.phase === "startup") {
    if (S.age >= (S.startupRetireAge || 70)) return retireEvent();
    if (Math.random() < 0.6) return startupEvent();
  }
  if (S.phase === "work") {
    if (S.age >= S.job.retireAge) return retireEvent();
    if (S.job.sincePromo >= S.job.promoEvery && S.job.rank < S.job.ranks.length - 1) return promotionEvent();
  }
  return null;
}

// LIONS자율전공학부: 2학년이 되면 전공을 골라요 (약학·예체능 제외, 4개 중 선택)
function chooseMajorEvent() {
  const pool = DEPTS.filter((d) => !d.lions && !d.pharm && d.college !== "예체능대학");
  const options = [];
  while (options.length < 4) { const d = pick(pool); if (!options.includes(d)) options.push(d); }
  return { id: "chooseMajor", kind: "milestone", title: "🦁 전공 선택의 시간", text: "자율전공학부에서 1년을 보냈다. 이제 내 전공을 정할 때다!", choices: options.map((d) => ({
    label: `${d.icon} ${d.name}`,
    ok: { run: () => { S.lionsFrom = true; S.dept = d; apply(d.bonus); }, fx: { happy: 8 }, msg: `${j(d.name, "을", "를")} 전공으로 선택했다!` },
  }))};
}

function enlist(afterMil) {
  if (S.health < 25) {
    S.military = "exempt";
    S.enlistMsg = "신체검사 결과 면제 판정을 받았다.";
    S.phase = afterMil;
  } else {
    S.phase = "military"; S.milYears = 0; S.afterMil = afterMil;
    S.enlistMsg = "입대했다. 충성! 🪖";
  }
}

function enlistAskEvent() {
  return { id: "enlistAsk", kind: "milestone", once: true, title: "🪖 입대 시기 결정", text: "동기들이 하나둘 입대한다. 나는 언제 갈까?", choices: [
    { label: "지금 휴학하고 입대한다", ok: { run: () => enlist("univ"), msg: () => S.enlistMsg } },
    { label: "졸업하고 가겠다", ok: { fx: { happy: 3 }, msg: "졸업 후에 입대하기로 했다." } },
  ]};
}
function dischargeEvent() {
  return { id: "discharge", kind: "milestone", title: "🎖️ 전역!", text: "드디어 전역 날이다. 부대 정문을 나서며 하늘을 봤다.", choices: [
    { label: "사회로 돌아간다", ok: { run: () => {
        S.military = "done"; S.badges.add("🎖️ 군필"); S.phase = S.afterMil || "univ";
        if (S.phase === "startup" && !S.startup) startStartup();
        if (S.phase === "work") startJob(S.afterMilJob || "small"); // 약사 면허를 따고 입대한 경우
      }, fx: { health: 5, happy: 15 }, msg: "무사히 전역했다!" } },
  ]};
}

function afterGraduation(next) {
  // 남자이고 아직 군대를 안 갔다면 먼저 입대
  if (S.military === "todo") { enlist(next); if (S.phase !== "military" && next === "startup") startStartup(); return; }
  S.phase = next;
  if (next === "startup") startStartup();
}

function graduationEvent() {
  const d = S.dept;
  // 3학년 때 정한 진로와 같은 선택지에는 ⭐ 표시
  const plan = (k) => (S.f.path === k ? " ⭐ 3학년 때 정한 길" : "");
  const planText = { job: "3학년 때 다짐한 대로 취업을 할까?", grad: "3학년 때 꿈꾼 대학원으로 갈까?", startup: "3학년 때 품은 창업의 꿈을 펼칠까?" }[S.f.path] || "이제 어디로 갈까?";
  return { id: "graduation", kind: "milestone", title: "🎓 졸업!", text: `${d.years || 4}년의 대학 생활이 끝났다. 최종 학점 ${S.gpa.toFixed(2)}. ${planText}`, choices: [
    { label: "약사 국가고시 응시", show: () => d.pharm, p: () => clampP(0.6 + S.gpa / 15 + S.smart / 400),
      ok: { run: () => { S.degree = "학사"; S.license = true; afterGraduation("work"); if (S.phase === "work") startJob("pharm"); else S.afterMilJob = "pharm"; }, fx: { happy: 15 }, msg: "약사 국가고시 합격! 💊" },
      fail: { run: () => { S.degree = "학사"; afterGraduation("jobhunt"); }, fx: { happy: -10 }, msg: "국가고시에 떨어졌다. 내년에 다시 도전!" } },
    { label: "취업 준비" + plan("job"), ok: { run: () => { S.degree = "학사"; afterGraduation("jobhunt"); }, msg: "학사모를 던지고 취업 전선에 뛰어들었다." } },
    { label: "석사 진학" + plan("grad"), p: () => clampP(0.35 + (S.gpa - 2.5) / 2.5 + (S.labExp ? 0.15 : 0)),
      ok: { run: () => { S.degree = "학사"; S.phase = "grad"; S.gradType = "master"; S.gradYears = 0; }, fx: { smart: 5 }, msg: "대학원에 합격했다. 연구자의 길로! 🔬" },
      fail: { run: () => { S.degree = "학사"; afterGraduation("jobhunt"); }, fx: { happy: -8 }, msg: "대학원 입시에 떨어져 취업을 준비하기로 했다." } },
    { label: "창업 도전" + plan("startup"), ok: { run: () => { S.degree = "학사"; afterGraduation("startup"); }, fx: { happy: 5 }, msg: "졸업과 동시에 창업에 도전한다! 🚀" } },
  ]};
}

function masterDoneEvent() {
  return { id: "masterDone", kind: "milestone", title: "📜 석사 졸업", text: "석사 학위를 받았다. 박사까지 갈까?", choices: [
    { label: "박사 진학", p: () => clampP(0.45 + S.spec / 200),
      ok: { run: () => { S.degree = "석사"; S.gradType = "phd"; S.gradYears = 0; if (S.military === "todo") { S.military = "alt"; S.badges.add("🎖️ 전문연구요원"); } }, msg: () => `박사과정에 들어갔다.${S.military === "alt" ? " 전문연구요원으로 병역도 해결!" : ""}` },
      fail: { run: () => { S.degree = "석사"; afterGraduation("jobhunt"); }, fx: { happy: -5 }, msg: "박사 진학에 실패해 취업을 준비한다." } },
    { label: "취업한다", ok: { run: () => { S.degree = "석사"; afterGraduation("jobhunt"); }, fx: { happy: 5 }, msg: "석사 학위를 들고 취업 시장에 나섰다." } },
  ]};
}

function phdDoneEvent() {
  return { id: "phdDone", kind: "milestone", title: "🧑‍🎓 박사 학위 심사", text: "5년의 연구를 마무리하는 최종 심사 날이다.", choices: [
    { label: "심사에 들어간다", p: () => clampP(0.45 + S.spec / 200 + S.smart / 400),
      ok: { run: () => { S.degree = "박사"; S.badges.add("🧑‍🎓 박사"); S.phase = "jobhunt"; }, fx: { happy: 20 }, msg: "통과! 이제 나도 박사다. Dr. 🎉" },
      fail: { run: () => { S.gradYears = 4; }, fx: { happy: -12 }, msg: "졸업이 1년 미뤄졌다..." } },
    { label: "포기하고 취업한다", ok: { run: () => { S.phase = "jobhunt"; }, msg: "수료 상태로 취업을 준비한다." } },
  ]};
}

function jobhuntEvent() {
  const agePenalty = Math.max(0, S.age - 30) * 0.02;
  const degBonus = S.degree === "박사" ? 0.1 : S.degree === "석사" ? 0.05 : 0;
  const option = (label, type, p, show = () => true) => ({
    label, show, p: () => clampP(p() - agePenalty + degBonus),
    ok: { run: () => startJob(type), fx: { happy: 15 }, msg: () => `${j(S.job.title, "으로", "로")} 취업했다! 첫 연봉 ${won(S.job.salary)} 💼` },
    fail: { fx: { happy: -8 }, msg: "불합격... 내년을 기약하자." },
  });
  // 몇 번째 도전인지, 어떤 상황인지에 따라 장면이 바뀌어요
  const n = S.count.jobhunt || 0;
  const scene = S.jobs.length
    ? pick(["📮 다시, 출발선", "🔁 새로운 시작", "🧭 두 번째 커리어"])
    : ["📄 첫 취업 시즌", "🍂 두 번째 공채 시즌", "🌱 또 한 번의 봄", "🔥 이번엔 꼭"][Math.min(n, 3)];
  const mood = S.jobs.length ? "이력서의 마지막 줄을 새로 써야 한다."
    : n === 0 ? "학교 게시판이 채용 공고로 가득하다." : n === 1 ? "작년에 떨어진 회사에서 또 공고가 떴다." : "주변의 걱정 어린 시선이 느껴진다. 그래도 포기는 없다.";
  return { id: "jobhunt", kind: "milestone", title: scene, text: `${S.age}살, ${mood} 어디에 지원해볼까? (학점 ${S.gpa.toFixed(2)} · 스펙 ${S.spec} · ${S.degree})`, choices: [
    { label: "약사 국가고시 재응시", show: () => S.dept.pharm && !S.license, p: () => clampP(0.7 + S.smart / 400),
      ok: { run: () => { S.license = true; startJob("pharm"); }, fx: { happy: 15 }, msg: "약사 국가고시 합격! 💊" }, fail: { fx: { happy: -10 }, msg: "또 떨어졌다..." } },
    option("교수 임용 지원", "prof", () => 0.03 + S.spec / 500, () => S.degree === "박사"),
    option("국책연구소 지원", "research", () => 0.15 + S.spec / 250, () => S.degree === "박사" || S.degree === "석사"),
    option("대기업 공채", "big", () => 0.04 + (S.gpa - 2.5) / 8 + S.spec / 220 + S.social / 600),
    option("공무원 시험", "public", () => 0.06 + S.smart / 350),
    option("중견기업 지원", "mid", () => 0.3 + S.gpa / 15 + S.spec / 300),
    option("중소기업 지원", "small", () => 0.65 + S.spec / 400),
    { label: "창업한다 🚀", ok: { run: () => { S.phase = "startup"; startStartup(); }, fx: { happy: 5 }, msg: "회사를 박차고(?) 창업했다!" } },
    { label: "1년 쉬면서 재정비", ok: { fx: { happy: 10, health: 5, smart: 3 }, msg: "여행도 다니고 공부도 하며 재충전했다." } },
  ]};
}

function startStartup() {
  S.startup = { years: 0, income: 1200, value: 0 };
  S.jobs.push("스타트업 대표");
}
function startupEvent() {
  const st = S.startup;
  const mood = ["사무실은 원룸, 직원은 나 혼자다.", "첫 직원이 들어왔다. 월급날이 무섭다.", "투자자 미팅이 연달아 잡혔다.", "경쟁사가 비슷한 서비스를 냈다.", "고객 리뷰에 '인생 서비스'라는 말이 달렸다.", "회사가 제법 회사다워졌다."][Math.min(st.years, 5)];
  return { id: "startup", kind: "milestone", title: st.years === 0 ? "🚀 창업 첫해" : `🚀 창업 ${st.years + 1}년차`, text: `${mood} 회사 가치 ${won(st.value)}. 이번 해는 어떻게 할까?`, choices: [
    { label: "투자를 받아 공격적으로 키운다", custom: () => {
        const big = clampP(0.005 + S.spec / 3000 + S.social / 3000 + st.years * 0.002);
        const fail = 0.25;
        const r = Math.random();
        if (r < big) { S.prob *= big; S.money += 300000; S.badges.add("🦄 창업 대박"); S.phase = "retired"; S.pension = 3000; S.happy = clamp(S.happy + 30, 0, 100);
          return { ok: true, p: big, msg: "회사가 300억 원에 인수됐다! 경제적 자유 달성 🦄" }; }
        if (r < big + fail) { S.prob *= fail; S.money -= 3000; S.happy = clamp(S.happy - 20, 0, 100); S.startup = null; S.phase = "jobhunt";
          return { ok: false, p: fail, msg: "자금이 바닥나 폐업했다. 빚 3천만 원이 남았다..." }; }
        S.prob *= 1 - big - fail; st.value += rnd(3000, 20000); st.income = Math.min(12000, Math.round(st.income * 1.15));
        return { ok: true, p: 1 - big - fail, msg: "회사가 무럭무럭 성장했다! 📈" };
      } },
    { label: "회사를 매각한다", show: () => st.years >= 3 && st.value > 0, ok: { run: () => { S.money += st.value; S.startup = null; S.phase = "jobhunt"; }, fx: { happy: 10 }, msg: () => "회사를 팔고 새로운 길을 찾는다." } },
    { label: "폐업하고 취업한다", ok: { run: () => { S.startup = null; S.phase = "jobhunt"; }, fx: { happy: -5 }, msg: "꿈을 접고 취업 준비를 시작했다." } },
  ]};
}

// 승진 심사는 직급마다 장면이 달라요 (같은 질문처럼 느껴지지 않게)
const PROMO_SCENES = [
  { title: "📊 첫 진급 심사", text: (n) => `입사 동기들 사이에 묘한 긴장감이 흐른다. 누가 먼저 ${j(n, "이", "가")} 될까?`, go: "진급 면접을 준비한다", stay: "아직은 실무가 재밌다" },
  { title: "🧩 실무의 허리", text: (n) => `${n} 승진 대상자 명단에 이름이 올랐다. 이제 후배들을 이끌어야 한다.`, go: "프로젝트 성과로 승부한다", stay: "지금 자리에서 전문성을 쌓는다" },
  { title: "🗂️ 리더의 자리", text: (n) => `${n} 승진 심사. 이번엔 '사람을 이끄는 능력'을 본다고 한다.`, go: "팀원 평가를 믿고 도전한다", stay: "실무자로 남는다" },
  { title: "🏢 조직을 맡을 사람", text: (n) => `${n} 자리가 하나 비었다. 후보는 나를 포함해 셋.`, go: "임원 면담에 들어간다", stay: "경쟁은 내 스타일이 아니다" },
  { title: "⭐ 별을 달 수 있을까", text: (n) => `${n} 승진 발표를 앞두고 있다. 회사원의 꿈, 마지막 관문이다.`, go: "마지막 승부를 건다", stay: "여기까지 온 것도 충분하다" },
];
function promotionEvent() {
  const next = S.job.ranks[S.job.rank + 1];
  const sc = PROMO_SCENES[Math.min(S.job.rank, PROMO_SCENES.length - 1)];
  const retry = S.f && S.f.promoFail === S.job.rank ? " 지난번엔 아쉽게 떨어졌다. 이번엔 다르다." : "";
  return { id: "promotion", kind: "milestone", title: sc.title, text: sc.text(next) + retry,
    after: (S2, ci, ok) => { S.f.promoFail = ci === 0 && !ok ? S.job && S.job.rank : null; }, choices: [
    { label: sc.go, p: () => clampP(0.5 + S.social / 300 + S.spec / 400 - S.job.rank * 0.07),
      ok: { run: () => promote(S), fx: { happy: 12 }, msg: () => `${j(S.job.ranks[S.job.rank], "으로", "로")} 승진했다! 연봉 ${won(S.job.salary)}` },
      fail: { run: () => { S.job.sincePromo = S.job.promoEvery - 2; }, fx: { happy: -8 }, msg: "이번엔 승진 명단에 없었다." } },
    { label: sc.stay, ok: { run: () => { S.job.sincePromo = 0; }, fx: { happy: 5 }, msg: pick(["워라밸을 택했다.", "칼퇴의 맛을 지켰다.", "욕심을 내려놓으니 마음이 편하다."]) } },
  ]};
}

function retireEvent() {
  const hunting = S.phase === "jobhunt";
  return { id: "retire", kind: "milestone", title: hunting ? "🌅 구직을 내려놓을 때" : "🌅 정년",
    text: hunting ? `${S.age}살. 이력서를 고쳐 쓰는 것도 이제 그만할 때가 됐다.` : `${S.age}살. 이제 일을 내려놓을 때가 됐다.`, choices: [
    { label: "은퇴한다", ok: { run: () => {
        S.severance = !!S.job;
        if (S.job) { S.money += Math.round(S.job.salary * S.job.years * 0.08); S.pension = S.job.pension; }
        else S.pension = 1500;
        S.pension += S.extraPension || 0; // 40~50대에 든 연금저축
        S.job = null; S.startup = null; S.phase = "retired";
      }, fx: { happy: 10 }, msg: () => `은퇴했다. ${S.severance ? "퇴직금을 받고 " : ""}연금 생활을 시작한다. (연금 ${won(S.pension)}/년)` } },
    // 회사나 스타트업이 있을 때만 (예전엔 스타트업 대표가 이걸 고르면 아무 일 없이 매년 같은 질문이 나왔어요)
    { label: "5년 더 일한다", show: () => S.age < 75 && (S.job || S.startup), ok: { run: () => {
        if (S.job) { S.job.retireAge = S.age + 5; S.job.salary = Math.round(S.job.salary * 0.7); }
        else S.startupRetireAge = S.age + 5;
      }, fx: { health: -3 }, msg: "아직은 일하는 게 좋다." } },
  ]};
}

function bankruptcyEvent() {
  return { id: "bankrupt", title: "📉 빚더미", text: `빚이 ${won(-netWorth())}까지 불어났다. 더는 감당이 안 된다.`, choices: [
    { label: "개인회생을 신청한다", ok: { run: () => { S.money = 0; S.house = null; S.badges.add("📉 파산 극복"); }, fx: { happy: -25, social: -10 }, msg: "모든 걸 정리하고 0에서 다시 시작한다." } },
  ]};
}

// 고를 이벤트가 없을 때 나오는 조용한 나날 (여러 가지 중 하나)
const QUIET_DAYS = [
  { id: "quiet", title: "☕ 평범한 나날", text: "특별한 일 없이 시간이 흘러간다.", choices: [
    { label: "푹 쉰다", ok: { fx: { happy: 5, health: 2 }, msg: "평온한 나날이었다." } },
    { label: "자기계발", ok: { fx: { smart: 3, spec: 3 }, msg: "책을 많이 읽었다." } },
    { label: "사람들을 만난다", ok: { fx: { social: 5 }, msg: "인맥이 넓어졌다." } }]},
  { id: "quiet", title: "🌧️ 비 오는 주말", text: "창밖에 비가 내린다.", choices: [
    { label: "넷플릭스 정주행", ok: { fx: { happy: 5 }, msg: "시즌 3까지 달렸다." } },
    { label: "대청소", ok: { fx: { happy: 3, health: 1 }, msg: "집이 반짝반짝해졌다." } }]},
  { id: "quiet", title: "🌙 잠 못 드는 밤", text: "문득 지나온 시간을 돌아본다.", choices: [
    { label: "일기를 쓴다", ok: { fx: { happy: 4, smart: 2 }, msg: "마음이 정리됐다." } },
    { label: "옛 친구에게 연락한다", ok: { fx: { social: 5, happy: 3 }, msg: "반가운 목소리를 들었다." } }]},
  { id: "quiet", title: "🍳 집밥", text: "오랜만에 요리를 해볼까?", choices: [
    { label: "레시피 따라 요리", ok: { fx: { health: 3, happy: 3 }, msg: "생각보다 맛있다!" } },
    { label: "배달 앱을 연다", ok: { fx: { happy: 4, money: -3 }, msg: "역시 배달이 최고다." } }]},
  { id: "quiet", title: "📷 사진첩 정리", text: "휴대폰 용량이 꽉 찼다. 사진첩을 넘기다 손이 멈춘다.", choices: [
    { label: "추억에 잠긴다", ok: { fx: { happy: 5 }, msg: "이런 날도 있었구나." } },
    { label: "과감하게 지운다", ok: { fx: { smart: 1, happy: 2 }, msg: "용량도 마음도 가벼워졌다." } }]},
  { id: "quiet", title: "🚶 동네 산책", text: "늘 지나던 골목에 처음 보는 가게가 생겼다.", choices: [
    { label: "들어가 본다", ok: { fx: { happy: 4, money: -2 }, msg: "새 단골집이 생겼다." } },
    { label: "다음에 가 보자", ok: { fx: { health: 1 }, msg: "산책만 하고 돌아왔다." } }]},
  { id: "quiet", title: "🎧 플레이리스트", text: "예전에 즐겨 듣던 노래가 갑자기 생각났다.", choices: [
    { label: "크게 따라 부른다", ok: { fx: { happy: 5 }, msg: "그 시절로 잠깐 돌아갔다." } },
    { label: "새 노래를 찾아 듣는다", ok: { fx: { happy: 3, smart: 1 }, msg: "취향이 하나 늘었다." } }]},
  { id: "quiet", title: "🧹 서랍 속 물건", text: "서랍 깊숙한 곳에서 대학 시절 학생증이 나왔다.", when: (S) => S.phase !== "univ", choices: [
    { label: "사진을 찍어 동기에게 보낸다", ok: { fx: { social: 3, happy: 4 }, msg: "단톡방이 오랜만에 시끄러워졌다." } },
    { label: "조용히 다시 넣어 둔다", ok: { fx: { happy: 2 }, msg: "그때의 나에게 인사를 건넸다." } }]},
  { id: "quiet", title: "🌅 일찍 깬 아침", text: "알람보다 한 시간 먼저 눈이 떠졌다.", choices: [
    { label: "아침 운동을 한다", ok: { fx: { health: 3 }, msg: "상쾌한 하루의 시작." } },
    { label: "다시 잔다", ok: { fx: { happy: 4 }, msg: "꿀잠 30분 추가." } }]},
  { id: "quiet", title: "📚 오래된 책", text: "책장에서 반쯤 읽다 만 책을 발견했다.", choices: [
    { label: "끝까지 읽는다", ok: { fx: { smart: 3, happy: 2 }, msg: "마지막 장이 생각보다 좋았다." } },
    { label: "중고로 판다", ok: { fx: { money: 1 }, msg: "커피 한 잔 값이 생겼다." } }]},
  { id: "quiet", title: "🌡️ 감기 기운", text: "목이 칼칼하다. 오늘은 쉬어야 할 것 같다.", choices: [
    { label: "따뜻한 차를 마시고 쉰다", ok: { fx: { health: 3, happy: 2 }, msg: "하루 푹 쉬니 나아졌다." } },
    { label: "약 먹고 할 일을 한다", ok: { fx: { health: -2, spec: 2 }, msg: "버텼다. 내일이 걱정이다." } }]},
];

// ---------------- 이번 턴 이벤트 고르기 ----------------
// 같은 질문이 지겹지 않게: 한 번 나온 이벤트는 기본 18턴 쉬고, 한 인생에서 기본 2번까지만 나와요
// (출산·프로포즈처럼 자주 나와야 하는 이벤트는 cooldown, max 로 따로 정해요)
const COOLDOWN_TURNS = 18;
const MAX_PER_LIFE = 1;
function canHappen(e) {
  if (e.once && S.seen[e.id]) return false;
  const last = S.lastTurn[e.id];
  if (last !== undefined && S.turn - last < (e.cooldown ?? COOLDOWN_TURNS)) return false;
  if ((S.count[e.id] || 0) >= (e.max ?? MAX_PER_LIFE)) return false;
  if (e.slots && !e.slots.includes(S.slot)) return false;
  return !e.when || e.when(S);
}

// 1년에 몇 번 선택할까: 대학 시절은 길고 촘촘하게, 졸업 뒤로 갈수록 시간이 빨리 흘러요
//   대학 4턴(1학기·여름방학·2학기·겨울방학) · 군대 3턴 · 사회생활 2턴(상반기·하반기) · 은퇴 후 1턴
const SLOT_NAMES = {
  univ: ["📘 1학기", "🏖️ 여름방학", "📗 2학기", "⛄ 겨울방학"],
  military: ["🌸 봄", "☀️ 여름", "🍂 가을·겨울"],
  retired: ["🍃 한 해"],
  other: ["🌸 상반기", "🍂 하반기"],
};
function turnsPerYear() { return (SLOT_NAMES[S.phase] || SLOT_NAMES.other).length; }
function slotName() {
  const names = SLOT_NAMES[S.phase] || SLOT_NAMES.other;
  return names[Math.min(S.slot, names.length - 1)];
}

// 한 턴 진행: 그해 마지막 턴이 끝나면 1년이 지나요
function advanceTurn() {
  S.turn++;
  if (S.slot + 1 < turnsPerYear()) { S.slot++; return []; }
  S.slot = 0;
  return endYear();
}

function nextEvent() {
  // 졸업·취업·승진 같은 큰 사건은 매년 첫 턴에만 (빚더미는 언제든)
  const f = S.slot === 0 ? forcedEvent() : netWorth() < -30000 ? bankruptcyEvent() : null;
  if (f) return f;
  // 생일처럼 그 시기에 꼭 나와야 하는 이벤트
  const urgent = EVENTS.find((e) => e.urgent && canHappen(e));
  if (urgent) return urgent;
  const pools = {
    univ: ["univ", "univ", "univ", "life"], military: ["military"], grad: ["grad", "life"],
    work: ["work", "life", "life"], startup: ["life"], retired: ["old", "life"], jobhunt: ["jobhunt", "life"],
  }[S.phase] || ["life"];
  // 이어지는 이야기(arc)의 다음 장면이 열려 있으면 그쪽을 먼저 (40%)
  const arcs = EVENTS.filter((e) => e.arc && pools.includes(e.pool) && canHappen(e));
  if (arcs.length && Math.random() < 0.4) return pick(arcs);
  const pool = pick(pools);
  let cands = EVENTS.filter((e) => e.pool === pool && canHappen(e));
  if (!cands.length) cands = EVENTS.filter((e) => pools.includes(e.pool) && canHappen(e));
  if (!cands.length) cands = EVENTS.filter((e) => e.pool === "life" && canHappen(e));
  if (!cands.length) return quietDay();
  // 아직 한 번도 안 나온 이벤트를 더 자주 골라요
  return weightedPick(cands, (e) => (typeof e.weight === "function" ? e.weight(S) : e.weight ?? 1) * (S.count[e.id] ? 0.35 : 1));
}

// 고를 이벤트가 없을 때: 최근에 본 '평범한 나날'은 피해서
function quietDay() {
  const ok = QUIET_DAYS.filter((q) => !q.when || q.when(S));
  const fresh = ok.filter((q) => !S.quietSeen.includes(q.title));
  const q = pick(fresh.length ? fresh : ok);
  S.quietSeen = [q.title, ...S.quietSeen].slice(0, 8);
  return q;
}

function visibleChoices(ev) {
  return ev.choices.map((c, i) => ({ c, i })).filter(({ c }) => !c.show || c.show(S));
}

function probOf(c) { return typeof c.p === "function" ? c.p(S) : c.p; }

// 선택 결과 처리
function resolve(ev, ci) {
  const c = ev.choices[ci];
  let ok = true, p, msg, out = null;
  const before = { health: S.health, happy: S.happy, smart: S.smart, looks: S.looks, social: S.social, gpa: S.gpa, worth: netWorth() };
  if (c.custom) {
    ({ ok, p, msg } = c.custom());
  } else {
    p = probOf(c);
    // 1년에 3번씩 선택하므로 일반 이벤트는 확률을 0.45제곱만 반영해요 (안 그러면 숫자가 너무 커져요)
    if (p !== undefined) { ok = Math.random() < p; S.prob *= Math.pow(ok ? p : 1 - p, 0.45); }
    out = ok ? c.ok : c.fail || c.ok;
    apply(out.fx);
    if (out.run) out.run(S);
    if (ev.after) ev.after(S, ci, ok); // 이어지는 이야기의 다음 단계를 열어요
    msg = typeof out.msg === "function" ? out.msg(S) : out.msg;
  }
  apply({}); // 능력치 범위 정리
  if (ev.id) {
    S.seen[ev.id] = true;
    S.count[ev.id] = (S.count[ev.id] || 0) + 1;
    S.lastTurn[ev.id] = S.turn;
  }
  // "실패" 쪽이어도 좋은 결과(행복이 오르는 결과)면 ❌ 대신 🎉
  const good = out && out.good !== undefined ? out.good : ok || ((out && out.fx && out.fx.happy) || 0) > 0;
  log(msg, p !== undefined && ok && p < 0.1);
  // 이번 선택으로 바뀐 능력치·재산
  const after = { health: S.health, happy: S.happy, smart: S.smart, looks: S.looks, social: S.social, gpa: S.gpa, worth: netWorth() };
  const delta = Object.fromEntries(Object.keys(before).map((k) => [k, after[k] - before[k]]).filter(([, v]) => v));
  return { ok, good, p, msg, delta, rare: p !== undefined && ok && p < 0.1 };
}

// ---------------- 1년 경과 ----------------
function endYear() {
  if (S.dead) return;
  const notes = [];
  S.age++;

  // 수입과 지출 (만원/년)
  let income = 0, cost = 0;
  switch (S.phase) {
    case "univ": S.univYear++; income = S.family.allowance; cost = 1800; break;
    case "military": S.milYears++; income = 600; cost = 100; break;
    case "grad": S.gradYears++; income = S.gradType === "phd" ? 2000 : 1200; cost = 1500; break;
    case "jobhunt": income = S.family.allowance / 2; cost = 1300; break;
    case "work":
      S.job.years++; S.job.sincePromo++;
      S.job.salary = Math.round(S.job.salary * 1.02);
      income = S.job.salary; break;
    case "startup": S.startup.years++; income = S.startup.income; break;
    case "retired": income = S.pension; break;
  }
  if (["work", "startup", "retired"].includes(S.phase)) {
    cost = 2200 + (S.married ? 1500 : 0) + kidsUnder(23) * 1800 + (S.house ? 300 : 1200);
    if (S.married && S.age < 60) income += S.spouseIncome;
  }
  S.money += income - cost;
  S.money = Math.round(S.money * (S.money > 0 ? 1.01 : 1.045)); // 예금 이자 / 빚 이자
  if (S.house) S.house.value = Math.round(S.house.value * (1 + rnd(-4, 7) / 100));

  // 관계
  if (S.partner) S.partner.years++;

  // 나이에 따른 건강 변화
  if (S.age >= 40) S.health -= 1;
  if (S.age >= 60) S.health -= 1;
  if (S.age >= 75) S.health -= 1;
  // (예전엔 75살 -2, 85살 -2를 더 깎아서 90살을 넘기는 인생이 거의 없었어요)
  if (S.money < -5000) { S.happy -= 4; notes.push("빚 때문에 마음이 무겁다."); }
  apply({});

  // 사망 판정
  let pDeath = 0.0004;
  if (S.age >= 50) pDeath = 0.0015 * Math.pow(1.1, S.age - 50);
  pDeath *= 1 + Math.max(0, 50 - S.health) / 30;
  if (S.health <= 0) pDeath = 1;
  if (Math.random() < pDeath) {
    S.prob *= Math.min(1, pDeath);
    die(S, S.age >= 75 ? "노환" : "병");
  }
  return notes;
}

// ---------------- 엔딩 ----------------
function lifeSummary() {
  const sons = S.children.filter((c) => c.gender === "아들").length;
  const daughters = S.children.length - sons;
  const b = new Set(S.badges);
  if (S.age >= 100) b.add("🎂 100세 인생");
  if (netWorth() >= 100000) b.add("💰 10억 자산가");
  if (netWorth() >= 1000000) b.add("💎 100억 부자");
  if (netWorth() < 0) b.add("📉 빚과 함께한 인생");
  if (!S.married && !S.divorces) b.add("🕊️ 자유로운 싱글");
  return {
    age: S.age, cause: S.cause,
    degree: S.degree, lastJob: S.jobs[S.jobs.length - 1] || "없음",
    family: S.married ? `배우자 ${S.partner ? S.partner.name : ""}` : S.divorces ? "이혼" : "미혼",
    kids: S.children.length ? `아들 ${sons} · 딸 ${daughters}` : "없음",
    grandkids: S.grandkids, worth: netWorth(), badges: [...b], odds: 1 / S.prob,
  };
}

// =====================================================================
// 화면 (game.html 에서만 실행)
// =====================================================================
const $ = (id) => document.getElementById(id);

function avatar() {
  if (S.dead) return "🪦";
  if (S.phase === "military") return "🪖";
  const m = S.gender === "남";
  if (S.age >= 65) return m ? "👴" : "👵";
  if (["univ", "grad"].includes(S.phase)) return m ? "👨‍🎓" : "👩‍🎓";
  if (S.phase === "work" || S.phase === "startup") return m ? "👨‍💼" : "👩‍💼";
  return m ? "👨" : "👩";
}

function phaseLabel() {
  switch (S.phase) {
    case "univ": return `${S.dept.icon} ${S.dept.name} ${Math.min(S.univYear + 1, S.dept.years || 4)}학년`;
    case "military": return "🪖 군 복무 중";
    case "grad": return `🔬 ${S.gradType === "phd" ? "박사" : "석사"}과정 ${S.gradYears + 1}년차`;
    case "jobhunt": return "📄 취업 준비 중";
    case "work": return `💼 ${jobName(S.job)}`;
    case "startup": return `🚀 스타트업 대표 (${S.startup.years + 1}년차)`;
    case "retired": return "🌅 은퇴 생활";
    default: return "";
  }
}

function familyLabel() {
  const parts = [];
  if (S.married) parts.push(`💍 ${S.partner.name}`);
  else if (S.partner) parts.push(`💕 ${S.partner.name}`);
  if (S.children.length) parts.push(`👶 ${S.children.map((c) => c.gender).join("·")}`);
  if (S.grandkids) parts.push(`🍼 손주 ${S.grandkids}`);
  if (S.house) parts.push("🏠 자가");
  return parts.join("  ") || "혼자";
}

function renderProfile() {
  const box = $("profile");
  box.hidden = false;
  const bar = (label, v, color) => `
    <div class="sbar"><span>${label}</span><div><i style="width:${v}%;background:${color}"></i></div><b>${v}</b></div>`;
  const extra = S.phase === "univ" ? `🎓 학점 ${S.gpa.toFixed(2)}` : S.job ? `💼 연봉 ${won(S.job.salary)}` : S.phase === "retired" ? `🌅 연금 ${won(S.pension)}` : `📋 스펙 ${S.spec}`;
  box.innerHTML = `
    <div class="who">
      <div class="avatar">${avatar()}</div>
      <div>
        <div class="age">${esc(S.name)} <span class="age-num">${S.age}살</span> <small>${S.gender === "남" ? "남자" : "여자"} · ${S.family.emoji} ${S.family.name}</small></div>
        <div class="phase">${phaseLabel()}</div>
        <div class="fam">${familyLabel()}</div>
      </div>
      <div class="money"><small>순자산</small><b class="${netWorth() < 0 ? "neg" : ""}">${won(netWorth())}</b><small>${extra}</small></div>
    </div>
    <div class="sbars">
      ${bar("❤️ 건강", S.health, "#ef4444")}
      ${bar("😊 행복", S.happy, "#f59e0b")}
      ${bar("🧠 지능", S.smart, "#3b82f6")}
      ${bar("✨ 매력", S.looks, "#ec4899")}
      ${bar("🤝 인맥", S.social, "#10b981")}
    </div>
    ${S.dead || AUTO ? "" : '<button class="giveup" id="giveupBtn">🏳️ 처음부터 다시</button>'}`;
  if ($("giveupBtn")) $("giveupBtn").onclick = () => {
    if (confirm("지금 인생을 포기하고 처음 화면으로 돌아갈까요? (저장된 진행도 지워져요)")) { clearSave(); startScreen(); }
  };
}

function renderLog() {
  const list = $("log");
  list.innerHTML = "";
  [...S.log].reverse().forEach((l) => {
    const li = document.createElement("li");
    if (l.important) li.className = "rare";
    li.innerHTML = `<span class="la">${l.age}살</span>`;
    li.appendChild(document.createTextNode(l.text));
    list.appendChild(li);
  });
  $("logWrap").hidden = !S.log.length;
}

function startScreen() {
  stopAuto();
  S = null;
  $("profile").hidden = true;
  $("logWrap").hidden = true;
  $("screen").innerHTML = `
    <div class="intro">
      <div class="big">🦁</div>
      <h2>새로운 인생이 기다리고 있어요</h2>
      <p>성별, 집안, 입학 나이는 운명이 정해요.<br>학과를 고르고, 매년 선택을 하며 마지막 순간까지 살아보세요.</p>
      <button class="btn" id="rollBtn">🎲 운명 뽑기</button>
      ${hasSave() ? `<button class="btn gray" id="continueBtn">▶ 이어하기 (${savedAge()}살)</button>` : ""}
      <div class="auto-intro">
        <button class="btn auto" id="autoBtn">⚡ 자동 인생 (30초)</button>
        <small>학과도 선택도 전부 운에 맡겨요. 한 사람의 일생을 30초 안에 지켜보세요.</small>
      </div>
    </div>
    ${hallOfFame()}`;
  $("autoBtn").onclick = startAuto;
  $("rollBtn").onclick = () => { if (!hasSave() || confirm("저장된 인생이 사라져요. 새로 시작할까요?")) { clearSave(); rollScreen(); } };
  if ($("continueBtn")) $("continueBtn").onclick = () => { loadGame(); playTurn(); };
}

function rollScreen() {
  rollLife();
  const stat = (l, v) => `<div class="rstat"><small>${l}</small><b>${v}</b></div>`;
  $("screen").innerHTML = `
    <div class="stage">운명 뽑기 결과</div>
    <div class="roll">
      <div class="rcard"><div class="e">${S.gender === "남" ? "👦" : "👧"}</div><b>${S.gender === "남" ? "남자" : "여자"}</b><small>50%</small></div>
      <div class="rcard"><div class="e">${S.family.emoji}</div><b>${S.family.name}</b><small>${S.family.desc} · ${Math.round(S.family.p * 100)}%</small></div>
      <div class="rcard"><div class="e">🎒</div><b>${S.enrollAge}살 입학</b><small>${ENROLL_AGES.find((a) => a.age === S.enrollAge).w}%${S.military === "done" ? " · 군필" : ""}</small></div>
    </div>
    <div class="rstats">
      ${stat("❤️ 건강", S.health)}${stat("😊 행복", S.happy)}${stat("🧠 지능", S.smart)}${stat("✨ 매력", S.looks)}${stat("🤝 인맥", S.social)}${stat("💰 시작 자금", won(S.money))}
    </div>
    <div class="name-row">
      <label for="nameInput">✍️ 내 이름</label>
      <input id="nameInput" maxlength="10" placeholder="이름을 입력하세요 (최대 10자)" value="${esc(typedName)}">
    </div>
    <div class="row-btns">
      <button class="btn gray" id="reroll">🎲 다시 뽑기</button>
      <button class="btn" id="accept">이 인생으로 시작 →</button>
    </div>`;
  $("nameInput").oninput = (e) => (typedName = e.target.value);
  $("nameInput").onkeydown = (e) => { if (e.key === "Enter") $("accept").click(); };
  $("reroll").onclick = rollScreen;
  $("accept").onclick = () => {
    const name = $("nameInput").value.trim().slice(0, 10);
    if (!name) { $("nameInput").focus(); $("nameInput").classList.add("shake"); setTimeout(() => $("nameInput").classList.remove("shake"), 400); return; }
    S.name = name;
    localStorage.setItem("erica-game-name", name);
    deptScreen();
  };
}

// 이름 입력칸에 적은 내용은 '다시 뽑기'를 해도 유지돼요 (지난번 이름을 기억)
let typedName = localStorage.getItem("erica-game-name") || "";

// 사용자가 입력한 글자를 화면에 그대로 넣을 때 HTML로 해석되지 않게
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function deptScreen() {
  $("screen").innerHTML = `
    <div class="stage">${S.enrollAge}살 · 입학</div>
    <div class="event-title">🦁 한양대학교 ERICA 합격을 축하합니다!</div>
    <p>어느 학과에 입학할까요? <small class="muted">(2026학년도 모집단위 ${DEPTS.length}개)</small></p>
    <input id="deptSearch" type="search" placeholder="🔍 학과 검색 (예: 반도체, 디자인)" aria-label="학과 검색">
    <div id="deptGrid"></div>`;
  const render = () => {
    const q = $("deptSearch").value.trim();
    const grid = $("deptGrid");
    grid.innerHTML = "";
    const colleges = [...new Set(DEPTS.map((d) => d.college))];
    colleges.forEach((col) => {
      const list = DEPTS.map((d, i) => ({ d, i })).filter(({ d }) => d.college === col && (!q || d.name.includes(q) || col.includes(q)));
      if (!list.length) return;
      const sec = document.createElement("div");
      sec.className = "college-group";
      sec.innerHTML = `<h4>${col} <small>${list.length}</small></h4><div class="dept-grid"></div>`;
      list.forEach(({ d, i }) => {
        const b = document.createElement("button");
        b.className = "choice";
        b.innerHTML = `${d.icon} <b>${d.name}</b>${d.years ? ` <small>(${d.years}년제)</small>` : ""}${d.lions ? " <small>(2학년 때 전공 선택)</small>" : ""}`;
        b.onclick = () => { beginLife(i); playTurn(); };
        sec.querySelector(".dept-grid").appendChild(b);
      });
      grid.appendChild(sec);
    });
    if (!grid.children.length) grid.innerHTML = '<p class="muted">검색 결과가 없어요.</p>';
  };
  $("deptSearch").oninput = render;
  render();
}

// 지금 보고 있는 화면: "turn"(선택지) / "result"(결과) — 자동 모드로 넘길 때 필요해요
let UI = null;
const autoSwitchHtml = `<div class="auto-switch"><button type="button" id="toAuto">⚡ 지루하면? 남은 인생은 자동으로 넘기기</button></div>`;

function playTurn() {
  UI = "turn";
  saveGame();
  renderProfile();
  renderLog();
  const ev = nextEvent();
  const dots = Array.from({ length: turnsPerYear() }, (_, k) => k).map((k) => `<i class="${k < S.slot ? "done" : k === S.slot ? "now" : ""}"></i>`).join("");
  $("screen").innerHTML = `
    <div class="turn-head"><div class="stage">${S.age}살 · ${slotName()}</div><div class="dots">${dots}</div></div>
    ${kindTag(ev)}
    <div class="event-title">${val(ev.title, ev)}</div>
    <p>${val(ev.text, ev)}</p>
    ${chatBubbles(ev)}
    <div class="choices" id="choices"></div>
    ${autoSwitchHtml}`;
  $("toAuto").onclick = switchToAuto;
  visibleChoices(ev).forEach(({ c, i }, k) => {
    const p = c.custom ? undefined : probOf(c);
    const b = document.createElement("button");
    b.className = "choice";
    b.innerHTML = `<span><kbd class="key">${k + 1}</kbd> ${val(c.label)}</span>${p !== undefined ? ` <span class="pct">${p < 0.01 ? "<1" : Math.round(p * 100)}%</span>` : ""}`;
    b.onclick = () => showResult(resolve(ev, i));
    $("choices").appendChild(b);
  });
}

// 질문의 종류 표시: 📖 이야기 · ❓ 퀴즈 · ⚖️ 딜레마 · 💬 메시지 · 🎲 운명 · 🌟 인생의 순간
const KINDS = {
  story: "📖 이어지는 이야기", quiz: "❓ 퀴즈", dilemma: "⚖️ 딜레마", chat: "💬 메시지",
  luck: "🎲 운명의 장난", milestone: "🌟 인생의 순간", scene: "🎬 장면",
};
function kindTag(ev) {
  const k = ev.kind || (ev.arc ? "story" : null);
  return k && KINDS[k] ? `<span class="ev-kind ev-${k}">${KINDS[k]}</span>` : "";
}
// 카톡 대화처럼 보여주기: chat = [[보낸 사람, 내용], ...] (함수로 써도 돼요)
function chatBubbles(ev) {
  const chat = typeof ev.chat === "function" ? ev.chat(S) : ev.chat;
  if (!chat) return "";
  return `<div class="chat">${chat.map(([who, msg]) => `<div class="bubble"><b>${esc(who)}</b><span>${msg}</span></div>`).join("")}</div>`;
}

function showResult(r) {
  UI = "result";
  renderProfile();
  renderLog();
  if (S.dead) return ending();
  $("screen").innerHTML = `
    <div class="stage">${S.age}살 · ${slotName()}</div>
    <div class="result-msg ${r.rare ? "rare" : ""}">${r.p === undefined ? "📝" : r.ok ? "✅" : r.good ? "🎉" : "❌"} ${r.msg}</div>
    ${deltaChips(r.delta)}
    <div style="text-align:center;margin-top:18px">
      <button class="btn" id="nextBtn">${S.slot + 1 < turnsPerYear() ? "다음 ▶" : "1년 보내기 ⏩"}</button>
    </div>
    ${autoSwitchHtml}`;
  $("toAuto").onclick = switchToAuto;
  $("nextBtn").onclick = () => {
    const notes = advanceTurn();
    if (S.dead) { renderProfile(); return ending(); }
    (notes || []).forEach((n) => log(n));
    playTurn();
  };
}

function ending(opts = {}) {
  UI = null;
  const L = lifeSummary();
  saveRecord(L);
  if (!opts.auto || opts.fromManual) clearSave(); // 처음부터 자동 모드였다면 이어하던 인생을 건드리지 않아요
  log(`${L.age}살, ${L.cause === "노환" ? "가족들의 배웅 속에 편안히 눈을 감았다." : `${j(L.cause, "으로", "로")} 세상을 떠났다.`}`, true);
  renderProfile();
  renderLog();
  const legend = L.odds >= 8e9;
  $("screen").innerHTML = `
    <div class="ending">
      <div class="big">🕊️</div>
      <div class="event-title">${esc(S.name)}, ${S.enrollAge}살에 에리카에 입학해 ${L.age}살까지 살았습니다</div>
      <div class="summary">
        <div><small>최종 학력</small><b>${L.degree}</b></div>
        <div><small>마지막 직업</small><b>${L.lastJob}</b></div>
        <div><small>가족</small><b>${L.family}</b></div>
        <div><small>자녀</small><b>${L.kids}</b></div>
        <div><small>손주</small><b>${L.grandkids}명</b></div>
        <div><small>남긴 재산</small><b>${won(L.worth)}</b></div>
      </div>
      <div class="badges">${L.badges.map((b) => `<span>${b}</span>`).join("") || "<span>평범하지만 소중한 인생</span>"}</div>
      <div class="odds">당신의 인생은 약 <b>${koreanNumber(L.odds)}</b>분의 1</div>
      ${legend ? '<p class="rare">🌍 지구 인구 80억 명 중에서도 다시 나오기 어려운 인생이에요!</p>' : ""}
      ${opts.auto ? `<p class="muted">⚡ ${opts.fromManual ? `${opts.fromAge}살부터 자동 모드` : "자동 모드"} · ${opts.sec}초 동안 ${opts.fromManual ? `${S.turn - opts.fromTurn}번` : `${S.turn}번`}의 선택 · ${S.dept.name}</p>` : ""}
      <div class="row-btns"><button class="btn gray" id="shareBtn">📋 결과 복사하기</button>${opts.auto ? '<button class="btn auto" id="autoAgain">⚡ 한 번 더 자동</button>' : ""}<button class="btn" id="again">🔄 다시 태어나기</button></div>
    </div>`;
  $("again").onclick = startScreen;
  if ($("autoAgain")) $("autoAgain").onclick = startAuto;
  $("shareBtn").onclick = () => {
    const text = `🦁 에리카에서 살아남기 — ${S.name}의 인생
${S.enrollAge}살 ${S.dept.name} 입학 → ${L.age}살까지
🎓 ${L.degree} · 💼 ${L.lastJob}
👨‍👩‍👧 ${L.family} · 자녀 ${L.kids}
💰 ${won(L.worth)}
🏅 ${L.badges.join(" ")}
✨ 당신의 인생은 약 ${koreanNumber(L.odds)}분의 1
${location.href}`;
    navigator.clipboard.writeText(text).then(() => ($("shareBtn").textContent = "✅ 복사됐어요!"));
  };
}


// =====================================================================
// ⚡ 자동 모드 — 모든 선택을 운에 맡기고 한 인생을 30초 안에 끝까지
// =====================================================================
let AUTO = null;
const AUTO_DELAY = 170;      // 처음 화면을 보여주는 시간 (ms)
// 한 턴을 보여주는 시간: 이야기가 많은 대학·군대 시절은 천천히, 그 뒤는 빠르게 (한 인생은 보통 90~140턴)
const autoDelay = () => (["univ", "military"].includes(S.phase) ? 260 : 150);
const AUTO_LIMIT = 27000;    // 27초가 지나면 남은 인생을 한 번에 끝내서 30초를 넘기지 않아요

function startAuto() {
  stopAuto();
  rollLife();
  S.name = (typedName.trim() || pick(NAMES)).slice(0, 10);
  beginLife(Math.floor(Math.random() * DEPTS.length));
  runAuto(false);
}

// 직접 고르다가 지루하면: 지금 인생 그대로 남은 선택을 자동으로
function switchToAuto() {
  if (!S || S.dead || AUTO) return;
  if (!confirm("지금부터 남은 인생을 자동으로 진행할까요?\n중간에 '✋ 다시 직접 고르기'로 언제든 돌아올 수 있어요.")) return;
  if (UI === "result") {
    // 결과 화면이었다면 '다음'을 누른 것처럼 시간을 먼저 보내요 (같은 선택을 두 번 하지 않게)
    const notes = advanceTurn();
    if (S.dead) { renderProfile(); return ending(); }
    (notes || []).forEach((n) => log(n));
  }
  runAuto(true);
}

function runAuto(fromManual) {
  UI = "auto";
  AUTO = { elapsed: 0, timer: null, paused: false, last: null, fromManual, fromAge: S.age, fromTurn: S.turn };
  $("screen").innerHTML = `
    <div class="turn-head"><div class="stage">⚡ ${fromManual ? "남은 인생 자동 진행 중" : "자동 인생 진행 중"}</div><div class="auto-time" id="autoTime">0.0초</div></div>
    <div class="auto-bar"><i id="autoBar"></i></div>
    <div class="auto-now">
      <div class="stage" id="autoStage"></div>
      <div id="autoKind"></div>
      <div class="event-title" id="autoTitle">${fromManual ? "⚡ 자동 모드로 전환" : "🎒 입학"}</div>
      <div class="auto-pick" id="autoPick">${fromManual ? `${esc(S.name)}, ${S.age}살. 여기서부터는 운명에 맡긴다.` : `${esc(S.name)}의 인생이 시작됐다. ${S.enrollAge}살, ${S.dept.icon} ${S.dept.name}`}</div>
      <div class="result-msg" id="autoMsg">운명에 모든 선택을 맡긴다...</div>
    </div>
    <div class="row-btns">
      ${fromManual ? '<button class="btn gray" id="autoManual">✋ 다시 직접 고르기</button>' : '<button class="btn gray" id="autoStop">⏹️ 그만두기</button>'}
      <button class="btn gray" id="autoPause">⏸️ 일시정지</button>
      <button class="btn" id="autoRush">⏭️ 결과 바로 보기</button>
    </div>`;
  if ($("autoStop")) $("autoStop").onclick = () => { stopAuto(); startScreen(); };
  if ($("autoManual")) $("autoManual").onclick = () => { stopAuto(); playTurn(); };
  $("autoPause").onclick = () => {
    AUTO.paused = !AUTO.paused;
    $("autoPause").textContent = AUTO.paused ? "▶ 계속" : "⏸️ 일시정지";
    if (!AUTO.paused) autoTick();
    else clearTimeout(AUTO.timer);
  };
  $("autoRush").onclick = () => { AUTO.rush = true; clearTimeout(AUTO.timer); autoTick(); };
  renderProfile();
  renderLog();
  AUTO.timer = setTimeout(autoTick, AUTO_DELAY * 3);
}

function stopAuto() {
  if (AUTO && AUTO.timer) clearTimeout(AUTO.timer);
  AUTO = null;
}

// 한 턴: 이벤트 → 무작위 선택 → 결과 → 시간 흐름
function autoStep() {
  const ev = nextEvent();
  const vis = visibleChoices(ev);
  const { c, i } = pick(vis);
  const stage = `${S.age}살 · ${slotName()}`;
  const title = val(ev.title, ev);
  const r = resolve(ev, i);
  AUTO.last = { stage, title, label: val(c.label), r, kind: kindTag(ev) };
  if (!S.dead) { const notes = advanceTurn(); (notes || []).forEach((n) => log(n)); }
  if (!S.dead && S.age >= 120) die(S, "노환"); // 안전장치
}

function autoTick() {
  if (!AUTO || AUTO.paused) return;
  if (AUTO.rush || AUTO.elapsed >= AUTO_LIMIT) {
    let guard = 0;
    while (!S.dead && guard++ < 5000) autoStep();
  } else {
    autoStep();
    AUTO.elapsed += AUTO.wait || AUTO_DELAY;
  }
  if (S.dead) {
    const sec = (AUTO.elapsed / 1000).toFixed(1);
    const { fromManual, fromAge, fromTurn } = AUTO;
    stopAuto();
    renderProfile();
    return ending({ auto: true, sec, fromManual, fromAge, fromTurn });
  }
  if (AUTO.fromManual) saveGame();   // 직접 하던 인생은 자동 진행 중에도 저장 (창을 닫아도 이어하기)
  renderAuto();
  AUTO.wait = autoDelay();
  AUTO.timer = setTimeout(autoTick, AUTO.wait);
}

function renderAuto() {
  const L = AUTO.last;
  renderProfile();
  renderLog();
  $("autoTime").textContent = `${(AUTO.elapsed / 1000).toFixed(1)}초`;
  $("autoBar").style.width = `${Math.min(100, (AUTO.elapsed / 30000) * 100)}%`;
  if (!L) return;
  $("autoStage").textContent = L.stage;
  $("autoKind").innerHTML = L.kind;
  $("autoTitle").textContent = L.title;
  $("autoPick").textContent = `👉 ${L.label}`;
  $("autoMsg").textContent = `${L.r.p === undefined ? "📝" : L.r.ok ? "✅" : L.r.good ? "🎉" : "❌"} ${L.r.msg}`;
  $("autoMsg").className = `result-msg ${L.r.rare ? "rare" : ""}`;
}

// 키보드로 플레이: 숫자 1~9 = 선택지 고르기, Enter/Space = 다음으로
document.addEventListener("keydown", (e) => {
  if (!document.getElementById("screen") || ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) return;
  const n = Number(e.key);
  const choices = document.querySelectorAll("#choices .choice, #deptGrid .choice");
  if (n >= 1 && n <= choices.length) { e.preventDefault(); choices[n - 1].click(); return; }
  if (e.key === "Enter" || e.code === "Space") {
    const next = document.querySelector("#nextBtn, #accept, #autoRush, #rollBtn, #again");
    if (next) { e.preventDefault(); next.click(); }
  }
});

// 결과 화면의 능력치 변화 표시: ❤️ -5  😊 +3  💰 +300만원
function deltaChips(delta) {
  if (!delta || !Object.keys(delta).length) return "";
  const icons = { health: "❤️ 건강", happy: "😊 행복", smart: "🧠 지능", looks: "✨ 매력", social: "🤝 인맥", gpa: "🎓 학점", worth: "💰 자산" };
  return `<div class="deltas">${Object.entries(delta).map(([k, v]) => {
    const val = k === "worth" ? won(Math.abs(v)) : k === "gpa" ? Math.abs(v).toFixed(2) : Math.abs(v);
    return `<span class="${v > 0 ? "up" : "down"}">${icons[k]} ${v > 0 ? "+" : "-"}${val}</span>`;
  }).join("")}</div>`;
}

// ---------------- 명예의 전당 (이 브라우저에 저장) ----------------
const HOF_KEY = "erica-game-hof";
function loadHof() {
  return JSON.parse(localStorage.getItem(HOF_KEY) || '{"plays":0,"best":{},"badges":[]}');
}
function saveRecord(L) {
  const h = loadHof();
  h.plays++;
  const rec = { age: L.age, worth: L.worth, odds: L.odds, job: L.lastJob, dept: S.dept.name };
  if (!h.best.age || rec.age > h.best.age.age) h.best.age = rec;
  if (!h.best.worth || rec.worth > h.best.worth.worth) h.best.worth = rec;
  if (!h.best.odds || rec.odds > h.best.odds.odds) h.best.odds = rec;
  h.badges = [...new Set([...h.badges, ...L.badges])];
  localStorage.setItem(HOF_KEY, JSON.stringify(h));
}
function hallOfFame() {
  const h = loadHof();
  if (!h.plays) return "";
  const b = h.best;
  return `
    <div class="hof">
      <h3>🏆 명예의 전당 <small>${h.plays}번의 인생</small></h3>
      <div class="hof-grid">
        <div><small>🎂 최장수</small><b>${b.age.age}살</b><span>${b.age.dept}</span></div>
        <div><small>💰 최고 재산</small><b>${won(b.worth.worth)}</b><span>${b.worth.job}</span></div>
        <div><small>🍀 가장 희귀한 인생</small><b>${koreanNumber(b.odds.odds)}분의 1</b><span>${b.odds.dept}</span></div>
      </div>
      <div class="badges"><small>모은 업적 ${h.badges.length}개</small>${h.badges.map((x) => `<span>${x}</span>`).join("")}</div>
    </div>`;
}

// ---------------- 이어하기 (매 턴 자동 저장) ----------------
const SAVE_KEY = "erica-game-save";
function saveGame() {
  if (!S || S.dead || !S.dept) return;
  const data = { ...S, badges: [...S.badges], dept: S.dept.name, family: S.family.key };
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}
function loadGame() {
  const data = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
  if (!data) return false;
  data.badges = new Set(data.badges);
  data.name = data.name || "에리카인"; // 이름 기능 이전에 저장된 게임
  // 학과는 이름으로 저장해요. 학과 목록을 바꾸기 전(번호로 저장)의 게임도 이어할 수 있게 옛 목록으로 변환
  const LEGACY = ["컴퓨터학부 컴퓨터전공", "인공지능학과", "기계공학과", "건축학부 건축학전공", "약학과", "경영학부", "광고홍보학과", "융합디자인학부", "문화인류학과", "실용음악학과"];
  const deptName = typeof data.dept === "number" ? LEGACY[data.dept] : data.dept;
  data.dept = DEPTS.find((d) => d.name === deptName) || DEPTS[0];
  data.family = FAMILIES.find((f) => f.key === data.family);
  // 이야기 기능 이전에 저장된 게임: 단짝 동기와 진행 상황을 새로 만들어요
  data.f = data.f || { dream: pick(FRIEND_DREAMS) };
  data.friend = data.friend || pick(NAMES.filter((n) => n !== data.name));
  data.quietSeen = data.quietSeen || [];
  S = data;
  return true;
}
function hasSave() { return !!localStorage.getItem(SAVE_KEY); }
function savedAge() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)).age; } catch (e) { return "?"; } }
function clearSave() { localStorage.removeItem(SAVE_KEY); }

// 🐞 오류 신고에 붙일 지금 게임 상태
window.BugContext = () => {
  if (!S) return "시작 화면";
  const ev = document.querySelector("#screen .event-title");
  return [
    `${S.name} · ${S.age}살 · ${S.gender} · ${S.dept && S.dept.name} · ${S.phase} · ${S.turn}번째 선택 · 슬롯 ${S.slot}`,
    `화면: ${UI || "-"}${AUTO ? " (자동 모드)" : ""}${S.dead ? " · 사망" : ""}`,
    ev ? "지금 장면: " + ev.textContent.trim().slice(0, 120) : "",
    `능력치: 건강 ${S.health} 행복 ${S.happy} 지능 ${S.smart} 매력 ${S.looks} 인맥 ${S.social} · 돈 ${S.money}`,
    "최근 기록: " + S.log.slice(-4).map((l) => `${l.age}살 ${l.text}`).join(" / "),
  ].filter(Boolean).join("\n");
};

// 모든 함수가 준비된 뒤에 시작 화면을 띄워요
if (document.getElementById("screen")) startScreen();
