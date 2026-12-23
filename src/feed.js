// feed.js — the Play tab: the scene screen (2026-10-13; story feed since 2026-10-07).
//
// Play and journalling are one thing: the current scene (where · who · at stake), the story so far
// (rolls written as outcome sentences, your lines as prose, oracle answers, fight and task lines),
// and "What do you do?" choices — five skill verbs plus Write · Ask (solo) · Long effort · Fight ·
// End. Ended scenes read back as chapters; threads and NPCs/places live in a drawer. A compact head
// shows who you are, the pools and anything live. No rules live here: rolls go through the ritual →
// roller.js, scene/adventure ends through combat.runLifecycle; Chaos/oracle/scene check are the
// Journal's homebrew solo tools, shown only with solo play on.

import { el, dN } from './core.js';
import { icon, sceneBand } from './icons.js';
import { medallion } from './crests.js';
import { poolsHeader } from './sheet.js';
import { openRollRitual } from './ritual.js';
import { withSpark } from './spark.js';
import { hookToScene, seedFromHook, threadChips, castChips, threadReviewBlock, applyThreadReview, addNpcToScene } from './cast.js';
import { runLifecycle, LIFECYCLE_RULES } from './combat.js';
import { askOracle, answerText, yesChanceFor, sceneCheck, chaosAfterScene, rollEvent, eventLine, threadsCard, contactsCard } from './journal.js';
import { hookCard, npcCard, rollStoryHook } from './gm.js';
import { openOracle } from './oracle.js';
import { HELP } from '../data-help.js';
import { modal, showToast, undoToast, promptModal } from './ui.js';
import { help, setAppHelp, isNovice } from './help.js';
import { startHouseWizard } from './wizard.js';
import { Settings } from './settings.js';
import {
  getFeed, appendFeed, removeFeed, restoreFeed, getRollLog, getConflict, getTasks, getJournal, getHouse,
  getStory, currentScene, beginScene, updateScene, endCurrentScene, setChaos, getCharacter, saveCharacter,
} from './store.js';
import { driveName } from './content.js';
import { DATA } from '../data.js';
import { ORACLE } from '../data-oracle.js';

const SKILL_NAME = Object.fromEntries(DATA.skills.map((s) => [s.id, s.name]));
const FEED_SHOWN = 80;

/** Merge rolls, feed events and (optionally) Journal entries into one time-ordered list. Pure. */
export function feedItems({ rolls = [], feed = [], entries = [], limit = FEED_SHOWN } = {}) {
  const all = [
    ...rolls.map((r) => ({ kind: 'roll', ts: r.ts || 0, r })),
    ...feed,
    ...entries.map((e) => ({ kind: 'entry', ts: e.ts || 0, e })),
  ].sort((a, b) => a.ts - b.ts);
  return limit ? all.slice(-limit) : all;
}

/** Session/scene counters for the head: scenes ended since the last session divider. Pure. */
export function sessionInfo(feed = []) {
  let session = 0, scene = 1;
  for (const e of feed) {
    if (e.kind === 'session') { session++; scene = 1; }
    else if (e.kind === 'scene' || e.kind === 'adventure') scene++;
  }
  return { session: Math.max(1, session), scene };
}

/** Recap of the current session (everything after the last session divider). Pure. */
export function sessionRecap(items = []) {
  let start = 0;
  items.forEach((it, i) => { if (it.kind === 'session') start = i + 1; });
  const cur = items.slice(start);
  const rolls = cur.filter((i) => i.kind === 'roll').map((i) => i.r);
  return {
    rolls: rolls.length,
    passed: rolls.filter((r) => /^Success|Automatic success/.test(r.note || '')).length,
    crits: rolls.reduce((n, r) => n + (r.dice || []).filter((v) => v === 1).length, 0),
    complications: rolls.reduce((n, r) => n + (r.complications || 0), 0),
    momentum: rolls.reduce((n, r) => n + Math.max(0, r.momentumDelta || 0), 0),
    scenes: cur.filter((i) => i.kind === 'scene').length,
    notes: cur.filter((i) => i.kind === 'note' || i.kind === 'frame').length,
  };
}
/** True when the table has been quiet long enough that this is probably a new sitting. Pure. */
export const SESSION_GAP_MS = 6 * 60 * 60 * 1000;
export function isNewSitting(items = [], now = Date.now()) {
  if (!items.length) return false;
  const last = items[items.length - 1];
  return last.kind !== 'session' && now - last.ts > SESSION_GAP_MS;
}

// ----- one contextual next step (moved from Home) -----
/** The single most useful thing to do next, or null. Pure (exported for tests). */
export function nextUpFor(c, { house, rolls, dismissed = [] } = {}) {
  const st = c.state || {};
  const stmts = Object.entries(c.driveStatements || {});
  if (c.creationInPlay && c.creationInPlay.active && !c.creationInPlay.complete)
    return { id: 'cip', text: 'Finish defining your character as you play.', action: 'Open sheet', go: 'sheet' };
  if (st.defeated) return { id: 'defeat', text: 'You are defeated — resist, stabilise or start recovery.', action: 'Open sheet', go: 'sheet' };
  const challenged = stmts.find(([, s]) => s && s.challenged);
  if (challenged) return { id: 'challenged', text: 'A drive statement is challenged — recover it when you get the chance.', action: 'Open sheet', go: 'sheet' };
  if (!rolls) return { id: 'firstRoll', text: 'Pick what you do below — the app rolls and writes the result into the story.', action: 'Roll', go: 'roll' };
  if (!house && !dismissed.includes('house')) return { id: 'house', text: 'Your group has no House yet — it’s the shared home base for your characters.', action: 'Create a House', go: 'house', dismissible: true };
  return null;
}

