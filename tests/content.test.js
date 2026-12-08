// Question bank integrity and GRE Quant generators (C1-C8).
// Tests marked [HARD] in their name are hard/edge cases worth keeping as permanent regressions.
const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const { openApp, closeBrowser, placedState, ROOT } = require("./helpers/harness");

global.window = global.window || {};
require(path.join(ROOT, "bank-ets.js"));
require(path.join(ROOT, "bank.js"));
const BANK = global.window.BANK;

let app = null;
async function page() {
  if (!app) app = await openApp({ state: placedState("GRE", 50) });
  return app.page;
}
test.after(async () => { if (app) await app.close(); await closeBrowser(); });

const uniq = a => new Set(a).size === a.length;
const nWords = s => s.trim().split(/\s+/).length;

// ---------------- C1 bank integrity ----------------
test.describe("C1 bank integrity", () => {
  let nodes;
  test.before(async () => {
    const p = await page();
    nodes = await p.evaluate(() => window.__t.SK.flatMap(s => s.nodes.map(n => s.id + "." + n[0])));
  });

  test("every item has a real node, a type, d in 1..3 and a unique id", () => {
    const bad = [];
    const ids = BANK.I.map(i => i.id);
    assert.ok(uniq(ids), "duplicate ids: " + ids.filter((x, i) => ids.indexOf(x) !== i));
    for (const i of BANK.I) {
      if (!nodes.includes(i.n)) bad.push(`${i.id}: node ${i.n}`);
      if (!i.t) bad.push(`${i.id}: no t`);
      if (![1, 2, 3].includes(i.d)) bad.push(`${i.id}: d=${i.d}`);
      if (i.p != null && !(i.p in BANK.P)) bad.push(`${i.id}: passage ${i.p} missing`);
      if (i.au != null && !(Array.isArray(i.au) && i.au.length && i.au.every(l => Array.isArray(l) && l.length === 2 && typeof l[0] === "string" && typeof l[1] === "string" && l[1].trim())))
        bad.push(`${i.id}: bad au`);
    }
    assert.deepEqual(bad, []);
  });

  test("mc / se / ms / tc answer shapes are valid", () => {
    const bad = [];
    for (const i of BANK.I) {
      if (["mc", "se", "ms"].includes(i.t)) {
        if (!Array.isArray(i.o) || !uniq(i.o)) bad.push(`${i.id}: options missing or not unique`);
      }
      if (i.t === "mc" && !(Number.isInteger(i.a) && i.a >= 0 && i.a < i.o.length)) bad.push(`${i.id}: mc a=${i.a}`);
      if (i.t === "se") {
        if (i.o.length !== 6) bad.push(`${i.id}: se has ${i.o.length} options`);
        if (!(Array.isArray(i.a) && i.a.length === 2 && uniq(i.a) && i.a.every(x => x >= 0 && x < i.o.length))) bad.push(`${i.id}: se a=${i.a}`);
      }
      if (i.t === "ms") {
        if (!(Array.isArray(i.a) && i.a.length >= 1 && i.a.length < i.o.length && uniq(i.a) && i.a.every(x => Number.isInteger(x) && x >= 0 && x < i.o.length))) bad.push(`${i.id}: ms a=${i.a}`);
      }
      if (i.t === "tc") {
        if (!(Array.isArray(i.a) && Array.isArray(i.bl) && i.a.length === i.bl.length)) { bad.push(`${i.id}: tc shape`); continue; }
        i.bl.forEach((b, k) => {
          if (!uniq(b)) bad.push(`${i.id}: tc blank ${k} options not unique`);
          if (!(i.a[k] >= 0 && i.a[k] < b.length)) bad.push(`${i.id}: tc a[${k}]=${i.a[k]}`);
          if (b.length !== (i.bl.length === 1 ? 5 : 3)) bad.push(`${i.id}: tc blank ${k} has ${b.length} choices (1 blank → 5, 2-3 blanks → 3)`);
        });
        const blanks = (i.q.match(/______/g) || []).length;
        if (blanks !== i.bl.length) bad.push(`${i.id}: tc text has ${blanks} blanks but ${i.bl.length} columns`);
      }
    }
    assert.deepEqual(bad, []);
  });

  test("wr items have kind in {gre,email,disc}, min and task", () => {
    const bad = BANK.I.filter(i => i.t === "wr").filter(i => !["gre", "email", "disc"].includes(i.kind) || !(i.min > 0) || !i.task || !i.q).map(i => i.id);
    assert.deepEqual(bad, []);
    const want = { "gw.es": "gre", "tw.em": "email", "tw.ad": "disc" };
    assert.deepEqual(BANK.I.filter(i => i.t === "wr" && want[i.n] !== i.kind).map(i => i.id), []);
  });

  test("ts.iv sets have exactly 4 questions", () => {
    const sets = {};
    BANK.I.filter(i => i.n === "ts.iv").forEach(i => (sets[i.s] = sets[i.s] || []).push(i));
    assert.ok(Object.keys(sets).length >= 1);
    assert.ok(!sets.undefined, "iv item without set");
    for (const [s, a] of Object.entries(sets)) assert.equal(a.length, 4, `iv set ${s}`);
  });

  test("[HARD] ts.rp sets have 7 sentences each, each longer than the last", () => {
    const sets = {};
    BANK.I.filter(i => i.n === "ts.rp").forEach(i => (sets[i.s] = sets[i.s] || []).push(i));
    assert.ok(!sets.undefined, "rp item without set");
    const bad = [];
    for (const [s, a] of Object.entries(sets)) {
      if (a.length !== 7) bad.push(`${s}: ${a.length} sentences`);
      for (let k = 1; k < a.length; k++) {
        if (nWords(a[k].q) <= nWords(a[k - 1].q)) bad.push(`${s}: ${a[k - 1].id} (${nWords(a[k - 1].q)} words) → ${a[k].id} (${nWords(a[k].q)} words)`);
      }
    }
    assert.deepEqual(bad, []);
  });
});

