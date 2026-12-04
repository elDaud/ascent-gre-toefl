// Persistence, settings, migration, dates, streak/history, layout and plan logic.
// Tests whose name starts with [HARD] or [EDGE] are worth keeping as permanent regression tests.
// Some tests intentionally fail today: they expose real bugs (see the comment above each one).
const test = require("node:test");
const assert = require("node:assert");
const { openApp, closeBrowser, placedState, KEY } = require("./helpers/harness");
test.after(closeBrowser);

const NOW = "2026-12-04T10:00:00"; // local time inside the browser
const GRE_NODES = 11, TOEFL_NODES = 12;

const mainText = a => a.page.innerText("#main");
const h1 = a => a.page.textContent("#main h1");
async function assertClean(a, label = "") {
  assert.deepEqual(a.errors, [], label + " page errors");
  const t = await mainText(a);
  assert.doesNotMatch(t, /undefined|NaN|\[object Object\]/, label + " main text: " + t.slice(0, 300));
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
const dayStr = (base, off) => { const d = new Date(base); d.setDate(d.getDate() + off); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const bothPlaced = (mg = 40, mt = 70) => { const S = placedState("GRE", mg); const T = placedState("TOEFL", mt); Object.assign(S.m, T.m); S.placed.TOEFL = true; return S; };
// "Reload" = boot a new page from exactly what the app saved. (page.reload() with the harness's seeded
// init script intermittently loses localStorage/sessionStorage in headless Chromium, ~25% of runs, and
// then re-seeds the original state; that is a harness artifact, not an app bug.)
async function reboot(a, opts = {}) {
  const raw = await a.page.evaluate(k => localStorage.getItem(k), KEY);
  await a.close();
  return openApp({ ...opts, rawState: raw });
}

// ======================= S1 persistence =======================
test("S1.1 progress and name survive reload", async () => {
  await withApps({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    await a.page.fill("#fName", "Mia");
    await a.page.click("#setF button[type=submit]");
    await a.page.evaluate(() => { window.__t.S.m["gv.tc"] = 77; window.__t.save(); });
    a = await reboot(a);
    assert.equal(await a.page.evaluate(() => window.__t.view), "home");
    assert.match(await h1(a), /^Mia, your GRE prep/);
    assert.equal(await a.page.evaluate(() => window.__t.S.m["gv.tc"]), 77);
    assert.ok(await a.page.locator('.stn[data-go="gv.tc"]').innerText().then(t => t.includes("77")));
    await assertClean(a);
    return a;
  });
});

test("[HARD] S1.2 reload mid-placement returns to onboarding, not a half-placed map", async () => {
  await withApps({}, async a => {
    await a.page.click('.trk[data-t="GRE"]');
    await a.page.click("#startPl");
    for (let i = 0; i < 3; i++) await a.page.click("#idk");
    assert.equal(await a.page.evaluate(() => window.__t.view), "place");
    a = await reboot(a);
    assert.equal(await a.page.evaluate(() => window.__t.view), "onb");
    assert.equal(await a.page.evaluate(() => window.__t.S.placed.GRE), false);
    await assertClean(a);
    return a;
  });
});

test("S1.3 reload mid-session lands on the map", async () => {
  await withApps({ state: placedState("GRE", 40) }, async a => {
    await a.page.click('#main .plan [data-go]');
    assert.equal(await a.page.evaluate(() => window.__t.view), "sess");
    a = await reboot(a);
    assert.equal(await a.page.evaluate(() => window.__t.view), "home");
    await assertClean(a);
    return a;
  });
});

test("[HARD] S1.4 garbage localStorage values boot to the track screen and are usable", async () => {
  for (const raw of ["{bad json", "null", "[]", "42", '"str"', "true", "{}"]) {
    await withApp({ rawState: raw }, async a => {
      assert.match(await h1(a), /Which exam/, raw);
      await a.page.click('.trk[data-t="TOEFL"]');
      assert.match(await h1(a), /placement test/, raw);
      await assertClean(a, raw);
    });
  }
});

// BUG: migrate() returns any {v:2} object unchanged (app.js:192), so missing fields crash later.
test('[HARD] S1.5 partial v2 {"v":2} must not crash when a track is chosen', async () => {
  await withApp({ rawState: '{"v":2}' }, async a => {
    assert.match(await h1(a), /Which exam/);
    await a.page.click('.trk[data-t="GRE"]');
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
    assert.match(await h1(a), /placement test/);
  });
});

// BUG: same root cause; vHome reads S.route / S.tg / S.hist / S.days / S.log that don't exist.
test("[HARD] S1.6 partial v2 with placed GRE but no m/route/tg/dt/hist renders a usable screen", async () => {
  await withApp({ rawState: '{"v":2,"track":"GRE","placed":{"GRE":true}}' }, async a => {
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
    const t = await mainText(a);
    assert.doesNotMatch(t, /Loading your route/);
    assert.doesNotMatch(t, /undefined|NaN/);
  });
});

// ======================= S2 migration =======================
const V1 = () => ({
  v: 1, name: "Ana", tg: { gv: 158, gq: 165, gw: 4, tf: 5 }, u: 5, days: ["2026-12-02", "2026-12-03"],
  ex: { gre: true, toefl: false }, dt: { gre: "2027-01-10", toefl: "2027-02-01" }, placed: true,
  m: { "gv.tc": 60, "gv.se": 50, "gv.cr": 40, "gq.ar": 70, "gw.es": 30, "tl.cv": 55, "tr.old": 20 },
  log: [{ d: "2026-12-03", k: "gv.cr", r: "3/5" }, { d: "2026-12-02", k: "zz.q", r: "1/5" }, { d: "2026-12-01", k: "gq.ar", r: "4/5" }]
});

test("[HARD] S2.1 v1 save migrates to v2 with remapped mastery, dates and placement", async () => {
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
    await assertClean(a);
  });
});