// ===== Scene screen (2026-10-13) =====
// Play is one scene at a time, read like a story. Top: the scene (where · who · at stake).
// Middle: what has happened — rolls written as outcome sentences, your lines as prose, oracle
// answers, fight and task progress. Bottom: "What do you do?" — five verbs, one per skill, plus
// Write · Ask (solo) · Long effort · Fight · End. Every roll goes through the ritual → roller.js,
// so the rules are unchanged; the scene only decides where the result is written.
export function renderFeed(root, c, count, rerender) {
  setAppHelp(help('firstRun', 'What do I do here?'));
  const feed = getFeed();
  const scene = currentScene();
  const all = feedItems({ rolls: getRollLog(), feed, entries: Settings.journal() ? getJournal().entries : [], limit: 0 });
  const table = Settings.get('playView') === 'table';
  const lines = scene ? all.filter((it) => sceneOf(it) === scene.id) : [];
  const compRoll = pendingComplication(lines);   // the roll whose complication still needs a name
  const list = el('ol', { class: 'story', 'aria-label': 'This scene so far', 'aria-live': 'polite' },
    ...lines.map((it, i) => el('li', { class: `story-line kind-${it.kind}`, 'data-bot': 'story-line', 'data-bot-kind': it.kind,
      ...(it.kind === 'roll' ? { 'data-bot-successes': it.r.successes, 'data-bot-momentum': it.r.momentumDelta, 'data-bot-complications': it.r.complications, 'data-bot-dice': (it.r.dice || []).join(',') } : {}) },
      ...lineBody(it, rerender, i === lines.length - 1 ? c : null, it === compRoll ? c : null))));
  root.append(...[
    head(c, count, { session: sessionInfo(feed).session, scene: scene ? scene.n : getStory().scenes.length + 1 }, rerender),
    table ? tableView(c, rerender) : null,
    scene ? sceneHeader(scene, c, rerender) : newSceneCard(c, rerender),
    scene && !table ? (lines.length ? list : el('p', { class: 'story-empty small muted' }, 'Nothing has happened yet. What do you do?')) : null,
    isNewSitting(all) && !welcomedBack ? beginCard(all, rerender) : null,
    scene && !table ? loopCard(lines, c) : null,   // right under the newest line, so the box to write in stays in view
    nextUp(c, rerender, scene),
    scene ? choices(c, rerender) : null,
  ].filter(Boolean));
  // The newest line sits just above the choices, like the page of a book you are writing.
  // …and the loop card (what to do next) sits just above the pinned choices, so it is always in view.
  requestAnimationFrame(() => { const t = root.querySelector('.loop-card') || list.lastElementChild; if (t) t.scrollIntoView({ block: 'end' }); });
}

/** Which scene a line belongs to (legacy lines have none). */
function sceneOf(it) { return it.kind === 'roll' ? it.r.sceneId : it.kind === 'entry' ? it.e.sceneId : it.sceneId; }

// ----- the scene: begin · header · read back -----
/** A draft opening from the scene keywords, for the player to edit. Pure (exported for tests).
 *  Joins: where you are → who is there → what you want → what is in the way. */
export function openingDraft({ where = '', who = '', stakes = '', hazard = '' } = {}, name = 'You') {
  const the = (t) => (/^(the|a|an)\s/i.test(t) ? t.replace(/^(The|A|An)\s/, (m) => m.toLowerCase()) : `the ${t}`);
  const lower1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const out = [];
  if (where.trim()) out.push(`${name} arrives at ${the(where.trim())}.`);
  if (who.trim()) out.push(`${who.trim()} ${isPlural(who) ? 'are' : 'is'} here.`);
  if (stakes.trim()) out.push(`${name} means to ${lower1(stakes.trim())}.`);
  if (hazard.trim()) out.push(`In the way: ${lower1(hazard.trim())}.`);
  return out.join(' ');
}

/** "is" or "are" for the Who box: a list (commas, "and") or a plural word takes "are". */
export function isPlural(who = '') {
  const t = String(who).replace(/\([^)]*\)?/g, '').trim();
  if (/,|;|&|\band\b/i.test(t)) return true;
  const last = (t.split(/\s+/).pop() || '');
  return /[^s]s$/i.test(last) || /^(people|men|women|children|folk|crowd of)$/i.test(last);
}

/** A text box that wraps and grows with its text, so long Story Hook lines show in full. */
function growBox(label, ph, rows = 1) {
  const t = el('textarea', { rows: String(rows), placeholder: ph, 'aria-label': label, class: 'grow-box' });
  const fit = () => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; };
  t.addEventListener('input', fit);
  requestAnimationFrame(fit);
  return t;
}

