// taplog.js — the opt-in "Record my taps" log for problem reports (2026-12-23).
//
// OFF until the player switches it on. While off, nothing is recorded at all: no taps, no
// screens, no errors. While on, it keeps screens opened, buttons tapped, messages the app showed
// and errors — never what was typed (only that a box was opened). Kept apart from the game save
// (its own localStorage key) and capped, dropping the oldest. Switching it off keeps what was
// recorded; Wipe data → Settings & progress clears it.
//
// It also remembers, in memory only, what the Play screen looked like when you last left it —
// so a report made from Settings can describe the play screen. That snapshot is never stored.

import { Settings } from './settings.js';

export const TAPLOG_KEY = 'imperium.taplog';
export const TAPLOG_CAP = 400;

export function recording() { return Settings.get('recordTaps') === true; }

export function getTapLog() {
  try { const v = JSON.parse(localStorage.getItem(TAPLOG_KEY)); return Array.isArray(v) ? v : []; }
  catch { return []; }
}

/** Add one entry when recording is on. A storage failure never reaches the game. */
export function record(kind, text) {
  if (!recording()) return;
  try {
    const log = getTapLog();
    log.push({ t: Date.now(), kind, text: String(text || '').replace(/\s+/g, ' ').trim().slice(0, 160) });
    localStorage.setItem(TAPLOG_KEY, JSON.stringify(log.slice(-TAPLOG_CAP)));
  } catch { /* a full or blocked store must never break play */ }
}

export function setRecording(on) {
  if (on) { Settings.set('recordTaps', true); record('note', 'Recording switched on'); }
  else { record('note', 'Recording switched off'); Settings.set('recordTaps', false); }
  syncSign();
}

/** The always-visible sign: a red dot in the app bar while recording. */
export function syncSign() {
  if (typeof document === 'undefined') return;
  const on = recording();
  document.body.classList.toggle('recording', on);
  let dot = document.getElementById('rec-dot');
  if (on && !dot) {
    const bar = document.querySelector('.app-actions');
    if (!bar) return;
    dot = document.createElement('span');
    dot.id = 'rec-dot';
    dot.className = 'rec-dot';
    dot.setAttribute('role', 'img');
    dot.setAttribute('aria-label', 'Recording your taps (switch off in Settings)');
    dot.title = 'Recording your taps — switch off in Settings';
    bar.prepend(dot);
  } else if (!on && dot) dot.remove();
}

// ---------- What a control is called (never its typed value) ----------
function labelOf(node) {
  if (!node) return '';
  const aria = node.getAttribute('aria-label');
  if (aria) return aria;
  if (node.id) {
    const l = document.querySelector(`label[for="${CSS.escape(node.id)}"]`);
    if (l) return l.textContent;
  }
  const wrap = node.closest('label');
  if (wrap) return wrap.textContent;
  return node.getAttribute('placeholder') || node.getAttribute('title') || node.name || node.tagName.toLowerCase();
}
function screenOf(node) {
  if (node.closest('.modal')) {
    const h = node.closest('.modal').querySelector('h1, h2, h3');
    return h ? ` (in “${h.textContent.trim().slice(0, 40)}”)` : ' (in a dialog)';
  }
  return '';
}

const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]), textarea, [contenteditable=""], [contenteditable=true]';

export function initTapLog() {
  syncSign();
  document.addEventListener('click', (e) => {
    if (!recording()) return;
    const t = e.target.closest('button, a, summary, [role=button], [role=tab], input[type=checkbox], input[type=radio], .die');
    if (!t || t.matches(TYPING)) return;
    let name = t.matches('input') ? labelOf(t) : (t.getAttribute('aria-label') || (t.innerText || t.textContent || '').replace(/\s*\n+\s*/g, ' · ') || labelOf(t));
    if (t.matches('input[type=checkbox], input[type=radio]')) name += t.checked ? ' — ticked' : ' — unticked';
    record('tap', name + screenOf(t));
  }, true);
  document.addEventListener('focusin', (e) => {
    if (recording() && e.target.matches && e.target.matches(TYPING)) record('box', `Opened box: ${labelOf(e.target)}${screenOf(e.target)}`);
  }, true);
  document.addEventListener('change', (e) => {
    const s = e.target;
    if (recording() && s.tagName === 'SELECT') record('choose', `${labelOf(s)}: ${s.options[s.selectedIndex]?.text || ''}${screenOf(s)}`);
  }, true);
  window.addEventListener('error', (e) => record('error', `${e.message || 'Error'}${e.filename ? ` at ${e.filename.split('/').pop()}:${e.lineno}` : ''}`));
  window.addEventListener('unhandledrejection', (e) => record('error', `Unhandled: ${e.reason?.message || e.reason}`));
  const orig = console.error.bind(console);
  console.error = (...args) => { record('error', args.map((a) => (a && a.message) || String(a)).join(' ')); orig(...args); };
}

// ---------- The Play screen, as last seen (memory only) ----------
let playSnapshot = null;
export function getPlaySnapshot() { return playSnapshot; }

/** Called by the router just before a screen is replaced. */
export function noteLeaving(route, screenEl) {
  if (!route || !screenEl) return;
  if (route.hub === 'table') {
    try { playSnapshot = describeScreen(route, screenEl); } catch { /* best effort */ }
  }
}
export function describeScreen(route, root) {
  const tier = (b) => {
    if (b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-current') || b.getAttribute('aria-selected') === 'true') return 'selected';
    if (b.classList.contains('chip')) return 'quiet';
    if (b.classList.contains('secondary') || b.classList.contains('danger-btn')) return 'outlined';
    if (b.classList.contains('btn')) return 'filled — highlighted';
    return 'plain';
  };
  const seen = new Set();
  const buttons = [...root.querySelectorAll('button, a[href], summary')]
    .filter((b) => b.offsetParent !== null || b.getClientRects().length)
    .map((b) => ({ label: (b.getAttribute('aria-label') || (b.innerText || b.textContent || '').replace(/\s*\n+\s*/g, ' · ') || '').replace(/\s+/g, ' ').trim().slice(0, 70), tier: tier(b), disabled: b.disabled === true }))
    .filter((b) => b.label && !seen.has(b.label + b.tier) && seen.add(b.label + b.tier));
  const headings = [...root.querySelectorAll('h1, h2, h3, h4')].map((h) => h.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 12);
  return { route: route.id, title: route.title || route.label, at: Date.now(), headings, buttons: buttons.slice(0, 60) };
}

/** Screen-change hook from the router. */
export function noteScreen(route) { record('screen', `${route.title || route.label} (#/${route.id})`); }
