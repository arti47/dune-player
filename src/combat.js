// combat.js — Phase 4 in-play systems. Currently: the scene/adventure lifecycle engine
// (§3.17) — the app owns these events. The shared conflict tracker (5 types, zones,
// initiative passing, defeat flow) and the generic extended-task tracker land alongside.
//
// Lifecycle (§3.17):
//   End scene   — Momentum −1; temporary assets expire (permanent === false); Resist Defeat resets.
//   End adventure — Determination resets to start (1 + bonus talents, cap 3); challenged drive
//                   statements recover; the advance-purchase gate resets; temp assets expire.
// Both apply immediately with a summary + one-step Undo (snapshot/restore).

import { el, uid, d20, callName } from './core.js';
import { modal, showToast, showActionToast, confirmModal, promptModal, undoToast, actionChip } from './ui.js';
import { HELP } from '../data-help.js';
import {
  getPools, savePools, listCharacters, currentCharacterId, setCurrentCharacterId, getCharacter, saveCharacter, getTasks, saveTasks, getConflict, saveConflict, appendFeed, removeFeed, getRollLog,
} from './store.js';
import { clampMomentum, clampDetermination, hasSupportingStatement } from './derived.js';
import { cite } from './cite.js';
import { help, helpFrom, isNovice } from './help.js';
import { icon, emptyState } from './icons.js';
import { expansionNpcs, driveName } from './content.js';
import { evaluateDice } from './roller.js';
import { openRollRitual } from './ritual.js';
import { DATA } from '../data.js';
import { NPCS } from '../data-npcs.js';
import { Settings } from './settings.js';

/** A compact −/value/+ stepper (local copy; combat.js has no sheet import). */
function stepper(value, onChange, { min = 0, max = 99, label = '', bot = null } = {}) {
  const tag = (dir) => (bot ? { 'data-bot': bot, 'data-bot-dir': dir } : {});
  const dec = el('button', { class: 'step-btn', 'aria-label': `Decrease ${label}`, ...tag('down'), onclick: () => onChange(Math.max(min, value - 1)) }, '−');
  const inc = el('button', { class: 'step-btn', 'aria-label': `Increase ${label}`, ...tag('up'), onclick: () => onChange(Math.min(max, value + 1)) }, '+');
  if (value <= min) dec.disabled = true;
  if (value >= max) inc.disabled = true;
  return el('div', { class: 'stepper' }, dec, el('span', { class: 'stat-val' }, String(value)), inc);
}

/** Determination at the start of an adventure: 1 + any bonusDeterminationAtStart talents, cap 3. */
export function startAdventureDetermination(character) {
  let base = DATA.determination.startPerAdventure;
  for (const owned of character.talents || []) {
    const def = DATA.talents.find((d) => d.name === owned.name);
    if (def?.auto?.type === 'bonusDeterminationAtStart') base += def.auto.count || 0;
  }
  return clampDetermination(base);
}

function snapshot() {
  return {
    pools: { ...getPools() },
    chars: listCharacters().map((c) => JSON.parse(JSON.stringify(c))),
  };
}
function restore(snap) {
  savePools(snap.pools);
  snap.chars.forEach((c) => saveCharacter(c));
}

/** End of scene (§3.17). Returns { summary:[…], undo }. */
export function endScene() {
  const snap = snapshot();
  const pools = getPools();
  const newMomentum = clampMomentum(pools.momentum - DATA.momentumRules.sceneDecay);
  savePools({ ...pools, momentum: newMomentum });

  let tempExpired = 0, resistReset = 0, challengedRemaining = 0;
  for (const c of listCharacters()) {
    const kept = (c.assets || []).filter((a) => a.permanent !== false);   // only explicit temp assets expire
    const removed = (c.assets || []).length - kept.length;
    const hadResist = !!c.state?.resistUsedThisScene;
    challengedRemaining += Object.values(c.driveStatements || {}).filter((s) => s.challenged).length;
    if (removed || hadResist) {
      saveCharacter({ ...c, assets: kept, state: { ...c.state, resistUsedThisScene: false } });
      tempExpired += removed;
      if (hadResist) resistReset += 1;
    }
  }

  const summary = [
    // "0 → 0" read as an error (understanding test): say it plainly when nothing changed.
    pools.momentum === newMomentum ? `Momentum ${newMomentum} (already empty, nothing lost)` : `Momentum ${pools.momentum} → ${newMomentum}`,
    tempExpired ? `${tempExpired} temporary asset${tempExpired === 1 ? '' : 's'} expired` : 'No temporary assets to expire',
    resistReset ? `Resist Defeat reset for ${resistReset} character${resistReset === 1 ? '' : 's'}` : null,
    challengedRemaining ? `Reminder: ${challengedRemaining} challenged statement${challengedRemaining === 1 ? '' : 's'} may recover on reflection` : null,
  ].filter(Boolean);
  return { summary, undo: () => restore(snap) };
}

/** End of adventure (§3.17): wrap up + reset for the next adventure. Returns { summary, undo }. */
export function endAdventure() {
  const snap = snapshot();
  let recovered = 0, tempExpired = 0;
  const detLines = [];
  for (const c of listCharacters()) {
    const stmts = { ...(c.driveStatements || {}) };
    let rec = 0;
    for (const k of Object.keys(stmts)) if (stmts[k].challenged) { stmts[k] = { ...stmts[k], challenged: false }; rec += 1; }
    const kept = (c.assets || []).filter((a) => a.permanent !== false);
    tempExpired += (c.assets || []).length - kept.length;
    recovered += rec;
    saveCharacter({
      ...c, driveStatements: stmts, assets: kept,
      determination: (detLines.push(`${c.identity.name || 'Unnamed'}: Determination ${c.determination} → ${startAdventureDetermination(c)}`), startAdventureDetermination(c)),
      state: { ...c.state, resistUsedThisScene: false },
      // Advances are bought between adventures (DATA.advancement.betweenAdventuresOnly, Q5): the
      // window opens here and closes when the next scene begins (store.beginScene).
      advancement: { ...c.advancement, advancesPurchasedThisAdventure: 0, betweenAdventures: true },
    });
  }
  const summary = [
    // Each character's new value, not just "reset" (test 2026-12-31 R16).
    ...(detLines.length ? detLines : [`Determination reset to start (cap ${DATA.determination.cap})`]),
    recovered ? `${recovered} challenged statement${recovered === 1 ? '' : 's'} recovered` : 'No challenged statements to recover',
    'Each character may now buy 1 advance (Character → Advancement), until the next scene begins',
    tempExpired ? `${tempExpired} temporary asset${tempExpired === 1 ? '' : 's'} expired` : null,
  ].filter(Boolean);
  return { summary, undo: () => restore(snap) };
}

// ---------- UI: the lifecycle card on the sheet ----------
function showSummary(title, summary, undo, onChange) {
  let undone = false;
  const close = modal([
    el('h2', {}, title),
    el('ul', { 'data-bot': 'lifecycle-summary', 'data-bot-kind': title }, ...summary.map((s) => el('li', { class: 'small', 'data-bot': 'lifecycle-line' }, s))),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', 'data-bot': 'lifecycle-undo', onclick: () => {
        if (!undone) { undo(); undone = true; onChange && onChange(); showToast('Undone'); }
        close();
      } }, 'Undo'),
      el('button', { class: 'btn', 'data-bot': 'lifecycle-done', onclick: () => close() }, 'Done')),
  ]);
}

/** What each end does, in one line (shown on the End sheet). */
export const LIFECYCLE_RULES = {
  scene: `The scene ends: Momentum −${DATA.momentumRules.sceneDecay}, temporary assets expire, and Resist Defeat resets for everyone.`,
  adventure: 'The adventure ends: Determination resets to its start value, challenged statements recover, and each character may buy one advance.',
};
const LIFECYCLE_ACTIONS = {
  scene: ['End scene', () => endScene(),
    'End the scene? Momentum −1, temporary assets expire, and Resist Defeat resets for everyone.'],
  adventure: ['End adventure', () => endAdventure(),
    'End the adventure? Determination resets to its start value, challenged statements recover, and the advance-purchase gate resets.'],
};

/** Confirm → apply → summary with one-step Undo. Shared by the Scene card and Home's quick action. */
// `hooks.before` runs once the rules have applied (the scene screen closes its scene there); `hooks.undo` runs with the Undo. Resolves true when the end was applied.
export async function runLifecycle(kind, onChange, hooks = {}) {
  const [label, applyFn, confirmMsg] = LIFECYCLE_ACTIONS[kind];
  // `hooks.confirmed`: the caller already asked (the scene screen's End sheet). `hooks.withScene`: End
  // adventure with a scene open closes the scene first, under the same summary and Undo.
  if (!hooks.confirmed && !await confirmModal(confirmMsg, { okLabel: label })) return false;
  const parts = [...(hooks.withScene ? [endScene()] : []), applyFn()];
  // `hooks.extra()`: the caller's own changes (Chaos, threads) listed in the same summary (R16).
  const summary = [...parts.flatMap((p) => p.summary), ...(hooks.extra ? hooks.extra() : [])];
  const undo = () => [...parts].reverse().forEach((p) => p.undo());
  // Story feed: the scene/adventure end posts a divider (inside the scene it closes); Undo takes it back out.
  if (hooks.first) hooks.first();   // lines that belong inside the closing scene (e.g. thread changes)
  const ev = appendFeed({ kind, text: label, summary });
  if (hooks.before) hooks.before();
  onChange && onChange();
  showSummary(label, summary, () => { undo(); removeFeed(ev.id); if (hooks.undo) hooks.undo(); }, onChange);
  return true;
}

/** A card with the End scene / End adventure controls. `onChange` re-renders the caller. */
export function renderLifecycle(onChange) {
  const control = (kind) => el('button', { class: 'btn secondary', onclick: () => runLifecycle(kind, onChange) },
    LIFECYCLE_ACTIONS[kind][0]);

  return el('section', { class: 'card' },
    el('h2', { class: 'sec' }, 'Scene & adventure', cite('Scene & adventure lifecycle')),
    help('lifecycle'),
    el('p', { class: 'small muted' }, 'End-of-scene and end-of-adventure bookkeeping. Each shows what changed with one-step Undo.'),
    el('div', { class: 'cta-row' },
      control('scene'),
      control('adventure')));
}

// ---------- Generic extended-task tracker (§3.1) ----------
/** Points scored on one passed test: base (2) + applicable asset Quality + Momentum-added
 *  points − points lost to a complication. Floored at 0. */
export function scoreExtendedTask({ assetQuality = 0, momentumPoints = 0, complicationPoints = 0 } = {}) {
  return Math.max(0, DATA.extendedTask.basePoints + assetQuality + momentumPoints - complicationPoints);
}

function newTaskDialog(onChange, preset = {}) {
  const name = el('input', { type: 'text', placeholder: 'e.g. Recovery, Ride the worm, Repair the ’thopter', value: preset.name || '' });
  let req = preset.requirement || 4;
  const reqBox = el('div', {});
  const drawReq = () => reqBox.replaceChildren(stepper(req, (v) => { req = v; drawReq(); }, { min: 1, max: 40, label: 'requirement' }));
  drawReq();
  const save = () => {
    const n = name.value.trim();
    if (!n) { showToast('Name the task.'); return; }
    saveTasks([...getTasks(), { id: uid(), name: n, requirement: req, progress: 0, contributors: [], log: [] }]);
    close(); onChange && onChange();
  };
  const close = modal([
    el('h2', {}, 'New extended task'),
    el('label', { class: 'field' }, el('span', {}, 'Name'), name),
    el('div', { class: 'field' }, el('span', {}, 'Requirement (points to complete)'), reqBox),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: save }, 'Create')),
  ]);
  name.focus();
}

