// Test harness for Ascent. Loads the real index.html in headless Chromium.
// app.js keeps its state inside a block, so the harness serves a copy of app.js that also
// exposes those internals on window.__t (tests only; the shipped app is unchanged).
const path = require("path");
const fs = require("fs");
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
  get caps(){return caps},
  SK,SKM,TRACK,PN,PLEN,LV,CEFR,lvOf,TD,prob,clamp,SIM,GUIDE,G,MSQ,QCT,QCO,toMC,genDI,genQ,fresh,migrate,save,
  skM,est,tgM,tgVal,overall,toeflOverall,priority,plan,buildRoute,snapshot,streak,weeksLeft,
  pickOne,queueFor,SESSN,dFor,stepM,matchWords,rpScore,words,toS,claudeGrade,bsChunks,bsShow,
  buildCal,byPriority,fade,faded,rawM,touch,addTime,minsOn,recAcc,weekStats,histAt,fitCheck,calDone,vDue,vNewLeft,vKnown,flagWords,startVocab,claudeExplain,VBY,VW,MINS,allNodes,addDays,
  route,startPlacement,startSession,startSim,smFinish,readGoals,nm,T,skills,esc,today
};
`;

function patchedApp() {
  const src = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  const i = src.lastIndexOf("route();");
  if (i < 0) throw new Error("harness: could not find boot route() in app.js");
  return src.slice(0, i) + HOOK + src.slice(i);
}

let browser = null;
async function getBrowser() {
  if (!browser) browser = await playwright.chromium.launch();
  return browser;
}
async function closeBrowser() { if (browser) { await browser.close(); browser = null; } }

/**
 * Open the app.
 * opts.state   object saved to localStorage before boot (or a raw string via opts.rawState)
 * opts.claude  "none" (default) | "full" | "fail" | custom init-script string defining window.claude
 * opts.viewport {width,height}
 * opts.now     ISO date string to freeze Date at (optional)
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
      if(n==="dictation") return null;
      return null; }};`);
  } else if (typeof claude === "string" && claude !== "none") {
    await ctx.addInitScript(claude);
  }
  await page.goto(INDEX);
  await page.waitForFunction(() => !!window.__t);
  return { page, ctx, errors, close: () => ctx.close() };
}

/** A placed state for a track with every node at mastery m (or a map of overrides). */
function placedState(track, m = 50, over = {}) {
  const S = { v: 2, name: "", track, tg: { gv: 160, gq: 160, gw: 4.5, tf: 5 }, dt: { GRE: "", TOEFL: "" }, placed: { GRE: false, TOEFL: false }, m: {}, route: { GRE: [], TOEFL: [] }, seen: [], hist: [], days: [], log: [], sims: [], u: 1 };
  const nodes = { gv: ["tc", "se", "rc", "ra"], gq: ["ar", "al", "ge", "da", "qc", "di"], gw: ["es"], tr: ["cw", "dl", "ac"], tl: ["cr", "cv", "an", "at"], tw: ["bs", "em", "ad"], ts: ["rp", "iv"] };
  const secs = track === "GRE" ? ["gv", "gq", "gw"] : ["tr", "tl", "tw", "ts"];
  secs.forEach(s => nodes[s].forEach(n => { S.m[s + "." + n] = m; }));
  Object.assign(S.m, over);
  S.placed[track] = true;
  return S;
}

module.exports = { openApp, closeBrowser, placedState, KEY, ROOT, INDEX };
