// Ascent: permanent hard-case regression suite. Rerun after every upgrade:  node --test tests/hard-cases.test.js
// Self-contained: it only uses ./helpers/harness (headless Chromium, app internals on window.__t).
//
// CATALOGUE
// Content and generators
//   HC-01 Listen and Repeat sets have 7 sentences, each longer than the last
//   HC-02 Timed drill plans fill exactly their planned number of questions
//   HC-03 Practice sessions never run longer than their planned length
//   HC-04 Generated GRE Quant questions (2,200 per topic and difficulty) are well formed and correctly answered
//   HC-05 Data Interpretation tables and explanations never show floating-point noise (e.g. 154.00000000000003)
//   HC-06 Data Interpretation "greatest percent increase" always has one clear, positive winner
//   HC-07 Quadratic equations are written cleanly (no "1x", no "+ −")
//   HC-08 The data-list generator never returns a broken list, and question generation falls back cleanly
//   HC-09 Multiple-choice versions of numeric answers always have 5 unique, valid options including the answer
//   HC-10 Half-number answers (like a median of 12.5) get believable half-number distractors
//   HC-11 Complete the Words paragraphs are 70-100 words long, as the task description says
//   HC-12 Complete the Words blanks are whole words, never part of a contraction
//   HC-13 Build a Sentence keeps names and days capitalized in the word pool
//   HC-14 No bank Build a Sentence item wrongly lowercases a name or day at the start
// GRE flows
//   HC-15 The timed Verbal drill has the 12 questions its card promises
//   HC-16 Ending a drill early says "when you ended the drill", never "when time ran out"
//   HC-17 Running out of time finishes a drill exactly once; a late click is not recorded
//   HC-18 Timed essay drill keeps the typed essay when time runs out or the drill is ended; time-up vs ended-early wording is right
//   HC-19 Numeric entry accepts the app's own minus sign "−10"
//   HC-20 Numeric entry never grades malformed input (1/0, abc, 1/2/3, 12abc, 2-3, 1.2.3, 1,5) as correct
//   HC-21 Typing "abc" asks for a number and keeps the question open; the right answer is then accepted
//   HC-22 The numeric answer box lets phone users type a minus sign
// TOEFL flows
//   HC-23 Listening placement plays the audio only once and keeps the transcript hidden
//   HC-24 The timed listening drill plays the audio only once
//   HC-25 Listening practice can replay audio and reveals the transcript after checking
//   HC-26 Every Complete the Words item shows 10 blanks and accepts all correct words
//   HC-27 Every Build a Sentence item: right order scores 1, wrong order scores 0
//   HC-28 Build a Sentence with two identical chips accepts them in either order
//   HC-29 Listen and Repeat without audio: sentence shown then hidden; exact answer 5/5, partial lower, word diff
//   HC-30 Interview: word counter, 5-word minimum, timer starts on typing, self-check without Claude
//   HC-31 Interview timer shows "Time's up" after 45 seconds
//   HC-32 Reading drill review shows the correct words for Complete the Words
//   HC-33 Ending a listening drill early does not claim time ran out
//   HC-34 Speaking drill is 7 repeat sentences then 4 interview questions, each from one set, in order
//   HC-35 Full journey: new TOEFL user through placement, practice and a drill with no errors or bad text
// Saving and settings
//   HC-36 Reloading during placement returns to onboarding, not a half-placed map
//   HC-37 Garbage saved data boots to the exam picker and the app still works
//   HC-38 Bare saved data {"v":2} doesn't crash when an exam is chosen
//   HC-39 Partial saved data with GRE placed still shows a usable screen
//   HC-40 An old (v1) save upgrades with mastery, dates and placement carried over
//   HC-41 Old (v1) practice log entries show real station names
//   HC-42 An old (v1) save with a broken log entry still boots
//   HC-43 A malicious name is shown as text in the hero and settings, never run
//   HC-44 A malicious goal target in restored text is never run
//   HC-45 Restoring partial progress doesn't break the app
//   HC-46 Restoring progress with no exam set lands on a usable GRE home screen
//   HC-47 Copy progress with the clipboard blocked or missing puts the text in the box
//   HC-48 Reset needs two clicks and returns to the exam picker
//   HC-49 Switching exams keeps each exam's progress
//   HC-50 GRE goal targets are clamped and rounded
//   HC-51 A test date tomorrow says "1 day" and paces over 1 week
//   HC-52 A past test date is not reported as test day; pacing stays at least 1 week
//   HC-53 A far-future test date clamps to 52 weeks and labels weeks sensibly
//   HC-54 An invalid test date string falls back to a sane pace
//   HC-55 A non-string test date in saved data doesn't crash home
//   HC-56 The streak counts consecutive days ending today or yesterday; a gap breaks it
//   HC-57 Streak and daily snapshot are right around local midnight
//   HC-58 The history chart draws with 0, 1, 2 and 305 points
//   HC-59 Snapshots keep one entry per day per exam; history is capped at 300
//   HC-60 The practice-days list is capped at 400
//   HC-61 Home layout fits at 360, 768, 1280 and 1920 px (no overflow or overlaps)
//   HC-62 Settings, onboarding and the exam guide fit a 360 px phone
//   HC-63 Resizing the window redraws the route without errors
// Scoring
//   HC-64 Listen and Repeat: number words like "thirty" match "30"
//   HC-65 Listen and Repeat: one wrong word is penalized once, not twice
//   HC-66 Listen and Repeat: "I'm" vs "I am" counts as a minor change
//   HC-67 Listen and Repeat: the word-by-word highlight stays aligned for every bank sentence
//   HC-68 Listen and Repeat: digits for number words score 5, extra words lower the score, empty scores 0
//   HC-69 Practice essay handles odd Claude grades (7, -1, "4.5", 4.3, missing fields, NaN, null)
//   HC-70 Essay drill handles odd Claude grades without "undefined" in the review
//   HC-71 Non-text summary or fixes from Claude never render as [object Object]
//   HC-72 An unscored GRE essay drill is not logged or summarized as 0%
//   HC-73 TOEFL Writing drill without Claude: perfect sentences = 100% / 6.0 · C2, with a note that 2 responses weren't scored
//   HC-74 TOEFL Speaking drill without Claude: unscored interview answers don't count as 0
//   HC-75 Out-of-range or non-numeric mastery in saved data never shows NaN or values outside 0-100
//   HC-76 NaN mastery in memory does not render NaN
//   HC-77 The study plan gives 3 distinct topics from the current exam and skips mastered ones
//   HC-78 The route map includes every topic exactly once for both exams

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { openApp, closeBrowser, placedState, KEY, ROOT } = require("./helpers/harness");

global.window = global.window || {};
require(path.join(ROOT, "bank.js"));
const BANK = global.window.BANK;

// ===================================================================================
// Shared helpers
// ===================================================================================
const NOW = "2026-12-04T10:00:00"; // local time inside the browser
const GRE_NODES = 11, TOEFL_NODES = 12;

const ESSAY = "I agree with the statement in part, because preserving history gives people a shared identity, " +
  "yet new construction meets real needs such as housing and schools. For example, my city restored an old mill " +
  "and also built a library, and both choices made the town better for everyone who lives there today.";
const LONG = ("I think this is a really important question for students today, and I want to explain my view clearly. " +
  "First, it helps people manage their time and learn new tools. Second, it gives them practice for real jobs. " +
  "For example, my cousin took an online class last year and said it taught her to plan every week carefully. " +
  "Some classmates worry that it is isolating, but good courses include group projects and video meetings. " +
  "So overall I believe the benefits are larger than the costs for most students at university.");

