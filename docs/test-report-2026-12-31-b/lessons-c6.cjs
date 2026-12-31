// Checks one AI-player claim: tick boxes without a name in the roll dialog's More options.
const { chromium } = require('playwright');
const B = (n, x = '') => `[data-bot="${n}"]${x}`;
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/gstatic\.com/, (r) => r.abort()); const p = await ctx.newPage();
  const esc = async () => { for (let i = 0; i < 3; i++) if (await p.$('.modal')) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } };
  await p.goto('http://localhost:8417/index.html'); await p.waitForTimeout(800); await esc();
  await p.click(B('nav', '[data-bot-route="prep"]')); await p.waitForTimeout(400);
  await p.click(B('prep-tile', '[data-bot-tile="Play an iconic"]')); await p.waitForTimeout(400);
  await p.click(B('pregen', '[data-bot-name="Lady Jessica"]')); await p.waitForTimeout(500); await esc();
  await p.click(B('nav', '[data-bot-route="table"]')); await p.waitForTimeout(500);
  await p.click(B('play-mode', '[data-bot-value="alone"]')); await p.waitForTimeout(400);
  await p.fill(B('scene-stakes'), 'Find the leak'); await p.click(B('scene-begin')); await p.waitForTimeout(700); await esc();
  await p.click(B('verb', '[data-bot-skill="communicate"]')); await p.waitForTimeout(500);
  await p.click(B('ritual-drive')); await p.waitForTimeout(300);
  await p.getByRole('button', { name: /More options/ }).first().click(); await p.waitForTimeout(500);
  const adv = p.locator('.modal summary, .modal button', { hasText: /More options|Advanced options/ }).first(); if (await adv.count()) { await adv.click(); await p.waitForTimeout(300); }
  const boxes = await p.$$eval('.modal input[type=checkbox]', (a) => a.map((b) => {
    const lab = b.getAttribute('aria-label') || (b.id && document.querySelector(`label[for="${b.id}"]`)?.textContent) || b.closest('label')?.textContent || '';
    return { name: lab.trim().slice(0, 50), visible: !!b.getBoundingClientRect().width };
  }));
  console.log('checkboxes', boxes.length, 'without a name', boxes.filter((b) => !b.name).length);
  console.log(JSON.stringify(boxes));
  await p.screenshot({ path: 'c6-more-options.png' }); await br.close();
})();
