// main.js — entry point / boot.

import { qs } from './core.js';
import { Settings } from './settings.js';
import { showActionToast, confirmModal, initGhostTapGuard, showToast } from './ui.js';
import { applyPendingRoll } from './roller.js';
import { applyPendingAttack } from './combat.js';
import { initRouter } from './router.js';
import { initSwipe } from './swipe.js';
import { initSync } from './sync.js';
import { listCharacters } from './store.js';
import { initTapLog } from './taplog.js';

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

/** Resolve + apply the theme (default dark since 2026-10-07; 'system' follows the device). */
export function applyTheme() {
  const pref = Settings.theme();
  const dark = pref === 'dark' || (pref === 'system' && systemDark.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.body.classList.toggle('simple', Settings.simple());   // Simple mode hides intro lines
}
systemDark.addEventListener('change', () => {
  if (Settings.theme() === 'system') applyTheme();
});

function initThemeButton() {
  qs('#theme-btn').addEventListener('click', () => {
    // Quick toggle: flips between light/dark (explicit); Settings screen offers "system".
    const dark = document.documentElement.dataset.theme === 'dark';
    Settings.set('theme', dark ? 'light' : 'dark');
    applyTheme();
  });
}

function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;

  let updateAccepted = false, reloading = false, prompted = false;

  // Reload once the new worker takes control — but only after the user accepted the
  // prompt (so the first-install clients.claim doesn't trigger a surprise reload).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updateAccepted || reloading) return;
    reloading = true;
    location.reload();
  });

  const promptUpdate = (worker) => {
    if (prompted) return;
    prompted = true;
    showActionToast('A new version is available.', 'Reload', (dismiss) => {
      updateAccepted = true;
      dismiss();
      worker.postMessage({ type: 'SKIP_WAITING' });
      // Fallback in case controllerchange never fires (e.g. worker already active).
      setTimeout(() => { if (!reloading) { reloading = true; location.reload(); } }, 2000);
    });
  };

  navigator.serviceWorker.register('service-worker.js').then((reg) => {
    // A worker that finished installing while the page was away is already waiting.
    if (reg.waiting && navigator.serviceWorker.controller) promptUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => {
        // installed + an existing controller = an UPDATE (not the first install).
        if (sw.state === 'installed' && navigator.serviceWorker.controller) promptUpdate(sw);
      });
    });
  }).catch(() => { /* offline/file mode: fine */ });
}

// One-time first-launch onboarding prompt (§13 #4). Only for a genuinely new user
// (no saved characters, tutorial never seen). Either choice marks it seen so it never nags.
function maybeOfferTutorial() {
  if (Settings.tutorial().seen || listCharacters().length) return;
  // Marked seen only once answered: a reload before answering asks again (test 2026-12-31 R20).
  confirmModal('New to this game? A short, hands-on lesson shows how the dice work. You can skip it and start playing.',
    { okLabel: 'Learn to play', cancelLabel: 'Maybe later' })
    .then((yes) => { Settings.setTutorial({ seen: true }); if (yes) location.hash = '#/tutorial'; });
}

initTapLog();
applyTheme();
// A roll left on screen when the page closed is written now, never lost (test 2026-12-31 R2).
const keptRoll = applyPendingRoll();
// …and so is a rolled attack (test 2026-12-31-b Q1).
const keptAttack = applyPendingAttack();
initThemeButton();
initServiceWorker();
initSync();
initSwipe();
initGhostTapGuard();
initRouter();
if (keptRoll) showToast(`Your last roll was kept in the story: ${keptRoll}`);
else if (keptAttack) showToast(`Your last attack was kept in the story: ${keptAttack}`);
maybeOfferTutorial();
