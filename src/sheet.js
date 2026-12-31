// sheet.js — character list + full live in-play sheet (Phase 2).
// Editable in-play tracking: Momentum/Threat/Determination header, drive-statement
// challenge/recover (§3.8), traits (incl. complications), assets (5-permanent cap
// enforced, §3.11), notes. Every edit persists immediately via store + re-renders.

import { el, capitalize, uid } from './core.js';
import {
  listCharacters, getCharacter, currentCharacterId, setCurrentCharacterId,
  saveCharacter, deleteCharacter, getPools, savePools, getRollLog, deleteRollAt, clearRollLog, restoreRollLog,
  characterToMarkdown, characterFromMarkdown,
} from './store.js';
import {
  permanentAssetCap, permanentAssetCount, clampDetermination, clampMomentum,
  hasSupportingStatement, recoverStatementByDriveShift, STATEMENT_MIN_DRIVE,
} from './derived.js';
import {
  skillAdvanceCost, focusAdvanceCost, talentAdvanceCost, assetPermanentCost, assetQualityCost, retrainedCost,
} from './rules.js';
import { allTalents, focusExamplesFor, driveName, findTalent } from './content.js';
import { cite } from './cite.js';
import { help, setAppHelp, isNovice } from './help.js';
import { icon, pips, emptyState, radar, poolArt } from './icons.js';
import { factionCrest, archetypeCrest, medallion } from './crests.js';
import { startCharacterWizard, openPregenPicker, startRandomCharacter } from './wizard.js';
import { renderDefeat } from './combat.js';
import { modal, showToast, confirmModal, promptModal, undoToast, actionChip } from './ui.js';
import { setSwipe, animateIn, neighbours } from './swipe.js';
import { Settings } from './settings.js';
import { DATA } from '../data.js';
import { HELP } from '../data-help.js';

const SKILL_NAME = Object.fromEntries(DATA.skills.map((s) => [s.id, s.name]));

const SOURCE_LABELS = { archetype: 'archetype', faction: 'faction', finishing: 'reputation' };
const sourceLabel = (src) => SOURCE_LABELS[src] || src;

let mountRoot = null;
function refresh() { if (mountRoot) { mountRoot.replaceChildren(); renderSheet(mountRoot); } }

/** A compact -/value/+ stepper. */
function stepper(value, onChange, { min = 0, max = 99, label = '' } = {}) {
  const dec = el('button', { class: 'step-btn', 'aria-label': `Decrease ${label}`,
    onclick: () => onChange(Math.max(min, value - 1)) }, '−');
  const inc = el('button', { class: 'step-btn', 'aria-label': `Increase ${label}`,
    onclick: () => onChange(Math.min(max, value + 1)) }, '+');
  if (value <= min) dec.disabled = true;
  if (value >= max) inc.disabled = true;
  return el('div', { class: 'stepper' }, dec, el('span', { class: 'stat-val' }, String(value)), inc);
}

/** Pools changed on another phone while this one has a dialog open (cloud.js holds the full
 *  redraw back): update the Momentum/Threat chips in place so no screen shows stale numbers. */
export function refreshPoolChips(root = document) {
  const pools = getPools();
  const defs = { momentum: ['Momentum', DATA.momentumRules.cap], threat: ['Threat', null] };
  for (const chip of root.querySelectorAll('.pool-chip[data-bot-pool]')) {
    const key = chip.getAttribute('data-bot-pool');
    if (!defs[key]) continue;
    const [name, max] = defs[key];
    const v = pools[key];
    if (String(v) === chip.getAttribute('data-bot-amount')) continue;
    chip.setAttribute('data-bot-amount', v);
    chip.setAttribute('aria-label', (chip.getAttribute('aria-label') || '').replace(new RegExp(`^${name} \\d+`), `${name} ${v}`));
    const body = chip.querySelector('.pool-chip-body');
    if (body) body.replaceWith(el('span', { class: 'pool-chip-body' }, poolArt(key, v, max), el('strong', { class: 'pool-chip-val num' }, String(v))));
  }
}
if (typeof window !== 'undefined') window.addEventListener('imperium:pools', () => refreshPoolChips());

/** The Momentum/Threat/Determination chips (audit 2: the same chip row on Home, Character, Table,
 *  Journal and GM). Tap a chip → slide-up sheet with big −/+ and the one-line meaning. `onChange`
 *  re-renders the HOST screen (it runs when the sheet closes), never the Sheet's own mount.
 *  `threatFirst` puts Threat first (GM screen). */
export function poolsHeader(current, onChange = refresh, { threatFirst = false } = {}) {
  const pools = getPools();
  const defs = [
    { key: 'momentum', name: 'Momentum', ico: 'momentum', value: pools.momentum, max: DATA.momentumRules.cap, blurb: HELP.pools.steps[0],
      set: (v) => savePools({ ...getPools(), momentum: clampMomentum(v) }) },
    { key: 'threat', name: 'Threat', ico: 'threat', value: pools.threat, max: null, blurb: HELP.pools.steps[1],
      set: (v) => savePools({ ...getPools(), threat: Math.max(0, v) }) },
    current ? { key: 'determination', name: 'Determination', ico: 'determination', value: current.determination, max: DATA.determination.cap, blurb: HELP.pools.steps[2],
      set: (v) => saveCharacter({ ...current, determination: clampDetermination(v) }) } : null,
  ].filter(Boolean);
  if (threatFirst) defs.unshift(defs.splice(1, 1)[0]);
  // Plain words under each chip in Simple mode too, not just Novice (understanding test: beginners
  // never knew what Momentum, Threat or Determination were; nobody finds the level setting first).
  const plain = isNovice() || Settings.simple();
  const open = (d) => {
    let v = d.value;
    const val = el('span', { class: 'pool-sheet-val num' }, String(v));
    const bump = (n) => { v = d.max == null ? Math.max(0, v + n) : Math.max(0, Math.min(d.max, v + n)); val.textContent = String(v); d.set(v); };
    const close = modal([
      el('h2', {}, d.name),
      el('p', { class: 'small' }, d.blurb),
      el('div', { class: 'pool-sheet-step' },
        el('button', { class: 'step-btn big', 'aria-label': `Less ${d.name}`, 'data-bot': 'pool-step', 'data-bot-pool': d.key, 'data-bot-dir': 'down', onclick: () => bump(-1) }, '−'),
        val,
        el('button', { class: 'step-btn big', 'aria-label': `More ${d.name}`, 'data-bot': 'pool-step', 'data-bot-pool': d.key, 'data-bot-dir': 'up', onclick: () => bump(1) }, '+')),
      d.max != null ? el('p', { class: 'small muted' }, `Cap ${d.max}.`) : null,
      el('p', { class: 'small muted' }, HELP.pools.steps[3]),
      el('div', { class: 'modal-actions' }, el('button', { class: 'btn', 'data-bot': 'pool-done', onclick: () => close() }, 'Done')),
    ].filter(Boolean), { sheet: true, onClose: () => onChange() });
  };
  return el('div', { class: 'pool-chips' + (defs.length === 2 ? ' two' : ''), role: 'group', 'aria-label': 'Shared resources' },
    ...defs.map((d) => el('button', { class: `pool-chip pool-${d.key}` + (plain ? ' gloss' : ''), 'aria-label': `${d.name} ${d.value}${d.max != null ? ` of ${d.max}` : ''}${plain && HELP.plain[d.key] ? `, ${HELP.plain[d.key]}` : ''} — adjust`,
      'data-bot': 'pool', 'data-bot-pool': d.key, 'data-bot-amount': d.value, 'data-bot-max': d.max ?? '', onclick: () => open(d) },
      el('span', { class: 'pool-chip-name' }, icon(d.ico, { size: 14 }), d.name),
      // Play redesign: each pool drawn as an object — hourglass, storm cloud, flames — beside its number.
      el('span', { class: 'pool-chip-body' }, poolArt(d.key, d.value, d.max), el('strong', { class: 'pool-chip-val num' }, String(d.value))),
      plain && HELP.plain[d.key] ? el('span', { class: 'pool-chip-plain' }, HELP.plain[d.key]) : null)));
}

// Character screen (UI overhaul Stage 2): compact header → pools bar → sub-tabs. The open
// sub-tab survives re-renders (edits, rolls) for the session; Overview is the default.
const SHEET_TABS = [
  ['overview', 'Overview'], ['stats', 'Stats'], ['traits', 'Traits & assets'],
  ['advance', 'Advancement'], ['notes', 'Notes & log'],
];
let sheetTab = 'overview';
/** Open the Character screen on a given sub-tab (cross-links: Home's Last roll → Notes & log). */
export function openSheetTab(tid) {
  if (SHEET_TABS.some(([id]) => id === tid)) sheetTab = tid;
  if (location.hash === '#/sheet') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/sheet';
}

