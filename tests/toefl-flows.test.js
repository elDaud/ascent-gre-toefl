// TOEFL track, end to end through the UI. Case IDs T1..T10 match the QA plan.
// Tests whose names start with "HARD" or "EDGE" are worth keeping as permanent regression tests.
// Tests whose names contain "BUG" expose a real defect and fail until app.js is fixed.
const test = require("node:test");
const assert = require("node:assert");
const { openApp, closeBrowser, placedState } = require("./helpers/harness");
test.after(closeBrowser);

const LONG = ("I think this is a really important question for students today, and I want to explain my view clearly. " +
  "First, it helps people manage their time and learn new tools. Second, it gives them practice for real jobs. " +
  "For example, my cousin took an online class last year and said it taught her to plan every week carefully. " +
  "Some classmates worry that it is isolating, but good courses include group projects and video meetings. " +
  "So overall I believe the benefits are larger than the costs for most students at university.");

// page-side helpers: find the current item and answer it right or wrong through the DOM
const HELP = `(() => {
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

async function boot(opts = {}) { const a = await openApp(opts); await a.page.evaluate(HELP); return a; }
const ev = (a, f, arg) => a.page.evaluate(f, arg);
const mainText = a => a.page.innerText("#main");
const allText = a => a.page.textContent("#main"); // includes closed <details> bodies
async function clean(a, label = "") {
  const txt = await mainText(a);
  assert.doesNotMatch(txt, /undefined|NaN|\[object Object\]/, "bad text in " + label);
  assert.deepEqual(a.errors, [], "JS errors in " + label);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// answer one practice item; for wr/iv `good` means band 5 from Claude or all self-check boxes
async function pracItem(a, good) {
  const t = await ev(a, () => __cur().t);
  if (t === "wr" || t === "iv") {
    await ev(a, g => { window.__nextGrade = { band: g ? 5 : 0, summary: "s", strengths: [], fixes: [], better: "" }; }, good);
    await ev(a, () => __answer(true));
    await a.page.waitForFunction(() => { const g = document.querySelector("#go"); return g && !g.disabled && /Continue|Score it/.test(g.textContent); });
    if (/Score it/.test(await a.page.textContent("#go"))) {
      if (good) await ev(a, () => document.querySelectorAll(".selfc").forEach(c => { c.checked = true; }));
      await a.page.click("#go");
      await a.page.waitForFunction(() => /Continue/.test(document.querySelector("#go").textContent));
    }
    await a.page.click("#go");
  } else {
    await ev(a, g => __answer(g), good);
    assert.match(await a.page.textContent("#go"), /Continue/);
    await a.page.click("#go");
  }
}
async function runSession(a, k, good) {
  await ev(a, k => window.__t.startSession(k), k);
  let guard = 0;
  while (await ev(a, () => window.__t.SE.i < window.__t.SE.q.length)) { await pracItem(a, good); if (++guard > 20) throw new Error("session loop"); }
  await a.page.waitForSelector("#again");
}
async function runPlacement(a, mode, opts = {}) {
  const meters = [];
  let guard = 0;
  while (!(await a.page.$("#toMap"))) {
    meters.push((await a.page.innerText(".meter")).replace(/\s+/g, " "));
    const s = await ev(a, () => window.__t.PL.ss[window.__t.PL.si]);
    if (opts.skip === s) await a.page.click("#skipS");
    else if (mode === "idk") await a.page.click("#idk");
    else await ev(a, g => __answer(g), mode === "good");
    if (++guard > 30) throw new Error("placement loop");
  }
  return meters;
}
async function freshToeflPlacement(opts) {
  const a = await boot(opts);
  await a.page.click('.trk[data-t="TOEFL"]');
  assert.match(await a.page.textContent("h1"), /placement test/);
  assert.match(await mainText(a), /4 Reading, 4 Listening, 3 Writing and 3 Speaking/);
  await a.page.click("#startPl");
  return a;
}
const bandRows = async a => (await a.page.$$eval(".lvrow", rs => rs.map(r => r.innerText.replace(/\s+/g, " "))));
const bandOf = row => +row.match(/band (\d\.\d) \((A1|A2|B1|B2|C1|C2)\)/)[1];

// ---------------- T1 placement ----------------
test("T1 placement: 4R+4L+3W+3S, meter totals, perfect answers give high bands", async () => {
  const a = await freshToeflPlacement();
  const seen = [];
  let guard = 0;
  while (!(await a.page.$("#toMap"))) {
    seen.push(await ev(a, () => __cur().n));
    await ev(a, () => __answer(true));
    if (++guard > 30) break;
  }
  const secs = seen.map(n => n.split(".")[0]);
  assert.deepEqual(secs, [...Array(4).fill("tr"), ...Array(4).fill("tl"), ...Array(3).fill("tw"), ...Array(3).fill("ts")]);
  assert.deepEqual(seen.slice(0, 4), ["tr.cw", "tr.dl", "tr.ac", "tr.dl"]);
  assert.ok(seen.slice(8, 11).every(n => n === "tw.bs") && seen.slice(11).every(n => n === "ts.rp"));
  const rows = await bandRows(a);
  assert.equal(rows.length, 4);
  rows.forEach(r => assert.match(r, /band \d\.\d \((A1|A2|B1|B2|C1|C2)\)/));
  rows.forEach(r => assert.ok(bandOf(r) >= 5, "high band expected: " + r));
  const S = await ev(a, () => window.__t.S);
  assert.equal(S.placed.TOEFL, true);
  assert.equal(S.route.TOEFL.length, 12);
  await clean(a, "T1 perfect");
  await a.close();
});

test("T1 placement meter counts 0..13 of 14", async () => {
  const a = await freshToeflPlacement();
  const meters = await runPlacement(a, "good");
  assert.deepEqual(meters, Array.from({ length: 14 }, (_, i) => `Overall ${i} of 14`));
  await a.close();
});

test("T1 placement: I don't know everywhere gives low bands", async () => {
  const a = await freshToeflPlacement();
  await runPlacement(a, "idk");
  const rows = await bandRows(a);
  rows.forEach(r => assert.ok(bandOf(r) <= 2, "low band expected: " + r));
  await clean(a, "T1 idk");
  await a.close();
});

test("T1 placement: Skip Listening jumps to Writing and places Listening low", async () => {
  const a = await freshToeflPlacement();
  const meters = await runPlacement(a, "good", { skip: "tl" });
  assert.ok(meters.includes("Overall 4 of 14") && meters.includes("Overall 8 of 14"));
  assert.ok(!meters.includes("Overall 5 of 14"));
  const S = await ev(a, () => window.__t.S);
  ["cr", "cv", "an", "at"].forEach(n => assert.equal(S.m["tl." + n], 10));
  const rows = await bandRows(a);
  assert.match(rows[1], /Listening/);
  assert.ok(bandOf(rows[1]) <= 1.5);
  assert.ok(bandOf(rows[0]) >= 5);
  await clean(a, "T1 skip");
  await a.close();
});

// ---------------- T2 listening audio ----------------
test("T2 listening without TTS shows the transcript open", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("tl.cr"));
  assert.equal(await a.page.$("#play"), null);
  assert.equal(await a.page.$eval(".trx", e => e.closest("details").open), true);
  assert.match(await mainText(a), /read the transcript/);
  await clean(a, "T2 none");
  await a.close();
});

test("HARD T2 TTS: placement plays once (button stays disabled), transcript hidden", async () => {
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
  await clean(a, "T2 placement tts");
  await a.close();
});

test("HARD T2 TTS: timed listening drill plays once", async () => {
  const a = await boot({ claude: "full", state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("tl"));
  await a.page.click("#play"); await sleep(50);
  assert.equal(await a.page.$eval("#play", b => b.disabled), true);
  await ev(a, () => document.querySelector("#play").click()); await sleep(50);
  assert.equal(await ev(a, () => window.__spoken.length), 1);
  assert.equal(await a.page.$eval("#trxD", d => d.hidden), true);
  await a.close();
});

test("HARD T2 TTS: practice replays and reveals the transcript after checking", async () => {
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
  await clean(a, "T2 practice tts");
  await a.close();
});

// ---------------- T3 complete the words ----------------
test("HARD T3 every Complete the Words item has exactly 10 blanks, all accepted", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  const ids = await ev(a, () => BANK.I.filter(i => i.n === "tr.cw").map(i => i.id));
  assert.ok(ids.length >= 6);
  for (const id of ids) {
    await ev(a, id => __only("tr.cw", id), id);
    await ev(a, () => window.__t.startSession("tr.cw"));
    assert.equal(await a.page.locator(".cwi").count(), 10, "item " + id);
    await ev(a, () => __answer(true));
    assert.match(await mainText(a), /10 of 10 words correct/, "item " + id);
  }
  await clean(a, "T3 all");
  await a.close();
});

test("T3 cw: auto-advance, check enabled after one input, case-insensitive partial credit, fixes shown", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("tr.cw"));
  const blanks = await ev(a, () => __cur()._blanks);
  assert.equal(await a.page.$eval("#go", b => b.disabled), true);
  await a.page.locator(".cwi").nth(0).click();
  await a.page.keyboard.type(blanks[0].toUpperCase());
  assert.equal(await a.page.$eval("#go", b => b.disabled), false);
  assert.equal(await ev(a, () => [...document.querySelectorAll(".cwi")].indexOf(document.activeElement)), 1);
  for (let i = 1; i < 10; i++) { await a.page.locator(".cwi").nth(i).fill(i < 6 ? blanks[i] : "zzz"); }
  await a.page.click("#go");
  assert.match(await mainText(a), /6 of 10 words correct/);
  const fixes = await a.page.$$eval(".fix", f => f.map(x => x.textContent));
  assert.deepEqual(fixes, blanks.slice(6));
  assert.equal(await a.page.locator(".cwi.ok").count(), 6);
  await a.page.click("#go");
  await a.page.waitForSelector("#again");
  assert.match(await a.page.textContent(".big"), /^60%$/);
  await clean(a, "T3 partial");
  await a.close();
});

// ---------------- T4 build a sentence ----------------
test("T4 bs UI: build, remove, clear, check gating, capitalization, end punctuation", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  const id = await ev(a, () => BANK.I.find(i => i.n === "tw.bs" && i.q.startsWith("The meeting")).id);
  await ev(a, id => __only("tw.bs", id), id);
  await ev(a, () => window.__t.startSession("tw.bs"));
  const pool = await a.page.$$eval("#pool .chipw", c => c.map(x => x.textContent).sort());
  assert.deepEqual(pool, ["at", "noon", "starts", "the meeting"]);
  const chip = i => a.page.click(`#pool .chipw[data-w="${i}"]`);
  await chip(2); await chip(0);
  assert.deepEqual(await a.page.$$eval("#slots .chipw", c => c.map(x => x.textContent)), ["At", "the meeting"]);
  assert.equal(await a.page.locator("#pool .chipw:not([hidden])").count(), 2);
  assert.equal(await a.page.$eval("#go", b => b.disabled), true);
  await a.page.click('#slots .chipw[data-j="0"]'); // remove "at"
  assert.deepEqual(await a.page.$$eval("#slots .chipw", c => c.map(x => x.textContent)), ["The meeting"]);
  await a.page.click("#clr");
  assert.equal(await a.page.locator("#slots .chipw").count(), 0);
  assert.equal(await a.page.locator("#pool .chipw:not([hidden])").count(), 4);
  for (const i of [0, 1, 2]) await chip(i);
  assert.equal(await a.page.$eval("#go", b => b.disabled), true);
  await chip(3);
  assert.equal(await a.page.$eval("#go", b => b.disabled), false);
  assert.equal((await a.page.innerText("#slots")).replace(/\s+/g, " ").trim(), "The meeting starts at noon .");
  await a.page.click("#go");
  assert.match(await a.page.innerText("#fbk"), /Correct/);
  await clean(a, "T4 ui");
  await a.close();
});

