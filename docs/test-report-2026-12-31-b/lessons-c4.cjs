// B "End states stop play" (fight won) and G "Ask the level, then check it later" — through the screen, random dice.
const { chromium } = require('playwright');
const B = (n, x = '') => `[data-bot="${n}"]${x}`;
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/gstatic\.com/, (r) => r.abort()); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const esc = async () => { for (let i = 0; i < 3; i++) if (await p.$('.modal')) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
  await p.goto('http://localhost:8417/index.html'); await p.waitForTimeout(800); await esc();
  await p.click(B('nav', '[data-bot-route="prep"]')); await p.waitForTimeout(400);
  await p.click(B('prep-tile', '[data-bot-tile="Play an iconic"]')); await p.waitForTimeout(400);
  await p.click(B('pregen', '[data-bot-name="Gurney Halleck"]')); await p.waitForTimeout(500); await esc();
  await p.click(B('nav', '[data-bot-route="table"]')); await p.waitForTimeout(500);
  await p.click(B('play-mode', '[data-bot-value="alone"]')); await p.waitForTimeout(400);
  await p.fill(B('scene-stakes'), 'Hold the gate'); await p.fill(B('scene-where'), 'Gate Three'); await p.fill(B('scene-who'), 'a guard');
  await p.click(B('scene-begin')).catch(async () => p.click(B('scene-begin-check'))); await p.waitForTimeout(700); await esc();
  // G: two new sessions through End → New session
  for (let k = 0; k < 2; k++) {
    await p.getByRole('button', { name: 'End', exact: true }).click(); await p.waitForTimeout(300);
    const ns = p.getByRole('button', { name: /New session/ }); console.log('New session offered', await ns.count());
    if (await ns.count()) { await ns.first().click(); await p.waitForTimeout(400); }
    const bn = p.getByRole('button', { name: 'Begin new session' }); if (await bn.count()) { await bn.click(); await p.waitForTimeout(400); }
    await esc();
  }
  console.log('session dividers', await p.evaluate(() => (JSON.parse(localStorage.getItem('imperium.feed') || '[]')).filter((x) => x.kind === 'session').length));
  // SIMULATED: age every story line by 7 hours so the next open counts as "coming back later" (clock set in code).
  await p.evaluate(() => { const f = JSON.parse(localStorage.getItem('imperium.feed') || '[]'); f.push({ id: 'x', ts: Date.now(), kind: 'note', text: 'We hold.' }); f.forEach((x) => { x.ts -= 7 * 3600e3; }); localStorage.setItem('imperium.feed', JSON.stringify(f)); });
  await p.reload(); await p.waitForTimeout(800); await esc();
  await p.click(B('nav', '[data-bot-route="table"]')).catch(() => {}); await p.waitForTimeout(500);
  await p.screenshot({ path: 'c4-level-check.png' });
  console.log('G level check shown', !!(await p.$(B('level-check'))), (await p.$(B('level-check'))) ? (await p.innerText(B('level-check'))).replace(/\n/g, ' ') : '');
  // B: a fight against a Minor NPC
  await p.evaluate(() => { location.hash = '#/conflict'; }); await p.waitForTimeout(500);
  await p.getByRole('button', { name: /^Dueling/ }).first().click(); await p.waitForTimeout(500);
  await p.screenshot({ path: 'c4-duel-start.png' });
  await p.getByRole('button', { name: 'Add to Side B' }).first().click(); await p.waitForTimeout(400);
  if (await p.$(B('minor-name'))) { await p.fill(B('minor-name'), 'Gate guard'); await p.click(B('add-minor')); await p.waitForTimeout(400); }
  await esc();
  for (let i = 0; i < 12 && !(await p.$(B('conflict-won'))); i++) {
    const a = await p.$(`${B('fighter-attack')}:not([disabled])`); if (!a) { const nx = await p.$(B('conflict-next')); if (nx) { await nx.click(); await p.waitForTimeout(300); continue; } break; }
    await a.click(); await p.waitForTimeout(300);
    await p.click(B('atk-def-roll')); await p.waitForTimeout(200); await p.click(B('atk-roll')); await p.waitForTimeout(200);
    console.log('attack', (await p.getAttribute(B('atk-resolve'), 'data-bot-hit')));
    if (i === 0) await p.screenshot({ path: 'c4-attack-dialog.png' });
    const ap = p.locator('.modal [data-bot="atk-apply"]').first(); await ap.scrollIntoViewIfNeeded();
    try { await ap.click({ timeout: 3000 }); } catch (e) { console.log('APPLY BUTTON COVERED — tapped with force'); await p.screenshot({ path: 'c4-apply-covered.png' }); await ap.click({ force: true }); }
    await p.waitForTimeout(400);
  }
  await p.screenshot({ path: 'c4-fight-won.png', fullPage: false });
  const won = await p.$(B('conflict-won'));
  console.log('B fight won block', !!won, won ? (await won.innerText()).replace(/\n/g, ' ') : (await p.innerText('#screen')).slice(0, 300).replace(/\n/g, ' '));
  if (won) { await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(200); await p.screenshot({ path: 'c4-fight-won-top.png' });
    console.log('B filled buttons after the win', await p.$$eval('#screen button.btn', (a) => a.filter((b) => !/secondary|chip/.test(b.className) && b.getBoundingClientRect().width).map((b) => b.textContent.trim())));
    console.log('B side tags after the win', await p.$$eval('.side-card', (a) => a.map((c) => c.innerText.split('\n').slice(0, 4).join(' | ')))); }
  console.log('page errors', errs); await br.close();
})();