export function renderSheet(root) {
  mountRoot = root;
  const chars = listCharacters();
  const currentId = currentCharacterId();
  const current = chars.find((c) => c.id === currentId) || chars[0] || null;
  const importer = mdImportInput();

  if (!current) {
    root.append(importer.input, el('section', { class: 'card' },
      el('h2', {}, 'Characters'),
      emptyState('person', 'No characters yet. Make one, or play an iconic.'),
      el('div', { class: 'cta-row' },
        el('button', { class: 'btn', onclick: startCharacterWizard }, '+ New character'),
        el('button', { class: 'btn secondary', onclick: openPregenPicker }, 'Play an iconic'),
        el('button', { class: 'btn secondary', onclick: () => importer.input.click() }, 'Import (.md)'))));
    return;
  }

  const body = sheetBody(current);
  setAppHelp(help('sheet', 'How to read this sheet'));
  // Round 2 marker: beginners read the floating Roll as "go back and play"; a plain way back instead.
  const backToPlay = el('div', { class: 'sheet-back' }, el('button', { class: 'chip', 'data-bot': 'sheet-back', onclick: () => { location.hash = '#/home'; } }, icon('undo', { size: 14 }), 'Back to the story'));
  root.append(importer.input, backToPlay, charHeader(current, chars, importer), poolsHeader(current), sheetTabBar(), body);
  // Swipe left/right walks the sub-tabs (round 2 #5); no wrap at the ends.
  const n = neighbours(SHEET_TABS.map(([tid]) => tid), sheetTab);
  const goTab = (tid) => tid && (() => { sheetTab = tid; refresh(); });
  setSwipe({ prev: goTab(n.prev), next: goTab(n.next) });
  animateIn(body);
}

// Radical UI (2026-10-07): the header is a trading card. Front = who they are + the five skill
// ratings + their top drive; tap Flip for the back = ambition, drive statements and traits.
function charHeader(c, chars, importer) {
  const id = c.identity;
  const meta = [id.archetype && capitalize(id.archetype), id.factionTemplate && capitalize(id.factionTemplate),
    id.houseRole && capitalize(id.houseRole)].filter(Boolean).join(' · ');
  const drives = Object.keys(c.drives || {}).sort((x, y) => c.drives[y] - c.drives[x]);
  const statements = drives.filter((d) => c.driveStatements && c.driveStatements[d] && c.driveStatements[d].text);
  const front = el('div', { class: 'tcard-face tcard-front' },
    el('div', { class: 'char-head' },
      medallion(id, 60),
      el('div', { class: 'char-id' },
        el('h2', { class: 'char-name' }, id.name || 'Unnamed'),
        meta ? el('p', { class: 'small muted' }, meta) : null)),
    el('div', { class: 'tcard-stats' }, ...DATA.skills.map((s) => el('span', { class: 'tcard-stat' },
      el('strong', { class: 'num' }, String(c.skills[s.id])), el('span', { class: 'tcard-stat-name' }, s.name)))),
    drives[0] ? el('p', { class: 'tcard-drive small' }, icon('flag', { size: 14 }), ` ${driveName(drives[0])} ${c.drives[drives[0]]}`,
      statements[0] === drives[0] ? el('span', { class: 'muted' }, ` — “${c.driveStatements[drives[0]].text}”`) : null) : null);
  const back = el('div', { class: 'tcard-face tcard-back', 'aria-hidden': 'true' },
    el('p', { class: 'eyebrow' }, 'Ambition'),
    el('p', { class: 'small' }, id.ambition || '—'),
    statements.length ? el('p', { class: 'eyebrow' }, 'Drive statements') : null,
    ...statements.map((d) => el('p', { class: 'small' + (c.driveStatements[d].challenged ? ' struck' : '') },
      el('strong', {}, `${driveName(d)} ${c.drives[d]}: `), c.driveStatements[d].text)),
    (c.traits || []).length ? el('p', { class: 'small muted' }, 'Traits: ' + c.traits.map((t) => t.name).join(', ')) : null);
  const card = el('div', { class: 'tcard' }, front, back);
  const flip = el('button', { class: 'chip tcard-flip', 'aria-pressed': 'false', onclick: () => {
    const on = card.classList.toggle('flipped');
    flip.setAttribute('aria-pressed', String(on));
    front.setAttribute('aria-hidden', String(on)); back.setAttribute('aria-hidden', String(!on));
    flip.lastChild.textContent = on ? 'Front' : 'Flip';
  } }, icon('undo', { size: 14 }), 'Flip');
  return el('section', { class: 'card char-header' },
    card,
    el('div', { class: 'tcard-actions' }, flip,
      el('button', { class: 'btn secondary btn-sm', 'aria-label': `Switch character (${chars.length})`, 'data-bot': 'roster',
        onclick: () => charactersDialog(chars, c, importer) }, icon('group', { size: 18 }), ` Characters (${chars.length})`)));
}

/** The roster + create/import/export actions, moved off the screen into one dialog. */
function charactersDialog(chars, current, importer) {
  const close = modal([
    el('h2', {}, 'Characters'),
    el('ul', { class: 'more-list' }, ...chars.map((c) =>
      el('li', { class: 'roster-row' }, el('button', { class: 'more-row link-row', 'aria-current': c.id === current.id ? 'true' : null,
        'data-bot': 'char-switch', 'data-bot-id': c.id, 'data-bot-name': c.identity.name || 'Unnamed', 'data-bot-active': c.id === current.id ? 'yes' : 'no',
        onclick: () => { setCurrentCharacterId(c.id); sheetTab = 'overview'; close(); refresh(); } },
        el('span', { class: 'more-text' }, el('strong', {}, c.identity.name || 'Unnamed'),
          el('span', { class: 'small muted' }, [c.identity.archetype, c.identity.factionTemplate].filter(Boolean).map(capitalize).join(' · '))),
        c.id === current.id ? el('span', { class: 'tag' }, 'active') : null),
        // Delete where characters are managed (test 2026-12-31-b Q9); the confirm stays.
        actionChip('trash', 'Delete', async () => {
          close();
          if (await confirmModal(`Delete ${c.identity.name || 'this character'}? This cannot be undone.`, { okLabel: 'Delete' })) {
            deleteCharacter(c.id); sheetTab = 'overview'; showToast('Character deleted'); refresh();
          }
        }, { danger: true, aria: `Delete ${c.identity.name || 'this character'}` })))),
    el('div', { class: 'cta-row' },
      el('button', { class: 'btn', 'data-bot': 'char-new', onclick: () => { close(); startCharacterWizard(); } }, '+ New character'),
      el('button', { class: 'btn secondary', 'data-bot': 'char-iconic', onclick: () => { close(); openPregenPicker(); } }, 'Play an iconic'),
      el('button', { class: 'btn secondary', 'data-bot': 'char-random', onclick: () => { close(); startRandomCharacter(); } }, '🎲 Random')),
    el('div', { class: 'cta-row' },
      el('button', { class: 'btn secondary', onclick: () => { close(); chooseExportTargetDialog(); } }, 'Export (.md)'),
      el('button', { class: 'btn secondary', onclick: () => { close(); importer.input.click(); } }, 'Import (.md)')),
    el('div', { class: 'modal-actions' }, el('button', { class: 'btn secondary', 'data-bot': 'chars-done', onclick: () => close() }, 'Close')),
  ]);
}

// Sheet as a deck (2026-10-07): the five sections are cards you flip through — arrows, swipe, or the
// dots (the dots are the accessible tablist). The card shows a stack edge behind it.
function sheetTabBar() {
  const i = Math.max(0, SHEET_TABS.findIndex(([t]) => t === sheetTab));
  const goTo = (k) => () => { if (SHEET_TABS[k]) { sheetTab = SHEET_TABS[k][0]; refresh(); } };
  return el('div', { class: 'deck-bar' },
    el('button', { class: 'deck-arrow', 'aria-label': 'Previous section', disabled: i === 0 ? '' : null, onclick: goTo(i - 1) }, icon('up', { size: 18 })),
    el('div', { class: 'deck-mid' },
      el('strong', { class: 'deck-title' }, SHEET_TABS[i][1]),
      el('div', { class: 'deck-dots', role: 'tablist', 'aria-label': 'Character sections' },
        ...SHEET_TABS.map(([tid, label], k) => el('button', {
          class: 'deck-dot', role: 'tab', 'aria-selected': String(k === i), 'aria-controls': 'sheet-panel', 'data-bot': 'sheet-tab', 'data-bot-tab': tid,
          'aria-label': label, title: label, onclick: goTo(k) })))),
    el('button', { class: 'deck-arrow next', 'aria-label': 'Next section', disabled: i === SHEET_TABS.length - 1 ? '' : null, onclick: goTo(i + 1) }, icon('up', { size: 18 })));
}

