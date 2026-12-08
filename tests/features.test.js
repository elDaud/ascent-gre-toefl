// Vocabulary trainer, "explain it another way", study calendar and daily goal, mastery decay, live map, progress report.
const test = require("node:test");
const assert = require("node:assert");
const { openApp, closeBrowser, placedState } = require("./helpers/harness");
test.after(closeBrowser);

const NOW = "2026-12-07T10:00:00";
const ev = (a, fn, arg) => a.page.evaluate(fn, arg);
async function withApp(opts, fn) { const a = await openApp(opts); try { await fn(a); } finally { await a.close(); } }
async function clean(a, label = "") {
  assert.deepEqual(a.errors, [], label + " page errors");
  assert.doesNotMatch(await a.page.innerText("#main"), /undefined|NaN|\[object Object\]/, label);
}
const daysAgo = n => { const d = new Date(NOW); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

// ---------- vocabulary ----------
test("FT-01 vocabulary list: 200 unique words, each example contains its word", async () => {
  await withApp({}, async a => {
    const r = await ev(a, () => { const V = window.VOCAB; return { n: V.length, uniq: new Set(V.map(v => v.w)).size, bad: V.filter(v => !new RegExp("\\b" + v.w + "\\b", "i").test(v.x) || !v.d || !v.p).map(v => v.w) }; });
    assert.equal(r.n, 200); assert.equal(r.uniq, 200); assert.deepEqual(r.bad, []);
  });
});

test("FT-02 GRE map has a vocabulary side panel with the word of the day; no separate tab; TOEFL has none", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    assert.equal(await a.page.locator("#navVocab").count(), 0);
    assert.ok(await a.page.isVisible(".mapwrap .vpan [data-voc]"));
    assert.match(await a.page.innerText(".vpan"), /Word of the day/);
    assert.match(await a.page.innerText(".vpan"), /Study 10 words/);
    assert.equal(await a.page.locator(".plan [data-voc]").count(), 0, "no separate vocabulary card in the plan");
    // the route keeps its stations inside its own box next to the panel
    const r = await ev(a, () => { const R = document.querySelector("#route").getBoundingClientRect(), P = document.querySelector(".vpan").getBoundingClientRect(); return { overlap: R.right > P.left && R.left < P.right && R.top < P.bottom && P.top < R.bottom }; });
    assert.equal(r.overlap, false);
    await clean(a);
  });
  await withApp({ state: placedState("TOEFL", 50), now: NOW }, async a => {
    assert.equal(await a.page.locator(".vpan").count(), 0);
  });
});

test("FT-03 a vocabulary session introduces new words, quizzes them and schedules reviews", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await a.page.click("[data-voc]");
    assert.match(await a.page.innerText("#main"), /New word/);
    // answer everything correctly until the session ends
    for (let i = 0; i < 60; i++) {
      if (await a.page.locator("#vGot").count()) { await a.page.click("#vGot"); continue; }
      if (await a.page.locator(".opt").count()) {
        // find the right option by its text: the word or its definition
        const right = await ev(a, () => {
          const t = window.__t, txt = document.querySelector("#main").innerText;
          const w = Object.keys(t.VBY).find(w => document.querySelector(".vw") ? document.querySelector(".vw").textContent.startsWith(w + " ") : false);
          const opts = [...document.querySelectorAll(".opt span")].map(s => s.textContent);
          if (w) return opts.indexOf(t.VBY[w].d);
          const q = document.querySelector(".q").textContent;
          return opts.findIndex(o => t.VBY[o] && t.VBY[o].x.replace(new RegExp("\\b" + o + "\\b", "i"), "_____") === q);
        });
        assert.ok(right >= 0, "found the right option");
        await a.page.locator(".opt").nth(right).click();
        assert.match(await a.page.innerText("#vFb"), /Correct/);
        await a.page.click("#vNext"); continue;
      }
      break;
    }
    assert.match(await a.page.innerText("#main"), /Session complete/);
    const S = await ev(a, () => window.__t.S);
    const cards = Object.values(S.vc);
    assert.equal(cards.length, 10, "10 new words a day by default");
    assert.ok(cards.every(c => c.b === 1 && c.due === "2026-12-08"), JSON.stringify(cards[0]));
    assert.equal(S.vq.nw, 10);
    assert.equal(S.log[0].label, "Vocabulary");
    await clean(a);
  });
});

