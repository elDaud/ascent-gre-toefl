// Mastery and progress: how practice moves a station's mastery and level, decay, and progress tracking over time.
const test = require("node:test");
const assert = require("node:assert");
const { withApp, openApp, closeBrowser, placedState, bothPlaced, dayStr, ev, clean, runSession, answer } = require("./helpers/harness");
test.after(closeBrowser);

const NOW = "2026-12-07T10:00:00";
const daysAgo = n => dayStr(NOW, -n);

test("mastery model: right answers raise it, wrong lower it, a hard item counts more, it stays in 0–100, levels 1–6", async () => {
  await withApp({}, async a => {
    const r = await ev(a, () => { const t = window.__t; return {
      upEasy: t.stepM(50, 1, 1) - 50, upHard: t.stepM(50, 1, 3) - 50, downEasy: t.stepM(50, 0, 1) - 50, downHard: t.stepM(50, 0, 3) - 50,
      top: t.stepM(99.9, 1, 3), bottom: t.stepM(0.1, 0, 1), essay: t.stepM(50, null, 2, 100),
      levels: [0, 14.9, 15, 34.9, 35, 54.9, 55, 71.9, 72, 87.9, 88, 100].map(t.lvOf), names: t.LV.length }; });
    assert.ok(r.upHard > r.upEasy && r.upEasy > 0, "a hard right answer is worth more");
    assert.ok(r.downEasy < r.downHard && r.downHard < 0, "an easy miss costs more");
    assert.ok(r.top <= 100 && r.bottom >= 0);
    assert.equal(r.essay, 70, "a scored essay moves mastery 40% of the way to its score");
    assert.deepEqual(r.levels, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    assert.equal(r.names, 6);
  });
});

// Every station of both exams, through the real UI: a perfect session raises mastery, an all-wrong session lowers it.
for (const track of ["GRE", "TOEFL"]) {
  test(`${track}: practicing any station moves its mastery the right way, logs the session and records accuracy`, async () => {
    const stations = track === "GRE"
      ? ["gv.tc", "gv.se", "gv.rc", "gv.ra", "gq.ar", "gq.al", "gq.ge", "gq.da", "gq.qc", "gq.di", "gw.es"]
      : ["tr.cw", "tr.dl", "tr.ac", "tl.cr", "tl.cv", "tl.an", "tl.at", "tw.bs", "tw.em", "tw.ad", "ts.rp", "ts.iv"];
    const a = await openApp({ state: placedState(track, 50), claude: "full" });
    for (const k of stations) {
      for (const good of [true, false]) {
        await ev(a, k => { const t = window.__t; t.S.m[k] = 50; t.S.log = []; t.S.acc = {}; }, k);
        await runSession(a, k, good);
        const r = await ev(a, k => { const t = window.__t, s = k.split(".")[0];
          return { m: t.S.m[k], log: t.S.log[0], tries: (t.S.acc[s] || []).reduce((n, d) => n + d[1], 0), n: t.SE.sc.length, big: document.querySelector(".big").textContent }; }, k);
        assert.ok(good ? r.m > 50 : r.m < 50, `${k} ${good ? "right" : "wrong"}: mastery 50 -> ${r.m}`);
        assert.equal(r.log.k, k);
        assert.equal(r.tries, r.n, `${k}: accuracy recorded for every answer`);
        if (good) assert.match(r.big, /^(100%|(\d+)\/\2)$/, k); else assert.match(r.big, /^(0%|0\/\d+)$/, k);
        assert.match(await a.page.innerText(".res"), new RegExp(`Mastery ${good ? "\\+" : "-"}\\d+ points`), k);
      }
    }
    await clean(a);
    await a.close();
  });
}

test("the home headline, ring and section cards agree: progress is toward targets and names the section furthest behind", async () => {
  // Verbal 137 against 152, Quant above its target, Writing on target: no overall "Proficient" hiding the Verbal gap
  const S = placedState("GRE", 0, { "gv.tc": 17.5, "gv.se": 17.5, "gv.rc": 17.5, "gv.ra": 17.5, "gq.ar": 90, "gq.al": 90, "gq.ge": 90, "gq.da": 90, "gq.qc": 90, "gq.di": 90, "gw.es": 75 });
  S.tg = { gv: 152, gq: 160, gw: 4.5, tf: 5 };
  await withApp({ state: S }, async a => {
    const toward = await ev(a, () => Math.round(window.__t.overall().toward));
    assert.equal(toward, 77);
    const h1 = await a.page.textContent(".hero h1"), ring = await a.page.textContent(".ring b");
    assert.match(h1, new RegExp(`prep is ${toward}% of the way to your targets`));
    assert.match(ring, new RegExp(`^${toward}%`));
    assert.doesNotMatch(await a.page.innerText(".hero"), /Level|Proficient|mastery/i);
    assert.match(await a.page.innerText("#behind"), /Furthest behind: Verbal Reasoning, estimated 137 against your target of 152/);
    assert.match(await a.page.innerText(".skc >> nth=0"), /32% to target/);
    await ev(a, () => { const t = window.__t; Object.keys(t.S.m).forEach(k => { t.S.m[k] = 95; }); t.route("home"); });
    assert.match(await a.page.innerText("#behind"), /Every section has reached its target/);
    await clean(a);
  });
});

test("a session below 60% never raises mastery or says 'Level up', and the result leads with the score", async () => {
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await ev(a, () => window.__t.startSession("gv.tc"));
    for (const good of [true, true, false, false]) await answer(a, good);
    await ev(a, () => { window.__t.S.m["gv.tc"] = 70; });   // as if partial credit had pushed it up
    await answer(a, false);
    await a.page.waitForSelector("#again");
    assert.equal(await ev(a, () => window.__t.S.m["gv.tc"]), 50);
    const msg = await a.page.innerText("#resMsg");
    assert.match(msg, /^You got 2 of 5 right\. Mastery only goes up when you earn at least 60% of the credit, so it stays at 50%/);
    assert.doesNotMatch(msg, /Level up/);
  });
});