// BUG (minor): log keys are not remapped (gv.cr stays), so "Recent practice" shows the raw id "cr".
test("[EDGE] S2.2 v1 log entries with renamed keys show a real station name", async () => {
  await withApp({ state: V1(), now: NOW }, async a => {
    const logs = await a.page.locator("ul.log li span").allInnerTexts();
    assert.ok(logs.length >= 1);
    for (const l of logs) assert.ok(l.length > 3, "raw node id shown in Recent practice: " + JSON.stringify(logs));
  });
});

test("S2.3 v1 with both exams or none picks no track; placed only when first node exists", async () => {
  const o = V1(); o.ex = { gre: true, toefl: true }; o.m = { "gv.tc": 60 };
  await withApp({ state: o }, async a => {
    const S = await a.page.evaluate(() => window.__t.S);
    assert.equal(S.track, null);
    assert.equal(S.placed.GRE, false, "gq/gw missing so not placed");
    assert.match(await h1(a), /Which exam/);
    await assertClean(a);
  });
});

// BUG: a v1 log entry without k throws inside migrate() at boot (app.js:194), outside any try.
test("[EDGE] S2.4 v1 with a malformed log entry does not crash boot", async () => {
  const o = V1(); o.log.push({ d: "2026-12-01", r: "1/5" });
  // When boot throws, window.__t is never defined and openApp times out (30 s): report that as a crash.
  let a; try { a = await openApp({ state: o }); } catch (e) { assert.fail("boot crashed: migrate() threw, page stuck on 'Loading your route…'"); }
  await (async a => {
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
    assert.doesNotMatch(await mainText(a), /Loading your route/);
  })(a).finally(() => a.close());
});

test("S2.5 unknown version v:3 starts fresh", async () => {
  await withApp({ state: { v: 3, track: "GRE", m: { "gv.tc": 99 } } }, async a => {
    const S = await a.page.evaluate(() => window.__t.S);
    assert.equal(S.track, null); assert.deepEqual(S.m, {});
    assert.match(await h1(a), /Which exam/);
    await assertClean(a);
  });
});

