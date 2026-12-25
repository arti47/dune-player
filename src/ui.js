// ui.js — themed modals/toasts/confirm/prompt. No native alert/confirm/prompt anywhere.

import { el, qs } from './core.js';
import { Settings } from './settings.js';
import { icon } from './icons.js';
import { record } from './taplog.js';

let lastFocused = null;
let modalTitleSeq = 0;

/**
 * Open a modal. content: Node | Node[]. Returns close().
 * Accessible: focus trap, Escape closes, aria-modal, focus restore.
 */
export function modal(content, { labelledBy = null, onClose = null, sheet = false } = {}) {
  lastFocused = document.activeElement;
  const box = el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' });
  box.append(...[content].flat());
  // Name the dialog for screen readers: explicit labelledBy wins; otherwise derive
  // it from the first heading in the content (auto-assigning an id if it lacks one).
  if (labelledBy) {
    box.setAttribute('aria-labelledby', labelledBy);
  } else {
    const heading = box.querySelector('h1, h2, h3');
    if (heading) {
      if (!heading.id) heading.id = `modal-title-${++modalTitleSeq}`;
      box.setAttribute('aria-labelledby', heading.id);
    }
  }
  const overlay = el('div', { class: sheet ? 'modal-overlay sheet' : 'modal-overlay' }, box);
  const named = box.getAttribute('aria-labelledby') && box.querySelector(`#${box.getAttribute('aria-labelledby')}`);
  record('message', `Dialog: ${named ? named.textContent : 'untitled'}`);   // only when Record my taps is on

  function close() {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
    if (lastFocused && lastFocused.focus) lastFocused.focus();
    if (onClose) onClose();
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {
      const focusables = box.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (!focusables.length) return;
      const first = focusables[0], last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  // A slide-up sheet opens at its top (focusing a button lower down would scroll past the title).
  if (sheet) box.setAttribute('tabindex', '-1');
  const firstFocus = sheet ? null : box.querySelector('button, [href], input, select, textarea');
  (firstFocus || box).focus?.({ preventScroll: true });
  return close;
}

/** Transient toast, announced via the aria-live region in index.html. */
export function showToast(message, ms = 2800) {
  const region = qs('#toast-region');
  const t = el('div', { class: 'toast' }, message);
  record('message', `Toast: ${message}`);
  region.append(t);
  setTimeout(() => t.remove(), ms);
}

/** A persistent toast with an action button (no auto-dismiss). Returns a dismiss fn.
 *  Used for the "new version available — reload" prompt. */
export function showActionToast(message, actionLabel, onAction) {
  const region = qs('#toast-region');
  const t = el('div', { class: 'toast toast-action', role: 'status', 'aria-live': 'polite' },
    el('span', {}, message));
  record('message', `Toast: ${message}`);
  const dismiss = () => t.remove();
  t.append(
    el('button', { class: 'toast-btn', onclick: () => onAction(dismiss) }, actionLabel),
    el('button', { class: 'toast-x', 'aria-label': 'Dismiss', onclick: dismiss }, '×'));
  region.append(t);
  return dismiss;
}

/** "Removed — Undo" toast: the removal has already happened; Undo calls `undo()` once.
 *  Auto-dismisses after `ms`. Only one undo toast at a time (a newer removal replaces it). */
let undoDismiss = null;
export function undoToast(message, undo, ms = 6000) {
  if (undoDismiss) undoDismiss();
  const region = qs('#toast-region');
  const t = el('div', { class: 'toast toast-action toast-undo', role: 'status', 'aria-live': 'polite' },
    el('span', {}, message));
  record('message', `Toast: ${message}`);
  let timer = null;
  const dismiss = () => { clearTimeout(timer); t.remove(); if (undoDismiss === dismiss) undoDismiss = null; };
  t.append(el('button', { class: 'toast-btn', onclick: () => { dismiss(); undo(); } }, 'Undo'));
  region.append(t);
  timer = setTimeout(dismiss, ms);
  undoDismiss = dismiss;
  return dismiss;
}

/** Vibration patterns for a roll result (ms on/off). Strongest event wins: complication > crit > outcome. */
export const HAPTIC_PATTERNS = {
  success: [35], failure: [35, 70, 35], crit: [15, 40, 15, 40, 60], complication: [90, 60, 90],
};
export function rollHapticKind({ passed, crit, complication }) {
  return complication ? 'complication' : crit ? 'crit' : passed ? 'success' : 'failure';
}
/** Buzz the device for a roll result, if supported and not switched off in Settings. */
export function rollHaptic(outcome) {
  rollSound(outcome);
  if (!Settings.haptics() || typeof navigator === 'undefined' || !navigator.vibrate) return false;
  try { return navigator.vibrate(HAPTIC_PATTERNS[rollHapticKind(outcome)]); } catch { return false; }
}

/** Roll sounds (2026-10-07): a short filtered-noise sand hiss for every roll, a low drum thump on a
 *  crit, a dissonant blip on a complication. Synthesized with WebAudio (no files); off by default. */
let audioCtx = null;
export function rollSound(outcome) {
  if (!Settings.sound() || typeof window === 'undefined') return false;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    audioCtx = audioCtx || new AC();
    const t = audioCtx.currentTime;
    const len = Math.floor(audioCtx.sampleRate * 0.35);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const hiss = audioCtx.createBufferSource(); hiss.buffer = buf;
    const bp = audioCtx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400;
    const g = audioCtx.createGain(); g.gain.setValueAtTime(0.18, t);
    hiss.connect(bp).connect(g).connect(audioCtx.destination); hiss.start(t);
    const kind = rollHapticKind(outcome);
    if (kind === 'crit' || kind === 'complication') {
      const o = audioCtx.createOscillator(), og = audioCtx.createGain();
      o.type = kind === 'crit' ? 'sine' : 'square';
      o.frequency.setValueAtTime(kind === 'crit' ? 110 : 190, t + 0.3);
      o.frequency.exponentialRampToValueAtTime(kind === 'crit' ? 45 : 150, t + 0.7);
      og.gain.setValueAtTime(kind === 'crit' ? 0.5 : 0.08, t + 0.3); og.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
      o.connect(og).connect(audioCtx.destination); o.start(t + 0.3); o.stop(t + 0.8);
    }
    return true;
  } catch { return false; }
}

/** Themed confirm → Promise<boolean>. */
export function confirmModal(message, { okLabel = 'Confirm', cancelLabel = 'Cancel' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const ok = el('button', { class: 'btn', 'data-bot': 'confirm-ok', onclick: () => { done = true; close(); resolve(true); } }, okLabel);
    const cancel = el('button', { class: 'btn secondary', 'data-bot': 'confirm-cancel', onclick: () => { done = true; close(); resolve(false); } }, cancelLabel);
    const msgId = `modal-msg-${++modalTitleSeq}`;
    const close = modal(
      [el('p', { id: msgId }, message), el('div', { class: 'modal-actions' }, cancel, ok)],
      { labelledBy: msgId, onClose: () => { if (!done) resolve(false); } }
    );
  });
}