test("ending a session on the first item logs nothing; ending later scores the partial session", async () => {
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await ev(a, () => window.__t.startSession("gv.se"));
    await a.page.click("#quit");
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.equal(await ev(a, () => window.__t.S.log.length), 0);
    await ev(a, () => window.__t.startSession("gv.se"));
    await ev(a, () => window.__answer(true)); await a.page.click("#go");
    await a.page.click("#quit");
    assert.equal((await a.page.textContent(".big")).trim(), "1/1");
    assert.equal(await ev(a, () => window.__t.S.log.length), 1);
  });
});

test("decay: after 10 idle days a station fades 1.5 points a week (15 at most), shows 'Refresh', and practice resets it", async () => {
  const S = placedState("GRE", 80); S.lp = {}; Object.keys(S.m).forEach(k => { S.lp[k] = daysAgo(0); });
  S.lp["gv.tc"] = daysAgo(10); S.lp["gv.se"] = daysAgo(24); S.lp["gv.rc"] = daysAgo(400);
  await withApp({ state: S, now: NOW }, async a => {
    const r = await ev(a, () => { const t = window.__t; return { tc: t.nm("gv.tc"), se: t.nm("gv.se"), rc: t.nm("gv.rc"), stored: t.S.m["gv.se"] }; });
    assert.deepEqual(r, { tc: 80, se: 77, rc: 65, stored: 80 });
    assert.match(await a.page.innerText("#route"), /Refresh/);
    await runSession(a, "gv.se", true);
    assert.deepEqual(await ev(a, () => ({ lp: window.__t.S.lp["gv.se"], faded: window.__t.faded("gv.se") })), { lp: daysAgo(0), faded: false });
    // turning decay off in Settings removes the fade
    await a.page.click("#map"); await a.page.click("#navSet"); await a.page.uncheck("#fDecay"); await a.page.click("#saveGo");
    assert.equal(await ev(a, () => window.__t.nm("gv.rc")), 80);
    await clean(a);
  });
});

