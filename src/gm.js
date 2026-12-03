// gm.js — GM dashboard (Phase 6, toggle-gated by Settings.gmScreen): Threat pool, party peek
// sheets, the NPC compendium, and the §3.16 rollable tables (Story Hook Generator + House
// enemy generator). All read already-extracted data — no new rules content here.

import { el, capitalize, d20 } from './core.js';
import { help, setAppHelp } from './help.js';
import { pips } from './icons.js';
import { medallion } from './crests.js';
import { poolsHeader } from './sheet.js';
import { Settings } from './settings.js';
import { party } from './sync.js';
import { getPools, savePools, listCharacters, getHouse } from './store.js';
import { confirmModal, showToast } from './ui.js';
import { DATA } from '../data.js';
import { NPCS } from '../data-npcs.js';
import { EXPANSION as GREAT_GAME } from '../data-great-game.js';
import { driveName, expansionNpcs } from './content.js';

const SKILL = DATA.skills, DRIVE = DATA.drives;

/** Story Hook Generator: 5 entries per column over ranges 1–4/5–8/… → index = floor((roll−1)/4). */
export function storyHookIndex(roll) { return Math.floor((roll - 1) / 4); }
/** Find the row of a ranged d20 table ({range:'a–b', …}) for a roll. */
export function rowForRoll(rows, roll) {
  return rows.find((r) => {
    const [lo, hi] = String(r.range).split('–').map((n) => Number(n.trim()));
    return roll >= lo && roll <= (hi ?? lo);
  }) || null;
}

let mountRoot = null;
function refresh() { if (mountRoot) { mountRoot.replaceChildren(); renderGM(mountRoot); } }

export function renderGM(root) {
  mountRoot = root;
  setAppHelp(help('gm'));
  root.append(...[
    el('p', { class: 'screen-lead small muted' }, 'Run the table: Threat, the party at a glance, the NPC compendium, and rollable story/enemy tables.'),
    // Audit 2: the same pool chips as every in-play screen, Threat first for the GM.
    poolsHeader(null, refresh, { threatFirst: true }),
    threatCard(),
    partyCard(),
    hookCard(),
    enemyCard(),
    Settings.greatGame() ? planetCard() : null,
    npcCard(),
  ].filter((n) => n != null));
}

// ---------- Planet generator (The Great Game GM table; greatGame toggle) ----------
function planetCard() {
  const pg = GREAT_GAME.planetGenerator;
  const out = el('div', {});
  const labels = { planetType: 'Type', politicalAffiliation: 'Affiliation', militaryPower: 'Military', populationLifestyle: 'Population' };
  const roll = () => {
    out.replaceChildren(el('ul', {}, ...Object.entries(pg.tables).map(([k, entries]) => {
      const r = d20();
      return el('li', { class: 'small' }, el('strong', {}, labels[k] + ': '), entries[r - 1], el('span', { class: 'small muted' }, ` (d20=${r})`));
    })));
  };
  return el('section', { class: 'card' },
    el('h3', {}, 'Planet generator'),
    el('p', { class: 'small muted intro' }, 'The Great Game GM tables — rolls a world’s type, political affiliation, military power, and population.'),
    el('div', { class: 'cta-row' }, el('button', { class: 'btn secondary', onclick: roll }, 'Generate a planet')),
    out);
}

// ---------- Threat pool ----------
function threatCard() {
  // In a campaign the table is the party's players (GM excluded); otherwise this device's characters.
  const members = party();
  const players = Math.max(1, members.length ? members.filter((m) => m.role !== 'gm').length : listCharacters().length);
  // The House's type sets the GM's starting Threat per player (Core House chapter: Nascent 0 ·
  // Minor 1 · Major 2 · Great 3); without a House, the general ~2 per player.
  const house = getHouse();
  const per = house && DATA.houseStartingThreat[house.type] != null ? DATA.houseStartingThreat[house.type] : DATA.threat.perPlayer;
  const why = house && DATA.houseStartingThreat[house.type] != null ? ` for a ${DATA.houseTypes.find((t) => t.id === house.type).name}` : '';
  const seed = players * per;
  return el('section', { class: 'card' },
    el('h3', {}, 'Starting Threat'),
    // Seed the adventure's starting Threat (§3.1: ~2 per player; House type may override).
    el('div', { class: 'cta-row' },
      el('button', { class: 'btn secondary', 'data-bot': 'gm-seed-threat', 'data-bot-seed': seed, 'data-bot-players': players, 'data-bot-per': per, onclick: async () => {
        if (!await confirmModal(`Set Threat to ${seed} (${per} × ${players} player${players === 1 ? '' : 's'}${why})? This replaces the current Threat.`, { okLabel: 'Set' })) return;
        savePools({ ...getPools(), threat: seed }); showToast(`Threat set to ${seed}`); refresh();
      } }, `Start adventure Threat (${seed})`)),
    el('p', { class: 'small muted' }, DATA.threat.startNote));
}

