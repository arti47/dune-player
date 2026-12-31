const { chromium } = require('playwright');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/395829359056/scratchpad/lessons2/';
const URL = 'http://localhost:8417/index.html';
const log = []; const say = (k, v) => { log.push({ k, v }); console.log(k, JSON.stringify(v)); };
const B = (n, extra = '') => `[data-bot="${n}"]${extra}`;
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route(/gstatic\.com/, (r) => r.abort());
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(URL); await p.waitForTimeout(800);
  const shot = (n) => p.screenshot({ path: OUT + n + '.png' });
  const closeDialogs = async () => { for (let i = 0; i < 3; i++) { if (await p.$('.modal')) { await p.keyboard.press('Escape'); await p.waitForTimeout(200); } } };
  // filled buttons count on current screen
  const filled = () => p.evaluate(() => [...document.querySelectorAll('#screen button, #screen a.btn, .modal button')].filter((b) => {
    const r = b.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const cs = getComputedStyle(b); const bg = cs.backgroundColor;
    if (!bg || bg === 'transparent' || bg.endsWith(', 0)')) return false;
    // filled = background differs strongly from page surface: use accent detection by class
    return b.classList.contains('btn') && !b.classList.contains('secondary') && !b.classList.contains('ghost') && !b.classList.contains('chip') && !b.classList.contains('link-btn') && !b.classList.contains('danger-btn');
  }).map((b) => b.textContent.trim().slice(0, 40)));
  const twins = () => p.evaluate(() => { const m = {}; [...document.querySelectorAll('#screen button, .modal button')].forEach((b) => { const r = b.getBoundingClientRect(); if (!r.width) return; const t = (b.getAttribute('aria-label') || b.textContent).trim(); if (t.length > 1) m[t] = (m[t] || 0) + 1; }); return Object.entries(m).filter(([, n]) => n > 1); });
  const inputsSmall = () => p.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]), textarea, select')].filter((i) => i.getBoundingClientRect().width).map((i) => ({ name: i.getAttribute('aria-label') || i.name || i.placeholder || i.id || i.className, fs: parseFloat(getComputedStyle(i).fontSize) })).filter((x) => x.fs < 16));
  const hiddenShown = () => p.evaluate(() => [...document.querySelectorAll('[hidden]')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.className || e.tagName));
  const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const wordsBeforeFirstButton = () => p.evaluate(() => { const m = document.querySelector('.modal'); if (!m) return null; const b = m.querySelector('button:not(.icon-btn):not(.help-btn)'); if (!b) return null; const range = document.createRange(); range.setStart(m, 0); range.setEndBefore(b); return range.toString().trim().split(/\s+/).filter(Boolean).length; });

  // ---- A: first screen
  await shot('a1-welcome');
  say('A first screen text', (await p.innerText('#screen')).slice(0, 600));
  say('B1 filled buttons — welcome', await filled());
  // pick Paul via prep
  await closeDialogs();
  await p.click(B('nav', '[data-bot-route="prep"]')); await p.waitForTimeout(400);
  await p.click(B('prep-tile', '[data-bot-tile="Play an iconic"]')); await p.waitForTimeout(400);
  await p.click(B('pregen', '[data-bot-name="Paul Atreides"]')); await p.waitForTimeout(500);
  await closeDialogs();
  await p.click(B('nav', '[data-bot-route="table"]')); await p.waitForTimeout(600);
  await shot('a2-mode-question');
  say('B1 filled buttons — mode question', await filled());
  await p.click(B('play-mode', '[data-bot-value="alone"]')); await p.waitForTimeout(500);
  await shot('a2-set-scene');
  say('A set-the-scene text', (await p.innerText('#screen')).slice(0, 900));
  say('B1 filled buttons — set the scene', await filled());
  say('A boxes with an idea die', await p.evaluate(() => [...document.querySelectorAll('#screen textarea, #screen input[type=text]')].map((i) => ({ box: i.getAttribute('aria-label') || i.placeholder, die: !!i.closest('.spark-wrap, .with-spark') || !!i.parentElement.querySelector('[data-bot="spark"]') }))));
  say('E1 inputs under 16px — set scene', await inputsSmall());
  // C7 typed words then reload
  const where = await p.$(B('scene-where'));
  if (where) { await where.fill('The spice silo, at dawn'); await p.waitForTimeout(300); await p.reload(); await p.waitForTimeout(800); await closeDialogs();
    if (!(await p.$(B('scene-where')))) { await p.click(B('nav', '[data-bot-route="table"]')).catch(() => {}); await p.waitForTimeout(500); }
    say('C7 Where box after reload', await p.$eval(B('scene-where'), (e) => e.value).catch(() => 'no box')); }
  // begin scene
  await p.fill(B('scene-where'), 'The spice silo, at dawn');
  await p.fill(B('scene-who'), 'Gurney Halleck');
  await p.fill(B('scene-stakes'), 'Find the saboteur');
  await p.click(B('scene-join')); await p.waitForTimeout(300);
  await p.evaluate(() => { globalThis.__pbDice = [[10, 9]]; });
  await p.click(B('scene-begin-check')); await p.waitForTimeout(700);
  await closeDialogs();
  await shot('b-scene-open');
  say('B1 filled buttons — open scene', await filled());
  say('D2 twin buttons — open scene', await twins());
  // roll
  await p.click(B('verb', '[data-bot-skill="understand"]')); await p.waitForTimeout(500);
  await shot('b-ritual');
  say('B1 filled buttons — ritual skill/drive step', await filled());
  const d = await p.$$eval(B('ritual-drive'), (a) => a.map((x) => x.getAttribute('data-bot-drive')));
  await p.click(B('ritual-drive', `[data-bot-drive="${d[0]}"]`)); await p.waitForTimeout(300);
  await p.click(B('ritual-diff', '[data-bot-value="1"]')); await p.waitForTimeout(200);
  await p.evaluate(() => { globalThis.__pbDice = [[20, 18], [20, 19]]; });
  await p.click(B('ritual-go')); await p.waitForTimeout(900);
  await shot('b-roll-result');
  say('B2 roll result buttons', await p.evaluate(() => [...document.querySelectorAll('.modal button')].filter((b) => b.getBoundingClientRect().width).map((b) => b.textContent.trim().slice(0, 40))));
  say('B4 words before first button — roll result', await wordsBeforeFirstButton());
  say('F3 roll result text', (await p.innerText('.modal')).slice(0, 700));
  await p.click(B('roll-apply')); await p.waitForTimeout(500); await closeDialogs();
  // C2 write at once: roll in log before any later tap
  say('C2 roll saved after Apply (rollLog length)', await p.evaluate(() => JSON.parse(localStorage.getItem('imperium.rollLog') || '[]').length));
  await shot('b-after-roll');
  say('B1 filled buttons — after roll', await filled());
  // C3 closing End sheet changes nothing
  const before = await p.evaluate(() => JSON.stringify([localStorage.getItem('imperium.story'), localStorage.getItem('imperium.pools'), localStorage.getItem('imperium.feed')]));
  await p.click(B('choice', '[data-bot-choice="end"]')); await p.waitForTimeout(300);
  await shot('c-end-menu');
  say('B4 words before first button — end menu', await wordsBeforeFirstButton());
  await p.click(B('end-option', '[data-bot-option="scene"]')).catch(async () => { const o = await p.$$(B('end-option')); if (o[0]) await o[0].click(); }); await p.waitForTimeout(400);
  await shot('c-end-sheet');
  say('B4 words before first button — end sheet', await wordsBeforeFirstButton());
  const ic = await p.$(B('in-control')); if (ic) { await ic.click(); await p.waitForTimeout(200); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); await closeDialogs();
  const after = await p.evaluate(() => JSON.stringify([localStorage.getItem('imperium.story'), localStorage.getItem('imperium.pools'), localStorage.getItem('imperium.feed')]));
  say('C3 End sheet closed with Escape (after picking in-control): unchanged', before === after);
  // B6 end state: defeated character — set in code (simulated)
  await p.evaluate(() => { const cs = JSON.parse(localStorage.getItem('imperium.characters')); const id = Object.keys(cs)[0] || null; const list = Array.isArray(cs) ? cs : Object.values(cs); const c = list[0]; c.state = c.state || {}; c.state.defeated = true; c.state.lastingDefeat = true; localStorage.setItem('imperium.characters', JSON.stringify(cs)); });
  await p.reload(); await p.waitForTimeout(800); await closeDialogs();
  if (!(await p.$(B('scene')))) { await p.click(B('nav', '[data-bot-route="table"]')).catch(() => {}); await p.waitForTimeout(500); }
  await shot('b6-defeated');
  say('B6 screen with a lasting-defeated character (simulated)', (await p.innerText('#screen')).slice(0, 700));
  say('B6 verbs still enabled', await p.$$eval(B('verb'), (a) => a.map((v) => !v.disabled)));
  // C1 reload mid-wizard
  await p.evaluate(() => { location.hash = '#/prep'; }); await p.waitForTimeout(400);
  await p.click(B('prep-tile', '[data-bot-tile="New character"]')).catch(() => {}); await p.waitForTimeout(500);
  await shot('c1-wizard');
  const nameBox = await p.$('.wizard input[type=text]');
  if (nameBox) { await nameBox.fill('Testa Kord'); await p.waitForTimeout(200); }
  await p.reload(); await p.waitForTimeout(900);
  await shot('c1-after-reload');
  say('C1 wizard after reload: text', (await p.innerText('body')).slice(0, 300));
  say('C1 typed name kept', await p.evaluate(() => document.body.innerHTML.includes('Testa Kord')));
  // G3 tutorial leaves nothing
  await closeDialogs();
  const keysBefore = await p.evaluate(() => JSON.stringify([localStorage.getItem('imperium.characters'), localStorage.getItem('imperium.rollLog'), localStorage.getItem('imperium.pools')]));
  await p.evaluate(() => { location.hash = '#/tutorial'; }); await p.waitForTimeout(600);
  await shot('g3-tutorial');
  say('G3 tutorial screen', (await p.innerText('#screen')).slice(0, 300));
  // E: 320px sweep
  await p.setViewportSize({ width: 320, height: 700 });
  for (const r of ['home', 'prep', 'sheet', 'rules', 'settings', 'tasks', 'conflict', 'tutorial']) {
    await p.evaluate((h) => { location.hash = '#/' + h; }, r); await p.waitForTimeout(500);
    say(`E3 320px ${r}: overflow / hidden shown / small inputs`, [await overflow(), await hiddenShown(), (await inputsSmall()).length]);
    await shot('e320-' + r);
  }
  const keysAfter = await p.evaluate(() => JSON.stringify([localStorage.getItem('imperium.characters'), localStorage.getItem('imperium.rollLog'), localStorage.getItem('imperium.pools')]));
  say('G3 tutorial visit left data unchanged', keysBefore === keysAfter);
  say('page errors', errs);
  fs.writeFileSync(OUT + 'log.json', JSON.stringify(log, null, 1));
  await br.close();
})().catch((e) => { console.error('FAILED', e); fs.writeFileSync(OUT + 'log.json', JSON.stringify(log, null, 1)); process.exit(1); });