function recordSuccessDialog(task, onChange) {
  const s = { assetQuality: 0, momentumPoints: 0, complicationPoints: 0 };
  const box = el('div', {});
  const draw = () => {
    const pts = scoreExtendedTask(s);
    box.replaceChildren(
      el('div', { class: 'field' }, el('span', {}, 'Applicable asset Quality'), stepper(s.assetQuality, (v) => { s.assetQuality = v; draw(); }, { min: 0, max: 5, label: 'quality' })),
      el('div', { class: 'field' }, el('span', {}, 'Points added by Momentum'), stepper(s.momentumPoints, (v) => { s.momentumPoints = v; draw(); }, { min: 0, max: 12, label: 'momentum points' })),
      el('div', { class: 'field' }, el('span', {}, 'Points lost to a complication'), stepper(s.complicationPoints, (v) => { s.complicationPoints = v; draw(); }, { min: 0, max: 12, label: 'complication points' })),
      el('p', {}, el('span', { class: 'pill' }, `Scores ${pts} point${pts === 1 ? '' : 's'} (base ${DATA.extendedTask.basePoints})`)));
  };
  draw();
  const apply = () => {
    const pts = scoreExtendedTask(s);
    const tasks = getTasks().map((t) => t.id === task.id
      ? { ...t, progress: t.progress + pts, log: [...(t.log || []), `+${pts} (Q${s.assetQuality}${s.momentumPoints ? ` +${s.momentumPoints}M` : ''}${s.complicationPoints ? ` −${s.complicationPoints}comp` : ''})`] }
      : t);
    saveTasks(tasks);
    close(); onChange && onChange();
    const done = tasks.find((t) => t.id === task.id);
    appendFeed({ kind: 'task', text: `${task.name}: +${pts} (${done.progress}/${done.requirement})${done.progress >= done.requirement ? ' — complete' : ''}.` });
    showToast(done.progress >= done.requirement ? 'Task complete!' : `+${pts} progress`);
  };
  const close = modal([
    el('h2', {}, `Record a success — ${task.name}`),
    box,
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', 'data-bot': 'task-add', onclick: apply }, 'Add progress')),
  ]);
}

function taskRow(task, onChange) {
  const done = task.progress >= task.requirement;
  const pct = Math.min(100, Math.round((task.progress / Math.max(1, task.requirement)) * 100));
  return el('li', { class: 'task-item' + (done ? ' done' : ''), 'data-bot': 'task', 'data-bot-id': task.id, 'data-bot-name': task.name, 'data-bot-progress': task.progress, 'data-bot-req': task.requirement },
    el('div', { class: 'task-head' },
      el('span', { class: 'task-ico' }, icon(/sandworm/i.test(task.name) ? 'worm' : 'hourglass', { size: 18 })),
      el('strong', {}, task.name),
      done ? el('span', { class: 'tag' }, 'complete') : null,
      el('button', { class: 'chip chip-icon', 'aria-label': `Delete ${task.name}`, title: 'Delete',
        onclick: () => {
          const before = getTasks(); saveTasks(before.filter((t) => t.id !== task.id)); onChange && onChange();
          undoToast(`Deleted ${task.name}`, () => { saveTasks(before); onChange && onChange(); });
        } }, icon('trash', { size: 14 }))),
    // Audit 2: the track is drawn as worm segments — one per point of the requirement (max 20).
    el('div', { class: 'task-bar worm', style: `--seg:${Math.min(20, Math.max(1, task.requirement))}` },
      el('div', { class: 'task-fill', style: `width:${pct}%` })),
    el('div', { class: 'task-foot' },
      el('span', { class: 'small muted' }, `${task.progress} / ${task.requirement}`),
      el('button', { class: 'btn small secondary', 'data-bot': 'task-record', 'data-bot-id': task.id, onclick: () => recordSuccessDialog(task, onChange) }, 'Record success')));
}

/** The extended-tasks card. `onChange` re-renders the caller. */
export function renderTasks(onChange) {
  const tasks = getTasks();
  return el('section', { class: 'card' },
    el('h2', { class: 'sec' }, 'Long efforts', cite('Extended tasks')),
    el('p', { class: 'small muted' }, 'The rulebook calls these extended tasks.'),
    help('tasks'),
    el('p', { class: 'small muted' }, `For something that takes several rolls — riding a sandworm, a recovery, a project. Each passed roll adds ${DATA.defeat.pointsPerHitBase} points (more with a useful asset); fill the bar to finish.`),
    el('div', { class: 'cta-row' }, el('button', { class: 'btn secondary', onclick: () => newTaskDialog(onChange) }, '+ New task')),
    tasks.length ? el('ul', { class: 'task-list' }, ...tasks.map((t) => taskRow(t, onChange))) : taskStarters(onChange));
}

/** Empty Tasks (round 2 #8): what a task is for + one-tap starters built from the rules data. */
function taskStarters(onChange) {
  const add = (name, requirement) => {
    saveTasks([...getTasks(), { id: uid(), name, requirement, progress: 0, contributors: [], log: [] }]);
    showToast(`${name} — requirement ${requirement}`);
    onChange && onChange();
  };
  return el('div', { class: 'starter' },
    emptyState('hourglass', HELP.starters.tasks),
    el('p', { class: 'starter-label' }, 'Ride a sandworm', cite('Sandworm riding')),
    el('div', { class: 'starter-chips' }, ...DATA.sandwormRiding.map((w) =>
      el('button', { class: 'keep-chip', 'data-bot': 'task-starter', 'data-bot-req': w.requirement, onclick: () => add(`Ride a sandworm — ${w.size}`, w.requirement) },
        `${w.size}: ${w.requirement} points`))),
    el('p', { class: 'starter-label' }, 'Other starters'),
    el('div', { class: 'starter-chips' },
      el('button', { class: 'keep-chip', onclick: () => newTaskDialog(onChange, { name: 'Recover a defeated ally', requirement: DATA.defeat.recovery.normal.requirementBase }) },
        `Recover an ally: ${DATA.defeat.recovery.normal.requirementBase}+ points`),
      el('button', { class: 'keep-chip', onclick: () => newTaskDialog(onChange) }, 'Custom task')));
}

/** §3.7 Resist Defeat (once per scene): costs 1 Momentum + the attacking asset's Quality (or that
 *  much Threat when short — DATA.defeat.resistDefeat.cost), and a complication. Writes a story
 *  line (test 2026-12-31-b Q6). Shared by the sheet's defeat box and the fight's lost banner (Q2). */
export async function resistDefeat(character, onChange) {
  const st = character.state || {};
  const track = st.defeatTrack || { req: 0, progress: 0 };
  const q = await promptModal(QUALITY_ASK, { value: '0' });
  if (q == null) return false;
  const cost = DATA.defeat.resistDefeat.momentumCost + Math.max(0, Math.min(5, Number(q) || 0));
  const pools = getPools();
  let useThreat = false;
  if (pools.momentum < cost) {
    useThreat = await confirmModal(`Not enough Momentum (you have ${pools.momentum}, it costs ${cost}). Give the GM ${cost} Threat instead?`, { okLabel: `Add ${cost} Threat` });
    if (!useThreat) return false;
  }
  const comp = await promptModal(`Resist Defeat (${useThreat ? `+${cost} Threat` : `−${cost} Momentum`}) — what problem does it leave? (a complication, e.g. Wounded)`, { value: 'Wounded' });
  if (comp == null) return false;
  const fresh = getCharacter(character.id) || character;
  savePools(useThreat ? { ...pools, threat: pools.threat + cost } : { ...pools, momentum: clampMomentum(pools.momentum - cost) });
  saveCharacter({
    ...fresh,
    traits: [...(fresh.traits || []), { name: comp || 'Complication', negative: true, source: 'play' }],
    state: { ...(fresh.state || st), defeated: false, resistUsedThisScene: true, painAwarded: false, defeatTrack: { ...track, progress: 0 } },
  });
  // A PC in the live conflict comes back in too (one defeat track, §3.7).
  const cf = getConflict();
  if (cf && cf.active) saveConflict({ ...cf, combatants: cf.combatants.map((x) => x.charId === character.id ? { ...x, defeated: false, defeatTrack: { ...(x.defeatTrack || track), progress: 0 } } : x) });
  appendFeed({ kind: 'combat', text: `${character.identity.name || 'They'} resisted defeat and stays in — ${comp || 'a complication'} (${useThreat ? `+${cost} Threat` : `−${cost} Momentum`}).` });
  showToast('Resisted defeat — stayed in the scene');
  onChange && onChange();
  return true;
}