const sleep = ms => new Promise(r => setTimeout(r, ms));
const uniq = a => new Set(a).size === a.length;
const nWords = s => s.trim().split(/\s+/).length;
const ev = (a, f, arg) => a.page.evaluate(f, arg);
const mainText = a => a.page.innerText("#main");
const allText = a => a.page.textContent("#main"); // includes closed <details> bodies
const h1 = a => a.page.textContent("#main h1");
const heroP = a => a.page.textContent(".hero p");
const goHomeState = a => ev(a, () => JSON.parse(JSON.stringify(window.__t.S)));
function noErrors(a) { assert.deepEqual(a.errors, [], "JS errors: " + a.errors.join("\n")); }
async function noJunk(a, where = "") {
  const t = await allText(a);
  for (const bad of ["undefined", "NaN", "[object Object]"]) assert.ok(!t.includes(bad), `"${bad}" visible ${where}: ` + t.slice(0, 300));
}
// no page errors and no junk in visible text
async function clean(a, label = "") {
  assert.deepEqual(a.errors, [], "JS errors in " + label + ": " + a.errors.join("\n"));
  const t = await mainText(a);
  assert.doesNotMatch(t, /undefined|NaN|\[object Object\]/, "bad text in " + label + ": " + t.slice(0, 300));
}
async function withApp(opts, fn) {
  const a = await openApp(opts);
  try { await fn(a); } finally { await a.close(); }
}
// like withApp, but the body may replace the app (reboot); it returns the app to close
async function withApps(opts, fn) {
  let a = await openApp(opts);
  try { a = await fn(a); } finally { await a.close().catch(() => {}); }
}
// "Reload" = boot a new page from exactly what the app saved (page.reload() with the harness's seeded
// init script is flaky in headless Chromium).
async function reboot(a, opts = {}) {
  const raw = await a.page.evaluate(k => localStorage.getItem(k), KEY);
  await a.close();
  return openApp({ ...opts, rawState: raw });
}
const dayStr = (base, off) => { const d = new Date(base); d.setDate(d.getDate() + off); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const bothPlaced = (mg = 40, mt = 70) => { const S = placedState("GRE", mg); const T = placedState("TOEFL", mt); Object.assign(S.m, T.m); S.placed.TOEFL = true; return S; };

// One shared GRE page for the pure in-page checks (generators, scoring functions, numeric parsing).
let shared = null;
async function page() {
  if (!shared) shared = await openApp({ state: placedState("GRE", 50) });
  return shared.page;
}
test.after(async () => { if (shared) await shared.close(); await closeBrowser(); });

// ---------- GRE page helpers: find the live item and answer it through the DOM ----------
const GRE_HELPERS = `(() => {
  const t = window.__t;
  ["G","MSQ"].forEach(o => Object.keys(t[o]).forEach(k => { const f = t[o][k]; t[o][k] = function(d){ const r = f.call(this, d); if (r) window.__lastGen = r; return r; }; }));
  window.__item = () => {
    const v = t.view;
    if (v === "sess") return t.SE.q[t.SE.i];
    if (v === "sim") return t.SM.q[t.SM.i].it;
    return null;
  };
  window.__plan = (correct) => {
    const it = window.__item();
    if (!it) return {kind: "none"};
    const n = (it.o || []).length;
    if (it.t === "wr") return {kind: "wr"};
    if (it.t === "num") return {kind: "num", value: String(correct ? it.a : it.a + 7)};
    if (it.t === "mc") return {kind: "click", sels: ['.opt[data-o="' + (correct ? it.a : (it.a + 1) % n) + '"]']};
    if (it.t === "se") {
      const pick = correct ? it.a : [...Array(n).keys()].filter(i => !it.a.includes(i)).slice(0, 2);
      return {kind: "click", sels: pick.map(i => '.opt[data-o="' + i + '"]')};
    }
    if (it.t === "ms") {
      const pick = correct ? it.a : [[...Array(n).keys()].find(i => !it.a.includes(i))];
      return {kind: "click", sels: pick.map(i => '.opt[data-o="' + i + '"]')};
    }
    if (it.t === "tc") return {kind: "click", sels: it.bl.map((b, bi) => '.tco[data-b="' + bi + '"][data-o="' + (correct || bi > 0 ? it.a[bi] : (it.a[bi] + 1) % b.length) + '"]')};
    return {kind: "unknown", t: it.t};
  };
})()`;
async function openGre(opts) { const a = await openApp(opts); await a.page.evaluate(GRE_HELPERS); return a; }
async function answer(a, correct = true, essay = ESSAY) {
  const plan = await ev(a, c => window.__plan(c), correct);
  if (plan.kind === "click") for (const s of plan.sels) await a.page.click(s);
  else if (plan.kind === "num") await a.page.fill("#numIn", plan.value);
  else if (plan.kind === "wr") await a.page.fill("#say", essay);
  else throw new Error("cannot answer: " + JSON.stringify(plan));
  await a.page.click("#go");
  if (plan.kind !== "wr" && (await a.page.locator("#go").count()) && (await a.page.textContent("#go")) === "Continue") await a.page.click("#go");
  return plan;
}

// ---------- TOEFL page helpers ----------
const TOEFL_HELPERS = `(() => {
  window.__cur = () => { const T = window.__t;
    if (T.view === "place") { const id = [...T.PL.used].pop(); return BANK.I.find(i => i.id === id); }
    if (T.view === "sess") return T.SE.q[T.SE.i];
    if (T.view === "sim") return T.SM.q[T.SM.i] && T.SM.q[T.SM.i].it;
    return null; };
  window.__fill = (el, v) => { el.value = v; el.dispatchEvent(new Event("input")); };
  window.__answer = (good) => {
    const it = __cur(), q = s => document.querySelector(s);
    if (it.t === "mc") { const o = good ? it.a : (it.a + 1) % it.o.length; q('.opt[data-o="' + o + '"]').click(); }
    else if (it.t === "ms" || it.t === "se") { const os = good ? it.a : it.o.map((_, i) => i).filter(i => !it.a.includes(i)).slice(0, it.t === "se" ? 2 : 1); os.forEach(o => q('.opt[data-o="' + o + '"]').click()); }
    else if (it.t === "cw") document.querySelectorAll(".cwi").forEach((x, i) => __fill(x, good ? it._blanks[i] : "qq"));
    else if (it.t === "bs") { const ord = [...Array(it._toks.length).keys()]; if (!good) ord.reverse(); ord.forEach(i => q('#pool .chipw[data-w="' + i + '"]').click()); }
    else if (it.t === "rp") __fill(q("#say"), good ? it.q : "um");
    else if (it.t === "iv" || it.t === "wr") __fill(q("#say"), ${JSON.stringify(LONG)});
    q("#go").click();
  };
  window.__only = (n, id) => { window.__bankAll = window.__bankAll || BANK.I.slice(); BANK.I.splice(0, BANK.I.length, ...window.__bankAll.filter(i => i.n !== n || i.id === id)); };
})()`;
async function boot(opts = {}) { const a = await openApp(opts); await a.page.evaluate(TOEFL_HELPERS); return a; }
async function runPlacement(a, mode) {
  let guard = 0;
  while (!(await a.page.$("#toMap"))) {
    if (mode === "idk") await a.page.click("#idk");
    else await ev(a, g => __answer(g), mode === "good");
    if (++guard > 30) throw new Error("placement loop");
  }
}
async function runDrill(a, sid, good) {
  await ev(a, s => window.__t.startSim(s), sid);
  let guard = 0;
  while (await ev(a, () => !window.__t.SM.over)) { await ev(a, g => __answer(g), good); if (++guard > 30) throw new Error("drill loop"); }
  await a.page.waitForSelector("#again");
}
async function accelerateTimers(a) { await ev(a, () => { const o = window.setInterval; window.setInterval = (f, ms) => o(f, ms === 1000 ? 2 : ms); }); }

// ===================================================================================
// Content and generators
// ===================================================================================

// Faithful copy of mountItem's Complete the Words parsing (app.js, t==="cw" branch).
function cwParse(q) {
  const sents = q.match(/[^.!?]+[.!?]+\s*/g) || [q];
  let wi = 0; const blanks = [], words = [];
  sents.slice(1).join("").split(/(\s+)/).forEach(tok => {
    const m = tok.match(/^([A-Za-z]+)(.*)$/);
    if (m) { wi++; if (wi % 2 === 0 && m[1].length >= 2 && blanks.length < 10) { const w = m[1], keep = Math.ceil(w.length / 2); blanks.push(w.slice(keep)); words.push({ w, tail: m[2] }); } }
  });
  return { first: sents[0], blanks, words };
}

test("HC-01 Listen and Repeat sets have 7 sentences, each longer than the last", () => {
  const sets = {};
  BANK.I.filter(i => i.n === "ts.rp").forEach(i => (sets[i.s] = sets[i.s] || []).push(i));
  assert.ok(!sets.undefined, "rp item without set");
  const bad = [];
  for (const [s, a] of Object.entries(sets)) {
    if (a.length !== 7) bad.push(`${s}: ${a.length} sentences`);
    for (let k = 1; k < a.length; k++) {
      if (nWords(a[k].q) <= nWords(a[k - 1].q)) bad.push(`${s}: ${a[k - 1].id} (${nWords(a[k - 1].q)} words) → ${a[k].id} (${nWords(a[k].q)} words)`);
    }
  }
  assert.deepEqual(bad, []);
});

test("HC-02 Timed drill plans fill exactly their planned number of questions", async () => {
  const p = await page();
  const res = await p.evaluate(() => {
    const t = window.__t, out = [];
    for (const [sid, cfg] of Object.entries(t.SIM)) {
      for (const [k, n] of cfg.plan) {
        let max = 0, min = 1e9;
        for (let r = 0; r < 60; r++) for (let d = 1; d <= 3; d++) { const c = t.queueFor(k, n, d).length; max = Math.max(max, c); min = Math.min(min, c); }
        if (min < n || max > n) out.push(`${sid} ${k}: plan ${n}, got ${min}..${max}`);
      }
    }
    return out;
  });
  assert.deepEqual(res, []);
});

test("HC-03 Practice sessions never run longer than their planned length", async () => {
  const p = await page();
  const res = await p.evaluate(() => {
    const t = window.__t, out = [];
    t.SK.forEach(s => s.nodes.forEach(([n]) => { const k = s.id + "." + n; let max = 0; for (let r = 0; r < 40; r++) for (let d = 1; d <= 3; d++) max = Math.max(max, t.queueFor(k, t.SESSN[n], d).length); if (max > t.SESSN[n]) out.push(`${k}: SESSN ${t.SESSN[n]}, up to ${max}`); }));
    return out;
  });
  assert.deepEqual(res, []);
});

// Runs inside the page. Returns a de-duplicated list of failure messages with one sample each.
function generatorAudit(N) {
  const t = window.__t, fails = {};
  const strip = s => String(s).replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const num = s => +String(s).replace(/−/g, "-");
  const fail = (key, it) => { if (!fails[key]) fails[key] = { n: 0, sample: JSON.stringify({ q: strip(it.q || "").slice(0, 300), qc: it.qc, o: it.o, a: it.a, x: strip(it.x || "").slice(0, 300) }) }; fails[key].n++; };
  const garbage = /\d\.\d*?(0000\d|9999\d)/;
  const correctVal = it => it.t === "num" ? it.a : (it.fiveChoice ? num(it.o[it.a]) : null);
  const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
  const units = (b, n) => Number(BigInt(b) ** BigInt(n) % 10n);
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  function uniqA(a) { return new Set(a).size === a.length; }

  function check(n, d, it) {
    const text = [it.q, it.x, ...(it.o || []), it.qc && it.qc.A, it.qc && it.qc.B, it.qc && it.qc.c].filter(v => v != null).map(strip).join(" | ");
    if (/NaN|undefined|Infinity|−-|\+ -|\+ −|− −/.test(text)) fail(`${n}: bad token in text`, it);
    if (garbage.test(text)) fail(`${n}: float garbage in text`, it);
    if (it.t === "num") { if (!Number.isFinite(it.a)) fail(`${n}: non-finite answer`, it); if (garbage.test(String(it.a))) fail(`${n}: float garbage in answer`, it); }
    if (it.t === "mc") {
      if (!(Number.isInteger(it.a) && it.a >= 0 && it.a < it.o.length)) fail(`${n}: mc answer index invalid`, it);
      if (new Set(it.o).size !== it.o.length) fail(`${n}: mc options not unique`, it);
      if (it.fiveChoice && it.o.length !== 5) fail(`${n}: fiveChoice with ${it.o.length} options`, it);
    }
    if (it.t === "ms") {
      if (!it.a.length || it.a.length >= it.o.length) fail(`${n}: ms answer count ${it.a.length}/${it.o.length}`, it);
      if (new Set(it.o).size !== it.o.length) fail(`${n}: ms options not unique`, it);
    }
    if (!["num", "mc", "ms"].includes(it.t)) fail(`${n}: unknown type ${it.t}`, it);

    // independent recomputation of the answer
    const q = strip(it.q || ""), v = correctVal(it);
    let m;
    const expect = (name, want) => { if (v == null || !near(v, want, 1e-6)) fail(`${n}: wrong answer (${name})`, it); };
    if ((m = q.match(/^What is (\d+)% of (\d+)\?/))) expect("percent", +m[1] * +m[2] / 100);
    else if ((m = q.match(/least common multiple of (\d+) and (\d+)/))) expect("LCM", +m[1] * +m[2] / gcd(+m[1], +m[2]));
    else if ((m = q.match(/units digit of (\d+)\s*(\d+)/))) expect("units digit", units(+m[1], +m[2]));
    else if ((m = q.match(/^If (\d+)x \+ (\d+) = (\d+), what/))) expect("linear", (+m[3] - +m[2]) / +m[1]);
    else if ((m = q.match(/2x \+ 3y = (\d+) and 3x \+ 2y = (\d+)/))) { const A = +m[1], B = +m[2], x = (3 * B - 2 * A) / 5, y = (3 * A - 2 * B) / 5; expect("system", x + y); }
    else if ((m = q.match(/The equation x²(.*?) = 0 has two/))) {
      const rest = m[1];
      if (/\b1x|\+ −|− −|^\S/.test(rest)) fail(`${n}: quadratic formatting`, it);
      let b = 0, c = 0; const re = / ([+−]) (\d*)(x?)/g; let k;
      while ((k = re.exec(rest))) { const s = k[1] === "−" ? -1 : 1, val = k[2] === "" ? 1 : +k[2]; if (k[3]) b = s * val; else c = s * val; }
      const disc = b * b - 4 * c;
      if (disc <= 0) fail(`${n}: quadratic without two roots`, it); else expect("quadratic", Math.sqrt(disc));
    }
    else if ((m = q.match(/rectangle is (\d+) cm long and (\d+) cm wide/))) expect("perimeter", 2 * (+m[1] + +m[2]));
    else if ((m = q.match(/legs of length (\d+) and (\d+)/))) expect("hypotenuse", Math.hypot(+m[1], +m[2]));
    else if ((m = q.match(/circumference of (\d+)π/))) expect("circle", (+m[1] / 2) ** 2);
    else if ((m = q.match(/inscribed in a circle of radius (\d+)/))) expect("inscribed square", 2 * (+m[1]) ** 2);
    else if ((m = q.match(/arithmetic mean of ([\d, ]+)\?/))) { const xs = m[1].split(",").map(Number); expect("mean", xs.reduce((a, b) => a + b, 0) / xs.length); }
    else if ((m = q.match(/median of ([\d, ]+)\?/))) { const xs = m[1].split(",").map(Number).sort((a, b) => a - b), L = xs.length; expect("median", L % 2 ? xs[(L - 1) / 2] : (xs[L / 2 - 1] + xs[L / 2]) / 2); }
    else if ((m = q.match(/average of (\d+) numbers is (\d+)\. When one number is removed, the average of the remaining (\d+) numbers is (\d+)/))) {
      if (+m[3] !== +m[1] - 1) fail(`${n}: removed-number counts inconsistent`, it);
      expect("removed", +m[1] * +m[2] - +m[3] * +m[4]);
    }
    else if ((m = q.match(/factors of (\d+)\?/))) {
      const N = +m[1], want = it.o.map((o, i) => N % +o === 0 ? i : -1).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (factors)`, it);
    }
    else if ((m = q.match(/x is an integer and (\d+) < 2x − 1 < (\d+)/))) {
      const a = +m[1], b = +m[2], want = it.o.map((o, i) => { const x = +o; return a < 2 * x - 1 && 2 * x - 1 < b ? i : -1; }).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (integer inequality)`, it);
    }
    else if ((m = q.match(/sides of a triangle have lengths (\d+) and (\d+)/))) {
      const a = +m[1], b = +m[2], want = it.o.map((o, i) => { const c = +o; return c > Math.abs(a - b) && c < a + b ? i : -1; }).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (triangle third side)`, it);
    }
    else if ((m = q.match(/List L: ([\d, ]+)/))) {
      const xs = m[1].split(",").map(Number), mean = xs.reduce((a, b) => a + b, 0) / xs.length;
      const want = it.o.map((o, i) => +o > mean ? i : -1).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (above mean)`, it);
      if (!uniqA(it.o.map(Number)) || it.o.some(o => !xs.includes(+o))) fail(`${n}: above-mean options not from list`, it);
    }
    else if (it.qc) {
      const pm = s => { const r = String(s).match(/^(\d+)% of (\d+)$/); return r ? +r[1] * +r[2] / 100 : null; };
      const A = pm(it.qc.A), B = pm(it.qc.B);
      if (A != null && B != null) { const want = A > B ? 0 : A < B ? 1 : 2; if (it.a !== want) fail(`${n}: wrong answer (QC percent compare)`, it); }
      if (it.o.length !== 4 || it.o[3] !== "The relationship cannot be determined from the information given") fail(`${n}: QC options`, it);
    }
    else if (n === "di") checkDI(d, it);
    else fail(`${n}: template not recognized by test`, it);
  }
  function checkDI(d, it) {
    const rows = [...String(it.q).matchAll(/<tr><td>([A-Za-z]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(r => ({ n: r[1], y1: +r[2], y2: +r[3], raw2: r[3] }));
    if (rows.length !== 4) return fail(`di: table has ${rows.length} rows`, it);
    rows.forEach(r => { if (!/^\d+$/.test(r.raw2)) fail(`di: table cell not a clean integer`, it); });
    const pct = r => (r.y2 - r.y1) / r.y1 * 100;
    const q = strip(it.q);
    let m;
    if ((m = q.match(/enrollment in ([A-Za-z]+) change from 2024 to 2025/))) { const r = rows.find(x => x.n === m[1]); if (!near(it.a, pct(r), 1e-6)) fail("di: wrong answer (percent change)", it); }
    else if (/greatest percent increase/.test(q)) {
      const best = Math.max(...rows.map(pct)), winners = rows.filter(r => near(pct(r), best, 1e-6));
      if (winners.length !== 1) fail("di: greatest percent increase is tied", it);
      if (!(best > 0)) fail("di: 'greatest percent increase' has no increase at all", it);
      if (!winners.some(w => w.n === it.o[it.a])) fail("di: wrong answer (greatest increase)", it);
      if (new Set(it.o).size !== 4 || !rows.every(r => it.o.includes(r.n))) fail("di: options are not the 4 departments", it);
    }
    else if ((m = q.match(/In 2025, enrollment in ([A-Za-z]+) was approximately what percent/))) {
      const r = rows.find(x => x.n === m[1]), tot = rows.reduce((s, x) => s + x.y2, 0);
      if (!near(it.a, Math.round(r.y2 / tot * 100), 1e-9)) fail("di: wrong answer (share)", it);
    }
    else fail("di: template not recognized", it);
  }

  for (const n of ["ar", "al", "ge", "da", "qc", "di"]) for (let d = 1; d <= 3; d++) for (let i = 0; i < N; i++) {
    let it;
    try { it = t.genQ(n, d); } catch (e) { fail(`${n}: genQ threw ${e.message}`, {}); continue; }
    try { check(n, d, it); } catch (e) { fail(`${n}: checker threw ${e.message}`, it); }
  }
  return Object.entries(fails).map(([k, v]) => `${k} ×${v.n}: ${v.sample}`);
}

test("HC-04 Generated GRE Quant questions (2,200 per topic and difficulty) are well formed and correctly answered", async () => {
  const p = await page();
  const fails = await p.evaluate(`(${generatorAudit.toString()})(2200)`);
  assert.deepEqual(fails, []);
});

test("HC-05 Data Interpretation tables and explanations never show floating-point noise", async () => {
  const p = await page();
  const bad = await p.evaluate(() => {
    const out = new Set();
    for (let i = 0; i < 3000; i++) {
      const it = window.__t.genDI(1 + (i % 3));
      for (const m of it.q.matchAll(/<td>([\d.]+)<\/td>/g)) if (!/^\d+$/.test(m[1])) out.add("cell " + m[1]);
      const noise = (it.q + " " + it.x).match(/\d+\.\d{5,}/g); if (noise) noise.forEach(x => out.add(x));
    }
    return [...out].slice(0, 10);
  });
  assert.deepEqual(bad, []);
});

test("HC-06 Data Interpretation \"greatest percent increase\" always has one clear, positive winner", async () => {
  const p = await page();
  const res = await p.evaluate(() => {
    let tie = 0, noInc = 0, sample = null;
    for (let i = 0; i < 20000; i++) {
      const it = window.__t.genDI(2);
      const ps = [...it.x.matchAll(/([A-Za-z]+) \+?(-?\d+)%/g)].map(m => +m[2]);
      const best = Math.max(...ps);
      if (ps.filter(v => v === best).length > 1) { tie++; sample = sample || it.x; }
      if (best <= 0) { noInc++; sample = sample || it.x; }
    }
    return { tie, noInc, sample };
  });
  assert.deepEqual({ tie: res.tie, noInc: res.noInc }, { tie: 0, noInc: 0 }, res.sample);
});

test("HC-07 Quadratic equations are written cleanly (no \"1x\", no \"+ −\")", async () => {
  const p = await page();
  const bad = await p.evaluate(() => {
    const out = new Set();
    for (let i = 0; i < 4000; i++) {
      const it = window.__t.G.al(3); const m = it.q.match(/x²(.*?) = 0/); if (!m) continue;
      if (!/^( [+−] \d*x)?( [+−] \d+)?$/.test(m[1]) || /\b1x|\+ −/.test(m[1])) out.add(it.q);
      if (/\(x − 0\)|\(x \+ 0\)/.test(it.x)) out.add("explanation: " + it.x);
    }
    return [...out].slice(0, 5);
  });
  assert.deepEqual(bad, []);
});

test("HC-08 The data-list generator never returns a broken list, and question generation falls back cleanly", async () => {
  const p = await page();
  const r = await p.evaluate(() => { let nulls = 0; for (let i = 0; i < 5000; i++) if (window.__t.MSQ.da() === null) nulls++; let ok = true; for (let i = 0; i < 3000; i++) { const it = window.__t.genQ("da", 2); if (!it || !it.t) ok = false; } return { nulls, ok }; });
  assert.ok(r.ok);
});

test("HC-09 Multiple-choice versions of numeric answers always have 5 unique, valid options including the answer", async () => {
  const p = await page();
  const bad = await p.evaluate(() => {
    const out = [];
    // negative answers occur: genQ('da',3) "removed number" can be negative (e.g. 77 − 84 = −7)
    const vals = [0, 1, 2, 3, 4, 5, 6, 9, 10, 12, 25, 100, 0.5, 1.5, 2.5, 12.5, 20.5, 0.25, 0.75, 3.75, 33.33, -2, -7, -11];
    for (const a of vals) for (let r = 0; r < 50; r++) {
      const it = window.__t.toMC({ t: "num", q: "?", a });
      const o = it.o.map(Number);
      if (it.o.length !== 5) { out.push(`a=${a}: ${it.o.length} options ${it.o}`); break; }
      if (new Set(it.o).size !== 5) { out.push(`a=${a}: duplicate options ${it.o}`); break; }
      if (o[it.a] !== a) { out.push(`a=${a}: answer index wrong ${it.o}[${it.a}]`); break; }
      if (o.some(v => (v < 0 && a >= 0) || !Number.isFinite(v))) { out.push(`a=${a}: bad option ${it.o}`); break; }
    }
    return out;
  });
  assert.deepEqual(bad, []);
});

test("HC-10 Half-number answers (like a median of 12.5) get believable half-number distractors", async () => {
  const p = await page();
  const bad = await p.evaluate(() => {
    const out = new Set();
    // a median of integers is always a whole or half number, so quarter values give the answer away
    for (const a of [12.5, 20.5, 7.5]) for (let r = 0; r < 200; r++) {
      const it = window.__t.toMC({ t: "num", q: "?", a });
      it.o.forEach(o => { if (!Number.isInteger(+o * 2)) out.add(`a=${a}: ${it.o.join(", ")}`); });
    }
    return [...out].slice(0, 3);
  });
  assert.deepEqual(bad, []);
});

test("HC-11 Complete the Words paragraphs are 70-100 words long, as the task description says", () => {
  const cws = BANK.I.filter(i => i.t === "cw");
  assert.ok(cws.length > 0);
  const bad = cws.map(it => [it.id, nWords(it.q)]).filter(([, wc]) => wc < 70 || wc > 100).map(([id, wc]) => `${id}: ${wc} words`);
  assert.deepEqual(bad, []);
});

test("HC-12 Complete the Words blanks are whole words, never part of a contraction", () => {
  const bad = [];
  for (const it of BANK.I.filter(i => i.t === "cw")) for (const { w, tail } of cwParse(it.q).words) if (tail && !/^[.,;:!?)"”]*$/.test(tail)) bad.push(`${it.id}: blank in "${w}${tail}"`);
  assert.deepEqual(bad, []);
});

test("HC-13 Build a Sentence keeps names and days capitalized in the word pool", async () => {
  const p = await page();
  const r = await p.evaluate(() => { const s = window.__t.bsShow; return [s("Mia asked", false, 0), s("Monday", false, 0), s("Economics 201", false, 0), s("Professor Lee", false, 0)]; });
  assert.deepEqual(r, ["Mia asked", "Monday", "Economics 201", "Professor Lee"]);
});

test("HC-14 No bank Build a Sentence item wrongly lowercases a name or day at the start", async () => {
  const p = await page();
  const bss = BANK.I.filter(i => i.t === "bs");
  const res = await p.evaluate(items => items.map(it => { const { toks } = window.__t.bsChunks(it); return { id: it.id, raw: toks[0], shown: window.__t.bsShow(toks[0], false, 0) }; }), bss);
  const proper = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Mia|Professor|Dr|Economics)\b/;
  assert.deepEqual(res.filter(r => proper.test(r.raw) && r.shown !== r.raw).map(r => r.id), []);
});

// ===================================================================================
// GRE flows
// ===================================================================================

test("HC-15 The timed Verbal drill has the 12 questions its card promises", async () => {
  const a = await openGre({ state: placedState("GRE", 50) });
  const lens = [];
  for (let i = 0; i < 8; i++) { await ev(a, () => window.__t.startSim("gv")); lens.push(await ev(a, () => window.__t.SM.q.length)); }
  assert.match(await ev(a, () => window.__t.SIM.gv.note), /^12 questions/);
  assert.deepEqual(lens, lens.map(() => 12), "drill lengths: " + lens.join(","));
  await a.close();
});

test("HC-16 Ending a drill early says \"when you ended the drill\", never \"when time ran out\"", async () => {
  const a = await openGre({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gv"));
  await answer(a, true);
  await a.page.click("#endS");
  await a.page.waitForSelector("#again");
  const t = await mainText(a);
  assert.match(t, /\d+ items left unanswered when you ended the drill/);
  assert.ok(!/when time ran out/.test(t), "user ended the drill with time left, yet results say: " + (t.match(/[^.]*unanswered[^.]*/) || [""])[0]);
  noErrors(a);
  await a.close();
});

test("HC-17 Running out of time finishes a drill exactly once; a late click is not recorded", async () => {
  const a = await openGre({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gv"));
  await answer(a, true);
  await answer(a, true);
  // keep handles to the live item's buttons, then expire the clock
  await ev(a, () => { window.__oldOpts = [...document.querySelectorAll(".opt, .tco")]; window.__oldGo = document.querySelector("#go"); window.__t.SM.end = Date.now() - 1; });
  await a.page.waitForSelector("#again", { timeout: 5000 });
  await a.page.waitForTimeout(1200); // give any second timer tick a chance
  let S = await goHomeState(a);
  assert.equal(S.sims.length, 1, "finished exactly once"); assert.equal(S.log.length, 1);
  const t = await mainText(a);
  const left = await ev(a, () => window.__t.SM.q.length - 2);
  assert.match(t, new RegExp(`with ${left} items left unanswered when time ran out`));
  assert.doesNotMatch(t, /when you ended the drill/);
  const resBefore = await ev(a, () => window.__t.SM.res.filter(Boolean).length);
  // click the detached old controls: the drill is over, so nothing may be recorded
  await ev(a, () => { window.__oldOpts.forEach(b => b.click()); if (!window.__oldGo.disabled) window.__oldGo.click(); });
  await a.page.waitForTimeout(300);
  assert.equal(await ev(a, () => window.__t.SM.res.filter(Boolean).length), resBefore);
  S = await goHomeState(a);
  assert.equal(S.sims.length, 1);
  assert.ok(await a.page.locator("#again").count(), "results screen still shown");
  noErrors(a);
  await a.close();
});

// The essay drill has a single item, so the "N items left unanswered when ..." sentence never appears in it
// (time-up with text: nothing unanswered; ended early: the result says the essay wasn't scored). This case
// checks that the typed essay survives a time-up and that neither wording is used in the wrong situation.
test("HC-18 Timed essay drill keeps the typed essay when time runs out or the drill is ended; time-up vs ended-early wording is right", async () => {
  // time runs out with an essay typed but not submitted (no Claude)
  let a = await openGre({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gw"));
  await a.page.fill("#say", ESSAY);
  assert.ok(nWords(ESSAY) >= 20);
  await ev(a, () => { window.__t.SM.end = Date.now(); });
  await a.page.waitForSelector("#again", { timeout: 5000 });
  const r0 = await ev(a, () => { const r = window.__t.SM.res[0]; return r ? { text: r.text, timeUp: !!window.__t.SM.timeUp } : null; });
  assert.ok(r0, "the typed essay was dropped when time ran out (SM.res[0] missing)");
  assert.equal(r0.text, ESSAY.trim());
  assert.equal(r0.timeUp, true);
  let t = await allText(a);
  assert.doesNotMatch(t, /not reached/, "review lists the typed essay as not reached");
  assert.match(t, /this response wasn't scored/);
  assert.doesNotMatch(t, /when you ended the drill/);
  await noJunk(a, "essay time-up"); noErrors(a);
  await a.close();
  // ended early with the button
  a = await openGre({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gw"));
  await a.page.fill("#say", ESSAY);
  await a.page.click("#endS");
  await a.page.waitForSelector("#again");
  t = await allText(a);
  assert.equal(await ev(a, () => !!window.__t.SM.timeUp), false);
  assert.doesNotMatch(t, /when time ran out/);
  // the essay typed before "End drill" is kept too, not thrown away
  assert.equal(await ev(a, () => window.__t.SM.res[0] && window.__t.SM.res[0].text), ESSAY.trim());
  assert.doesNotMatch(t, /not reached/);
  await noJunk(a, "essay ended early"); noErrors(a);
  await a.close();
});

// Mount a real numeric-entry item via startSession('gq.ar'), force its answer, type and submit.
async function numCheck(p, answer, input) {
  return p.evaluate(async ([answer, input]) => {
    for (let r = 0; r < 200; r++) {
      window.__t.startSession("gq.ar");
      if (document.querySelector("#numIn")) break;
    }
    const it = window.__t.SE.q[0]; it.a = answer; delete it.tol;
    const ni = document.querySelector("#numIn"); ni.value = input; ni.dispatchEvent(new Event("input"));
    const go = document.querySelector("#go");
    if (go.disabled) return "disabled";
    go.click();
    await new Promise(r => setTimeout(r, 0));
    const h = document.querySelector("#fbk h3");
    return h ? h.textContent : "no feedback";
  }, [answer, input]);
}

test("HC-19 Numeric entry accepts the app's own minus sign \"−10\"", async () => {
  assert.equal(await numCheck(await page(), -10, "−10"), "Correct");
});

test("HC-20 Numeric entry never grades malformed input (1/0, abc, 1/2/3, 12abc, 2-3, 1.2.3, 1,5) as correct", async () => {
  const bad = [[Infinity, "1/0"], [0, "abc"], [1 / 6, "1/2/3"], [12, "12abc"], [2, "2-3"], [1.2, "1.2.3"], [15, "1,5"]];
  const graded = [];
  for (const [a, s] of bad) if ((await numCheck(await page(), a, s)) === "Correct") graded.push(`"${s}" graded Correct for a=${a}`);
  assert.deepEqual(graded, []);
});

test("HC-21 Typing \"abc\" asks for a number and keeps the question open; the right answer is then accepted", async () => {
  const a = await openGre({ state: placedState("GRE", 50) });
  let it = null;
  for (let r = 0; r < 200 && !it; r++) {
    await ev(a, () => window.__t.startSession("gq.ar"));
    it = await ev(a, () => { const q = window.__t.SE.q[window.__t.SE.i]; return q && q.t === "num" ? q : null; });
  }
  assert.ok(it, "no numeric-entry item shown in 200 sessions");
  await a.page.fill("#numIn", "abc");
  await a.page.click("#go");
  assert.match(await a.page.innerText("#fbk"), /Enter a number/);
  assert.doesNotMatch(await a.page.innerText("#fbk"), /Not quite/, "'abc' was graded as a wrong answer");
  assert.equal((await a.page.textContent("#go")).trim(), "Check answer");
  assert.equal(await ev(a, () => window.__t.SE.i), 0);
  assert.equal(await ev(a, () => window.__t.SE.sc.length), 0, "nothing was scored");
  await a.page.fill("#numIn", String(it.a));
  await a.page.click("#go");
  assert.match(await a.page.innerText("#fbk"), /Correct/);
  assert.equal((await a.page.textContent("#go")).trim(), "Continue");
  noErrors(a);
  await a.close();
});

test("HC-22 The numeric answer box lets phone users type a minus sign", async () => {
  const p = await page();
  for (let r = 0; r < 200; r++) { await p.evaluate(() => window.__t.startSession("gq.ar")); if (await p.locator("#numIn").count()) break; }
  const mode = await p.getAttribute("#numIn", "inputmode");
  assert.notEqual(mode, "decimal", "inputmode=decimal shows a keypad without '-' or '/' on iOS");
});

// ===================================================================================
// TOEFL flows
// ===================================================================================

test("HC-23 Listening placement plays the audio only once and keeps the transcript hidden", async () => {
  const a = await boot({ claude: "full" });
  await ev(a, () => { const t = window.__t; t.S.track = "TOEFL"; t.startPlacement(); });
  for (let i = 0; i < 4; i++) await a.page.click("#idk"); // past Reading
  assert.equal(await ev(a, () => __cur().n.split(".")[0]), "tl");
  await a.page.click("#play");
  await sleep(50);
  assert.equal(await ev(a, () => window.__spoken.length), 1);
  assert.equal(await a.page.$eval("#play", b => b.disabled), true);
  await ev(a, () => document.querySelector("#play").click()); // force a second click past disabled
  await sleep(50);
  assert.equal(await ev(a, () => window.__spoken.length), 1);
  assert.equal(await a.page.$eval("#trxD", d => d.hidden), true);
  await clean(a, "placement tts");
  await a.close();
});

test("HC-24 The timed listening drill plays the audio only once", async () => {
  const a = await boot({ claude: "full", state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("tl"));
  await a.page.click("#play"); await sleep(50);
  assert.equal(await a.page.$eval("#play", b => b.disabled), true);
  await ev(a, () => document.querySelector("#play").click()); await sleep(50);
  assert.equal(await ev(a, () => window.__spoken.length), 1);
  assert.equal(await a.page.$eval("#trxD", d => d.hidden), true);
  await a.close();
});

test("HC-25 Listening practice can replay audio and reveals the transcript after checking", async () => {
  const a = await boot({ claude: "full", state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("tl.at"));
  await a.page.click("#play"); await sleep(50);
  assert.equal(await a.page.$eval("#play", b => b.disabled), false);
  await a.page.click("#play"); await sleep(50);
  assert.equal(await ev(a, () => window.__spoken.length), 2);
  const sp = await ev(a, () => window.__spoken[0]);
  assert.ok(Array.isArray(sp) && sp[0].text && sp[0].voice);
  assert.equal(await a.page.$eval("#trxD", d => d.hidden), true);
  await ev(a, () => __answer(true));
  assert.equal(await a.page.$eval("#trxD", d => d.hidden), false);
  await clean(a, "practice tts");
  await a.close();
});

test("HC-26 Every Complete the Words item shows 10 blanks and accepts all correct words", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  const ids = await ev(a, () => BANK.I.filter(i => i.n === "tr.cw").map(i => i.id));
  assert.ok(ids.length >= 6);
  for (const id of ids) {
    await ev(a, id => __only("tr.cw", id), id);
    await ev(a, () => window.__t.startSession("tr.cw"));
    assert.equal(await a.page.locator(".cwi").count(), 10, "item " + id);
    const q = await ev(a, () => window.__t.SE.q[0].q);
    assert.equal(cwParse(q).blanks.length, 10, "parser replica, item " + id);
    await ev(a, () => __answer(true));
    assert.match(await mainText(a), /10 of 10 words correct/, "item " + id);
  }
  await clean(a, "cw all");
  await a.close();
});

test("HC-27 Every Build a Sentence item: right order scores 1, wrong order scores 0", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  const items = await ev(a, () => BANK.I.filter(i => i.n === "tw.bs").map(i => ({ id: i.id, q: i.q })));
  assert.ok(items.length >= 12);
  for (const { id, q } of items) {
    for (const good of [true, false]) {
      await ev(a, id => __only("tw.bs", id), id);
      await ev(a, () => window.__t.startSession("tw.bs"));
      await ev(a, g => __answer(g), good);
      const fb = await a.page.innerText("#fbk");
      if (good) {
        assert.match(fb, /^Correct/, q);
        const shown = (await a.page.innerText("#slots")).replace(/\s+/g, " ").trim();
        assert.equal(shown[0], shown[0].toUpperCase(), "first word capitalized: " + shown);
        assert.ok(/[.?!]$/.test(shown), "end punctuation shown: " + shown);
      } else assert.match(fb, /Not quite[\s\S]*Correct order/, q);
      await a.page.click("#go");
      assert.equal(await ev(a, () => window.__t.SE.sc[0]), good ? 1 : 0, q);
    }
  }
  await clean(a, "bs all");
  await a.close();
});

test("HC-28 Build a Sentence with two identical chips accepts them in either order", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => { BANK.I.push({ n: "tw.bs", d: 2, t: "bs", c: "What happened?", q: "the dog/chased/the dog/home.", id: "dup1" }); __only("tw.bs", "dup1"); });
  await ev(a, () => window.__t.startSession("tw.bs"));
  for (const i of [2, 1, 0, 3]) await a.page.click(`#pool .chipw[data-w="${i}"]`);
  await a.page.click("#go");
  assert.match(await a.page.innerText("#fbk"), /^Correct/);
  await a.close();
});

test("HC-29 Listen and Repeat without audio: sentence shown then hidden; exact answer 5/5, partial lower, word diff", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("ts.rp"));
  const q = await ev(a, () => __cur().q);
  assert.ok((await a.page.textContent("#memo")).includes(q));
  const delay = 2500 + q.split(" ").length * 250;
  await sleep(delay - 1200);
  assert.ok((await a.page.textContent("#memo")).includes(q), "still shown before the delay");
  await sleep(1700);
  assert.match(await a.page.textContent("#memo"), /from memory/);
  assert.ok(!(await a.page.textContent("#memo")).includes(q));
  assert.equal(await a.page.$eval("#go", b => b.disabled), true);
  await a.page.fill("#say", q.toUpperCase().replace(/[.,]/g, ""));
  await a.page.click("#go");
  assert.match(await a.page.innerText("#fbk"), /Score 5\/5/);
  assert.equal(await a.page.locator(".diff .miss").count(), 0);
  await a.page.click("#go");
  // second sentence: say half of it
  const q2 = await ev(a, () => __cur().q);
  const w = q2.split(" ");
  await a.page.fill("#say", w.slice(0, Math.ceil(w.length / 2)).join(" "));
  await a.page.click("#go");
  const m = (await a.page.innerText("#fbk")).match(/Score (\d)\/5/);
  assert.ok(+m[1] < 5 && +m[1] >= 1, "partial score " + m[1]);
  assert.ok(await a.page.locator(".diff .miss").count() > 0);
  assert.ok(await a.page.locator(".diff .hit").count() > 0);
  await clean(a, "rp");
  await a.close();
});

test("HC-30 Interview: word counter, 5-word minimum, timer starts on typing, self-check without Claude", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("ts.iv"));
  assert.equal(await a.page.textContent("#tm"), "0:45");
  await sleep(1200);
  assert.equal(await a.page.textContent("#tm"), "0:45", "timer must not run before focus");
  await a.page.fill("#say", "one two three four");
  assert.equal(await a.page.textContent("#wcN"), "4 words");
  assert.equal(await a.page.$eval("#go", b => b.disabled), true);
  await a.page.fill("#say", "one");
  assert.equal(await a.page.textContent("#wcN"), "1 word");
  await a.page.fill("#say", "one two three four five");
  assert.equal(await a.page.$eval("#go", b => b.disabled), false);
  await sleep(1100);
  assert.equal(await a.page.textContent("#tm"), "0:44");
  await a.page.click("#go");
  await a.page.waitForSelector(".selfc");
  assert.match(await a.page.innerText("#fbk"), /isn't available in this view/);
  await a.page.check(".selfc >> nth=0"); await a.page.check(".selfc >> nth=1"); await a.page.check(".selfc >> nth=2");
  await a.page.click("#go");
  assert.match(await a.page.innerText("#fbk"), /Self-check score \(3 of 5 boxes\)\s*3\s*\/ 5/);
  await clean(a, "iv");
  await a.close();
});

test("HC-31 Interview timer shows \"Time's up\" after 45 seconds", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("ts.iv"));
  await accelerateTimers(a);
  await a.page.focus("#say");
  await a.page.waitForFunction(() => /Time's up/.test(document.querySelector("#tm").textContent), null, { timeout: 3000 });
  assert.equal(await a.page.textContent("#tm"), "Time's up (finish your sentence)");
  await a.close();
});

test("HC-32 Reading drill review shows the correct words for Complete the Words", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await runDrill(a, "tr", false);
  const blanks = await ev(a, () => window.__t.SM.q.find(x => x.it.t === "cw").it._blanks);
  const i = await ev(a, () => window.__t.SM.q.findIndex(x => x.it.t === "cw"));
  const rev = await a.page.locator("details.rev").nth(i).textContent();
  assert.match(rev, /Correct:/, "cw review entry has no correct answer at all: " + rev);
  blanks.forEach(b => assert.ok(rev.includes(b), "missing " + b));
  await a.close();
});

test("HC-33 Ending a listening drill early does not claim time ran out", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("tl"));
  await ev(a, () => __answer(true));
  await ev(a, () => __answer(true));
  await a.page.click("#endS");
  await a.page.waitForSelector("#again");
  const n = await ev(a, () => window.__t.SM.q.length);
  const txt = await mainText(a);
  assert.match(txt, new RegExp(`${n - 2} items left unanswered when you ended the drill`));
  assert.doesNotMatch(txt, /when time ran out/, "drill was ended by the student, the clock had time left");
  await a.close();
});

test("HC-34 Speaking drill is 7 repeat sentences then 4 interview questions, each from one set, in order", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("ts"));
  const q = await ev(a, () => window.__t.SM.q.map(x => ({ k: x.k, s: x.it.s, id: x.it.id })));
  assert.deepEqual(q.map(x => x.k), [...Array(7).fill("ts.rp"), ...Array(4).fill("ts.iv")]);
  assert.equal(new Set(q.slice(0, 7).map(x => x.s)).size, 1);
  assert.equal(new Set(q.slice(7).map(x => x.s)).size, 1);
  const bankOrder = await ev(a, ss => ss.map(s => BANK.I.filter(i => i.s === s).map(i => i.id)), [q[0].s, q[7].s]);
  assert.deepEqual(q.slice(0, 7).map(x => x.id), bankOrder[0]);
  assert.deepEqual(q.slice(7).map(x => x.id), bankOrder[1]);
  await a.close();
});

