// Checks one AI-player claim: can an advance be bought in the middle of an adventure?
// data.js:831 has advancement.betweenAdventuresOnly: true. Points come from the earn buttons on screen.
const { chromium } = require('playwright');
const B = (n, x = '') => `[data-bot="${n}"]${x}`;
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/gstatic\.com/, (r) => r.abort()); const p = await ctx.newPage();
  const esc = async () => { for (let i = 0; i < 3; i++) if (await p.$('.modal')) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
  await p.goto('http://localhost:8417/index.html'); await p.waitForTimeout(800); await esc();
  await p.click(B('nav', '[data-bot-route="prep"]')); await p.waitForTimeout(400);
  await p.click(B('prep-tile', '[data-bot-tile="Play an iconic"]')); await p.waitForTimeout(400);
  await p.click(B('pregen', '[data-bot-name="Duncan Idaho"]')); await p.waitForTimeout(600); await esc();
  await p.click(B('nav', '[data-bot-route="prep"]')); await p.waitForTimeout(400); await p.getByRole('button', { name: /Duncan Idaho/ }).first().click(); await p.waitForTimeout(600);
  await p.click(B('sheet-tab', '[data-bot-tab="advance"]')); await p.waitForTimeout(400);
  for (let i = 0; i < 6; i++) { await p.locator(B('adv-earn')).first().click(); await p.waitForTimeout(150); }
  console.log('points', await p.getAttribute(B('adv'), 'data-bot-points'));
  await p.click(B('adv-open')); await p.waitForTimeout(400);
  const types = await p.$$eval(`${B("adv-type")} option`, (a) => a.map((o) => o.value));
  console.log('types', types);
  await p.selectOption(B('adv-type'), { index: 1 }).catch(() => {}); await p.waitForTimeout(300);
  const sels = await p.$$('.modal select'); if (sels[1]) { await sels[1].selectOption({ index: 1 }); await p.waitForTimeout(300); }
  const sels2 = await p.$$('.modal select'); if (sels2[2]) { await sels2[2].selectOption({ index: 1 }); await p.waitForTimeout(300); }
  const buy = await p.$(B('adv-buy'));
  console.log('Buy advance enabled mid-adventure', buy ? !(await buy.isDisabled()) : 'no button', '| cost', await p.$eval(B('adv-cost'), (e) => e.textContent).catch(() => '?'));
  await p.screenshot({ path: 'c7-buy-mid-adventure.png' });
  if (buy && !(await buy.isDisabled())) { await buy.click(); await p.waitForTimeout(400); }
  console.log('purchased this adventure', await p.getAttribute(B('adv'), 'data-bot-purchased'), '| story lines with End adventure', await p.evaluate(() => (JSON.parse(localStorage.getItem('imperium.feed') || '[]')).filter((x) => x.kind === 'adventure').length));
  await br.close();
})();
