// D "A docked card mustn't cover the screen": with a defeated character (set in code — SIMULATED),
// is the "You are defeated … Open sheet" line reachable above the pinned panel at 320 and 390 px?
const { chromium } = require('playwright');
const B = (n, x = '') => `[data-bot="${n}"]${x}`;
(async () => {
  const br = await chromium.launch();
  for (const w of [320, 390]) {
    const ctx = await br.newContext({ viewport: { width: w, height: w === 320 ? 700 : 844 } });
    await ctx.route(/gstatic\.com/, (r) => r.abort()); const p = await ctx.newPage();
    const esc = async () => { for (let i = 0; i < 3; i++) if (await p.$('.modal')) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
    await p.goto('http://localhost:8417/index.html'); await p.waitForTimeout(800); await esc();
    await p.click(B('nav', '[data-bot-route="prep"]')); await p.waitForTimeout(400);
    await p.click(B('prep-tile', '[data-bot-tile="Play an iconic"]')); await p.waitForTimeout(400);
    await p.click(B('pregen', '[data-bot-name="Paul Atreides"]')); await p.waitForTimeout(500); await esc();
    await p.click(B('nav', '[data-bot-route="table"]')); await p.waitForTimeout(500);
    await p.click(B('play-mode', '[data-bot-value="alone"]')); await p.waitForTimeout(400);
    await p.fill(B('scene-stakes'), 'Find the saboteur'); await p.click(B('scene-begin')); await p.waitForTimeout(700); await esc();
    await p.evaluate(() => { const cs = JSON.parse(localStorage.getItem('imperium.characters')); const c = (Array.isArray(cs) ? cs : Object.values(cs))[0]; c.state = { ...(c.state || {}), defeated: true }; localStorage.setItem('imperium.characters', JSON.stringify(cs)); });
    await p.reload(); await p.waitForTimeout(800); await esc();
    await p.click(B('nav', '[data-bot-route="table"]')).catch(() => {}); await p.waitForTimeout(500);
    await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(400);
    const btn = p.getByRole('button', { name: 'Open sheet' }).first();
    const r = await btn.evaluate((b) => { const q = b.getBoundingClientRect(); const top = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return { y: Math.round(q.y), h: Math.round(q.height), onTop: top === b || b.contains(top), topIs: top ? (top.className || top.tagName) : null }; }).catch((e) => String(e));
    console.log(`${w}px at the bottom of the page: Open sheet`, JSON.stringify(r));
    await p.screenshot({ path: `c8-defeated-${w}.png` });
    await ctx.close();
  }
  await br.close();
})();
