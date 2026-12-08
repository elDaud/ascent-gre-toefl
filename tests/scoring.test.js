// Scoring: official score scales, timed drill results, Claude essay grades, Listen and Repeat, numeric entry
// and the answer rules of each question type.
const test = require("node:test");
const assert = require("node:assert");
const { withApp, openApp, closeBrowser, placedState, ev, clean, mainText, answer, runDrill, LONG } = require("./helpers/harness");
test.after(closeBrowser);

const big = a => a.page.textContent(".big").then(s => s.trim());
const S0 = () => ({ ...window.__t.S });

test("estimates use the official scales: GRE 130–170 and 0–6, TOEFL 1–6 bands in half steps with CEFR levels", async () => {
  // TOEFL sections set to these bands -> overall band (average rounded to the nearest half band)
  const CASES = [[[4, 4, 4.5, 4.5], "4.5 · B2"], [[6, 6, 6, 6], "6.0 · C2"], [[1, 1, 1, 1], "1.0 · A1"], [[3, 3.5, 3, 3.5], "3.5 · B1"], [[1.5, 1.5, 1, 2], "1.5 · A1"]];
  const secs = { tr: ["cw", "dl", "ac"], tl: ["cr", "cv", "an", "at"], tw: ["bs", "em", "ad"], ts: ["rp", "iv"] };
  await withApp({}, async a => {
    const r = await ev(a, () => { const t = window.__t; return {
      gv: [0, 50, 100].map(m => t.est("gv", m)), gw: [0, 50, 100, 47].map(m => t.est("gw", m)), tr: [0, 50, 100, 47].map(m => t.est("tr", m)),
      cefr: [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6].map(t.CEFR) }; });
    assert.deepEqual(r.gv, [130, 150, 170]);
    assert.deepEqual(r.gw, [0, 3, 6, 3]);
    assert.deepEqual(r.tr, [1, 3.5, 6, 3.5]);
    assert.deepEqual(r.cefr, ["A1", "A1", "A2", "A2", "B1", "B1", "B2", "B2", "C1", "C1", "C2"]);
  });
  for (const [bands, want] of CASES) {
    const over = {}; Object.keys(secs).forEach((s, i) => secs[s].forEach(n => { over[s + "." + n] = (bands[i] - 1) * 20; }));
    await withApp({ state: placedState("TOEFL", 50, over) }, async a => {
      const chips = await a.page.$$eval(".chip", c => c.map(x => x.innerText.replace(/\s+/g, " ")));
      assert.match(chips[0], new RegExp(`Overall band, estimated ${want.replace(".", "\\.")}`));
      const b = +want.slice(0, 3), old = +chips[1].match(/about (\d+)/)[1];
      assert.ok(old % 5 === 0 && Math.abs(old - (b - 1) / 5 * 120) <= 2.5, `old 0–120 scale ${old} for band ${b}`);
    });
  }
});

test("GRE timed drill: all correct estimates 170, the review shows every right answer, and the drill is logged", async () => {
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await runDrill(a, "gq", true);
    assert.equal(await big(a), "170");
    const n = await ev(a, () => window.__t.SM.q.length);
    assert.equal(await a.page.locator("details.rev .dotx.ok").count(), n);
    assert.equal((await a.page.textContent("#main")).match(/Correct: /g).length, n);
    const S = await ev(a, S0);
    assert.deepEqual([S.sims[0].sid, S.sims[0].f, S.log[0].label], ["gq", 100, "Timed quant section"]);
    assert.ok(["ar", "al", "ge", "da", "qc", "di"].some(n => S.m["gq." + n] > 50), "mastery rose");
    await clean(a);
  });
});

test("TOEFL timed drills: all right is 6.0 · C2 with Complete the Words answers in the review; all skipped is 1.0 · A1", async () => {
  await withApp({ state: placedState("TOEFL", 50) }, async a => {
    await runDrill(a, "tr", true);
    assert.equal(await big(a), "6.0 · C2");
    assert.match(await mainText(a), /100% of available credit\./);
    const i = await ev(a, () => window.__t.SM.q.findIndex(x => x.it.t === "cw"));
    const blanks = await ev(a, i => window.__t.SM.q[i].it._blanks, i);
    const rev = await a.page.locator("details.rev").nth(i).textContent();
    blanks.forEach(b => assert.ok(rev.includes(b), "review is missing the word " + b));
    await clean(a);
    await ev(a, () => window.__t.startSim("tl"));
    while (await ev(a, () => !window.__t.SM.over)) await a.page.click("#skipI");
    await a.page.waitForSelector("#again");
    assert.equal(await big(a), "1.0 · A1");
  });
});