test("HARD T4 every Build a Sentence item: correct order scores 1, wrong order 0", async () => {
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
  await clean(a, "T4 all");
  await a.close();
});

test("EDGE T4 bs with duplicate tokens: swapped identical chips still score 1", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => { BANK.I.push({ n: "tw.bs", d: 2, t: "bs", c: "What happened?", q: "the dog/chased/the dog/home.", id: "dup1" }); __only("tw.bs", "dup1"); });
  await ev(a, () => window.__t.startSession("tw.bs"));
  for (const i of [2, 1, 0, 3]) await a.page.click(`#pool .chipw[data-w="${i}"]`);
  await a.page.click("#go");
  assert.match(await a.page.innerText("#fbk"), /^Correct/);
  await a.close();
});

// ---------------- T5 listen and repeat ----------------
test("HARD T5 rp without TTS: sentence shown then hidden; exact 5/5, partial lower, diff shown", async () => {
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
  await clean(a, "T5");
  await a.close();
});

test("EDGE T5 rp scoring: digits for number words and extra words", async () => {
  const a = await boot();
  const r = await ev(a, () => {
    const t = window.__t;
    return [t.rpScore(t.matchWords("Appointments usually last about twenty minutes.", "appointments usually last about 20 minutes").score),
      t.rpScore(t.matchWords("Wear safety glasses at all times.", "wear safety glasses at all times please okay").score),
      t.rpScore(t.matchWords("Wear safety glasses at all times.", "").score)];
  });
  assert.equal(r[0], 5);
  assert.ok(r[1] < 5 && r[1] > 0);
  assert.equal(r[2], 0);
  await a.close();
});

