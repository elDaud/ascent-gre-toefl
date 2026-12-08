// Question bank integrity: every fixed item is well formed and its answer key is right, every generated
// GRE Quant question is answered correctly, and practice and drill queues have the official shape.
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { openApp, closeBrowser, placedState, ev, clean, ROOT } = require("./helpers/harness");

global.window = global.window || {};
require(path.join(ROOT, "bank-ets.js"));
require(path.join(ROOT, "bank.js"));
const BANK = global.window.BANK, ETS = global.window.BANK_ETS;

const uniq = a => new Set(a).size === a.length;
const nWords = s => s.trim().split(/\s+/).length;
const groups = (n) => { const g = {}; BANK.I.filter(i => i.n === n).forEach(i => (g[i.s] = g[i.s] || []).push(i)); return g; };

// one shared page for in-page checks (generators, queues)
let shared = null;
const page = async () => (shared = shared || await openApp({ state: placedState("GRE", 50) })).page;
test.after(async () => { if (shared) await shared.close(); await closeBrowser(); });

test("every bank item is well formed: real station, known type, difficulty 1–3, unique id, passage and audio present", async () => {
  const p = await page();
  const stations = await p.evaluate(() => window.__t.SK.flatMap(s => s.nodes.map(n => s.id + "." + n[0])));
  const TYPES = ["mc", "ms", "se", "tc", "num", "wr", "cw", "bs", "rp", "iv"];
  assert.ok(BANK.I.length >= 300, "bank has " + BANK.I.length + " items");
  assert.ok(uniq(BANK.I.map(i => i.id)), "duplicate ids");
  // the ETS-format bank is merged in under its own id prefix
  assert.ok(ETS && ETS.I.length >= 150);
  const ids = new Set(BANK.I.map(i => i.id));
  assert.deepEqual(ETS.I.filter(i => !ids.has(i.id) || !i.id.startsWith("e.")).map(i => i.id), []);
  const bad = [];
  for (const i of BANK.I) {
    if (!stations.includes(i.n)) bad.push(`${i.id}: station ${i.n}`);
    if (!TYPES.includes(i.t)) bad.push(`${i.id}: type ${i.t}`);
    if (![1, 2, 3].includes(i.d)) bad.push(`${i.id}: d=${i.d}`);
    if (i.p != null && !BANK.P[i.p]) bad.push(`${i.id}: passage ${i.p} missing`);
    if (i.au != null && !(Array.isArray(i.au) && i.au.length && i.au.every(l => Array.isArray(l) && l.length === 2 && String(l[1]).trim()))) bad.push(`${i.id}: bad audio script`);
    if (i.n.startsWith("tl.") && !i.au) bad.push(`${i.id}: listening item without audio`);
  }
  assert.deepEqual(bad, []);
});