// Set the scene, in three steps (play-session findings 2026-12-23): 1 the keywords (yours or a
// Story Hook), 2 the opening you expect, written in your words (or joined for you, then edited),
// 3 Begin — solo players can first check whether the scene goes as that opening expects.
function newSceneCard(c, rerender) {
  const n = getStory().scenes.length + 1;
  const S = HELP.scene;
  const lab = (text) => el('span', { class: 'scene-lab small muted' }, text);
  const where = growBox('Where are you?', 'the Arrakeen palace, at night');
  const who = growBox('Who is here?', 'Gurney, two guards');
  const stakes = growBox('What is at stake?', 'the Duke’s message');
  const hazard = growBox('What is in the way?', 'a storm, a rival, a locked door (optional)');
  const opening = growBox(S.opening, 'e.g. Night. I reach the manor; its guard captain watches the gate…', 3);
  // Start from a Story Hook (Core book): fills the four fields (the Hazard goes in "in the way"), and
  // on Begin seeds a thread (Plot + Goal), the Character as an NPC and the Location as a place.
  let hook = null;
  const fire = (b) => b.dispatchEvent(new Event('input', { bubbles: true }));
  const fromHook = () => {
    hook = rollStoryHook();
    const s = hookToScene(hook);
    where.value = s.where; who.value = s.who; stakes.value = s.stakes; hazard.value = s.hazard || '';
    [where, who, stakes, hazard].forEach(fire);
  };
  const join = () => {
    const draft = openingDraft({ where: where.value, who: who.value, stakes: stakes.value, hazard: hazard.value }, (c.identity.name || 'You').split(' ')[0]);
    if (!draft) { showToast('Fill in where, who or what is at stake first.'); return; }
    opening.value = draft; fire(opening); opening.focus();
  };
  [where, who, stakes].forEach((i, k) => i.setAttribute('data-bot', ['scene-where', 'scene-who', 'scene-stakes'][k]));
  opening.setAttribute('data-bot', 'scene-opening');
  hazard.setAttribute('data-bot', 'scene-hazard');
  const begin = (check) => () => {
    if (check && !opening.value.trim()) { showToast(S.needOpening); opening.focus(); return; }
    // Drop the keyboard before the card goes away (an iPhone kept its keyboard bar up otherwise).
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    const s = hook ? hookToScene(hook) : null;
    const threadId = hook && stakes.value.trim() === s.stakes ? seedFromHook(hook) : null;
    beginScene({ where: where.value.trim(), who: who.value.trim(), stakes: stakes.value.trim(), hazard: hazard.value.trim(), threadId });
    if (opening.value.trim()) appendFeed({ kind: 'frame', text: opening.value.trim() });
    if (check) sceneCheckLine();
    rerender();
  };
  const step = (k, title) => el('p', { class: 'scene-step' }, el('span', { class: 'scene-step-n num' }, String(k)), title);
  return el('section', { class: 'card scene-new', 'data-bot': 'scene-new', 'data-bot-n': n, 'data-bot-chaos': Settings.journal() ? getJournal().chaos : '' },
    sceneBand('play'),
    el('p', { class: 'eyebrow' }, `Scene ${n}`),
    el('h2', { class: 'scene-title' }, 'Set the scene'),
    step(1, 'The keywords'),
    el('div', { class: 'cta-row' }, el('button', { class: 'chip on', 'data-bot': 'scene-hook', onclick: fromHook }, icon('d20', { size: 14 }), 'Start from a Story Hook')),
    lab('Where are you?'), withSpark(where, 'where', {}, 'Roll a place'),
    lab('Who is here?'), withSpark(who, 'who', {}, 'Roll who is here'),
    lab('What is at stake?'), withSpark(stakes, 'stakes', {}, 'Roll what is at stake'),
    lab('What is in the way? (optional)'), withSpark(hazard, 'hazard', {}, 'Roll what is in the way'),
    el('p', { class: 'small muted spark-note' }, 'Each die rolls an idea from the book’s Story Hook table. Tap it again to add homebrew words.'),
    step(2, S.opening),
    el('p', { class: 'small muted' }, S.pattern),
    el('div', { class: 'cta-row' }, el('button', { class: 'chip', 'data-bot': 'scene-join', onclick: join }, icon('pencil', { size: 14 }), S.join)),
    opening,
    step(3, 'Begin'),
    // Solo: one Begin that always rolls the scene check (play session: "So shouldn't have a choice
    // right?"); a quiet link skips it. With a GM, Begin just starts.
    Settings.journal()
      ? el('div', { class: 'cta-row' }, el('button', { class: 'btn', 'data-bot': 'scene-begin-check', onclick: begin(true) }, icon('flag', { size: 18 }), ' Begin scene'))
      : el('div', { class: 'cta-row' }, el('button', { class: 'btn', 'data-bot': 'scene-begin', onclick: begin(false) }, icon('flag', { size: 18 }), ' Begin scene')),
    Settings.journal() ? el('p', { class: 'small muted' }, `${S.soloBegin} Chaos ${getJournal().chaos}.`) : null,
    Settings.journal() ? el('button', { class: 'link-btn small', 'data-bot': 'scene-begin', onclick: begin(false) }, S.skipCheck) : null);
}

function sceneCheckLine() {
  const j = getJournal();
  const roll = dN(10);
  const outcome = sceneCheck(j.chaos, roll);
  const o = ORACLE.chaos.outcomes[outcome];
  const ev = outcome === 'interrupted' ? rollEvent(j) : null;
  appendFeed({ kind: 'check', outcome, text: `Scene check: ${o.label} — ${o.desc}`, detail: `d10 ${roll} vs Chaos ${j.chaos}`, event: ev ? eventLine(ev) : null });
}

function sceneHeader(scene, c, rerender) {
  const j = getJournal();
  return el('section', { class: 'card scene-head', 'data-bot': 'scene', 'data-bot-n': scene.n, 'data-bot-where': scene.where || '', 'data-bot-chaos': Settings.journal() ? j.chaos : '' },
    el('div', { class: 'scene-head-top' },
      el('p', { class: 'eyebrow' }, `Scene ${scene.n}`),
      Settings.journal() ? el('button', { class: 'chip', 'aria-label': `Chaos Factor ${j.chaos} — adjust`, onclick: () => chaosSheet(rerender) },
        icon('chaos', { size: 14 }), `Chaos ${j.chaos}`) : null),
    el('h2', { class: 'scene-title' }, scene.where || 'An unnamed place'),
    scene.stakes ? el('p', { class: 'scene-meta' }, el('span', { class: 'muted' }, 'At stake: '), scene.stakes) : null,
    scene.hazard ? el('p', { class: 'scene-meta' }, el('span', { class: 'muted' }, 'In the way: '), scene.hazard) : null,
    castChips(scene, c, rerender),
    threadChips(scene, rerender),
    el('div', { class: 'scene-tools' },
      el('button', { class: 'chip', onclick: () => editScene(scene, rerender) }, icon('pencil', { size: 14 }), 'Edit'),
      el('button', { class: 'chip', onclick: () => chaptersSheet() }, icon('scroll', { size: 14 }), 'Story so far'),
      el('button', { class: 'chip', onclick: () => notesDrawer(rerender) }, icon('list', { size: 14 }), 'Threads & people')));
}

function editScene(scene, rerender) {
  const f = (label, v) => { const i = el('input', { type: 'text', 'aria-label': label, placeholder: label }); i.value = v || ''; return i; };
  const where = f('Where are you?', scene.where), who = f('Who is here?', scene.who), stakes = f('What is at stake?', scene.stakes), hazard = f('What is in the way?', scene.hazard);
  const close = modal([el('h2', {}, `Scene ${scene.n}`), withSpark(where, 'where', {}, 'Roll a place'), withSpark(who, 'who', {}, 'Roll who is here'), withSpark(stakes, 'stakes', {}, 'Roll what is at stake'), withSpark(hazard, 'hazard', {}, 'Roll what is in the way'),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        updateScene(scene.id, { where: where.value.trim(), who: who.value.trim(), stakes: stakes.value.trim(), hazard: hazard.value.trim() }); close(); rerender();
      } }, 'Save'))], { sheet: true });
}

function chaosSheet(rerender) {
  const val = el('span', { class: 'pool-sheet-val num' }, String(getJournal().chaos));
  const bump = (d) => () => { setChaos(getJournal().chaos + d); val.textContent = String(getJournal().chaos); };
  modal([el('h2', {}, 'Chaos Factor'), el('p', { class: 'small' }, ORACLE.chaos.note),
    el('div', { class: 'pool-sheet-step' },
      el('button', { class: 'step-btn big', 'aria-label': 'Lower Chaos', onclick: bump(-1) }, '−'), val,
      el('button', { class: 'step-btn big', 'aria-label': 'Raise Chaos', onclick: bump(1) }, '+')),
    el('p', { class: 'small muted' }, 'Homebrew solo tool, not official rules.')], { sheet: true, onClose: rerender });
}

