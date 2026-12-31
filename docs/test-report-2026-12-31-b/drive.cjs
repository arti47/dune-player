// Playtest driver: one sequence of steps per invocation, state kept in a persistent
// browser profile (fresh, in the scratchpad). Finds controls by VISIBLE text only.
// Usage: node drive.js "tap:Label" "fill:Field label=text" "shot:NN-name" "state" ...
//   tap:Label        press the visible control whose text is Label (exact, then starts-with, then contains)
//   tap:Label#2      the 2nd match
//   fill:Label=text  fill the field whose visible label/placeholder is Label
//   select:Label=Option   choose an option in the select labelled Label
//   check:Label      tick a checkbox/radio by its label text
//   key:Enter        press a key
//   scroll:top|bottom
//   wait:ms
//   shot:NN-name     screenshot into the evidence folder
//   state            print what a player can see
// No dice hook, no state set in code.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const EVID = __dirname;
const PROFILE = process.env.PROFILE || '/tmp/claude-0/s/395829359056/scratchpad/profile';
const URL = 'http://localhost:8417/index.html';
const LOG = path.join(EVID, 'raw-log.txt');
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };

(async () => {
  const fresh = !fs.existsSync(PROFILE);
  const ctx = await chromium.launchPersistentContext(PROFILE, { viewport: { width: 390, height: 844 } });
  await ctx.route(/gstatic\.com/, (r) => r.abort());
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log(`[console ${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => log(`[pageerror] ${e.message}`));
  log(`\n=== ${new Date().toISOString()} ${process.argv.slice(2).join(' | ')}`);
  const LAST = path.join(PROFILE, '..', 'last-url.txt');
  await page.goto(fs.existsSync(LAST) ? fs.readFileSync(LAST, 'utf8') : URL);
  await page.waitForTimeout(900);

  const visibleCandidates = async (label) => page.evaluate((label) => {
    const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[aria-hidden="true"]'); };
    const modals = [...document.querySelectorAll('.modal, [role=dialog], dialog[open]')].filter(vis);
    const scope = modals.length ? modals[modals.length - 1] : document;
    const sel = 'button, a, [role=button], [role=tab], [role=radio], [role=option], summary, label, .chip, [tabindex="0"]';
    const els = [...scope.querySelectorAll(sel)].filter(vis).filter((e) => !e.disabled);
    const txt = (e) => (e.innerText || e.getAttribute('aria-label') || e.value || '').replace(/\s+/g, ' ').trim();
    const norm = (s) => s.toLowerCase();
    const L = norm(label);
    const exact = els.filter((e) => norm(txt(e)) === L || norm(e.getAttribute('aria-label') || '') === L);
    const starts = els.filter((e) => norm(txt(e)).startsWith(L));
    const cont = els.filter((e) => norm(txt(e)).includes(L));
    const pick = exact.length ? exact : starts.length ? starts : cont;
    document.querySelectorAll('[data-pt]').forEach((e) => e.removeAttribute('data-pt'));
    pick.forEach((e, i) => e.setAttribute('data-pt', String(i + 1)));
    return pick.map(txt);
  }, label);

  for (const step of process.argv.slice(2)) {
    const [cmd, ...rest] = step.split(':'); const arg = rest.join(':');
    try {
      if (cmd === 'tap') {
        let [label, n] = arg.split('#'); n = Number(n || 1);
        const found = await visibleCandidates(label);
        if (!found.length) { log(`!! tap: no visible control "${label}"`); continue; }
        await page.locator(`[data-pt="${n}"]`).first().scrollIntoViewIfNeeded();
        await page.locator(`[data-pt="${n}"]`).first().click({ timeout: 4000 });
        log(`tapped "${found[n - 1]}"${found.length > 1 ? ` (${found.length} matches)` : ''}`);
        await page.waitForTimeout(500);
      } else if (cmd === 'fill' || cmd === 'select') {
        const i = arg.indexOf('='); const label = arg.slice(0, i); const val = arg.slice(i + 1);
        const id = await page.evaluate((label) => {
          const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
          const modals = [...document.querySelectorAll('.modal, [role=dialog], dialog[open]')].filter(vis);
          const scope = modals.length ? modals[modals.length - 1] : document;
          const fields = [...scope.querySelectorAll('input, textarea, select')].filter(vis);
          const L = label.toLowerCase();
          const labelOf = (f) => {
            const parts = [];
            if (f.labels) for (const l of f.labels) parts.push(l.innerText);
            parts.push(f.getAttribute('aria-label') || '', f.placeholder || '');
            const lb = f.getAttribute('aria-labelledby'); if (lb) lb.split(' ').forEach((x) => { const e = document.getElementById(x); if (e) parts.push(e.innerText); });
            const prev = f.closest('label, .field, .row, div'); if (prev) parts.push((prev.innerText || '').slice(0, 120));
            return parts.join(' | ').toLowerCase();
          };
          document.querySelectorAll('[data-pf]').forEach((e) => e.removeAttribute('data-pf'));
          let f = fields.find((x) => labelOf(x).split(' | ').some((p) => p.trim() === L)) || fields.find((x) => labelOf(x).includes(L));
          if (L === '*') f = fields.find((x) => x.tagName !== 'SELECT' && !x.value) || fields[0];
          if (!f) return null; f.setAttribute('data-pf', '1'); return f.tagName;
        }, label);
        if (!id) { log(`!! ${cmd}: no field "${label}"`); continue; }
        const loc = page.locator('[data-pf="1"]');
        if (id === 'SELECT') {
          const opts = await loc.evaluate((s) => [...s.options].map((o) => o.text));
          const o = opts.find((t) => t === val) || opts.find((t) => t.toLowerCase().startsWith(val.toLowerCase())) || opts.find((t) => t.toLowerCase().includes(val.toLowerCase()));
          if (!o) { log(`!! select: no option "${val}" in [${opts.join(' / ')}]`); continue; }
          await loc.selectOption({ label: o }); log(`selected "${o}" in "${label}"`);
        } else { await loc.fill(val); await loc.dispatchEvent('input'); log(`filled "${label}" = ${val}`); }
        await page.waitForTimeout(350);
      } else if (cmd === 'check') {
        const found = await visibleCandidates(arg);
        if (!found.length) { log(`!! check: none "${arg}"`); continue; }
        await page.locator('[data-pt="1"]').first().click(); log(`checked "${found[0]}"`); await page.waitForTimeout(350);
      } else if (cmd === 'key') { await page.keyboard.press(arg); log(`key ${arg}`); await page.waitForTimeout(400); }
      else if (cmd === 'scroll') { await page.evaluate((a) => { const m = [...document.querySelectorAll('.modal')].pop(); const t = m || document.scrollingElement; t.scrollTop = a === 'top' ? 0 : 1e6; }, arg); await page.waitForTimeout(300); }
      else if (cmd === 'wait') await page.waitForTimeout(Number(arg));
      else if (cmd === 'shot') { await page.screenshot({ path: path.join(EVID, arg + '.png'), fullPage: false }); log(`shot ${arg}.png`); }
      else if (cmd === 'full') { await page.screenshot({ path: path.join(EVID, arg + '.png'), fullPage: true }); log(`full shot ${arg}.png`); }
      else if (cmd === 'state') {
        const s = await page.evaluate(() => {
          const vis = (e) => { const r = e.getBoundingClientRect(); const st = getComputedStyle(e); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && !e.closest('[aria-hidden="true"]'); };
          const modals = [...document.querySelectorAll('.modal, [role=dialog], dialog[open]')].filter(vis);
          const scope = modals.length ? modals[modals.length - 1] : document.querySelector('#screen') || document.body;
          const t = (e) => (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
          const text = (scope.innerText || '').replace(/\n{2,}/g, '\n').slice(0, 3500);
          const btns = [...scope.querySelectorAll('button, a, [role=tab], summary')].filter(vis).map((b) => (b.disabled ? '(off)' : '') + t(b)).filter(Boolean);
          const fields = [...scope.querySelectorAll('input, textarea, select')].filter(vis).map((f) => `${f.tagName.toLowerCase()}[${f.type || ''}] "${(f.labels && f.labels[0] && f.labels[0].innerText) || f.getAttribute('aria-label') || f.placeholder || ''}" = ${f.tagName === 'SELECT' ? f.options[f.selectedIndex]?.text + ' {' + [...f.options].map((o) => o.text).join(' / ') + '}' : f.type === 'checkbox' || f.type === 'radio' ? f.checked : f.value}`);
          return { hash: location.hash, modal: modals.length, title: document.querySelector('#app-title, .app-title, header h1')?.innerText, text, btns: [...new Set(btns)], fields };
        });
        log(`--- STATE ${s.hash} modal=${s.modal} title=${s.title}\n${s.text}\n[controls] ${s.btns.join(' || ')}\n[fields] ${s.fields.join('\n  ')}`);
      } else log(`?? unknown step ${step}`);
    } catch (e) { log(`!! ${step}: ${e.message.split('\n')[0]}`); }
  }
  fs.writeFileSync(path.join(PROFILE, '..', 'last-url.txt'), page.url());
  await ctx.close();
})();