test("HC-35 Full journey: new TOEFL user through placement, practice and a drill with no errors or bad text", async () => {
  const a = await boot();
  await a.page.click('.trk[data-t="TOEFL"]');
  assert.match(await a.page.textContent("h1"), /placement test/);
  await a.page.click("#startPl");
  await runPlacement(a, "good");
  await clean(a, "results");
  await a.page.click("#toMap");
  assert.match(await a.page.textContent("h1"), /TOEFL prep is at Level/);
  await clean(a, "home");
  await a.page.click(".plan [data-go] >> nth=0");
  assert.equal(await ev(a, () => window.__t.view), "sess");
  await a.page.click("#quit");
  assert.equal(await ev(a, () => window.__t.view), "home");
  await a.page.click('[data-sim="tl"]');
  await clean(a, "drill");
  await a.page.click("#endS");
  await a.page.waitForSelector("#map");
  await clean(a, "drill result");
  await a.page.click("#map");
  assert.match(await mainText(a), /Timed listening module/);
  await clean(a, "home after");
  await a.close();
});

// ===================================================================================
// Saving and settings
// ===================================================================================

async function restore(a, text) {
  await a.page.click("#navSet");
  await a.page.fill("#imp", text);
  await a.page.click("#impB");
}
const V1 = () => ({
  v: 1, name: "Ana", tg: { gv: 158, gq: 165, gw: 4, tf: 5 }, u: 5, days: ["2026-12-02", "2026-12-03"],
  ex: { gre: true, toefl: false }, dt: { gre: "2027-01-10", toefl: "2027-02-01" }, placed: true,
  m: { "gv.tc": 60, "gv.se": 50, "gv.cr": 40, "gq.ar": 70, "gw.es": 30, "tl.cv": 55, "tr.old": 20 },
  log: [{ d: "2026-12-03", k: "gv.cr", r: "3/5" }, { d: "2026-12-02", k: "zz.q", r: "1/5" }, { d: "2026-12-01", k: "gq.ar", r: "4/5" }]
});