/** Threads and NPCs & places, folded in from the old Journal tab, plus opposition and sparks. */
function notesDrawer(rerender) {
  const box = el('div', {});
  const draw = () => { const j = getJournal(); box.replaceChildren(threadsCard(j, draw), contactsCard(j, draw),
    hookCard((h) => el('button', { class: 'btn btn-sm', onclick: () => { seedFromHook(h); showToast('Added a thread, an NPC and a place'); draw(); } }, 'Add as thread & people')),
    npcCard((n) => el('button', { class: 'btn btn-sm', onclick: () => { addNpcToScene(n); showToast(`${n.name} is here`); } }, 'Add to scene'))); };
  draw();
  modal([el('h2', {}, 'Threads & people'), box], { sheet: true, onClose: rerender });
}

/** Read back the story chapter by chapter (each ended scene is a chapter). */
function chaptersSheet() {
  const scenes = getStory().scenes;
  const all = feedItems({ rolls: getRollLog(), feed: getFeed(), entries: getJournal().entries, limit: 0 });
  const legacy = all.filter((it) => !sceneOf(it));
  const read = (title, items) => () => {
    let close = null;
    close = modal([el('h2', {}, title),
      items.length ? el('ol', { class: 'story reading' }, ...items.map((it) => el('li', { class: `story-line kind-${it.kind}` }, ...lineBody(it, null, null))))
        : el('p', { class: 'small muted' }, 'Nothing was recorded in this scene.'),
      el('div', { class: 'modal-actions' }, el('button', { class: 'btn', onclick: () => close && close() }, 'Done'))], { sheet: true });
  };
  const row = (title, sub, items) => el('li', {}, el('button', { class: 'more-row', onclick: read(title, items) },
    el('span', { class: 'more-text' }, el('strong', {}, title), el('span', { class: 'small muted' }, sub)),
    el('span', { class: 'more-chev', 'aria-hidden': 'true' }, '›')));
  modal([el('h2', {}, 'The story so far'),
    el('ul', { class: 'more-list chapters' }, ...[
      legacy.length ? row('Before chapters', `${legacy.length} earlier lines`, legacy) : null,
      ...scenes.map((sc) => {
        const items = all.filter((it) => sceneOf(it) === sc.id);
        return row(`Chapter ${sc.n} · ${sc.where || 'An unnamed place'}`,
          [sc.stakes ? `At stake: ${sc.stakes}` : null, sc.ended ? `${items.length} lines` : 'Now playing'].filter(Boolean).join(' · '), items);
      }),
    ].filter(Boolean))], { sheet: true });
}

// ----- story lines -----
/** One line of the story. `narrateFor` (the character) adds the "say what happened" box under the
 *  newest roll; read-back passes null. */
function lineBody(it, rerender, narrateFor, compFor = null) {
  if (it.kind === 'roll') return rollLine(it.r, rerender, narrateFor, compFor);
  if (it.kind === 'note' || it.kind === 'frame') {
    const del = rerender ? el('button', { class: 'fi-x', 'aria-label': 'Remove line', onclick: () => {
      const all = getFeed(); removeFeed(it.id); rerender();
      undoToast('Line removed', () => { restoreFeed(all); rerender(); });
    } }, icon('close', { size: 14 })) : null;
    return [el('p', { class: 'story-prose' + (it.kind === 'frame' ? ' frame' : '') }, it.text, del)];
  }
  if (it.kind === 'oracle') {
    return [el('p', { class: 'story-sys' }, icon('oracle', { size: 14 }), ` ${it.question ? `“${it.question}” — ` : 'Oracle — '}`,
      el('strong', { class: it.yes ? 'yes' : 'no' }, it.answer)),
    el('p', { class: 'small muted story-sub' }, `${it.tierLabel} ${it.chance}% · rolled ${it.roll} · homebrew oracle`)];
  }
  if (it.kind === 'check') {
    return [el('p', { class: 'story-sys' }, icon('chaos', { size: 14 }), ` ${it.text}`),
      it.event ? el('p', { class: 'small story-sub' }, it.event) : null,
      el('p', { class: 'small muted story-sub' }, `${it.detail} · homebrew solo tool`),
      narrateFor && rerender && checkOutcome(it) === 'altered' ? alteredBox(narrateFor, rerender) : null];
  }
  if (it.kind === 'combat' || it.kind === 'task') {
    return [el('p', { class: 'story-sys' }, icon(it.kind === 'combat' ? 'swords' : 'hourglass', { size: 14 }), ` ${it.text}`)];
  }
  if (it.kind === 'entry') {
    return [it.e.title ? el('p', { class: 'story-sys' }, icon('scroll', { size: 14 }), ` ${it.e.title}`) : null, el('p', { class: 'story-prose' }, it.e.body)];
  }
  // scene / adventure end, session start
  const label = it.kind === 'session' ? `Session · ${new Date(it.ts).toLocaleDateString()}` : it.text;
  return [el('div', { class: 'fi-divider' }, el('span', {}, label)),
    it.summary && it.summary.length ? el('details', { class: 'fi-summary' }, el('summary', { class: 'small muted' }, 'What changed'),
      el('ul', { class: 'small' }, ...it.summary.map((s) => el('li', {}, s)))) : null];
}

/** Scene check said Altered: a few twists built from the scene (homebrew), a die for more, and a box
 *  to write the changed detail into the story (play session: "Very obscure and I don't know how to
 *  continue"). */