function sheetBody(c) {
  // The floating Roll button stays off the Advancement tab, where it covered Purchase an advance
  // (understanding test 2026-12-25).
  document.body.classList.toggle('fab-off', sheetTab === 'advance' || sheetTab === 'notes' || sheetTab === 'overview');
  const id = c.identity;
  const statChip = (name, val) => el('div', { class: 'stat-chip' }, el('span', {}, name), el('strong', {}, String(val)),
    pips(Math.max(0, Math.min(5, val - 3)), 5, { label: `${name} ${val} of 8`, cls: 'pips-stat' }));
  const panel = (...kids) => el('section', { class: 'card deck-card', id: 'sheet-panel', role: 'tabpanel' }, ...kids);

  switch (sheetTab) {
    case 'stats':
      return panel(
        // Audit 2: the character's shape at a glance — skills and drives as two compasses.
        el('div', { class: 'radar-pair' },
          radar(DATA.skills.map((s) => ({ label: s.name, value: c.skills[s.id] })), { cls: 'radar-skills', size: 130 }),
          radar(Object.keys(c.drives).map((d) => ({ label: driveName(d), value: c.drives[d] })), { cls: 'radar-drives', size: 130 })),
        el('p', { class: 'small muted' }, 'Skills are how you act, drives are why. Each is 4–8; higher is better. Skill + drive = the number to roll under.'),
        el('h3', { class: 'sub' }, 'Skills'),
        el('div', { class: 'stat-grid' }, ...DATA.skills.map((s) => statChip(s.name, c.skills[s.id]))),
        el('h3', { class: 'sub' }, 'Drives'),
        el('div', { class: 'stat-grid' }, ...Object.keys(c.drives).sort((a, b) => c.drives[b] - c.drives[a]).map((d) => statChip(driveName(d), c.drives[d]))),
        el('h3', { class: 'sub' }, 'Focuses'),
        el('p', { class: 'small' }, (c.focuses || []).map((f) => `${f.name} (${SKILL_NAME[f.skill]})`).join(', ') || '—'),
        el('h3', { class: 'sub' }, 'Talents'),
        // Tap a talent to read what it actually does — in play this is the only place you have it.
        (c.talents || []).length
          ? el('div', {}, ...(c.talents || []).map((t) => {
              const param = t.skill ? SKILL_NAME[t.skill] : t.drive ? driveName(t.drive) : t.category || null;
              const def = findTalent(t.name);
              return el('details', { class: 'tips', 'data-bot': 'talent', 'data-bot-name': t.name },
                el('summary', {}, param ? `${t.name} (${param})` : t.name),
                el('p', { class: 'small' }, def ? def.effect : 'See the rules library for this talent.'),
                def && def.requires ? el('p', { class: 'small muted' }, `Requires: ${def.requires}`) : null);
            }))
          : el('p', { class: 'small' }, '—'));
    case 'traits':
      return panel(traitsSection(c), assetsSection(c));
    case 'advance':
      return panel(advancementSection(c));
    case 'notes':
      return panel(notesSection(c), rollLogSection(),
        el('div', { class: 'cta-row', style: 'margin-top:14px' },
          el('button', { class: 'btn secondary', onclick: () => exportCharacterMarkdown(c) }, '⬇ Save a copy of this sheet (a text file)'),
          el('button', { class: 'btn secondary danger-btn',
            onclick: async () => {
              if (await confirmModal(`Delete ${id.name || 'this character'}? This cannot be undone.`,
                { okLabel: 'Delete' })) { deleteCharacter(c.id); sheetTab = 'overview'; showToast('Character deleted'); refresh(); }
            } }, 'Delete character')));
    default:
      return panel(
        creationInPlaySection(c),
        statementsSection(c),
        renderDefeat(c, refresh),
        ambitionBlock(c),
        id.appearance || id.relationships
          ? el('div', {}, el('h3', { class: 'sub' }, 'Details'),
              id.appearance ? el('p', { class: 'small' }, el('strong', {}, 'Appearance: '), id.appearance) : null,
              id.relationships ? el('p', { class: 'small' }, el('strong', {}, 'Relationships: '), id.relationships) : null)
          : null);
  }
}

// ---------- Character Markdown export / import ----------
function exportCharacterMarkdown(c) {
  const md = characterToMarkdown(c);
  const blob = new Blob([md], { type: 'text/markdown' });
  const url = URL.createObjectURL(blob);
  const slug = (c.identity.name || 'character').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'character';
  const a = el('a', { href: url, download: `${slug}.md` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Sheet exported (.md)');
}

/** Pick which character to export as Markdown. One character exports directly; several
 *  open a chooser (defaults to the currently-open character). */
function chooseExportTargetDialog() {
  const chars = listCharacters();
  if (!chars.length) { showToast('No characters to export.'); return; }
  if (chars.length === 1) { exportCharacterMarkdown(chars[0]); return; }

  const currentId = currentCharacterId();
  const sel = el('select', { 'aria-label': 'Character to export' },
    ...chars.map((c) => el('option', { value: c.id, selected: c.id === currentId ? '' : null }, c.identity.name || 'Unnamed')));

  const close = modal([
    el('h2', {}, 'Export a character'),
    el('p', { class: 'small muted' }, 'Choose which character to download as a Markdown (.md) sheet.'),
    el('label', { class: 'field' }, el('span', {}, 'Character'), sel),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        const c = chars.find((x) => x.id === sel.value);
        close();
        if (c) exportCharacterMarkdown(c);
      } }, 'Export')),
  ]);
}

/** Hidden file input that imports a Markdown sheet, letting the user choose whether it
 *  becomes a new character or replaces an existing one. Lives on the screen (not inside the
 *  Characters dialog) so the picker survives the dialog closing. */
function mdImportInput() {
  const input = el('input', { type: 'file', 'aria-label': 'Choose a character Markdown file to import', accept: 'text/markdown,.md,.markdown,text/plain', style: 'display:none' });
  input.addEventListener('change', async () => {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    let parsed;
    try { parsed = characterFromMarkdown(await file.text()); }
    catch (e) { showToast(e.message || 'Import failed.'); return; }
    chooseImportTargetDialog(parsed);
  });
  return { input };
}

/** Ask where a parsed Markdown character should land: a new character, or overwrite an
 *  existing one (picked from the roster). With no existing characters, import as new directly. */
function chooseImportTargetDialog(parsed) {
  const commit = (targetId) => {
    saveCharacter({ ...parsed, id: targetId });
    setCurrentCharacterId(targetId);
    showToast(`Imported ${parsed.identity.name || 'character'}`);
    refresh();
  };

  const existing = listCharacters();
  if (!existing.length) { commit(uid()); return; }

  const sel = el('select', { 'aria-label': 'Import target' },
    el('option', { value: '__new__' }, `New character — “${parsed.identity.name || 'Unnamed'}”`),
    ...existing.map((c) => el('option', { value: c.id }, `Replace: ${c.identity.name || 'Unnamed'}`)));

  const close = modal([
    el('h2', {}, 'Import character'),
    el('p', { class: 'small muted' },
      `“${parsed.identity.name || 'Unnamed'}” — add it as a new character, or replace an existing one (its Momentum/Threat pools are unaffected).`),
    el('label', { class: 'field' }, el('span', {}, 'Import as'), sel),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: async () => {
        const target = sel.value;
        if (target === '__new__') { close(); commit(uid()); return; }
        const victim = existing.find((c) => c.id === target);
        if (!await confirmModal(`Replace ${victim?.identity.name || 'this character'} with the imported sheet? This overwrites it.`,
          { okLabel: 'Replace' })) return;
        close(); commit(target);
      } }, 'Import')),
  ]);
}

// ---------- Roll log (recent 2d20 tests; delete one / clear all) ----------
function rollLogSection() {
  const log = getRollLog().slice(0, 8);
  return el('div', {},
    el('div', { class: 'section-head' },
      el('h3', { class: 'sub' }, 'Roll log'),
      help('rollLog'),
      log.length
        ? el('button', { class: 'chip', onclick: async () => {
            if (await confirmModal('Clear the entire roll log?', { okLabel: 'Clear all' })) {
              clearRollLog(); showToast('Roll log cleared'); refresh();
            }
          } }, icon('trash', { size: 14 }), 'Clear all')
        : null),
    log.length
      ? el('ul', { class: 'roll-log' }, ...log.map((r, i) => el('li', { class: 'small roll-log-item' },
          el('span', {},
            el('strong', {}, `${SKILL_NAME[r.skill] || r.skill} + ${driveName(r.drive)} `),
            `TN ${r.tn} · [${(r.dice || []).join(', ')}] · ${r.successes} succ`,
            r.complications ? ` · ${r.complications} comp` : '',
            r.note ? ` · ${r.note}` : ''),
          el('button', { class: 'chip-x', 'aria-label': 'Delete this roll',
            onclick: () => {
              const before = getRollLog(); deleteRollAt(i); refresh();
              undoToast('Roll deleted', () => { restoreRollLog(before); refresh(); });
            } }, '×'))))
      : el('p', { class: 'small muted' }, 'No rolls saved yet. A roll is saved here when you tap Apply result after rolling. Fight attacks are written in the story (Play), not here.'));
}

// ---------- Drive statements: challenge / recover (§3.8) ----------
function statementsSection(c) {
  const entries = Object.entries(c.driveStatements || {});
  if (!entries.length) return null;
  // §T40: a drive can't be challenged until the character is complete (creation-in-play).
  const challengeLocked = c.creationInPlay.active && !c.creationInPlay.complete;
  return el('div', {},
    el('h3', { class: 'sub' }, 'Drive statements', cite('Drive statements')),
    // One line on what these are (understanding test: drive statements and Comply/Challenge were unexplained).
    el('p', { class: 'small muted' }, 'What your character believes: one belief for each top drive (the reasons they act). Leave Comply and Challenge alone unless your character acts against a belief — then the GM (or you, alone) offers 1 Determination: Comply = take a problem such as Hurt; Challenge = cross the belief out for now.'),
    el('ul', { class: 'stmt-list' }, ...entries.map(([drive, s]) =>
      el('li', { class: 'stmt-item' + (s.challenged ? ' challenged' : '') },
        el('div', { class: 'small' },
          el('strong', {}, driveName(drive) + ': '),
          s.text,
          s.challenged ? el('span', { class: 'tag danger-tag' }, 'challenged') : null),
        (challengeLocked && !s.challenged)
          ? el('span', { class: 'small muted' }, 'locked until complete')
          : s.challenged
            ? el('button', { class: 'chip', 'data-bot': 'stmt-recover', 'data-bot-drive': drive, onclick: () => recoverStatementDialog(c, drive) }, icon('undo', { size: 14 }), 'Recover…')
            // §3.1 earn: when a statement conflicts with the action the GM offers 1 Determination;
            // accept it and either comply (an immediate complication) or challenge (cross it out).
            : el('span', { class: 'stmt-actions' },
                el('button', { class: 'chip', 'data-bot': 'stmt-comply', 'data-bot-drive': drive, title: 'Accept the GM’s Determination and follow the statement: take a complication',
                  onclick: async () => {
                    const name = await promptModal('Comply: name the complication you suffer (+1 Determination)', { value: '' });
                    if (name == null || !name.trim()) return;
                    const cur = getCharacter(c.id) || c;
                    saveCharacter({ ...cur, determination: clampDetermination(cur.determination + 1),
                      traits: [...(cur.traits || []), { name: name.trim(), negative: true, source: 'complication' }] });
                    showToast('Complied — complication taken, +1 Determination'); refresh();
                  } }, icon('determination', { size: 14 }), 'Comply'),
                el('button', { class: 'chip', 'data-bot': 'stmt-challenge', 'data-bot-drive': drive, title: 'Accept the GM’s Determination and challenge the statement: cross it out',
                  onclick: () => {
                    const next = { ...c.driveStatements, [drive]: { ...s, challenged: true } };
                    saveCharacter({ ...c, driveStatements: next, determination: clampDetermination(c.determination + 1) });
                    showToast('Statement challenged — +1 Determination'); refresh();
                  } }, icon('threat', { size: 14 }), 'Challenge'))))));
}

