// The personal learning map: station order, live reordering, today's next steps, pacing to the test date, layout.
const test = require("node:test");
const assert = require("node:assert");
const { withApp, openApp, closeBrowser, placedState, bothPlaced, ev, clean, mainText, runPlacement } = require("./helpers/harness");
test.after(closeBrowser);

const NOW = "2026-12-04T10:00:00";
const STATIONS = { GRE: 11, TOEFL: 12 };

test("the map has every station of the exam exactly once, and the biggest gap to target comes first", async () => {
  await withApp({ state: bothPlaced(60, 60) }, async a => {
    const r = await ev(a, () => {
      const t = window.__t, out = {};
      for (const tr of ["GRE", "TOEFL"]) {
        t.S.track = tr;
        const all = t.TRACK[tr].flatMap(s => t.SKM[s].nodes.map(n => s + "." + n[0]));
        t.buildRoute(); out[tr] = { route: t.S.route[tr].slice(), all };
      }
      t.S.track = "GRE"; t.S.m["gq.di"] = 5; t.buildRoute(); out.weak = t.S.route.GRE[0];   // live map: ordered by today's gaps
      return out;
    });
    for (const tr of ["GRE", "TOEFL"]) {
      assert.equal(r[tr].route.length, STATIONS[tr]);
      assert.deepEqual(r[tr].route.slice().sort(), r[tr].all.slice().sort());
    }
    assert.equal(r.weak, "gq.di");
  });
});

test("mastered stations leave the road for an 'Already mastered' list, the road starts with the biggest need, 'You are here' is marked; turning the live map off keeps the placement order", async () => {
  await withApp({ state: placedState("GRE", 40, { "gq.di": 90, "gv.ra": 88, "gv.rc": 10 }), now: NOW }, async a => {
    assert.deepEqual((await ev(a, () => window.__t.S.route.GRE)).slice(0, 2).sort(), ["gq.di", "gv.ra"]);
    const road = await a.page.locator("#route .stn").evaluateAll(b => b.map(x => x.dataset.go));
    assert.equal(road.length, 9);
    assert.ok(!road.includes("gq.di") && !road.includes("gv.ra"), "no mastered station on the road");
    assert.equal(road[0], "gv.rc", "the weakest station comes first");
    assert.match(await a.page.innerText("#mastered"), /Already mastered: 2 stations/);
    assert.equal(await a.page.locator(".stn.here").count(), 1);
    assert.match(await a.page.innerText("#route"), /You are here/);
    await a.page.click("#navSet"); await a.page.uncheck("#fLive"); await a.page.click("#saveGo");
    assert.equal(await a.page.locator(".stn.here").count(), 0);
    assert.notDeepEqual((await ev(a, () => window.__t.S.route.GRE)).slice(0, 2).sort(), ["gq.di", "gv.ra"]);
    await clean(a);
  });
});

test("today's next steps are 3 different stations of the current exam, weakest first, never a mastered one", async () => {
  const S = bothPlaced(50, 10);
  Object.assign(S.m, { "gv.tc": 90, "gv.se": 0, "gq.ar": 86 });
  await withApp({ state: S, now: NOW }, async a => {
    const p = await ev(a, () => window.__t.plan());
    assert.equal(new Set(p).size, p.length); assert.ok(p.length >= 3);
    assert.ok(p.every(k => /^g[vqw]\./.test(k)), JSON.stringify(p));
    assert.equal(p[0], "gv.se");
    assert.ok(!p.includes("gv.tc") && !p.includes("gq.ar"));
    assert.match(await a.page.innerText(".hero p"), /Next up: Sentence Equivalence/);
    // with everything mastered there is still a sensible next step
    await ev(a, () => { const t = window.__t; Object.keys(t.S.m).forEach(k => t.S.m[k] = 95); t.route("home"); });
    const all = await ev(a, () => window.__t.plan());
    assert.ok(all.length >= 3 && new Set(all).size === all.length, JSON.stringify(all));
    await clean(a);
  });
});

