// report.js — "Make a problem report" (Settings → Backup & data, beside Wipe data).
//
// Builds one plain-text report of the game on this device, in a fixed order, so the player can
// hand it over when something is wrong or confusing. Nothing is ever sent anywhere: the player
// saves it as a file or copies it, and chooses where it goes. Other campaign members keep their
// names, roles and character names, but every internal id (and the join code) is replaced
// (owner's decision, 2026-12-23). The raw save at the end loads with Settings → Import JSON.

import { el, APP_VERSION } from './core.js';
import { modal, showToast } from './ui.js';
import { driveName } from './content.js';
import { DATA } from '../data.js';
import {
  listCharacters, currentCharacterId, getHouse, getPools, getTasks, getConflict, getJournal,
  getRollLog, getFeed, getStory, currentScene, exportAll,
} from './store.js';
import { getTapLog, recording, getPlaySnapshot, TAPLOG_CAP } from './taplog.js';

export const SAVE_BEGIN = '----- BEGIN IMPERIUM SAVE (load with Settings → Backup & data → Import JSON) -----';
export const SAVE_END = '----- END IMPERIUM SAVE -----';

const when = (t) => (t ? new Date(t).toLocaleString() : '—');
const skillName = (id) => DATA.skills.find((s) => s.id === id)?.name || id;
const line = (n = 1) => '\n'.repeat(n);
const head = (n, title) => `${line()}== ${n}. ${title} ==${line()}`;

/** Replace every person's internal id and the join code; keep names, roles, character names. */
export function redactSave(bundle) {
  const out = JSON.parse(JSON.stringify(bundle));
  const c = out.campaign;
  if (c && c.members) {
    const map = {};
    Object.keys(c.members).forEach((k, i) => { map[k] = `member-${i + 1}`; });
    const members = {};
    for (const [k, m] of Object.entries(c.members)) members[map[k]] = m;
    c.members = members;
    if (c.meta) {
      if (c.meta.ownerUid) c.meta.ownerUid = map[c.meta.ownerUid] || 'member-?';
      if (c.meta.joinCode) c.meta.joinCode = '[removed]';
    }
    if (c.id) c.id = 'campaign-1';
  }
  // Belt and braces: drop any key that looks like a secret wherever it appears.
  const scrub = (o) => {
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      if (/password|secret|token|apikey|api_key|auth|credential/i.test(k)) delete o[k];
      else scrub(o[k]);
    }
  };
  scrub(out);
  return out;
}

function settingsLine() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem('imperium.settings')) || {}; } catch { /* none */ }
  const { tutorial, play, homeDismissed, ...rest } = s;
  return JSON.stringify(rest);
}

