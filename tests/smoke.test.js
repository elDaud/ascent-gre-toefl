const test = require("node:test");
const assert = require("node:assert");
const { openApp, closeBrowser, placedState } = require("./helpers/harness");
test.after(closeBrowser);

test("fresh visit shows the track choice with no errors", async () => {
  const a = await openApp();
  assert.match(await a.page.textContent("h1"), /Which exam/);
  assert.equal(await a.page.locator(".trk").count(), 2);
  assert.deepEqual(a.errors, []);
  await a.close();
});

test("placed GRE state opens the home map", async () => {
  const a = await openApp({ state: placedState("GRE", 40) });
  assert.match(await a.page.textContent("h1"), /GRE prep is at Level/);
  assert.ok(await a.page.locator(".stn").count() >= 11);
  assert.deepEqual(a.errors, []);
  await a.close();
});