test("HC-36 Reloading during placement returns to onboarding, not a half-placed map", async () => {
  await withApps({}, async a => {
    await a.page.click('.trk[data-t="GRE"]');
    await a.page.click("#startPl");
    for (let i = 0; i < 3; i++) await a.page.click("#idk");
    assert.equal(await a.page.evaluate(() => window.__t.view), "place");
    a = await reboot(a);
    assert.equal(await a.page.evaluate(() => window.__t.view), "onb");
    assert.equal(await a.page.evaluate(() => window.__t.S.placed.GRE), false);
    await clean(a);
    return a;
  });
});

test("HC-37 Garbage saved data boots to the exam picker and the app still works", async () => {
  for (const raw of ["{bad json", "null", "[]", "42", '"str"', "true", "{}"]) {
    await withApp({ rawState: raw }, async a => {
      assert.match(await h1(a), /Which exam/, raw);
      await a.page.click('.trk[data-t="TOEFL"]');
      assert.match(await h1(a), /placement test/, raw);
      await clean(a, raw);
    });
  }
});

test('HC-38 Bare saved data {"v":2} doesn\'t crash when an exam is chosen', async () => {
  await withApp({ rawState: '{"v":2}' }, async a => {
    assert.match(await h1(a), /Which exam/);
    await a.page.click('.trk[data-t="GRE"]');
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
    assert.match(await h1(a), /placement test/);
  });
});