// ======================= S3 restore =======================
async function restore(a, text) {
  await a.page.click("#navSet");
  await a.page.fill("#imp", text);
  await a.page.click("#impB");
}

test("S3.1 restoring copied progress switches to it", async () => {
  const T = placedState("TOEFL", 66); T.name = "Rhea"; T.track = "TOEFL";
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await restore(a, JSON.stringify(T));
    assert.match(await h1(a), /^Rhea, your TOEFL prep/);
    const saved = await a.page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
    assert.equal(saved.name, "Rhea");
    await assertClean(a);
  });
});

test("S3.2 invalid, empty and empty-m restores are rejected and keep progress", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    for (const bad of ["{oops", "", "null", '{"v":2,"m":{}}', '{"v":1,"m":{}}', "[]"]) {
      if (!(await a.page.locator("#imp").count())) await a.page.click("#navSet");
      await a.page.fill("#imp", bad);
      await a.page.click("#impB");
      assert.match(await a.page.textContent("#pMsg"), /isn't a saved Ascent progress/, JSON.stringify(bad));
      assert.equal(await a.page.evaluate(() => window.__t.S.m["gv.tc"]), 40);
    }
    assert.deepEqual(a.errors, []);
  });
});

test("[HARD] S3.3 malicious name is shown as text in hero and settings, never executed", async () => {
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

// BUG: targets are interpolated without esc() (app.js:351-354, 465-466), so a restored or synced
// save with a string target injects HTML.
test("[HARD] S3.4 malicious goal target in restored text is not executed", async () => {
  const S = placedState("GRE", 50); S.track = "GRE";
  S.tg.gv = '"><img src=x onerror=window.__pwn2=1>'; S.tg.tf = "<img src=x onerror=window.__pwn3=1>";
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await restore(a, JSON.stringify(S));
    await a.page.waitForTimeout(200);
    if (await a.page.locator("#navSet").isVisible()) { await a.page.click("#navSet"); await a.page.waitForTimeout(200); }
    assert.equal(await a.page.evaluate(() => window.__pwn2 || window.__pwn3), undefined, "injected handler ran");
  });
});

// BUG: restore only checks that m is non-empty, then S = partial object (app.js:392) -> crash.
test("[HARD] S3.5 restoring a partial v2 object does not break the app", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await restore(a, '{"v":2,"m":{"gv.tc":50}}');
    await a.page.waitForTimeout(100);
    if (await a.page.locator(".trk").count()) await a.page.click('.trk[data-t="GRE"]');
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
  });
});

test("[EDGE] S3.6 copy with clipboard blocked or missing puts the text in the box", async () => {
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

// ======================= S4 reset / switch / retake =======================
test("[HARD] S4.1 reset needs two clicks and returns to the track screen", async () => {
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
    await assertClean(a);
  });
});

test("S4.2 reset arming does not survive leaving settings", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet"); await a.page.click("#rst");
    await a.page.click("#navHome"); await a.page.click("#navSet");
    await a.page.click("#rst");
    assert.equal(await a.page.evaluate(() => window.__t.S.placed.GRE), true);
  });
});

test("[HARD] S4.3 switching tracks keeps each track's mastery", async () => {
  await withApp({ state: bothPlaced(40, 70) }, async a => {
    await a.page.click("#navSet");
    assert.match(await mainText(a), /Your TOEFL progress is saved/);
    await a.page.click("#sw");
    assert.match(await h1(a), /TOEFL prep/);
    assert.equal(await a.page.evaluate(() => Math.round(window.__t.overall().M)), 70);
    await a.page.click("#navSet"); await a.page.click("#sw");
    assert.match(await h1(a), /GRE prep/);
    assert.equal(await a.page.evaluate(() => Math.round(window.__t.overall().M)), 40);
    await assertClean(a);
  });
});

