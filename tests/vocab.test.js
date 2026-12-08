// GRE vocabulary trainer: the word list, spaced-repetition scheduling, and words pulled in from missed Verbal questions.
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { withApp, closeBrowser, placedState, ev, clean, ROOT } = require("./helpers/harness");
test.after(closeBrowser);

global.window = global.window || {};
require(path.join(ROOT, "vocab.js"));
const VOCAB = global.window.VOCAB;
const NOW = "2026-12-07T10:00:00";

// index of the right option on the current vocabulary question (meaning or sentence-context)
const RIGHT = () => {
  const t = window.__t, opts = [...document.querySelectorAll(".opt span")].map(s => s.textContent), vw = document.querySelector(".vw");
  if (vw) return opts.indexOf(t.VBY[vw.textContent.split(" ")[0]].d);
  const q = document.querySelector(".q").textContent;
  return opts.findIndex(o => t.VBY[o] && t.VBY[o].x.replace(new RegExp("\\b" + o + "\\b", "i"), "_____") === q);
};

test("the word list has 200 unique words in 10 sets, each with a definition and an example that uses the word", () => {
  assert.equal(VOCAB.length, 200);
  assert.equal(new Set(VOCAB.map(v => v.w)).size, 200);
  assert.equal(new Set(VOCAB.map(v => v.set)).size, 10);
  assert.deepEqual(VOCAB.filter(v => !v.d || !v.p || !new RegExp("\\b" + v.w + "\\b", "i").test(v.x)).map(v => v.w), []);
});

test("a first session introduces 10 new words, quizzes each one, and schedules them for tomorrow", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    assert.match(await a.page.innerText(".vpan"), /Word of the day/);      // the panel sits beside the GRE map
    await a.page.click("[data-voc]");
    for (let i = 0; i < 60; i++) {
      if (await a.page.locator("#vGot").count()) { await a.page.click("#vGot"); continue; }
      if (!(await a.page.locator(".opt").count())) break;
      const r = await ev(a, RIGHT);
      assert.ok(r >= 0, "found the right option");
      await a.page.locator(".opt").nth(r).click();
      assert.match(await a.page.innerText("#vFb"), /Correct/);
      await a.page.click("#vNext");
    }
    assert.match(await a.page.innerText("#main"), /Session complete/);
    const S = await ev(a, () => window.__t.S);
    const cards = Object.values(S.vc);
    assert.equal(cards.length, 10);
    assert.ok(cards.every(c => c.b === 1 && c.due === "2026-12-08" && c.n === 1), JSON.stringify(cards[0]));
    assert.deepEqual([S.log[0].label, S.log[0].r], ["Vocabulary", "10/10"]);
    await clean(a);
  });
  await withApp({ state: placedState("TOEFL", 50), now: NOW }, async a => {
    assert.equal(await a.page.locator(".vpan").count(), 0, "TOEFL has no GRE vocabulary panel");
  });
});

test("spaced repetition: a right answer moves a word up a box (1, 3, 7, 14, 30 days); a miss sends it back to tomorrow and asks again", async () => {
  const S = placedState("GRE", 50);
  S.prefs = { decay: true, live: true, mins: 30, days: [0, 1, 2, 3, 4, 5, 6], newW: 0 };
  const card = b => ({ b, due: "2026-12-07", r: b, n: b, l: "2026-11-01" });
  S.vc = { abate: card(1), aberrant: card(2), aesthetic: card(3), alacrity: card(4), ambiguous: card(3) };
  for (const w of Object.keys(S.vc)) assert.ok(VOCAB.some(v => v.w === w), w + " is in the list");
  await withApp({ state: S, now: NOW }, async a => {
    await a.page.evaluate(`window.__vRight = ${RIGHT}`);
    await a.page.click("[data-voc]");
    let missed = null;
    for (let i = 0; i < 12 && await a.page.locator(".opt").count(); i++) {
      const w = await ev(a, () => { const vw = document.querySelector(".vw"), t = window.__t; if (vw) return vw.textContent.split(" ")[0];
        const q = document.querySelector(".q").textContent; return Object.keys(t.VBY).find(o => t.VBY[o].x.replace(new RegExp("\\b" + o + "\\b", "i"), "_____") === q); });
      const miss = w === "ambiguous" && !missed;
      await a.page.locator(".opt").nth(await ev(a, m => { const r = window.__vRight(); return m ? (r + 1) % 4 : r; }, miss)).click();
      if (miss) { missed = await ev(a, () => ({ ...window.__t.S.vc.ambiguous })); assert.match(await a.page.innerText("#vFb"), /Not quite/); }
      await a.page.click("#vNext");
    }
    const vc = await ev(a, () => window.__t.S.vc);
    assert.deepEqual([vc.abate.b, vc.abate.due], [2, "2026-12-10"]);
    assert.deepEqual([vc.aberrant.b, vc.aberrant.due], [3, "2026-12-14"]);
    assert.deepEqual([vc.aesthetic.b, vc.aesthetic.due], [4, "2026-12-21"]);
    assert.deepEqual([vc.alacrity.b, vc.alacrity.due], [5, "2027-01-06"]);
    assert.deepEqual([missed.b, missed.due], [1, "2026-12-08"]);
    assert.ok(vc.ambiguous.n >= 2, "the missed word was asked again in the same session");
  });
});

test("words from a missed Sentence Equivalence question jump to the front of the new-word queue", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    const r = await ev(a, () => {
      const t = window.__t;
      for (let i = 0; i < 60; i++) { t.startSession("gv.se"); const it = t.SE.q[0]; if (it.t === "se" && it.o.some(o => t.VBY[o.toLowerCase()])) break; }
      const it = t.SE.q[0], inList = it.o.map(o => o.toLowerCase()).filter(o => t.VBY[o]);
      [0, 1, 2, 3, 4, 5].filter(i => !it.a.includes(i)).slice(0, 2).forEach(i => document.querySelector(`.opt[data-o="${i}"]`).click());
      document.querySelector("#go").click(); document.querySelector("#go").click();   // Check, then Continue
      return { inList, front: t.vNewOrder().slice(0, inList.length) };
    });
    assert.ok(r.inList.length >= 1, "found a Sentence Equivalence question with list words");
    assert.deepEqual(r.front.sort(), r.inList.slice().sort());
  });
});