/** Themed prompt → Promise<string|null>. */
export function promptModal(message, { placeholder = '', value = '', okLabel = 'OK', wrap = null } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const msgId = `modal-msg-${++modalTitleSeq}`;
    const input = el('input', { type: 'text', placeholder, value, 'aria-labelledby': msgId, 'data-bot': 'prompt-input' });
    const submit = () => { done = true; close(); resolve(input.value); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    const ok = el('button', { class: 'btn', 'data-bot': 'prompt-ok', onclick: submit }, okLabel);
    const cancel = el('button', { class: 'btn secondary', onclick: () => { done = true; close(); resolve(null); } }, 'Cancel');
    const close = modal(
      [el('p', { id: msgId }, message), wrap ? wrap(input) : input, el('div', { class: 'modal-actions' }, cancel, ok)],
      { labelledBy: msgId, onClose: () => { if (!done) resolve(null); } }
    );
    input.focus();
  });
}

// ---------- Folding card (UI overhaul Stage 5) ----------
// A card that folds to a one-line header. Open state is remembered per key for the session, so a
// full screen re-render (e.g. flipping a toggle) keeps the user's place.
const foldOpen = new Map();
export function foldCard(key, title, defaultOpen, ...body) {
  const d = el('details', { class: 'card collapse-card' },
    el('summary', { 'data-bot': 'fold', 'data-bot-key': key }, el('h3', {}, title)),
    el('div', { class: 'fold-body' }, ...body.filter((n) => n != null)));
  d.open = foldOpen.has(key) ? foldOpen.get(key) : !!defaultOpen;
  d.addEventListener('toggle', () => foldOpen.set(key, d.open));
  return d;
}

/** Compact action chip (audit 2): replaces underlined text-link actions. Icon + label; `danger`
 *  tints it red; `on` marks a toggled state. Navigation + citations stay as links. */
export function actionChip(ico, label, onclick, { danger = false, on = false, aria = null, title = null } = {}) {
  return el('button', { type: 'button', class: 'chip' + (danger ? ' chip-danger' : '') + (on ? ' on' : ''),
    'aria-label': aria, title, 'aria-pressed': on ? 'true' : null, onclick },
  ico ? icon(ico, { size: 14 }) : null, label);
}

/** Ghost-tap guard (UX bots, 2026-12-13): the second tap of a quick double tap must not land on
 *  a *different* control that only appeared under the finger after the first tap (a hero tile
 *  under the welcome Next button, a confirm's Cancel under Continue, a nav tab under a closing
 *  sheet). A tap is ignored when it comes within `windowMs` (a double tap’s gap) of the last one, at nearly the same
 *  spot, on a control inserted after that tap, with a different label. Repeating the same control
 *  (a + stepper tapped twice) still works; keyboard clicks (detail 0) are never blocked. */
export function initGhostTapGuard({ windowMs = 280, radius = 32 } = {}) {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  const born = new WeakMap();
  new MutationObserver((records) => {
    const t = performance.now();
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1) born.set(n, t);
  }).observe(document.body, { childList: true, subtree: true });
  const bornAt = (node) => { let t = 0; for (let e = node; e && e !== document.body; e = e.parentElement) { const b = born.get(e); if (b > t) t = b; } return t; };
  const labelOf = (c) => (c.getAttribute('aria-label') || c.textContent || '').replace(/\s+/g, ' ').trim();
  const CONTROL = 'button, a[href], summary, input, select, textarea, label, [role=button], [role=tab]';
  let last = null;
  document.addEventListener('click', (e) => {
    if (e.detail === 0) return;                     // keyboard / programmatic
    const now = performance.now();
    // A dialog's backdrop counts too: a quick double tap on Roll used to close the brand-new result
    // before it was applied (UX bots 2026-12-25).
    const ctl = !e.target || !e.target.closest ? null
      : e.target.closest(CONTROL) || (e.target.classList && e.target.classList.contains('modal-overlay') ? e.target : null);
    if (last && ctl && now - last.t < windowMs && Math.hypot(e.clientX - last.x, e.clientY - last.y) < radius
        && bornAt(ctl) > last.t && labelOf(ctl) !== last.label) {
      e.preventDefault(); e.stopImmediatePropagation();
      return;
    }
    last = { t: now, x: e.clientX, y: e.clientY, label: ctl ? labelOf(ctl) : '' };
  }, true);
}