test("every answer key points at a real choice, and every objective item explains its answer", () => {
  const bad = [];
  const idx = (a, n) => Number.isInteger(a) && a >= 0 && a < n;
  for (const i of BANK.I) {
    if (["mc", "ms", "se", "tc", "num"].includes(i.t) && !i.x) bad.push(`${i.id}: no explanation`);
    if (["mc", "ms", "se"].includes(i.t) && !(Array.isArray(i.o) && uniq(i.o))) { bad.push(`${i.id}: options missing or repeated`); continue; }
    if (i.t === "mc" && !idx(i.a, i.o.length)) bad.push(`${i.id}: mc answer ${i.a}`);
    if (i.t === "se" && !(i.o.length === 6 && Array.isArray(i.a) && i.a.length === 2 && uniq(i.a) && i.a.every(x => idx(x, 6)))) bad.push(`${i.id}: Sentence Equivalence needs 6 choices and 2 answers`);
    if (i.t === "ms" && !(Array.isArray(i.a) && i.a.length >= 1 && i.a.length < i.o.length && uniq(i.a) && i.a.every(x => idx(x, i.o.length)))) bad.push(`${i.id}: ms answer ${i.a}`);
    if (i.t === "num" && !Number.isFinite(i.a)) bad.push(`${i.id}: numeric answer ${i.a}`);
    if (i.qc && !(i.o.length === 4 && idx(i.a, 4))) bad.push(`${i.id}: Quantitative Comparison needs 4 choices`);
    if (i.fiveChoice && i.o.length !== 5) bad.push(`${i.id}: five-choice item with ${i.o.length} options`);
    if (i.t === "tc") {
      const blanks = (i.q.match(/______/g) || []).length;
      if (!(Array.isArray(i.bl) && i.bl.length === blanks && i.a.length === blanks)) { bad.push(`${i.id}: ${blanks} blanks in text, ${i.bl && i.bl.length} columns`); continue; }
      i.bl.forEach((b, k) => {
        if (b.length !== (blanks === 1 ? 5 : 3) || !uniq(b)) bad.push(`${i.id}: blank ${k} needs ${blanks === 1 ? 5 : 3} distinct choices`);
        if (!idx(i.a[k], b.length)) bad.push(`${i.id}: blank ${k} answer ${i.a[k]}`);
      });
    }
  }
  assert.deepEqual(bad, []);
});

test("TOEFL and GRE task formats match the official tests", () => {
  const bad = [];
  // writing prompts: the right kind for each station, with a task and a time
  const KIND = { "gw.es": "gre", "tw.em": "email", "tw.ad": "disc" };
  BANK.I.filter(i => i.t === "wr").forEach(i => { if (KIND[i.n] !== i.kind || !i.task || !(i.min > 0)) bad.push(`${i.id}: writing prompt`); });
  // Listen and Repeat: sets of 7 sentences, each longer than the last; Take an Interview: sets of 4 questions
  for (const [s, a] of Object.entries(groups("ts.rp"))) {
    if (s === "undefined" || a.length !== 7) bad.push(`repeat set ${s}: ${a.length} sentences`);
    a.forEach((x, k) => { if (k && nWords(x.q) <= nWords(a[k - 1].q)) bad.push(`repeat set ${s}: ${x.id} is not longer than the sentence before`); });
  }
  for (const [s, a] of Object.entries(groups("ts.iv"))) if (s === "undefined" || a.length !== 4) bad.push(`interview set ${s}: ${a.length} questions`);
  // Complete the Words: one paragraph of 70–100 words
  BANK.I.filter(i => i.t === "cw").forEach(i => { if (nWords(i.q) < 70 || nWords(i.q) > 100) bad.push(`${i.id}: ${nWords(i.q)} words`); });
  assert.deepEqual(bad, []);
});