export function alteredIdeas(ctx = {}, n = 3, rng = Math.random) {
  const pool = [...ORACLE.altered.ideas];
  const where = String(ctx.where || '').trim();
  const fill = (t) => t.replace(/\{name\}/g, ctx.name || 'You')
    .replace(/\{where\}/g, where ? (/^the\s/i.test(where) ? where.replace(/^The\s/, 'the ') : `the ${where}`) : 'this place')
    .replace(/\{who\}/g, ctx.who || 'Someone here');
  const out = [];
  while (out.length < n && pool.length) out.push(fill(pool.splice(Math.floor(rng() * pool.length), 1)[0]));
  return out.map((t) => t.charAt(0).toUpperCase() + t.slice(1));
}
function sceneCtx(c) {
  const sc = currentScene() || {};
  const who = String(sc.who || '').split(/\s*(?:,|;|\band\b)\s*/i)[0].replace(/\s*\(.*$/, '').trim();
  return { name: (c.identity.name || 'You').split(' ')[0], where: sc.where || '', who };
}
function alteredBox(c, rerender) {
  const box = growBox('What is different?', 'e.g. The riot has already started…', 2);
  box.setAttribute('data-bot', 'altered-text');
  box.classList.add('suggest');
  const ideas = el('div', { class: 'altered-ideas' });
  const deal = () => ideas.replaceChildren(...alteredIdeas(sceneCtx(c)).map((t) =>
    el('button', { class: 'chip', 'data-bot': 'altered-idea', onclick: () => { box.value = t; box.dispatchEvent(new Event('input')); box.focus(); } }, t)),
  el('button', { class: 'chip', 'aria-label': 'Other ideas', onclick: deal }, icon('d20', { size: 14 }), 'Other ideas'));
  deal();
  const post = () => { if (!box.value.trim()) { showToast('Write what is different, or tap an idea.'); return; } appendFeed({ kind: 'note', text: box.value.trim(), characterName: c.identity.name || '' }); rerender(); };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); post(); } });
  return el('div', { class: 'altered', 'data-bot': 'altered' },
    el('p', { class: 'small' }, HELP.scene.altered, el('span', { class: 'muted' }, ` · ${ORACLE.altered.note}`)),
    ideas, el('div', { class: 'narrate' }, box, el('button', { class: 'btn btn-sm', 'data-bot': 'altered-add', onclick: post }, 'Add')));
}

/** A roll as an outcome sentence (from the real result), the dice, and — under the newest roll —
 *  a box to say what happened, plus a prompt to name a complication as a trait (§3.6). */
function rollLine(r, rerender, narrateFor, compFor = null) {
  const passed = /^Success|Automatic success/.test(r.note || '');
  const who = r.characterName || 'You';
  const verb = (HELP.verbs || {})[r.skill];
  const did = r.action ? `tried to ${r.action}` : `${verb ? verb.toLowerCase() : 'tested'} (${SKILL_NAME[r.skill] || r.skill} + ${driveName(r.drive)})`;
  const facts = [`${r.successes} success${r.successes === 1 ? '' : 'es'}`, isNovice() ? `each die ${r.tn} or under succeeds` : `TN ${r.tn}`,
    r.momentumDelta ? `${r.momentumDelta > 0 ? '+' : ''}${r.momentumDelta} Momentum` : null,
    r.threatDelta ? `${r.threatDelta > 0 ? '+' : ''}${r.threatDelta} Threat` : null,
    r.complications ? `${r.complications} complication${r.complications === 1 ? '' : 's'}` : null].filter(Boolean).join(' · ');
  const out = [
    el('p', { class: 'story-roll' },
      el('span', { class: 'story-verdict ' + (passed ? 'ok' : 'bad') }, passed ? '✓' : '✗'),
      el('span', {}, el('strong', {}, who), ` ${did} — `, el('strong', { class: passed ? 'yes' : 'no' }, passed ? 'success' : 'failure'), '.')),
    el('div', { class: 'story-sub fi-dice-row' },
      el('span', { class: 'fi-dice' }, ...(r.dice || []).map((v) => el('span', { class: 'fi-die' + (v === 1 ? ' crit' : v >= 20 ? ' comp' : v <= r.tn ? ' hit' : '') }, String(v)))),
      el('span', { class: 'small muted' }, facts)),
  ];
  if (narrateFor && rerender) {
    // A box that wraps and grows, so a long sentence stays readable (it used to scroll out of sight).
    const say = growBox('Say what happened', passed ? 'Say what happened…' : 'Say how it went wrong…');
    say.classList.add('suggest');
    say.setAttribute('data-bot', 'narrate');
    const post = () => { if (!say.value.trim()) return; appendFeed({ kind: 'note', text: say.value.trim(), characterName: narrateFor.identity.name || '' }); rerender(); };
    say.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); post(); } });
    out.push(el('div', { class: 'narrate' }, withSpark(say, 'outcome', () => {
      // Result-aware idea: success / extra successes / failure, with the scene's place and first person here.
      const sc = currentScene() || {};
      const who = String(sc.who || '').split(/\s*(?:,|;|\band\b)\s*/i)[0].replace(/\s*\(.*$/, '').trim();
      return { passed, momentum: r.momentumDelta || 0, complications: r.complications || 0, name: (narrateFor.identity.name || 'You').split(' ')[0], where: sc.where || '', who };
    }, 'Stuck? Roll an idea for what happened'), el('button', { class: 'btn btn-sm', 'data-bot': 'narrate-add', onclick: post }, 'Add')));

  }
  // Name the complication stays under the roll until it is named, even after you add a line (play
  // session: the button vanished once "Say what happened" was added, so the complication was lost).
  const ch0 = compFor || narrateFor;
  if (ch0 && rerender && r.complications) out.push(el('button', { class: 'chip narrate-comp', 'data-bot': 'name-complication', onclick: async () => {
      const name = await promptModal('Name the complication — it becomes a trait on your character until it stops being true.', { placeholder: 'e.g. Twisted ankle', okLabel: 'Add trait', wrap: (i) => withSpark(i, 'complication', { skill: r.skill }, 'Roll a complication from the book') });
      if (!name) return;
      const ch = getCharacter(ch0.id) || ch0;
      saveCharacter({ ...ch, traits: [...(ch.traits || []), { name, negative: true, source: 'complication' }] });
      appendFeed({ kind: 'note', text: `Complication: ${name}.`, characterName: ch.identity.name || '' });
      rerender();
    } }, icon('plus', { size: 14 }), 'Name the complication'));
  return out;
}

/** The newest roll in the scene, if it had a complication that hasn't been named yet. Pure. */
export function pendingComplication(lines = []) {
  let k = -1;
  lines.forEach((l, i) => { if (l.kind === 'roll') k = i; });
  if (k < 0 || !(lines[k].r.complications > 0)) return null;
  return lines.slice(k + 1).some((l) => l.kind === 'note' && /^Complication:/.test(l.text || '')) ? null : lines[k];
}
/** A scene-check line's outcome; lines from before v0.148.0 carry none, so read it from the text. */
export function checkOutcome(it = {}) {
  if (it.outcome) return it.outcome;
  const o = ORACLE.chaos.outcomes;
  return Object.keys(o).find((k) => (it.text || '').startsWith(`Scene check: ${o[k].label}`)) || null;
}