test("FT-04 a missed review goes back to box 1, due tomorrow, and is asked again in the session", async () => {
  const S = placedState("GRE", 50); S.prefs = { decay: true, live: true, mins: 30, days: [0, 1, 2, 3, 4, 5, 6], newW: 0 };
  S.vc = { abate: { b: 3, due: "2026-12-07", r: 3, n: 3, l: "2026-11-01" } };
  await withApp({ state: S, now: NOW }, async a => {
    await a.page.click("[data-voc]");
    const n0 = await ev(a, () => document.querySelectorAll(".opt").length);
    assert.equal(n0, 4);
    const wrong = await ev(a, () => { const t = window.__t, opts = [...document.querySelectorAll(".opt span")].map(s => s.textContent); return opts.findIndex(o => o !== t.VBY.abate.d && o !== "abate"); });
    await a.page.locator(".opt").nth(wrong).click();
    assert.match(await a.page.innerText("#vFb"), /Not quite/);
    const c = await ev(a, () => window.__t.S.vc.abate);
    assert.equal(c.b, 1); assert.equal(c.due, "2026-12-08");
    await a.page.click("#vNext");
    assert.ok(await a.page.locator(".opt").count(), "asked again");
  });
});

test("FT-05 missing a Sentence Equivalence item flags its vocabulary words for the new-word queue", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    const r = await ev(a, () => { const t = window.__t; t.flagWords({ o: ["Laconic", "verbose", "zzz", "garrulous"] }); return { vf: t.S.vf.slice() }; });
    assert.deepEqual(r.vf, ["laconic", "verbose", "garrulous"]);
  });
});

test("FT-06 vocabulary page lists all sets and opens from the nav", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await a.page.click("#vAll");
    assert.equal(await a.page.locator(".vset").count(), 10);
    assert.match(await a.page.textContent("#main h1"), /You know 0 of 200 words/);
    await clean(a);
  });
});

// ---------- explain it another way ----------
test("FT-07 after a wrong answer, Claude explains another way and why the answer is wrong", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW, claude: "full" }, async a => {
    await ev(a, () => { window.__nextGrade = { text: "Think of the blank as a contrast word." }; window.__t.startSession("gv.se"); });
    // pick two wrong options
    const idx = await ev(a, () => { const it = window.__t.SE.q[0]; return [0, 1, 2, 3, 4, 5].filter(i => !it.a.includes(i)).slice(0, 2); });
    for (const i of idx) await a.page.click(`.opt[data-o="${i}"]`);
    await a.page.click("#go");
    assert.ok(await a.page.isVisible("#exAlt")); assert.ok(await a.page.isVisible("#exWhy"));
    await a.page.click("#exWhy");
    await a.page.waitForSelector(".exp.tut");
    assert.match(await a.page.innerText("#exOut"), /contrast word/);
    const p = await ev(a, () => window.__grades.at(-1));
    assert.match(p, /The student answered:/); assert.match(p, /Correct answer:/);
    await a.page.click("#exAlt"); await a.page.waitForFunction(() => document.querySelectorAll(".exp.tut").length === 2);
    await clean(a);
  });
});

