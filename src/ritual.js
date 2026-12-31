// ritual.js — the full-screen roll ritual (Play redesign, 2026-10-07).
//
// Three big-tile steps instead of dropdowns: what you are doing (skill) → why it matters (drive,
// with the statement that backs it) → how hard (Difficulty) and whether a focus applies. Then the
// real roll dialog takes over, already rolled, so every rule (crits, complications, Momentum,
// Determination re-rolls, talents, succeed at a cost) runs through the one engine in roller.js.
// "More options" opens the same dialog unrolled, with the choices filled in.

import { el, callName } from './core.js';
import { icon } from './icons.js';
import { modal } from './ui.js';
import { openRollDialog } from './roller.js';
import { driveName } from './content.js';
import { DATA } from '../data.js';
import { Settings } from './settings.js';
import { withSpark } from './spark.js';
import { HELP } from '../data-help.js';
import { currentScene } from './store.js';

const SKILL_ICO = { battle: 'swords', communicate: 'group', discipline: 'shield', move: 'up', understand: 'compass' };

// Novice level: one plain line under each step's heading.
const GUIDE = [
  'Pick the kind of thing you are attempting. The number is your skill.',
  'Your target number is skill + drive: each die at or under it succeeds.',
  'The Difficulty is how many successes you need. A focus makes more dice count double.',
];