// ----- the play loop: where you are and what to do next (play-session finding 2026-12-23) -----
/** Which step of the loop you are on, from the last line of the scene, and one sentence saying what
 *  to do now. Pure (exported for tests). Steps: 1 Decide · 2 Roll or Write · 3 Say what happened ·
 *  4 Ask if unsure. Deciding and choosing go together, so both light up. */
export function loopStep(lines = [], name = 'You') {
  const L = HELP.loop;
  const fill = (t) => t.replace(/\{name\}/g, name);
  const last = lines[lines.length - 1];
  const decide = (text, choices = ['roll', 'write']) => ({ lit: [1, 2], text, choices, focus: null });
  if (!last) return decide(fill(L.first));
  if (last.kind === 'roll') {
    const passed = /^Success|Automatic success/.test(last.r.note || '');
    return { lit: [3], text: fill(passed ? L.sayWin : L.sayLose) + (last.r.complications ? ` ${L.complication}` : ''), choices: [], focus: 'say' };
  }
  if (last.kind !== 'roll' && pendingComplication(lines)) return { lit: [3], text: fill(L.nameComplication), choices: [], focus: 'say' };
  if (last.kind === 'oracle') return decide(fill(L.oracle).replace('{answer}', last.answer || ''));
  if (last.kind === 'check') {
    const out = checkOutcome(last);
    if (out === 'altered') return { lit: [1, 2], text: fill(L.altered), choices: [], focus: 'altered' };
    if (out === 'interrupted') return { lit: [1, 2], text: fill(L.interrupted), choices: [], focus: null };
    return decide(fill(L.afterCheck));
  }
  // After a line you wrote (not a thread change or a complication note), also offer + Thread.
  const own = last.kind === 'note' && !/^(Thread (moved|resolved)|New thread|Complication):/.test(last.text || '');
  return decide(fill(L.next), ['roll', 'write', 'ask', ...(own ? ['thread'] : [])]);
}

function loopCard(lines, c) {
  const st = loopStep(lines, (c.identity.name || 'You').split(' ')[0]);
  return el('section', { class: 'loop-card', 'aria-label': 'What to do next', 'data-bot': 'loop', 'data-bot-step': st.lit.join(',') },
    el('ol', { class: 'loop-strip' }, ...HELP.loop.steps.map((t, i) =>
      el('li', { class: st.lit.includes(i + 1) ? 'on' : '', 'aria-current': st.lit.includes(i + 1) ? 'step' : null },
        el('span', { class: 'loop-n num' }, String(i + 1)), el('span', {}, t)))),
    el('p', { class: 'loop-text' }, st.text),
    // One row per choice instead of a run-on line of arrows (Ask only with solo play on).
    st.choices.length ? el('dl', { class: 'loop-choices small' }, ...st.choices.filter((id) => id !== 'ask' || Settings.journal())
      .flatMap((id) => [el('dt', {}, HELP.loop.choices[id][0]), el('dd', {}, HELP.loop.choices[id][1])])) : null,
    // How to pick a skill, only while you are deciding: folded away under "Which skill?", one row per skill.
    st.focus ? null : skillGuide(c));
}
let skillGuideOpen = false;   // stays open across redraws while you play
function skillGuide(c) {
  const order = ['communicate', 'move', 'battle', 'discipline', 'understand'];
  const d = el('details', { class: 'skill-guide', 'data-bot': 'skill-guide' },
    el('summary', { class: 'small' }, 'Which skill?'),
    el('p', { class: 'small muted' }, HELP.chooseSkill),
    el('dl', { class: 'skill-guide-list small' }, ...order.flatMap((id) => [
      el('dt', {}, HELP.skillActions[id]),
      el('dd', {}, el('strong', {}, HELP.verbs[id]), ` ${c.skills[id]}`)])));
  if (skillGuideOpen) d.open = true;
  d.addEventListener('toggle', () => { skillGuideOpen = d.open; });
  return d;
}

// ----- choices: what do you do? -----
const SKILL_ICO = { battle: 'swords', communicate: 'group', discipline: 'shield', move: 'up', understand: 'compass' };
function choices(c, rerender) {
  const verb = (s) => el('button', { class: 'verb', 'aria-label': `${HELP.verbs[s.id]} — ${s.name} ${c.skills[s.id]}`, 'data-bot': 'verb', 'data-bot-skill': s.id, 'data-bot-rating': c.skills[s.id],
    onclick: () => openRollRitual(c, rerender, { skill: s.id, verb: HELP.verbs[s.id] }) },
    icon(SKILL_ICO[s.id] || 'd20', { size: 20 }), el('span', { class: 'verb-name' }, HELP.verbs[s.id]),
    el('span', { class: 'verb-num num' }, String(c.skills[s.id])));
  const chip = (ico, label, fn) => el('button', { class: 'chip', 'data-bot': 'choice', 'data-bot-choice': label.toLowerCase().replace(/\s+/g, '-'), onclick: fn }, icon(ico, { size: 14 }), label);
  const go = (id) => () => { location.hash = `#/${id}`; };
  return el('nav', { class: 'choice-dock', 'aria-label': 'What do you do?' },
    el('p', { class: 'choice-q' }, 'What do you do?'),
    el('div', { class: 'verbs' }, ...DATA.skills.map(verb)),
    el('div', { class: 'choice-more' },
      chip('pencil', 'Write', () => noteSheet(c, rerender)),
      Settings.journal() ? chip('oracle', 'Ask', () => askSheet(rerender)) : null,
      Settings.oracle() ? chip('star', 'Spark', () => { openOracle(); }) : null,
      chip('hourglass', 'Long effort', go('tasks')),
      chip('swords', 'Conflict', go('conflict')),   // the Fight tile is one roll; this is a turn-by-turn conflict
      chip('flag', 'End', () => endSheet(rerender))));
}

