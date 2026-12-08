// Daily goal and study calendar: today's plan and the next 7 days built from the student's time budget and gaps.
const test = require("node:test");
const assert = require("node:assert");
const { withApp, closeBrowser, placedState, bothPlaced, ev, clean } = require("./helpers/harness");
test.after(closeBrowser);

const NOW = "2026-12-07T10:00:00";   // a Monday
const prefs = (mins, days, newW = 10, minsWE = null) => ({ decay: true, live: true, mins, minsWE, days, newW });
const total = c => c.items.reduce((s, x) => s + x.min, 0);

test("GRE, 30 minutes on weekdays: rest days are empty, study days fit the budget and start with vocabulary", async () => {
  const S = placedState("GRE", 40); S.prefs = prefs(30, [1, 2, 3, 4, 5]);
  await withApp({ state: S, now: NOW }, async a => {
    const cal = await ev(a, () => window.__t.buildCal(7));
    assert.deepEqual(cal.map(c => c.rest), [false, false, false, false, false, true, true]);
    for (const c of cal.filter(c => !c.rest)) {
      assert.ok(total(c) <= 33, `${c.d}: ${total(c)} min for a 30-minute goal`);
      assert.equal(c.items[0].kind, "vocab");
      assert.ok(c.items.some(x => x.kind === "st"), c.d + " has practice");
    }
    // the home screen shows the same plan: the first card is today's first station
    const first = cal[0].items.find(x => x.kind === "st").k;
    assert.equal(await a.page.locator(".plan .pc button[data-go]").first().getAttribute("data-go"), first);
    assert.match(await a.page.innerText(".week"), /Rest/);
    await clean(a);
  });
});

test("TOEFL, 60 minutes every day: more work, no vocabulary, and exactly one timed drill a week on the weakest section", async () => {
  const S = placedState("TOEFL", 60, { "tl.cr": 20, "tl.cv": 20, "tl.an": 20, "tl.at": 20 }); S.prefs = prefs(60, [0, 1, 2, 3, 4, 5, 6]);
  await withApp({ state: S, now: NOW }, async a => {
    const cal = await ev(a, () => window.__t.buildCal(7));
    const drills = cal.flatMap(c => c.items.filter(x => x.kind === "drill"));
    assert.equal(drills.length, 1);
    assert.equal(drills[0].sid, "tl");
    assert.ok(cal.findIndex(c => c.items.some(x => x.kind === "drill")) >= 3, "a new student's first 3 days have no timed drill");
    assert.ok(cal.every(c => total(c) <= 63 && !c.items.some(x => x.kind === "vocab")));
    assert.ok(cal.every(c => c.items.filter(x => x.kind === "st").length >= 2), "a 60-minute day plans several stations");
  });
});

test("study time counts toward today's goal, and finished sessions are ticked off in today's plan", async () => {
  await withApp({ state: placedState("GRE", 40), now: NOW }, async a => {
    // one activity counts at most its cap, so a tab left open doesn't fill the goal
    await ev(a, () => { const t = window.__t; t.addTime(600, 900); t.addTime(9999, 300); t.route("home"); });
    assert.equal(await ev(a, () => window.__t.S.tm["2026-12-07"]), 900);
    assert.match(await a.page.innerText(".goalbar"), /15 of 30 min/);
    const k = await a.page.locator(".plan .pc button[data-go]").first().getAttribute("data-go");
    await ev(a, k => { const t = window.__t; t.S.log.unshift({ d: t.today(), k, r: "3/5" }); t.route("home"); }, k);
    assert.match(await a.page.innerText("#main .plan"), /Done today/);
  });
});

test("the fit check warns when the plan can't close the gaps before test day, and says 'On track' when it can", async () => {
  const S = placedState("GRE", 20); S.dt.GRE = "2026-12-20"; S.prefs = prefs(10, [1]);
  await withApp({ state: S, now: NOW }, async a => {
    assert.match(await a.page.innerText("#main"), /Your plan may not fit/);
  });
  const S2 = placedState("GRE", 80); S2.dt.GRE = "2027-06-01"; S2.prefs = prefs(60, [0, 1, 2, 3, 4, 5, 6]);
  await withApp({ state: S2, now: NOW }, async a => {
    assert.match(await a.page.innerText("#main"), /On track/);
  });
});

test("settings save the daily goal, study days and new-word count, and the calendar follows them", async () => {
  await withApp({ state: placedState("GRE", 50), now: NOW }, async a => {
    await a.page.click("#navSet");
    await a.page.selectOption("#fMin", "45");
    await a.page.uncheck('.fDay[value="0"]'); await a.page.uncheck('.fDay[value="6"]');
    await a.page.fill("#fNew", "15");
    await a.page.click("#saveGo");
    assert.equal(await ev(a, () => window.__t.view), "home");
    assert.deepEqual(await ev(a, () => window.__t.S.prefs), prefs(45, [1, 2, 3, 4, 5], 15));
    const cal = await ev(a, () => window.__t.buildCal(7));
    assert.deepEqual(cal.filter(c => c.rest).length, 2);
    // leaving Settings with unsaved changes asks first; discarding keeps the saved value
    await a.page.click("#navSet"); await a.page.selectOption("#fMin", "90"); await a.page.click("#navHome");
    assert.ok(await a.page.isVisible("#unsaved"));
    await a.page.click("#usDrop");
    assert.equal(await ev(a, () => window.__t.S.prefs.mins), 45);
    await clean(a);
  });
});

test("both exams: one plan shares the daily goal (weekend goal on Sat and Sun), favors the nearer and weaker exam, and looks the same from either exam", async () => {
  const S = bothPlaced(30, 60); S.both = true; S.prefs = prefs(45, [0, 1, 2, 3, 4, 5, 6], 10, 20);
  S.dt = { GRE: "2027-01-15", TOEFL: "2027-06-01" };
  await withApp({ state: S, now: NOW }, async a => {
    const r = await ev(a, () => { const t = window.__t; const g = t.calAll(14); t.S.track = "TOEFL"; const f = t.calAll(14); t.S.track = "GRE"; return { g, f, share: t.shareGRE() }; });
    assert.deepEqual(r.f, r.g, "the same combined plan from either exam");
    assert.ok(r.share > 0.5, "the nearer, weaker GRE gets more time: " + r.share);
    for (const c of r.g) {
      const goal = [0, 6].includes(new Date(c.d + "T12:00").getDay()) ? 20 : 45;
      assert.ok(total(c) <= goal, `${c.d}: ${total(c)} min for a ${goal}-minute day`);
      if (goal === 45) assert.ok(c.items.some(x => x.k && x.k.startsWith("g")) && c.items.some(x => x.k && x.k.startsWith("t")), c.d + " has both exams");
    }
    assert.match(await a.page.innerText("#main"), /shared between GRE \(\d+ min\) and TOEFL \(\d+ min\)/);
    assert.equal(await a.page.locator(".trksw button").count(), 2);
    await clean(a);
  });
  // until the second placement is done, the one placed exam gets the whole goal and the student is offered the other placement
  const S2 = placedState("GRE", 40); S2.both = true; S2.prefs = prefs(45, [0, 1, 2, 3, 4, 5, 6]);
  await withApp({ state: S2, now: NOW }, async a => {
    assert.ok((await ev(a, () => window.__t.calAll(1)[0].items.reduce((s, x) => s + x.min, 0))) > 35);
    await a.page.click("#addOther button");
    assert.match(await a.page.textContent("h1"), /placement test to find your level in each TOEFL section/);
  });
});