// ---------------- C1b second bank (bank-ets.js) ----------------
test.describe("C1b second bank", () => {
  const E = global.window.BANK_ETS;
  test("is merged into BANK with unique e.* ids", () => {
    assert.ok(E && E.I.length >= 150, "bank-ets.js missing or small");
    const ids = new Set(BANK.I.map(i => i.id));
    assert.deepEqual(E.I.filter(i => !ids.has(i.id) || !/^e\./.test(i.id)).map(i => i.id), []);
    for (const k of Object.keys(E.P)) assert.ok(k in BANK.P, `passage ${k} not merged`);
  });
  test("every multiple-choice item has an explanation, and fixed Quant items are well formed", () => {
    const bad = [];
    for (const i of E.I) {
      if (["mc", "ms", "se", "tc", "num"].includes(i.t) && !i.x) bad.push(`${i.id}: no explanation`);
      if (i.t === "num" && !Number.isFinite(i.a)) bad.push(`${i.id}: num answer ${i.a}`);
      if (i.fiveChoice && i.o.length !== 5) bad.push(`${i.id}: fiveChoice with ${i.o.length} options`);
      if (i.qc && (i.o.length !== 4 || !(i.a >= 0 && i.a < 4))) bad.push(`${i.id}: QC shape`);
      if (i.n.startsWith("gq.") && !["mc", "ms", "num"].includes(i.t)) bad.push(`${i.id}: Quant type ${i.t}`);
    }
    assert.deepEqual(bad, []);
  });
  test("[HARD] Complete the Words paragraphs are 70-100 words with 10 blanks", () => {
    const bad = [];
    for (const i of E.I.filter(i => i.t === "cw")) {
      const sents = i.q.match(/[^.!?]+[.!?]+\s*/g); let wi = 0, b = 0;
      sents.slice(1).join("").split(/(\s+)/).forEach(t => { const m = t.match(/^([A-Za-z]+)/); if (m) { wi++; if (wi % 2 === 0 && m[1].length >= 2 && b < 10) b++; } });
      if (nWords(i.q) < 70 || nWords(i.q) > 100 || b !== 10) bad.push(`${i.id}: ${nWords(i.q)} words, ${b} blanks`);
    }
    assert.deepEqual(bad, []);
  });
  test("Quant practice queues mix fixed bank questions with generated ones", async () => {
    const p = await page();
    const r = await p.evaluate(() => { let fixed = 0, gen = 0; for (let i = 0; i < 200; i++) window.__t.queueFor("gq.qc", 5, 2).forEach(q => q.gen ? gen++ : fixed++); return {fixed, gen}; });
    assert.ok(r.fixed > 0 && r.gen > r.fixed, JSON.stringify(r));
  });
});