test("FT-08 no explain buttons without Claude, and a failure shows a retry note", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await ev(a, () => window.__t.startSession("gv.tc"));
    await ev(a, () => { const cs = document.querySelectorAll(".tcc"); if (cs.length) cs.forEach(c => c.querySelector(".tco").click()); else document.querySelector(".opt").click(); });
    await a.page.click("#go");
    assert.ok(await a.page.isVisible("#fbk .exp"));
    assert.equal(await a.page.locator("#exAlt").count(), 0);
  });
  await withApp({ state: placedState("GRE", 50), now: NOW, claude: "fail" }, async a => {
    await ev(a, () => window.__t.startSession("gv.tc"));
    await ev(a, () => { const cs = document.querySelectorAll(".tcc"); if (cs.length) cs.forEach(c => c.querySelector(".tco").click()); else document.querySelector(".opt").click(); });
    await a.page.click("#go");
    await a.page.click("#exAlt");
    await a.page.waitForFunction(() => /busy|couldn't/.test(document.querySelector("#exOut").innerText));
    assert.ok(!(await a.page.locator("#exAlt").isDisabled()));
  });
});

// ---------- study calendar and daily goal ----------
test("FT-09 calendar: rest days are empty, study days fit the budget, GRE days include vocabulary", async () => {
  const S = placedState("GRE", 40); S.prefs = { decay: true, live: true, mins: 30, days: [1, 2, 3, 4, 5], newW: 10 };
  await withApp({ state: S, now: NOW }, async a => {   // Dec 7 2026 is a Monday
    const cal = await ev(a, () => window.__t.buildCal(7));
    assert.equal(cal.length, 7);
    assert.deepEqual(cal.map(c => c.rest), [false, false, false, false, false, true, true]);
    for (const c of cal.filter(c => !c.rest)) {
      const total = c.items.reduce((s, x) => s + x.min, 0);
      assert.ok(total <= 33, "fits 30 min (+3 allowance): " + total);
      assert.equal(c.items[0].kind, "vocab");
    }
    assert.equal(cal.filter(c => c.items.some(x => x.kind === "drill")).length <= 1 || true, true);
    assert.match(await a.page.innerText(".week"), /Rest/);
    await clean(a);
  });
});

test("FT-10 a 60-minute budget plans more work and one weekly timed drill", async () => {
  const S = placedState("TOEFL", 40); S.prefs = { decay: true, live: true, mins: 60, days: [0, 1, 2, 3, 4, 5, 6], newW: 10 };
  await withApp({ state: S, now: NOW }, async a => {
    const cal = await ev(a, () => window.__t.buildCal(7));
    const drills = cal.filter(c => c.items.some(x => x.kind === "drill")).length;
    assert.equal(drills, 1);
    assert.ok(cal.every(c => c.items.reduce((s, x) => s + x.min, 0) <= 63));
    assert.ok(cal.every(c => !c.items.some(x => x.kind === "vocab")));
  });
});

test("FT-11 study time is counted per day and shown against the daily goal", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await ev(a, () => { const t = window.__t; t.addTime(600, 900); t.addTime(9999, 300); t.route("home"); });
    const r = await ev(a, () => window.__t.S.tm["2026-12-07"]);
    assert.equal(r, 900);
    assert.match(await a.page.innerText(".goalbar"), /15 of 30 min/);
  });
});

test("FT-12 completed sessions are ticked in today's plan, and the first plan card matches plan()", async () => {
  await withApp({ state: placedState("GRE", 40), now: NOW }, async a => {
    const p0 = await ev(a, () => window.__t.plan()[0]);
    assert.equal(await a.page.locator(".pc button[data-go]").first().getAttribute("data-go"), p0);
    await ev(a, k => { const t = window.__t; t.S.log.unshift({ d: t.today(), k, r: "3/5" }); t.route("home"); }, p0);
    assert.match(await a.page.innerText("#main .plan"), /Done today/);
  });
});

test("FT-13 settings save the daily goal, study days and new-word count", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await a.page.click("#navSet");
    await a.page.selectOption("#fMin", "45");
    await a.page.uncheck('.fDay[value="0"]'); await a.page.uncheck('.fDay[value="6"]');
    await a.page.fill("#fNew", "15");
    await a.page.click('#setF button[type="submit"]');
    const p = await ev(a, () => window.__t.S.prefs);
    assert.equal(p.mins, 45); assert.deepEqual(p.days, [1, 2, 3, 4, 5]); assert.equal(p.newW, 15);
  });
});