test("HC-39 Partial saved data with GRE placed still shows a usable screen", async () => {
  await withApp({ rawState: '{"v":2,"track":"GRE","placed":{"GRE":true}}' }, async a => {
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
    const t = await mainText(a);
    assert.doesNotMatch(t, /Loading your route/);
    assert.doesNotMatch(t, /undefined|NaN/);
  });
});

test("HC-40 An old (v1) save upgrades with mastery, dates and placement carried over", async () => {
  await withApp({ state: V1(), now: NOW }, async a => {
    const S = await a.page.evaluate(() => window.__t.S);
    assert.equal(S.v, 2);
    assert.equal(S.track, "GRE");
    assert.equal(S.name, "Ana");
    assert.deepEqual(S.tg, { gv: 158, gq: 165, gw: 4, tf: 5 });
    assert.deepEqual(S.dt, { GRE: "2027-01-10", TOEFL: "2027-02-01" });
    assert.equal(S.m["gv.ra"], 40, "gv.cr -> gv.ra");
    assert.equal(S.m["gv.rc"], 50, "missing node filled with section average");
    for (const n of ["ar", "al", "ge", "da", "qc", "di"]) assert.equal(S.m["gq." + n], 70);
    assert.equal(S.m["tl.an"], 55, "tl.cv -> tl.an");
    assert.equal(S.m["tr.cw"], 20, "unknown-key-only section filled from avg");
    assert.deepEqual(S.placed, { GRE: true, TOEFL: false }, "TOEFL lacks tw/ts so it is not placed");
    assert.equal(S.log.length, 2, "log entry with unknown section dropped");
    assert.deepEqual(S.days, ["2026-12-02", "2026-12-03"]);
    assert.ok(Array.isArray(S.hist) && Array.isArray(S.route.GRE));
    assert.equal(await a.page.evaluate(() => window.__t.view), "home");
    assert.match(await h1(a), /^Ana, your GRE prep/);
    await clean(a);
  });
});

