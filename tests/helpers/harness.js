// Test harness for Ascent. Loads the real index.html in headless Chromium.
// app.js keeps its state inside a block, so the harness serves a copy of app.js that also
// exposes those internals on window.__t and records the item on screen as window.__mounted
// (tests only; the shipped app is unchanged).
const path = require("path");
const fs = require("fs");
const assert = require("node:assert");
let playwright;
try { playwright = require("playwright"); }
catch (e) { playwright = require(path.join(process.execPath, "../../lib/node_modules/playwright")); }

const ROOT = path.resolve(__dirname, "../..");
const INDEX = "file://" + path.join(ROOT, "index.html");
const KEY = "ascent.gre-toefl.v1";

const HOOK = `
window.__t = {
  get S(){return S}, set S(v){S=v},
  get PL(){return PL}, get SE(){return SE}, get SM(){return SM}, get view(){return view},
  SK,SKM,TRACK,PLEN,LV,CEFR,lvOf,prob,SIM,G,MSQ,toMC,genDI,genQ,save,
  skM,est,tgM,overall,toeflOverall,plan,buildRoute,snapshot,streak,weeksLeft,
  queueFor,SESSN,stepM,matchWords,rpScore,parseNum,bsShow,claudeGrade,
  buildCal,fade,faded,addTime,flagWords,vNewOrder,VBY,
  route,startPlacement,startSession,startSim,readGoals,nm,today,calAll,shareGRE
};
`;

function patchedApp() {
  let src = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  const MOUNT = "function mountItem(box, it, mode, done0){";
  if (!src.includes(MOUNT)) throw new Error("harness: mountItem signature changed in app.js");
  src = src.replace(MOUNT, MOUNT + " window.__mounted = it;");
  const i = src.lastIndexOf("route();");
  if (i < 0) throw new Error("harness: could not find boot route() in app.js");
  return src.slice(0, i) + HOOK + src.slice(i);
}

// A 90-word answer, long enough for every written and spoken task.
const LONG = "I think this is a really important question for students today, and I want to explain my view clearly. " +
  "First, it helps people manage their time and learn new tools. Second, it gives them practice for real jobs. " +
  "For example, my cousin took an online class last year and said it taught her to plan every week carefully. " +
  "Some classmates worry that it is isolating, but good courses include group projects and video meetings. " +
  "So overall I believe the benefits are larger than the costs for most students at university.";

// Answers whatever item is on screen (any track, any view), right or wrong, through the DOM, then presses Check.
const PAGE_HELPERS = `
window.__answer = (good) => {
  const it = window.__mounted, q = s => document.querySelector(s);
  const fill = (el, v) => { el.value = v; el.dispatchEvent(new Event("input", {bubbles: true})); };
  const pick = i => q('.opt[data-o="' + i + '"]').click();
  const n = (it.o || []).length, others = () => [...Array(n).keys()].filter(i => !it.a.includes(i));
  switch (it.t) {
    case "mc": pick(good ? it.a : (it.a + 1) % n); break;
    case "se": (good ? it.a : others().slice(0, 2)).forEach(pick); break;
    case "ms": (good ? it.a : others().slice(0, 1)).forEach(pick); break;
    case "tc": it.bl.forEach((b, bi) => q('.tco[data-b="' + bi + '"][data-o="' + (good || bi > 0 ? it.a[bi] : (it.a[bi] + 1) % b.length) + '"]').click()); break;
    case "num": fill(q("#numIn"), String(good ? it.a : it.a + 7)); break;
    case "cw": document.querySelectorAll(".cwi").forEach((x, i) => fill(x, good ? it._blanks[i] : "qq")); break;
    case "bs": { const ord = [...Array(it._toks.length).keys()]; if (!good) ord.reverse(); ord.forEach(i => q('#pool .chipw[data-w="' + i + '"]').click()); break; }
    case "rp": fill(q("#say"), good ? it.q : "um"); break;
    case "iv": case "wr": fill(q("#say"), ${JSON.stringify(LONG)}); break;
    default: throw new Error("cannot answer item type " + it.t);
  }
  q("#go").click();
  return it.t;
};
// keep only one bank item for station n (to mount every item of a type in turn)
window.__only = (n, id) => { window.__bankAll = window.__bankAll || BANK.I.slice(); BANK.I.splice(0, BANK.I.length, ...window.__bankAll.filter(i => i.n !== n || i.id === id)); };
`;

