// Saving and restoring progress: reloads, broken or old saved data, copy/restore, reset, switching exams, goals.
const test = require("node:test");
const assert = require("node:assert");
const { withApp, openApp, reboot, closeBrowser, placedState, bothPlaced, ev, clean, answer, KEY } = require("./helpers/harness");
test.after(closeBrowser);

const NOW = "2026-12-04T10:00:00";
const h1 = a => a.page.textContent("#main h1");
async function restore(a, text) { await a.page.click("#navSet"); await a.page.fill("#imp", text); await a.page.click("#impB"); }

test("progress and name survive a reload", async () => {
  const a0 = await openApp({ state: placedState("GRE", 40) });
  await a0.page.click("#navSet"); await a0.page.fill("#fName", "Mia"); await a0.page.click("#saveGo");
  await ev(a0, () => { window.__t.S.m["gv.tc"] = 77; window.__t.save(); });
  const a = await reboot(a0);
  try {
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.match(await h1(a), /^Mia, your GRE prep/);
    assert.equal(await ev(a, () => window.__t.S.m["gv.tc"]), 77);
    await clean(a);
  } finally { await a.close(); }
});

test("a reload resumes an unfinished placement, practice session or timed drill where it stopped; finishing, discarding or leaving clears it", async () => {
  const saved = a => ev(a, k => JSON.parse(localStorage.getItem(k)).ip, KEY);
  // placement: 3 answers in, reload, continue at question 4; "Start the placement over" really starts over
  let a = await openApp({});
  try {
    await a.page.click('.trk[data-t="GRE"]'); await a.page.click("#startPl");
    for (let i = 0; i < 3; i++) await a.page.click("#idk");
    a = await reboot(a);
    assert.equal(await ev(a, () => window.__t.view), "resume");
    assert.match(await a.page.innerText("#main"), /GRE placement test, at question 4 of 13/);
    await a.page.click("#resGo");
    assert.deepEqual(await ev(a, () => [window.__t.view, window.__t.PL.si, window.__t.PL.k]), ["place", 0, 3]);
    assert.match(await a.page.innerText(".meter"), /3 of 13/);
    a = await reboot(a);
    await a.page.click("#resNo");
    assert.deepEqual(await ev(a, () => [window.__t.view, window.__t.PL.k]), ["place", 0]);
    await clean(a);
  } finally { await a.close(); }

  // practice: 2 answers in, reload, continue at question 3 with mastery kept; finishing clears the saved copy
  a = await openApp({ state: placedState("GRE", 50) });
  try {
    await ev(a, () => window.__t.startSession("gv.se"));
    await answer(a, true); await answer(a, true);
    const m = await ev(a, () => window.__t.S.m["gv.se"]);
    a = await reboot(a);
    assert.match(await a.page.innerText("#main"), /Sentence Equivalence, at question 3 of 5/);
    await a.page.click("#resGo");
    assert.deepEqual(await ev(a, () => [window.__t.view, window.__t.SE.i, window.__t.SE.sc.length, window.__t.S.m["gv.se"]]), ["sess", 2, 2, m]);
    while (await ev(a, () => window.__t.SE.i < window.__t.SE.q.length)) await answer(a, true);
    await a.page.waitForSelector("#again");
    assert.equal(await saved(a), null);
    // leaving a session for another page asks first, then abandons it: its answers stop counting
    const m0 = await ev(a, () => window.__t.nm("gv.tc"));
    await ev(a, () => window.__t.startSession("gv.tc")); await answer(a, true);
    assert.equal((await saved(a)).kind, "se");
    await a.page.click("#navHome");
    assert.match(await a.page.innerText("#leaveS"), /Leave this session\?/);
    await a.page.click("#lsGo");
    assert.equal(await saved(a), null);
    assert.equal(await ev(a, () => window.__t.S.m["gv.tc"]), m0);
    await clean(a);
  } finally { await a.close(); }

  // timed drill: 2 items in, reload, continue at item 3 with no more than the time that was left
  a = await openApp({ state: placedState("TOEFL", 50) });
  try {
    await ev(a, () => window.__t.startSim("tl"));
    await answer(a, true); await answer(a, true);
    a = await reboot(a);
    assert.match(await a.page.innerText("#main"), /timed listening module, at item 3 of 12 with [0-8]:\d\d left/);
    await a.page.click("#resGo");
    const r = await ev(a, () => ({ view: window.__t.view, i: window.__t.SM.i, left: window.__t.SM.end - Date.now(), res: window.__t.SM.res.length }));
    assert.deepEqual([r.view, r.i, r.res], ["sim", 2, 2]);
    assert.ok(r.left > 0 && r.left <= 9 * 60000, String(r.left));
    await a.page.click("#endS"); await a.page.waitForSelector("#map");
    assert.equal(await saved(a), null);
    await clean(a);
  } finally { await a.close(); }

  // a broken saved activity is dropped: the student lands on their map
  const S = placedState("GRE", 50); S.ip = { kind: "se", track: "GRE", k: "zz.q", q: "x", i: 9 };
  await withApp({ state: S }, async a => {
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.equal(await ev(a, () => window.__t.S.ip), null);
    await clean(a);
  });
});