test("S4.4 switching to an unplaced track opens its placement onboarding", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    assert.match(await mainText(a), /Switching to TOEFL starts with its placement test/);
    await a.page.click("#sw");
    assert.equal(await a.page.evaluate(() => window.__t.view), "onb");
    assert.match(await h1(a), /placement test to find your level in each TOEFL section/);
    assert.ok(await a.page.locator("#fTf").isVisible());
    await a.page.click("#chg");
    assert.match(await h1(a), /GRE prep/);
    await assertClean(a);
  });
});

test("S4.5 retake placement runs to completion and redraws the map", async () => {
  await withApp({ state: placedState("GRE", 80) }, async a => {
    await a.page.click("#navSet"); await a.page.click("#rePl");
    assert.equal(await a.page.evaluate(() => window.__t.view), "place");
    assert.ok(await a.page.locator("#navHome").isHidden());
    for (let i = 0; i < 3; i++) await a.page.click("#skipS");
    assert.match(await h1(a), /Placement complete/);
    await a.page.click("#toMap");
    const m = await a.page.evaluate(() => window.__t.S.m);
    assert.ok(Object.keys(m).filter(k => /^g/.test(k)).every(k => m[k] <= 10));
    assert.equal(await a.page.locator("#route .stn").count(), GRE_NODES);
    await assertClean(a);
  });
});

// ======================= S5 goals =======================
async function setGoals(a, vals) {
  for (const [id, v] of Object.entries(vals)) await a.page.evaluate(([id, v]) => { document.querySelector(id).value = v; }, [id, v]);
  await a.page.evaluate(() => window.__t.readGoals());
  return a.page.evaluate(() => window.__t.S.tg);
}

test("[HARD] S5.1 GRE targets are clamped and rounded by readGoals", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    assert.equal((await setGoals(a, { "#fGv": "200", "#fGq": "100", "#fGw": "4.3" })).gv, 170);
    let tg = await a.page.evaluate(() => window.__t.S.tg);
    assert.equal(tg.gq, 130); assert.equal(tg.gw, 4.5);
    tg = await setGoals(a, { "#fGv": "155.6", "#fGq": "", "#fGw": "7" });
    assert.equal(tg.gv, 156); assert.equal(tg.gq, 130, "empty keeps previous"); assert.equal(tg.gw, 6);
    tg = await setGoals(a, { "#fGv": "abc" }); // number inputs sanitize "abc" to ""
    assert.equal(tg.gv, 156);
    await assertClean(a);
  });
});

test("S5.2 TOEFL band clamps 7 -> 6, 0 -> 1, 4.3 -> 4.5", async () => {
  await withApp({ state: Object.assign(placedState("TOEFL", 40), { track: "TOEFL" }) }, async a => {
    await a.page.click("#navSet");
    assert.equal((await setGoals(a, { "#fTf": "7" })).tf, 6);
    assert.equal((await setGoals(a, { "#fTf": "0" })).tf, 1);
    assert.equal((await setGoals(a, { "#fTf": "4.3" })).tf, 4.5);
    await assertClean(a);
  });
});

test("S5.3 save from the form trims the name, redraws the map, and blocks out-of-range input natively", async () => {
  await withApp({ state: placedState("GRE", 40) }, async a => {
    await a.page.click("#navSet");
    const long = "   " + "x".repeat(60) + "   ";
    await a.page.evaluate(v => { document.querySelector("#fName").value = v; }, long);
    await a.page.fill("#fGv", "165");
    await a.page.evaluate(() => { window.__t.S.route.GRE = []; });
    await a.page.click("#setF button[type=submit]");
    assert.match(await a.page.textContent("#setMsg"), /map was redrawn/);
    const S = await a.page.evaluate(() => window.__t.S);
    assert.equal(S.name, "x".repeat(40));
    assert.equal(S.tg.gv, 165);
    assert.equal(S.route.GRE.length, GRE_NODES);
    // out of range: browser constraint validation blocks submit; nothing is saved
    await a.page.fill("#fGv", "200");
    await a.page.evaluate(() => { document.querySelector("#setMsg").textContent = ""; });
    await a.page.click("#setF button[type=submit]");
    const blocked = await a.page.evaluate(() => !document.querySelector("#fGv").checkValidity());
    const tg = await a.page.evaluate(() => window.__t.S.tg.gv);
    assert.ok(blocked ? tg === 165 : tg === 170);
    await assertClean(a);
  });
});