// ---------- Party peek ----------
// Audit 2: each character is a small card — medallion, name, archetype, Determination pips,
// skill bars and defeat state; tap to open drives, traits and statements.
function partyCard() {
  const chars = listCharacters();
  const card = (c) => {
    const st = c.state || {};
    const track = st.defeatTrack || { req: 0, progress: 0 };
    return el('details', { class: 'party-card' + (st.defeated ? ' defeated' : '') },
      el('summary', {},
        medallion(c.identity, 40),
        el('span', { class: 'party-id' },
          el('strong', {}, c.identity.name || 'Unnamed'),
          el('span', { class: 'small muted' }, [c.identity.archetype, c.identity.factionTemplate].filter(Boolean).map(capitalize).join(' · ') || '—')),
        el('span', { class: 'party-det', title: `Determination ${c.determination}` },
          pips(c.determination, DATA.determination.cap, { label: `Determination ${c.determination}`, cls: 'pips-det' }),
          st.defeated ? el('span', { class: 'tag danger-tag' }, 'defeated') : track.progress ? el('span', { class: 'tag num' }, `${track.progress}/${track.req}`) : null)),
      el('div', { class: 'party-skills' }, ...SKILL.map((s) => el('div', { class: 'party-skill' },
        el('span', { class: 'small muted' }, s.name.slice(0, 3)), el('strong', { class: 'num' }, String(c.skills[s.id])),
        pips(Math.max(0, Math.min(5, c.skills[s.id] - 3)), 5, { cls: 'pips-stat' })))),
      el('p', { class: 'small' }, el('strong', {}, 'Drives: '), Object.keys(c.drives).sort((a, b) => c.drives[b] - c.drives[a]).map((id) => `${driveName(id)} ${c.drives[id]}`).join(' · ')),
      (c.traits || []).length ? el('p', { class: 'small muted' }, 'Traits: ' + c.traits.map((t) => t.name).join(', ')) : null,
      Object.keys(c.driveStatements || {}).length
        ? el('p', { class: 'small muted' }, 'Statements: ' + Object.entries(c.driveStatements).map(([d, s]) => `${capitalize(d)}${s.challenged ? ' (challenged)' : ''}`).join(', ')) : null);
  };
  return el('section', { class: 'card' },
    el('h3', {}, `Party (${chars.length})`),
    chars.length ? el('div', { class: 'party-grid' }, ...chars.map(card)) : el('p', { class: 'small muted' }, 'No characters yet.'));
}

// ---------- Story Hook Generator (§3.16) ----------
/** Roll a d20 on each Story Hook column → { plot, goal, location, hazard, character, rolls }. */
export function rollStoryHook(roll = d20) {
  const out = { rolls: {} };
  for (const [name, entries] of Object.entries(DATA.storyHooks.columns)) {
    const r = roll(); out.rolls[name] = r; out[name] = entries[storyHookIndex(r)];
  }
  return out;
}
/** `actions(hook)` adds buttons under the result (the scene's Start a scene / Add as thread & people). */
export function hookCard(actions = null) {
  const out = el('div', {});
  const roll = () => {
    const h = rollStoryHook();
    // A bare null passed to replaceChildren becomes a "null" text node — only pass real nodes.
    out.replaceChildren(...[el('ul', {}, ...Object.keys(DATA.storyHooks.columns).map((name) =>
      el('li', { class: 'small' }, el('strong', {}, capitalize(name) + ': '), h[name], el('span', { class: 'small muted' }, ` (d20=${h.rolls[name]})`)))),
      actions ? el('div', { class: 'cta-row' }, ...[].concat(actions(h))) : null].filter(Boolean));
  };
  return el('section', { class: 'card' },
    el('h3', {}, 'Story hook generator'),
    el('p', { class: 'small muted intro' }, 'Rolls a d20 on each column (Plot · Goal · Location · Hazard · Character).'),
    el('div', { class: 'cta-row' }, el('button', { class: 'btn secondary', 'data-bot': 'hook-roll', onclick: roll }, 'Roll a hook')),
    out);
}

