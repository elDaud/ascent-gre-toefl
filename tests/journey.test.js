// End to end: a new student's first visit, plus the Claude-powered and audio features that span every flow.
const test = require("node:test");
const assert = require("node:assert");
const { withApp, openApp, closeBrowser, placedState, ev, clean, mainText, answer, runPlacement } = require("./helpers/harness");
test.after(closeBrowser);
const sleep = ms => new Promise(r => setTimeout(r, ms));

test("a new TOEFL student goes from the exam picker through placement, the map, practice and a drill with no errors", async () => {
  const a = await openApp();
  assert.match(await a.page.textContent("h1"), /Which exam/);
  await a.page.click('.trk[data-t="TOEFL"]');
  await a.page.click("#startPl");
  await runPlacement(a, "good");
  await clean(a, "placement results");
  await a.page.click("#toMap");
  assert.match(await a.page.textContent("h1"), /TOEFL prep is \d+% of the way to your targets/);
  assert.equal(await a.page.locator("#route .stn, #mastered [data-go]").count(), 12, "every station is on the map or in the mastered list");
  await clean(a, "home");
  await a.page.click(".plan [data-go] >> nth=0");
  assert.equal(await ev(a, () => window.__t.view), "sess");
  await answer(a, true);
  if (await a.page.$("#quit")) await a.page.click("#quit");        // single-item sessions end on their own
  assert.match(await a.page.textContent(".res"), /Mastery [+-]\d+ points/);
  await a.page.click("#map");
  await a.page.click('[data-sim="tl"]');
  await clean(a, "drill");
  await a.page.click("#endS");
  await a.page.waitForSelector("#map");
  await a.page.click("#map");
  assert.match(await mainText(a), /Timed listening module/);   // in Recent practice
  await clean(a, "home after a drill");
  await a.close();
});

test("after an answer, Claude can explain it another way or say why the answer was wrong; without Claude the buttons are hidden", async () => {
  await withApp({ state: placedState("GRE", 50), claude: "full" }, async a => {
    await ev(a, () => { window.__nextGrade = { text: "Think of the blank as a contrast word." }; window.__t.startSession("gv.se"); });
    await ev(a, () => window.__answer(false));
    await a.page.click("#exWhy");
    await a.page.waitForSelector(".exp.tut");
    assert.match(await a.page.innerText("#exOut"), /contrast word/);
    const prompt = await ev(a, () => window.__grades.at(-1));
    assert.match(prompt, /The student answered:/); assert.match(prompt, /Correct answer:/);
    await a.page.click("#exAlt");
    await a.page.waitForFunction(() => document.querySelectorAll(".exp.tut").length === 2);
    await clean(a);
  });
  await withApp({ state: placedState("GRE", 50) }, async a => {
    await ev(a, () => { window.__t.startSession("gv.se"); window.__answer(false); });
    assert.ok(await a.page.isVisible("#fbk .exp"), "the written explanation is always shown");
    assert.equal(await a.page.locator("#exAlt, #exWhy").count(), 0);
  });
});

test("listening audio plays once in placement and timed drills, replays in practice, and the transcript stays hidden until checked", async () => {
  // placement: one play, transcript hidden
  let a = await openApp({ claude: "full" });
  await ev(a, () => { window.__t.S.track = "TOEFL"; window.__t.startPlacement(); });
  for (let i = 0; i < 4; i++) await a.page.click("#idk");            // past Reading
  assert.equal(await ev(a, () => window.__mounted.n.split(".")[0]), "tl");
  await a.page.click("#play"); await sleep(50);
  await ev(a, () => document.querySelector("#play").click()); await sleep(50);   // forced second click
  assert.equal(await ev(a, () => window.__spoken.length), 1);
  assert.ok(await a.page.$eval("#trxD", d => d.hidden));
  await a.close();
  // timed drill: one play
  a = await openApp({ claude: "full", state: placedState("TOEFL", 50) });
  await ev(a, () => window.__t.startSim("tl"));
  await a.page.click("#play"); await sleep(50);
  await ev(a, () => document.querySelector("#play").click()); await sleep(50);
  assert.equal(await ev(a, () => window.__spoken.length), 1);
  // practice: replay allowed, transcript revealed after Check
  await ev(a, () => window.__t.startSession("tl.at"));
  await a.page.click("#play"); await sleep(50); await a.page.click("#play"); await sleep(50);
  assert.equal(await ev(a, () => window.__spoken.length), 3);
  assert.ok(await a.page.$eval("#trxD", d => d.hidden));
  await ev(a, () => window.__answer(true));
  assert.equal(await a.page.$eval("#trxD", d => d.hidden), false);
  await clean(a);
  await a.close();
  // without audio the transcript is shown so the item can still be done
  await withApp({ state: placedState("TOEFL", 50) }, async a => {
    await ev(a, () => window.__t.startSession("tl.cr"));
    assert.equal(await a.page.$("#play"), null);
    assert.ok(await a.page.$eval(".trx", e => e.closest("details").open));
  });
});