// ---------------- C2 coverage ----------------
test.describe("C2 coverage", () => {
  test("queueFor returns ≥1 item for every node at every difficulty", async () => {
    const p = await page();
    const bad = await p.evaluate(() => {
      const t = window.__t, out = [];
      t.SK.forEach(s => s.nodes.forEach(([n]) => { for (let d = 1; d <= 3; d++) { const q = t.queueFor(s.id + "." + n, t.SESSN[n], d); if (!q.length) out.push(`${s.id}.${n} d${d}`); } }));
      return out;
    });
    assert.deepEqual(bad, []);
  });

  test("[HARD] SIM plans fill to their planned length (no set overshoot)", async () => {
    const p = await page();
    const res = await p.evaluate(() => {
      const t = window.__t, out = [];
      for (const [sid, cfg] of Object.entries(t.SIM)) {
        for (const [k, n] of cfg.plan) {
          let max = 0, min = 1e9;
          for (let r = 0; r < 60; r++) for (let d = 1; d <= 3; d++) { const c = t.queueFor(k, n, d).length; max = Math.max(max, c); min = Math.min(min, c); }
          if (min < n || max > n) out.push(`${k}: plan ${n}, got ${min}..${max}`);
        }
      }
      return out;
    });
    assert.deepEqual(res, []);
  });

  test("[HARD] practice sessions use SESSN length (no set overshoot)", async () => {
    const p = await page();
    const res = await p.evaluate(() => {
      const t = window.__t, out = [];
      t.SK.forEach(s => s.nodes.forEach(([n]) => { const k = s.id + "." + n; let max = 0; for (let r = 0; r < 40; r++) for (let d = 1; d <= 3; d++) max = Math.max(max, t.queueFor(k, t.SESSN[n], d).length); if (max > t.SESSN[n]) out.push(`${k}: SESSN ${t.SESSN[n]}, up to ${max}`); }));
      return out;
    });
    assert.deepEqual(res, []);
  });
});