test("the map is paced in weeks up to the test date (none: 8, tomorrow: 1, past: at least 1, far: 52 at most)", async () => {
  const cases = [["", 8, null], ["2026-12-05", 1, /\b1 day until your GRE/], ["2026-11-04", 1, /test date has passed/],
    ["2028-06-01", 52, /^\d{3} days until your GRE/], ["not-a-date", 8, null], [20270101, 8, null]];
  for (const [dt, w, hero] of cases) {
    const S = placedState("GRE", 40); S.dt.GRE = dt;
    await withApp({ state: S, now: NOW }, async a => {
      assert.equal(await ev(a, () => window.__t.weeksLeft().w), w, String(dt));
      assert.match(await mainText(a), new RegExp(`paced over ${w} weeks?\\.`), String(dt));
      if (hero) assert.match(await a.page.innerText(".hero p"), hero);
      // week labels cover week 1 to the last week with none skipped ("Week 3", "Weeks 4–8")
      const wk = (await a.page.locator("#route .wk").allInnerTexts()).map(t => t.match(/\d+/g).map(Number));
      if (w > 1) {
        assert.equal(wk[0][0], 1, String(dt));
        wk.slice(1).forEach((r, i) => assert.equal(r[0], wk[i][wk[i].length - 1] + 1, `${dt}: ${JSON.stringify(wk)}`));
        assert.equal(wk[wk.length - 1].slice(-1)[0], w, String(dt));
      }
      assert.doesNotMatch(await a.page.innerText(".hero p"), /Test day is here/);
      await clean(a, String(dt));
    });
  }
});

test("the map fits a phone and a desktop screen with no overflow or overlapping stations", async () => {
  for (const [w, h] of [[360, 740], [1280, 900]]) for (const track of ["GRE", "TOEFL"]) {
    const S = bothPlaced(); S.track = track; S.dt[track] = "2028-06-01"; S.name = "A very long first name for layout";
    await withApp({ state: S, now: NOW, viewport: { width: w, height: h } }, async a => {
      const r = await ev(a, () => {
        const R = document.querySelector("#route").getBoundingClientRect();
        const box = e => e.getBoundingClientRect();
        const st = [...document.querySelectorAll("#route .stn, #route .goal")].map(box), wk = [...document.querySelectorAll("#route .wk")].map(box);
        const over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        const out = r => r.left < R.left - 1 || r.right > R.right + 1 || r.top < R.top - 1 || r.bottom > R.bottom + 1;
        let overlaps = 0; st.forEach((x, i) => st.slice(i + 1).forEach(y => { if (over(x, y)) overlaps++; })); wk.forEach(x => st.forEach(y => { if (over(x, y)) overlaps++; }));
        return { overflow: document.documentElement.scrollWidth > innerWidth, n: st.length, overlaps, outside: [...st, ...wk].filter(out).length };
      });
      const at = `${track} at ${w}px`;
      assert.deepEqual(r, { overflow: false, n: STATIONS[track] + 1, overlaps: 0, outside: 0 }, at);
      await clean(a, at);
    });
  }
});

test("on a phone, placement results and the progress report keep their labels and nothing overlaps", async () => {
  const over = () => { const bs = [...document.querySelectorAll(".lvrow > *")].map(e => e.getBoundingClientRect());
    let n = 0; bs.forEach((a, i) => bs.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) n++; })); return n; };
  const a = await openApp({ viewport: { width: 360, height: 740 } });
  try {
    await a.page.click('.trk[data-t="GRE"]'); await a.page.click("#startPl");
    await runPlacement(a, "idk");
    assert.equal(await ev(a, over), 0, "placement result rows overlap");
    assert.equal(await ev(a, () => document.documentElement.scrollWidth > innerWidth), false);
    await a.page.click("#toMap"); await a.page.click("#navReport");
    const r = await ev(a, () => [...document.querySelectorAll("table.stack td:not(:first-child)")].map(td => [td.dataset.l || "", getComputedStyle(td, "::before").content]));
    assert.ok(r.length >= 15 && r.every(([l, c]) => l && c.includes(l)), JSON.stringify(r));
    await clean(a);
  } finally { await a.close(); }
});