// `opts.skill` (the scene screen's verb buttons) starts on the drive step; `opts.verb` adds a
// "What do you try?" line whose text rides into the roll log as the action (scene story line).
export function openRollRitual(c, onDone = null, opts = {}) {
  if (!c) return;
  const preSkill = DATA.skills.some((s) => s.id === opts.skill) ? opts.skill : null;
  // Veteran level: straight to the full roll dialog.
  if (Settings.level() === 'veteran') { openRollDialog(c, onDone, { skill: preSkill, action: opts.action || '' }); return; }
  const st = { step: preSkill ? 1 : 0, skill: preSkill, drive: null, difficulty: 1, focus: false, action: opts.action || '' };
  const body = el('div', { class: 'ritual' });
  let close = () => {};
  // Book order, not by rating (round 2: the biggest number on top read as the answer).
  const drives = () => Object.keys(c.drives || {});
  const focusesFor = (sid) => (c.focuses || []).filter((f) => f.skill === sid);

  const head = (title, n) => el('div', { class: 'ritual-head' },
    el('div', { class: 'ritual-dots', 'aria-hidden': 'true' }, ...[0, 1, 2].map((k) => el('i', { class: k === n ? 'on' : k < n ? 'done' : '' }))),
    el('h2', { id: 'ritual-title' }, title),
    Settings.level() === 'novice' ? el('p', { class: 'small muted ritual-guide' }, GUIDE[n]) : null);
  const back = () => el('button', { class: 'chip', onclick: () => { st.step--; draw(); } }, icon('undo', { size: 14 }), 'Back');
  const first = callName(c.identity && c.identity.name);
  const fill = (t) => t.replace(/\{name\}/g, first);
  // The plain verb and the book's skill name together (play session: "Figure out" vs "Understand 5").
  const skillLabel = (id) => { const name = DATA.skills.find((s) => s.id === id).name; const v = HELP.verbs[id]; return v && v !== name ? `${v} (${name})` : name; };

  function stepSkill() {
    return [head('What are you doing?', 0),
      el('div', { class: 'ritual-grid' }, ...DATA.skills.map((s) => el('button', {
        class: 'ritual-tile', 'aria-label': `${s.name} ${c.skills[s.id]} — ${s.tag}`, 'data-bot': 'ritual-skill', 'data-bot-skill': s.id, 'data-bot-rating': c.skills[s.id],
        onclick: () => { st.skill = s.id; st.focus = false; st.step = 1; draw(); } },
        el('span', { class: 'ritual-ico' }, icon(SKILL_ICO[s.id] || 'd20', { size: 22 })),
        el('strong', { class: 'ritual-num num' }, String(c.skills[s.id])),
        el('span', { class: 'ritual-name' }, s.name),
        el('span', { class: 'ritual-sub' }, s.tag))))];
  }

  function stepDrive() {
    const sk = c.skills[st.skill];
    const actionBox = opts.verb ? el('input', { type: 'text', class: 'ritual-action', 'data-bot': 'ritual-action', value: st.action,
      placeholder: `${opts.verb}… what exactly? (optional)`, 'aria-label': 'What do you try?' }) : null;
    if (actionBox) actionBox.addEventListener('input', () => { st.action = actionBox.value; });
    // The "true, not biggest" rule sits right under the question in normal text (understanding test:
    // the hurried reader picked the biggest number; the hint was small grey text below the box).
    // Retry round 2 (understanding test): the reader could not see what the scene was about, did not
    // know what the drive numbers meant, and found no way back (Back sat below a long list).
    const sc = currentScene();
    const scLine = sc && (sc.stakes || sc.where) ? el('p', { class: 'small ritual-scene', 'data-bot': 'ritual-scene' },
      el('strong', {}, 'This scene: '), [sc.where, sc.stakes ? `at stake: ${sc.stakes}` : ''].filter(Boolean).join(' — ')) : null;
    return [el('div', { class: 'ritual-top' }, back()), head(fill(HELP.scene.driveQ), 1),
      el('p', { class: 'ritual-hint', 'data-bot': 'drive-hint' }, fill(HELP.scene.driveHint)),
      scLine,
      el('p', { class: 'ritual-skill-line small' }, 'Skill: ', el('strong', {}, `${skillLabel(st.skill)} ${sk}`)),
      el('p', { class: 'small muted', 'data-bot': 'drive-numbers' }, fill(HELP.scene.driveNumbers).replace('{dice}', String(DATA.dicePool.base))),
      actionBox ? withSpark(actionBox, 'action', {}, 'Roll homebrew words') : null,
      el('p', { class: 'small muted', 'data-bot': 'drive-count' }, `${first}’s ${drives().length} drives — scroll to see them all.`),
      el('div', { class: 'ritual-list' }, ...drives().map((id) => {
        const s = c.driveStatements && c.driveStatements[id];
        const tag = (DATA.drives.find((d) => d.id === id) || {}).tag || '';
        return el('button', { class: 'ritual-row', 'data-bot': 'ritual-drive', 'data-bot-drive': id, 'data-bot-rating': c.drives[id], 'data-bot-tn': sk + c.drives[id],
          'data-bot-statement': s && s.text && !s.challenged ? 'yes' : 'no', onclick: () => { st.drive = id; st.step = 2; draw(); } },
          // Round 2 marker: the card reads as a reason first (name, meaning, belief); the numbers come
          // last and small, so the biggest number no longer looks like the answer.
          el('span', { class: 'ritual-row-text' },
            el('strong', {}, driveName(id), tag ? el('span', { class: 'muted ritual-row-tag' }, ` — ${tag.toLowerCase()}`) : null),
            s && s.text ? el('span', { class: 'small' + (s.challenged ? ' struck' : '') }, `“${s.text}”`)
              : el('span', { class: 'small muted' }, 'No statement written — you can still pick it, but Determination can’t help this roll'),
            el('span', { class: 'small muted ritual-row-nums gloss', 'aria-label': `Cares ${c.drives[id]}, roll ${sk + c.drives[id]} or under` },
              `Cares ${c.drives[id]} · roll ${sk + c.drives[id]} or under`)));
      }))];
  }

  function stepDifficulty() {
    const sk = c.skills[st.skill], tn = sk + c.drives[st.drive];
    // The character's complications (negative traits) are offered here, where Difficulty is set
    // (test 2026-12-31 R14: a new complication was only under More options). Each one that fits adds 1.
    if (!st.traits) st.traits = new Set();
    const negs = (c.traits || []).map((t, i) => ({ t, i })).filter(({ t }) => t.negative);
    const need = Math.min(DATA.difficulty.length - 1, st.difficulty + [...st.traits].filter((i) => (c.traits[i] || {}).negative).length);
    const fs = focusesFor(st.skill);
    const d = DATA.difficulty[st.difficulty];
    const pool = DATA.dicePool.base;
    const roll = (auto) => () => {
      close();
      openRollDialog(c, onDone, { skill: st.skill, drive: st.drive, difficulty: st.difficulty, focus: st.focus, autoRoll: auto, action: st.action.trim(), traits: [...st.traits] });
    };
    return [head('How hard is it?', 2),
      el('div', { class: 'ritual-diff', role: 'radiogroup', 'aria-label': 'Difficulty' }, ...DATA.difficulty.map((x) =>
        el('button', { class: 'ritual-pip' + (x.value === st.difficulty ? ' on' : ''), role: 'radio', 'data-bot': 'ritual-diff', 'data-bot-value': x.value,
          'aria-checked': x.value === st.difficulty ? 'true' : 'false', 'aria-label': `${x.value} ${x.name}`,
          onclick: () => { st.difficulty = x.value; draw(); } }, String(x.value)))),
      el('p', { class: 'small muted', 'data-bot': 'diff-who' }, fill(Settings.journal() ? HELP.scene.soloDifficulty : HELP.scene.gmDifficulty)),
      el('p', { class: 'ritual-diff-name' }, el('strong', {}, d.name), el('span', { class: 'small muted' }, ` — ${d.example}`)),
      negs.length ? el('div', { class: 'ritual-traits', 'data-bot': 'ritual-traits' },
        el('p', { class: 'small' }, el('strong', {}, `${first}’s complications`), ' — tap one if it makes this harder (+1 Difficulty):'),
        ...negs.map(({ t, i }) => el('button', { class: 'chip wrap-chip' + (st.traits.has(i) ? ' on' : ''), 'aria-pressed': st.traits.has(i) ? 'true' : 'false', 'data-bot': 'ritual-trait', 'data-bot-index': i,
          onclick: () => { st.traits.has(i) ? st.traits.delete(i) : st.traits.add(i); draw(); } }, t.name))) : null,
      fs.length ? el('button', { class: 'ritual-focus' + (st.focus ? ' on' : ''), 'aria-pressed': st.focus ? 'true' : 'false', 'data-bot': 'ritual-focus', 'data-bot-on': st.focus ? 'yes' : 'no',
        onclick: () => { st.focus = !st.focus; draw(); } },
        icon(st.focus ? 'check' : 'target', { size: 16 }),
        el('span', {}, `Focus applies: ${fs.map((f) => f.name).join(' / ')}`),
        el('span', { class: 'small muted' }, `tap if it fits: each die of ${sk} or under counts as ${DATA.crit.naturalOne} successes`)) : null,
      // Round 3: say back the reason picked, so a hurried tap on the first card gets a second look.
      whyLine(),
      el('div', { class: 'ritual-sum' },
        el('span', {}, `${skillLabel(st.skill)} ${sk} + ${driveName(st.drive)} ${c.drives[st.drive]}`),
        el('strong', { class: 'num gloss', 'data-bot': 'ritual-sum' }, `Roll ${pool} dice; each ${tn} or under is a success; you need ${need}`)),
      el('button', { class: 'btn ritual-go', 'data-bot': 'ritual-go', onclick: roll(true) }, icon('d20', { size: 24 }), ' Roll'),
      el('div', { class: 'ritual-foot' }, back(),
        el('button', { class: 'chip', 'data-bot': 'ritual-more', onclick: roll(false) }, icon('plus', { size: 14 }), 'More options'))];
  }

  function whyLine() {
    const s = c.driveStatements && c.driveStatements[st.drive];
    return el('p', { class: 'small ritual-why', 'data-bot': 'ritual-why' },
      el('strong', {}, `Why: ${driveName(st.drive)}`), s && s.text ? ` — “${s.text}”` : ' (no statement written)',
      el('button', { class: 'link-btn', 'data-bot': 'ritual-why-change', onclick: () => { st.step = 1; draw(); } }, 'Not the reason? Change it'));
  }

  function draw() {
    const kids = [stepSkill, stepDrive, stepDifficulty][st.step]();
    body.replaceChildren(...kids.filter((k) => k != null));
    const first = body.querySelector('input.ritual-action') || body.querySelector('button.ritual-tile, button.ritual-row, .ritual-go');
    if (first) first.focus({ preventScroll: true });
  }
  draw();   // first step before the modal opens, so the dialog takes its name from the heading
  close = modal([body], { sheet: true, labelledBy: 'ritual-title' });
  return close;
}