/** §3.8 guided recovery of a challenged statement: write a new statement (drive unchanged), or
 *  −1 the challenged drive / +1 the next-lowest (statement kept only if the drive stays ≥ 6). */
function recoverStatementDialog(c, driveId) {
  const shift = recoverStatementByDriveShift(c, driveId);   // null if no lower drive to raise
  const newText = el('textarea', { rows: '2', placeholder: `A new ${driveName(driveId)} belief`, 'aria-label': 'New statement' });

  const options = [
    el('div', { class: 'recover-opt' },
      el('h3', { class: 'sub' }, 'Write a new statement'),
      el('p', { class: 'small muted' }, 'Keep the drive rating; the recovered statement replaces the old one.'),
      newText,
      el('button', { class: 'btn secondary', onclick: () => {
        const t = newText.value.trim();
        if (!t) { showToast('Write the new statement first.'); return; }
        saveCharacter({ ...c, driveStatements: { ...c.driveStatements, [driveId]: { text: t, challenged: false } } });
        close(); showToast('Statement recovered'); refresh();
      } }, 'Recover with new statement')),
  ];

  if (shift) {
    const label = `−1 ${driveName(driveId)} (${c.drives[driveId]}→${shift.drives[driveId]}) / +1 ${driveName(shift.target)} (${c.drives[shift.target]}→${shift.drives[shift.target]})`;
    // §3.8: a drive raised to 6 gains a statement — the player writes it here.
    const promotedText = shift.promotedNeedsStatement
      ? el('textarea', { rows: '2', placeholder: `A new ${driveName(shift.target)} belief`, 'aria-label': `New ${driveName(shift.target)} statement` })
      : null;
    options.push(el('div', { class: 'recover-opt' },
      el('h3', { class: 'sub' }, 'Shift a drive'),
      el('p', { class: 'small muted' }, shift.kept
        ? `The drive stays ≥ ${STATEMENT_MIN_DRIVE}, so the statement is kept.`
        : `The drive drops below ${STATEMENT_MIN_DRIVE}, so this statement is lost.`),
      shift.promotedNeedsStatement
        ? el('p', { class: 'small muted' }, `${driveName(shift.target)} rises to ${STATEMENT_MIN_DRIVE} and gains a statement — write it:`)
        : null,
      promotedText,
      el('button', { class: 'btn secondary', onclick: () => {
        const driveStatements = { ...shift.driveStatements };
        if (shift.promotedNeedsStatement) {
          const t = promotedText.value.trim();
          if (!t) { showToast(`Write the new ${driveName(shift.target)} statement first.`); return; }
          driveStatements[shift.target] = { text: t, challenged: false };
        }
        saveCharacter({ ...c, drives: shift.drives, driveStatements });
        close(); showToast(shift.promotedNeedsStatement
          ? `Drive shifted — new ${driveName(shift.target)} statement written`
          : (shift.kept ? 'Recovered — drive shifted, statement kept' : 'Drive shifted — statement lost'));
        refresh();
      } }, label)));
  } else {
    options.push(el('p', { class: 'small muted' }, `This drive is already your lowest — the −1/+1 route isn’t available, so write a new statement.`));
  }

  const close = modal([
    el('h2', {}, 'Recover a statement', cite('Drive statements')),
    el('p', { class: 'small' }, el('strong', {}, `${driveName(driveId)}: `), c.driveStatements[driveId].text),
    el('p', { class: 'small muted' }, 'Recover on reflection (a scene where no Determination was spent or gained) or between adventures. Choose one:'),
    ...options,
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel')),
  ]);
}

// ---------- Traits (incl. complications) ----------
/** Determination spend §3.1: a Declaration requires an unchallenged drive statement to support it. */
function supportingStatements(c) {
  return hasSupportingStatement(c)
    ? Object.entries(c.driveStatements || {}).filter(([, s]) => s && s.text && !s.challenged)
    : [];
}

function traitsSection(c) {
  return el('div', {},
    el('div', { class: 'section-head' },
      el('h3', { class: 'sub' }, 'Traits'),
      el('div', {},
        actionChip('determination', 'Declaration', () => declarationDialog(c)),
        actionChip('plus', 'Add', () => addTraitDialog(c), { aria: 'Add trait' }))),
    el('p', { class: 'small muted' }, 'Words that describe your character and can make rolls easier or harder. Declaration: spend 1 Determination to state a new true fact as a trait.'),
    (c.traits || []).length
      ? el('div', { class: 'trait-list' }, ...c.traits.map((t, i) =>
          el('span', { class: 'pill' + (t.negative ? ' neg' : '') },
            // A complication is tappable: how it goes away (understanding test — both players looked for "rest").
            t.negative ? el('button', { class: 'trait-open', 'data-bot': 'complication', 'aria-label': `${t.name}: how it goes away`, onclick: () => complicationSheet(c, i) }, t.name) : t.name,
            t.source ? el('span', { class: 'trait-src' }, ` ${sourceLabel(t.source)}`) : null,
            el('button', { class: 'pill-x', 'aria-label': `Remove ${t.name}`,
              onclick: () => {
                saveCharacter({ ...c, traits: c.traits.filter((_, j) => j !== i) }); refresh();
                undoToast(`Removed ${t.name}`, () => { saveCharacter(c); refresh(); });
              } }, '×'))))
      : el('p', { class: 'small muted' }, 'No traits.'),
    (c.traits || []).some((t) => t.negative) ? el('p', { class: 'small muted' }, 'Tap a complication to see how it goes away.') : null);
}

/** How a complication goes away (§3.6): it stops being true · add Threat to remove it now · an ally
 *  fixes it with a test (numbers from DATA.complications). The game has no rest rule; this is the book's way. */
function complicationSheet(c, i) {
  const t = c.traits[i];
  const remove = (msg) => { const cur = getCharacter(c.id) || c; saveCharacter({ ...cur, traits: cur.traits.filter((x, j) => !(j === i && x.name === t.name)) }); showToast(msg); refresh(); };
  const opt = (ico, title, sub, fn, bot) => el('button', { class: 'intent-opt', 'data-bot': bot, onclick: () => { close(); fn(); } },
    el('span', { class: 'intent-ico' }, icon(ico, { size: 22 })),
    el('span', { class: 'intent-text' }, el('strong', {}, title), el('span', { class: 'small muted' }, sub)));
  const cost = DATA.complications.buyOffThreat;
  const close = modal([el('h2', {}, t.name),
    el('p', {}, 'A complication lasts until it stops being true. There is no rest rule; it goes away one of these ways:'),
    el('div', { class: 'intent' },
      opt('check', 'It is no longer true', 'The story fixed it (time passed, it was treated, you got away). Remove it.', () => remove(`${t.name} removed`), 'comp-gone'),
      opt('threat', `Add ${cost} Threat to remove it now`, 'The GM gets the Threat to use later.', () => { const p = getPools(); savePools({ ...p, threat: (p.threat || 0) + cost }); remove(`${t.name} removed · Threat +${cost}`); }, 'comp-threat'),
      opt('group', 'An ally fixes it', `${DATA.complications.removal[1]}. Remove it here if they succeed.`, () => showToast('Roll the ally’s test, then tap the complication again and choose “It is no longer true”.'), 'comp-ally')),
    el('div', { class: 'modal-actions' }, el('button', { class: 'btn secondary', onclick: () => close() }, 'Keep it'))], { sheet: true });
}

function addTraitDialog(c) {
  const name = el('input', { type: 'text', placeholder: 'e.g. Injured, Exhausted, Wary' });
  const neg = el('input', { type: 'checkbox', id: 'trait-neg' });
  const save = () => {
    const n = name.value.trim();
    if (!n) return;
    saveCharacter({ ...c, traits: [...(c.traits || []), { name: n, negative: neg.checked, source: 'play' }] });
    close(); refresh();
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  const close = modal([
    el('h2', {}, 'Add trait'),
    el('label', { class: 'field' }, el('span', {}, 'Trait'), name),
    el('label', { class: 'toggle-row' },
      el('div', {}, el('div', {}, 'Complication (negative)'),
        el('div', { class: 'small muted' }, '+1 Difficulty on affected tests, or gates an action.')),
      neg),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: save }, 'Add')),
  ]);
  name.focus();
}

