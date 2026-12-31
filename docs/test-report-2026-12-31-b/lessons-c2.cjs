const { chromium } = require('playwright');
(async () => {
  const br = await chromium.launch(); const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/gstatic\.com/, (r) => r.abort()); const p = await ctx.newPage();
  await p.goto('http://localhost:8417/index.html'); await p.waitForTimeout(700);
  // names with nicknames / generated sentences
  const r = await p.evaluate(async () => { const f = await import('./src/feed.js'); const c = await import('./src/core.js');
    return { draft: f.openingDraft({ where: 'the spice silo', who: 'Gurney', stakes: 'find the saboteur', hazard: 'a sandstorm' }, 'Joruna "Skinflint" Vey'),
             call: c.callName('Joruna "Skinflint" Vey'), call2: c.callName("Lady Margot d'Arcy") }; });
  console.log('F1/F2', JSON.stringify(r));
  await p.keyboard.press('Escape');
  await p.evaluate(() => { location.hash = '#/prep'; }); await p.waitForTimeout(400);
  await p.click('[data-bot="prep-tile"][data-bot-tile="Play an iconic"]'); await p.waitForTimeout(400);
  await p.click('[data-bot="pregen"][data-bot-name="Paul Atreides"]'); await p.waitForTimeout(500);
  await p.keyboard.press('Escape');
  await p.click('[data-bot="nav"][data-bot-route="table"]'); await p.waitForTimeout(500);
  await p.click('[data-bot="play-mode"][data-bot-value="alone"]'); await p.waitForTimeout(400);
  await p.fill('[data-bot="scene-where"]', 'The silo'); await p.click('[data-bot="scene-join"]');
  await p.evaluate(() => { globalThis.__pbDice = [[10, 9]]; }); await p.click('[data-bot="scene-begin-check"]'); await p.waitForTimeout(600);
  await p.keyboard.press('Escape');
  await p.click('[data-bot="verb"][data-bot-skill="move"]'); await p.waitForTimeout(400);
  const d = await p.$$eval('[data-bot="ritual-drive"]', (a) => a.map((x) => x.getAttribute('data-bot-drive')));
  await p.click(`[data-bot="ritual-drive"][data-bot-drive="${d[0]}"]`); await p.click('[data-bot="ritual-diff"][data-bot-value="1"]');
  await p.evaluate(() => { globalThis.__pbDice = [[20, 1], [20, 2]]; }); await p.click('[data-bot="ritual-go"]'); await p.waitForTimeout(800);
  console.log('result shown', !!(await p.$('[data-bot="roll-result"]')), 'rollLog before reload', await p.evaluate(() => (JSON.parse(localStorage.getItem('imperium.rollLog') || '[]')).length));
  await p.screenshot({ path: 'c2-result-open.png' });
  await p.reload(); await p.waitForTimeout(900);
  console.log('after reload: result dialog', !!(await p.$('[data-bot="roll-result"]')), 'rollLog', await p.evaluate(() => (JSON.parse(localStorage.getItem('imperium.rollLog') || '[]')).length), 'story rolls', await p.$$eval('[data-bot="story-line"][data-bot-kind="roll"]', (a) => a.length).catch(() => 'n/a'));
  await p.screenshot({ path: 'c2-after-reload.png' }); await br.close();
})();