// ======================= S6 test dates =======================
const withDate = (dt, now = NOW, track = "GRE") => { const S = placedState(track, 40); S.track = track; S.dt[track] = dt; return { state: S, now }; };
const heroP = a => a.page.textContent(".hero p");

test("S6.1 no date: 8 weeks pacing and 'Set a date in Settings'", async () => {
  await withApp(withDate(""), async a => {
    assert.doesNotMatch(await heroP(a), /until your|Test day/);
    assert.match(await mainText(a), /paced over 8 weeks/);
    assert.match(await a.page.textContent("#route .goal"), /Set a date in Settings/);
    assert.equal(await a.page.locator("#route .wk").first().textContent(), "Week 1");
    await assertClean(a);
  });
});

// BUG (minor): "1 days until your GRE" (app.js:468 has no singular).
test("[EDGE] S6.2 tomorrow says 1 day, pacing 1 week", async () => {
  await withApp(withDate("2026-12-05"), async a => {
    assert.equal(await a.page.evaluate(() => window.__t.weeksLeft().w), 1);
    assert.match(await mainText(a), /paced over 1 week\./);
    assert.equal(await a.page.locator("#route .wk").count(), 0);
    assert.match(await heroP(a), /\b1 day until your GRE/);
  });
});

test("S6.3 today says 'Test day is here' (also late evening)", async () => {
  for (const now of [NOW, "2026-12-04T23:30:00", "2026-12-04T00:00:30"]) {
    await withApp(withDate("2026-12-04", now), async a => {
      assert.match(await heroP(a), /Test day is here/, now);
      assert.equal(await a.page.evaluate(() => window.__t.weeksLeft().w), 1);
      await assertClean(a, now);
    });
  }
});

// BUG: a date in the past shows "Test day is here" forever (app.js:468 uses days>0 only).
test("[HARD] S6.4 a past test date is not reported as test day; pacing stays >= 1 week", async () => {
  await withApp(withDate("2026-11-04"), async a => {
    const wl = await a.page.evaluate(() => window.__t.weeksLeft());
    assert.ok(wl.w >= 1);
    assert.match(await mainText(a), /paced over 1 week\./);
    await assertClean(a);
    assert.doesNotMatch(await heroP(a), /Test day is here/);
  });
});

