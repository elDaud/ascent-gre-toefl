// Placement: the first-visit test that sets each student's starting level on every section.
const test = require("node:test");
const assert = require("node:assert");
const { openApp, closeBrowser, ev, clean, mainText, answer, runPlacement } = require("./helpers/harness");
test.after(closeBrowser);

async function startFresh(track, opts = {}) {
  const a = await openApp(opts);
  await a.page.click(`.trk[data-t="${track}"]`);
  await a.page.waitForSelector("#onbF");
  return a;
}
const levels = a => ev(a, () => { const t = window.__t; return Object.fromEntries(t.TRACK[t.S.track].map(s => [s, t.skM(s)])); });
const bandRows = a => a.page.$$eval(".lvrow", rs => rs.map(r => r.innerText.replace(/\s+/g, " ")));
const bandOf = row => +row.match(/band (\d\.\d) \((A1|A2|B1|B2|C1|C2)\)/)[1];

test("GRE: goals are saved, the test is 6 Verbal + 6 Quant + 1 essay, adapts its difficulty, and perfect answers place high", async () => {
  const a = await startFresh("GRE", { claude: "full" });
  await a.page.fill("#fName", "Ana");
  await a.page.fill("#fGv", "165"); await a.page.fill("#fGq", "158"); await a.page.fill("#fGw", "5.5");
  await a.page.click("#startPl");
  assert.deepEqual(await ev(a, () => window.__t.S.tg), { gv: 165, gq: 158, gw: 5.5, tf: 5 });
  const secs = [], diffs = [];
  while (!(await a.page.$("#toMap"))) {
    secs.push(await ev(a, () => window.__t.PL.ss[window.__t.PL.si]));
    diffs.push(await ev(a, () => window.__t.PL.d));
    await answer(a, true);
  }
  assert.deepEqual(secs, [...Array(6).fill("gv"), ...Array(6).fill("gq"), "gw"]);
  // each section starts at medium difficulty and steps up after correct answers
  assert.deepEqual([diffs[0], diffs[1], diffs[6], diffs[7]], [2, 3, 2, 3]);
  const lv = await levels(a);
  assert.ok(lv.gv >= 72 && lv.gq >= 72, "Verbal and Quant reach Level 5+: " + JSON.stringify(lv));
  assert.ok(await ev(a, () => window.__t.est("gw", window.__t.skM("gw"))) >= 5, "Claude's band 5 essay sets Writing");
  assert.equal(await a.page.locator(".lvrow").count(), 3);
  assert.equal(await ev(a, () => window.__t.S.route.GRE.length), 11);
  await clean(a, "results");
  await a.page.click("#toMap");
  assert.match(await a.page.textContent("h1"), /^Ana, your GRE prep is (9\d|100)% of the way to your targets/);
  await clean(a, "home");
  await a.close();
});

test("GRE: wrong answers and 'I don't know' place low; skipping a section places it at the floor and moves on", async () => {
  let a = await startFresh("GRE");
  await a.page.click("#startPl");
  await runPlacement(a, "bad", "gw");
  let lv = await levels(a);
  assert.ok(lv.gv < 35 && lv.gq < 35, "wrong answers: " + JSON.stringify(lv));
  await a.close();

  a = await startFresh("GRE");
  await a.page.click("#startPl");
  await answer(a, true);
  await a.page.click("#skipS");                       // skip the rest of Verbal
  assert.match(await a.page.textContent(".rhead h2"), /Quantitative Reasoning/);
  assert.match(await a.page.innerText(".meter"), /6 of 13/);
  await runPlacement(a, "idk");
  lv = await ev(a, () => ({ v: ["tc", "se", "rc", "ra"].map(n => window.__t.S.m["gv." + n]), q: window.__t.skM("gq"), w: window.__t.nm("gw.es") }));
  assert.deepEqual(lv.v, [10, 10, 10, 10]);
  assert.ok(lv.q < 15 && lv.w < 35, JSON.stringify(lv));
  await clean(a);
  await a.close();
});

test("GRE: without Claude the placement essay is scored by the self-check list", async () => {
  const a = await startFresh("GRE");
  await a.page.click("#startPl");
  await a.page.click("#skipS"); await a.page.click("#skipS");
  assert.match(await a.page.textContent(".rhead h2"), /Analytical Writing/);
  await a.page.fill("#say", "too short");
  assert.ok(await a.page.isDisabled("#go"), "an essay needs at least 15 words");
  await ev(a, () => window.__answer(true));
  await a.page.waitForSelector(".selfc");
  assert.equal(await a.page.locator(".selfc").count(), 5);
  for (let i = 0; i < 3; i++) await a.page.locator(".selfc").nth(i).check();
  await a.page.click("#go");
  assert.match(await a.page.textContent(".fb .band"), /^3\.5/);         // 3 of 5 boxes = 3.5 / 6
  await a.page.click("#go");
  await a.page.waitForSelector("#toMap");
  assert.equal(await ev(a, () => window.__t.S.m["gw.es"]), Math.round(3.5 / 6 * 100));
  await clean(a);
  await a.close();
});

test("TOEFL: 4 Reading + 4 Listening + 3 Writing + 3 Speaking; perfect answers give high bands with CEFR levels", async () => {
  const a = await startFresh("TOEFL");
  assert.match(await mainText(a), /4 Reading, 4 Listening, 3 Writing and 3 Speaking/);
  await a.page.click("#startPl");
  const meters = await runPlacement(a, "good");
  assert.deepEqual(meters, Array.from({ length: 14 }, (_, i) => `Overall ${i} of 14`));
  const rows = await bandRows(a);
  assert.equal(rows.length, 4);
  rows.forEach(r => assert.ok(bandOf(r) >= 5, "high band expected: " + r));
  assert.equal(await ev(a, () => window.__t.S.route.TOEFL.length), 12);
  await clean(a);
  await a.close();
});

test("TOEFL: 'I don't know' everywhere gives low bands", async () => {
  const a = await startFresh("TOEFL");
  await a.page.click("#startPl");
  await runPlacement(a, "idk");
  (await bandRows(a)).forEach(r => assert.ok(bandOf(r) <= 2, "low band expected: " + r));
  await clean(a);
  await a.close();
});