// ---------------- T6 interview and writing ----------------
async function accelerateTimers(a) { await ev(a, () => { const o = window.setInterval; window.setInterval = (f, ms) => o(f, ms === 1000 ? 2 : ms); }); }

test("HARD T6 interview: counter, >=5 words gate, timer starts on focus, Time's up, self-check fallback", async () => {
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
  await clean(a, "T6 iv");
  await a.close();
});

test("HARD T6 interview Time's up text after 45 s (timers accelerated)", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("ts.iv"));
  await accelerateTimers(a);
  await a.page.focus("#say");
  await a.page.waitForFunction(() => /Time's up/.test(document.querySelector("#tm").textContent), null, { timeout: 3000 });
  assert.equal(await a.page.textContent("#tm"), "Time's up (finish your sentence)");
  await a.close();
});

for (const node of ["tw.em", "tw.ad"]) {
  test(`T6 ${node}: >=15 words gate, timer, Time's up, Claude band shown and mastery moves`, async () => {
    const a = await boot({ claude: "full", state: placedState("TOEFL", 50) });
    await ev(a, k => window.__t.startSession(k), node);
    const min = await ev(a, () => __cur().min);
    assert.equal(await a.page.textContent("#tm"), `${min}:00`);
    await accelerateTimers(a); // before the first fill, which focuses the box and starts the clock
    await a.page.fill("#say", Array(14).fill("word").join(" "));
    assert.equal(await a.page.textContent("#wcN"), "14 words");
    assert.equal(await a.page.$eval("#go", b => b.disabled), true);
    await a.page.fill("#say", Array(15).fill("word").join(" "));
    assert.equal(await a.page.$eval("#go", b => b.disabled), false);
    await a.page.waitForFunction(() => /Time's up/.test(document.querySelector("#tm").textContent), null, { timeout: 8000 });
    await ev(a, () => { window.__nextGrade = { band: 4, summary: "Solid", strengths: ["clear"], fixes: ["more detail"], better: "Better." }; });
    await a.page.click("#go");
    await a.page.waitForFunction(() => /Continue/.test(document.querySelector("#go").textContent));
    const fb = await a.page.innerText("#fbk");
    assert.match(fb, /0–5 rubric\s*4\s*\/ 5/);
    assert.match(fb, /Solid/);
    const p = await ev(a, () => window.__grades[0]);
    assert.match(p, node === "tw.em" ? /Write an Email/ : /Academic Discussion/);
    await a.page.click("#go");
    await a.page.waitForSelector("#again");
    const m = await ev(a, k => window.__t.S.m[k], node);
    assert.equal(Math.round(m), 62); // 50 + .4*(80-50)
    await clean(a, "T6 " + node);
    await a.close();
  });
}

test("T6 writing with Claude failing shows the busy message and self-check", async () => {
  const a = await boot({ claude: "fail", state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSession("tw.ad"));
  await a.page.fill("#say", LONG);
  await a.page.click("#go");
  await a.page.waitForSelector(".selfc");
  assert.match(await a.page.innerText("#fbk"), /Claude feedback is busy right now/);
  assert.equal(await a.page.textContent("#go"), "Score it");
  await clean(a, "T6 fail");
  await a.close();
});

// ---------------- T7 practice for every node ----------------
const NODES = ["tr.cw", "tr.dl", "tr.ac", "tl.cr", "tl.cv", "tl.an", "tl.at", "tw.bs", "tw.em", "tw.ad", "ts.rp", "ts.iv"];
for (const k of NODES) {
  test(`T7 practice ${k}: right answers raise mastery, wrong lower it, log entry`, async () => {
    for (const good of [true, false]) {
      const a = await boot({ claude: /tw\.em|tw\.ad|ts\.iv/.test(k) && good ? "full" : "none", state: placedState("TOEFL", 50) });
      await runSession(a, k, good);
      const S = await ev(a, () => window.__t.S);
      assert.ok(good ? S.m[k] > 50 : S.m[k] < 50, `${k} good=${good} m=${S.m[k]}`);
      assert.equal(S.log[0].k, k);
      const big = await a.page.textContent(".big");
      assert.match(big, /^(\d+%|\d+\/\d+)$/);
      if (good) assert.match(big, /^(100%|(\d+)\/\2)$/);
      assert.match(await mainText(a), new RegExp(`Mastery ${good ? "\\+" : "-"}\\d+ points`));
      await clean(a, `T7 ${k} ${good}`);
      await a.close();
    }
  });
}

// ---------------- T8 timed drills ----------------
async function runDrill(a, sid, good) {
  await ev(a, s => window.__t.startSim(s), sid);
  let guard = 0;
  while (await ev(a, () => !window.__t.SM.over)) { await ev(a, g => __answer(g), good); if (++guard > 30) throw new Error("drill loop"); }
  await a.page.waitForSelector("#again");
}
const drillLabel = a => a.page.textContent(".big");

for (const sid of ["tr", "tl"]) {
  test(`T8 drill ${sid}: all right gives 6.0 · C2, review has correct answers`, async () => {
    const a = await boot({ state: placedState("TOEFL", 50) });
    await runDrill(a, sid, true);
    assert.equal(await drillLabel(a), "6.0 · C2");
    assert.match(await mainText(a), /100% of available credit\./);
    const n = await ev(a, () => window.__t.SM.q.length);
    assert.equal(await a.page.locator("details.rev").count(), n);
    assert.equal(await a.page.locator("details.rev .dotx.ok").count(), n);
    const corr = await a.page.$$eval("details.rev", d => d.map(x => /Correct:/.test(x.textContent)));
    const types = await ev(a, () => window.__t.SM.q.map(q => q.it.t));
    types.forEach((t, i) => { if (t === "mc") assert.ok(corr[i], "mc review shows correct answer"); });
    const S = await ev(a, () => window.__t.S);
    assert.equal(S.sims[0].sid, sid); assert.equal(S.sims[0].f, 100);
    assert.match(S.log[0].label, /^Timed /);
    assert.doesNotMatch(await allText(a), /undefined|NaN|\[object Object\]/);
    await clean(a, "T8 " + sid);
    await a.close();
  });
}

test("T8 drill skip everything: 1.0 · A1, review says Skipped", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("tl"));
  while (await ev(a, () => !window.__t.SM.over)) await a.page.click("#skipI");
  await a.page.waitForSelector("#again");
  assert.equal(await drillLabel(a), "1.0 · A1");
  const n = await ev(a, () => window.__t.SM.q.length);
  assert.equal((await allText(a)).match(/Your answer: Skipped/g).length, n);
  await clean(a, "T8 skip");
  await a.close();
});