test("[EDGE] S6.5 far-future date clamps to 52 weeks and labels weeks", async () => {
  await withApp(withDate("2028-06-01"), async a => {
    const wl = await a.page.evaluate(() => window.__t.weeksLeft());
    assert.equal(wl.w, 52);
    assert.match(await heroP(a), /^\d{3} days until your GRE/);
    assert.match(await mainText(a), /paced over 52 weeks/);
    const wk = await a.page.locator("#route .wk").allTextContents();
    // labels follow real weeks: 11 stations spread over 52 weeks, so the last label is late in the plan, never past 52
    assert.ok(wk.length >= 2 && wk.length <= GRE_NODES); assert.equal(wk[0], "Week 1");
    const last = +wk.at(-1).replace("Week ", ""); assert.ok(last > GRE_NODES && last <= 52, wk.at(-1));
    const label = await a.page.evaluate(() => new Date(2028, 5, 1).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
    assert.match(await a.page.textContent("#route .goal"), new RegExp(label));
    await assertClean(a);
  });
});

test("[EDGE] S6.6 invalid date string falls back to 8 weeks", async () => {
  for (const dt of ["not-a-date", "2026-13-45x", "  "]) {
    await withApp(withDate(dt), async a => {
      const wl = await a.page.evaluate(() => window.__t.weeksLeft());
      assert.ok(wl.w >= 1 && wl.w <= 52, dt);
      await assertClean(a, dt);
    });
  }
});

// BUG: a non-string date (e.g. from a restore/sync) throws in parseDay (app.js:81, 285).
test("[EDGE] S6.7 non-string date in state does not crash home", async () => {
  await withApp(withDate(20270101), async a => {
    await a.page.waitForTimeout(100);
    assert.deepEqual(a.errors, []);
  });
});

// ======================= S7 streak and history =======================
test("[HARD] S7.1 streak counts consecutive days ending today or yesterday; a gap breaks it", async () => {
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

test("[HARD] S7.2 streak and snapshot across local midnight", async () => {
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

test("[HARD] S7.3 history chart with 0, 1, 2 and 305 points draws without errors", async () => {
  for (const n of [0, 1, 2, 305]) {
    const S = placedState("GRE", 40);
    S.hist = Array.from({ length: n }, (_, i) => ({ d: dayStr("2026-01-01T12:00:00", i % 330), t: "GRE", o: (i * 7) % 101 }));
    await withApp({ state: S, now: NOW }, async a => {
      const svg = await a.page.innerHTML("#hist");
      if (n < 2) assert.match(svg, /Your line starts/);
      else { assert.match(svg, /<path d="M/); assert.doesNotMatch(svg, /NaN|Infinity/); }
      await assertClean(a, "n=" + n);
    });
  }
});

test("S7.4 history is filtered per track", async () => {
  const S = bothPlaced();
  S.hist = [{ d: "2026-12-01", t: "TOEFL", o: 60 }, { d: "2026-12-02", t: "TOEFL", o: 62 }, { d: "2026-12-02", t: "GRE", o: 40 }];
  await withApp({ state: S, now: NOW }, async a => {
    assert.match(await a.page.innerHTML("#hist"), /Your line starts/);
    await a.page.click("#navSet"); await a.page.click("#sw");
    assert.match(await a.page.innerHTML("#hist"), /<path d="M/);
    await assertClean(a);
  });
});

test("[HARD] S7.5 snapshot replaces same-day entry per track; hist capped at 300", async () => {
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

test("S7.6 log capped at 60 and sims at 40 after a timed drill", async () => {
  const S = placedState("GRE", 40);
  S.log = Array.from({ length: 60 }, () => ({ d: "2026-11-01", k: "gv.tc", r: "1/5" }));
  S.sims = Array.from({ length: 40 }, () => ({ d: "2026-11-01", sid: "gv", f: 10 }));
  await withApp({ state: S, now: NOW }, async a => {
    await a.page.click('[data-sim="gq"]');
    await a.page.click("#endS");
    await a.page.waitForSelector("#map");
    const r = await a.page.evaluate(() => ({ log: window.__t.S.log.length, sims: window.__t.S.sims.length, first: window.__t.S.log[0] }));
    assert.equal(r.log, 60); assert.equal(r.sims, 40); assert.equal(r.first.label, "Timed quant section");
    await a.page.click("#map");
    await assertClean(a);
  });
});

// BUG (minor): days cap only shifts one entry per push (app.js:275), so an over-long list never shrinks.
test("[EDGE] S7.7 days list is capped at 400", async () => {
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

// ======================= S8 layout =======================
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

for (const [w, h] of [[360, 740], [768, 1024], [1280, 900], [1920, 1080]]) {
  test(`[HARD] S8.1 home layout at ${w}px: no overflow, stations and week labels fit`, async () => {
    for (const track of ["GRE", "TOEFL"]) {
      const S = bothPlaced(); S.track = track; S.dt[track] = "2028-06-01"; S.name = "A very long first name for layout xx";
      await withApp({ state: S, now: NOW, viewport: { width: w, height: h } }, async a => {
        await a.page.waitForTimeout(100);
        const r = await layoutReport(a);
        assert.ok(r.sw <= r.iw, `${track} horizontal overflow ${r.sw} > ${r.iw}`);
        assert.equal(r.n, (track === "GRE" ? GRE_NODES : TOEFL_NODES) + 1);
        assert.deepEqual(r.overlaps, [], track + " stations overlap");
        assert.equal(r.outside, 0, track + " stations outside route box");
        assert.equal(r.wkOutside, 0, track + " week labels outside route box");
        assert.deepEqual(r.wkOverlap, [], track + " week labels overlap stations");
        await assertClean(a);
      });
    }
  });
}

// BUG: the guide table is wrapped in .scroll / .stack, but index.html defines neither class, so at phone
// widths the 4-column table is wider than the screen; body{overflow-x:clip} hides the Notes column.
test("[EDGE] S8.2 settings, onboarding and guide fit a 360px phone", async () => {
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

test("[EDGE] S8.3 resizing redraws the route via ResizeObserver without errors", async () => {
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

test("S8.4 exam guide renders for both tracks with rel=noopener links", async () => {
  for (const track of ["GRE", "TOEFL"]) {
    const S = placedState(track, 40); S.track = track;
    await withApp({ state: S }, async a => {
      await a.page.click("#navGuide");
      assert.equal(await a.page.evaluate(() => window.__t.view), "guide");
      assert.ok(await a.page.locator("table.gt tbody tr").count() >= 3);
      const rels = await a.page.$$eval('#main a[target="_blank"]', as => as.map(x => x.rel));
      assert.ok(rels.length >= 2);
      for (const r of rels) assert.match(r, /noopener/);
      await a.page.click("#gBack");
      assert.equal(await a.page.evaluate(() => window.__t.view), "home");
      await assertClean(a, track);
    });
  }
});

// ======================= S9 plan / route =======================
test("[HARD] S9.1 plan returns 3 distinct current-track nodes and skips mastered ones", async () => {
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

test("[HARD] S9.2 buildRoute includes every node exactly once for both tracks", async () => {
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

test("S9.3 all nodes mastered still gives a sane plan and Next up", async () => {
  await withApp({ state: placedState("GRE", 95) }, async a => {
    assert.equal(new Set(await a.page.evaluate(() => window.__t.plan())).size, 3);
    assert.match(await heroP(a), /Next up: \w/);
    assert.equal(await a.page.locator("#route .stn.done").count(), GRE_NODES);
    assert.equal(await a.page.locator(".plan .pc").count() >= 3, true);
    await assertClean(a);
  });
});

// BUG: mastery values are used raw (nm(), app.js:247): a string "50" concatenates in skM's reduce,
// and out-of-range values show as -5% / 150%.
test("[HARD] S9.4 out-of-range and non-numeric mastery in state never shows NaN or values outside 0-100", async () => {
  const S = placedState("GRE", 50, { "gv.tc": -5, "gv.se": 150, "gq.ar": "50", "gq.al": null });
  await withApp({ state: S }, async a => {
    await assertClean(a);
    const pct = (await mainText(a)).match(/-?\d+(\.\d+)?%/g).map(parseFloat);
    assert.ok(pct.every(v => v >= 0 && v <= 100), "percent out of range: " + pct.join(","));
    const o = await a.page.evaluate(() => window.__t.overall().M);
    assert.ok(o >= 0 && o <= 100, "overall " + o);
  });
});

test("[EDGE] S9.5 NaN mastery in memory does not render NaN", async () => {
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await a.page.evaluate(() => { window.__t.S.m["gv.tc"] = NaN; window.__t.route("home"); });
    await assertClean(a);
  });
});