// ---------- Guided defeat procedure + recovery (§3.7/§3.8) ----------
export function renderDefeat(character, onChange) {
  const st = character.state || {};
  const track = st.defeatTrack || { req: 0, progress: 0 };
  const defeated = !!st.defeated;
  const save = (patch) => { saveCharacter({ ...character, state: { ...st, ...patch } }); onChange && onChange(); };

  const recordHit = async () => {
    const q = await promptModal('Attacking asset Quality (0–5)?', { value: '0' });
    if (q == null) return;
    const quality = Math.max(0, Math.min(5, Number(q) || 0));
    const gain = DATA.defeat.pointsPerHitBase + quality;   // 2 + attacker asset Quality
    const progress = track.progress + gain;
    const nowDefeated = track.req >= 1 && progress >= track.req;
    save({ defeatTrack: { ...track, progress }, defeated: nowDefeated || defeated });
    showToast(nowDefeated ? `Hit for ${gain} — defeated!` : `Hit for ${gain}`);
  };

  const resist = () => resistDefeat(character, onChange);

  const startRecovery = async () => {
    const q = await promptModal(`${QUALITY_ASK} An ally then needs ${DATA.defeat.recovery.normal.requirementBase} + that many points to bring them back.`, { value: '0' });
    if (q == null) return;
    const quality = Math.max(0, Math.min(5, Number(q) || 0));
    const req = DATA.defeat.recovery.normal.requirementBase + quality;
    saveTasks([...getTasks(), { id: uid(), name: `Recovery — ${character.identity.name || 'character'}`, requirement: req, progress: 0, contributors: [], log: [] }]);
    // Link: the recovery task lives on Table → Tasks, where allies record their successes.
    { const dismiss = showActionToast(`Recovery task created (requirement ${req}).`, 'Open Tasks', (d) => { d(); location.hash = '#/tasks'; }); setTimeout(dismiss, 8000); }
    onChange && onChange();
  };

  const guided = [];
  const who = callName(character.identity && character.identity.name);
  if (defeated && !st.painAwarded) {
    // Link defeat → advancement (§3.10): being defeated in a conflict earns 1 point ("Pain").
    const pain = DATA.advancement.earn.find((e) => e.trigger === 'Pain');
    if (pain) guided.push(el('button', { class: 'btn secondary', 'data-bot': 'pain', onclick: () => {
      const adv = character.advancement || { points: 0, log: [] };
      saveCharacter({ ...character, state: { ...st, painAwarded: true },
        advancement: { ...adv, points: (adv.points || 0) + pain.points,
          log: [...(adv.log || []), `${new Date().toISOString().slice(0, 10)} · Earned +${pain.points} (${pain.trigger})`] } });
      showToast(`+${pain.points} advancement (${pain.trigger} — ${pain.desc.toLowerCase()})`); onChange && onChange();
    } }, `+${pain.points} advancement point (${pain.trigger}) — points buy upgrades later`));
  }
  if (defeated) {
    if (!st.resistUsedThisScene && !st.lastingDefeat) {
      guided.push(el('button', { class: 'btn secondary', 'data-bot': 'resist', onclick: resist }, `Resist Defeat — stay in (${DATA.defeat.resistDefeat.momentumCost} Momentum or Threat + weapon Quality, and take a complication such as Wounded)`));
      guided.push(el('p', { class: 'small muted' }, `Quality = the rating of the weapon that beat ${who} (0 if none). You have ${getPools().momentum} Momentum; if that is not enough, it adds Threat instead.`));
    }
    const lastingBox = el('input', { type: 'checkbox', id: 'def-lasting', 'data-bot': 'lasting' });
    lastingBox.checked = !!st.lastingDefeat;
    lastingBox.addEventListener('change', () => save({ lastingDefeat: lastingBox.checked, stabilized: false }));
    guided.push(el('label', { class: 'toggle-row', for: 'def-lasting' },
      el('span', {}, `Lasting defeat — tick only if the attacker paid ${DATA.defeat.lastingDefeatMomentumCost} Momentum or Threat for it (${DATA.conflictTypes[0].lastingDefeat.toLowerCase()}…)`), lastingBox));
    if (st.lastingDefeat && !st.stabilized) {
      guided.push(el('button', { class: 'btn secondary', 'data-bot': 'stabilize', onclick: () => { save({ stabilized: true }); showToast('Stabilized (ally Difficulty 2) — permanent effect prevented'); } },
        `Stabilize — ally Difficulty ${DATA.defeat.recovery.lasting.difficulty} test`));
    }
    if (st.stabilized) guided.push(el('p', { class: 'small muted' }, DATA.defeat.recovery.lasting.outcome));
    guided.push(el('button', { class: 'btn secondary', 'data-bot': 'recovery', onclick: startRecovery }, `Start recovery — someone on ${who}’s side brings ${who} back (${DATA.defeat.recovery.normal.requirementBase} + weapon Quality points)`));
    guided.push(el('button', { class: 'chip wrap-chip', 'data-bot': 'defeat-clear', onclick: () => save({ defeated: false, lastingDefeat: false, stabilized: false, painAwarded: false, defeatTrack: { ...track, progress: 0 } }) }, `Clear defeat — ${who} is back (recovered, or a new scene)`));
  }

  // Audit 2: just the bar + actions; the formula lives in the "?" sheet. Folds to one line while
  // nothing is happening (no hits, not defeated), opens itself once the track is in play.
  const live = defeated || track.progress > 0 || !!st.lastingDefeat;
  const pct = Math.min(100, Math.round((track.progress / Math.max(1, track.req)) * 100));
  const d = el('details', { class: 'defeat-block' + (defeated ? ' is-defeated' : '') },
    el('summary', {},
      el('h3', { class: 'sub' }, icon('shield', { size: 16 }), 'Defeat', cite('Defeat & recovery')),
      // The count sits on its own line (it overlapped the ⓘ and ? in the heading — understanding test).
      el('span', { class: 'defeat-sum num' + (defeated ? ' danger-text' : '') }, `${track.progress} / ${track.req || '—'}${defeated ? ' · Defeated' : ''}`),
      helpFrom(HELP.defeat, 'How to use', () => el('p', { class: 'small muted' },
        'Track = defender skill + defensive asset Quality; each hit scores 2 + attacker asset Quality.'))),
    el('div', { class: 'task-bar defeat-bar' }, el('div', { class: 'task-fill' + (defeated ? ' danger' : ''), style: `width:${pct}%` })),
    // Once defeated the hit controls are done with; hiding them shortens the box (round 2 readers).
    defeated ? null : el('div', { class: 'task-foot' },
      el('span', { class: 'small muted' }, 'Points to knock out (skill + armour Quality)'),
      stepper(track.req, (v) => save({ defeatTrack: { ...track, req: v } }), { min: 0, max: 40, label: 'requirement' }),
      el('button', { class: 'btn small secondary', onclick: recordHit }, 'Record a hit')),
    st.resistUsedThisScene ? el('p', { class: 'small muted' }, 'Resist Defeat used this scene (resets at End scene).') : null,
    defeated ? el('p', { class: 'defeat-explain', 'data-bot': 'defeat-explain' }, `${who} is out of this scene, not dead. 1 · Take the point below. 2 · Stay in now with Resist Defeat, or let an ally bring ${who} back later with a recovery.`) : null,
    ...guided);
  d.open = live;
  return d;
}

// ---------- Local conflict helper (§3.12) ----------
// A single-device tracker for the 5 conflict types: zones, sides, round + initiative passing
// (Keep-the-Initiative not-twice-in-a-row, last-actor-picks-opener), per-combatant defeat
// tracks, and drop-in NPCs from the compendium. Two-way pending-contest sync is Phase 5.

const QUALITY_ASK = 'Quality of the weapon or asset that beat you (0–5; 0 if none or not sure)?';

export function opposingSide(s) { return s === 'a' ? 'b' : 'a'; }

/** Default defeat-track requirement for a dropped-in NPC by tier (minor = one hit). */
export function npcDefaultReq(tier) { return tier === 'minor' ? 1 : tier === 'major' ? 7 : 5; }

/** §3.7 defeat-track requirement ≈ the defender's relevant (defence) skill + defensive asset
 *  Quality. Defaults to the conflict type's first defence skill; assets are added by the GM. */
export function defeatRequirementFor(character, conflictTypeId) {
  const t = DATA.conflictTypes.find((x) => x.id === conflictTypeId);
  const defSkill = (t && t.defendSkills && t.defendSkills[0]) || 'discipline';
  return (character.skills && character.skills[defSkill]) || 0;
}

/** A compendium NPC as a combatant (its pool is stored so the attack flow can roll it). */
export function npcCombatant(n, side, zoneId, name = null) {
  // A person from the scene keeps their own name in the fight (Q10); the stat block is just their numbers.
  return { id: uid(), name: name || n.name, statBlock: name && name !== n.name ? n.name : undefined, side, zoneId, npc: true, tier: n.tier,
    skills: { ...n.skills }, drives: { ...n.drives }, focuses: (n.focuses || []).map((f) => ({ ...f })),
    actedThisRound: false, defeated: false, defeatTrack: { req: npcDefaultReq(n.tier), progress: 0 } };
}
/** A Minor NPC from the tier recipe: skills 6/5/5/4/4 (the 6 on the conflict's attack skill), one
 *  Drive at its typical value, defeated by the first hit. Pure (exported for tests). */
export function minorNpc(name, side, zoneId, conflictTypeId) {
  const r = NPCS.tierRecipes.minor;
  const t = DATA.conflictTypes.find((x) => x.id === conflictTypeId) || {};
  const order = [t.attackSkill || 'battle', ...DATA.skills.map((x) => x.id).filter((id) => id !== (t.attackSkill || 'battle'))];
  const skills = Object.fromEntries(order.map((id, i) => [id, r.skills[i]]));
  return { id: uid(), name, side, zoneId, npc: true, tier: 'minor', skills, drives: { duty: r.drive.typical }, focuses: [],
    actedThisRound: false, defeated: false, defeatTrack: { req: npcDefaultReq('minor'), progress: 0 } };
}
/** Fight an NPC from the scene: join the live conflict on Side B, or start one of `typeId` with
 *  `me` on Side A. Returns the conflict to save. */
export function fightNpc(conflict, n, typeId, me, name = null) {
  if (conflict && conflict.active) return { ...conflict, combatants: [...conflict.combatants, npcCombatant(n, 'b', conflict.zones[conflict.zones.length - 1].id, name)] };
  const c = startConflict(typeId);
  if (me) c.combatants.push({ id: uid(), charId: me.id, name: me.identity.name || 'Unnamed', side: 'a', zoneId: c.zones[0].id, npc: false,
    actedThisRound: false, defeated: !!(me.state && me.state.defeated),
    defeatTrack: { req: defeatRequirementFor(me, typeId), progress: (me.state && me.state.defeatTrack && me.state.defeatTrack.progress) || 0 } });
  c.combatants.push(npcCombatant(n, 'b', c.zones[1].id, name));
  return c;
}

export function startConflict(type) {
  return {
    active: true, type, round: 1,
    zones: [{ id: uid(), name: 'Zone 1' }, { id: uid(), name: 'Zone 2' }],
    currentSide: 'a', keptInitiative: false, lastActorId: null,
    combatants: [],
  };
}

/** A combatant takes their turn. `keep` = Keep the Initiative (only if not kept last turn). */
export function takeTurn(conflict, actorId, keep = false) {
  const actor = conflict.combatants.find((c) => c.id === actorId);
  if (!actor) return conflict;
  const canKeep = keep && !conflict.keptInitiative;   // never twice in a row
  return {
    ...conflict,
    combatants: conflict.combatants.map((c) => c.id === actorId ? { ...c, actedThisRound: true } : c),
    lastActorId: actorId,
    currentSide: canKeep ? actor.side : opposingSide(actor.side),
    keptInitiative: canKeep,
  };
}

/** New round: reset acted flags. Per §6, the last actor nominates the **opposing** side to open
 *  by default; paying 2 Momentum/Threat (`keepOpener`) lets their own side open instead. */
export function nextRound(conflict, keepOpener = false) {
  const last = conflict.combatants.find((c) => c.id === conflict.lastActorId);
  const opener = last ? (keepOpener ? last.side : opposingSide(last.side)) : conflict.currentSide;
  return {
    ...conflict, round: conflict.round + 1, keptInitiative: false,
    currentSide: opener,
    combatants: conflict.combatants.map((c) => ({ ...c, actedThisRound: false })),
  };
}

const SIDE_NAME = { a: 'Side A', b: 'Side B' };

/** §3.7: a character has ONE defeat track. A PC combatant's track mirrors the character's
 *  `state.defeatTrack`/`defeated`, so hits in a conflict show on the sheet (Resist Defeat,
 *  recovery, Home's "you are defeated") and sheet edits show in the conflict. */
export function hydratePcTracks(conflict) {
  if (!conflict || !conflict.combatants) return conflict;
  return { ...conflict, combatants: conflict.combatants.map((c) => {
    if (c.npc || !c.charId) return c;
    const ch = getCharacter(c.charId);
    const t = ch && ch.state && ch.state.defeatTrack;
    if (!t || (!t.req && !t.progress)) return c;   // character has no track yet → the combatant's seeds it on save
    return { ...c, defeatTrack: { req: t.req, progress: t.progress }, defeated: !!ch.state.defeated };
  }) };
}
export function pushPcTracks(conflict) {
  for (const c of (conflict && conflict.combatants) || []) {
    if (c.npc || !c.charId) continue;
    const ch = getCharacter(c.charId);
    if (!ch) continue;
    const st = ch.state || {};
    const t = c.defeatTrack || { req: 0, progress: 0 };
    const cur = st.defeatTrack || {};
    if (cur.req === t.req && cur.progress === t.progress && !!st.defeated === !!c.defeated) continue;
    saveCharacter({ ...ch, state: { ...st, defeatTrack: { req: t.req, progress: t.progress }, defeated: !!c.defeated } });
  }
}