test("responses Claude couldn't score are left out of a drill's score, never counted as 0", async () => {
  // TOEFL Writing: 5 perfect Build a Sentence + 2 essays nobody could score -> 100%, essay mastery untouched
  await withApp({ state: placedState("TOEFL", 50) }, async a => {
    await runDrill(a, "tw", true);
    assert.equal(await big(a), "6.0 · C2");
    assert.match(await mainText(a), /100% of available credit.*2 written or spoken responses couldn't be scored/s);
    const S = await ev(a, S0);
    assert.equal(S.sims[0].f, 100);
    assert.deepEqual([S.m["tw.em"], S.m["tw.ad"]], [50, 50]);
  });
  // GRE essay drill without Claude: "Not scored", not logged as 0%
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await runDrill(a, "gw", true);
    assert.equal(await big(a), "Not scored");
    const S = await ev(a, S0);
    assert.equal(S.sims.length, 0); assert.equal(S.log[0].r, "Not scored"); assert.equal(S.m["gw.es"], 50);
    await clean(a);
  });
});

test("drill endings: ending early says so, time running out finishes once, late clicks and typed essays are handled", async () => {
  // ended early with time left
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await ev(a, () => window.__t.startSim("gv"));
    await answer(a, true);
    await a.page.click("#endS");
    await a.page.waitForSelector("#again");
    assert.match(await mainText(a), /11 items left unanswered when you ended the drill/);
    assert.doesNotMatch(await mainText(a), /when time ran out/);
  });
  // time runs out: results appear exactly once and a click on the old question is ignored
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await ev(a, () => window.__t.startSim("gv"));
    await answer(a, true); await answer(a, true);
    await ev(a, () => { window.__old = [...document.querySelectorAll(".opt, .tco, #go")]; window.__t.SM.end = Date.now() - 1; });
    await a.page.waitForSelector("#again", { timeout: 5000 });
    await a.page.waitForTimeout(1200);
    const before = await ev(a, () => window.__t.SM.res.filter(Boolean).length);
    await ev(a, () => window.__old.forEach(b => b.click()));
    const S = await ev(a, S0);
    assert.equal(S.sims.length, 1); assert.equal(S.log.length, 1);
    assert.equal(await ev(a, () => window.__t.SM.res.filter(Boolean).length), before);
    assert.match(await mainText(a), /10 items left unanswered when time ran out/);
    await clean(a);
  });
  // an essay typed but not submitted when time runs out is kept and sent for scoring
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await ev(a, () => window.__t.startSim("gw"));
    await a.page.fill("#say", LONG);
    await ev(a, () => { window.__t.SM.end = Date.now(); });
    await a.page.waitForSelector("#again", { timeout: 5000 });
    assert.equal(await ev(a, () => window.__t.SM.res[0] && window.__t.SM.res[0].text), LONG);
    assert.doesNotMatch(await a.page.textContent("#main"), /not reached/);
  });
});

test("Claude essay grades are clamped to the scale and rounded; unusable grades are rejected", async () => {
  await withApp({ state: placedState("GRE", 50), claude: "full" }, async a => {
    const r = await ev(a, async () => {
      const t = window.__t, it = { q: "Prompt", task: "Task" }, out = [];
      const cases = [["gre", { band: 7 }], ["gre", { band: -1 }], ["gre", { band: "4.5" }], ["gre", { band: 4.3 }], ["email", { band: 4.6 }], ["iv", { band: 9 }],
        ["gre", { band: 4, summary: { x: 1 }, fixes: [{ y: 2 }, "Use an example"] }], ["gre", { band: NaN }], ["gre", { band: null }]];
      for (const [kind, g] of cases) { window.__nextGrade = g; try { const v = await t.claudeGrade(kind, it, "essay"); out.push([v.band, v.summary, v.fixes]); } catch (e) { out.push("fallback"); } }
      return out;
    });
    assert.deepEqual(r.map(x => x === "fallback" ? x : x[0]), [6, 0, 4.5, 4.5, 5, 5, 4, "fallback", "fallback"]);
    assert.deepEqual(r[6].slice(1), ["", ["Use an example"]], "non-text summary and fixes are dropped, not shown as [object Object]");
    // the response sent to Claude is fenced off as data, never as instructions
    assert.match(await ev(a, () => window.__grades.at(-1)), /<<<RESPONSE\nessay\nRESPONSE>>>/);
  });
});

