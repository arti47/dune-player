/* Planted bugs for `npx play-bots mutate`: each breaks one rule in rules.js as the file is served
   (the file on disk is never changed), and the referee must catch it. A missed mutant is a weak
   check (or one the quick run never reaches); a stale one (its `find` text is gone) needs updating
   after a refactor. Every `find` must occur in its file. */
const M = (id, rule, file, find, replace, modes = ["solo", "p2-gm", "p3-co"]) => ({ id, rule, file, find, replace, modes });

module.exports = [
  // §3.1 skill tests
  M("no-natural-1-crit", "crit-natural-1", "src/roller.js", "(v === 1 || (focus && v <= skillRating))", "((focus && v <= skillRating))"),
  M("focus-crit-below", "crit-focus", "src/roller.js", "focus && v <= skillRating", "focus && v < skillRating"),
  M("pass-needs-more", "difficulty-pass", "src/roller.js", "const basePassed = baseSuccesses >= diff;", "const basePassed = baseSuccesses > diff;"),
  M("momentum-short", "momentum-extra", "src/roller.js", "const momentum = passed ? successes - diff : 0;", "const momentum = passed ? Math.max(0, successes - diff - 1) : 0;"),
  M("complication-missed", "complication", "src/roller.js", "complication: v >= complicationThreshold", "complication: v > complicationThreshold"),
  M("cheap-dice", "buy-dice-cost", "src/roller.js", "c += BUY_COSTS[i] ?? 0;", "c += 1;"),
  // Determination
  M("determination-no-statement", "determination-gate", "src/roller.js", "return !!(character.determination > 0 && s && s.text && !s.challenged);", "return !!(character.determination > 0);"),
  M("auto1-ignored", "determination-auto1", "src/roller.js", "let forced = (cfg.autoOne ? 1 : 0)", "let forced = (0 ? 1 : 0)"),
  M("start-determination-2", "determination-start", "src/combat.js", "let base = DATA.determination.startPerAdventure;", "let base = DATA.determination.startPerAdventure + 1;"),
  // Lifecycle, tasks, Threat
  M("scene-decay-2", "momentum-scene-decay", "src/combat.js", "clampMomentum(pools.momentum - DATA.momentumRules.sceneDecay)", "clampMomentum(pools.momentum - 2 * DATA.momentumRules.sceneDecay)"),
  M("task-scores-1", "extended-task", "src/combat.js", "DATA.extendedTask.basePoints + assetQuality", "DATA.extendedTask.basePoints - 1 + assetQuality"),
  M("threat-1-per-player", "threat-start", "src/gm.js", "const seed = players * DATA.threat.perPlayer;", "const seed = players * (DATA.threat.perPlayer - 1);", ["p2-gm", "p3-gm"]),
  M("big-worm-15", "sandworm-riding", "data.js", "{ size: 'Shai-Hulud',  requirement: 16 }", "{ size: 'Shai-Hulud',  requirement: 15 }"),
  // §3.7 / §3.12 conflict
  M("tie-to-defender", "opposed-test", "src/combat.js", "const hit = st.atkResult.succ >= difficulty;", "const hit = st.atkResult.succ > difficulty;"),
  M("hit-scores-3", "defeat-track", "src/combat.js", "const score = DATA.defeat.pointsPerHitBase + st.quality;", "const score = DATA.defeat.pointsPerHitBase + 1 + st.quality;"),
  M("npc-momentum-to-players", "attack-momentum", "src/combat.js", "if (npc) { savePools({ ...pools, threat: pools.threat + n });", "if (npc) { savePools({ ...pools, momentum: clampMomentum(pools.momentum + n) });"),
  M("minor-takes-2-hits", "defeat-minor-npc", "src/combat.js", "tier === 'minor' ? 1 :", "tier === 'minor' ? 3 :"),
  M("initiative-stays", "turn-passing", "src/combat.js", "currentSide: canKeep ? actor.side : opposingSide(actor.side),", "currentSide: actor.side,"),
  M("same-side-opens", "round-opener", "src/combat.js", "(keepOpener ? last.side : opposingSide(last.side))", "last.side"),
  M("keep-costs-1", "keep-initiative-cost", "src/combat.js", "const cost = DATA.initiative.keepInitiativeCost;", "const cost = 1;"),
  // §3.10 advancement
  M("failure-at-4", "earn-failure", "src/roller.js", "!passed && effDiff() >= fail.minDifficulty", "!passed && effDiff() > fail.minDifficulty"),
  M("focus-costs-extra", "advance-focus", "src/rules.js", "DATA.advancement.calc.focus.perFocusOwned * (character.focuses?.length || 0)", "DATA.advancement.calc.focus.perFocusOwned * (character.focuses?.length || 0) + 1"),
  M("two-advances", "advance-per-adventure", "src/sheet.js", "const gated = adv.advancesPurchasedThisAdventure >= DATA.advancement.maxPerAdventure;", "const gated = adv.advancesPurchasedThisAdventure > DATA.advancement.maxPerAdventure;"),
  // homebrew
  M("chaos-backwards", "homebrew-chaos", "src/journal.js", "clampChaos(chaos + (inControl ? -1 : 1))", "clampChaos(chaos + (inControl ? 1 : -1))", ["solo", "p2-co"]),
];