// ---------- House enemy generator (§3.16, T20 tables) ----------
function enemyCard() {
  const out = el('div', {});
  const roll = () => {
    const hr = d20(), rr = d20();
    const h = rowForRoll(DATA.houseEnemies.hatred, hr), rn = rowForRoll(DATA.houseEnemies.reasons, rr);
    out.replaceChildren(
      el('p', { class: 'small' }, el('strong', {}, `${h?.name || '—'} `), el('span', { class: 'small muted' }, `(d20=${hr})`), ' — ', h?.effect || ''),
      el('p', { class: 'small' }, el('strong', {}, `${rn?.name || '—'} `), el('span', { class: 'small muted' }, `(d20=${rr})`), ' — ', rn?.desc || ''));
  };
  return el('section', { class: 'card' },
    el('h3', {}, 'Enemy generator'),
    el('p', { class: 'small muted intro' }, 'Rolls a rival House’s Hatred degree × Reason (d20 × d20).'),
    el('div', { class: 'cta-row' }, el('button', { class: 'btn secondary', onclick: roll }, 'Roll an enemy')),
    out);
}

// ---------- NPC compendium ----------
/** One compendium entry as a folding stat block. `actions(n)` adds buttons (the scene's Add to scene). */
export function npcBlock(n, kind, actions = null) {
  return el('details', { class: 'tips' },
    el('summary', { 'data-bot': 'npc-entry', 'data-bot-name': n.name, 'data-bot-tier': n.tier || '' }, `${n.name} — ${n.tier}${kind === 'iconic' ? ' · iconic' : ''}`),
    (n.traits || []).length ? el('p', { class: 'small muted' }, 'Traits: ' + n.traits.join(', ')) : null,
    el('p', { class: 'small' }, el('strong', {}, 'Skills: '), SKILL.map((s) => `${s.name.slice(0, 3)} ${n.skills?.[s.id] ?? '—'}`).join(' · ')),
    el('p', { class: 'small' }, el('strong', {}, 'Drives: '), DRIVE.map((d) => `${d.name.slice(0, 3)} ${n.drives?.[d.id] ?? '—'}`).join(' · ')),
    (n.focuses || []).length ? el('p', { class: 'small muted' }, 'Focuses: ' + n.focuses.map((f) => f.name).join(', ')) : null,
    (n.talents || []).length ? el('p', { class: 'small muted' }, 'Talents: ' + n.talents.join(', ')) : null,
    (n.assets || []).length ? el('p', { class: 'small muted' }, 'Assets: ' + n.assets.map((a) => a.name || a).join(', ')) : null,
    actions ? el('div', { class: 'cta-row' }, ...[].concat(actions(n))) : null);
}
export function npcCard(actions = null) {
  const search = el('input', { type: 'search', placeholder: 'Search NPCs…', 'aria-label': 'Search NPCs' });
  const list = el('div', {});
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const hit = (n) => !q || n.name.toLowerCase().includes(q);
    const expansion = expansionNpcs();   // toggle-gated (enabled books only)
    list.replaceChildren(...[
      el('h4', {}, `Generic archetypes (${NPCS.archetypes.filter(hit).length})`),
      ...NPCS.archetypes.filter(hit).map((n) => npcBlock(n, 'archetype', actions)),
      el('h4', {}, `Iconic characters (${NPCS.iconics.filter(hit).length})`),
      ...NPCS.iconics.filter(hit).map((n) => npcBlock(n, 'iconic', actions)),
      expansion.length ? el('h4', {}, `Expansion NPCs (${expansion.filter(hit).length})`) : null,
      ...expansion.filter(hit).map((n) => npcBlock(n, 'archetype', actions)),
    ].filter((x) => x != null));
  };
  search.addEventListener('input', draw);
  draw();
  const total = NPCS.archetypes.length + NPCS.iconics.length + expansionNpcs().length;
  return el('section', { class: 'card' },
    el('h3', {}, `NPC compendium (${total})`),
    search, list);
}