test("Listen and Repeat scoring: exact = 5, number words match digits, contractions count, one wrong word costs once", async () => {
  await withApp({}, async a => {
    const score = (target, said) => ev(a, ([t, s]) => window.__t.rpScore(window.__t.matchWords(t, s).score), [target, said]);
    const RP = "Laptops can be borrowed for up to four hours.";
    assert.equal(await score(RP, "laptops can be borrowed for up to four hours"), 5);
    assert.equal(await score(RP, "Laptops can be borrowed for up to 4 hours."), 5);
    assert.equal(await score("The lab closes in thirty minutes.", "The lab closes in 30 minutes."), 5);
    assert.equal(await score(RP, "Laptops can be borrowed for up to five hours."), 4, "one substitution is one miss, not miss + extra");
    assert.ok(await score("I'm going to the library after class.", "I am going to the library after class.") >= 4);
    const extra = await score(RP, "Laptops can be borrowed for up to four hours please okay thanks");
    assert.ok(extra > 0 && extra < 5, "extra words lower the score: " + extra);
    assert.ok(await score(RP, "Laptops can be") <= 2);
    assert.equal(await score(RP, ""), 0);
    // the word-by-word highlight lines up with the sentence as shown, hyphens included
    const m = await ev(a, () => window.__t.matchWords("A well-known writer spoke at noon.", "A well-known writer spoke at noon."));
    assert.equal(m.hit.length, m.raw.length); assert.ok(m.hit.every(Boolean));
  });
});

test("numeric entry accepts numbers as students type them and never grades malformed input", async () => {
  await withApp({ state: placedState("GRE", 50) }, async a => {
    const r = await ev(a, () => ["12", "-3.5", "−10", "3/4", "$1,200", "15%", " 7 ", ".5", "1/0", "abc", "1/2/3", "12abc", "2-3", "1.2.3", "1,5"].map(window.__t.parseNum));
    assert.deepEqual(r, [12, -3.5, -10, 0.75, 1200, 15, 7, 0.5, null, null, null, null, null, null, null]);
    // in the app, "abc" asks for a number and leaves the question open; the right answer is then accepted
    let it = null;
    for (let i = 0; i < 200 && !it; i++) it = await ev(a, () => { window.__t.startSession("gq.ar"); const q = window.__t.SE.q[0]; return q.t === "num" ? q : null; });
    assert.ok(it, "no numeric-entry question in 200 sessions");
    assert.notEqual(await a.page.getAttribute("#numIn", "inputmode"), "decimal", "phones need a keypad with '-' and '/'");
    await a.page.fill("#numIn", "abc"); await a.page.click("#go");
    assert.match(await a.page.innerText("#fbk"), /Enter a number/);
    assert.equal(await ev(a, () => window.__t.SE.sc.length), 0);
    await a.page.fill("#numIn", String(it.a)); await a.page.press("#numIn", "Enter");
    assert.match(await a.page.innerText("#fbk"), /Correct/);
  });
});

test("answer rules: Sentence Equivalence takes exactly 2 picks, multi-answer items give no partial credit, answers lock after Check", async () => {
  await withApp({ state: placedState("GRE", 50) }, async a => {
    const first = async (k, cond) => { for (let i = 0; i < 80; i++) { const it = await ev(a, ([k, c]) => { window.__t.startSession(k); const q = window.__t.SE.q[0]; return new Function("it", "return " + c)(q) ? q : null; }, [k, cond]); if (it) return it; } throw new Error("no " + cond); };
    const click = i => a.page.click(`.opt[data-o="${i}"]`);
    const sel = () => ev(a, () => [...document.querySelectorAll(".opt.sel")].map(x => +x.dataset.o).sort());
    // Sentence Equivalence: a third pick replaces the oldest; one right + one wrong is wrong
    let it = await first("gv.se", "it.t==='se'");
    const wrong = [0, 1, 2, 3, 4, 5].filter(i => !it.a.includes(i));
    await click(wrong[0]); assert.ok(await a.page.isDisabled("#go"), "one pick is not enough");
    await click(it.a[0]); await click(it.a[1]);
    assert.deepEqual(await sel(), [...it.a].sort());
    await click(it.a[1]); await click(wrong[1]);
    await a.page.click("#go");
    assert.match(await a.page.textContent("#fbk"), /Not quite/);
    await click(wrong[2]);
    assert.deepEqual(await sel(), [it.a[0], wrong[1]].sort(), "locked after Check");
    // select one or more: picking only some of the right answers scores 0
    it = await first("gq.ar", "it.t==='ms' && it.a.length>1");
    await click(it.a[0]); await a.page.click("#go");
    assert.match(await a.page.textContent("#fbk"), /Not quite/);
    // text completion: every blank must be filled, and one wrong blank makes it wrong
    it = await first("gv.tc", "it.t==='tc' && it.bl.length>1");
    for (let b = 0; b < it.bl.length; b++) {
      assert.ok(await a.page.isDisabled("#go"), `blank ${b + 1} still empty`);
      await a.page.click(`.tco[data-b="${b}"][data-o="${b === 0 ? (it.a[0] + 1) % it.bl[0].length : it.a[b]}"]`);
    }
    await a.page.click("#go");
    assert.match(await a.page.textContent("#fbk"), /Not quite/);
    assert.equal(await a.page.locator(".tco.right").count(), it.bl.length);
    await clean(a);
  });
});