function characterBlock(c, current) {
  const out = [];
  out.push(`-- ${c.identity?.name || 'Unnamed'}${c.id === current ? ' (playing now)' : ''} --`);
  out.push(`Archetype: ${c.identity?.archetype || '—'} · Faction: ${c.identity?.factionTemplate || 'none'} · House role: ${c.identity?.houseRole || '—'}`);
  out.push(`Skills: ${Object.entries(c.skills || {}).map(([k, v]) => `${skillName(k)} ${v}`).join(', ')}`);
  out.push(`Drives: ${Object.entries(c.drives || {}).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${driveName(k)} ${v}`).join(', ')}`);
  for (const [k, st] of Object.entries(c.driveStatements || {})) {
    if (st && st.text) out.push(`  Statement (${driveName(k)})${st.challenged ? ' [CHALLENGED]' : ''}: ${st.text}`);
  }
  out.push(`Focuses: ${(c.focuses || []).map((f) => `${f.name} (${skillName(f.skill)})`).join(', ') || '—'}`);
  out.push(`Talents: ${(c.talents || []).map((t) => t.name + (t.skill ? ` (${skillName(t.skill)})` : t.drive ? ` (${driveName(t.drive)})` : t.category ? ` (${t.category})` : '')).join(', ') || '—'}`);
  out.push(`Traits: ${(c.traits || []).map((t) => t.name + (t.negative ? ' [negative]' : '')).join(', ') || '—'}`);
  out.push(`Assets: ${(c.assets || []).map((a) => `${a.name} Q${a.quality ?? 0}${a.permanent === false ? ' [temporary]' : ''}`).join(', ') || '—'}`);
  out.push(`Determination: ${c.determination ?? 0}`);
  out.push(`Ambition: ${c.identity?.ambition || '—'}`);
  const st = c.state || {};
  out.push(`State: defeat ${st.defeatTrack?.progress ?? 0}/${st.defeatTrack?.req ?? 0}${st.defeated ? ' DEFEATED' : ''}${st.lastingDefeat ? ' (lasting)' : ''}${st.resistUsedThisScene ? ' · Resist used this scene' : ''}${st.stabilized ? ' · stabilised' : ''}`);
  const adv = c.advancement || {};
  out.push(`Advancement: ${adv.points ?? 0} points · ${adv.advancesPurchasedThisAdventure ?? 0} advance(s) bought this adventure`);
  if (c.creationInPlay?.active && !c.creationInPlay.complete) out.push('Creation in play: still being defined');
  if (c.notes) out.push(`Notes: ${c.notes}`);
  return out.join('\n');
}

function rollText(r) {
  const who = r.characterName || r.by || 'Someone';
  const what = r.action ? ` — “${r.action}”` : '';
  const deltas = [r.momentumDelta ? `Momentum ${r.momentumDelta > 0 ? '+' : ''}${r.momentumDelta}` : '', r.threatDelta ? `Threat ${r.threatDelta > 0 ? '+' : ''}${r.threatDelta}` : '', r.complications ? `${r.complications} complication(s)` : ''].filter(Boolean).join(', ');
  return `${who}: ${skillName(r.skill)} + ${driveName(r.drive)} (TN ${r.tn})${what} · dice [${(r.dice || []).join(', ')}] · ${r.successes ?? '?'} success(es)${deltas ? ` · ${deltas}` : ''}${r.note ? ` · ${r.note}` : ''}`;
}

function storyLine(it) {
  const t = `[${when(it.ts)}] `;
  switch (it.kind) {
    case 'roll': return `${t}YOU ROLLED — ${rollText(it.r)}`;
    case 'entry': return `${t}JOURNAL — ${it.e.title ? `${it.e.title}: ` : ''}${it.e.body || ''}`;
    case 'note': return `${t}YOU WROTE — ${it.text || ''}`;
    case 'frame': return `${t}SCENE SET — ${it.text || ''}`;
    case 'oracle': return `${t}THE GAME ANSWERED — ${it.question ? `“${it.question}” → ` : ''}${it.answer || it.text || ''}${it.roll ? ` (rolled ${it.roll})` : ''}`;
    case 'check': return `${t}SCENE CHECK — ${it.text || it.detail || ''}${it.event ? ` · ${typeof it.event === 'string' ? it.event : JSON.stringify(it.event)}` : ''}`;
    case 'scene': case 'adventure': return `${t}${it.kind === 'scene' ? 'SCENE ENDED' : 'ADVENTURE ENDED'}${it.summary?.length ? ` — ${it.summary.join('; ')}` : ''}`;
    case 'session': return `${t}NEW SESSION${it.text ? ` — ${it.text}` : ''}`;
    case 'combat': return `${t}FIGHT — ${it.text || ''}`;
    case 'task': return `${t}LONG EFFORT — ${it.text || ''}`;
    default: return `${t}${(it.kind || 'event').toUpperCase()} — ${it.text || JSON.stringify(it)}`;
  }
}

/** The whole report, as plain text. `problem` is what the player typed (may be empty). */
export function buildReport(problem = '') {
  const parts = [];
  const rec = recording();
  const taps = getTapLog();
  const current = currentCharacterId();
  const chars = listCharacters();

  parts.push('IMPERIUM PLAYER — PROBLEM REPORT');
  parts.push('Made on this device and sent nowhere; the player chose where it went.');

  parts.push(head(1, 'What the player wrote'));
  parts.push(problem.trim() || '(left empty)');

  parts.push(head(2, 'App and device'));
  parts.push(`App version: ${APP_VERSION}`);
  parts.push(`Made: ${new Date().toString()}`);
  parts.push(`Browser/device: ${navigator.userAgent}`);
  parts.push(`Screen: ${screen.width}×${screen.height} · window ${innerWidth}×${innerHeight} · pixel ratio ${devicePixelRatio}`);
  parts.push(`Settings: ${settingsLine()}`);
  parts.push(`Record my taps: ${rec ? 'ON' : 'off'}${!rec && taps.length ? ` (an earlier recording of ${taps.length} entries is included)` : ''}`);

  parts.push(head(3, 'The Play screen, as last seen'));
  const snap = getPlaySnapshot();
  if (!snap) parts.push('Not seen since the app was opened. (Open Play once, then make the report, to include it.)');
  else {
    parts.push(`${snap.title} (#/${snap.route}), seen ${when(snap.at)}`);
    if (snap.headings.length) parts.push(`Headings: ${snap.headings.join(' | ')}`);
    parts.push('Buttons (label — look):');
    snap.buttons.forEach((b) => parts.push(`  • ${b.label} — ${b.tier}${b.disabled ? ', disabled' : ''}`));
  }

  parts.push(head(4, 'Screen before Settings'));
  if (!taps.length) parts.push('Not recorded (Record my taps was off).');
  else {
    const screens = taps.filter((e) => e.kind === 'screen');
    const lastSettings = screens.map((e) => /#\/settings\)/.test(e.text)).lastIndexOf(true);
    const before = lastSettings > 0 ? screens[lastSettings - 1] : screens[screens.length - 1];
    parts.push(before ? `${before.text} at ${when(before.t)}` : 'None recorded.');
  }

  parts.push(head(5, 'Errors'));
  if (!taps.length) parts.push('Not recorded (Record my taps was off).');
  else {
    const errs = taps.filter((e) => e.kind === 'error');
    parts.push(errs.length ? errs.map((e) => `[${when(e.t)}] ${e.text}`).join('\n') : 'None while recording.');
  }

  parts.push(head(6, `Characters (${chars.length})`));
  parts.push(chars.length ? chars.map((c) => characterBlock(c, current)).join('\n\n') : 'No characters yet.');

  parts.push(head(7, 'The game now'));
  const pools = getPools();
  const sc = currentScene();
  const journal = getJournal();
  const tasks = getTasks();
  const cf = getConflict();
  const house = getHouse();
  const scenes = getStory().scenes;
  parts.push(`Momentum ${pools.momentum ?? 0} · Threat ${pools.threat ?? 0}`);
  parts.push(sc && !sc.ended
    ? `Scene ${sc.n} open — Where: ${sc.where || '—'} · Who: ${sc.who || '—'} · At stake: ${sc.stakes || '—'}${sc.hazard ? ` · Hazard: ${sc.hazard}` : ''}`
    : `No scene open (${scenes.length} scene${scenes.length === 1 ? '' : 's'} played).`);
  const open = (journal.threads || []).filter((t) => t.status !== 'resolved');
  parts.push(`Open threads: ${open.length ? open.map((t) => t.title).join('; ') : 'none'}`);
  parts.push(`People & places: ${(journal.contacts || []).map((c) => `${c.name} (${c.type})`).join('; ') || 'none'}`);
  parts.push(`Chaos Factor (homebrew solo): ${journal.chaos ?? '—'}`);
  parts.push(`Long efforts: ${tasks.length ? tasks.map((t) => `${t.name} ${t.progress}/${t.requirement}`).join('; ') : 'none'}`);
  parts.push(cf && cf.active
    ? `Conflict: ${cf.type}, round ${cf.round}, Side ${String(cf.currentSide).toUpperCase()} to act — ${(cf.combatants || []).map((x) => `${x.name} (${x.side.toUpperCase()}) ${x.defeatTrack?.progress ?? 0}/${x.defeatTrack?.req ?? 0}${x.defeated ? ' DEFEATED' : ''}`).join(', ')}`
    : 'Conflict: none');
  parts.push(house ? `House: ${house.name} (${house.type})` : 'House: none');

  const rolls = getRollLog().slice().reverse();   // stored newest-first
  const items = (() => {
    const all = [...rolls.map((r) => ({ kind: 'roll', ts: r.ts || 0, r })), ...getFeed(), ...(journal.entries || []).map((e) => ({ kind: 'entry', ts: e.ts || 0, e }))];
    return all.sort((a, b) => a.ts - b.ts);
  })();
  parts.push(head(8, `The story so far, oldest first (${items.length} lines)`));
  parts.push(items.length ? items.map(storyLine).join('\n') : 'Nothing yet.');

  parts.push(head(9, `Every roll kept, oldest first (${rolls.length})`));
  parts.push(rolls.length ? rolls.map((r) => `[${when(r.ts)}] ${rollText(r)}`).join('\n') : 'No rolls yet.');

  parts.push(head(10, 'Screens and taps'));
  if (!taps.length) parts.push('Not recorded (Record my taps was off).');
  else parts.push(`${taps.length} of at most ${TAPLOG_CAP}, oldest first. Typed text is never recorded.\n` + taps.map((e) => `[${when(e.t)}] ${e.kind.toUpperCase()}: ${e.text}`).join('\n'));

  parts.push(head(11, 'Raw save of this game'));
  parts.push('This app keeps one game per device, so there are no other saved games to list.');
  parts.push('Party members keep their names; their ids and the join code are replaced.');
  parts.push(SAVE_BEGIN);
  parts.push(JSON.stringify(redactSave(exportAll()), null, 1));
  parts.push(SAVE_END);
  return parts.join('\n') + '\n';
}

