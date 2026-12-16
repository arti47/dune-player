/* Imperium Player rules inventory — every rule the Dune: Adventures in the Imperium core rulebook
   defines that this app implements, written from CLAUDE.md §3 (the extracted rulebook), not from the
   referee. status: checked (a referee check reports through ctx.verify with this id) · manual (can't
   be checked automatically — why) · gap (not checked yet — why). The report's Rules coverage matrix
   is measured against this list; keep it in step with §3 when rules are added. */
// Citations: "Rulebook — Core, <chapter>[, p. N]" with the app's §3 section in brackets. Chapter
// numbers known from the owner's pasted text: Ch. 3 Characters (creation, drives, advancement
// pp. 138–139), Ch. 6 Conflict, Ch. 7 Assets, Ch. 9 NPCs. Other chapters are named by topic and
// still need their page numbers from the owner (listed in the rules report as "no page").
const CH = [
  [/§3\.10|earn/, "Ch. 3 Characters (Advancement), pp. 138–139"],
  [/§3\.[2458]\b|§3\.18|T1[0-2]|T40/, "Ch. 3 Characters"],
  [/§3\.(7|12)|T23/, "Ch. 6 Conflict"],
  [/§3\.11/, "Ch. 7 Assets"],
  [/§3\.13|T25/, "Sandworms section"],
  [/§3\.16|T31/, "Gamemaster chapter"],
  [/§3\.17/, "Scenes and adventures section"],
  [/§3\.5|House|T16/, "House chapter"],
  [/§3\.(1|6|9)|T0[4-9]|T13/, "Skill tests chapter"],
];
const OVERRIDE = { "stabilize": "Ch. 6 Conflict", "defeat-recovery": "Ch. 6 Conflict", "attack-momentum": "Ch. 6 Conflict", "creation-house": "House chapter" };
const cite = (id, sec) => (sec === "homebrew" ? "Homebrew (not in the rulebook)"
  : `Rulebook — Core, ${OVERRIDE[id] || (CH.find(([re]) => re.test(sec.split(" / ")[0])) || [, "chapter to confirm"])[1]} [app ${sec}]`);
const R = (id, rule, sec, status, why) => ({ id, rule, cite: cite(id, sec), status, ...(why ? { why } : {}) });
const BOTS_DONT = "The bots don't do this yet";