test("broken mastery values in saved data (negative, over 100, text, null, NaN) are clamped and never shown as NaN", async () => {
  const S = placedState("GRE", 50, { "gv.tc": -5, "gv.se": 150, "gq.ar": "50", "gq.al": null });
  await withApp({ state: S }, async a => {
    await ev(a, () => { window.__t.S.m["gq.ge"] = NaN; window.__t.route("home"); });
    const pct = (await a.page.innerText("#main")).match(/-?\d+(\.\d+)?%/g).map(parseFloat);
    assert.ok(pct.every(v => v >= 0 && v <= 100), "percent out of range: " + pct.join(","));
    assert.deepEqual(await ev(a, () => ["gv.tc", "gv.se", "gq.ar", "gq.al", "gq.ge"].map(window.__t.nm)), [0, 100, 50, 0, 0]);
    await clean(a);
  });
});

test("progress over time: one snapshot per day per exam, history capped at 300 days, streak counts consecutive days", async () => {
  const S = bothPlaced();
  S.hist = Array.from({ length: 300 }, (_, i) => ({ d: dayStr("2025-01-01T12:00:00", i), t: "GRE", o: 10 }));
  S.days = [daysAgo(1), daysAgo(2), daysAgo(4)];
  await withApp({ state: S, now: NOW }, async a => {
    assert.equal(await ev(a, () => window.__t.streak()), 2, "yesterday and the day before");
    const r = await ev(a, () => { const t = window.__t; t.snapshot(); t.S.m["gv.tc"] = 99; t.snapshot();
      const gre = t.S.hist.filter(h => h.d === t.today() && h.t === "GRE"); t.S.track = "TOEFL"; t.snapshot();
      return { len: t.S.hist.length, gre: gre.length, latest: gre[0].o, tracks: t.S.hist.filter(h => h.d === t.today()).map(h => h.t).sort(), streak: t.streak() }; });
    assert.deepEqual(r.tracks, ["GRE", "TOEFL"]);
    assert.equal(r.gre, 1); assert.equal(r.len, 300); assert.equal(r.streak, 3);
    assert.ok(r.latest > 40, "same-day snapshot is replaced with the latest mastery");
    // the history chart draws from the snapshots
    await ev(a, () => { window.__t.S.track = "GRE"; window.__t.route("home"); });
    assert.match(await a.page.innerHTML("#hist"), /<path d="M/);
    await clean(a);
  });
});

test("progress report: weekly study time, mastery change, section chart and accuracy by difficulty", async () => {
  const S = placedState("GRE", 50);
  S.hist = [{ d: daysAgo(8), t: "GRE", o: 40, s: { gv: 40, gq: 40, gw: 40 } }, { d: daysAgo(3), t: "GRE", o: 45, s: { gv: 45, gq: 44, gw: 46 } }];
  S.tm = { [daysAgo(0)]: 1200, [daysAgo(2)]: 1800, [daysAgo(9)]: 600 };
  S.acc = { gv: [[3, 4], [2, 5], [0, 1]] };
  await withApp({ state: S, now: NOW }, async a => {
    await a.page.click("#navReport");
    assert.match(await a.page.textContent("#main h1"), /50 minutes of study/);    // 20 + 30 min this week; the 10 min 9 days ago is not
    const txt = await a.page.innerText("#main");
    assert.match(txt, /\+10 this week/);                                            // 40% -> 50%
    assert.match(txt, /75%/); assert.match(txt, /40%/);                               // 3/4 easy, 2/5 medium
    assert.equal(await a.page.locator("#secHist path").count(), 3);
    await clean(a);
  });
});
