// C1 follow-up: does "Carry on your character" bring back the archetype picked before the reload?
const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/gstatic\.com/, (r) => r.abort()); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto('http://localhost:8417/index.html'); await p.waitForTimeout(700);
  await p.evaluate(() => { localStorage.setItem('imperium.settings', JSON.stringify({ tutorial: { seen: true } })); location.hash = '#/prep'; }); await p.reload(); await p.waitForTimeout(700);
  await p.click('[data-bot="prep-tile"][data-bot-tile="New character"]'); await p.waitForTimeout(500);
  await p.getByRole('button', { name: /Next/ }).click(); await p.waitForTimeout(300);
  const arch = p.locator('.option-card', { hasText: 'Duelist' }).first(); await arch.click(); await p.waitForTimeout(200);
  await p.getByRole('button', { name: /Next/ }).click(); await p.waitForTimeout(300);
  console.log('before', (await p.innerText('.wizard')).slice(0, 80).replace(/\n/g, ' '));
  await p.reload(); await p.waitForTimeout(800);
  await p.click('[data-bot="prep-tile"][data-bot-tile="New character"]'); await p.waitForTimeout(500);
  console.log('dialog', (await p.innerText('.modal')).replace(/\n/g, ' ').slice(0, 160));
  await p.locator('[data-bot="confirm-ok"]').click(); await p.waitForTimeout(500);
  const t = await p.innerText('.wizard');
  console.log('after', t.slice(0, 80).replace(/\n/g, ' '), '| Duelist shown:', /Duelist/.test(t));
  await p.screenshot({ path: 'c3-carry-on.png' });
  console.log('page errors', errs); await br.close();
})();