test("HC-41 Old (v1) practice log entries show real station names", async () => {
  await withApp({ state: V1(), now: NOW }, async a => {
    const logs = await a.page.locator("ul.log li span").allInnerTexts();
    assert.ok(logs.length >= 1);
    for (const l of logs) assert.ok(l.length > 3, "raw node id shown in Recent practice: " + JSON.stringify(logs));
  });
});

test("HC-42 An old (v1) save with a broken log entry still boots", async () => {
  const o = V1(); o.log.push({ d: "2026-12-01", r: "1/5" });
  // When boot throws, window.__t is never defined and openApp times out: report that as a crash.
  let a; try { a = await openApp({ state: o }); } catch (e) { assert.fail("boot crashed: migrate() threw, page stuck on 'Loading your route…'"); }
  try {
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
    assert.doesNotMatch(await mainText(a), /Loading your route/);
  } finally { await a.close(); }
});

test("HC-43 A malicious name is shown as text in the hero and settings, never run", async () => {
  const evil = "<img src=x onerror=window.__pwn=1>";
  const S = placedState("GRE", 50); S.name = evil; S.track = "GRE";
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await restore(a, JSON.stringify(S));
    await a.page.waitForTimeout(200);
    assert.ok((await h1(a)).startsWith(evil + ", your"));
    await a.page.click("#navSet");
    assert.equal(await a.page.inputValue("#fName"), evil);
    await a.page.waitForTimeout(200);
    assert.equal(await a.page.evaluate(() => window.__pwn), undefined);
    assert.equal(await a.page.locator("#main img").count(), 0);
    assert.deepEqual(a.errors, []);
  });
});

test("HC-44 A malicious goal target in restored text is never run", async () => {
  const S = placedState("GRE", 50); S.track = "GRE";
  S.tg.gv = '"><img src=x onerror=window.__pwn2=1>'; S.tg.tf = "<img src=x onerror=window.__pwn3=1>";
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await restore(a, JSON.stringify(S));
    await a.page.waitForTimeout(200);
    if (await a.page.locator("#navSet").isVisible()) { await a.page.click("#navSet"); await a.page.waitForTimeout(200); }
    assert.equal(await a.page.evaluate(() => window.__pwn2 || window.__pwn3), undefined, "injected handler ran");
  });
});

test("HC-45 Restoring partial progress doesn't break the app", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await restore(a, '{"v":2,"m":{"gv.tc":50}}');
    await a.page.waitForTimeout(100);
    if (await a.page.locator(".trk").count()) await a.page.click('.trk[data-t="GRE"]');
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
  });
});

test("HC-46 Restoring progress with no exam set lands on a usable GRE home screen", async () => {
  await withApp({ state: placedState("TOEFL", 40) }, async a => {
    await restore(a, '{"v":2,"m":{"gv.tc":50},"placed":{"GRE":true}}');
    await a.page.waitForTimeout(100);
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.equal(await ev(a, () => window.__t.S.track), "GRE");
    assert.match(await h1(a), /GRE prep/);
    assert.equal(await a.page.locator("#route .stn").count(), GRE_NODES);
    await clean(a, "restored home");
    // usable: a practice session starts from the plan and returns home
    await a.page.click("#main .plan [data-go]");
    assert.equal(await ev(a, () => window.__t.view), "sess");
    await a.page.click("#quit");
    assert.equal(await ev(a, () => window.__t.view), "home");
    await clean(a, "after practice");
  });
});

test("HC-47 Copy progress with the clipboard blocked or missing puts the text in the box", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    await a.page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("blocked")) } }));
    await a.page.click("#cpy");
    await a.page.waitForFunction(() => document.querySelector("#imp").value.length > 0);
    assert.deepEqual(JSON.parse(await a.page.inputValue("#imp")).m, await a.page.evaluate(() => window.__t.S.m));
    assert.match(await a.page.textContent("#pMsg"), /blocked/);
    await a.page.fill("#imp", "");
    await a.page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined }));
    await a.page.click("#cpy");
    await a.page.waitForFunction(() => document.querySelector("#imp").value.length > 0);
    assert.deepEqual(a.errors, []);
  });
});

test("HC-48 Reset needs two clicks and returns to the exam picker", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    await a.page.click("#rst");
    assert.match(await a.page.textContent("#rst"), /Click again/);
    assert.equal(await a.page.evaluate(() => window.__t.S.placed.GRE), true);
    await a.page.click("#rst");
    assert.match(await h1(a), /Which exam/);
    const saved = await a.page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
    assert.equal(saved.track, null); assert.deepEqual(saved.m, {});
    assert.ok(await a.page.locator("#navSet").isHidden());
    await clean(a);
  });
});

test("HC-49 Switching exams keeps each exam's progress", async () => {
  await withApp({ state: bothPlaced(40, 70) }, async a => {
    await a.page.click("#navSet");
    assert.match(await mainText(a), /Your TOEFL progress is saved/);
    await a.page.click("#sw");
    assert.match(await h1(a), /TOEFL prep/);
    assert.equal(await a.page.evaluate(() => Math.round(window.__t.overall().M)), 70);
    await a.page.click("#navSet"); await a.page.click("#sw");
    assert.match(await h1(a), /GRE prep/);
    assert.equal(await a.page.evaluate(() => Math.round(window.__t.overall().M)), 40);
    await clean(a);
  });
});

