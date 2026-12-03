/* Imperium Player — the solo walkthrough (mode "walkthrough").
   One scripted solo playthrough that touches every function and rule the app has, takes a
   phone-size dark screenshot at each step and writes a step list (bots/reports/walkthrough/walk.json)
   that the published walkthrough page is built from. Rules are checked with the same referee as the
   other modes (ctx.verify, so they count toward rules coverage).

   Unlike the other modes, this one drives screens a player reads rather than taps at random, so it
   finds controls by their accessible names (role + name) where no data-bot tag exists — the way a
   screen reader user would. Run: npx play-bots run --modes walkthrough */
const fs = require("fs");
const path = require("path");
const ref = require("./referee");

const OUT = process.env.WALK_OUT || path.resolve(__dirname, "../../reports/walkthrough");
const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));

// ----- the step record + screenshots -----
function W(ctx) { const m = ctx.bots[0].mem; return (m.walk = m.walk || { n: 0, chapter: "", chapters: [], steps: [] }); }
function chapter(ctx, title, intro) { const w = W(ctx); w.chapter = title; w.chapters.push({ title, intro }); }
async function snap(ctx, title, text, { rules = [], tip = "", full = false, toasts = false } = {}) {
  const w = W(ctx);
  w.n++;
  const file = `${String(w.n).padStart(3, "0")}.jpg`;
  fs.mkdirSync(OUT, { recursive: true });
  await ctx.page.waitForTimeout(250);
  // A stray "null" / "undefined" / "NaN" on screen is a rendering bug (a nullish child appended as text).
  const junk = await ctx.page.evaluate(() => {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const out = [];
    for (let n; (n = w.nextNode());) {
      const t = n.nodeValue.trim();
      if (!/^(null|undefined|NaN)$/.test(t)) continue;
      const p = n.parentElement;
      if (p && p.offsetParent !== null) out.push(`${t} in <${p.tagName.toLowerCase()} class="${p.className}">`);
    }
    return out;
  });
  if (junk.length) await ctx.find("invariant", `Stray text on screen: ${junk[0]}`, `${title} — ${junk.join("; ")}`);
  // Toasts from earlier taps would cover the screen; hide them unless the step is about one.
  if (!toasts) await ctx.page.evaluate(() => { const r = document.getElementById("toast-region"); if (r) r.style.visibility = "hidden"; });
  await ctx.page.screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 72, fullPage: full });
  await ctx.page.evaluate(() => { const r = document.getElementById("toast-region"); if (r) r.style.visibility = ""; });
  w.steps.push({ n: w.n, chapter: w.chapter, title, text, tip, rules, shot: file });
  ctx.log(null, `📷 ${w.n}. ${title}`);
}

// ----- controls -----
const P = (ctx) => ctx.page;
const btn = (ctx, name, exact = false) => P(ctx).getByRole("button", { name, exact }).first();
async function click(ctx, loc, what) {
  try { await loc.click({ timeout: 4000 }); }
  catch (e) { await ctx.find("stall", `Walkthrough: could not ${what}`, e.message.split("\n")[0]); return false; }
  await P(ctx).waitForTimeout(220);
  return true;
}
const tap = (ctx, name, what, exact = false) => click(ctx, btn(ctx, name, exact), what || `tap "${name}"`);
const bot = (ctx, name, where = {}) => P(ctx).locator(`[data-bot="${name}"]` + Object.entries(where).map(([k, v]) => `[data-bot-${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}="${v}"]`).join("")).last();
async function go(ctx, hash) { await P(ctx).evaluate((h) => { location.hash = h; }, hash); await P(ctx).waitForTimeout(350); }
async function closeDialogs(ctx) { for (let i = 0; i < 4; i++) { if (!(await P(ctx).locator(".modal-overlay").count())) return; await P(ctx).keyboard.press("Escape"); await P(ctx).waitForTimeout(150); } }
async function choose(ctx, label, value, what) {
  const sel = P(ctx).getByRole("combobox", { name: label }).first();
  try { await sel.selectOption(value, { timeout: 3000 }); await P(ctx).waitForTimeout(200); return true; }
  catch (e) { await ctx.find("stall", `Walkthrough: could not ${what || `choose ${value} in "${label}"`}`, e.message.split("\n")[0]); return false; }
}
async function fill(ctx, loc, text, what) {
  try { await loc.fill(text, { timeout: 3000 }); return true; }
  catch (e) { await ctx.find("stall", `Walkthrough: could not ${what}`, e.message.split("\n")[0]); return false; }
}
// Read-only peek at what the app saved, used to check rules the screen states in prose.
const stored = (ctx, key) => P(ctx).evaluate((k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, key);

module.exports = { OUT, W, chapter, snap, P, btn, click, tap, bot, go, closeDialogs, choose, fill, stored, num, ref };