/** Declaration (§3.1 Determination spend): spend 1 Determination to create/alter/remove a
 *  trait — "reveal something true" — gated on an unchallenged drive statement that supports it. */
function declarationDialog(c) {
  const supporting = supportingStatements(c);
  if (c.determination < 1) { showToast('No Determination to spend.'); return; }
  if (!supporting.length) { showToast('Declaration needs an unchallenged drive statement to support it.'); return; }

  const driveSel = el('select', { 'aria-label': 'Supporting statement' },
    ...supporting.map(([d, s]) => el('option', { value: d }, `${driveName(d)}: ${s.text}`)));
  const name = el('input', { type: 'text', placeholder: 'e.g. Hidden passage, Ally in the guard, Exposed weakness' });
  const neg = el('input', { type: 'checkbox', id: 'decl-neg' });
  const close = modal([
    el('h2', {}, 'Declaration', cite('Determination')),
    el('p', { class: 'small muted' }, 'Spend 1 Determination to reveal something true — create a trait. A drive statement must support it.'),
    el('label', { class: 'field' }, el('span', {}, 'Supporting statement'), driveSel),
    el('label', { class: 'field' }, el('span', {}, 'Trait'), name),
    el('label', { class: 'toggle-row' },
      el('div', {}, el('div', {}, 'Complication (negative)'),
        el('div', { class: 'small muted' }, '+1 Difficulty on affected tests, or gates an action.')),
      neg),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        const n = name.value.trim();
        if (!n) { showToast('Name the trait you reveal.'); return; }
        if (c.determination < 1) { showToast('No Determination to spend.'); close(); return; }
        saveCharacter({
          ...c,
          determination: clampDetermination(c.determination - 1),
          traits: [...(c.traits || []), { name: n, negative: neg.checked, source: 'declaration' }],
        });
        close(); showToast('Declaration — trait revealed (−1 Determination)'); refresh();
      } }, 'Declare (−1 Det)')),
  ]);
  name.focus();
}

// ---------- Assets (5-permanent cap enforced, §3.11) ----------
function assetsSection(c) {
  const cap = permanentAssetCap(c);
  const permCount = permanentAssetCount(c);
  return el('div', {},
    el('div', { class: 'section-head' },
      el('h3', { class: 'sub' }, `Assets · ${permCount}/${cap} permanent`, cite('Assets & wealth')),
      el('p', { class: 'small muted' }, 'Gear, allies and resources your character can use. A useful asset can make a roll possible or count for more.'),
      actionChip('plus', 'Add', () => addAssetDialog(c), { aria: 'Add asset' })),
    (c.assets || []).length
      ? el('ul', { class: 'asset-list' }, ...c.assets.map((a, i) => assetRow(c, a, i, cap, permCount)))
      : el('p', { class: 'small muted' }, 'No assets.'));
}

function assetRow(c, a, i, cap, permCount) {
  const update = (patch) => { const assets = c.assets.map((x, j) => j === i ? { ...x, ...patch } : x); saveCharacter({ ...c, assets }); refresh(); };
  const atCap = permCount >= cap && !a.permanent;
  // Audit 2: one compact row — name · tags · permanence chip · Quality badge with −/+ · remove;
  // the catalogue rider folds behind a tap so gear stays scannable.
  const permBtn = actionChip(a.permanent ? 'check' : 'plus', a.permanent ? 'Permanent' : 'Temporary', () => {
    if (atCap) { showToast(`Permanent asset cap reached (${cap}).`); return; }
    update({ permanent: !a.permanent });
  }, { on: !!a.permanent, aria: a.permanent ? `${a.name}: permanent — make temporary` : `${a.name}: temporary — make permanent`,
    title: atCap ? `Permanent cap reached (${cap})` : null });
  if (atCap) permBtn.classList.add('disabled');
  const q = a.quality || 0;
  const qBtn = (n, sym) => el('button', { class: 'q-btn', 'aria-label': `${n < 0 ? 'Decrease' : 'Increase'} ${a.name} Quality`,
    disabled: (n < 0 ? q <= 0 : q >= 5) ? '' : null, onclick: () => update({ quality: q + n }) }, sym);
  const def = DATA.assets.find((x) => x.name === a.name);
  const remove = el('button', { class: 'chip chip-icon', 'aria-label': `Remove ${a.name}`, title: 'Remove',
    onclick: () => {
      saveCharacter({ ...c, assets: c.assets.filter((_, j) => j !== i) }); refresh();
      undoToast(`Removed ${a.name}`, () => { saveCharacter(c); refresh(); });
    } }, icon('trash', { size: 14 }));
  return el('li', { class: 'asset-item' },
    el('div', { class: 'asset-main' },
      el('strong', { class: 'asset-name' }, a.name),
      a.tangible === false ? el('span', { class: 'tag' }, 'intangible') : null),
    el('div', { class: 'asset-controls' },
      permBtn,
      el('span', { class: 'q-badge', role: 'group', 'aria-label': `${a.name} Quality ${q}` },
        qBtn(-1, '−'), el('span', { class: 'q-val num' }, el('span', { class: 'q-lbl' }, 'Q'), String(q)), qBtn(1, '+')),
      remove),
    def && def.rider ? el('details', { class: 'asset-rider' }, el('summary', {}, 'What it does'), el('p', { class: 'small muted' }, def.rider)) : null);
}

function addAssetDialog(c) {
  const name = el('input', { type: 'text', placeholder: 'e.g. Crysknife, Spy Network' });
  const tangible = el('input', { type: 'checkbox', id: 'asset-tangible' });
  tangible.checked = true;
  const save = () => {
    const n = name.value.trim();
    if (!n) return;
    // Created-in-play assets default Quality 0, not permanent (§3.11 / ruling #3).
    saveCharacter({ ...c, assets: [...(c.assets || []), { name: n, quality: 0, tangible: tangible.checked, permanent: false }] });
    close(); refresh();
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  const close = modal([
    el('h2', {}, 'Add asset'),
    el('label', { class: 'field' }, el('span', {}, 'Name'), name),
    el('label', { class: 'toggle-row' },
      el('div', {}, el('div', {}, 'Tangible'),
        el('div', { class: 'small muted' }, 'A physical item vs. an intangible asset (contact, favour).')),
      tangible),
    el('p', { class: 'small muted' }, 'New assets start at Quality 0 and non-permanent.'),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: save }, 'Add')),
  ]);
  name.focus();
}

// ---------- Advancement (§3.10) ----------
function logAdvancement(c, entry) {
  const adv = c.advancement;
  return { ...adv, log: [...(adv.log || []), `${new Date().toISOString().slice(0, 10)} · ${entry}`] };
}

function advancementSection(c) {
  const adv = c.advancement;
  const bought = adv.advancesPurchasedThisAdventure >= DATA.advancement.maxPerAdventure;
  // Advances are bought between adventures only (DATA.advancement.betweenAdventuresOnly; Q5).
  const outOfWindow = !!DATA.advancement.betweenAdventuresOnly && !adv.betweenAdventures;
  const gated = bought || outOfWindow;

  // Each way to earn shows when it happens (retry: "Peril, Pain… when does each one happen?").
  const earnRow = el('div', { class: 'adv-earn-list' }, ...DATA.advancement.earn.map((e) => el('div', { class: 'adv-earn-row' },
    el('button', { class: 'btn small secondary adv-earn', title: e.desc, 'data-bot': 'adv-earn', 'data-bot-trigger': e.trigger, 'data-bot-points': e.points, onclick: () => {
      saveCharacter({ ...c, advancement: { ...logAdvancement(c, `Earned +${e.points} (${e.trigger})`), points: adv.points + e.points } });
      showToast(`+${e.points} advancement`); refresh();
    } }, `+${e.points} ${e.trigger}`),
    el('span', { class: 'small muted' }, e.desc))));

  // Out of the window the button reads as waiting, not as the next step (retry: it looked pressable).
  const buyBtn = el('button', { class: 'btn' + (gated ? ' secondary' : ''), 'data-bot': 'adv-open', onclick: () => openAdvanceDialog(c) },
    bought ? 'Advance bought this adventure' : outOfWindow ? 'Purchase an advance (after the adventure ends)' : 'Purchase an advance');
  if (gated) buyBtn.disabled = true;

  // Bot readings (play-bots): what the referee needs to work out advance costs from the book.
  const advReading = { 'data-bot': 'adv', 'data-bot-points': adv.points, 'data-bot-purchased': adv.advancesPurchasedThisAdventure || 0,
    'data-bot-gated': gated ? 'yes' : 'no', 'data-bot-focuses': (c.focuses || []).length, 'data-bot-talents': (c.talents || []).length,
    'data-bot-skill-advances': adv.skillAdvancesTotal || 0, 'data-bot-skills-advanced': (adv.skillsAdvanced || []).join(','),
    'data-bot-skills': DATA.skills.map((x) => `${x.id}:${c.skills[x.id]}`).join(','),
    'data-bot-assets': (c.assets || []).map((a) => a.quality || 0).join(',') };
  return el('div', advReading,
    el('h3', { class: 'sub' }, `Advancement · ${adv.points} point${adv.points === 1 ? '' : 's'}`, cite('Advancement')),
    help('advancement'),
    el('p', { class: 'small muted', 'data-bot': 'adv-window', 'data-bot-open': outOfWindow ? 'no' : 'yes' }, bought
      ? 'Advance bought. You can buy the next one after the next adventure ends (Play → End → End adventure).'
      : outOfWindow
        ? 'An advance raises a skill or adds a focus, talent or asset. You buy 1 between adventures: when this adventure ends (Play → End → End adventure), before the next scene begins. Keep earning points until then.'
        : 'The adventure has ended: you can buy 1 advance now, before the next scene begins. It raises a skill or adds a focus, talent or asset.'),
    // Buy first (retry: the button sat below the fold, under the earn buttons).
    el('div', { class: 'cta-row' }, buyBtn),
    el('h3', { class: 'sub' }, 'Earn points'),
    el('p', { class: 'small muted' }, 'Tap one when it happens in play (or when your GM awards it) — not as free points.'),
    earnRow,
    el('div', { class: 'stat-row' }, el('span', { class: 'stat-name small' }, 'Adjust points'),
      stepper(adv.points, (v) => { saveCharacter({ ...c, advancement: { ...adv, points: Math.max(0, v) } }); refresh(); },
        { min: 0, max: 999, label: 'points' })),
    (adv.log && adv.log.length)
      ? el('details', { class: 'tips' }, el('summary', {}, `Advancement log (${adv.log.length})`),
          el('ul', {}, ...adv.log.slice(-8).reverse().map((l) => el('li', { class: 'small' }, l))))
      : null);
}