test("T8 drill time up: unanswered counted, not reached shown", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("tr"));
  await ev(a, () => __answer(true));
  await ev(a, () => { window.__t.SM.end = Date.now(); });
  await a.page.waitForSelector("#again", { timeout: 3000 });
  const n = await ev(a, () => window.__t.SM.q.length);
  assert.match(await mainText(a), new RegExp(`with ${n - 1} items left unanswered when time ran out`));
  assert.equal((await mainText(a)).match(/not reached/g).length, n - 1);
  await clean(a, "T8 timeup");
  await a.close();
});

test("BUG T8 reading drill review shows the correct words for Complete the Words", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await runDrill(a, "tr", false);
  const blanks = await ev(a, () => window.__t.SM.q.find(x => x.it.t === "cw").it._blanks);
  const i = await ev(a, () => window.__t.SM.q.findIndex(x => x.it.t === "cw"));
  const rev = await a.page.locator("details.rev").nth(i).textContent();
  assert.match(rev, /Correct:/, "cw review entry has no correct answer at all: " + rev);
  blanks.forEach(b => assert.ok(rev.includes(b), "missing " + b));
  await a.close();
});

test("BUG T8 drill ended early does not claim time ran out", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("tl"));
  await ev(a, () => __answer(true));
  await ev(a, () => __answer(true));
  await a.page.click("#endS");
  await a.page.waitForSelector("#again");
  const n = await ev(a, () => window.__t.SM.q.length);
  const txt = await mainText(a);
  assert.match(txt, new RegExp(`${n - 2} items left unanswered`));
  assert.doesNotMatch(txt, /when time ran out/, "drill was ended by the student, the clock had time left");
  await a.close();
});