let browser = null;
async function getBrowser() {
  if (!browser) browser = await playwright.chromium.launch();
  return browser;
}
async function closeBrowser() { if (browser) { await browser.close(); browser = null; } }

/**
 * Open the app.
 * opts.state    object saved to localStorage before boot (or a raw string via opts.rawState)
 * opts.claude   "none" (default) | "full" | "fail"
 * opts.viewport {width,height}
 * opts.now      ISO date string to freeze Date at (optional)
 */
async function openApp(opts = {}) {
  const b = await getBrowser();
  const ctx = await b.newContext({ viewport: opts.viewport || { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e && e.stack || e)));
  page.on("console", m => { if (m.type() === "error" && !/fonts\.g|ERR_|net::/.test(m.text())) errors.push("console: " + m.text()); });
  await ctx.route("**/*", r => {
    const u = r.request().url();
    if (u.startsWith("file://") && u.endsWith("/app.js")) return r.fulfill({ status: 200, contentType: "application/javascript", body: patchedApp() });
    if (u.startsWith("file://")) return r.continue();
    return r.abort();
  });
  if (opts.now) {
    await ctx.addInitScript(`(()=>{const F=new Date(${JSON.stringify(opts.now)}).getTime();const D=Date;const off=F-D.now();
      class FD extends D{constructor(...a){ if(a.length) super(...a); else super(D.now()+off); } static now(){return D.now()+off;}}
      window.Date=FD;})();`);
  }
  if (opts.rawState != null || opts.state) {
    const raw = opts.rawState != null ? opts.rawState : JSON.stringify(opts.state);
    // seed once per context; the marker lives in localStorage itself so a reload never re-seeds over saved progress
    await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem("__seeded")) { localStorage.setItem(k, v); localStorage.setItem("__seeded", "1"); } }, [KEY, raw]);
  }
  const claude = opts.claude || "none";
  if (claude === "full" || claude === "fail") {
    await ctx.addInitScript(`window.__grades=[];window.__spoken=[];window.claude={use:async n=>{
      if(n==="sample") return {json: async (p)=>{ window.__grades.push(p); if(${claude === "fail"}) throw {code:"rate_limited"}; return window.__nextGrade || {band:4,summary:"ok",strengths:["a"],fixes:["b"],better:"c"}; }};
      if(n==="tts") return {speak: async l=>{window.__spoken.push(l);}};
      return null; }};`);
  }
  await page.goto(INDEX);
  await page.waitForFunction(() => !!window.__t);
  await page.evaluate(PAGE_HELPERS);
  return { page, ctx, errors, close: () => ctx.close() };
}

async function withApp(opts, fn) {
  const a = await openApp(opts);
  try { await fn(a); } finally { await a.close(); }
}

/** "Reload": boot a new page from exactly what the app saved. */
async function reboot(a, opts = {}) {
  const raw = await a.page.evaluate(k => localStorage.getItem(k), KEY);
  await a.close();
  return openApp({ ...opts, rawState: raw });
}

const ev = (a, f, arg) => a.page.evaluate(f, arg);
const mainText = a => a.page.innerText("#main");

/** No JS errors, and no "undefined", "NaN" or "[object Object]" anywhere in the page (closed <details> included). */
async function clean(a, label = "") {
  assert.deepEqual(a.errors, [], `JS errors ${label}: ` + a.errors.join("\n"));
  const t = await a.page.textContent("#main");
  assert.doesNotMatch(t, /undefined|NaN|\[object Object\]/, `junk text ${label}: ` + t.slice(0, 300));
}

