// C "Typed words in an open dialog": type in Write, reload, look for the words. D "Deleting must be findable".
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
  await p.fill(B('scene-stakes'), 'Hold the gate'); await p.fill(B('scene-where'), 'Gate Three');
  await p.click(B('scene-begin')); await p.waitForTimeout(700); await esc();
  await p.getByRole('button', { name: 'Write', exact: true }).click(); await p.waitForTimeout(400);
  const box = p.locator('.modal textarea').first();
  await box.fill('Gurney climbs the wall and counts the torches below.'); await p.waitForTimeout(300);
  await p.screenshot({ path: 'c5-write-typed.png' });
  await p.reload(); await p.waitForTimeout(900);
  await p.click(B('nav', '[data-bot-route="table"]')).catch(() => {}); await p.waitForTimeout(500);
  const html = await p.content();
  console.log('C typed words kept anywhere after reload', html.includes('counts the torches'));
  await p.getByRole('button', { name: 'Write', exact: true }).click(); await p.waitForTimeout(400);
  console.log('C Write box after reopening', JSON.stringify(await p.locator('.modal textarea').first().inputValue()));
  await p.screenshot({ path: 'c5-write-after-reload.png' }); await esc();
  // D: where is Delete character? count taps from the Play screen
  await p.click(B('nav', '[data-bot-route="prep"]')); await p.waitForTimeout(400);
  await p.getByRole('button', { name: /Gurney Halleck/ }).first().click(); await p.waitForTimeout(500);
  const tabs = await p.$$eval('[role=tab]', (a) => a.map((t) => t.getAttribute('aria-label') || t.textContent.trim()));
  console.log('D sheet tabs', tabs);
  let found = null;
  for (const [i, t] of tabs.entries()) { await p.locator('[role=tab]').nth(i).click(); await p.waitForTimeout(250); if (await p.getByRole('button', { name: 'Delete character' }).count()) { found = t; break; } }
  console.log('D Delete character found on tab', found);
  await p.getByRole('button', { name: 'Delete character' }).scrollIntoViewIfNeeded().catch(() => {});
  await p.screenshot({ path: 'c5-delete.png' });
  console.log('page errors', errs); await br.close();
})();