async function setGoals(a, vals) {
  for (const [id, v] of Object.entries(vals)) await a.page.evaluate(([id, v]) => { document.querySelector(id).value = v; }, [id, v]);
  await a.page.evaluate(() => window.__t.readGoals());
  return a.page.evaluate(() => window.__t.S.tg);
}

test("HC-50 GRE goal targets are clamped and rounded", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    assert.equal((await setGoals(a, { "#fGv": "200", "#fGq": "100", "#fGw": "4.3" })).gv, 170);
    let tg = await a.page.evaluate(() => window.__t.S.tg);
    assert.equal(tg.gq, 130); assert.equal(tg.gw, 4.5);
    tg = await setGoals(a, { "#fGv": "155.6", "#fGq": "", "#fGw": "7" });
    assert.equal(tg.gv, 156); assert.equal(tg.gq, 130, "empty keeps previous"); assert.equal(tg.gw, 6);
    tg = await setGoals(a, { "#fGv": "abc" }); // number inputs sanitize "abc" to ""
    assert.equal(tg.gv, 156);
    await clean(a);
  });
});

const withDate = (dt, now = NOW, track = "GRE") => { const S = placedState(track, 40); S.track = track; S.dt[track] = dt; return { state: S, now }; };

test("HC-51 A test date tomorrow says \"1 day\" and paces over 1 week", async () => {
  await withApp(withDate("2026-12-05"), async a => {
    assert.equal(await a.page.evaluate(() => window.__t.weeksLeft().w), 1);
    assert.match(await mainText(a), /paced over 1 week\./);
    assert.equal(await a.page.locator("#route .wk").count(), 0);
    assert.match(await heroP(a), /\b1 day until your GRE/);
  });
});

test("HC-52 A past test date is not reported as test day; pacing stays at least 1 week", async () => {
  await withApp(withDate("2026-11-04"), async a => {
    const wl = await a.page.evaluate(() => window.__t.weeksLeft());
    assert.ok(wl.w >= 1);
    assert.match(await mainText(a), /paced over 1 week\./);
    await clean(a);
    assert.doesNotMatch(await heroP(a), /Test day is here/);
  });
});