function download(text) {
  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const a = el('a', { href: url, download: `imperium-problem-report-${stamp}.txt` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The dialog: one optional box, then Save as a file or Copy it all. */
export function openReportDialog() {
  const box = el('textarea', { rows: 4, id: 'report-problem', 'aria-label': 'What is the problem? (optional)', placeholder: 'e.g. I pressed End scene and Momentum went to 0' });
  const status = el('p', { class: 'small', role: 'status', 'aria-live': 'polite' });
  const save = el('button', { class: 'btn', 'data-bot': 'report-save', onclick: () => {
    download(buildReport(box.value));
    status.textContent = 'Saved. Look in your downloads for imperium-problem-report.';
    showToast('Report saved as a file');
  } }, 'Save as a file');
  const copy = el('button', { class: 'btn secondary', 'data-bot': 'report-copy', onclick: async () => {
    const text = buildReport(box.value);
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      status.textContent = 'Copied. Paste it wherever you like.';
      showToast('Report copied');
    } catch {
      status.textContent = 'Copying didn’t work on this device. What you typed is kept — tap Save as a file instead.';
      save.focus();
    }
  } }, 'Copy it all');
  const close = modal([
    el('h3', {}, 'Make a problem report'),
    el('label', { class: 'field', for: 'report-problem' }, el('span', {}, 'What is the problem? (optional)')),
    box,
    el('p', { class: 'small muted' }, 'Nothing is sent anywhere. The report stays on this device until you save or copy it, and you choose where it goes.'),
    status,
    el('div', { class: 'modal-actions report-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Close'), copy, save),
  ]);
}