module.exports = [
  // ----- §3.1 Skill tests -----
  R("target-number", "Target number = Skill + Drive", "§3.1", "checked"),
  R("dice-pool", "Roll 2d20, up to 5 with bought dice", "§3.1", "checked"),
  R("die-success", "Each die at or under the target number is 1 success", "§3.1", "checked"),
  R("crit-natural-1", "A natural 1 is 2 successes", "§3.1", "checked"),
  R("crit-focus", "With an applicable focus, any die at or under the Skill is 2 successes", "§3.1 / §3.4", "checked"),
  R("difficulty-pass", "Successes ≥ Difficulty passes (Difficulty 0–5)", "§3.1 / T04", "checked"),
  R("momentum-extra", "Extra successes become Momentum", "§3.1", "checked"),
  R("complication", "A die at or above the complication range is a complication (Normal: 20)", "§3.1", "checked"),
  R("complication-range", "The GM may widen the range: Risky 19–20 … Treacherous 16–20", "§3.1", "checked"),
  R("succeed-at-cost", "A failed roll may become a bare success (0 Momentum) for 1 complication", "§3.1", "checked"),
  R("complication-buyoff", "Buy off a complication for 2 Threat", "§3.1 / §3.6", "manual", "Done by adjusting the pools by hand; the app has no automated buy-off"),
  R("buy-dice-cost", "Extra dice cost 1 / 2 / 3 Momentum (1, 3, 6 in all), max +3", "§3.1 / T09", "checked"),
  R("buy-dice-threat", "…or the same amount goes to the GM as Threat", "§3.1 / T09", "checked"),
  R("momentum-cap", "The group Momentum pool holds at most 6", "§3.1 / T05", "checked"),
  R("momentum-scene-decay", "End of scene: Momentum −1", "§3.17 / T05", "checked"),
  R("momentum-spends", "Momentum spends: Obtain Information, create a trait or asset, …", "§3.1 / T05", "manual", "Spent by adjusting the pool; the app doesn't name the spend"),
  R("threat-start", "An adventure starts with about 2 Threat per player; with a House, its type sets it (Nascent 0 · Minor 1 · Major 2 · Great 3)", "T06 / T16", "checked"),
  R("threat-spends", "GM Threat spends (+1 Difficulty for 2, NPC dice, …)", "§3.1 / T06", "manual", "GM decisions made by adjusting the pool"),
  // ----- Determination -----
  R("determination-cap", "Determination holds at most 3", "§3.1 / T07", "checked"),
  R("determination-gate", "Determination is spent only with an unchallenged statement on the drive", "§3.1", "checked"),
  R("determination-auto1", "Spend 1: one die counts as a 1 before the roll", "§3.1", "checked"),
  R("determination-reroll", "Spend 1: re-roll any dice after the roll (the others stay)", "§3.1", "checked"),
  R("determination-start", "Start of an adventure: Determination 1 (+ talent bonuses), cap 3", "§3.17", "checked"),
  R("determination-declaration", "Spend 1: a declaration (create, change or remove a trait)", "§3.1", "checked"),
  R("determination-extra-action", "Spend 1: an extra action in a conflict", "§3.1", "checked"),
  R("determination-earn", "Comply with or challenge a drive statement, or write a new statement in play, to earn 1 Determination", "§3.1", "checked"),
  R("statement-recovery", "Recover a challenged statement: new statement, or −1 / +1 drives (kept only at 6+)", "§3.8", "checked"),
  // ----- Traits, assists, opposed and extended tasks -----
  R("trait-difficulty", "A negative trait makes a test harder (+1), a positive one easier (−1)", "§3.1 / §3.6", "checked"),
  R("assist", "Assistants roll 1d20 each; their successes count only if the leader scores 1+", "§3.1", "checked"),
  R("talent-mentat-discipline", "Mentat Discipline: one die counts as a 1 on a test using data", "§3.9 / T13", "checked"),
  R("talent-bold", "Bold (skill): one free single-die re-roll when dice were bought with Threat on that skill", "§3.9 / T13", "checked"),
  R("opposed-test", "Opposed: the defender rolls first, their successes are the Difficulty, a tie goes to the active character", "§3.1", "checked"),
  R("opposed-shortfall", "A failed active roll gives the defender the shortfall as Momentum", "§3.1", "checked"),
  R("extended-task", "Extended task: each passed test scores 2 + an applicable asset's Quality", "§3.1", "checked"),
  R("extended-task-complication", "A complication may reduce the points scored", "§3.1", "checked"),
  R("sandworm-riding", "Sandworm riding requirements 4 / 8 / 12 / 16", "§3.13 / T25", "checked"),
  // ----- §3.7 Conflict and defeat -----
  R("attack-defence-assets", "Each defensive asset in the defender's zone is +1 Difficulty", "§3.7", "checked"),
  R("attack-hit-score", "A hit scores 2 + the attacking asset's Quality on the defeat track", "§3.7 / T23", "checked"),
  R("attack-momentum", "Extra successes on a hit are Momentum; NPC Momentum goes to Threat", "§3.1 / T06", "checked"),
  R("defeat-track", "Defeated when the track reaches its requirement", "§3.7", "checked"),
  R("defeat-minor-npc", "A Minor NPC is defeated by one hit", "§3.7 / §3.13", "gap", "The NPC compendium has no Minor NPCs (all stat blocks are Notable or Major), so no fight can reach this; the check exists in the referee"),
  R("defeat-requirement-pc", "A PC's requirement starts at the defending skill (+ defensive asset Quality)", "§3.7", "checked"),
  R("resist-defeat", "Resist Defeat once per scene: 1 Momentum + attacker Quality, take a complication", "§3.7", "checked"),
  R("lasting-defeat", "Lasting defeat: the attacker spends 2 Momentum after the defeat", "§3.7", "checked"),
  R("stabilize", "An ally stabilises a lasting defeat with a Difficulty 2 test", "§3.7 / §3.8", "checked"),
  R("defeat-recovery", "Recover from defeat: extended task 4 + the defeating asset's Quality", "§3.8", "checked"),
  // ----- §3.12 Turns -----
  R("turn-passing", "After a turn the initiative passes to the other side", "§3.12", "checked"),
  R("keep-initiative-cost", "Keep the Initiative costs 2 Momentum (or 2 Threat)", "§3.12", "checked"),
  R("keep-initiative-twice", "Never keep the initiative twice in a row", "§3.12", "checked"),
  R("round-opener", "A new round opens with the side opposite the last actor (2 to keep it)", "§3.12", "checked"),
  R("subtle-bold-move", "Subtle and bold moves (Difficulty 2)", "§3.12", "manual", "Narrative actions; the app has no control for them"),
  R("architect-mode", "Acting for the House uses House skill + personal drive", "§3.12", "checked"),
  // ----- §3.10 Advancement -----
  R("earn-failure", "Fail a Difficulty 3+ test: 1 advancement point", "§3.10", "checked"),
  R("earn-pain", "Defeated in a conflict: 1 point, once per defeat", "§3.10", "checked"),
  R("earn-awards", "Ambition 1 / 3, Peril (GM spends 4+ Threat at once), Impressing the Group", "§3.10", "manual", "GM and group awards, tapped by hand"),
  R("advance-points", "Points = earned − spent", "§3.10", "checked"),
  R("advance-skill", "Skill +1: 10 + 1 per earlier skill advance; each skill once; cap 8", "§3.10", "checked"),
  R("advance-focus", "New focus (skill 6+): the number of focuses owned", "§3.10", "checked"),
  R("advance-talent", "New talent: 3 × talents owned", "§3.10", "checked"),
  R("advance-asset-quality", "Asset Quality +1: 3 × current Quality", "§3.10", "checked"),
  R("advance-asset-permanent", "Make an asset permanent: 3", "§3.10", "gap", BOTS_DONT),
  R("advance-per-adventure", "At most one advance per adventure", "§3.10", "checked"),
  R("advance-retrain", "Retraining halves the cost (rounded up) by dropping a skill point, focus or talent", "§3.10", "checked"),
  // ----- §3.11 Assets, §3.17 lifecycle -----
  R("asset-cap", "At most 5 permanent assets (Specialist raises it)", "§3.11", "gap", BOTS_DONT),
  R("scene-temp-assets", "End of scene: temporary assets expire", "§3.17", "checked"),
  R("scene-resist-reset", "End of scene: Resist Defeat can be used again", "§3.17", "checked"),
  // ----- §3.5 Creation -----
  R("creation-character", "Character creation: skills 6/5/4/4/4 + 5 (cap 8), 4 focuses, 3 talents, drives 8/7/6/5/4, 3 assets", "§3.5", "checked"),
  R("creation-in-play", "Creation in play: archetype base primary 7 / secondary 6, define options as you go", "§3.5 / T40", "checked"),
  R("creation-house", "House creation: domains, enemies and (Great Game) skills by type", "§3.5", "checked"),
  R("supporting-characters", "Supporting characters: Minor / Notable recipes and costs", "§3.18", "gap", BOTS_DONT),
  // ----- §3.16 GM tables -----
  R("story-hook-table", "Story Hook generator: d20 × 5 columns", "§3.16 / T31", "manual", "A random table; the app's result can't be told from a wrong one by its outcome"),
  // ----- Homebrew (labelled in the app, not official rules) -----
  R("homebrew-chaos", "Homebrew solo tool: Chaos −1 in control, +1 not, within 1–9", "homebrew", "checked"),
  R("homebrew-oracle-odds", "Homebrew oracle odds stay within 5–95%", "homebrew", "checked"),
];