/** Purchase-an-advance modal: the five advance types with live cost + affordability + retraining. */
function openAdvanceDialog(c) {
  const CALC = DATA.advancement.calc;
  const adv = c.advancement;
  const state = { type: 'skill', target: null, param: null, retrain: false, drop: null };

  const body = el('div', {});
  const close = modal([el('h2', {}, 'Purchase an advance'), body], { labelledBy: null });
  render();

  function ownedBaseNames() { return new Set((c.talents || []).map((t) => t.name)); }

  function baseCost() {
    if (state.type === 'skill') return skillAdvanceCost(c);
    if (state.type === 'focus') return focusAdvanceCost(c);
    if (state.type === 'talent') return talentAdvanceCost(c);
    if (state.type === 'assetPermanent') return assetPermanentCost();
    if (state.type === 'assetQuality') return state.target ? assetQualityCost(c.assets[state.target]) : 0;
    return 0;
  }
  function canRetrain() { return ['skill', 'focus', 'talent'].includes(state.type); }
  function finalCost() { return state.retrain && canRetrain() ? retrainedCost(baseCost()) : baseCost(); }

  function render() {
    const typeSel = el('select', { 'aria-label': 'Advance type', 'data-bot': 'adv-type' },
      ...Object.entries(DATA.advancement.costs).map(([k, v]) => el('option', { value: k, selected: state.type === k ? '' : null }, v.name)));
    typeSel.addEventListener('change', () => { state.type = typeSel.value; state.target = null; state.param = null; state.drop = null; render(); });

    body.replaceChildren(...[
      el('div', { class: 'field' }, el('span', {}, 'Advance'), typeSel),
      targetControl(),
      canRetrain() ? retrainControl() : null,
      el('p', {}, el('span', { class: 'pill', 'data-bot': 'adv-cost', 'data-bot-cost': finalCost(), 'data-bot-type': state.type, 'data-bot-target': state.target ?? '' }, `Cost ${finalCost()} of ${adv.points} points`),
        state.retrain && canRetrain() ? el('span', { class: 'pill' }, `retrained from ${baseCost()}`) : null),
      el('div', { class: 'modal-actions' },
        el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
        buyControl()),
    ].filter((x) => x != null));
  }

  function targetControl() {
    if (state.type === 'skill') {
      const eligible = DATA.skills.filter((s) => c.skills[s.id] < CALC.skill.skillCap && !(adv.skillsAdvanced || []).includes(s.id));
      if (!eligible.length) return el('p', { class: 'small muted' }, 'No skill is eligible (each advances once; cap 8).');
      const sel = el('select', { 'aria-label': 'Skill to advance', 'data-bot': 'adv-target' },
        el('option', { value: '' }, 'Choose a skill…'),
        ...eligible.map((s) => el('option', { value: s.id, selected: state.target === s.id ? '' : null }, `${s.name} ${c.skills[s.id]} → ${c.skills[s.id] + 1}`)));
      sel.addEventListener('change', () => { state.target = sel.value || null; render(); });
      return el('div', { class: 'field' }, el('span', {}, 'Skill (+1)'), sel);
    }
    if (state.type === 'focus') {
      const eligibleSkills = DATA.skills.filter((s) => c.skills[s.id] >= CALC.focus.minSkillForFocus);
      if (!eligibleSkills.length) return el('p', { class: 'small muted' }, `Need a skill rated ${CALC.focus.minSkillForFocus}+ to gain a focus.`);
      const sSel = el('select', { 'aria-label': 'Focus skill', 'data-bot': 'adv-target' }, el('option', { value: '' }, 'Skill…'),
        ...eligibleSkills.map((s) => el('option', { value: s.id, selected: state.target === s.id ? '' : null }, `${s.name} ${c.skills[s.id]}`)));
      sSel.addEventListener('change', () => { state.target = sSel.value || null; state.param = null; render(); });
      let nameCtl = null;
      if (state.target) {
        const owned = new Set((c.focuses || []).filter((f) => f.skill === state.target).map((f) => f.name));
        const opts = focusExamplesFor(state.target).map((f) => f.name).filter((n) => !owned.has(n));
        const nSel = el('select', { 'aria-label': 'Focus name', 'data-bot': 'adv-param' }, el('option', { value: '' }, 'Focus…'),
          ...opts.map((n) => el('option', { value: n, selected: state.param === n ? '' : null }, n)));
        nSel.addEventListener('change', () => { state.param = nSel.value || null; render(); });
        nameCtl = el('div', { class: 'field' }, el('span', {}, 'Focus'), nSel);
      }
      return el('div', {}, el('div', { class: 'field' }, el('span', {}, 'On skill (≥6)'), sSel), nameCtl);
    }
    if (state.type === 'talent') {
      const owned = ownedBaseNames();
      const allowed = allTalents().filter((t) => !t.creationOnly && (!t.faction || t.faction === c.identity.factionTemplate) && (t.pick || !owned.has(t.name)));
      const sel = el('select', { 'aria-label': 'Talent' }, el('option', { value: '' }, 'Choose a talent…'),
        ...allowed.map((t) => el('option', { value: t.name, selected: state.target === t.name ? '' : null }, t.name)));
      sel.addEventListener('change', () => { state.target = sel.value || null; state.param = null; render(); });
      let paramCtl = null;
      const def = allowed.find((t) => t.name === state.target);
      if (def && def.pick) {
        const list = def.pick === 'skill' ? DATA.skills : def.pick === 'drive' ? DATA.drives
          : DATA.assetRules.categories.map((x) => ({ id: x, name: capitalize(x) }));
        const pickLabel = def.pick === 'assetCategory' ? 'category' : def.pick;
        const pSel = el('select', { 'aria-label': 'Parameter' }, el('option', { value: '' }, `Choose ${pickLabel}…`),
          ...list.map((x) => el('option', { value: x.id, selected: state.param === x.id ? '' : null }, x.name)));
        pSel.addEventListener('change', () => { state.param = pSel.value || null; render(); });
        paramCtl = el('div', { class: 'field' }, el('span', {}, capitalize(pickLabel)), pSel);
      }
      return el('div', {}, el('div', { class: 'field' }, el('span', {}, 'Talent'), sel), paramCtl);
    }
    if (state.type === 'assetPermanent') {
      const cap = permanentAssetCap(c), have = permanentAssetCount(c);
      if (have >= cap) return el('p', { class: 'small muted' }, `Permanent-asset cap reached (${cap}).`);
      const temps = (c.assets || []).map((a, i) => ({ a, i })).filter(({ a }) => a.permanent === false);
      if (!temps.length) return el('p', { class: 'small muted' }, 'No temporary asset to make permanent.');
      const sel = el('select', { 'aria-label': 'Asset' }, el('option', { value: '' }, 'Choose an asset…'),
        ...temps.map(({ a, i }) => el('option', { value: String(i), selected: state.target === i ? '' : null }, a.name)));
      sel.addEventListener('change', () => { state.target = sel.value === '' ? null : Number(sel.value); render(); });
      return el('div', { class: 'field' }, el('span', {}, `Asset → permanent (${have}/${cap})`), sel);
    }
    if (state.type === 'assetQuality') {
      if (!(c.assets || []).length) return el('p', { class: 'small muted' }, 'No assets to improve.');
      const sel = el('select', { 'aria-label': 'Asset', 'data-bot': 'adv-target' }, el('option', { value: '' }, 'Choose an asset…'),
        ...c.assets.map((a, i) => el('option', { value: String(i), selected: state.target === i ? '' : null }, `${a.name} (Q${a.quality || 0} → ${(a.quality || 0) + 1})`)));
      sel.addEventListener('change', () => { state.target = sel.value === '' ? null : Number(sel.value); render(); });
      return el('div', { class: 'field' }, el('span', {}, 'Asset Quality +1'), sel);
    }
    return null;
  }

  function retrainControl() {
    const box = el('input', { type: 'checkbox', id: 'adv-retrain' });
    box.checked = state.retrain;
    box.addEventListener('change', () => { state.retrain = box.checked; state.drop = null; render(); });
    const row = el('label', { class: 'toggle-row', for: 'adv-retrain' },
      el('span', {}, 'Retrain — halve the cost by letting another ability atrophy'), box);
    if (!state.retrain) return row;
    // Drop selector: matching kind (skill −1 min 4 / remove a focus / remove a talent).
    let dropCtl;
    if (state.type === 'skill') {
      const droppable = DATA.skills.filter((s) => c.skills[s.id] > CALC.skill.skillFloor);
      dropCtl = selWrap('Drop a skill by 1 (min 4)', droppable.map((s) => [s.id, `${s.name} ${c.skills[s.id]} → ${c.skills[s.id] - 1}`]));
    } else if (state.type === 'focus') {
      dropCtl = selWrap('Remove a focus', (c.focuses || []).map((f, i) => [String(i), `${f.name} (${SKILL_NAME[f.skill]})`]));
    } else {
      dropCtl = selWrap('Remove a talent', (c.talents || []).map((t, i) => [String(i), t.name + (t.skill ? ` (${SKILL_NAME[t.skill]})` : t.drive ? ` (${driveName(t.drive)})` : '')]));
    }
    return el('div', {}, row, dropCtl);

    function selWrap(label, pairs) {
      const sel = el('select', { 'aria-label': label }, el('option', { value: '' }, `${label}…`),
        ...pairs.map(([v, t]) => el('option', { value: v, selected: state.drop === v ? '' : null }, t)));
      // Re-render so Buy advance enables once something to drop is chosen.
      sel.addEventListener('change', () => { state.drop = sel.value || null; render(); });
      return el('div', { class: 'field' }, el('span', {}, label), sel);
    }
  }

  function buyControl() {
    const btn = el('button', { class: 'btn', 'data-bot': 'adv-buy', onclick: () => buy() }, 'Buy advance');
    const cost = finalCost();
    const ready = cost <= adv.points && targetReady() && (!state.retrain || !canRetrain() || state.drop != null);
    if (!ready) btn.disabled = true;
    return btn;
  }
  function targetReady() {
    if (state.type === 'focus') return state.target && state.param;
    if (state.type === 'talent') { const def = allTalents().find((t) => t.name === state.target); return state.target && (!def?.pick || state.param); }
    return state.target != null;
  }

  function buy() {
    const cost = finalCost();
    if (cost > adv.points) { showToast('Not enough advancement points.'); return; }
    const patch = { skills: { ...c.skills }, focuses: [...(c.focuses || [])], talents: [...(c.talents || [])], assets: (c.assets || []).map((a) => ({ ...a })) };
    let desc = '';
    let newAdv = { ...adv };

    if (state.type === 'skill') {
      patch.skills[state.target] += 1;
      newAdv.skillAdvancesTotal = (adv.skillAdvancesTotal || 0) + 1;
      newAdv.skillsAdvanced = [...(adv.skillsAdvanced || []), state.target];
      desc = `Skill: ${SKILL_NAME[state.target]} → ${patch.skills[state.target]}`;
    } else if (state.type === 'focus') {
      patch.focuses.push({ skill: state.target, name: state.param });
      desc = `Focus: ${state.param} (${SKILL_NAME[state.target]})`;
    } else if (state.type === 'talent') {
      const def = allTalents().find((t) => t.name === state.target);
      const t = { name: state.target, source: 'advancement' };
      if (def?.pick === 'skill') t.skill = state.param; else if (def?.pick === 'drive') t.drive = state.param; else if (def?.pick) t.category = state.param;
      patch.talents.push(t);
      desc = `Talent: ${state.target}${state.param ? ` (${state.param})` : ''}`;
    } else if (state.type === 'assetPermanent') {
      patch.assets[state.target].permanent = true;
      desc = `Asset permanent: ${patch.assets[state.target].name}`;
    } else if (state.type === 'assetQuality') {
      patch.assets[state.target].quality = (patch.assets[state.target].quality || 0) + 1;
      desc = `Asset Quality: ${patch.assets[state.target].name} → Q${patch.assets[state.target].quality}`;
    }

    // Retraining atrophy (skill −1 / remove focus / remove talent).
    if (state.retrain && canRetrain() && state.drop != null) {
      if (state.type === 'skill') { patch.skills[state.drop] -= 1; desc += ` · retrained (dropped ${SKILL_NAME[state.drop]})`; }
      else if (state.type === 'focus') { const f = patch.focuses[Number(state.drop)]; patch.focuses.splice(Number(state.drop), 1); desc += ` · retrained (dropped ${f?.name || 'focus'})`; }
      else { const tl = patch.talents[Number(state.drop)]; patch.talents.splice(Number(state.drop), 1); desc += ` · retrained (dropped ${tl?.name || 'talent'})`; }
    }

    newAdv.points = adv.points - cost;
    newAdv.advancesPurchasedThisAdventure = (adv.advancesPurchasedThisAdventure || 0) + 1;
    newAdv = { ...logAdvancement({ advancement: newAdv }, `Advance −${cost}: ${desc}`) };

    saveCharacter({ ...c, ...patch, advancement: newAdv });
    showToast(`Advance purchased: ${desc}`);
    close(); refresh();
  }
}