/**
 * Answer the current item and move on. In practice it also clears the feedback screen; for essays and
 * interviews `good` means the top Claude band (when the fake Claude is on) or every self-check box ticked.
 */
async function answer(a, good = true) {
  if (await ev(a, () => window.__t.view !== "sim" && !!window.claude)) await ev(a, g => { window.__nextGrade = { band: g ? 6 : 0, summary: "s", strengths: [], fixes: [], better: "" }; }, good);
  const view = await ev(a, () => window.__t.view);
  const t = await ev(a, g => window.__answer(g), good);
  const open = t === "wr" || t === "iv";
  if (view === "sim" || (view === "place" && !open)) return t;
  if (open) {
    await a.page.waitForFunction(() => { const g = document.querySelector("#go"); return g && !g.disabled && /Continue|Score it/.test(g.textContent); });
    if (/Score it/.test(await a.page.textContent("#go"))) {
      if (good) await ev(a, () => document.querySelectorAll(".selfc").forEach(c => { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }));
      await a.page.click("#go");
      await a.page.waitForFunction(() => /Continue/.test(document.querySelector("#go").textContent));
    }
  }
  await a.page.click("#go");
  return t;
}

async function runSession(a, k, good) {
  await ev(a, k => window.__t.startSession(k), k);
  for (let g = 0; await ev(a, () => window.__t.SE.i < window.__t.SE.q.length); g++) { if (g > 20) throw new Error("session loop"); await answer(a, good); }
  await a.page.waitForSelector("#again");
}
async function runDrill(a, sid, good) {
  await ev(a, s => window.__t.startSim(s), sid);
  for (let g = 0; await ev(a, () => !window.__t.SM.over); g++) { if (g > 40) throw new Error("drill loop"); await answer(a, good); }
  await a.page.waitForSelector("#again");
}
/** mode: "good" | "bad" | "idk"; skip: a section id whose "Skip" button is pressed */
async function runPlacement(a, mode, skip) {
  const meters = [];
  for (let g = 0; !(await a.page.$("#toMap")); g++) {
    if (g > 40) throw new Error("placement loop");
    meters.push((await a.page.innerText(".meter")).replace(/\s+/g, " "));
    const s = await ev(a, () => window.__t.PL.ss[window.__t.PL.si]);
    if (s === skip) await a.page.click("#skipS");
    else if (mode === "idk") await a.page.click("#idk");
    else await answer(a, mode === "good");
  }
  return meters;
}

/** A placed state for a track with every station at mastery m (or a map of overrides). */
function placedState(track, m = 50, over = {}) {
  const S = { v: 2, name: "", track, tg: { gv: 160, gq: 160, gw: 4.5, tf: 5 }, dt: { GRE: "", TOEFL: "" }, placed: { GRE: false, TOEFL: false }, m: {}, route: { GRE: [], TOEFL: [] }, seen: [], hist: [], days: [], log: [], sims: [], u: 1 };
  const nodes = { gv: ["tc", "se", "rc", "ra"], gq: ["ar", "al", "ge", "da", "qc", "di"], gw: ["es"], tr: ["cw", "dl", "ac"], tl: ["cr", "cv", "an", "at"], tw: ["bs", "em", "ad"], ts: ["rp", "iv"] };
  const secs = track === "GRE" ? ["gv", "gq", "gw"] : ["tr", "tl", "tw", "ts"];
  secs.forEach(s => nodes[s].forEach(n => { S.m[s + "." + n] = m; }));
  Object.assign(S.m, over);
  S.placed[track] = true;
  return S;
}
const bothPlaced = (mg = 40, mt = 70) => { const S = placedState("GRE", mg); const X = placedState("TOEFL", mt); Object.assign(S.m, X.m); S.placed.TOEFL = true; return S; };
const dayStr = (base, off) => { const d = new Date(base); d.setDate(d.getDate() + off); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

module.exports = { openApp, withApp, reboot, closeBrowser, placedState, bothPlaced, dayStr, ev, mainText, clean, answer, runSession, runDrill, runPlacement, LONG, KEY, ROOT, INDEX };