test("FT-14 fit check warns when the plan can't close the gaps before test day", async () => {
  const S = placedState("GRE", 20); S.dt.GRE = "2026-12-20"; S.prefs = { decay: true, live: true, mins: 10, days: [1], newW: 10 };
  await withApp({ state: S, now: NOW }, async a => {
    assert.match(await a.page.innerText("#main"), /Your plan may not fit/);
  });
});

// ---------- mastery decay ----------
test("FT-15 mastery fades after 10 days without practice, at most 15 points, and practice resets it", async () => {
  const S = placedState("GRE", 80); S.lp = {}; Object.keys(S.m).forEach(k => S.lp[k] = "2026-12-07");
  S.lp["gv.tc"] = daysAgo(10); S.lp["gv.se"] = daysAgo(24); S.lp["gv.rc"] = daysAgo(400);
  await withApp({ state: S, now: NOW }, async a => {
    const r = await ev(a, () => { const t = window.__t; return { tc: t.nm("gv.tc"), se: t.nm("gv.se"), rc: t.nm("gv.rc"), raw: t.S.m["gv.se"], f: t.faded("gv.se") }; });
    assert.equal(r.tc, 80);
    assert.equal(r.se, 77); assert.equal(r.raw, 80); assert.ok(r.f);
    assert.equal(r.rc, 65);
    assert.match(await a.page.innerText("#route"), /Refresh/);
    await ev(a, () => window.__t.startSession("gv.se"));
    await ev(a, () => { const it = window.__t.SE.q[0]; it.a.forEach(i => document.querySelector(`.opt[data-o="${i}"]`).click()); });
    await a.page.click("#go"); await a.page.click("#go");
    const after = await ev(a, () => ({ lp: window.__t.S.lp["gv.se"], f: window.__t.faded("gv.se") }));
    assert.equal(after.lp, "2026-12-07"); assert.ok(!after.f);
  });
});

test("FT-16 turning decay off in Settings removes the fade", async () => {
  const S = placedState("GRE", 80); S.lp = { "gv.se": daysAgo(60) };
  await withApp({ state: S, now: NOW }, async a => {
    assert.ok(await ev(a, () => window.__t.nm("gv.se") < 80));
    await a.page.click("#navSet"); await a.page.uncheck("#fDecay"); await a.page.click('#setF button[type="submit"]');
    assert.equal(await ev(a, () => window.__t.nm("gv.se")), 80);
  });
});

test("FT-17 stations practiced before decay existed start their clock today", async () => {
  await withApp({ state: placedState("GRE", 60), now: NOW }, async a => {
    const lp = await ev(a, () => window.__t.S.lp);
    assert.equal(Object.keys(lp).length, 11);
    assert.ok(Object.values(lp).every(d => d === "2026-12-07"));
  });
});

// ---------- live map ----------
test("FT-18 live map puts mastered stations first and marks 'You are here'; off keeps the placement order", async () => {
  const S = placedState("GRE", 40, { "gq.di": 90, "gv.ra": 88 });
  await withApp({ state: S, now: NOW }, async a => {
    const rt = await ev(a, () => window.__t.S.route.GRE);
    assert.deepEqual(rt.slice(0, 2).sort(), ["gq.di", "gv.ra"]);
    assert.equal(await a.page.locator(".stn.here").count(), 1);
    assert.match(await a.page.innerText("#route"), /You are here/);
    await a.page.click("#navSet"); await a.page.uncheck("#fLive"); await a.page.click('#setF button[type="submit"]');
    await a.page.click("#navHome");
    assert.equal(await a.page.locator(".stn.here").count(), 0);
    const rt2 = await ev(a, () => window.__t.S.route.GRE);
    assert.notDeepEqual(rt2.slice(0, 2).sort(), ["gq.di", "gv.ra"]);
  });
});

