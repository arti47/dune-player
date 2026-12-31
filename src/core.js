// core.js — foundational constants, DOM/util helpers, raw d20 functions. No imports.

export const APP_NAME = 'Imperium Player';
export const APP_VERSION = '0.156.0';   // keep equal to service-worker.js CACHE_VERSION (npm test checks)

// ---------- DOM helpers ----------
export const qs = (sel, root = document) => root.querySelector(sel);
export const qsa = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Create an element: el('div', { class: 'card', onclick: fn }, child1, 'text') */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null) continue;
    if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2), v);
    } else if (k === 'class') {
      node.className = v;
    } else if (k === 'dataset') {
      Object.assign(node.dataset, v);
    } else {
      node.setAttribute(k, v);
    }
  }
  for (const child of children.flat()) {
    if (child == null) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

/** Escape a string for safe interpolation into HTML. */
export function esc(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

// ---------- Utils ----------
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** The name to use in a sentence: titles skipped, known short forms kept ("Duke Leto Atreides" →
 *  "Leto", "Dr. Wellington Yueh" → "Yueh"). Used by the story, the roll steps and the hero picker. */
const KNOWN_AS = { 'Dr. Wellington Yueh': 'Yueh', 'Glossu Rabban (the Beast)': 'Rabban', 'Count Hasimir Fenring': 'Fenring' };
/** A place written for "at …" sentences: "the warehouse", "a smugglers' tavern", "Gate Three"
 *  (a numbered name takes no "the"), "this place" when empty.
 *  A leading "in/at/on…" is dropped ("in the ornithopter" → "the ornithopter"). Test 2026-12-31 R12. */
export function placeName(where = '') {
  let t = String(where).trim();
  if (!t) return 'this place';
  t = t.replace(/^(in|inside|at|on|onto|near|outside|by|under|beside|aboard|within|into)\s+/i, '');
  if (/^(the|a|an)\s/i.test(t)) return t.replace(/^(the|a|an)\s/i, (m) => m.toLowerCase());
  // A numbered name ("Gate Three", "Sietch 9", "Pier IV") is a proper name: no "the".
  const words = t.split(',')[0].trim().split(/\s+/);
  if (words.length >= 2 && /^[A-Z]/.test(words[0]) && /^(\d+|[IVX]+|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Eleven|Twelve)$/.test(words[words.length - 1])) return t;
  return `the ${t}`;
}

export function callName(n) {
  const name = String(n || '').trim();
  if (!name) return 'You';
  if (KNOWN_AS[name]) return KNOWN_AS[name];
  const w = name.split(/\s+/);
  return w.find((x) => !/^(Duke|Lady|Lord|Dr\.?|Count|Countess|Baron|Baroness|Sir|Reverend|Mother|Prince|Princess)$/i.test(x)) || w[0];
}

export function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// ---------- Raw dice (no rules knowledge here) ----------
// Test hook (play-bots rules checks): `globalThis.__pbDice` may hold a queue of [sides, value]
// pairs; the next die with those sides takes the queued value. Empty or absent → a real roll.
function queuedDie(n) {
  const q = globalThis.__pbDice;
  if (!Array.isArray(q) || !q.length) return null;
  const i = q.findIndex((d) => Array.isArray(d) && d[0] === n);
  return i < 0 ? null : q.splice(i, 1)[0][1];
}

export function d20() {
  return queuedDie(20) ?? Math.floor(Math.random() * 20) + 1;
}

/** Roll a single die with n faces → 1..n. */
export function dN(n) {
  return queuedDie(n) ?? Math.floor(Math.random() * n) + 1;
}

/** Roll n d20s → array of face values. */
export function rollD20s(n) {
  return Array.from({ length: n }, d20);
}