// ---------- Creation in Play (T40 interactive tracker) ----------
const CIP = DATA.creationInPlay;
function cipComplete(cip) { return CIP.options.every((o) => (cip.used[o.id] || 0) >= o.uses); }

/** Apply one define: merge `patch` into the character, bump used[optId], recompute complete. */
function applyDefine(c, optId, patch = {}, extraCip = {}) {
  const cip = c.creationInPlay;
  const used = { ...cip.used, [optId]: (cip.used[optId] || 0) + 1 };
  const nextCip = { ...cip, ...extraCip, used };
  const wasComplete = cip.complete;
  nextCip.complete = cipComplete(nextCip);
  saveCharacter({ ...c, ...patch, creationInPlay: nextCip });
  if (nextCip.complete && !wasComplete) showToast('Character complete — advancement unlocked');
  else showToast('Defined');
  refresh();
}

function creationInPlaySection(c) {
  const cip = c.creationInPlay;
  // Only "define in play" characters carry the tracker; it's started from the wizard, not the sheet.
  if (!cip.active) return null;
  if (cip.complete) return el('div', { class: 'cip-done' },
    el('h3', { class: 'sub' }, 'Creation in Play · complete'),
    el('p', { class: 'small muted' },
      'All options defined — advancement is unlocked and drive statements can now be challenged.'));
  const remaining = (o) => o.uses - (cip.used[o.id] || 0);
  return el('div', {},
    el('h3', { class: 'sub' }, 'Creation in Play'),
    el('p', { class: 'small muted' },
      'Started incomplete — skills sit at your archetype base and drives at 4. Define your remaining choices as play demands. Defining a drive statement grants 1 Determination; drives can’t be challenged until you’re complete.'),
    el('ul', { class: 'cip-list' }, ...CIP.options.map((o) => {
      const left = remaining(o);
      const btn = el('button', { class: 'btn small secondary', onclick: () => defineOption(c, o) }, 'Define');
      if (left <= 0) btn.disabled = true;
      return el('li', { class: 'cip-item' + (left <= 0 ? ' spent' : '') },
        el('div', {}, el('strong', {}, o.name), el('span', { class: 'tag' }, `${left}/${o.uses} left`)),
        el('div', { class: 'small muted' }, o.desc),
        btn);
    })));
}

function defineOption(c, o) {
  const cip = c.creationInPlay;
  if (o.id === 'trait') {
    promptModal('Define a reputation/personality trait:', { value: '' }).then((name) => {
      if (name == null || !name.trim()) return;
      applyDefine(c, 'trait', { traits: [...(c.traits || []), { name: name.trim(), negative: false, source: 'creation' }] });
    });
  } else if (o.id === 'ambition') {
    promptModal('Define your ambition (tied to your highest drive):', { value: '' }).then((txt) => {
      if (txt == null || !txt.trim()) return;
      applyDefine(c, 'ambition', { identity: { ...c.identity, ambition: txt.trim() } });
    });
  } else if (o.id === 'skills') {
    defineSkillDialog(c);
  } else if (o.id === 'drives') {
    defineDriveDialog(c);
  } else if (o.id === 'focuses') {
    defineFocusDialog(c);
  } else if (o.id === 'talents') {
    defineTalentDialog(c);
  } else if (o.id === 'assets') {
    defineAssetDialog(c);
  }
}

function defineSkillDialog(c) {
  const cip = c.creationInPlay;
  const ratings = [4, 5, 6].filter((r) => !cip.skillRatingsUsed.includes(r));
  const st = { skill: DATA.skills[0].id, rating: ratings[0] };
  const skillSel = el('select', { 'aria-label': 'Skill' }, ...DATA.skills.map((s) => el('option', { value: s.id }, s.name)));
  skillSel.addEventListener('change', () => { st.skill = skillSel.value; });
  const rSel = el('select', { 'aria-label': 'Rating' }, ...ratings.map((r) => el('option', { value: String(r) }, String(r))));
  rSel.addEventListener('change', () => { st.rating = Number(rSel.value); });
  const close = modal([
    el('h2', {}, 'Define a skill'),
    el('p', { class: 'small muted' }, 'Give an undefined skill a rating of 4, 5, or 6 — each rating used once.'),
    el('div', { class: 'field' }, el('span', {}, 'Skill'), skillSel),
    el('div', { class: 'field' }, el('span', {}, 'Rating'), rSel),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        close();
        applyDefine(c, 'skills', { skills: { ...c.skills, [st.skill]: st.rating } },
          { skillRatingsUsed: [...cip.skillRatingsUsed, st.rating] });
      } }, 'Define')),
  ]);
}