// ----- session ritual: welcome back → recap → begin -----
let welcomedBack = false;   // "Not now" hides the card until the app reloads
function recapList(r) {
  return el('ul', { class: 'recap' },
    el('li', {}, el('strong', { class: 'num' }, String(r.rolls)), el('span', {}, 'rolls')),
    el('li', {}, el('strong', { class: 'num' }, String(r.passed)), el('span', {}, 'succeeded')),
    el('li', {}, el('strong', { class: 'num' }, String(r.crits)), el('span', {}, 'natural 1s')),
    el('li', {}, el('strong', { class: 'num' }, String(r.complications)), el('span', {}, 'complications')),
    el('li', {}, el('strong', { class: 'num' }, `+${r.momentum}`), el('span', {}, 'Momentum earned')),
    el('li', {}, el('strong', { class: 'num' }, String(r.scenes)), el('span', {}, 'scenes ended')));
}
function beginCard(items, rerender) {
  return el('section', { class: 'card begin-card' },
    el('p', { class: 'eyebrow' }, 'Welcome back'),
    el('h3', {}, 'Last time'),
    recapList(sessionRecap(items)),
    el('div', { class: 'cta-row' },
      el('button', { class: 'btn', 'data-bot': 'begin-session', onclick: () => { appendFeed({ kind: 'session' }); rerender(); } }, icon('star', { size: 18 }), ' Begin session'),
      el('button', { class: 'chip', onclick: () => { welcomedBack = true; rerender(); } }, 'Not now')));
}
/** End scene / End adventure on one sheet (play session: four dialogs in a row was too many).
 *  Solo: were you in control? (Chaos ±1, homebrew). Each open thread: No change / Moved / Resolved,
 *  plus a new one. What the rules do (§3.17). One End button → the summary with one Undo.
 *  End adventure with a scene open closes the scene too. */
function endSheetFor(kind, rerender) {
  const solo = Settings.journal();
  const scene = currentScene();
  const closesScene = !!scene;
  const askControl = solo && closesScene;
  let inControl = null;
  const ctl = askControl ? el('div', { class: 'cta-row' }) : null;
  const drawCtl = () => ctl && ctl.replaceChildren(...[[true, 'In control (−1)'], [false, 'Not in control (+1)']].map(([v, label]) =>
    el('button', { class: 'chip' + (inControl === v ? ' on' : ''), 'aria-pressed': inControl === v ? 'true' : 'false', 'data-bot': 'in-control', 'data-bot-value': v ? 'yes' : 'no',
      onclick: () => { inControl = v; drawCtl(); } }, label)));
  drawCtl();
  const threads = closesScene ? threadReviewBlock() : null;
  const rules = [closesScene ? LIFECYCLE_RULES.scene : null, kind === 'adventure' ? LIFECYCLE_RULES.adventure : null].filter(Boolean);
  const label = kind === 'adventure' ? 'End adventure' : 'End scene';
  const go = async () => {
    if (askControl && inControl == null) { showToast('Were you in control? Tap one.'); return; }
    close();
    const before = getJournal().chaos;
    const review = threads ? threads.value() : null;
    let undoReview = () => {};
    await runLifecycle(kind, rerender, {
      confirmed: true, withScene: kind === 'adventure' && closesScene,
      first: () => { if (review) undoReview = applyThreadReview(review); },
      before: () => { if (closesScene) { endCurrentScene(); if (askControl) setChaos(chaosAfterScene(before, inControl)); } },
      undo: () => { if (scene) updateScene(scene.id, { ended: false, endTs: null }); if (askControl) setChaos(before); undoReview(); },
    });
  };
  const close = modal([el('div', { class: 'end-sheet', 'data-bot': 'end-sheet', 'data-bot-kind': kind },
    el('h2', {}, kind === 'adventure' ? 'End the adventure' : 'End the scene'),
    askControl ? el('h3', { class: 'sub' }, 'Were you in control?') : null,
    askControl ? el('p', { class: 'small muted' }, `In control lowers Chaos, out of control raises it (homebrew). Chaos ${getJournal().chaos}.`) : null,
    ctl,
    threads ? el('h3', { class: 'sub' }, 'Did any thread move?') : null,
    threads ? threads.node : null,
    el('h3', { class: 'sub' }, 'What the rules do'),
    el('ul', { class: 'small end-rules' }, ...rules.map((r) => el('li', {}, r))),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', 'data-bot': 'end-go', onclick: go }, label)))], { sheet: true });
}

/** End → New session: show the recap of the session that's closing, then post the divider. */
function newSession(rerender) {
  const items = feedItems({ rolls: getRollLog(), feed: getFeed(), entries: Settings.journal() ? getJournal().entries : [] });
  const close = modal([el('h2', {}, 'Session recap'), recapList(sessionRecap(items)),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => { close(); appendFeed({ kind: 'session' }); rerender(); } }, 'Begin new session'))]);
}

// ----- table view: the one-screen alternative to the feed -----
// Character, a giant d20 and the skill numbers — no timeline. Toggled from the head (Feed / Table).
function tableView(c, rerender) {
  const drives = Object.values(c.drives || {});
  const top = drives.length ? Math.max(...drives) : 0;
  return el('section', { class: 'table-view' },
    el('button', { class: 'big-d20', 'aria-label': 'Roll a test', onclick: () => openRollRitual(c, rerender) },
      icon('d20', { size: 96 }), el('span', {}, 'Tap to roll')),
    el('div', { class: 'tv-skills' }, ...DATA.skills.map((s) => el('div', { class: 'tv-skill' },
      el('strong', { class: 'num' }, String(c.skills[s.id])), el('span', {}, s.name.slice(0, 3)),
      el('span', { class: 'tv-tn num' }, `≤${c.skills[s.id] + top}`)))),
    el('p', { class: 'small muted' }, 'Numbers under each skill: the best target number with your highest drive.'));
}

// ----- head: who · pools · live -----
function head(c, count, info, rerender) {
  const go = (id) => () => { location.hash = `#/${id}`; };
  const conflict = getConflict();
  const cType = conflict && conflict.active ? (DATA.conflictTypes.find((t) => t.id === conflict.type) || {}).name : null;
  const open = getTasks().filter((t) => t.progress < t.requirement);
  const live = [
    c.state && c.state.defeated ? el('button', { class: 'live-pill danger', onclick: go('sheet') }, icon('shield', { size: 14 }), 'Defeated') : null,
    cType ? el('button', { class: 'live-pill', onclick: go('conflict') }, icon('swords', { size: 14 }), `${cType} · Side ${conflict.currentSide.toUpperCase()} to act`) : null,
    open.length ? el('button', { class: 'live-pill', onclick: go('tasks') }, icon('hourglass', { size: 14 }),
      open.length === 1 ? `${open[0].name} ${open[0].progress}/${open[0].requirement}` : `${open.length} tasks`) : null,
  ].filter(Boolean);
  return el('section', { class: 'feed-head' },
    el('div', { class: 'feed-who' },
      el('button', { class: 'feed-medal', 'aria-label': `Open ${c.identity.name || 'character'}’s sheet`, 'data-bot': 'open-sheet', onclick: go('sheet') }, medallion(c.identity, 44)),
      el('div', { class: 'feed-id' },
        el('strong', { class: 'feed-name', 'data-bot': 'active-character', 'data-bot-id': c.id, 'data-bot-name': c.identity.name || 'Unnamed' }, c.identity.name || 'Unnamed'),
        el('span', { class: 'small muted' }, `Session ${info.session} · Scene ${info.scene}`)),
      count > 1 ? el('button', { class: 'chip', 'aria-label': `Switch character (${count})`, onclick: go('sheet') }, icon('group', { size: 14 }), String(count)) : null,
      // Feed / Table view switch (per-viewer preference).
      el('button', { class: 'chip view-chip', 'aria-pressed': Settings.get('playView') === 'table' ? 'true' : 'false',
        'aria-label': Settings.get('playView') === 'table' ? 'Show the story feed' : 'Show the table view',
        onclick: () => { Settings.set('playView', Settings.get('playView') === 'table' ? 'feed' : 'table'); rerender(); } },
        icon(Settings.get('playView') === 'table' ? 'scroll' : 'd20', { size: 14 }), Settings.get('playView') === 'table' ? 'Feed' : 'Table')),
    poolsHeader(c, rerender),
    live.length ? el('div', { class: 'live-row' }, ...live) : null);
}