test("HC-53 A far-future test date clamps to 52 weeks and labels weeks sensibly", async () => {
  await withApp(withDate("2028-06-01"), async a => {
    const wl = await a.page.evaluate(() => window.__t.weeksLeft());
    assert.equal(wl.w, 52);
    assert.match(await heroP(a), /^\d{3} days until your GRE/);
    assert.match(await mainText(a), /paced over 52 weeks/);
    const wk = await a.page.locator("#route .wk").allTextContents();
    // 11 stations spread over 52 weeks: the last label is late in the plan, never past 52
    assert.ok(wk.length >= 2 && wk.length <= GRE_NODES); assert.equal(wk[0], "Week 1");
    const last = +wk.at(-1).replace("Week ", ""); assert.ok(last > GRE_NODES && last <= 52, wk.at(-1));
    const label = await a.page.evaluate(() => new Date(2028, 5, 1).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
    assert.match(await a.page.textContent("#route .goal"), new RegExp(label));
    await clean(a);
  });
});

test("HC-54 An invalid test date string falls back to a sane pace", async () => {
  for (const dt of ["not-a-date", "2026-13-45x", "  "]) {
    await withApp(withDate(dt), async a => {
      const wl = await a.page.evaluate(() => window.__t.weeksLeft());
      assert.ok(wl.w >= 1 && wl.w <= 52, dt);
      await clean(a, dt);
    });
  }
});

test("HC-55 A non-string test date in saved data doesn't crash home", async () => {
  await withApp(withDate(20270101), async a => {
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
  });
});

test("HC-56 The streak counts consecutive days ending today or yesterday; a gap breaks it", async () => {
  const cases = [[[0, -1, -2], 3], [[-1, -2, -3], 3], [[0, -2, -3], 1], [[-2, -3], 0], [[], 0]];
  await withApp({ state: placedState("GRE", 40), now: NOW }, async a => {
    for (const [offs, want] of cases) {
      const n = await a.page.evaluate(d => { window.__t.S.days = d; return window.__t.streak(); }, offs.map(o => dayStr(NOW, o)));
      assert.equal(n, want, JSON.stringify(offs));
    }
    await a.page.evaluate(d => { window.__t.S.days = d; window.__t.route("home"); }, [0, -1, -2].map(o => dayStr(NOW, o)));
    assert.match(await heroP(a), /3-day practice streak/);
  });
});

test("HC-57 Streak and daily snapshot are right around local midnight", async () => {
  const days = ["2026-12-02", "2026-12-03", "2026-12-04"];
  for (const [now, want, snapDay] of [["2026-12-04T23:59:50", 3, "2026-12-04"], ["2026-12-05T00:00:10", 3, "2026-12-05"], ["2026-12-06T00:00:10", 0, "2026-12-06"]]) {
    const S = placedState("GRE", 40); S.days = days.slice();
    await withApp({ state: S, now }, async a => {
      assert.equal(await a.page.evaluate(() => window.__t.streak()), want, now);
      assert.equal(await a.page.evaluate(() => window.__t.today()), snapDay);
      await a.page.evaluate(() => window.__t.snapshot());
      const S2 = await a.page.evaluate(() => window.__t.S);
      assert.equal(S2.days.at(-1), snapDay);
      assert.equal(S2.hist.at(-1).d, snapDay);
    });
  }
});

test("HC-58 The history chart draws with 0, 1, 2 and 305 points", async () => {
  for (const n of [0, 1, 2, 305]) {
    const S = placedState("GRE", 40);
    S.hist = Array.from({ length: n }, (_, i) => ({ d: dayStr("2026-01-01T12:00:00", i % 330), t: "GRE", o: (i * 7) % 101 }));
    await withApp({ state: S, now: NOW }, async a => {
      const svg = await a.page.innerHTML("#hist");
      if (n < 2) assert.match(svg, /Your line starts/);
      else { assert.match(svg, /<path d="M/); assert.doesNotMatch(svg, /NaN|Infinity/); }
      await clean(a, "n=" + n);
    });
  }
});

test("HC-59 Snapshots keep one entry per day per exam; history is capped at 300", async () => {
  const S = bothPlaced();
  S.hist = Array.from({ length: 300 }, (_, i) => ({ d: dayStr("2025-01-01T12:00:00", i), t: "GRE", o: 10 }));
  await withApp({ state: S, now: NOW }, async a => {
    const r = await a.page.evaluate(() => { const t = window.__t; t.snapshot(); t.snapshot(); t.S.m["gv.tc"] = 99; t.snapshot();
      const g = t.S.hist.filter(h => h.d === t.today() && h.t === "GRE"); t.S.track = "TOEFL"; t.snapshot();
      return { len: t.S.hist.length, g: g.length, tOf: t.S.hist.filter(h => h.d === t.today()).map(h => h.t), days: t.S.days.filter(d => d === t.today()).length }; });
    assert.equal(r.g, 1); assert.deepEqual(r.tOf.sort(), ["GRE", "TOEFL"]);
    assert.equal(r.len, 300); assert.equal(r.days, 1);
  });
});

test("HC-60 The practice-days list is capped at 400", async () => {
  for (const len of [400, 450]) {
    const S = placedState("GRE", 40);
    S.days = Array.from({ length: len }, (_, i) => dayStr("2024-01-01T12:00:00", i));
    await withApp({ state: S, now: NOW }, async a => {
      const n = await a.page.evaluate(() => { window.__t.snapshot(); return window.__t.S.days.length; });
      assert.ok(n <= 400, "len " + len + " -> " + n);
      assert.equal(await a.page.evaluate(() => window.__t.S.days.at(-1)), "2026-12-04");
    });
  }
});

async function layoutReport(a) {
  return a.page.evaluate(() => {
    const R = document.querySelector("#route").getBoundingClientRect();
    const st = [...document.querySelectorAll("#route .stn, #route .goal")].map(e => e.getBoundingClientRect());
    const wk = [...document.querySelectorAll("#route .wk")].map(e => e.getBoundingClientRect());
    const over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const out = r => r.left < R.left - 1 || r.right > R.right + 1 || r.top < R.top - 1 || r.bottom > R.bottom + 1;
    const p = []; for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) if (over(st[i], st[j])) p.push([i, j]);
    const wo = []; wk.forEach((w, i) => st.forEach((s, j) => { if (over(w, s)) wo.push([i, j]); }));
    return { sw: document.documentElement.scrollWidth, iw: innerWidth, n: st.length, overlaps: p, outside: st.filter(out).length, wkOutside: wk.filter(out).length, wkOverlap: wo, wkN: wk.length };
  });
}

test("HC-61 Home layout fits at 360, 768, 1280 and 1920 px (no overflow or overlaps)", async () => {
  for (const [w, h] of [[360, 740], [768, 1024], [1280, 900], [1920, 1080]]) {
    for (const track of ["GRE", "TOEFL"]) {
      const S = bothPlaced(); S.track = track; S.dt[track] = "2028-06-01"; S.name = "A very long first name for layout xx";
      await withApp({ state: S, now: NOW, viewport: { width: w, height: h } }, async a => {
        await a.page.waitForTimeout(100);
        const r = await layoutReport(a), at = `${track} at ${w}px:`;
        assert.ok(r.sw <= r.iw, `${at} horizontal overflow ${r.sw} > ${r.iw}`);
        assert.equal(r.n, (track === "GRE" ? GRE_NODES : TOEFL_NODES) + 1, at);
        assert.deepEqual(r.overlaps, [], at + " stations overlap");
        assert.equal(r.outside, 0, at + " stations outside route box");
        assert.equal(r.wkOutside, 0, at + " week labels outside route box");
        assert.deepEqual(r.wkOverlap, [], at + " week labels overlap stations");
        await clean(a, at);
      });
    }
  }
});

test("HC-62 Settings, onboarding and the exam guide fit a 360 px phone", async () => {
  await withApp({ state: placedState("GRE", 40), viewport: { width: 360, height: 740 } }, async a => {
    for (const nav of ["#navSet", "#navGuide"]) {
      await a.page.click(nav);
      assert.ok(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), nav);
    }
    await a.page.evaluate(() => window.__t.route("onb"));
    assert.ok(await a.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "onb");
    assert.deepEqual(a.errors, []);
  });
});

test("HC-63 Resizing the window redraws the route without errors", async () => {
  await withApp({ state: placedState("GRE", 40), viewport: { width: 1280, height: 900 } }, async a => {
    const pos = () => a.page.evaluate(() => [...document.querySelectorAll("#route .stn")].map(e => e.style.left).join());
    const p0 = await pos();
    for (const w of [400, 1000, 360, 1920]) {
      await a.page.setViewportSize({ width: w, height: 900 });
      await a.page.waitForTimeout(150);
      const r = await layoutReport(a);
      assert.equal(r.outside, 0, "w=" + w); assert.deepEqual(r.overlaps, [], "w=" + w);
      assert.ok(r.sw <= r.iw, "overflow at " + w);
    }
    await a.page.setViewportSize({ width: 400, height: 900 }); await a.page.waitForTimeout(150);
    assert.notEqual(await pos(), p0);
    assert.deepEqual(a.errors, []);
  });
});

// ===================================================================================
// Scoring
// ===================================================================================

const RP = "Laptops can be borrowed for up to four hours.";
const rpScore = async (target, said) => (await page()).evaluate(([a, b]) => { const r = window.__t.matchWords(a, b); return { s: r.score, p: window.__t.rpScore(r.score) }; }, [target, said]);

test("HC-64 Listen and Repeat: number words like \"thirty\" match \"30\"", async () => {
  assert.equal((await rpScore("The lab closes in thirty minutes.", "The lab closes in 30 minutes.")).p, 5, "thirty vs 30");
  assert.equal((await rpScore("Room fourteen is upstairs.", "Room 14 is upstairs.")).p, 5, "fourteen vs 14");
});

test("HC-65 Listen and Repeat: one wrong word is penalized once, not twice", async () => {
  // 9 words, 1 wrong: 8/9 ≈ 0.89 → 4 "minor word changes"; counting it also as an extra word would give 3
  const r = await rpScore(RP, "Laptops can be borrowed for up to five hours.");
  assert.equal(r.p, 4, JSON.stringify(r));
});

test("HC-66 Listen and Repeat: \"I'm\" vs \"I am\" counts as a minor change", async () => {
  const r = await rpScore("I'm going to the library after class.", "I am going to the library after class.");
  assert.ok(r.p >= 4, JSON.stringify(r));
  const r2 = await rpScore("Samples that are not labeled correctly will have to be prepared again next week.", "Samples that aren't labeled correctly will have to be prepared again next week.");
  assert.ok(r2.p >= 4, JSON.stringify(r2));
});

test("HC-67 Listen and Repeat: the word-by-word highlight stays aligned for every bank sentence", async () => {
  const p = await page();
  const items = BANK.I.filter(i => i.t === "rp");
  const bad = await p.evaluate(items => items.filter(it => { const r = window.__t.matchWords(it.q, it.q); return r.hit.length !== r.raw.length || r.hit.some(h => !h); }).map(i => i.id), items);
  assert.deepEqual(bad, []);
  // a hyphenated word must not shift the highlight
  const r = await p.evaluate(() => { const m = window.__t.matchWords("A well-known writer spoke at noon.", "A well-known writer spoke at noon."); return { hit: m.hit.length, raw: m.raw.length }; });
  assert.equal(r.hit, r.raw, "hit[] indexes normalized words but raw[] is split on spaces");
});

test("HC-68 Listen and Repeat: digits for number words score 5, extra words lower the score, empty scores 0", async () => {
  assert.equal((await rpScore("Appointments usually last about twenty minutes.", "appointments usually last about 20 minutes")).p, 5);
  const extra = (await rpScore("Wear safety glasses at all times.", "wear safety glasses at all times please okay")).p;
  assert.ok(extra < 5 && extra > 0, "extra words: " + extra);
  assert.equal((await rpScore("Wear safety glasses at all times.", "")).p, 0);
});

test("HC-69 Practice essay handles odd Claude grades (7, -1, \"4.5\", 4.3, missing fields, NaN, null)", async () => {
  const cases = [
    ["band 7 clamps to 6", { band: 7, summary: "s", strengths: [], fixes: [], better: "" }, "6.0"],
    ["band -1 clamps to 0", { band: -1, summary: "s", strengths: [], fixes: [], better: "" }, "0.0"],
    ['band "4.5" string', { band: "4.5", summary: "s", fixes: ["f"] }, "4.5"],
    ["band 4.3 rounds to half", { band: 4.3 }, "4.5"],
    ["missing summary/fixes", { band: 3 }, "3.0"],
    ["NaN band -> self-check fallback", { band: NaN, summary: "s" }, null],
    ["null band -> self-check fallback", { band: null }, null],
  ];
  for (const [name, grade, expect] of cases) {
    const a = await openGre({ state: placedState("GRE", 50), claude: "full" });
    try {
      await ev(a, g => { window.__nextGrade = g; }, grade);
      await ev(a, () => window.__t.startSession("gw.es"));
      await a.page.fill("#say", ESSAY);
      await a.page.click("#go");
      if (expect == null) {
        await a.page.waitForSelector(".selfc");
      } else {
        await a.page.waitForSelector("#go:has-text('Continue')");
        assert.match(await a.page.textContent(".fb .band"), new RegExp("^" + expect.replace(".", "\\.") + " / 6"), name);
      }
      await noJunk(a, name);
      if (expect != null) { await a.page.click("#go"); await noJunk(a, name + " results"); }
      noErrors(a);
    } finally { await a.close(); }
  }
});

test("HC-70 Essay drill handles odd Claude grades without \"undefined\" in the review", async () => {
  for (const [g, lbl] of [[{ band: 7 }, "6.0 / 6"], [{ band: -1, summary: null, fixes: "nope" }, "0.0 / 6"], [{ band: "4.5" }, "4.5 / 6"]]) {
    const a = await openGre({ state: placedState("GRE", 50), claude: "full" });
    try {
      await ev(a, g => { window.__nextGrade = g; }, g);
      await ev(a, () => window.__t.startSim("gw"));
      await a.page.fill("#say", ESSAY);
      await a.page.click("#go");
      await a.page.waitForSelector("#again");
      assert.equal((await a.page.textContent(".big")).trim(), lbl);
      await a.page.click("details.rev summary");
      await noJunk(a, JSON.stringify(g)); noErrors(a);
    } finally { await a.close(); }
  }
});

test("HC-71 Non-text summary or fixes from Claude never render as [object Object]", async () => {
  const a = await openGre({ state: placedState("GRE", 50), claude: "full" });
  await ev(a, () => { window.__nextGrade = { band: 4, summary: { text: "x" }, strengths: [{ a: 1 }], fixes: [{ b: 2 }], better: "" }; });
  await ev(a, () => window.__t.startSession("gw.es"));
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector("#go:has-text('Continue')");
  await noJunk(a, "object summary");
  await a.close();
});

test("HC-72 An unscored GRE essay drill is not logged or summarized as 0%", async () => {
  const a = await openGre({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gw"));
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector("#again");
  const t = await mainText(a);
  const S = await goHomeState(a);
  const problems = [];
  if (/0% of available credit/.test(t)) problems.push("results say '0% of available credit' under 'Not scored'");
  if (S.log[0] && S.log[0].r === "0%") problems.push("Recent practice log entry r='0%'");
  if (S.sims[0] && S.sims[0].f === 0) problems.push("S.sims entry f=0");
  assert.deepEqual(problems, []);
  await a.close();
});

test("HC-73 TOEFL Writing drill without Claude: perfect sentences = 100% / 6.0 · C2, with a note that 2 responses weren't scored", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await runDrill(a, "tw", true); // 5 perfect Build a Sentence + 2 submitted, unscored essays
  const kinds = await ev(a, () => window.__t.SM.q.map(q => q.it.t));
  assert.deepEqual(kinds.filter(t => t === "bs").length, 5);
  assert.deepEqual(kinds.filter(t => t === "wr").length, 2);
  assert.equal((await a.page.textContent(".big")).trim(), "6.0 · C2", "all scorable items were right");
  const txt = await mainText(a);
  assert.match(txt, /100% of available credit/);
  assert.match(txt, /2 written or spoken responses couldn't be scored/);
  const S = await ev(a, () => window.__t.S);
  assert.equal(S.sims[0].f, 100);
  await clean(a, "writing drill");
  await a.close();
});

test("HC-74 TOEFL Speaking drill without Claude: unscored interview answers don't count as 0", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await runDrill(a, "ts", true); // 7 perfect repeats + 4 unscored interview answers
  assert.equal((await a.page.textContent(".big")).trim(), "6.0 · C2");
  await a.close();
});

test("HC-75 Out-of-range or non-numeric mastery in saved data never shows NaN or values outside 0-100", async () => {
  const S = placedState("GRE", 50, { "gv.tc": -5, "gv.se": 150, "gq.ar": "50", "gq.al": null });
  await withApp({ state: S }, async a => {
    await clean(a);
    const pct = (await mainText(a)).match(/-?\d+(\.\d+)?%/g).map(parseFloat);
    assert.ok(pct.every(v => v >= 0 && v <= 100), "percent out of range: " + pct.join(","));
    const o = await a.page.evaluate(() => window.__t.overall().M);
    assert.ok(o >= 0 && o <= 100, "overall " + o);
  });
});

test("HC-76 NaN mastery in memory does not render NaN", async () => {
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await a.page.evaluate(() => { window.__t.S.m["gv.tc"] = NaN; window.__t.route("home"); });
    await clean(a);
  });
});

test("HC-77 The study plan gives 3 distinct topics from the current exam and skips mastered ones", async () => {
  const S = bothPlaced(50, 10);
  Object.assign(S.m, { "gv.tc": 90, "gv.se": 0, "gq.ar": 86 });
  await withApp({ state: S }, async a => {
    const p = await a.page.evaluate(() => window.__t.plan());
    assert.equal(p.length, 3); assert.equal(new Set(p).size, 3);
    assert.ok(p.every(k => /^g[vqw]\./.test(k)), JSON.stringify(p));
    assert.ok(!p.includes("gv.tc") && !p.includes("gq.ar"));
    assert.equal(p[0], "gv.se");
  });
});

test("HC-78 The route map includes every topic exactly once for both exams", async () => {
  await withApp({ state: bothPlaced(30, 60) }, async a => {
    const r = await a.page.evaluate(() => { const t = window.__t; const out = {};
      for (const tr of ["GRE", "TOEFL"]) { t.S.track = tr; t.buildRoute(); out[tr] = t.S.route[tr].slice();
        out[tr + "all"] = t.TRACK[tr].flatMap(s => t.SK.find(x => x.id === s).nodes.map(n => s + "." + n[0])); }
      return out; });
    for (const tr of ["GRE", "TOEFL"]) {
      assert.equal(new Set(r[tr]).size, r[tr].length);
      assert.deepEqual(r[tr].slice().sort(), r[tr + "all"].slice().sort());
    }
  });
});