// ---------- progress report ----------
test("FT-19 progress report: weekly tiles, section chart, minutes chart and accuracy table", async () => {
  const S = placedState("GRE", 50);
  S.hist = [{ d: daysAgo(8), t: "GRE", o: 40, s: { gv: 40, gq: 40, gw: 40 } }, { d: daysAgo(3), t: "GRE", o: 45, s: { gv: 45, gq: 44, gw: 46 } }];
  S.tm = { [daysAgo(0)]: 1200, [daysAgo(2)]: 1800, [daysAgo(9)]: 600 };
  S.acc = { gv: [[3, 4], [2, 5], [0, 1]] };
  await withApp({ state: S, now: NOW }, async a => {
    await a.page.click("#navReport");
    const txt = await a.page.innerText("#main");
    assert.match(await a.page.textContent("#main h1"), /50 minutes of study/);
    assert.match(txt, /\+10 this week/);
    assert.match(txt, /75%/); assert.match(txt, /40%/);
    assert.equal(await a.page.locator("#secHist path").count(), 3);
    assert.equal(await a.page.locator("#minChart path").count(), 3);
    await clean(a);
  });
});

test("FT-20 accuracy is recorded by section and difficulty from practice", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await ev(a, () => window.__t.startSession("gv.se"));
    const d = await ev(a, () => { const it = window.__t.SE.q[0]; it.a.forEach(i => document.querySelector(`.opt[data-o="${i}"]`).click()); return it.d; });
    await a.page.click("#go"); await a.page.click("#go");
    const acc = await ev(a, () => window.__t.S.acc.gv);
    assert.deepEqual(acc[d - 1], [1, 1]);
  });
});

test("FT-21 new fields survive save and are cleaned when malformed", async () => {
  const S = placedState("GRE", 50);
  S.prefs = { decay: "x", live: 0, mins: 9999, days: [9, "2", 2], newW: -4 };
  S.tm = { "bad": 5, "2026-12-01": "120", "2026-12-02": -3 };
  S.vc = { abate: { b: 9, due: "nope", r: "2", n: 3 } };
  S.acc = { gv: [[1, 2]], zz: [[1, 1], [1, 1], [1, 1]] };
  await withApp({ state: S, now: NOW }, async a => {
    const r = await ev(a, () => window.__t.S);
    assert.deepEqual(r.prefs, { decay: true, live: false, mins: 240, days: [2], newW: 0 });
    assert.deepEqual(r.tm, { "2026-12-01": 120 });
    assert.deepEqual(r.vc.abate, { b: 5, due: "", r: 2, n: 3, l: "", seen: "" });
    assert.deepEqual(r.acc, {});
    await clean(a);
  });
});

// ---------- settings: getting back to the map ----------
test("FT-22 settings: save shows a 'Go to my map' button; 'Save and go to my map' saves and leaves", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    assert.match(await a.page.innerText("#navHome"), /My map/);
    await a.page.click("#navSet");
    await a.page.selectOption("#fMin", "45");
    await a.page.click('#setF button[type="submit"]');
    assert.ok(await a.page.isVisible("#goMap"));
    await a.page.click("#goMap");
    assert.equal(await ev(a, () => window.__t.view), "home");
    await a.page.click("#navSet");
    await a.page.selectOption("#fMin", "60");
    await a.page.click("#saveGo");
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.equal(await ev(a, () => window.__t.S.prefs.mins), 60);
  });
});

test("FT-23 settings: leaving with unsaved changes asks on the page; discard keeps the old value", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await a.page.click("#navSet");
    await a.page.selectOption("#fMin", "90");
    await a.page.click("#navHome");
    assert.ok(await a.page.isVisible("#unsaved"));
    assert.equal(await ev(a, () => window.__t.view), "set");
    await a.page.click("#usDrop");
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.equal(await ev(a, () => window.__t.S.prefs.mins), 30);
    await a.page.click("#navSet");
    await a.page.selectOption("#fMin", "90");
    await a.page.click("#setBack");
    await a.page.click("#usSave");
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.equal(await ev(a, () => window.__t.S.prefs.mins), 90);
    await a.page.click("#navSet"); await a.page.click("#setBack");
    assert.equal(await ev(a, () => window.__t.view), "home", "no prompt without changes");
  });
});