test("garbage or partial saved data boots to a usable screen", async () => {
  for (const raw of ["{bad json", "null", "[]", "42", "{}", '{"v":2}', '{"v":3,"m":{"gv.tc":50}}']) {
    await withApp({ rawState: raw }, async a => {
      assert.match(await h1(a), /Which exam/, raw);
      await a.page.click('.trk[data-t="TOEFL"]');
      assert.match(await h1(a), /placement test/, raw);
      await clean(a, raw);
    });
  }
  await withApp({ rawState: '{"v":2,"track":"GRE","placed":{"GRE":true}}' }, async a => {
    await a.page.waitForTimeout(100);
    // "placed" with no mastery at all is not a real placement: the student is offered the GRE placement test
    assert.equal(await ev(a, () => window.__t.view), "onb");
    assert.match(await a.page.innerText("#main"), /placement test to find your level in each GRE section/);
    await clean(a);
  });
});

test("an old (v1) save upgrades with goals, dates, renamed stations and placement carried over", async () => {
  const v1 = { v: 1, name: "Ana", tg: { gv: 158, gq: 165, gw: 4, tf: 5 }, u: 5, days: ["2026-12-02", "2026-12-03"],
    ex: { gre: true, toefl: false }, dt: { gre: "2027-01-10", toefl: "2027-02-01" }, placed: true,
    m: { "gv.tc": 60, "gv.se": 50, "gv.cr": 40, "gq.ar": 70, "gw.es": 30, "tl.cv": 55, "tr.old": 20 },
    log: [{ d: "2026-12-03", k: "gv.cr", r: "3/5" }, { d: "2026-12-02", k: "zz.q", r: "1/5" }, { d: "2026-12-01", r: "1/5" }] };
  await withApp({ state: v1, now: NOW }, async a => {
    const S = await ev(a, () => window.__t.S);
    assert.deepEqual([S.v, S.track, S.name], [2, "GRE", "Ana"]);
    assert.deepEqual(S.dt, { GRE: "2027-01-10", TOEFL: "2027-02-01" });
    assert.equal(S.m["gv.ra"], 40, "Critical Reasoning became Reasoning");
    assert.equal(S.m["gv.rc"], 50, "a new station starts at its section's average");
    assert.equal(S.m["tl.an"], 55);
    assert.deepEqual(S.placed, { GRE: true, TOEFL: false }, "TOEFL had no Writing or Speaking yet, so it isn't placed");
    assert.equal(S.log.length, 1, "log entries for unknown stations are dropped");
    assert.match(await h1(a), /^Ana, your GRE prep/);
    await clean(a);
  });
});