/** §6 Keep-the-Initiative / round-opener cost: a PC spends 2 Momentum (or adds 2 Threat when
 *  short); an enemy NPC spends 2 Threat. Returns false (and toasts) if an NPC can't afford it. */
function spendKeepCost(isNpc, label) {
  const cost = DATA.initiative.keepInitiativeCost;   // 2
  const pools = getPools();
  if (isNpc) {
    if (pools.threat < cost) { showToast(`Not enough Threat for ${label} (needs ${cost}).`); return false; }
    savePools({ ...pools, threat: pools.threat - cost }); showToast(`${label} (−${cost} Threat)`); return true;
  }
  if (pools.momentum >= cost) { savePools({ ...pools, momentum: pools.momentum - cost }); showToast(`${label} (−${cost} Momentum)`); return true; }
  savePools({ ...pools, threat: pools.threat + cost }); showToast(`${label} (+${cost} Threat)`); return true;
}

// ---------- A rolled attack is never thrown away (test 2026-12-31-b Q1) ----------
// The attack dialog keeps its state in storage: a defender roll survives a close or reload (no
// free re-roll of the defender), and once the attack is rolled the result is a plan that is
// written on Apply, on any other close, or on the next start (main.js → applyPendingAttack).
const K_ATTACK = 'imperium.pendingAttack';
function readAttack() { try { return JSON.parse(localStorage.getItem(K_ATTACK) || 'null'); } catch { return null; } }
function writeAttack(v) { try { v ? localStorage.setItem(K_ATTACK, JSON.stringify(v)) : localStorage.removeItem(K_ATTACK); } catch { /* storage full */ } }

/** Write an attack plan to the conflict, the pools and the story. Pure data in, so it can run on boot.
 *  Plan: { attackerId, targetId, attackerName, targetName, attackerNpc, targetNpc, attackerCharId,
 *  hit, score, extra, shortfall, keep, buyCost, buyWith, detSpent, complications }. */
export function applyAttackPlan(p) {
  writeAttack(null);
  const conflict = hydratePcTracks(getConflict());
  if (!conflict || !conflict.active || !p) return null;
  const target = conflict.combatants.find((x) => x.id === p.targetId);
  const pools0 = getPools();
  let { momentum, threat } = pools0;
  // Bought dice: a PC spends Momentum or gives Threat; an NPC's dice are bought with the GM's Threat.
  if (p.buyCost) {
    if (p.attackerNpc) threat = Math.max(0, threat - p.buyCost);
    else if (p.buyWith === 'threat') threat += p.buyCost; else momentum -= p.buyCost;
  }
  // Momentum to a side: PCs bank it in the group pool; NPCs have none, so theirs is Threat (T06).
  if (p.hit && p.extra) { if (p.attackerNpc) threat += p.extra; else momentum += p.extra; }
  if (!p.hit && p.shortfall) { if (p.targetNpc) threat += p.shortfall; else momentum += p.shortfall; }
  savePools({ momentum: clampMomentum(Math.max(0, momentum)), threat: Math.max(0, threat) });
  if (p.detSpent && p.attackerCharId) {
    const ch = getCharacter(p.attackerCharId);
    if (ch) saveCharacter({ ...ch, determination: clampDetermination(ch.determination - p.detSpent) });
  }
  let keep = !!p.keep && !conflict.keptInitiative;
  if (keep && !spendKeepCost(p.attackerNpc, 'Keep the Initiative')) keep = false;
  let next = conflict, defeated = false, progress = 0, req = 0;
  if (p.hit && target) {
    const track = target.defeatTrack || { req: 0, progress: 0 };
    progress = track.progress + p.score; req = track.req;
    defeated = track.req >= 1 && progress >= track.req;
    next = { ...conflict, combatants: conflict.combatants.map((x) => x.id === target.id ? { ...x, defeatTrack: { ...track, progress }, defeated } : x) };
  }
  // The attack was this fighter's action: the turn passes (§3.12 one action per turn).
  next = takeTurn(next, p.attackerId, keep);
  pushPcTracks(next); saveConflict(next);
  const comp = p.complications ? ` (${p.complications} complication${p.complications === 1 ? '' : 's'} for ${p.attackerName})` : '';
  const text = p.hit
    ? `${p.attackerName} hit ${p.targetName} for ${p.score}${defeated ? ' — defeated' : ` (${progress}/${req})`}.${comp}`
    : `${p.attackerName} attacked ${p.targetName} and missed — ${p.targetNpc ? 'the GM gains' : `${p.targetName}'s side banks`} ${p.shortfall} ${p.targetNpc ? 'Threat' : 'Momentum'}.${comp}`;
  appendFeed({ kind: 'combat', text });
  return text;
}
/** On boot: an attack rolled but not applied when the page closed is written now. Returns its line. */
export function applyPendingAttack() {
  const a = readAttack();
  if (!a || !a.plan) return null;
  return applyAttackPlan(a.plan);
}