test("every Complete the Words item shows 10 whole-word blanks and gives full marks for the right words", async () => {
  const a = await openApp({ state: placedState("TOEFL", 50) });
  const ids = BANK.I.filter(i => i.n === "tr.cw").map(i => i.id);
  assert.ok(ids.length >= 10);
  for (const id of ids) {
    await ev(a, id => { __only("tr.cw", id); window.__t.startSession("tr.cw"); }, id);
    assert.equal(await a.page.locator(".cwi").count(), 10, id);
    // a blank never cuts into a contraction or hyphenated word ("do|n't", "well-|known")
    const split = await ev(a, () => [...document.querySelectorAll(".cwi")].map(x => (x.nextSibling && x.nextSibling.textContent || "")).filter(t => /^['’\-A-Za-z]/.test(t)));
    assert.deepEqual(split, [], id + " blank splits a word");
    await ev(a, () => window.__answer(true));
    assert.match(await a.page.innerText("#fbk"), /10 of 10 words correct/, id);
  }
  await clean(a);
  await a.close();
});

test("every Build a Sentence item: the bank's order scores 1, a scrambled order scores 0, names stay capitalized", async () => {
  const a = await openApp({ state: placedState("TOEFL", 50) });
  const items = BANK.I.filter(i => i.n === "tw.bs");
  assert.ok(items.length >= 20);
  for (const { id, q } of items) {
    for (const good of [true, false]) {
      await ev(a, id => { __only("tw.bs", id); window.__t.startSession("tw.bs"); }, id);
      await ev(a, g => window.__answer(g), good);
      await a.page.click("#go");
      assert.equal(await ev(a, () => window.__t.SE.sc[0]), good ? 1 : 0, q);
    }
  }
  // the word pool lowercases a sentence's first word, except names and days
  const shown = await ev(a, () => ["The meeting", "Mia asked", "Monday", "Professor Lee"].map(w => window.__t.bsShow(w, false, 0)));
  assert.deepEqual(shown, ["the meeting", "Mia asked", "Monday", "Professor Lee"]);
  await clean(a);
  await a.close();
});

// Runs in the page: generates N questions per Quant station and difficulty and recomputes each answer independently.
function generatorAudit(N) {
  const t = window.__t, fails = {};
  const strip = s => String(s).replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const num = s => +String(s).replace(/−/g, "-");
  const fail = (key, it) => { if (!fails[key]) fails[key] = { n: 0, sample: JSON.stringify({ q: strip(it.q || "").slice(0, 200), o: it.o, a: it.a }) }; fails[key].n++; };
  const near = (a, b) => Math.abs(a - b) <= 1e-6;
  const gcd = (a, b) => b ? gcd(b, a % b) : a;
  const pickIdx = (it, f) => it.o.map((o, i) => f(+o) ? i : -1).filter(i => i >= 0);
  function check(n, it) {
    const text = [it.q, it.x, ...(it.o || []), it.qc && it.qc.A, it.qc && it.qc.B].filter(v => v != null).map(strip).join(" | ");
    if (/NaN|undefined|Infinity|\+ −|− −|\b1x/.test(text)) fail(`${n}: junk in text`, it);
    if (/\d\.\d*?(0000\d|9999\d)/.test(text)) fail(`${n}: floating-point noise`, it);
    if (it.t === "mc" && !(Number.isInteger(it.a) && it.a >= 0 && it.a < it.o.length && new Set(it.o).size === it.o.length)) fail(`${n}: bad choices`, it);
    if (it.t === "ms" && !(it.a.length && it.a.length < it.o.length)) fail(`${n}: bad select-all answer`, it);
    if (!["num", "mc", "ms"].includes(it.t)) fail(`${n}: type ${it.t}`, it);
    const q = strip(it.q || ""), v = it.t === "num" ? it.a : it.fiveChoice ? num(it.o[it.a]) : null;
    const expect = (name, want) => { if (v == null || !near(v, want)) fail(`${n}: wrong answer (${name})`, it); };
    const expectSet = (name, want) => { if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (${name})`, it); };
    let m;
    if ((m = q.match(/^What is (\d+)% of (\d+)\?/))) expect("percent", m[1] * m[2] / 100);
    else if ((m = q.match(/least common multiple of (\d+) and (\d+)/))) expect("LCM", m[1] * m[2] / gcd(+m[1], +m[2]));
    else if ((m = q.match(/units digit of (\d+)\s*(\d+)/))) expect("units digit", Number(BigInt(m[1]) ** BigInt(m[2]) % 10n));
    else if ((m = q.match(/^If (\d+)x \+ (\d+) = (\d+), what/))) expect("linear", (m[3] - m[2]) / m[1]);
    else if ((m = q.match(/2x \+ 3y = (\d+) and 3x \+ 2y = (\d+)/))) expect("system", (+m[1] + +m[2]) / 5);
    else if ((m = q.match(/The equation x²(.*?) = 0 has two/))) {
      let b = 0, c = 0, k; const re = / ([+−]) (\d*)(x?)/g;
      while ((k = re.exec(m[1]))) { const val = (k[1] === "−" ? -1 : 1) * (k[2] === "" ? 1 : +k[2]); if (k[3]) b = val; else c = val; }
      if (b * b - 4 * c <= 0) fail(`${n}: quadratic without two roots`, it); else expect("difference of roots", Math.sqrt(b * b - 4 * c));
    }
    else if ((m = q.match(/rectangle is (\d+) cm long and (\d+) cm wide/))) expect("perimeter", 2 * (+m[1] + +m[2]));
    else if ((m = q.match(/legs of length (\d+) and (\d+)/))) expect("hypotenuse", Math.hypot(+m[1], +m[2]));
    else if ((m = q.match(/circumference of (\d+)π/))) expect("circle", (m[1] / 2) ** 2);
    else if ((m = q.match(/inscribed in a circle of radius (\d+)/))) expect("inscribed square", 2 * m[1] ** 2);
    else if ((m = q.match(/arithmetic mean of ([\d, ]+)\?/))) { const xs = m[1].split(",").map(Number); expect("mean", xs.reduce((a, b) => a + b, 0) / xs.length); }
    else if ((m = q.match(/median of ([\d, ]+)\?/))) { const xs = m[1].split(",").map(Number).sort((a, b) => a - b), L = xs.length; expect("median", L % 2 ? xs[(L - 1) / 2] : (xs[L / 2 - 1] + xs[L / 2]) / 2); }
    else if ((m = q.match(/average of (\d+) numbers is (\d+)\. When one number is removed, the average of the remaining (\d+) numbers is (\d+)/))) expect("removed number", m[1] * m[2] - m[3] * m[4]);
    else if ((m = q.match(/factors of (\d+)\?/))) expectSet("factors", pickIdx(it, o => m[1] % o === 0));
    else if ((m = q.match(/x is an integer and (\d+) < 2x − 1 < (\d+)/))) expectSet("inequality", pickIdx(it, x => +m[1] < 2 * x - 1 && 2 * x - 1 < +m[2]));
    else if ((m = q.match(/sides of a triangle have lengths (\d+) and (\d+)/))) expectSet("triangle", pickIdx(it, c => c > Math.abs(m[1] - m[2]) && c < +m[1] + +m[2]));
    else if ((m = q.match(/List L: ([\d, ]+)/))) { const xs = m[1].split(",").map(Number), mean = xs.reduce((a, b) => a + b, 0) / xs.length; expectSet("above mean", pickIdx(it, o => o > mean)); }
    else if (it.qc) {
      const pm = s => { const r = String(s).match(/^(\d+)% of (\d+)$/); return r ? r[1] * r[2] / 100 : null; };
      const A = pm(it.qc.A), B = pm(it.qc.B);
      if (A != null && B != null && it.a !== (A > B ? 0 : A < B ? 1 : 2)) fail(`${n}: wrong answer (comparison)`, it);
      if (it.o.length !== 4) fail(`${n}: comparison choices`, it);
    }
    else if (n === "di") {
      const rows = [...String(it.q).matchAll(/<tr><td>([A-Za-z]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(r => ({ n: r[1], y1: +r[2], y2: +r[3], clean: /^\d+$/.test(r[2]) && /^\d+$/.test(r[3]) }));
      if (rows.length !== 4 || rows.some(r => !r.clean)) return fail("di: table is not 4 rows of whole numbers", it);
      const pct = r => (r.y2 - r.y1) / r.y1 * 100;
      if ((m = q.match(/enrollment in ([A-Za-z]+) change from 2024 to 2025/))) expect("percent change", pct(rows.find(x => x.n === m[1])));
      else if (/greatest percent increase/.test(q)) {
        const best = Math.max(...rows.map(pct)), win = rows.filter(r => near(pct(r), best));
        if (win.length !== 1 || !(best > 0) || win[0].n !== it.o[it.a]) fail("di: greatest increase is tied, negative or wrong", it);
      }
      else if ((m = q.match(/In 2025, enrollment in ([A-Za-z]+) was approximately what percent/))) { const r = rows.find(x => x.n === m[1]); expect("share", Math.round(r.y2 / rows.reduce((s, x) => s + x.y2, 0) * 100)); }
      else fail("di: template not recognized by the test", it);
    }
    else fail(`${n}: template not recognized by the test`, it);
  }
  for (const n of ["ar", "al", "ge", "da", "qc", "di"]) for (let d = 1; d <= 3; d++) for (let i = 0; i < N; i++) {
    let it; try { it = t.genQ(n, d); check(n, it); } catch (e) { fail(`${n}: threw ${e.message}`, it || {}); }
  }
  return Object.entries(fails).map(([k, v]) => `${k} ×${v.n}: ${v.sample}`);
}

test("generated GRE Quant questions (1,000 per topic and difficulty) are correctly answered and cleanly written", async () => {
  const p = await page();
  assert.deepEqual(await p.evaluate(`(${generatorAudit})(1000)`), []);
});

test("numeric answers turned into multiple choice get 5 distinct, believable options including the answer", async () => {
  const bad = await (await page()).evaluate(() => {
    const out = [];
    for (const a of [0, 1, 2, 5, 12, 100, 0.5, 2.5, 12.5, 0.25, 3.75, -7]) for (let r = 0; r < 40; r++) {
      const it = window.__t.toMC({ t: "num", q: "?", a }), o = it.o.map(Number);
      if (it.o.length !== 5 || new Set(it.o).size !== 5 || o[it.a] !== a || o.some(v => !Number.isFinite(v) || (v < 0 && a >= 0))) { out.push(`a=${a}: ${it.o}`); break; }
      // a half-number answer (a median like 12.5) must not be the only half number among quarter values
      if (Number.isInteger(a * 2) && o.some(v => !Number.isInteger(v * 2))) { out.push(`a=${a}: odd distractors ${it.o}`); break; }
    }
    return out;
  });
  assert.deepEqual(bad, []);
});

test("practice and drill queues have the planned length, and speaking drills keep whole sets in order", async () => {
  const p = await page();
  const bad = await p.evaluate(() => {
    const t = window.__t, out = [];
    for (const [sid, cfg] of Object.entries(t.SIM)) for (const [k, n] of cfg.plan) for (let r = 0; r < 30; r++) for (let d = 1; d <= 3; d++) {
      const c = t.queueFor(k, n, d).length; if (c !== n) { out.push(`drill ${sid} ${k}: planned ${n}, got ${c}`); r = 99; break; }
    }
    t.SK.forEach(s => s.nodes.forEach(([n]) => { const k = s.id + "." + n; for (let d = 1; d <= 3; d++) for (let r = 0; r < 20; r++) {
      const c = t.queueFor(k, t.SESSN[n], d).length; if (c < 1 || c > t.SESSN[n]) { out.push(`practice ${k} d${d}: ${c} items, planned ${t.SESSN[n]}`); return; }
    } }));
    return out;
  });
  assert.deepEqual(bad, []);
  // the Verbal drill has the 12 questions its card promises; the Speaking drill is one repeat set, then one interview set
  const r = await p.evaluate(() => { const t = window.__t; t.startSim("gv"); const gv = t.SM.q.length; t.startSim("ts"); const q = t.SM.q.map(x => ({ k: x.k, s: x.it.s, id: x.it.id })); t.route("home"); return { gv, note: t.SIM.gv.note, q }; });
  assert.equal(r.gv, 12); assert.match(r.note, /^12 questions/);
  assert.deepEqual(r.q.map(x => x.k), [...Array(7).fill("ts.rp"), ...Array(4).fill("ts.iv")]);
  assert.deepEqual(r.q.slice(0, 7).map(x => x.id), BANK.I.filter(i => i.s === r.q[0].s).map(i => i.id));
  assert.deepEqual(r.q.slice(7).map(x => x.id), BANK.I.filter(i => i.s === r.q[7].s).map(i => i.id));
});