function nextUp(c, rerender, scene) {
  const dismissed = Settings.get('homeDismissed') || [];
  const n = nextUpFor(c, { house: getHouse(), rolls: getRollLog().length, dismissed });
  if (!n || n.id === 'firstRoll') return null;   // the loop card says what to do next once a scene is open
  // The House is optional (solo especially): offer it during the first scene only, then it lives on Prep.
  if (n.id === 'house' && getStory().scenes.some((sc) => sc.ended)) return null;
  const go = () => n.go === 'roll' ? openRollRitual(c, rerender) : n.go === 'house' ? startHouseWizard() : (location.hash = `#/${n.go}`);
  return el('div', { class: 'feed-next' },
    icon('flag', { size: 16 }),
    el('span', { class: 'feed-next-text' }, n.text),
    el('button', { class: 'chip on', onclick: go }, n.action),
    n.dismissible ? el('button', { class: 'chip', onclick: () => { Settings.set('homeDismissed', [...dismissed, n.id]); rerender(); } }, 'Not now') : null);
}

function noteSheet(c, rerender) {
  const text = el('textarea', { rows: '3', placeholder: 'What happens? Write it in your own words.', 'aria-label': 'Story line', 'data-bot': 'note-text' });
  const post = (kind) => () => {
    if (!text.value.trim()) { showToast('Write something first'); return; }
    appendFeed({ kind, text: text.value.trim(), characterName: c.identity.name || '' });
    close(); rerender();
  };
  // Keep the scene in view: the sheet covers the scene card (play-session finding 2026-12-23).
  const sc = currentScene();
  const kw = sc ? [['Where', sc.where], ['Who', sc.who], ['At stake', sc.stakes], ['In the way', sc.hazard]].filter(([, v]) => v) : [];
  const lastLine = sc ? feedItems({ rolls: getRollLog(), feed: getFeed(), entries: [], limit: 0 }).filter((it) => sceneOf(it) === sc.id).pop() : null;
  const lastText = !lastLine ? '' : lastLine.kind === 'roll' ? `${lastLine.r.action ? `Tried to ${lastLine.r.action}` : 'A roll'} — ${/^Success|Automatic success/.test(lastLine.r.note || '') ? 'success' : 'failure'}`
    : lastLine.kind === 'oracle' ? `“${lastLine.question || 'Oracle'}” — ${lastLine.answer}` : (lastLine.text || '');
  const close = modal([el('h2', {}, 'Write the story'),
    kw.length ? el('dl', { class: 'write-scene small' }, ...kw.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])) : null,
    lastText ? el('p', { class: 'small write-last' }, el('span', { class: 'muted' }, 'Last: '), lastText) : null,
    el('p', { class: 'small muted' }, HELP.scene.pattern),
    withSpark(text, 'story', {}, 'Roll homebrew words'),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', 'data-bot': 'note-add', onclick: post('note') }, 'Add to the story'))].filter(Boolean), { sheet: true });
  setTimeout(() => text.focus(), 50);
}

function askSheet(rerender) {
  const j = getJournal();
  const q = el('input', { type: 'text', placeholder: 'Ask a yes/no question…', 'aria-label': 'Oracle question', 'data-bot': 'ask-question' });
  const ask = (tier) => () => {
    const r = askOracle(tier, j.chaos);
    appendFeed({ kind: 'oracle', question: q.value.trim(), answer: answerText(r), yes: r.yes, roll: r.roll, chance: r.chance, tierLabel: r.tierLabel });
    close(); rerender();
  };
  const close = modal([el('h2', {}, 'Ask the oracle'), q,
    el('p', { class: 'small muted' }, `How likely? (Chaos ${j.chaos}) · homebrew, not official rules`),
    el('div', { class: 'ask-tiers' }, ...ORACLE.yesNo.tiers.map((t) =>
      el('button', { class: 'btn secondary', 'data-bot': 'ask-tier', 'data-bot-tier': t.id, 'data-bot-chance': yesChanceFor(t.yes, j.chaos), onclick: ask(t) }, `${t.label} · ${yesChanceFor(t.yes, j.chaos)}%`)))], { sheet: true });
  setTimeout(() => q.focus(), 50);
}

function endSheet(rerender) {
  const row = (ico, title, sub, fn) => el('button', { class: 'intent-opt', 'data-bot': 'end-option', 'data-bot-option': title.toLowerCase().replace(/\s+/g, '-'), onclick: () => { close(); fn(); } },
    el('span', { class: 'intent-ico' }, icon(ico, { size: 22 })),
    el('span', { class: 'intent-text' }, el('strong', {}, title), el('span', { class: 'small muted' }, sub)));
  const close = modal([el('h2', {}, 'End or begin'),
    el('div', { class: 'intent' },
      row('hourglass', 'End scene', `Close this chapter. Momentum −${DATA.momentumRules.sceneDecay}, temporary assets expire.`, () => endSheetFor('scene', rerender)),
      row('flag', 'End adventure', `Closes the scene too. Determination resets, challenged statements recover, one advance can be bought.`, () => endSheetFor('adventure', rerender)),
      row('star', 'New session', 'See a recap, then start a fresh page. No rules change.', () => newSession(rerender)))],
  { sheet: true });
}