test("restoring copied progress switches to it; invalid text is rejected; a malicious name or goal is shown as text, never run", async () => {
  const T = placedState("TOEFL", 66); T.name = "Rhea"; T.track = "TOEFL";
  await withApp({ state: placedState("GRE", 40) }, async a => {
    // copy falls back to the text box when the clipboard is blocked
    await a.page.click("#navSet");
    await ev(a, () => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("blocked")) } }));
    await a.page.click("#cpy");
    await a.page.waitForFunction(() => document.querySelector("#imp").value.length > 0);
    assert.deepEqual(JSON.parse(await a.page.inputValue("#imp")).m, await ev(a, () => window.__t.S.m));
    for (const bad of ["{oops", "", "null", '{"v":2,"m":{}}', "[]"]) {
      await a.page.fill("#imp", bad); await a.page.click("#impB");
      assert.match(await a.page.textContent("#pMsg"), /isn't a saved Ascent progress/, JSON.stringify(bad));
    }
    assert.equal(await ev(a, () => window.__t.S.m["gv.tc"]), 40);
    await a.page.fill("#imp", JSON.stringify(T)); await a.page.click("#impB");
    assert.match(await h1(a), /^Rhea, your TOEFL prep/);
    assert.equal(await ev(a, k => JSON.parse(localStorage.getItem(k)).name, KEY), "Rhea");

    const evil = placedState("GRE", 50); evil.track = "GRE";
    evil.name = "<img src=x onerror=window.__pwn=1>"; evil.tg.gv = '"><img src=x onerror=window.__pwn=2>';
    await restore(a, JSON.stringify(evil));
    assert.ok((await h1(a)).startsWith(evil.name + ", your"));
    await a.page.click("#navSet");
    assert.equal(await a.page.inputValue("#fName"), evil.name);
    await a.page.waitForTimeout(200);
    assert.equal(await ev(a, () => window.__pwn), undefined, "injected handler ran");
    assert.equal(await a.page.locator("#main img").count(), 0);
    assert.deepEqual(a.errors, []);
  });
});

test("reset needs two clicks and clears progress; switching exams keeps each exam's progress", async () => {
  await withApp({ state: bothPlaced(40, 70) }, async a => {
    await a.page.click("#navSet"); await a.page.click("#sw");
    assert.match(await h1(a), /TOEFL prep/);
    assert.equal(await ev(a, () => Math.round(window.__t.overall().M)), 70);
    await a.page.click("#navSet"); await a.page.click("#sw");
    assert.equal(await ev(a, () => Math.round(window.__t.overall().M)), 40);
    await a.page.click("#navSet"); await a.page.click("#rst");
    assert.match(await a.page.textContent("#rst"), /Click again/);
    assert.equal(await ev(a, () => window.__t.S.placed.GRE), true, "one click resets nothing");
    await a.page.click("#rst");
    assert.match(await h1(a), /Which exam/);
    const saved = await ev(a, k => JSON.parse(localStorage.getItem(k)), KEY);
    assert.equal(saved.track, null); assert.deepEqual(saved.m, {});
    await clean(a);
  });
});

test("goal targets are clamped to the official scales and rounded; malformed saved settings are cleaned", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    const set = vals => ev(a, v => { Object.entries(v).forEach(([id, x]) => { document.querySelector(id).value = x; }); window.__t.readGoals(); return { ...window.__t.S.tg }; }, vals);
    assert.deepEqual(await set({ "#fGv": "200", "#fGq": "100", "#fGw": "4.3" }), { gv: 170, gq: 130, gw: 4.5, tf: 5 });
    assert.deepEqual(await set({ "#fGv": "155.6", "#fGq": "", "#fGw": "7" }), { gv: 156, gq: 130, gw: 6, tf: 5 });
  });
  const S = placedState("TOEFL", 50);
  S.tg.tf = 7;
  S.prefs = { decay: "x", live: 0, mins: 9999, days: [9, "2", 2], newW: -4 };
  S.tm = { bad: 5, "2026-12-01": "120", "2026-12-02": -3 };
  S.vc = { abate: { b: 9, due: "nope", r: "2", n: 3 } };
  S.acc = { zz: [[1, 1], [1, 1], [1, 1]] };
  await withApp({ state: S, now: NOW }, async a => {
    const r = await ev(a, () => window.__t.S);
    assert.deepEqual(r.prefs, { decay: true, live: false, mins: 240, minsWE: null, days: [2], newW: 0 });
    assert.deepEqual(r.tm, { "2026-12-01": 120 });
    assert.deepEqual(r.vc.abate, { b: 5, due: "", r: 2, n: 3, l: "", seen: "" });
    assert.deepEqual(r.acc, {});
    await clean(a);
  });
});