export function renderConflict(onChange) {
  const conflict = hydratePcTracks(getConflict());
  const save = (c) => { if (c) pushPcTracks(c); saveConflict(c); onChange && onChange(); };

  if (!conflict || !conflict.active) {
    // Empty conflict (round 2 #8): explain, then one tap per conflict type — optionally with you on Side A.
    const me = listCharacters().find((c) => c.id === currentCharacterId()) || listCharacters()[0] || null;
    const meBox = el('input', { type: 'checkbox', id: 'cf-add-me' });
    meBox.checked = !!me;
    const begin = (typeId) => {
      const c = startConflict(typeId);
      if (me && meBox.checked) c.combatants.push({ id: uid(), charId: me.id, name: me.identity.name || 'Unnamed', side: 'a',
        zoneId: c.zones[0].id, npc: false, actedThisRound: false, defeated: !!(me.state && me.state.defeated),
        defeatTrack: { req: defeatRequirementFor(me, typeId), progress: (me.state && me.state.defeatTrack && me.state.defeatTrack.progress) || 0 } });
      appendFeed({ kind: 'combat', text: `A ${(DATA.conflictTypes.find((t) => t.id === typeId) || {}).name || 'conflict'} begins.` });
      save(c);
    };
    return el('section', { class: 'card' },
      el('h2', { class: 'sec' }, 'Conflict', cite('Conflict turn order')),
      help('conflict'),
      el('div', { class: 'starter' },
        emptyState('swords', HELP.starters.conflict),
        me ? el('label', { class: 'toggle-row', for: 'cf-add-me' },
          el('span', {}, `Put ${me.identity.name || 'your character'} on Side A`), meBox) : null,
        el('div', { class: 'starter-types' }, ...DATA.conflictTypes.map((t) =>
          el('button', { class: 'starter-type', onclick: () => begin(t.id) },
            el('strong', {}, t.name), el('span', { class: 'small muted' }, t.scale))))));
  }

  const typeDef = DATA.conflictTypes.find((t) => t.id === conflict.type) || {};
  const zoneName = (id) => (conflict.zones.find((z) => z.id === id) || {}).name || '—';

  const beatenSide = ['a', 'b'].find((sd) => { const m = conflict.combatants.filter((x) => x.side === sd); return m.length && m.every((x) => x.defeated); });
  const yoursBeaten = !!beatenSide && conflict.combatants.some((x) => x.side === beatenSide && !x.npc);
  // Bring the won/lost block into view once, when the fight turns (Q7: the page sat on the zones).
  const wonKey = beatenSide ? `${conflict.round}|${beatenSide}` : null;
  if (wonKey && wonKey !== lastWonKey) queueMicrotask(() => document.querySelector('.conflict-won')?.scrollIntoView({ block: 'center' }));
  lastWonKey = wonKey;
  // Header: type · round · whose initiative.
  const header = el('div', { class: 'conflict-banner', 'data-bot': 'conflict', 'data-bot-type': conflict.type, 'data-bot-round': conflict.round,
      'data-bot-side': conflict.currentSide, 'data-bot-kept': conflict.keptInitiative ? 'yes' : 'no' },
    el('div', { class: 'conflict-turn' },
      el('span', { class: 'eyebrow' }, `${typeDef.name || conflict.type} · Round ${conflict.round}`),
      el('strong', { class: 'conflict-acting' }, beatenSide ? (yoursBeaten ? 'Your side is down' : 'The fight is won')
        : `${SIDE_NAME[conflict.currentSide]}${conflict.combatants.some((m) => m.side === conflict.currentSide && !m.npc) ? ' (yours)' : ''} to act`),
      conflict.keptInitiative ? el('span', { class: 'pill danger-pill' }, 'kept — ally +1 Difficulty') : null),
    // Who should act now, as a button that brings their Attack into view (understanding test: beginners
    // pressed Roll or Next round instead of Attack).
    (() => {
      // One side all defeated: say so, offer a lasting defeat and the way out (test 2026-12-31 R7).
      const beaten = beatenSide;
      if (beaten) {
        const winners = conflict.combatants.filter((x) => x.side !== beaten && !x.defeated);
        const winnerNpc = winners.length && winners.every((x) => x.npc);
        const cost = DATA.defeat.lastingDefeatMomentumCost;
        const pay = winnerNpc ? 'Threat' : 'Momentum';
        // Your own side is down: Resist Defeat comes first, before the fight can be closed (Q2, §3.7).
        const resisters = conflict.combatants.filter((x) => x.side === beaten && !x.npc && x.charId).map((x) => getCharacter(x.charId))
          .filter((ch) => ch && !(ch.state && (ch.state.resistUsedThisScene || ch.state.lastingDefeat)));
        const resistBtns = resisters.map((ch) => el('button', { class: 'btn', 'data-bot': 'conflict-resist', 'data-bot-char': ch.id, onclick: () => resistDefeat(ch, onChange) },
          `${callName(ch.identity.name) || 'Resist'}: Resist Defeat — stay in (${DATA.defeat.resistDefeat.momentumCost} Momentum or Threat + the Quality of the weapon that beat them, and a complication)`));
        return el('div', { class: 'conflict-next conflict-won', 'data-bot': 'conflict-won', 'data-bot-beaten': beaten },
          el('p', {}, el('strong', {}, `${SIDE_NAME[beaten]} is defeated.`), ` They are out of the fight, not dead. To make it lasting (${(typeDef.lastingDefeat || 'death or ruin').toLowerCase()}), the winners pay ${cost} ${pay}.`),
          resistBtns.length ? el('p', { class: 'small' }, 'Once each scene, a defeated character may resist and stay in:') : null,
          ...resistBtns,
          conflict.lastingDone ? el('p', { class: 'small' }, 'Lasting defeat paid.') : el('button', { class: 'chip wrap-chip', 'data-bot': 'conflict-lasting', onclick: () => {
            const pools = getPools();
            if (winnerNpc) { if (pools.threat < cost) { showToast(`Not enough Threat (needs ${cost}).`); return; } savePools({ ...pools, threat: pools.threat - cost }); }
            else { if (pools.momentum < cost) { showToast(`Not enough Momentum (needs ${cost}).`); return; } savePools({ ...pools, momentum: pools.momentum - cost }); }
            appendFeed({ kind: 'combat', text: `The defeat of ${SIDE_NAME[beaten]} is lasting: ${(typeDef.lastingDefeat || 'death or ruin').toLowerCase()}.` });
            save({ ...conflict, lastingDone: true });
          } }, `${yoursBeaten ? 'The winners make it lasting' : 'Make it lasting'} (${cost} ${pay})`),
          el('button', { class: 'btn' + (resistBtns.length ? ' secondary' : ''), 'data-bot': 'conflict-finish', onclick: () => {
            appendFeed({ kind: 'combat', text: 'The fight is over.' });
            save(null);
          } }, 'End the fight'));
      }
      const nx = conflict.combatants.find((x) => x.side === conflict.currentSide && !x.actedThisRound && !x.defeated);
      if (!nx) return el('p', { class: 'small' }, 'Everyone on this side has acted: tap Next round.');
      // Opens the attack straight away (retry: "tap Attack on Paul" read as attacking Paul, and the
      // Attack button was below the fold).
      return el('div', { class: 'conflict-next' },
        el('p', { class: 'small' }, nx.npc ? `${nx.name}’s turn${Settings.journal() ? ' — playing alone, you roll for them too' : ' — the GM decides what they do'}.` : `Your turn: ${nx.name} acts.`),
        el('button', { class: 'btn conflict-next-hint', 'data-bot': 'conflict-next-hint', onclick: () => attackDialog(nx) }, icon('swords', { size: 18 }), ` ${nx.name} attacks`),
        // Round 2 marker: the other way to act was "on the card below", off screen.
        el('button', { class: 'chip wrap-chip', 'data-bot': 'conflict-next-turn', onclick: () => otherAction(nx) }, `${nx.name} does something else (Take turn)`));
    })(),
    el('p', { class: 'small muted' }, `Attack skill: ${typeDef.attackSkill ? capOf(typeDef.attackSkill) : '—'} · a lasting defeat (only if the winner pays ${DATA.defeat.lastingDefeatMomentumCost} Momentum or Threat): ${(typeDef.lastingDefeat || '—').toLowerCase()}`));

  // Zones editor.
  const zonesUI = el('details', { class: 'disclose' },
    el('summary', {}, `Zones (${conflict.zones.length}): ${conflict.zones.map((z) => z.name).join(' · ')} — places in the fight; moving ${DATA.movement.zonesPerAction} zone takes an action. Whether an attack reaches another zone is the GM’s call (yours, playing alone)`),
    el('div', { class: 'zone-row' }, ...conflict.zones.map((z) => {
      const inp = el('input', { type: 'text', value: z.name, 'aria-label': 'Zone name' });
      inp.addEventListener('change', () => save({ ...conflict, zones: conflict.zones.map((x) => x.id === z.id ? { ...x, name: inp.value } : x) }));
      const del = el('button', { class: 'pill-x', 'aria-label': `Remove ${z.name}`, onclick: () => {
        if (conflict.zones.length <= 1) { showToast('Keep at least one zone.'); return; }
        save({ ...conflict, zones: conflict.zones.filter((x) => x.id !== z.id),
          combatants: conflict.combatants.map((c) => c.zoneId === z.id ? { ...c, zoneId: conflict.zones.find((x) => x.id !== z.id).id } : c) });
      } }, '×');
      return el('div', { class: 'zone-chip' }, inp, del);
    })),
    el('button', { class: 'btn small secondary', onclick: () => save({ ...conflict, zones: [...conflict.zones, { id: uid(), name: `Zone ${conflict.zones.length + 1}` }] }) }, '+ Zone'));

  // Combatants grouped by side.
  const sideBlock = (side) => {
    const members = conflict.combatants.filter((c) => c.side === side);
    return el('section', { class: `card side-card side-${side}` + (side === conflict.currentSide && !beatenSide ? ' acting' : ''), 'aria-label': SIDE_NAME[side] },
      el('div', { class: 'section-head' },
        // Retry: "Side A — which side am I?" Mark the side your own characters are on.
        el('h3', {}, SIDE_NAME[side], members.some((m) => !m.npc) ? el('span', { class: 'tag yours-tag' }, 'yours') : null,
          el('span', { class: 'tag' }, String(members.length)),
          side === conflict.currentSide && !beatenSide ? el('span', { class: 'tag acting-tag' }, 'to act') : null),
        actionChip('plus', 'Add', () => addCombatantDialog(side), { aria: `Add to ${SIDE_NAME[side]}` })),
      members.length
        ? el('ul', { class: 'combatant-list' }, ...members.map((c) => combatantRow(c)))
        : el('p', { class: 'small muted' }, 'Nobody here yet — add a PC or an NPC.'));
  };

  /** Take a turn, charging the Keep-the-Initiative cost first (abort if an NPC can't pay). */
  function takeTurnWithCost(c, keep) {
    if (keep && !conflict.keptInitiative && !spendKeepCost(c.npc, 'Keep the Initiative')) return;
    save(takeTurn(conflict, c.id, keep));
  }

  /** Q11: a turn may be any action (§3.12: move, attack, create a trait…). A PC may roll a test for it —
   *  the turn passes once the roll is written — or just pass the turn (moved, hid, spoke). */
  function otherAction(c) {
    const ch = (!c.npc && c.charId) ? getCharacter(c.charId) : null;
    if (!ch) { takeTurnWithCost(c, false); return; }
    if (ch.state && ch.state.defeated) { showToast(`${c.name} is defeated and can’t act.`); return; }
    const close = modal([
      el('h2', {}, `${c.name}’s turn`),
      el('p', { class: 'small muted' }, `An action other than an attack: run, hide, talk, or move ${DATA.movement.zonesPerAction} zone. Risky? Roll a test for it.`),
      el('div', { class: 'sheet-actions' },
        // Moving is one action (DATA.movement.zonesPerAction): move, then the turn passes (retry: "how do I drag while this is open?").
        ...conflict.zones.filter((z) => z.id !== c.zoneId).map((z) => el('button', { class: 'btn secondary', 'data-bot': 'fight-other-move', 'data-bot-zone': z.id, onclick: () => {
          close();
          const moved = { ...conflict, combatants: conflict.combatants.map((x) => x.id === c.id ? { ...x, zoneId: z.id } : x) };
          appendFeed({ kind: 'combat', text: `${c.name} moves to ${z.name}.` });
          save(takeTurn(moved, c.id, false));
        } }, `Move to ${z.name} (then the turn passes)`)),
        el('button', { class: 'btn', 'data-bot': 'fight-other-roll', onclick: () => {
          close();
          const before = getRollLog().length;
          openRollRitual(ch, () => {
            if (getRollLog().length > before) { const cf = getConflict(); if (cf && cf.active) save(takeTurn(hydratePcTracks(cf), c.id, false)); showToast('Turn passes to the other side'); }
            else onChange && onChange();
          });
        } }, 'Roll a test (then the turn passes)'),
        el('button', { class: 'btn secondary', 'data-bot': 'fight-other-pass', onclick: () => { close(); takeTurnWithCost(c, false); } }, 'No roll needed — pass the turn')),
      el('div', { class: 'modal-actions' }, el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel')),
    ], { sheet: true });
  }

  function combatantRow(c) {
    const track = c.defeatTrack || { req: 0, progress: 0 };
    const zoneSel = el('select', { 'aria-label': 'Zone' },
      ...conflict.zones.map((z) => el('option', { value: z.id, selected: c.zoneId === z.id ? '' : null }, z.name)));
    zoneSel.addEventListener('change', () => save({ ...conflict, combatants: conflict.combatants.map((x) => x.id === c.id ? { ...x, zoneId: zoneSel.value } : x) }));

    const isTurn = c.side === conflict.currentSide && !c.defeated;
    // One clear next step (UX bots): only the next fighter to act gets a filled Attack button.
    const nextActor = conflict.combatants.find((x) => x.side === conflict.currentSide && !x.defeated && !x.actedThisRound);
    const isNext = !beatenSide && !!nextActor && nextActor.id === c.id;
    const keepBox = el('input', { type: 'checkbox', id: `keep-${c.id}`, 'data-bot': 'fighter-keep', 'data-bot-id': c.id });
    keepBox.disabled = conflict.keptInitiative;   // can't keep twice in a row

    const recordHit = () => {
      const gain = DATA.defeat.pointsPerHitBase;   // + attacker Quality entered on the sheet; here base hit
      const progress = track.progress + gain;
      const defeated = track.req >= 1 && progress >= track.req;
      save({ ...conflict, combatants: conflict.combatants.map((x) => x.id === c.id ? { ...x, defeatTrack: { ...track, progress }, defeated } : x) });
    };

    // Fighter card (round 2 #2): the two actions you use every turn up front; the rest in a ⋯ sheet.
    const pct = Math.min(100, Math.round((track.progress / Math.max(1, track.req)) * 100));
    const moreSheet = () => {
      const close = modal([
        el('h2', {}, c.name),
        el('div', { class: 'stat-row' }, el('span', { class: 'stat-name small' }, 'Defeat requirement'),
          stepper(track.req, (v) => { close(); save({ ...conflict, combatants: conflict.combatants.map((x) => x.id === c.id ? { ...x, defeatTrack: { ...track, req: v } } : x) }); }, { min: 0, max: 40, label: 'requirement' })),
        el('div', { class: 'sheet-actions' },
          el('button', { class: 'btn secondary', onclick: () => { close(); recordHit(); } }, `Record a hit (+${DATA.defeat.pointsPerHitBase})`),
          (!c.npc && c.charId) ? el('button', { class: 'btn secondary', disabled: c.defeated ? '' : null,
            onclick: () => { close(); extraAction(c.charId); } }, 'Extra action (1 Determination)') : null,
          // Link: Resist Defeat, lasting defeat and recovery live on the character's sheet (same defeat track).
          (!c.npc && c.charId) ? el('button', { class: 'btn secondary', onclick: () => {
            close(); setCurrentCharacterId(c.charId); location.hash = '#/sheet';
          } }, c.defeated ? 'Open sheet — Resist Defeat / recovery' : 'Open character sheet') : null,
          el('button', { class: 'btn secondary danger-btn', onclick: () => {
            close(); save({ ...conflict, combatants: conflict.combatants.filter((x) => x.id !== c.id) });
            undoToast(`Removed ${c.name}`, () => save(conflict));
          } }, 'Remove from conflict')),
        el('div', { class: 'modal-actions' }, el('button', { class: 'btn', onclick: () => close() }, 'Done')),
      ].filter((n) => n != null), { sheet: true });
    };

    return el('li', { class: 'fighter' + (c.defeated ? ' defeated' : '') + (isTurn ? ' turn' : ''), 'data-bot': 'fighter', 'data-bot-id': c.id,
        'data-bot-name': c.name, 'data-bot-side': c.side, 'data-bot-npc': c.npc ? 'yes' : 'no', 'data-bot-tier': c.tier || '', 'data-bot-char': c.charId || '',
        'data-bot-defeated': c.defeated ? 'yes' : 'no', 'data-bot-progress': track.progress, 'data-bot-req': track.req, 'data-bot-acted': c.actedThisRound ? 'yes' : 'no' },
      el('div', { class: 'combatant-head' },
        el('strong', {}, c.name),
        c.npc ? el('span', { class: 'tag' }, c.statBlock ? `${c.statBlock} · ${c.tier || 'npc'}` : (c.tier || 'npc')) : el('span', { class: 'tag' }, 'PC'),
        c.actedThisRound ? el('span', { class: 'tag' }, 'acted') : null,
        c.defeated ? el('span', { class: 'tag danger-tag' }, 'defeated') : null,
        el('button', { class: 'more-btn', 'aria-label': `More actions for ${c.name}`, onclick: moreSheet }, icon('more', { size: 20 }))),
      el('div', { class: 'combatant-ctl' }, el('span', { class: 'small muted' }, 'Zone'), zoneSel),
      el('div', { class: 'fighter-track', title: 'Hits taken / requirement to be defeated' },
        el('div', { class: 'task-bar defeat-bar' }, el('div', { class: 'task-fill' + (c.defeated ? ' danger' : ''), style: `width:${pct}%` })),
        el('span', { class: 'small muted' }, `Defeat ${track.progress} / ${track.req || '—'}`)),
      el('div', { class: 'fighter-actions' },
        el('button', { class: 'btn' + (isNext ? '' : ' secondary'), 'data-bot': 'fighter-attack', 'data-bot-id': c.id, disabled: c.defeated ? '' : null, onclick: () => attackDialog(c) },
          icon('swords', { size: 18 }), ' Attack'),
        el('button', { class: 'btn secondary', 'data-bot': 'fighter-turn', 'data-bot-id': c.id, disabled: c.defeated ? '' : null,
          onclick: () => takeTurnWithCost(c, keepBox.checked) }, 'Take turn'),
        el('label', { class: 'keep-chip', for: `keep-${c.id}`, title: `Keep the Initiative: costs ${DATA.initiative.keepInitiativeCost} Momentum (or Threat for NPCs); not twice in a row` },
          keepBox, ' Keep')));
  }

  // ---- Resolve a combatant to a "fighter" with rollable skills/drives/focuses ----
  function fighterOf(c) {
    if (!c.npc && c.charId) {
      const ch = getCharacter(c.charId);
      if (ch) return { name: ch.identity.name || 'PC', skills: ch.skills, drives: ch.drives, focuses: ch.focuses || [], isPc: true };
    }
    return { name: c.name, skills: c.skills || {}, drives: c.drives || {}, focuses: c.focuses || [], isPc: false };
  }
  const highestDrive = (drives) => Object.keys(drives || {}).sort((a, b) => drives[b] - drives[a])[0] || null;
  const rollPool = (n, tn, skillRating, focus) =>
    evaluateDice(Array.from({ length: n }, () => d20()), { tn, skillRating, focus });
  const sumSucc = (dice) => dice.reduce((s, d) => s + d.successes, 0);
  const countComp = (dice) => dice.filter((d) => d.complication).length;

  /** §3.7 attack: defender rolls first (successes + defensive assets = attacker Difficulty),
   *  then the attacker rolls; tie → attacker wins. A hit scores 2 + attacker asset Quality onto
   *  the target's defeat track; a miss banks the shortfall as defender Momentum. The attack is a
   *  skill test, so the attacker's traits shift the Difficulty (§3.6), extra d20s can be bought
   *  (§3.1, 1/2/3) and a PC may spend Determination (auto-1 before, re-roll after) — Q4. */
  function attackDialog(attacker) {
    const targets = conflict.combatants.filter((t) => t.side !== attacker.side && !t.defeated);
    if (!targets.length) { showToast('No undefeated target on the opposing side.'); return; }
    const atk = fighterOf(attacker);
    const atkChar = (!attacker.npc && attacker.charId) ? getCharacter(attacker.charId) : null;
    const atkSkill = typeDef.attackSkill || 'battle';
    const fresh = {
      targetId: targets[0].id,
      atkDrive: highestDrive(atk.drives),
      atkFocus: false,
      defSkill: (typeDef.defendSkills || ['discipline'])[0],
      defAssets: 0,
      defFocus: false,   // a defender with a focus on the defence skill crits on dice ≤ that skill (R9)
      defResult: null,   // { succ, comp, dice }
      atkResult: null,   // { dice: [values], reRolls }
      quality: 0,
      keep: false,
      traits: [],        // indices of the attacker's traits that apply (±1 Difficulty each)
      bought: 0, buyWith: 'momentum',
      autoOne: false,
      more: false,
    };
    // Restore a defender roll / rolled attack kept from an earlier open or a reload (Q1).
    const saved = readAttack();
    const st = (saved && saved.attackerId === attacker.id && saved.round === conflict.round && saved.st && targets.some((t) => t.id === saved.st.targetId))
      ? { ...fresh, ...saved.st } : fresh;
    let plan = null;
    const persist = () => writeAttack((st.defResult || st.atkResult) ? { attackerId: attacker.id, round: conflict.round, st, plan } : null);
    const wrap = el('div', {});
    // The body is drawn after the dialog opens, so name it explicitly (its h2 gets this id).
    // Closing any way but Apply still writes a rolled attack (Q1) — no free re-roll.
    let applied = false;
    const close = modal([wrap], { labelledBy: 'atk-title', onClose: () => {
      if (applied) return;
      if (plan) { const line = applyAttackPlan(plan); applied = true; if (line) showToast(`Attack kept in the story: ${line}`); onChange && onChange(); }
    } });
    render();

    function eligibleDet() {
      if (!atkChar) return false;
      const s = (atkChar.driveStatements || {})[st.atkDrive];
      return !!(atkChar.determination > 0 && s && s.text && !s.challenged);
    }
    function buyCostOf(n) { let c = 0; for (let i = 0; i < n; i++) c += DATA.dicePool.buyCosts[i] ?? 0; return c; }

    function render() {
      const target = targets.find((t) => t.id === st.targetId) || targets[0];
      const def = fighterOf(target);
      const defDrive = highestDrive(def.drives);
      const atkTN = (atk.skills[atkSkill] || 0) + (st.atkDrive ? atk.drives[st.atkDrive] : 0);
      const defTN = (def.skills[st.defSkill] || 0) + (defDrive ? def.drives[defDrive] : 0);
      const traitsAll = (atkChar && atkChar.traits) || [];
      st.traits = st.traits.filter((i) => traitsAll[i]);
      const traitDelta = st.traits.reduce((n, i) => n + (traitsAll[i].negative ? 1 : -1), 0);
      const difficulty = Math.max(0, (st.defResult ? st.defResult.succ : 0) + st.defAssets + traitDelta);
      const atkHasFocus = (atk.focuses || []).some((f) => f.skill === atkSkill);
      const defFocuses = (def.focuses || []).filter((f) => f.skill === st.defSkill);
      if (!defFocuses.length) st.defFocus = false;
      if (!eligibleDet()) st.autoOne = false;
      const locked = !!st.atkResult;   // options are fixed once the attack is rolled

      const targetSel = el('select', { 'aria-label': 'Target', 'data-bot': 'atk-target' },
        ...targets.map((t) => el('option', { value: t.id, selected: t.id === st.targetId ? '' : null }, t.name)));
      targetSel.disabled = !!st.defResult;   // the defender has rolled: the target is set
      targetSel.addEventListener('change', () => { st.targetId = targetSel.value; st.defResult = null; st.atkResult = null; render(); });

      const defSkillSel = el('select', { 'aria-label': 'Defence skill' },
        ...(typeDef.defendSkills || ['discipline']).map((s) => el('option', { value: s, selected: s === st.defSkill ? '' : null }, capOf(s))));
      defSkillSel.disabled = !!st.defResult;
      defSkillSel.addEventListener('change', () => { st.defSkill = defSkillSel.value; st.defResult = null; render(); });
      const defFocusRow = defFocuses.length ? (() => {
        const box = el('input', { type: 'checkbox', id: 'def-focus', 'data-bot': 'atk-def-focus' }); box.checked = st.defFocus;
        box.disabled = !!st.defResult;
        box.addEventListener('change', () => { st.defFocus = box.checked; render(); });
        return el('label', { class: 'toggle-row', for: 'def-focus' },
          el('span', {}, `Focus applies (${defFocuses.map((f) => f.name).join(', ')}): each die ${def.skills[st.defSkill] || 0} or under counts as ${DATA.crit.naturalOne}`), box);
      })() : null;

      // ---- the attacker's extras (folded): traits, bought dice, Determination ----
      const pools = getPools();
      const cost = buyCostOf(st.bought);
      const payWith = attacker.npc ? 'threat-npc' : st.buyWith;
      const canBuyMore = 2 + st.bought < DATA.dicePool.max;
      const extras = [];
      if (traitsAll.length) {
        extras.push(el('p', { class: 'small muted' }, 'Traits that apply ', cite('Traits'), ' (negative +1 Difficulty, positive −1):'));
        traitsAll.forEach((tr, i) => {
          const box = el('input', { type: 'checkbox', id: `atk-tr-${i}`, 'data-bot': 'atk-trait' }); box.checked = st.traits.includes(i); box.disabled = locked;
          box.addEventListener('change', () => { st.traits = box.checked ? [...st.traits, i] : st.traits.filter((x) => x !== i); persist(); render(); });
          extras.push(el('label', { class: 'toggle-row', for: `atk-tr-${i}` }, el('span', {}, tr.name, el('span', { class: 'tag' }, tr.negative ? 'negative' : 'positive')), box));
        });
      }
      extras.push(el('div', { class: 'stat-row' }, el('span', { class: 'stat-name small' }, `Buy extra dice (max ${DATA.dicePool.max - 2})`),
        stepper(st.bought, (v) => { if (locked) return; if (v > st.bought && !canBuyMore) return; st.bought = v; render(); }, { min: 0, max: DATA.dicePool.max - 2, label: 'bought dice', bot: 'atk-buy' })));
      if (st.bought) {
        if (attacker.npc) extras.push(el('p', { class: 'small muted' }, `Cost: ${cost} Threat from the GM’s pool (has ${pools.threat}).`));
        else {
          const sel = el('select', { 'aria-label': 'Pay bought dice with', 'data-bot': 'atk-buy-with' },
            el('option', { value: 'momentum', selected: st.buyWith === 'momentum' ? '' : null }, `spend ${cost} Momentum`),
            el('option', { value: 'threat', selected: st.buyWith === 'threat' ? '' : null }, `give the GM ${cost} Threat`));
          sel.disabled = locked;
          sel.addEventListener('change', () => { st.buyWith = sel.value; render(); });
          extras.push(el('div', { class: 'field' }, el('span', {}, 'Pay with'), sel));
        }
      }
      if (atkChar) {
        const box = el('input', { type: 'checkbox', id: 'atk-auto1', 'data-bot': 'atk-auto1' }); box.checked = st.autoOne; box.disabled = locked || !eligibleDet();
        box.addEventListener('change', () => { st.autoOne = box.checked; });
        extras.push(el('label', { class: 'toggle-row', for: 'atk-auto1' },
          el('span', {}, eligibleDet() ? 'Spend 1 Determination: one automatic 1' : atkChar.determination < 1 ? 'Determination: none left' : 'Determination: needs an unchallenged statement on this drive'), box));
      }
      const extrasOn = st.traits.length + (st.bought ? 1 : 0) + (st.autoOne ? 1 : 0);
      const moreBox = el('details', { class: 'roll-adv' },
        el('summary', { 'data-bot': 'atk-more' }, 'More options — traits, extra dice, Determination', extrasOn ? el('span', { class: 'tag' }, `${extrasOn} on`) : null),
        ...extras);
      moreBox.open = st.more || extrasOn > 0;
      moreBox.addEventListener('toggle', () => { st.more = moreBox.open; });

      // Filter nullish so a `? … : null` branch can't leave a stray "null" text node.
      wrap.replaceChildren(...[
        el('h2', { id: 'atk-title' }, `Attack — ${atk.name}`, cite('Defeat & recovery')),
        el('p', { class: 'small muted' }, `${capOf(atkSkill)} conflict. The defender rolls first; their successes + defensive assets set your Difficulty. Tie goes to the attacker. Once rolled, the attack counts even if you close this box.`),

        el('div', { class: 'field' }, el('span', {}, 'Target'), targetSel),

        // --- Defender rolls first ---
        el('h3', { class: 'sub' }, `Defender: ${def.name}`),
        el('div', { class: 'field' }, el('span', {}, 'Defence skill'), defSkillSel),
        el('p', { class: 'small muted' + (isNovice() ? ' gloss' : '') }, `Defence pool: ${capOf(st.defSkill)} ${def.skills[st.defSkill] || 0} + ${defDrive ? driveName(defDrive) : '—'} ${defDrive ? def.drives[defDrive] : 0} = TN ${defTN}${isNovice() ? ` (${HELP.plain.tn})` : ''}`),
        el('div', { class: 'stat-row' }, el('span', { class: 'stat-name small' }, 'Defensive assets in zone (+1 Diff each)'),
          stepper(st.defAssets, (v) => { if (locked) return; st.defAssets = v; persist(); render(); }, { min: 0, max: 6, label: 'defensive assets', bot: 'atk-assets' })),
        defFocusRow,
        el('div', { class: 'cta-row' },
          // One defender roll per attack: re-rolling it for free is gone (Q1).
          st.defResult ? null : el('button', { class: 'btn', 'data-bot': 'atk-def-roll', onclick: () => {
            const dice = rollPool(2, defTN, def.skills[st.defSkill] || 0, st.defFocus);
            st.defResult = { succ: sumSucc(dice), comp: countComp(dice), dice: dice.map((d) => d.value) }; persist(); render();
          } }, 'Roll defender'),
          st.defResult ? el('span', { class: 'small', 'data-bot': 'atk-def', 'data-bot-dice': st.defResult.dice.join(','), 'data-bot-tn': defTN,
            'data-bot-rating': def.skills[st.defSkill] || 0, 'data-bot-successes': st.defResult.succ, 'data-bot-assets': st.defAssets, 'data-bot-diff': difficulty,
            'data-bot-traits': traitDelta, 'data-bot-npc': target.npc ? 'yes' : 'no' }, `Defender rolled [${st.defResult.dice.join(', ')}] → ${st.defResult.succ} success${st.defResult.succ === 1 ? '' : 'es'}${st.defResult.comp ? ` · ${st.defResult.comp} complication${st.defResult.comp === 1 ? '' : 's'} (a 20: trouble for the defender, the GM's to describe)` : ''}`) : el('span', { class: 'small muted' }, 'not rolled')),
        el('p', {}, el('span', { class: 'pill' + (isNovice() ? ' gloss' : '') }, `Attacker Difficulty: ${difficulty}${traitDelta ? ` (traits ${traitDelta > 0 ? '+' : ''}${traitDelta})` : ''}${isNovice() ? ` (${HELP.plain.difficulty})` : ''}`)),

        // --- Attacker rolls ---
        el('h3', { class: 'sub' }, `Attacker: ${atk.name}`),
        (() => {
          const driveSel = el('select', { 'aria-label': 'Attack drive' },
            ...Object.keys(atk.drives || {}).sort((a, b) => atk.drives[b] - atk.drives[a])
              .map((id) => el('option', { value: id, selected: id === st.atkDrive ? '' : null }, `${driveName(id)} ${atk.drives[id]}`)));
          driveSel.disabled = locked;
          driveSel.addEventListener('change', () => { st.atkDrive = driveSel.value; render(); });
          return el('div', { class: 'field' }, el('span', {}, 'Attack drive'), driveSel);
        })(),
        el('p', { class: 'small muted' + (isNovice() ? ' gloss' : '') }, `Attack pool: ${capOf(atkSkill)} ${atk.skills[atkSkill] || 0} + drive = TN ${atkTN} · ${2 + st.bought} dice${isNovice() ? ` (${HELP.plain.tn})` : ''}`),
        atkHasFocus ? (() => {
          const box = el('input', { type: 'checkbox', id: 'atk-focus' }); box.checked = st.atkFocus; box.disabled = locked;
          box.addEventListener('change', () => { st.atkFocus = box.checked; render(); });
          return el('label', { class: 'toggle-row', for: 'atk-focus' }, el('span', {}, `Focus applies (${(atk.focuses || []).filter((f) => f.skill === atkSkill).map((f) => f.name).join(', ')}): each die ${atk.skills[atkSkill]} or under counts as ${DATA.crit.naturalOne}`), box);
        })() : null,
        moreBox,
        el('div', { class: 'cta-row' },
          st.atkResult ? null : el('button', { class: 'btn' + (st.defResult ? '' : ' secondary'), 'data-bot': 'atk-roll', disabled: st.defResult ? null : '', onclick: () => {
            if (!st.defResult) { showToast('Roll the defender first.'); return; }
            const p0 = getPools();
            if (st.bought && attacker.npc && p0.threat < cost) { showToast(`Not enough Threat for the extra dice (needs ${cost}).`); return; }
            if (st.bought && !attacker.npc && st.buyWith === 'momentum' && p0.momentum < cost) { showToast(`Not enough Momentum (needs ${cost}).`); return; }
            const values = Array.from({ length: 2 + st.bought }, () => d20());
            if (st.autoOne) values[0] = 1;
            st.atkResult = { dice: values, reRolls: 0 }; render();
          } }, 'Roll attack'),
          st.atkResult ? attackDiceRow(atkTN, atk.skills[atkSkill] || 0, attacker) : el('span', { class: 'small muted' }, 'not rolled')),

        // --- Resolve ---
        st.atkResult ? resolveBlock(target, difficulty, atkTN, atk.skills[atkSkill] || 0, cost, payWith) : null,
        el('div', { class: 'modal-actions' }, el('button', { class: 'btn secondary', onclick: () => close() }, st.atkResult ? 'Close (it is applied anyway)' : 'Close')),
      ].filter((k) => k != null));
    }

    function evalAtk(atkTN, rating) { return evaluateDice(st.atkResult.dice, { tn: atkTN, skillRating: rating, focus: st.atkFocus }); }

    /** The rolled dice; a PC with Determination and a statement on this drive may re-roll chosen dice. */
    function attackDiceRow(atkTN, rating, attackerC) {
      const dice = evalAtk(atkTN, rating);
      const succ = sumSucc(dice), comp = countComp(dice);
      const detLeft = atkChar ? atkChar.determination - (st.autoOne ? 1 : 0) - st.atkResult.reRolls : 0;
      const canRe = eligibleDet() && detLeft > 0;
      const selected = new Set();
      const chips = dice.map((d, i) => {
        const cls = d.complication ? 'die comp' : d.crit ? 'die crit' : d.success ? 'die hit' : 'die miss';
        const chip = el('button', { type: 'button', class: cls, 'aria-pressed': 'false', 'data-bot': 'atk-die', 'data-bot-index': i }, String(d.value));
        if (canRe) chip.addEventListener('click', () => {
          if (selected.has(i)) { selected.delete(i); chip.classList.remove('sel'); chip.setAttribute('aria-pressed', 'false'); }
          else { selected.add(i); chip.classList.add('sel'); chip.setAttribute('aria-pressed', 'true'); }
        });
        return chip;
      });
      return el('div', { class: 'atk-dice' },
        el('div', { class: 'dice-row' }, ...chips),
        el('span', { class: 'small', 'data-bot': 'atk-atk', 'data-bot-dice': st.atkResult.dice.join(','), 'data-bot-tn': atkTN,
          'data-bot-rating': rating, 'data-bot-focus': st.atkFocus ? 'yes' : 'no', 'data-bot-successes': succ,
          'data-bot-bought': st.bought, 'data-bot-auto1': st.autoOne ? 'yes' : 'no', 'data-bot-rerolls': st.atkResult.reRolls,
          'data-bot-npc': attackerC.npc ? 'yes' : 'no' }, `→ ${succ} success${succ === 1 ? '' : 'es'}${comp ? ` · ${comp} complication${comp === 1 ? '' : 's'}` : ''}`),
        canRe ? el('div', { class: 'cta-row' },
          el('span', { class: 'small muted' }, `Tap dice, then re-roll them for 1 Determination (${detLeft} left).`),
          el('button', { class: 'btn small secondary', 'data-bot': 'atk-reroll', onclick: () => {
            if (!selected.size) { showToast('Select at least one die to re-roll.'); return; }
            for (const i of selected) st.atkResult.dice[i] = d20();
            st.atkResult.reRolls++; render();
          } }, 'Re-roll selected')) : null);
    }

    /** Applying the attack ends the turn; Keep the Initiative lets an ally act next instead. */
    function keepRow() {
      const box = el('input', { type: 'checkbox', id: 'atk-keep', 'data-bot': 'atk-keep' });
      box.checked = !!st.keep; box.disabled = conflict.keptInitiative;
      box.addEventListener('change', () => { st.keep = box.checked; render(); });
      return el('label', { class: 'toggle-row', for: 'atk-keep' },
        el('span', {}, conflict.keptInitiative ? 'The turn passes to the other side (the Initiative was kept last turn).'
          : `The turn then passes to the other side. Keep the Initiative instead (${DATA.initiative.keepInitiativeCost} ${attacker.npc ? 'Threat' : 'Momentum'}; an ally acts next at +${DATA.initiative.keepInitiativePenalty} Difficulty)`), box);
    }

    function resolveBlock(target, difficulty, atkTN, rating, cost, payWith) {
      const dice = evalAtk(atkTN, rating);
      const succ = sumSucc(dice);
      const hit = succ >= difficulty;   // tie → attacker wins (§3.7)
      const shortfall = Math.max(0, difficulty - succ);
      const extra = hit ? succ - difficulty : 0;   // extra successes are Momentum (§3.1)
      const score = DATA.defeat.pointsPerHitBase + st.quality;
      plan = { attackerId: attacker.id, targetId: target.id, attackerName: attacker.name, targetName: target.name,
        attackerNpc: !!attacker.npc, targetNpc: !!target.npc, attackerCharId: atkChar ? atkChar.id : null,
        hit, score, extra, shortfall, keep: !!st.keep, buyCost: cost, buyWith: payWith === 'threat-npc' ? 'threat' : payWith,
        detSpent: (st.autoOne ? 1 : 0) + st.atkResult.reRolls, complications: countComp(dice) };
      persist();
      const apply = () => {
        const p = plan; plan = null; applied = true; writeAttack(null);
        const line = applyAttackPlan(p);
        if (line) showToast(line);
        close(); onChange && onChange();
      };
      const box = el('div', { class: 'recover-opt', 'data-bot': 'atk-resolve', 'data-bot-hit': hit ? 'yes' : 'no', 'data-bot-diff': difficulty,
        'data-bot-shortfall': shortfall, 'data-bot-score': hit ? score : 0, 'data-bot-target': target.id },
        el('h3', { class: 'sub' }, hit ? 'HIT' : 'Miss'));
      if (hit) {
        box.append(
          el('div', { class: 'stat-row' }, el('span', { class: 'stat-name small' }, 'Attacker asset Quality'),
            stepper(st.quality, (v) => { st.quality = v; render(); }, { min: 0, max: 5, label: 'asset quality' })),
          el('p', { class: 'small muted' }, `Scores ${DATA.defeat.pointsPerHitBase} + ${st.quality} = ${score} onto ${target.name}’s defeat track.`
            + (extra ? ` ${extra} extra success${extra === 1 ? '' : 'es'} → +${extra} ${attacker.npc ? 'Threat (NPC Momentum)' : 'Momentum'}.` : '')),
          keepRow(),
          el('button', { class: 'btn', 'data-bot': 'atk-apply', onclick: apply }, `Apply hit (+${score})`));
      } else {
        box.append(
          el('p', { class: 'small muted' }, `Missed — the defender's side gains the shortfall (${shortfall}) as Momentum${target.npc ? '; an NPC has no Momentum pool, so it goes to Threat' : ''}.`),
          keepRow(),
          el('button', { class: 'btn', 'data-bot': 'atk-apply', onclick: apply }, `Bank ${shortfall} ${target.npc ? 'Threat' : 'Momentum'}`));
      }
      return box;
    }
  }

  /** Determination spend §3.1: spend 1 to act again (stacks with Keep the Initiative).
   *  Gated on the PC having Determination and an unchallenged drive statement to support it. */
  function extraAction(charId) {
    const ch = getCharacter(charId);
    if (!ch) { showToast('Character not found.'); return; }
    if (ch.determination < 1) { showToast(`${ch.identity.name || 'This character'} has no Determination.`); return; }
    if (!hasSupportingStatement(ch)) { showToast('Extra action needs an unchallenged drive statement to support it.'); return; }
    saveCharacter({ ...ch, determination: clampDetermination(ch.determination - 1) });
    showToast(`${ch.identity.name || 'PC'}: extra action — act again (−1 Determination)`);
    onChange && onChange();
  }

  function addCombatantDialog(side) {
    const pcs = listCharacters();
    const compendium = [
      ...NPCS.archetypes.map((n) => ({ ...n, group: 'Archetypes' })),
      ...NPCS.iconics.map((n) => ({ ...n, group: 'Iconics' })),
      ...expansionNpcs().map((n) => ({ ...n, group: 'Expansion' })),   // toggle-gated
    ];
    const pcSel = el('select', { 'aria-label': 'Player character' }, el('option', { value: '' }, 'Player character…'),
      ...pcs.map((c) => el('option', { value: c.id }, c.identity.name || 'Unnamed')));
    const npcSel = el('select', { 'aria-label': 'NPC' }, el('option', { value: '' }, 'Drop in an NPC…'),
      ...compendium.map((n, i) => el('option', { value: String(i) }, `${n.name} (${n.tier}${n.group === 'Iconics' ? ' · iconic' : ''})`)));
    const zoneSel = el('select', { 'aria-label': 'Zone' }, ...conflict.zones.map((z) => el('option', { value: z.id }, z.name)));

    const addPc = () => {
      const c = pcs.find((x) => x.id === pcSel.value); if (!c) return;
      // §3.7 defeat requirement ≈ defender's relevant (defence) skill + defensive asset Quality.
      const req = defeatRequirementFor(c, conflict.type);
      commit({ id: uid(), charId: c.id, name: c.identity.name || 'Unnamed', side, zoneId: zoneSel.value, npc: false, actedThisRound: false, defeated: !!(c.state && c.state.defeated), defeatTrack: { req, progress: (c.state && c.state.defeatTrack && c.state.defeatTrack.progress) || 0 } });
    };
    const addNpc = () => {
      const n = compendium[Number(npcSel.value)]; if (!n) return;
      // Store the NPC's skills/drives/focuses so the attack flow can roll its pool.
      commit({ id: uid(), name: n.name, side, zoneId: zoneSel.value, npc: true, tier: n.tier,
        skills: { ...n.skills }, drives: { ...n.drives }, focuses: (n.focuses || []).map((f) => ({ ...f })),
        actedThisRound: false, defeated: false, defeatTrack: { req: npcDefaultReq(n.tier), progress: 0 } });
    };
    const commit = (combatant) => { save({ ...conflict, combatants: [...conflict.combatants, combatant] }); close(); };
    // A Minor NPC (guard, thug, servant) built from the book's Minor recipe: out at the first hit
    // (test 2026-12-31 R21; NPCS.tierRecipes.minor, DATA.defeat.minorNpcsDefeatedInstantly).
    const minorName = el('input', { type: 'text', value: '', placeholder: 'e.g. Guard, Thug, Servant', 'aria-label': 'Minor NPC name', 'data-bot': 'minor-name' });
    const addMinor = () => commit(minorNpc(minorName.value.trim() || 'Minor NPC', side, zoneSel.value, conflict.type));

    const close = modal([
      el('h2', {}, `Add to ${SIDE_NAME[side]}`),
      el('div', { class: 'field' }, el('span', {}, 'Zone'), zoneSel),
      el('div', { class: 'field' }, el('span', {}, 'Player character'), pcSel),
      el('div', { class: 'cta-row' }, el('button', { class: 'btn secondary', onclick: addPc }, 'Add PC')),
      el('div', { class: 'field' }, el('span', {}, 'NPC compendium'), npcSel),
      el('div', { class: 'cta-row' }, el('button', { class: 'btn secondary', onclick: addNpc }, 'Add NPC')),
      el('div', { class: 'field' }, el('span', {}, 'Minor NPC (out at the first hit)'), minorName),
      el('div', { class: 'cta-row' }, el('button', { class: 'btn secondary', 'data-bot': 'add-minor', onclick: addMinor }, 'Add Minor NPC')),
      el('div', { class: 'modal-actions' }, el('button', { class: 'btn', onclick: () => close() }, 'Done')),
    ]);
  }

  // Radical UI (2026-10-07): the zone strip became a board. Each fighter is a token in its zone;
  // drag a token onto another zone, or tap a token then tap a zone (keyboard + screen reader path).
  // Moving between zones is the same free reposition as the fighter card's zone picker.
  const moveTo = (cid, zid) => {
    boardPick = null;
    const c0 = conflict.combatants.find((x) => x.id === cid);
    if (!c0 || c0.zoneId === zid) return onChange && onChange();
    save({ ...conflict, combatants: conflict.combatants.map((x) => x.id === cid ? { ...x, zoneId: zid } : x) });
  };
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const token = (c) => {
    const t = el('button', { class: `token side-${c.side}` + (c.defeated ? ' out' : '') + (boardPick === c.id ? ' picked' : ''),
      'aria-pressed': boardPick === c.id ? 'true' : 'false', 'aria-label': `${c.name}, side ${c.side.toUpperCase()}${c.defeated ? ', defeated' : ''} — tap then pick a zone`,
      title: c.name, 'data-initials': initials(c.name) });
    let start = null, dragged = false;
    t.addEventListener('pointerdown', (e) => { start = { x: e.clientX, y: e.clientY }; dragged = false; t.setPointerCapture(e.pointerId); });
    t.addEventListener('pointermove', (e) => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!dragged && Math.hypot(dx, dy) < 8) return;
      dragged = true; t.classList.add('dragging'); t.style.transform = `translate(${dx}px, ${dy}px)`;
    });
    t.addEventListener('pointerup', (e) => {
      if (!start) return;
      start = null;
      if (!dragged) return;
      t.style.transform = ''; t.classList.remove('dragging');
      t.style.visibility = 'hidden';
      const under = document.elementFromPoint(e.clientX, e.clientY);
      t.style.visibility = '';
      const zone = under && under.closest('[data-zone]');
      if (zone) moveTo(c.id, zone.dataset.zone);
    });
    t.addEventListener('click', () => {
      if (dragged) { dragged = false; return; }
      boardPick = boardPick === c.id ? null : c.id; onChange && onChange();
    });
    return t;
  };
  const zoneStrip = el('div', { class: 'zone-board' + (boardPick ? ' picking' : ''), role: 'group', 'aria-label': 'Zone board' },
    ...conflict.zones.map((z) => {
      const here = conflict.combatants.filter((c) => c.zoneId === z.id);
      return el('div', { class: 'zone-cell', dataset: { zone: z.id } },
        boardPick
          ? el('button', { class: 'zone-cell-name zone-target', onclick: () => moveTo(boardPick, z.id) }, icon('flag', { size: 12 }), ` ${z.name}`)
          : el('span', { class: 'zone-cell-name' }, z.name),
        // Each token carries a short name under it (understanding test: "S" alone was not readable).
        el('div', { class: 'zone-tokens' }, ...here.map((x) => el('span', { class: 'token-wrap' }, token(x), el('span', { class: 'token-name', 'aria-hidden': 'true' }, String(x.name || '?').split(/\s+/).find((w) => !/^(Duke|Lady|Dr\.?|Count|Baron|Lord)$/i.test(w)) || x.name)))));
    }));
  const headMore = () => {
    const close = modal([
      el('h2', {}, 'Conflict'),
      el('div', { class: 'sheet-actions' },
        el('button', { class: 'btn secondary danger-btn', 'data-bot': 'conflict-end', onclick: async () => {
          close();
          if (await confirmModal('End the conflict? The tracker is cleared.', { okLabel: 'End conflict' })) {
            appendFeed({ kind: 'combat', text: 'The fight is over.' });
            save(null);
          }
        } }, 'End conflict')),
      el('div', { class: 'modal-actions' }, el('button', { class: 'btn', onclick: () => close() }, 'Done')),
    ], { sheet: true });
  };

  return el('div', { class: 'conflict-board' },
    el('section', { class: 'card conflict-head' },
      el('div', { class: 'section-head' },
        el('h2', { class: 'sec' }, 'Conflict', cite('Conflict turn order')),
        help('conflict'),
        el('button', { class: 'more-btn', 'aria-label': 'Conflict options', 'data-bot': 'conflict-more', onclick: headMore }, icon('more', { size: 20 }))),
      header,
      zoneStrip,
      zonesUI,
      el('div', { class: 'cta-row' },
      // §6: default = the opposing side opens next round; pay 2 to keep the opener on your side.
      // Filled only once nobody on the acting side can still act — otherwise a fighter's Attack is the next step.
      el('button', { class: 'btn' + (beatenSide || conflict.combatants.some((x) => x.side === conflict.currentSide && !x.defeated && !x.actedThisRound) ? ' secondary' : ''), 'data-bot': 'conflict-next', onclick: () => save(nextRound(conflict, false)) }, 'Next round'),
      conflict.lastActorId ? el('button', { class: 'btn secondary', onclick: () => {
        const last = conflict.combatants.find((x) => x.id === conflict.lastActorId);
        if (!spendKeepCost(last ? last.npc : false, 'Keep the opener')) return;
        save(nextRound(conflict, true));
      } }, 'Keep opener (2)') : null)),
    el('div', { class: 'conflict-sides' }, sideBlock('a'), el('div', { class: 'conflict-vs', 'aria-hidden': 'true' }, el('span', {}, 'VS')), sideBlock('b')));
}

// Zone-board selection (tap a token, then a zone). Survives the re-render it triggers.
let boardPick = null;
// The last won/lost state scrolled into view (so it scrolls once, not on every redraw).
let lastWonKey = null;

function capOf(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