function defineDriveDialog(c) {
  const cip = c.creationInPlay;
  const ratings = CIP.driveImportance.map((d) => d.rating).filter((r) => !cip.driveRatingsUsed.includes(r));
  const st = { drive: DATA.drives[0].id, rating: ratings[0], statement: '' };
  const box = el('div', {});
  const stmtField = el('div', {});
  const draw = () => {
    const needsStmt = st.rating >= 6;   // a drive rated 6+ needs a statement (grants 1 Determination)
    stmtField.replaceChildren(needsStmt
      ? el('label', { class: 'field' }, el('span', {}, 'Drive statement (grants +1 Determination)'),
          (() => { const ta = el('input', { type: 'text', placeholder: 'A short belief this drive expresses' }); ta.addEventListener('input', () => { st.statement = ta.value; }); return ta; })())
      : el('p', { class: 'small muted' }, 'No statement needed below rating 6.'));
  };
  const driveSel = el('select', { 'aria-label': 'Drive' }, ...DATA.drives.map((d) => el('option', { value: d.id }, d.name)));
  driveSel.addEventListener('change', () => { st.drive = driveSel.value; });
  const rSel = el('select', { 'aria-label': 'Rating' }, ...ratings.map((r) => el('option', { value: String(r) }, `${r}`)));
  rSel.addEventListener('change', () => { st.rating = Number(rSel.value); st.statement = ''; draw(); });
  draw();
  const close = modal([
    el('h2', {}, 'Define a drive'),
    el('p', { class: 'small muted' }, 'Assign an importance rating (8/7/6/5/4, each used once).'),
    el('div', { class: 'field' }, el('span', {}, 'Drive'), driveSel),
    el('div', { class: 'field' }, el('span', {}, 'Rating'), rSel),
    stmtField,
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        if (st.rating >= 6 && !st.statement.trim()) { showToast('A drive rated 6+ needs a statement.'); return; }
        close();
        const patch = { drives: { ...c.drives, [st.drive]: st.rating } };
        const extraCip = { driveRatingsUsed: [...cip.driveRatingsUsed, st.rating] };
        if (st.rating >= 6) {
          patch.driveStatements = { ...c.driveStatements, [st.drive]: { text: st.statement.trim(), challenged: false } };
          patch.determination = clampDetermination(c.determination + 1);
        }
        applyDefine(c, 'drives', patch, extraCip);
      } }, 'Define')),
  ]);
}

function defineFocusDialog(c) {
  const st = { skill: DATA.skills[0].id, name: '' };
  const box = el('div', {});
  const skillSel = el('select', { 'aria-label': 'Skill' }, ...DATA.skills.map((s) => el('option', { value: s.id }, `${s.name} ${c.skills[s.id]}`)));
  const nameWrap = el('div', {});
  const drawNames = () => {
    const owned = new Set((c.focuses || []).filter((f) => f.skill === st.skill).map((f) => f.name));
    const opts = focusExamplesFor(st.skill).map((f) => f.name).filter((n) => !owned.has(n));
    st.name = opts[0] || '';
    const nSel = el('select', { 'aria-label': 'Focus' }, ...opts.map((n) => el('option', { value: n }, n)));
    nSel.addEventListener('change', () => { st.name = nSel.value; });
    nameWrap.replaceChildren(el('div', { class: 'field' }, el('span', {}, 'Focus'), nSel));
  };
  skillSel.addEventListener('change', () => { st.skill = skillSel.value; drawNames(); });
  drawNames();
  const close = modal([
    el('h2', {}, 'Define a focus'),
    el('div', { class: 'field' }, el('span', {}, 'Skill'), skillSel), nameWrap,
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        if (!st.name) { showToast('Choose a focus.'); return; }
        close();
        applyDefine(c, 'focuses', { focuses: [...(c.focuses || []), { skill: st.skill, name: st.name }] });
      } }, 'Define')),
  ]);
}

function defineTalentDialog(c) {
  const owned = new Set((c.talents || []).map((t) => t.name));
  const allowed = allTalents().filter((t) => !t.creationOnly && (!t.faction || t.faction === c.identity.factionTemplate) && (t.pick || !owned.has(t.name)));
  const st = { name: allowed[0]?.name || '', param: null };
  const sel = el('select', { 'aria-label': 'Talent' }, ...allowed.map((t) => el('option', { value: t.name }, t.name)));
  const paramWrap = el('div', {});
  const drawParam = () => {
    const def = allowed.find((t) => t.name === st.name);
    st.param = null;
    if (def && def.pick) {
      const list = def.pick === 'skill' ? DATA.skills : def.pick === 'drive' ? DATA.drives
        : DATA.assetRules.categories.map((x) => ({ id: x, name: capitalize(x) }));
      const pLabel = def.pick === 'assetCategory' ? 'category' : def.pick;
      const pSel = el('select', { 'aria-label': 'Parameter' }, el('option', { value: '' }, `Choose ${pLabel}…`),
        ...list.map((x) => el('option', { value: x.id }, x.name)));
      pSel.addEventListener('change', () => { st.param = pSel.value || null; });
      paramWrap.replaceChildren(el('div', { class: 'field' }, el('span', {}, capitalize(pLabel)), pSel));
    } else paramWrap.replaceChildren();
  };
  sel.addEventListener('change', () => { st.name = sel.value; drawParam(); });
  drawParam();
  const close = modal([
    el('h2', {}, 'Define a talent'),
    el('div', { class: 'field' }, el('span', {}, 'Talent'), sel), paramWrap,
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        const def = allowed.find((t) => t.name === st.name);
        if (!st.name) return;
        if (def?.pick && !st.param) { showToast(`Choose a ${def.pick === 'assetCategory' ? 'category' : def.pick}.`); return; }
        const t = { name: st.name, source: 'creation' };
        if (def?.pick === 'skill') t.skill = st.param; else if (def?.pick === 'drive') t.drive = st.param; else if (def?.pick) t.category = st.param;
        close();
        applyDefine(c, 'talents', { talents: [...(c.talents || []), t] });
      } }, 'Define')),
  ]);
}

function defineAssetDialog(c) {
  const name = el('input', { type: 'text', placeholder: 'e.g. Crysknife, Spy Network' });
  const tangible = el('input', { type: 'checkbox' }); tangible.checked = true;
  const close = modal([
    el('h2', {}, 'Define an asset'),
    el('label', { class: 'field' }, el('span', {}, 'Name'), name),
    el('label', { class: 'toggle-row' }, el('span', {}, 'Tangible'), tangible),
    el('div', { class: 'modal-actions' },
      el('button', { class: 'btn secondary', onclick: () => close() }, 'Cancel'),
      el('button', { class: 'btn', onclick: () => {
        const n = name.value.trim(); if (!n) return;
        close();
        applyDefine(c, 'assets', { assets: [...(c.assets || []), { name: n, quality: 0, tangible: tangible.checked, permanent: true }] });
      } }, 'Define')),
  ]);
  name.focus();
}

// ---------- Notes ----------
function notesSection(c) {
  const ta = el('textarea', { rows: '4', placeholder: 'Session notes, reminders…' }, c.notes || '');
  ta.value = c.notes || '';
  ta.addEventListener('change', () => { saveCharacter({ ...c, notes: ta.value }); });
  return el('div', {}, el('h3', { class: 'sub' }, 'Notes'), ta);
}

/** Ambition on the sheet for every character (test 2026-12-31 R6: ready-made characters had none and
 *  no way to write one, so the Ambition advancement trigger could never be used). Creation-in-Play
 *  characters still define it through their define option until they are complete. */
function ambitionBlock(c) {
  const id = c.identity;
  const inPlay = c.creationInPlay && c.creationInPlay.active && !c.creationInPlay.complete;
  if (inPlay && !id.ambition) return null;
  const top = Object.keys(c.drives || {}).sort((a, b) => c.drives[b] - c.drives[a])[0];
  const ideas = DATA.creationGuidance.ambitionByDrive[top] || '';
  const earn = DATA.advancement.earn.filter((e) => e.trigger === 'Ambition').map((e) => e.points);
  const write = () => promptModal(`${id.ambition ? 'Change' : 'Write'} ${id.name || 'your character'}’s ambition — a short phrase for the long-term goal, from the top drive (${driveName(top)}). Ideas: ${ideas}`,
    { value: id.ambition || '' }).then((txt) => {
    if (txt == null) return;
    saveCharacter({ ...c, identity: { ...id, ambition: txt.trim() } });
    showToast(txt.trim() ? 'Ambition saved' : 'Ambition cleared');
    refresh();
  });
  return el('div', { class: 'ambition-block', 'data-bot': 'ambition' },
    el('div', { class: 'section-head' }, el('h3', { class: 'sub' }, 'Ambition'),
      inPlay ? null : actionChip('pencil', id.ambition ? 'Change' : 'Write one', write, { aria: 'Write the ambition' })),
    el('p', { class: 'small' + (id.ambition ? '' : ' muted') }, id.ambition || 'None yet.'),
    el('p', { class: 'small muted' }, `Steps toward it earn advancement points (${earn.join(' or ')}, on the Advancement tab). ${DATA.creationGuidance.ambitionChangeRule}`));
}
