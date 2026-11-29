/* Imperium Player referee — written from the Dune: Adventures in the Imperium 2d20 rules
   (CLAUDE.md §3.1 / §3.17), never from the app's code. Each check works the expected result out
   from the inputs the screen shows, then compares it with what the app worked out.

   Rules used:
   - Skill test: each d20 ≤ target number (Skill + Drive) = 1 success.
   - A natural 1 = 2 successes; with an applicable focus, any die ≤ the Skill rating = 2 successes.
   - A die at or above the complication range (Normal: 20) = a complication.
   - Pass when successes ≥ Difficulty; extra successes become Momentum (0 on a failure).
   - The group Momentum pool caps at 6.
   - End of scene: Momentum −1 (never below 0).
   - Extended task: each passed test scores 2 points (+ an applicable asset's Quality, 0 here).
   - Homebrew solo tool (labelled in the app, not official rules): Chaos −1 when in control,
     +1 when not, kept within 1–9. */
const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
const MOMENTUM_CAP = 6;
const SCENE_DECAY = 1;
const TASK_BASE = 2;
const CHAOS = { min: 1, max: 9 };

function roll(r) {
  const out = [];
  if (!r) return out;
  const dice = String(r.dice || "").split(",").filter(Boolean).map(Number);
  const tn = num(r.tn), rating = num(r.rating), diff = num(r.diff), comp = num(r.comp) || 20;
  const focus = r.focus === "yes";
  for (const d of dice) if (!(d >= 1 && d <= 20)) out.push({ type: "invariant", message: `A d20 showed ${d}` });
  let own = 0, complications = 0;
  for (const d of dice) {
    if (d <= tn) own += (d === 1 || (focus && d <= rating)) ? 2 : 1;
    if (d >= comp) complications++;
  }
  own += num(r.bonus) || 0;
  const assists = String(r.assists || "").split(",").filter(Boolean).map(Number);
  const total = own + (own >= 1 ? assists.reduce((a, b) => a + b, 0) : 0);
  const sac = r.sac === "yes";
  const passed = sac ? true : total >= diff;
  const successes = sac ? diff : total;
  const momentum = passed ? successes - diff : 0;
  if (sac) complications++;
  const said = { successes: num(r.successes), passed: r.passed === "yes", momentum: num(r.momentum), complications: num(r.complications) };
  const at = `dice [${dice.join(", ")}] vs TN ${tn}${focus ? ` (focus ≤ ${rating})` : ""}, Difficulty ${diff}`;
  if (said.successes !== successes) out.push({ type: "rules", message: `Successes: the app says ${said.successes}, the rules say ${successes}`, detail: at });
  if (said.passed !== passed) out.push({ type: "rules", message: `Outcome: the app says ${said.passed ? "success" : "failure"}, the rules say ${passed ? "success" : "failure"}`, detail: at });
  if (said.momentum !== momentum) out.push({ type: "rules", message: `Momentum gained: the app says ${said.momentum}, the rules say ${momentum}`, detail: at });
  if (said.complications !== complications) out.push({ type: "rules", message: `Complications: the app says ${said.complications}, the rules say ${complications}`, detail: at });
  return out;
}

// Momentum after applying a roll that gained `gained` (no dice bought on the bots' rolls).
function momentumAfterRoll(before, gained, after) {
  const want = Math.min(MOMENTUM_CAP, before + gained);
  return after === want ? [] : [{ type: "rules", message: `Momentum pool after a roll: the app shows ${after}, the rules say ${want}`, detail: `${before} + ${gained}, cap ${MOMENTUM_CAP}` }];
}

function sceneEnd({ momentumBefore, momentumAfter, chaosBefore, chaosAfter, inControl }) {
  const out = [];
  const m = Math.max(0, momentumBefore - SCENE_DECAY);
  if (momentumAfter !== m) out.push({ type: "rules", message: `End of scene: Momentum shows ${momentumAfter}, the rules say ${m}`, detail: `was ${momentumBefore}, −${SCENE_DECAY}` });
  if (inControl != null && chaosBefore != null) {
    const c = Math.max(CHAOS.min, Math.min(CHAOS.max, chaosBefore + (inControl ? -1 : 1)));
    if (chaosAfter !== c) out.push({ type: "rules", message: `End of scene: Chaos shows ${chaosAfter}, the solo rule says ${c}`, detail: `was ${chaosBefore}, ${inControl ? "in control" : "not in control"}` });
  }
  return out;
}

function taskProgress(before, after) {
  const want = before + TASK_BASE;
  return after === want ? [] : [{ type: "rules", message: `Extended task: progress shows ${after}, the rules say ${want}`, detail: `${before} + ${TASK_BASE} for one passed test` }];
}

module.exports = { roll, momentumAfterRoll, sceneEnd, taskProgress, MOMENTUM_CAP };