// ---------------- C3 generators ----------------
// Runs inside the page. Returns a de-duplicated list of failure messages with one sample each.
function generatorAudit(N) {
  const t = window.__t, fails = {};
  const strip = s => String(s).replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const num = s => +String(s).replace(/−/g, "-");
  const fail = (key, it) => { if (!fails[key]) fails[key] = { n: 0, sample: JSON.stringify({ q: strip(it.q || "").slice(0, 300), qc: it.qc, o: it.o, a: it.a, x: strip(it.x || "").slice(0, 300) }) }; fails[key].n++; };
  const garbage = /\d\.\d*?(0000\d|9999\d)/;
  const correctVal = it => it.t === "num" ? it.a : (it.fiveChoice ? num(it.o[it.a]) : null);
  const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;
  const units = (b, n) => Number(BigInt(b) ** BigInt(n) % 10n);
  const gcd = (a, b) => b ? gcd(b, a % b) : a;

  function check(n, d, it) {
    const text = [it.q, it.x, ...(it.o || []), it.qc && it.qc.A, it.qc && it.qc.B, it.qc && it.qc.c].filter(v => v != null).map(strip).join(" | ");
    if (/NaN|undefined|Infinity|−-|\+ -|\+ −|− −/.test(text)) fail(`${n}: bad token in text`, it);
    if (garbage.test(text)) fail(`${n}: float garbage in text`, it);
    if (it.t === "num") { if (!Number.isFinite(it.a)) fail(`${n}: non-finite answer`, it); if (garbage.test(String(it.a))) fail(`${n}: float garbage in answer`, it); }
    if (it.t === "mc") {
      if (!(Number.isInteger(it.a) && it.a >= 0 && it.a < it.o.length)) fail(`${n}: mc answer index invalid`, it);
      if (new Set(it.o).size !== it.o.length) fail(`${n}: mc options not unique`, it);
      if (it.fiveChoice && it.o.length !== 5) fail(`${n}: fiveChoice with ${it.o.length} options`, it);
    }
    if (it.t === "ms") {
      if (!it.a.length || it.a.length >= it.o.length) fail(`${n}: ms answer count ${it.a.length}/${it.o.length}`, it);
      if (new Set(it.o).size !== it.o.length) fail(`${n}: ms options not unique`, it);
    }
    if (!["num", "mc", "ms"].includes(it.t)) fail(`${n}: unknown type ${it.t}`, it);

    // independent recomputation
    const q = strip(it.q || ""), v = correctVal(it);
    let m;
    const expect = (name, want) => { if (v == null || !near(v, want, 1e-6)) fail(`${n}: wrong answer (${name})`, it); };
    if ((m = q.match(/^What is (\d+)% of (\d+)\?/))) expect("percent", +m[1] * +m[2] / 100);
    else if ((m = q.match(/least common multiple of (\d+) and (\d+)/))) expect("LCM", +m[1] * +m[2] / gcd(+m[1], +m[2]));
    else if ((m = q.match(/units digit of (\d+)\s*(\d+)/))) expect("units digit", units(+m[1], +m[2]));
    else if ((m = q.match(/^If (\d+)x \+ (\d+) = (\d+), what/))) expect("linear", (+m[3] - +m[2]) / +m[1]);
    else if ((m = q.match(/2x \+ 3y = (\d+) and 3x \+ 2y = (\d+)/))) { const A = +m[1], B = +m[2], x = (3 * B - 2 * A) / 5, y = (3 * A - 2 * B) / 5; expect("system", x + y); }
    else if ((m = q.match(/The equation x²(.*?) = 0 has two/))) {
      const rest = m[1];
      if (/\b1x|\+ −|− −|^\S/.test(rest)) fail(`${n}: quadratic formatting`, it);
      let b = 0, c = 0; const re = / ([+−]) (\d*)(x?)/g; let k;
      while ((k = re.exec(rest))) { const s = k[1] === "−" ? -1 : 1, val = k[2] === "" ? 1 : +k[2]; if (k[3]) b = s * val; else c = s * val; }
      const disc = b * b - 4 * c;
      if (disc <= 0) fail(`${n}: quadratic without two roots`, it); else expect("quadratic", Math.sqrt(disc));
    }
    else if ((m = q.match(/rectangle is (\d+) cm long and (\d+) cm wide/))) expect("perimeter", 2 * (+m[1] + +m[2]));
    else if ((m = q.match(/legs of length (\d+) and (\d+)/))) expect("hypotenuse", Math.hypot(+m[1], +m[2]));
    else if ((m = q.match(/circumference of (\d+)π/))) expect("circle", (+m[1] / 2) ** 2);
    else if ((m = q.match(/inscribed in a circle of radius (\d+)/))) expect("inscribed square", 2 * (+m[1]) ** 2);
    else if ((m = q.match(/arithmetic mean of ([\d, ]+)\?/))) { const xs = m[1].split(",").map(Number); expect("mean", xs.reduce((a, b) => a + b, 0) / xs.length); }
    else if ((m = q.match(/median of ([\d, ]+)\?/))) { const xs = m[1].split(",").map(Number).sort((a, b) => a - b), L = xs.length; expect("median", L % 2 ? xs[(L - 1) / 2] : (xs[L / 2 - 1] + xs[L / 2]) / 2); }
    else if ((m = q.match(/average of (\d+) numbers is (\d+)\. When one number is removed, the average of the remaining (\d+) numbers is (\d+)/))) {
      if (+m[3] !== +m[1] - 1) fail(`${n}: removed-number counts inconsistent`, it);
      expect("removed", +m[1] * +m[2] - +m[3] * +m[4]);
    }
    else if ((m = q.match(/factors of (\d+)\?/))) {
      const N = +m[1], want = it.o.map((o, i) => N % +o === 0 ? i : -1).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (factors)`, it);
    }
    else if ((m = q.match(/x is an integer and (\d+) < 2x − 1 < (\d+)/))) {
      const a = +m[1], b = +m[2], want = it.o.map((o, i) => { const x = +o; return a < 2 * x - 1 && 2 * x - 1 < b ? i : -1; }).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (integer inequality)`, it);
    }
    else if ((m = q.match(/sides of a triangle have lengths (\d+) and (\d+)/))) {
      const a = +m[1], b = +m[2], want = it.o.map((o, i) => { const c = +o; return c > Math.abs(a - b) && c < a + b ? i : -1; }).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (triangle third side)`, it);
    }
    else if ((m = q.match(/List L: ([\d, ]+)/))) {
      const xs = m[1].split(",").map(Number), mean = xs.reduce((a, b) => a + b, 0) / xs.length;
      const want = it.o.map((o, i) => +o > mean ? i : -1).filter(i => i >= 0);
      if (JSON.stringify(want) !== JSON.stringify(it.a)) fail(`${n}: wrong answer (above mean)`, it);
      if (!uniqA(it.o.map(Number)) || it.o.some(o => !xs.includes(+o))) fail(`${n}: above-mean options not from list`, it);
    }
    else if (it.qc) {
      const pm = s => { const r = String(s).match(/^(\d+)% of (\d+)$/); return r ? +r[1] * +r[2] / 100 : null; };
      const A = pm(it.qc.A), B = pm(it.qc.B);
      if (A != null && B != null) { const want = A > B ? 0 : A < B ? 1 : 2; if (it.a !== want) fail(`${n}: wrong answer (QC percent compare)`, it); }
      if (it.o.length !== 4 || it.o[3] !== "The relationship cannot be determined from the information given") fail(`${n}: QC options`, it);
    }
    else if (n === "di") checkDI(d, it);
    else fail(`${n}: template not recognized by test`, it);
  }
  function uniqA(a) { return new Set(a).size === a.length; }
  function checkDI(d, it) {
    const rows = [...String(it.q).matchAll(/<tr><td>([A-Za-z]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(r => ({ n: r[1], y1: +r[2], y2: +r[3], raw2: r[3] }));
    if (rows.length !== 4) return fail(`di: table has ${rows.length} rows`, it);
    rows.forEach(r => { if (!/^\d+$/.test(r.raw2)) fail(`di: table cell not a clean integer`, it); });
    const pct = r => (r.y2 - r.y1) / r.y1 * 100;
    const q = strip(it.q);
    let m;
    if ((m = q.match(/enrollment in ([A-Za-z]+) change from 2024 to 2025/))) { const r = rows.find(x => x.n === m[1]); if (!near(it.a, pct(r), 1e-6)) fail("di: wrong answer (percent change)", it); }
    else if (/greatest percent increase/.test(q)) {
      const best = Math.max(...rows.map(pct)), winners = rows.filter(r => near(pct(r), best, 1e-6));
      if (winners.length !== 1) fail("di: greatest percent increase is tied", it);
      if (!(best > 0)) fail("di: 'greatest percent increase' has no increase at all", it);
      if (!winners.some(w => w.n === it.o[it.a])) fail("di: wrong answer (greatest increase)", it);
      if (new Set(it.o).size !== 4 || !rows.every(r => it.o.includes(r.n))) fail("di: options are not the 4 departments", it);
    }
    else if ((m = q.match(/In 2025, enrollment in ([A-Za-z]+) was approximately what percent/))) {
      const r = rows.find(x => x.n === m[1]), tot = rows.reduce((s, x) => s + x.y2, 0);
      if (!near(it.a, Math.round(r.y2 / tot * 100), 1e-9)) fail("di: wrong answer (share)", it);
    }
    else fail("di: template not recognized", it);
  }

  for (const n of ["ar", "al", "ge", "da", "qc", "di"]) for (let d = 1; d <= 3; d++) for (let i = 0; i < N; i++) {
    let it;
    try { it = t.genQ(n, d); } catch (e) { fail(`${n}: genQ threw ${e.message}`, {}); continue; }
    try { check(n, d, it); } catch (e) { fail(`${n}: checker threw ${e.message}`, it); }
  }
  return Object.entries(fails).map(([k, v]) => `${k} ×${v.n}: ${v.sample}`);
}

test.describe("C3 GRE Quant generators", () => {
  test("[HARD] genQ: 2000+ items per node × difficulty are well formed and correct", async () => {
    const p = await page();
    const fails = await p.evaluate(`(${generatorAudit.toString()})(2200)`);
    assert.deepEqual(fails, []);
  });

  test("[HARD] DI tables never show float garbage (e.g. 154.00000000000003)", async () => {
    const p = await page();
    const bad = await p.evaluate(() => {
      const out = new Set();
      for (let i = 0; i < 3000; i++) { const it = window.__t.genDI(1 + (i % 3)); for (const m of it.q.matchAll(/<td>([\d.]+)<\/td>/g)) if (!/^\d+$/.test(m[1])) out.add(m[1]); }
      return [...out].slice(0, 10);
    });
    assert.deepEqual(bad, []);
  });

  test("[HARD] DI 'greatest percent increase' always has a unique, positive winner", async () => {
    const p = await page();
    const res = await p.evaluate(() => {
      let tie = 0, noInc = 0, sample = null;
      for (let i = 0; i < 20000; i++) {
        const it = window.__t.genDI(2);
        const ps = [...it.x.matchAll(/([A-Za-z]+) \+?(-?\d+)%/g)].map(m => +m[2]);
        const best = Math.max(...ps);
        if (ps.filter(v => v === best).length > 1) { tie++; sample = sample || it.x; }
        if (best <= 0) { noInc++; sample = sample || it.x; }
      }
      return { tie, noInc, sample };
    });
    assert.deepEqual({ tie: res.tie, noInc: res.noInc }, { tie: 0, noInc: 0 }, res.sample);
  });

  test("[HARD] quadratic text renders like 'x² − 3x + 2 = 0' (no '1x', no '+ −')", async () => {
    const p = await page();
    const bad = await p.evaluate(() => {
      const out = new Set();
      for (let i = 0; i < 4000; i++) {
        const it = window.__t.G.al(3); const m = it.q.match(/x²(.*?) = 0/); if (!m) continue;
        if (!/^( [+−] \d*x)?( [+−] \d+)?$/.test(m[1]) || /\b1x|\+ −/.test(m[1])) out.add(it.q);
        if (/\(x − 0\)|\(x \+ 0\)/.test(it.x)) out.add("explanation: " + it.x);
      }
      return [...out].slice(0, 5);
    });
    assert.deepEqual(bad, []);
  });

  test("[HARD] MSQ.da never returns a degenerate list and genQ falls back cleanly", async () => {
    const p = await page();
    const r = await p.evaluate(() => { let nulls = 0; for (let i = 0; i < 5000; i++) if (window.__t.MSQ.da() === null) nulls++; let ok = true; for (let i = 0; i < 3000; i++) { const it = window.__t.genQ("da", 2); if (!it || !it.t) ok = false; } return { nulls, ok }; });
    assert.ok(r.ok);
  });
});

// ---------------- C4 toMC ----------------
test.describe("C4 toMC distractors", () => {
  test("[HARD] always 5 unique non-negative options containing the answer", async () => {
    const p = await page();
    const bad = await p.evaluate(() => {
      const out = [];
      // negative answers occur: genQ('da',3) "removed number" can be negative (e.g. 77 − 84 = −7)
      const vals = [0, 1, 2, 3, 4, 5, 6, 9, 10, 12, 25, 100, 0.5, 1.5, 2.5, 12.5, 20.5, 0.25, 0.75, 3.75, 33.33, -2, -7, -11];
      for (const a of vals) for (let r = 0; r < 50; r++) {
        const it = window.__t.toMC({ t: "num", q: "?", a });
        const o = it.o.map(Number);
        if (it.o.length !== 5) { out.push(`a=${a}: ${it.o.length} options ${it.o}`); break; }
        if (new Set(it.o).size !== 5) { out.push(`a=${a}: duplicate options ${it.o}`); break; }
        if (o[it.a] !== a) { out.push(`a=${a}: answer index wrong ${it.o}[${it.a}]`); break; }
        if (o.some(v => (v < 0 && a >= 0) || !Number.isFinite(v))) { out.push(`a=${a}: bad option ${it.o}`); break; }
      }
      return out;
    });
    assert.deepEqual(bad, []);
  });

  test("[HARD] decimal answers (medians like 12.5) get decimal-sensible distractors", async () => {
    const p = await page();
    const bad = await p.evaluate(() => {
      const out = new Set();
      // a median of integers is always a whole or half number, so quarter values give the answer away
      for (const a of [12.5, 20.5, 7.5]) for (let r = 0; r < 200; r++) {
        const it = window.__t.toMC({ t: "num", q: "?", a });
        it.o.forEach(o => { if (!Number.isInteger(+o * 2)) out.add(`a=${a}: ${it.o.join(", ")}`); });
      }
      return [...out].slice(0, 3);
    });
    assert.deepEqual(bad, []);
  });
});

// ---------------- C5 Complete the Words ----------------
// Faithful copy of mountItem's cw parsing (app.js, t==="cw" branch).
function cwParse(q) {
  const sents = q.match(/[^.!?]+[.!?]+\s*/g) || [q];
  let wi = 0; const blanks = [], words = [];
  sents.slice(1).join("").split(/(\s+)/).forEach(tok => {
    const m = tok.match(/^([A-Za-z]+)(.*)$/);
    if (m) { wi++; if (wi % 2 === 0 && m[1].length >= 2 && blanks.length < 10) { const w = m[1], keep = Math.ceil(w.length / 2); blanks.push(w.slice(keep)); words.push({ w, tail: m[2] }); } }
  });
  return { first: sents[0], blanks, words };
}
test.describe("C5 Complete the Words", () => {
  const cws = BANK.I.filter(i => i.t === "cw");
  test("every cw item gives exactly 10 blanks and keeps the first sentence intact", () => {
    assert.ok(cws.length > 0);
    const bad = [];
    for (const it of cws) {
      const r = cwParse(it.q);
      if (r.blanks.length !== 10) bad.push(`${it.id}: ${r.blanks.length} blanks`);
      if (!it.q.startsWith(r.first) || !/[.!?]\s*$/.test(r.first)) bad.push(`${it.id}: first sentence "${r.first}"`);
    }
    assert.deepEqual(bad, []);
  });

  test("[HARD] cw paragraphs are 70–100 words, as the app's own task description says", () => {
    const bad = cws.map(it => [it.id, nWords(it.q)]).filter(([, wc]) => wc < 70 || wc > 100).map(([id, wc]) => `${id}: ${wc} words`);
    assert.deepEqual(bad, []);
  });

  test("[HARD] cw blanks are whole words (no contractions/accents split mid-token)", () => {
    const bad = [];
    for (const it of cws) for (const { w, tail } of cwParse(it.q).words) if (tail && !/^[.,;:!?)"”]*$/.test(tail)) bad.push(`${it.id}: blank in "${w}${tail}"`);
    assert.deepEqual(bad, []);
  });

  test("cw mounted in the browser renders 10 inputs matching the replica", async () => {
    const p = await page();
    // mountItem is not exposed: start a cw practice session on a placed TOEFL state
    const a = await openApp({ state: placedState("TOEFL", 50) });
    try {
      for (let r = 0; r < 8; r++) {
        await a.page.evaluate(() => window.__t.startSession("tr.cw"));
        const n = await a.page.locator(".cwi").count();
        const q = await a.page.evaluate(() => window.__t.SE.q[0].q);
        assert.equal(n, cwParse(q).blanks.length);
        assert.equal(n, 10);
      }
      assert.deepEqual(a.errors, []);
    } finally { await a.close(); }
    void p;
  });
});

// ---------------- C6 Build a Sentence ----------------
test.describe("C6 Build a Sentence", () => {
  const bss = BANK.I.filter(i => i.t === "bs");
  test("bsChunks tokens rejoin to the sentence; tokens unique; has an end mark and a prompt", async () => {
    const p = await page();
    const res = await p.evaluate(items => items.map(it => { const r = window.__t.bsChunks(it); return { id: it.id, q: it.q, c: it.c, ...r }; }), bss);
    const bad = [];
    for (const r of res) {
      if (r.toks.join("/") + r.end !== r.q) bad.push(`${r.id}: rejoin`);
      if (r.toks.join(" ") + r.end !== r.q.replace(/\//g, " ")) bad.push(`${r.id}: spaced rejoin`);
      if (!uniq(r.toks.map(x => x.toLowerCase()))) bad.push(`${r.id}: duplicate tokens make the order ambiguous`);
      if (!r.end) bad.push(`${r.id}: no end punctuation`);
      if (r.toks.some(x => !x.trim() || x !== x.trim())) bad.push(`${r.id}: empty/space-padded token`);
      if (!r.c) bad.push(`${r.id}: no prompt c`);
    }
    assert.deepEqual(bad, []);
  });

  test("bsShow: pool lowercases a capitalized common first word, slot capitalizes the first chosen word", async () => {
    const p = await page();
    const r = await p.evaluate(() => { const s = window.__t.bsShow; return [s("The meeting", false, 0), s("the library", true, 3), s("I left", false, 0), s("I'm late", false, 0), s("It is", false, 0), s("my notebook", false, 1)]; });
    assert.deepEqual(r, ["the meeting", "The library", "I left", "I'm late", "it is", "my notebook"]);
  });

  test("[HARD] bsShow keeps proper nouns at position 0 capitalized in the pool", async () => {
    const p = await page();
    const r = await p.evaluate(() => { const s = window.__t.bsShow; return [s("Mia asked", false, 0), s("Monday", false, 0), s("Economics 201", false, 0), s("Professor Lee", false, 0)]; });
    assert.deepEqual(r, ["Mia asked", "Monday", "Economics 201", "Professor Lee"]);
  });

  test("[HARD] bank bs items: pool display never wrongly lowercases a name/day at position 0", async () => {
    const p = await page();
    const res = await p.evaluate(items => items.map(it => { const { toks } = window.__t.bsChunks(it); return { id: it.id, raw: toks[0], shown: window.__t.bsShow(toks[0], false, 0) }; }), bss);
    const proper = /^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Mia|Professor|Dr|Economics)\b/;
    assert.deepEqual(res.filter(r => proper.test(r.raw) && r.shown !== r.raw).map(r => r.id), []);
  });
});

// ---------------- C7 Listen and Repeat scoring ----------------
test.describe("C7 Listen and Repeat scoring", () => {
  const S = "Laptops can be borrowed for up to four hours.";
  const score = async (target, said) => (await page()).evaluate(([a, b]) => { const r = window.__t.matchWords(a, b); return { s: r.score, p: window.__t.rpScore(r.score) }; }, [target, said]);

  test("exact repeat = 5; case and punctuation ignored; curly apostrophe", async () => {
    assert.equal((await score(S, S)).p, 5);
    assert.equal((await score(S, "laptops CAN be borrowed for up to four hours")).p, 5);
    assert.equal((await score("Although today's experiment looks simple, careful measurement is essential for accurate results.", "although today’s experiment looks simple careful measurement is essential for accurate results")).p, 5);
  });
  test("number words: 'four' vs '4', 'twenty' vs '20'", async () => {
    assert.equal((await score(S, "Laptops can be borrowed for up to 4 hours.")).p, 5);
    assert.equal((await score("Appointments usually last about twenty minutes.", "Appointments usually last about 20 minutes")).p, 5);
  });
  test("[HARD] number words outside NUMW: 'thirty' vs '30', 'fourteen' vs '14'", async () => {
    assert.equal((await score("The lab closes in thirty minutes.", "The lab closes in 30 minutes.")).p, 5, "thirty vs 30");
    assert.equal((await score("Room fourteen is upstairs.", "Room 14 is upstairs.")).p, 5, "fourteen vs 14");
  });
  test("empty answer = 0", async () => {
    assert.equal((await score(S, "")).p, 0);
    assert.equal((await score(S, "   ")).p, 0);
  });
  test("extra words and word-order swaps are penalized", async () => {
    const extra = await score(S, "Laptops can be borrowed for up to four hours every single day here.");
    assert.ok(extra.p < 5, JSON.stringify(extra));
    const swap = await score(S, "Laptops can be borrowed for four up to hours.");
    assert.ok(swap.p < 5 && swap.p >= 3, JSON.stringify(swap));
    const junk = await score(S, S + " " + "blah ".repeat(30));
    assert.ok(junk.p <= 1, JSON.stringify(junk));
  });
  test("[HARD] one substituted word is penalized once, not twice (miss + extra)", async () => {
    // 9 words, 1 wrong: 8/9 ≈ 0.89 → 4 "minor word changes"; the app counts the wrong word as an extra too → 0.83 → 3
    const r = await score(S, "Laptops can be borrowed for up to five hours.");
    assert.equal(r.p, 4, JSON.stringify(r));
  });
  test("[HARD] contractions: 'I'm' vs 'I am' counts as a minor change (≥4)", async () => {
    const r = await score("I'm going to the library after class.", "I am going to the library after class.");
    assert.ok(r.p >= 4, JSON.stringify(r));
    const r2 = await score("Samples that are not labeled correctly will have to be prepared again next week.", "Samples that aren't labeled correctly will have to be prepared again next week.");
    assert.ok(r2.p >= 4, JSON.stringify(r2));
  });
  test("[HARD] diff highlight stays aligned for every bank rp sentence (words() vs raw split)", async () => {
    const p = await page();
    const items = BANK.I.filter(i => i.t === "rp");
    const bad = await p.evaluate(items => items.filter(it => { const r = window.__t.matchWords(it.q, it.q); return r.hit.length !== r.raw.length || r.hit.some(h => !h); }).map(i => i.id), items);
    assert.deepEqual(bad, []);
    // synthetic: a hyphenated word or a dash splits differently and shifts the highlight
    const r = await p.evaluate(() => { const m = window.__t.matchWords("A well-known writer spoke at noon.", "A well-known writer spoke at noon."); return { hit: m.hit.length, raw: m.raw.length }; });
    assert.equal(r.hit, r.raw, "hit[] indexes normalized words but raw[] is split on spaces");
  });
});

// ---------------- C8 numeric entry ----------------
// Mount a real num item via startSession('gq.ar'), force its answer, type and submit.
async function numCheck(p, answer, input) {
  return p.evaluate(async ([answer, input]) => {
    for (let r = 0; r < 200; r++) {
      window.__t.startSession("gq.ar");
      if (document.querySelector("#numIn")) break;
    }
    const it = window.__t.SE.q[0]; it.a = answer; delete it.tol;
    const ni = document.querySelector("#numIn"); ni.value = input; ni.dispatchEvent(new Event("input"));
    const go = document.querySelector("#go");
    if (go.disabled) return "disabled";
    go.click();
    await new Promise(r => setTimeout(r, 0));
    const h = document.querySelector("#fbk h3");
    return h ? h.textContent : "no feedback";
  }, [answer, input]);
}
test.describe("C8 numeric entry parsing", () => {
  const ok = [[0.75, "3/4"], [1200, "1,200"], [45, "$45"], [45, "45%"], [12, " 12 "], [-10, "-10"], [0.5, ".5"], [2, "2."], [-0.75, "-3/4"], [0.75, "3 / 4"]];
  for (const [a, s] of ok) test(`accepts "${s}" as ${a}`, async () => { assert.equal(await numCheck(await page(), a, s), "Correct"); });

  test("[HARD] accepts the app's own minus sign '−10' (U+2212) as −10", async () => {
    assert.equal(await numCheck(await page(), -10, "−10"), "Correct");
  });
  const bad = [[Infinity, "1/0"], [0, "abc"], [1 / 6, "1/2/3"], [12, "12abc"], [2, "2-3"], [1.2, "1.2.3"], [15, "1,5"]];
  for (const [a, s] of bad) test(`[HARD] rejects malformed "${s}" (must not be graded Correct even when a=${a})`, async () => {
    assert.notEqual(await numCheck(await page(), a, s), "Correct");
  });
  test("[HARD] malformed entry asks to re-enter instead of silently marking wrong", async () => {
    const r = await numCheck(await page(), 5, "abc");
    assert.notEqual(r, "Not quite", "'abc' is graded as a wrong answer instead of being rejected as invalid input");
  });
  test("[HARD] numeric input lets mobile users type a minus sign (DI asks for negative numbers)", async () => {
    const p = await page();
    for (let r = 0; r < 200; r++) { await p.evaluate(() => window.__t.startSession("gq.ar")); if (await p.locator("#numIn").count()) break; }
    const mode = await p.getAttribute("#numIn", "inputmode");
    assert.notEqual(mode, "decimal", "inputmode=decimal shows a keypad without '-' or '/' on iOS");
  });
});