test("HARD T8 speaking drill: 7 rp then 4 iv, each one set in order", async () => {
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

test("T8 writing drill with Claude: em/ad graded and shown in review", async () => {
  const a = await boot({ claude: "full", state: placedState("TOEFL", 50) });
  await ev(a, () => { window.__nextGrade = { band: 5, summary: "Great", strengths: [], fixes: ["x"], better: "" }; });
  await runDrill(a, "tw", true);
  assert.equal(await drillLabel(a), "6.0 · C2");
  assert.equal((await mainText(a)).match(/score 5/g).length, 2);
  const S = await ev(a, () => window.__t.S);
  assert.ok(S.m["tw.em"] > 50 && S.m["tw.ad"] > 50);
  await clean(a, "T8 tw claude");
  await a.close();
});

test("T8 writing drill without Claude: em/ad marked unscored and mastery unchanged", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await runDrill(a, "tw", true);
  const txt = await allText(a);
  assert.equal(txt.match(/Claude scoring wasn't available/g).length, 2);
  assert.match(await drillLabel(a), /^\d\.\d · (A1|A2|B1|B2|C1|C2)$/);
  const S = await ev(a, () => window.__t.S);
  assert.equal(S.m["tw.em"], 50); assert.equal(S.m["tw.ad"], 50);
  assert.ok(S.m["tw.bs"] > 50);
  assert.match(txt, /Correct: /); // bs sentences
  assert.doesNotMatch(txt, /undefined|NaN|\[object Object\]/);
  await clean(a, "T8 tw none");
  await a.close();
});

test("BUG HARD T8 writing drill without Claude: ungraded em/ad must not count as 0 in the %", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await runDrill(a, "tw", true); // 5 perfect Build a Sentence + 2 unscored essays
  assert.equal(await drillLabel(a), "6.0 · C2", "all scorable items were right");
  assert.match(await mainText(a), /100% of available credit/);
  const S = await ev(a, () => window.__t.S);
  assert.equal(S.sims[0].f, 100);
  await a.close();
});

test("BUG T8 speaking drill without Claude: ungraded interview answers must not count as 0", async () => {
  const a = await boot({ state: placedState("TOEFL", 50) });
  await runDrill(a, "ts", true); // 7 perfect repeats + 4 unscored interview answers
  assert.equal(await drillLabel(a), "6.0 · C2");
  await a.close();
});

// ---------------- T9 home ----------------
const M = b => (b - 1) * 20; // mastery that gives band b
function bandState(bands) {
  const secs = { tr: ["cw", "dl", "ac"], tl: ["cr", "cv", "an", "at"], tw: ["bs", "em", "ad"], ts: ["rp", "iv"] };
  const over = {};
  Object.keys(secs).forEach((s, i) => secs[s].forEach(n => { over[s + "." + n] = M(bands[i]); }));
  return placedState("TOEFL", 50, over);
}
const CASES = [[[4, 4, 4.5, 4.5], "4.5 · B2"], [[6, 6, 6, 6], "6.0 · C2"], [[1, 1, 1, 1], "1.0 · A1"], [[5, 5, 5, 5.5], "5.0 · C1"], [[3, 3.5, 3, 3.5], "3.5 · B1"], [[2, 2, 2.5, 2], "2.0 · A2"], [[1.5, 1.5, 1, 2], "1.5 · A1"]];
for (const [bands, want] of CASES) {
  test(`T9 home overall band for sections ${bands.join("/")} is ${want}`, async () => {
    const a = await boot({ state: bandState(bands) });
    const chips = await a.page.$$eval(".chip", c => c.map(x => x.innerText.replace(/\s+/g, " ")));
    assert.match(chips[0], new RegExp(`Overall band, estimated ${want.replace(".", "\\.")}`));
    const old = +chips[1].match(/about (\d+)/)[1];
    const b = +want.slice(0, 3);
    assert.ok(old >= 0 && old <= 120 && old % 5 === 0);
    assert.ok(Math.abs(old - (b - 1) / 5 * 120) <= 2.5, `old scale ${old} for band ${b}`);
    const secBands = await a.page.$$eval(".skf span:first-child b", x => x.map(e => e.textContent));
    assert.deepEqual(secBands, bands.map(v => `${v.toFixed(1)} · ${v >= 6 ? "C2" : v >= 5 ? "C1" : v >= 4 ? "B2" : v >= 3 ? "B1" : v >= 2 ? "A2" : "A1"}`));
    assert.equal(await a.page.locator("#route .stn").count(), 12);
    assert.equal(await a.page.locator("#route .goal").count(), 1);
    await clean(a, "T9");
    await a.close();
  });
}

test("T9 CEFR mapping for every half band", async () => {
  const a = await boot();
  const r = await ev(a, () => [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6].map(b => window.__t.CEFR(b)));
  assert.deepEqual(r, ["A1", "A1", "A2", "A2", "B1", "B1", "B2", "B2", "C1", "C1", "C2"]);
  await a.close();
});

// ---------------- T10 integrated: placement -> home -> practice -> drill with no errors ----------------
test("HARD T10 full journey fresh user to drill with no JS errors or bad text", async () => {
  const a = await freshToeflPlacement();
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
