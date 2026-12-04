// GRE track, end to end through the UI: placement, practice, timed drills, home numbers, scoring extremes.
// Case IDs G1..G8. Tests whose name starts with "[EDGE]" are hard/edge cases worth keeping as regressions.
const test = require("node:test");
const assert = require("node:assert");
const { openApp, closeBrowser, placedState } = require("./helpers/harness");
test.after(closeBrowser);

const ESSAY = "I agree with the statement in part, because preserving history gives people a shared identity, " +
  "yet new construction meets real needs such as housing and schools. For example, my city restored an old mill " +
  "and also built a library, and both choices made the town better for everyone who lives there today.";

// ---------- in-page helpers ----------
const PAGE_HELPERS = `(() => {
  const t = window.__t;
  // record the raw item every Quant generator returns (genQ calls G[n] / MSQ[n] through the objects)
  ["G","MSQ"].forEach(o => Object.keys(t[o]).forEach(k => { const f = t[o][k]; t[o][k] = function(d){ const r = f.call(this, d); if (r) window.__lastGen = r; return r; }; }));
  window.__solveDI = () => {
    const rows = [...document.querySelectorAll(".dt tbody tr")].map(tr => { const td = tr.querySelectorAll("td"); return {n: td[0].textContent, y1: +td[1].textContent, y2: +td[2].textContent}; });
    const q = document.querySelector(".q").textContent;
    if (document.querySelector("#numIn")) {
      const r = rows.find(r => q.includes("enrollment in " + r.n));
      if (/By what percent/.test(q)) return {t: "num", a: Math.round((r.y2 - r.y1) / r.y1 * 100)};
      return {t: "num", a: Math.round(r.y2 / rows.reduce((s, x) => s + x.y2, 0) * 100)};
    }
    const best = rows.slice().sort((p, q) => (q.y2 - q.y1) / q.y1 - (p.y2 - p.y1) / p.y1)[0];
    const opts = [...document.querySelectorAll(".opt")];
    const b = opts.find(x => x.textContent.trim() === best.n);
    return {t: "mc", a: +b.dataset.o, o: opts.map(x => x.textContent)};
  };
  window.__item = () => {
    const v = t.view;
    if (v === "sess") return t.SE.q[t.SE.i];
    if (v === "sim") return t.SM.q[t.SM.i].it;
    if (v === "place") {
      const s = t.PL.ss[t.PL.si];
      if (s !== "gq") { const id = [...t.PL.used].pop(); return BANK.I.find(i => i.id === id); }
      if (/Data Interpretation/.test(document.querySelector(".rhead h2").textContent)) return window.__solveDI();
      const raw = window.__lastGen;
      if (raw.t === "num" && document.querySelector(".opt")) {
        const opts = [...document.querySelectorAll(".opt")];
        const b = opts.find(x => x.querySelector("span").textContent === String(raw.a));
        return {t: "mc", a: +b.dataset.o, o: opts.map(x => x.textContent)};
      }
      return raw;
    }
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

async function open(opts) {
  const a = await openApp(opts);
  await a.page.evaluate(PAGE_HELPERS);
  return a;
}
const ev = (a, f, arg) => a.page.evaluate(f, arg);
const mainText = a => a.page.innerText("#main");
const allText = a => a.page.textContent("#main"); // includes collapsed <details>
async function noJunk(a, where = "") {
  const t = await allText(a);
  for (const bad of ["undefined", "NaN", "[object Object]"]) assert.ok(!t.includes(bad), `"${bad}" visible ${where}: ` + t.slice(0, 300));
}
function noErrors(a) { assert.deepEqual(a.errors, [], "JS errors: " + a.errors.join("\n")); }

/** Answer the current item (correct or wrong) and submit. Continues past practice feedback for objective items. */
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
async function startGREOnboarding(a) {
  await a.page.click('.trk[data-t="GRE"]');
  await a.page.waitForSelector("#onbF");
}
async function plMeter(a) { return (await a.page.textContent(".meter span:last-child")).trim(); }
async function goHomeState(a) { return ev(a, () => JSON.parse(JSON.stringify(window.__t.S))); }

// ================= G1 placement =================
test("G1 fresh GRE user: onboarding saves goals, placement is 6 Verbal + 6 Quant + 1 essay, all correct -> high levels", async () => {
  const a = await open({ claude: "full" });
  await startGREOnboarding(a);
  await a.page.fill("#fName", "Ana");
  // out-of-range values are blocked by native form validation (no placement starts)
  await a.page.fill("#fGq", "200");
  await a.page.click("#startPl");
  assert.equal(await ev(a, () => window.__t.view), "onb");
  await a.page.fill("#fGv", "165"); await a.page.fill("#fGq", "158"); await a.page.fill("#fGw", "5.5");
  await a.page.click("#startPl");
  const S0 = await goHomeState(a);
  assert.deepEqual([S0.tg.gv, S0.tg.gq, S0.tg.gw], [165, 158, 5.5]);
  const seen = [];
  for (let i = 0; i < 12; i++) {
    const h = await a.page.textContent(".rhead h2");
    seen.push(h);
    assert.equal(await plMeter(a), `${i} of 13`);
    assert.equal(await a.page.locator(".dots i").count(), 6);
    await answer(a, true);
  }
  assert.equal(seen.filter(h => /Verbal Reasoning/.test(h)).length, 6);
  assert.equal(seen.filter(h => /Quantitative Reasoning/.test(h)).length, 6);
  assert.match(await a.page.textContent(".rhead h2"), /Analytical Writing · Analyze an Issue/);
  assert.equal(await plMeter(a), "12 of 13");
  assert.match(await mainText(a), /10:00/, "placement essay is 10 minutes");
  await ev(a, () => { window.__nextGrade = {band: 6, summary: "great", strengths: ["x"], fixes: ["y"], better: "z"}; });
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector("#go:has-text('Continue')");
  await a.page.click("#go");
  await a.page.waitForSelector("text=Placement complete");
  const S = await goHomeState(a);
  assert.equal(S.placed.GRE, true);
  const lv = await ev(a, () => ({gv: window.__t.lvOf(window.__t.skM("gv")), gq: window.__t.lvOf(window.__t.skM("gq")), gw: window.__t.est("gw", window.__t.skM("gw"))}));
  assert.ok(lv.gv >= 5, "verbal level " + lv.gv); assert.ok(lv.gq >= 5, "quant level " + lv.gq); assert.ok(lv.gw >= 5.5, "writing " + lv.gw);
  assert.equal(S.route.GRE.length, 11);
  await noJunk(a, "placement results");
  await a.page.click("#toMap");
  assert.match(await a.page.textContent("h1"), /Ana, your GRE prep is at Level/);
  noErrors(a);
  await a.close();
});

test("G1 all 'I don't know' gives low levels in every section", async () => {
  const a = await open();
  await startGREOnboarding(a);
  await a.page.click("#startPl");
  for (let i = 0; i < 12; i++) await a.page.click("#idk");
  assert.match(await a.page.textContent(".rhead h2"), /Analytical Writing/);
  await a.page.click("#idk");
  await a.page.waitForSelector("text=Placement complete");
  const r = await ev(a, () => ({gv: window.__t.skM("gv"), gq: window.__t.skM("gq"), gw: window.__t.nm("gw.es")}));
  assert.ok(r.gv < 15 && r.gq < 15, JSON.stringify(r));
  assert.ok(r.gw < 35, JSON.stringify(r));
  await noJunk(a); noErrors(a);
  await a.close();
});

test("G1 'Skip Verbal' sets Verbal low and moves straight to Quant", async () => {
  const a = await open();
  await startGREOnboarding(a);
  await a.page.click("#startPl");
  await answer(a, true); // one Verbal item answered, then skip the rest
  assert.match(await a.page.textContent("#skipS"), /Skip Verbal Reasoning/);
  await a.page.click("#skipS");
  assert.match(await a.page.textContent(".rhead h2"), /Quantitative Reasoning/);
  assert.equal(await plMeter(a), "6 of 13");
  const m = await ev(a, () => ["tc", "se", "rc", "ra"].map(n => window.__t.S.m["gv." + n]));
  assert.deepEqual(m, [10, 10, 10, 10]);
  await a.page.click("#skipS"); // Quant
  assert.equal(await plMeter(a), "12 of 13");
  await a.page.click("#skipS"); // Writing
  await a.page.waitForSelector("text=Placement complete");
  noErrors(a);
  await a.close();
});

// ================= G2 placement essay =================
async function toPlacementEssay(a) {
  await startGREOnboarding(a);
  await a.page.click("#startPl");
  await a.page.click("#skipS"); await a.page.click("#skipS");
  assert.match(await a.page.textContent(".rhead h2"), /Analytical Writing/);
}
test("G2 placement essay without Claude: self-check fallback, boxes give a score, placement completes", async () => {
  const a = await open();
  await toPlacementEssay(a);
  assert.equal(await a.page.isDisabled("#go"), true);
  await a.page.fill("#say", "too short essay");
  assert.equal(await a.page.isDisabled("#go"), true, "needs 15 words");
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector(".selfc");
  assert.match(await mainText(a), /isn't available in this view/);
  assert.equal(await a.page.locator(".selfc").count(), 5);
  const boxes = a.page.locator(".selfc");
  for (let i = 0; i < 3; i++) await boxes.nth(i).check();
  assert.equal(await a.page.textContent("#go"), "Score it");
  await a.page.click("#go");
  assert.match(await mainText(a), /Self-check score \(3 of 5 boxes\)/);
  assert.match(await a.page.textContent(".fb .band"), /^3\.5/);
  await a.page.click("#go");
  await a.page.waitForSelector("text=Placement complete");
  const m = await ev(a, () => window.__t.S.m["gw.es"]);
  assert.equal(m, Math.round(3.5 / 6 * 100));
  await noJunk(a); noErrors(a);
  await a.close();
});

test("G2 placement essay with Claude gets a band and completes", async () => {
  const a = await open({ claude: "full" });
  await toPlacementEssay(a);
  await ev(a, () => { window.__nextGrade = {band: 4, summary: "Solid.", strengths: ["clear"], fixes: ["examples"], better: "b"}; });
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector("#go:has-text('Continue')");
  assert.match(await a.page.textContent(".fb .band"), /^4\.0/);
  assert.equal(await ev(a, () => window.__grades.length), 1);
  await a.page.click("#go");
  await a.page.waitForSelector("text=Placement complete");
  assert.equal(await ev(a, () => window.__t.est("gw", window.__t.skM("gw"))), 4);
  noErrors(a);
  await a.close();
});

test("G2 placement essay with Claude failing shows 'busy' fallback", async () => {
  const a = await open({ claude: "fail" });
  await toPlacementEssay(a);
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector(".selfc");
  assert.match(await mainText(a), /Claude feedback is busy right now/);
  await a.page.click("#go"); // 0 boxes
  assert.match(await a.page.textContent(".fb .band"), /^0/);
  await a.page.click("#go");
  await a.page.waitForSelector("text=Placement complete");
  noErrors(a);
  await a.close();
});

// ================= G3 practice for every node =================
const NODES = ["gv.tc", "gv.se", "gv.rc", "gv.ra", "gq.ar", "gq.al", "gq.ge", "gq.da", "gq.qc", "gq.di"];
for (const k of NODES) {
  test(`G3 practice ${k}: all correct raises mastery, all wrong lowers it, log, again, next`, async () => {
    const a = await open({ state: placedState("GRE", 50) });
    await ev(a, k => window.__t.startSession(k), k);
    const n = await ev(a, () => window.__t.SE.q.length);
    assert.ok(n >= 3, "queue length " + n);
    assert.match(await mainText(a), /On the real test:/);
    for (let i = 0; i < n; i++) { await answer(a, true); }
    assert.match(await a.page.textContent(".res h1"), /./);
    assert.equal((await a.page.textContent(".big")).trim(), `${n}/${n}`);
    let S = await goHomeState(a);
    assert.ok(S.m[k] > 50, `mastery rose: ${S.m[k]}`);
    assert.equal(S.log.length, 1); assert.equal(S.log[0].k, k); assert.equal(S.log[0].r, `${n}/${n}`);
    await noJunk(a, "results " + k);
    const nx = await ev(a, k => window.__t.plan().find(x => x !== k) || k, k);
    // Practice this again -> same node, now all wrong
    await a.page.click("#again");
    assert.equal(await ev(a, () => window.__t.SE.k), k);
    const before = S.m[k];
    const n2 = await ev(a, () => window.__t.SE.q.length);
    for (let i = 0; i < n2; i++) { await answer(a, false); await noJunk(a, "after wrong " + k); }
    assert.equal((await a.page.textContent(".big")).trim(), `0/${n2}`);
    S = await goHomeState(a);
    assert.ok(S.m[k] < before, `mastery fell: ${before} -> ${S.m[k]}`);
    assert.equal(S.log.length, 2);
    const nx2 = await ev(a, k => window.__t.plan().find(x => x !== k) || k, k);
    await a.page.click("#nxt");
    assert.equal(await ev(a, () => window.__t.SE.k), nx2);
    assert.equal(await ev(a, () => window.__t.view), "sess");
    void nx;
    noErrors(a);
    await a.close();
  });
}

test("G3 practice gw.es without Claude: self-check, 5 boxes raise mastery, 0 boxes lower it", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSession("gw.es"));
  assert.equal(await a.page.textContent("#go"), "Get feedback");
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector(".selfc");
  for (let i = 0; i < 5; i++) await a.page.locator(".selfc").nth(i).check();
  await a.page.click("#go");
  assert.match(await a.page.textContent(".fb .band"), /^6/);
  assert.match(await a.page.textContent("#mTxt"), /70% .*\(\+20\)/);
  await a.page.click("#go");
  assert.equal((await a.page.textContent(".big")).trim(), "100%");
  assert.equal(await ev(a, () => window.__t.S.m["gw.es"]), 70);
  await a.page.click("#again");
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector(".selfc");
  await a.page.click("#go"); await a.page.click("#go");
  assert.equal((await a.page.textContent(".big")).trim(), "0%");
  assert.equal(await ev(a, () => window.__t.S.m["gw.es"]), 42);
  assert.equal(await ev(a, () => window.__t.S.log.length), 2);
  await noJunk(a); noErrors(a);
  await a.close();
});

test("G3 'End session' on the first item returns home without a log entry; later it scores the partial session", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSession("gv.se"));
  await a.page.click("#quit");
  assert.equal(await ev(a, () => window.__t.view), "home");
  assert.equal(await ev(a, () => window.__t.S.log.length), 0);
  await ev(a, () => window.__t.startSession("gv.se"));
  await answer(a, true);
  await a.page.click("#quit");
  assert.equal((await a.page.textContent(".big")).trim(), "1/1");
  assert.equal(await ev(a, () => window.__t.S.log.length), 1);
  noErrors(a);
  await a.close();
});

// ================= G4 interaction rules =================
async function sessionWith(a, k, pred) {
  // start sessions until the first item satisfies pred (item types are random for some nodes)
  for (let tries = 0; tries < 60; tries++) {
    await ev(a, k => window.__t.startSession(k), k);
    const ok = await ev(a, p => new Function("it", "return " + p)(window.__t.SE.q[0]), pred);
    if (ok) return ev(a, () => window.__t.SE.q[0]);
  }
  throw new Error("no item matching " + pred);
}
test("G4 Sentence Equivalence: exactly 2 picks, a third drops the oldest; locked after Check; highlighting", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  const it = await sessionWith(a, "gv.se", "it.t==='se'");
  const wrong = [0, 1, 2, 3, 4, 5].filter(i => !it.a.includes(i));
  const c = i => a.page.click(`.opt[data-o="${i}"]`);
  const selected = () => ev(a, () => [...document.querySelectorAll(".opt.sel")].map(x => +x.dataset.o).sort());
  await c(wrong[0]);
  assert.equal(await a.page.isDisabled("#go"), true, "one pick is not enough");
  await c(it.a[0]);
  assert.equal(await a.page.isDisabled("#go"), false);
  await c(it.a[1]); // third pick drops wrong[0]
  assert.deepEqual(await selected(), [...it.a].sort());
  assert.equal(await a.page.isDisabled("#go"), false);
  await c(it.a[1]); // un-pick -> 1 selected
  assert.equal(await a.page.isDisabled("#go"), true);
  await c(wrong[1]);
  await a.page.click("#go"); // one right, one wrong -> no partial credit
  assert.match(await a.page.textContent("#fbk"), /Not quite/);
  await c(wrong[2]); // locked
  assert.deepEqual(await selected(), [it.a[0], wrong[1]].sort());
  const right = await ev(a, () => [...document.querySelectorAll(".opt.right")].map(x => +x.dataset.o).sort());
  const wr = await ev(a, () => [...document.querySelectorAll(".opt.wrong")].map(x => +x.dataset.o));
  assert.deepEqual(right, [...it.a].sort()); assert.deepEqual(wr, [wrong[1]]);
  noErrors(a);
  await a.close();
});

test("G4 select-one-or-more needs at least one pick; partial picks score 0", async () => {
  const a = await open({ state: placedState("GRE", 80) });
  const it = await sessionWith(a, "gq.ar", "it.t==='ms'");
  assert.equal(await a.page.isDisabled("#go"), true);
  await a.page.click(`.opt[data-o="${it.a[0]}"]`);
  assert.equal(await a.page.isDisabled("#go"), false);
  await a.page.click(`.opt[data-o="${it.a[0]}"]`);
  assert.equal(await a.page.isDisabled("#go"), true, "deselecting all disables");
  await a.page.click(`.opt[data-o="${it.a[0]}"]`);
  await a.page.click("#go");
  assert.match(await a.page.textContent("#fbk"), /Not quite/, "only one of two correct choices -> wrong");
  assert.equal(await a.page.locator(".opt.right").count(), it.a.length);
  noErrors(a);
  await a.close();
});

test("G4 text completion needs every blank; wrong blank is highlighted", async () => {
  const a = await open({ state: placedState("GRE", 80) });
  const it = await sessionWith(a, "gv.tc", "it.t==='tc' && it.bl.length===3");
  for (let bi = 0; bi < 3; bi++) {
    assert.equal(await a.page.isDisabled("#go"), true, "blank " + bi + " still empty");
    await a.page.click(`.tco[data-b="${bi}"][data-o="${bi === 2 ? 1 : it.a[bi]}"]`);
  }
  // change blank 0 selection: only one selected per column
  await a.page.click(`.tco[data-b="0"][data-o="2"]`); await a.page.click(`.tco[data-b="0"][data-o="${it.a[0]}"]`);
  assert.equal(await a.page.locator('.tco.sel[data-b="0"]').count(), 1);
  assert.equal(await a.page.isDisabled("#go"), false);
  await a.page.click("#go");
  assert.match(await a.page.textContent("#fbk"), /Not quite/);
  assert.equal(await a.page.locator(".tco.right").count(), 3);
  assert.equal(await a.page.locator('.tco.wrong[data-b="2"][data-o="1"]').count(), 1);
  await a.page.click(`.tco[data-b="2"][data-o="${it.a[2]}"]`);
  assert.equal(await a.page.locator('.tco.sel[data-b="2"]').getAttribute("data-o"), "1", "locked after check");
  noErrors(a);
  await a.close();
});

test("G4 numeric entry: Enter submits, then Enter on Continue advances; fractions accepted", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  const it = await sessionWith(a, "gq.ar", "it.t==='num'");
  assert.equal(await a.page.isDisabled("#go"), true);
  await a.page.fill("#numIn", `${it.a * 2}/2`);
  await a.page.press("#numIn", "Enter");
  assert.match(await a.page.textContent("#fbk"), /Correct/);
  assert.equal(await a.page.textContent("#go"), "Continue");
  await a.page.keyboard.press("Enter"); // focus is on Continue
  assert.equal(await ev(a, () => window.__t.SE.i), 1);
  noErrors(a);
  await a.close();
});

test("G4 single-choice: can't change after Check; right and wrong highlighted", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  const it = await sessionWith(a, "gv.ra", "it.t==='mc'");
  const w = (it.a + 1) % it.o.length;
  await a.page.click(`.opt[data-o="${w}"]`);
  await a.page.click("#go");
  await a.page.click(`.opt[data-o="${it.a}"]`);
  assert.equal(await a.page.locator(".opt.sel").getAttribute("data-o"), String(w));
  assert.equal(await a.page.locator(".opt.right").getAttribute("data-o"), String(it.a));
  assert.equal(await a.page.locator(".opt.wrong").getAttribute("data-o"), String(w));
  noErrors(a);
  await a.close();
});

// ================= G5 timed drills =================
test("[EDGE] G5 Verbal drill has the 12 questions its card promises", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  const lens = [];
  for (let i = 0; i < 8; i++) { await ev(a, () => window.__t.startSim("gv")); lens.push(await ev(a, () => window.__t.SM.q.length)); }
  assert.match(await ev(a, () => window.__t.SIM.gv.note), /^12 questions/);
  assert.deepEqual(lens, lens.map(() => 12), "drill lengths: " + lens.join(","));
  await a.close();
});
async function finishDrill(a, correct = true) {
  for (let i = 0; i < 40 && (await ev(a, () => window.__t.view === "sim" && !window.__t.SM.over)); i++) await answer(a, correct);
  await a.page.waitForSelector("#again");
}
for (const sid of ["gv", "gq"]) {
  test(`G5 timed drill ${sid}: all correct -> 170, review shows correct answers, mastery rises`, async () => {
    const a = await open({ state: placedState("GRE", 50) });
    await ev(a, sid => window.__t.startSim(sid), sid);
    const N = await ev(a, () => window.__t.SM.q.length);
    assert.match(await a.page.textContent("#clock"), new RegExp(sid === "gv" ? "18:00|17:5" : "21:00|20:5"));
    await finishDrill(a, true);
    assert.equal((await a.page.textContent(".big")).trim(), "170");
    const t = await mainText(a);
    assert.match(t, /100% of available credit\. /);
    assert.equal(await a.page.locator("details.rev").count(), N);
    // every review entry has a "Correct:" line with the right answer text
    const chk = await ev(a, () => window.__t.SM.q.map((q, i) => {
      const it = q.it, d = document.querySelectorAll("details.rev")[i].textContent;
      const exp = it.t === "mc" ? it.o[it.a] : it.t === "ms" || it.t === "se" ? it.a.map(j => it.o[j]).join("; ") : it.t === "tc" ? it.bl.map((b, j) => b[it.a[j]]).join(" · ") : String(it.a);
      return d.includes("Correct: " + exp) ? null : `${i} ${it.t}: ${exp} | ${d.slice(0, 200)}`;
    }).filter(Boolean));
    assert.deepEqual(chk, []);
    const S = await goHomeState(a);
    assert.equal(S.sims.length, 1); assert.equal(S.sims[0].f, 100);
    assert.equal(S.log[0].label, `Timed ${sid === "gv" ? "verbal" : "quant"} section`);
    for (const [k] of (await ev(a, sid => window.__t.SIM[sid].plan, sid))) assert.ok(S.m[k] > 50, k + " " + S.m[k]);
    await noJunk(a, "drill review"); noErrors(a);
    await a.close();
  });
}

test("G5 drill: skip an item, end early -> unanswered count, singular vs plural", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gq"));
  await a.page.click("#skipI");
  assert.match(await a.page.textContent(".meter span"), /Item 2 of 12/);
  for (let i = 0; i < 10; i++) await answer(a, true);
  await a.page.click("#endS");
  await a.page.waitForSelector("#again");
  let t = await allText(a);
  assert.match(t, /with 1 item left unanswered/);
  assert.match(t, /Your answer: Skipped/);
  assert.match(t, /not reached/);
  assert.equal(await ev(a, () => window.__t.SM.res.filter(Boolean).length), 11);
  // plural
  await a.page.click("#again");
  await answer(a, true);
  await a.page.click("#endS");
  await a.page.waitForSelector("#again");
  t = await mainText(a);
  assert.match(t, /with 11 items left unanswered/);
  await noJunk(a); noErrors(a);
  await a.close();
});

test("[EDGE] G5 ending a drill early must not say 'when time ran out'", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gv"));
  await answer(a, true);
  await a.page.click("#endS");
  await a.page.waitForSelector("#again");
  const t = await mainText(a);
  assert.match(t, /\d+ items left unanswered/);
  assert.ok(!/when time ran out/.test(t), "user ended the drill with 17 minutes left, yet results say: " + t.match(/[^.]*unanswered[^.]*/)[0]);
  await a.close();
});

test("[EDGE] G5 time running out finishes once; a stale answer after time's up is not recorded", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gv"));
  await answer(a, true);
  await answer(a, true);
  // keep handles to the live item's buttons, then expire the clock
  const it = await ev(a, () => window.__item());
  await ev(a, a0 => { window.__oldOpts = [...document.querySelectorAll(".opt, .tco")]; window.__oldGo = document.querySelector("#go"); window.__t.SM.end = Date.now() - 1; }, it.a);
  await a.page.waitForSelector("#again", { timeout: 5000 });
  await a.page.waitForTimeout(1200); // give any second timer tick a chance
  let S = await goHomeState(a);
  assert.equal(S.sims.length, 1, "finished exactly once"); assert.equal(S.log.length, 1);
  const t = await mainText(a);
  const left = await ev(a, () => window.__t.SM.q.length - 2);
  assert.match(t, new RegExp(`with ${left} items left unanswered when time ran out`));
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

test("G5 essay drill without Claude -> 'Not scored' and gw.es mastery unchanged", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  await ev(a, () => window.__t.startSim("gw"));
  assert.match(await a.page.textContent("#clock"), /30:00|29:5/);
  assert.equal(await a.page.textContent("#go"), "Submit and continue");
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector("#again");
  assert.equal((await a.page.textContent(".big")).trim(), "Not scored");
  assert.match(await allText(a), /Claude scoring wasn't available/);
  assert.equal(await ev(a, () => window.__t.S.m["gw.es"]), 50);
  await noJunk(a); noErrors(a);
  await a.close();
});

test("[EDGE] G5 unscored essay drill must not be logged or summarized as 0%", async () => {
  const a = await open({ state: placedState("GRE", 50) });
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

test("G5 essay drill with Claude -> 'x.x / 6', review shows summary and fixes, mastery moves", async () => {
  const a = await open({ state: placedState("GRE", 50), claude: "full" });
  await ev(a, () => { window.__nextGrade = {band: 5, summary: "Strong essay.", strengths: ["s"], fixes: ["fix one", "fix two"], better: "b"}; });
  await ev(a, () => window.__t.startSim("gw"));
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector("#again");
  assert.equal((await a.page.textContent(".big")).trim(), "5.0 / 6");
  await a.page.click("details.rev summary");
  const t = await mainText(a);
  assert.match(t, /score 5/); assert.match(t, /Strong essay\./); assert.match(t, /fix two/);
  assert.ok((await ev(a, () => window.__t.S.m["gw.es"])) > 50);
  await noJunk(a); noErrors(a);
  await a.close();
});

// ================= G6 home numbers =================
test("G6 home: V+Q estimate, writing chip, targets, level, Next up, 11 stations + goal, mastered stations", async () => {
  const st = placedState("GRE", 40, { "gv.tc": 90, "gq.qc": 85, "gw.es": 63 });
  st.tg = { gv: 158, gq: 166, gw: 4, tf: 5 };
  const a = await open({ state: st });
  const x = await ev(a, () => { const t = window.__t; return { vq: t.est("gv", t.skM("gv")) + t.est("gq", t.skM("gq")), w: t.est("gw", t.skM("gw")), L: t.lvOf(t.overall().M), next: t.nodeName ? null : t.plan()[0], tgv: t.tgM("gv"), tgq: t.tgM("gq"), tgw: t.tgM("gw") }; });
  const chips = await a.page.locator(".chip strong").allTextContents();
  assert.equal(chips[0], String(x.vq)); assert.ok(x.vq >= 260 && x.vq <= 340);
  assert.equal(chips[1], x.w.toFixed(1)); assert.equal(x.w * 2 % 1, 0); assert.equal(x.w, 4); // 63% of 6 -> 3.78 -> 4.0? half steps
  const em = await a.page.locator(".chip em").allTextContents();
  assert.deepEqual(em, ["target 324", "target 4.0"]);
  const h1 = await a.page.textContent("h1");
  assert.match(h1, new RegExp(`Level ${x.L}: `));
  const p0 = await ev(a, () => window.__t.plan()[0]);
  const p0name = await ev(a, k => { const [s, n] = k.split("."); return window.__t.SKM[s].nodes.find(z => z[0] === n)[1]; }, p0);
  assert.match(await mainText(a), new RegExp(`Next up: ${p0name}\\.`));
  assert.equal(await a.page.locator(".pc button[data-go]").first().getAttribute("data-go"), p0);
  assert.equal(await a.page.locator("#route .stn").count(), 11);
  assert.equal(await a.page.locator("#route .goal").count(), 1);
  assert.match(await a.page.textContent("#route .goal"), /Test day/);
  const done = await a.page.locator("#route .stn.done").evaluateAll(els => els.map(e => e.dataset.go + ":" + e.querySelector(".dot").innerText).sort());
  assert.deepEqual(done, ["gq.qc:✓", "gv.tc:✓"]);
  const gold = await a.page.locator('.nodes button[data-go="gv.tc"] .bar i').getAttribute("style");
  assert.match(gold, /gold/);
  assert.doesNotMatch(await a.page.locator('.nodes button[data-go="gv.se"] .bar i').getAttribute("style"), /gold/);
  const ticks = await a.page.locator(".skc .bar .tg").evaluateAll(els => els.map(e => parseFloat(e.style.left)));
  [x.tgv, x.tgq, x.tgw].forEach((v, i) => assert.ok(Math.abs(ticks[i] - v) < 0.01, `tick ${i}: ${ticks[i]} vs ${v}`));
  assert.deepEqual([x.tgv, x.tgq].map(Math.round), [70, 90]);
  assert.equal(await a.page.locator(".lv").first().textContent(), await ev(a, () => { const t = window.__t, L = t.lvOf(t.skM("gv")); return `Level ${L} · ${t.LV[L - 1]}`; }));
  await noJunk(a, "home"); noErrors(a);
  await a.close();
});

test("G6 estimates stay on the official scales at the extremes", async () => {
  for (const m of [0, 100]) {
    const a = await open({ state: placedState("GRE", m) });
    const chips = await a.page.locator(".chip strong").allTextContents();
    assert.equal(chips[0], m ? "340" : "260"); assert.equal(chips[1], m ? "6.0" : "0.0");
    await noJunk(a); noErrors(a);
    await a.close();
  }
  const a = await open();
  const ws = await ev(a, () => Array.from({ length: 101 }, (_, m) => window.__t.est("gw", m)));
  assert.ok(ws.every(w => w >= 0 && w <= 6 && (w * 2) % 1 === 0));
  await a.close();
});

// ================= G7 scoring extremes =================
for (const [name, grade, expect] of [
  ["band 7 clamps to 6", { band: 7, summary: "s", strengths: [], fixes: [], better: "" }, "6.0"],
  ["band -1 clamps to 0", { band: -1, summary: "s", strengths: [], fixes: [], better: "" }, "0.0"],
  ['band "4.5" string', { band: "4.5", summary: "s", fixes: ["f"] }, "4.5"],
  ["band 4.3 rounds to half", { band: 4.3 }, "4.5"],
  ["missing summary/fixes", { band: 3 }, "3.0"],
  ["NaN band -> fallback", { band: NaN, summary: "s" }, null],
  ["null band -> fallback", { band: null }, null],
]) {
  test(`[EDGE] G7 practice essay: ${name}`, async () => {
    const a = await open({ state: placedState("GRE", 50), claude: "full" });
    await ev(a, g => { window.__nextGrade = g; }, grade);
    await ev(a, () => window.__t.startSession("gw.es"));
    await a.page.fill("#say", ESSAY);
    await a.page.click("#go");
    if (expect == null) {
      await a.page.waitForSelector(".selfc");
    } else {
      await a.page.waitForSelector("#go:has-text('Continue')");
      assert.match(await a.page.textContent(".fb .band"), new RegExp("^" + expect.replace(".", "\\.") + " / 6"));
    }
    await noJunk(a, name);
    if (expect != null) { await a.page.click("#go"); await noJunk(a, name + " results"); }
    noErrors(a);
    await a.close();
  });
}

test("[EDGE] G7 essay drill with odd grades: band 7 -> 6.0 / 6, no undefined in review", async () => {
  for (const [g, lbl] of [[{ band: 7 }, "6.0 / 6"], [{ band: -1, summary: null, fixes: "nope" }, "0.0 / 6"], [{ band: "4.5" }, "4.5 / 6"]]) {
    const a = await open({ state: placedState("GRE", 50), claude: "full" });
    await ev(a, g => { window.__nextGrade = g; }, g);
    await ev(a, () => window.__t.startSim("gw"));
    await a.page.fill("#say", ESSAY);
    await a.page.click("#go");
    await a.page.waitForSelector("#again");
    assert.equal((await a.page.textContent(".big")).trim(), lbl);
    await a.page.click("details.rev summary");
    await noJunk(a, JSON.stringify(g)); noErrors(a);
    await a.close();
  }
});

test("[EDGE] G7 non-string summary/fixes from Claude must not render [object Object]", async () => {
  const a = await open({ state: placedState("GRE", 50), claude: "full" });
  await ev(a, () => { window.__nextGrade = { band: 4, summary: { text: "x" }, strengths: [{ a: 1 }], fixes: [{ b: 2 }], better: "" }; });
  await ev(a, () => window.__t.startSession("gw.es"));
  await a.page.fill("#say", ESSAY);
  await a.page.click("#go");
  await a.page.waitForSelector("#go:has-text('Continue')");
  await noJunk(a, "object summary");
  await a.close();
});

// ================= G8 content checks =================
test("[EDGE] G8 Data Interpretation tables never show floating-point noise", async () => {
  const a = await open();
  const bad = await ev(a, () => { const out = new Set(); for (let i = 0; i < 3000; i++) { const it = window.__t.genDI(1 + (i % 3)); const m = (it.q + " " + it.x).match(/\d+\.\d{5,}/g); if (m) m.forEach(x => out.add(x)); } return [...out]; });
  assert.deepEqual(bad, [], "genDI rendered: " + bad.join(", "));
  await a.close();
});

test("G8 practice item screens never show undefined/NaN across many generated Quant items", async () => {
  const a = await open({ state: placedState("GRE", 50) });
  for (const k of ["gq.ar", "gq.al", "gq.ge", "gq.da", "gq.qc", "gq.di"]) {
    for (let r = 0; r < 3; r++) {
      await ev(a, k => window.__t.startSession(k), k);
      const n = await ev(a, () => window.__t.SE.q.length);
      for (let i = 0; i < n; i++) { await noJunk(a, k); await answer(a, i % 2 === 0); }
      await noJunk(a, k + " results");
    }
  }
  noErrors(a);
  await a.close();
});
