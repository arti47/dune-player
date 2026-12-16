// sync.js — campaigns, roles, memorable join codes, and (Phase 5) Firebase auth/sync.
// Local-first: everything here works on one device with localStorage. Cloud mode (Firebase
// Realtime Database + anonymous auth) layers on top when FIREBASE_ENABLED is true — the campaign
// object (§7) becomes the sync root and myUid() switches to the auth uid. Gated behind the
// First Session Playable milestone (§1.1 decision #1).

import { FIREBASE_ENABLED } from '../firebase-config.js';
import { uid } from './core.js';
import { Settings } from './settings.js';
import { getCampaign, saveCampaign, deleteCampaign, deviceUid } from './store.js';

// "This device only" (Settings) keeps a device local even when cloud sync is configured.
export function cloudEnabled() { return !!FIREBASE_ENABLED && !Settings.localOnly(); }
export function cloudConfigured() { return !!FIREBASE_ENABLED; }

// Local mode: no-op. Cloud mode: dynamically load the isolated Firebase adapter (so local mode
// never imports Firebase), init the app + anonymous auth, and start mirroring the campaign/pools.
export async function initSync() {
  if (!cloudEnabled()) return false;
  try {
    const cloud = await import('./cloud.js');
    await cloud.initCloud();
    return true;
  } catch (e) {
    console.warn('Cloud sync failed to start (carrying on locally):', e);
    return false;
  }
}

// ---------- Memorable join codes (app flavor — not rules; original word set) ----------
// Three hyphenated words, e.g. "spice-falcon-blade" (§ Architecture: memorable join codes).
const CODE_WORDS = [
  'spice', 'falcon', 'blade', 'sietch', 'worm', 'dune', 'shield', 'crys', 'sand', 'water',
  'storm', 'moon', 'hawk', 'lion', 'ember', 'stone', 'reach', 'vigil', 'oath', 'crown',
  'raven', 'thorn', 'amber', 'cobalt', 'onyx', 'harvest', 'mirage', 'canyon', 'oasis', 'summit',
  'anvil', 'beacon', 'cipher', 'delta', 'echo', 'fable', 'gambit', 'herald', 'ivory', 'jade',
];
export function makeJoinCode(n = 3) {
  const pool = [...CODE_WORDS];
  const out = [];
  for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out.join('-');
}

// ---------- Identity ----------
// "Me" as a member: the device id locally; in cloud mode the anonymous-auth uid (set in initSync).
let authUid = null;
export function setAuthUid(id) { authUid = id || null; }
export function myUid() { return (cloudEnabled() && authUid) ? authUid : deviceUid(); }

// ---------- Campaign lifecycle (local implementations; cloud sync layers on later) ----------
const asRole = (r) => (r === 'gm' ? 'gm' : 'player');

/** Create (and locally activate) a campaign with me as owner + first member. */
export function createCampaign({ name = 'New Campaign', displayName = 'Player', role = 'player' } = {}) {
  const me = myUid();
  return saveCampaign({
    id: uid(),
    meta: { name: (name || '').trim() || 'New Campaign', joinCode: makeJoinCode(), createdAt: Date.now(), ownerUid: me },
    members: { [me]: { displayName: (displayName || 'Player').trim() || 'Player', characterId: null, role: asRole(role) } },
  });
}

export function getActiveCampaign() { return getCampaign(); }

/** All members as an array, owner first. */
export function party() {
  const c = getCampaign();
  if (!c) return [];
  return Object.entries(c.members || {})
    .map(([id, m]) => ({ uid: id, ...m, isOwner: id === c.meta.ownerUid, isMe: id === myUid() }))
    .sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0));
}

export function myMember() { const c = getCampaign(); return c ? (c.members[myUid()] || null) : null; }
export function myRole() { const m = myMember(); return m ? m.role : null; }
export function isGM() { return myRole() === 'gm'; }
export function isOwner() { const c = getCampaign(); return !!c && c.meta.ownerUid === myUid(); }

/** Update one of my own member fields (role, displayName, characterId). No-op without a campaign. */
function patchMe(patch) {
  const c = getCampaign();
  if (!c) return null;
  const me = myUid();
  c.members[me] = { displayName: 'Player', characterId: null, characterName: null, role: 'player', ...c.members[me], ...patch };
  return saveCampaign(c);
}
/** Set my own role. Only the owner or a GM may make anyone a GM, so a player can't promote
 *  themselves (the RTDB rules refuse it too); anyone may step down to player. */
export function setMyRole(role) {
  const r = asRole(role);
  if (r === 'gm' && !canManageParty()) return null;
  return patchMe({ role: r });
}
export function setMyDisplayName(name) { return patchMe({ displayName: (name || '').trim() || 'Player' }); }
/** Assign which of my saved characters I play; store the name too (denormalized) so the party
 *  list can show it without needing cross-device character sync. */
export function setMyCharacter(characterId, characterName = null) {
  return patchMe({ characterId: characterId || null, characterName: characterName || null });
}

// ---------- Roster management (owner/GM may edit other members; the RTDB rules enforce this too) ----------
export function canManageParty() { return isGM() || isOwner(); }

/** Rename a member. Renaming yourself always works; renaming others needs owner/GM. */
export async function renameMember(memberUid, name) {
  const c = getCampaign(); if (!c || !c.members[memberUid]) return null;
  const nm = (name || '').trim() || 'Player';
  if (memberUid === myUid()) return setMyDisplayName(nm);
  if (!canManageParty()) return null;
  c.members[memberUid] = { ...c.members[memberUid], displayName: nm };
  saveCampaign(c);
  if (cloudEnabled()) { try { (await import('./cloud.js')).writeMember(memberUid, c.members[memberUid]); } catch (e) { console.error(e); } }
  return c;
}

/** Set another member's role (owner/GM only). Setting my own goes through setMyRole. */
export async function setMemberRole(memberUid, role) {
  const c = getCampaign(); if (!c || !c.members[memberUid]) return null;
  if (memberUid === myUid()) return setMyRole(role);
  if (!canManageParty()) return null;
  c.members[memberUid] = { ...c.members[memberUid], role: asRole(role) };
  saveCampaign(c);
  if (cloudEnabled()) { try { (await import('./cloud.js')).writeMember(memberUid, c.members[memberUid]); } catch (e) { console.error(e); } }
  return c;
}

/** Remove a member from the party. Removing yourself leaves/dissolves; removing others needs owner/GM. */
export async function removeMember(memberUid) {
  const c = getCampaign(); if (!c || !c.members[memberUid]) return null;
  if (memberUid === myUid()) { leaveCampaign(); return null; }
  if (!canManageParty()) return null;
  delete c.members[memberUid]; saveCampaign(c);
  if (cloudEnabled()) { try { (await import('./cloud.js')).removeMemberNode(memberUid); } catch (e) { console.error(e); } }
  return c;
}

/** Leave/dissolve the local campaign. (Cloud mode will detach the member instead of deleting.) */
export function leaveCampaign() { deleteCampaign(); }

/** Join by code — cloud-only (on one device there is no other campaign to join). Async in cloud
 *  mode: finds the campaign in RTDB, adds me as a member, and starts mirroring it locally. */
export async function joinCampaign(code, { displayName = 'Player' } = {}) {
  if (!cloudEnabled()) {
    throw new Error('Joining someone else’s campaign needs cloud sync — enable Firebase in firebase-config.js. Share your join code so others can join once cloud is on.');
  }
  const cloud = await import('./cloud.js');
  return cloud.joinByCode((code || '').trim(), { displayName: (displayName || 'Player').trim() || 'Player', characterId: null, role: 'player' });
}
