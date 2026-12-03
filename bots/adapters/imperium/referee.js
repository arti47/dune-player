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
     +1 when not, kept within 1–9.
   - Buying dice (before the roll): the 1st, 2nd and 3rd extra d20 cost 1, 2 and 3 Momentum
     (so 1 / 3 / 6 in all), or the same amount goes to the GM as Threat. Base 2 dice, max 5.
   - Determination (cap 3) is spent only when the chosen drive has an unchallenged statement:
     1 point = one die counts as a 1 before the roll; 1 point = re-roll any dice after it (the
     dice not chosen keep their faces).
   - Advancement: failing a test at Difficulty 3+ earns 1 point; being defeated in a conflict
     earns 1 (Pain). Costs: skill +1 = 10 + 1 per earlier skill advance (each skill once, cap 8);
     new focus (skill ≥ 6) = focuses owned; new talent = 3 × talents owned; asset Quality +1 =
     3 × current Quality. At most one advance per adventure.
   - Start of an adventure: Determination resets to 1 (+1 with Unquestionable Loyalty), cap 3.
   - Conflict attack (an opposed test): the defender rolls first; their successes + 1 per
     defensive asset = the attacker's Difficulty; a tie goes to the attacker. A hit scores
     2 + the attacking asset's Quality on the target's defeat track; defeated when the track
     reaches its requirement (a Minor NPC: the first hit). Extra successes are Momentum for the
     side that rolled them. On a miss the defender gains the shortfall as Momentum. NPCs have no
     Momentum pool: whatever Momentum an NPC gains goes to Threat.
   - A PC's defeat requirement starts at the defending skill for that conflict type.
   - Turns: after a turn the initiative passes to the other side (Keep the Initiative: it stays,
     2 Momentum, never twice in a row). A new round opens with the side opposite the last actor. */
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
  // Assist dice follow every die rule (checkpoint ruling #2): one at or above the range complicates too.
  for (const d of String(r.assistDice || "").split(",").filter(Boolean).map(Number)) if (d >= comp) complications++;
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

const DET_CAP = 3;
const BUY_COSTS = [1, 2, 3];
const BASE_DICE = 2, MAX_DICE = 5;
const FAIL_EARN_DIFF = 3;
const HIT_BASE = 2;
const KEEP_COST = 2;
const ADV = { skillBase: 10, skillPerPrev: 1, skillCap: 8, focusMinSkill: 6, talentPer: 3, qualityPer: 3, perAdventure: 1 };
const buyCost = (n) => BUY_COSTS.slice(0, n).reduce((a, b) => a + b, 0);
const successesOf = (dice, tn, rating, focus) => dice.reduce((n, d) => n + (d <= tn ? ((d === 1 || (focus && d <= rating)) ? 2 : 1) : 0), 0);
const out1 = (cond, message, detail) => (cond ? [] : [{ type: "rules", message, detail }]);

// The roll's dice pool, Determination use and earned advancement, from the result's readings.
function rollExtras(r, { statement }) {
  const dice = String(r.dice || "").split(",").filter(Boolean).map(Number);
  const bought = num(r.bought) || 0;
  const out = [];
  out.push(...out1(dice.length === Math.min(MAX_DICE, BASE_DICE + bought), `Dice rolled: ${dice.length}, the rules say ${BASE_DICE} + ${bought} bought`, `[${dice.join(", ")}]`));
  out.push(...out1(bought <= MAX_DICE - BASE_DICE, `Bought ${bought} dice, the most is ${MAX_DICE - BASE_DICE}`));
  out.push(...out1(num(r.cost) === buyCost(bought), `Buying ${bought} dice costs ${r.cost}, the rules say ${buyCost(bought)}`));
  if (r.auto1 === "yes") {
    out.push(...out1(statement, "Determination was spent on a drive with no unchallenged statement"));
    out.push(...out1(dice.includes(1), "Spent Determination for an automatic 1, but no die shows a 1", `[${dice.join(", ")}]`));
  }
  if (num(r.rerolls) > 0) out.push(...out1(statement, "Determination re-roll on a drive with no unchallenged statement"));
  const want = r.passed !== "yes" && num(r.diff) >= FAIL_EARN_DIFF ? 1 : 0;
  out.push(...out1(num(r.earn) === want, `Advancement from this roll: the app gives ${r.earn}, the rules say ${want}`, `${r.passed === "yes" ? "success" : "failure"} at Difficulty ${r.diff}`));
  return out;
}

// Determination may be spent only with Determination left and an unchallenged statement on the drive.
function determinationGate({ shownEligible, statement, det }) {
  const want = statement && det > 0;
  return out1(shownEligible === want, `Determination offered: ${shownEligible ? "yes" : "no"}, the rules say ${want ? "yes" : "no"}`, `statement ${statement ? "unchallenged" : "none/challenged"}, Determination ${det}`);
}

// A re-roll changes only the chosen dice.
function rerollKept(before, after, chosen) {
  const out = [];
  for (let i = 0; i < before.length; i++) if (!chosen.includes(i) && before[i] !== after[i]) out.push({ type: "rules", message: `Re-roll changed die ${i + 1}, which was not chosen`, detail: `[${before.join(", ")}] → [${after.join(", ")}]` });
  return out;
}

// Pools after applying a roll: Momentum (cap 6), Threat, Determination.
function poolsAfterRoll(b, a, r) {
  const bought = num(r.bought) || 0, cost = buyCost(bought), withM = r.buyWith === "momentum";
  const gained = num(r.momentum) || 0;
  const m = Math.min(MOMENTUM_CAP, Math.max(0, b.momentum - (withM ? cost : 0)) + gained);
  const t = b.threat + (bought && !withM ? cost : 0);
  const d = Math.max(0, Math.min(DET_CAP, b.determination - (r.auto1 === "yes" ? 1 : 0) - (num(r.rerolls) || 0)));
  const detail = `before M ${b.momentum} T ${b.threat} D ${b.determination}; bought ${bought} (${cost}${bought ? (withM ? " Momentum" : " Threat") : ""}), +${gained} Momentum, auto-1 ${r.auto1}, re-rolls ${r.rerolls || 0}`;
  return [
    ...out1(a.momentum === m, `Momentum after the roll: the app shows ${a.momentum}, the rules say ${m}`, detail),
    ...(a.threat == null ? [] : out1(a.threat === t, `Threat after the roll: the app shows ${a.threat}, the rules say ${t}`, detail)),
    ...(a.determination == null ? [] : out1(a.determination === d, `Determination after the roll: the app shows ${a.determination}, the rules say ${d}`, detail)),
  ];
}

// One attack: defender first, tie to the attacker, hit = 2 + Quality, shortfall to the defender.
function attack({ def, atk, res }) {
  const dd = String(def.dice).split(",").map(Number), ad = String(atk.dice).split(",").map(Number);
  const dSucc = successesOf(dd, num(def.tn), num(def.rating), false);
  const aSucc = successesOf(ad, num(atk.tn), num(atk.rating), atk.focus === "yes");
  const diff = dSucc + (num(def.assets) || 0);
  const hit = aSucc >= diff;
  const at = `defender [${dd.join(", ")}] TN ${def.tn} · attacker [${ad.join(", ")}] TN ${atk.tn}${atk.focus === "yes" ? ` (focus ≤ ${atk.rating})` : ""}`;
  return [
    ...out1(num(def.successes) === dSucc, `Defender successes: the app says ${def.successes}, the rules say ${dSucc}`, at),
    ...out1(num(atk.successes) === aSucc, `Attacker successes: the app says ${atk.successes}, the rules say ${aSucc}`, at),
    ...out1(num(res.diff) === diff, `Attack Difficulty: the app says ${res.diff}, the rules say ${diff} (defender successes + defensive assets)`, at),
    ...out1((res.hit === "yes") === hit, `Attack: the app says ${res.hit === "yes" ? "hit" : "miss"}, the rules say ${hit ? "hit" : "miss"} (a tie goes to the attacker)`, at),
    ...(hit ? out1(num(res.score) === HIT_BASE + (num(res.quality) || 0), `A hit scores ${res.score}, the rules say ${HIT_BASE} + Quality`) : out1(num(res.shortfall) === diff - aSucc, `Shortfall ${res.shortfall}, the rules say ${diff - aSucc}`)),
  ];
}

// Pools after an attack is applied. Momentum gained by an NPC goes to Threat.
function poolsAfterAttack({ before, after, hit, atkSucc, diff, shortfall, atkNpc, defNpc }) {
  let m = before.momentum, t = before.threat;
  const gain = (npc, n) => { if (!n) return; if (npc) t += n; else m = Math.min(MOMENTUM_CAP, m + n); };
  if (hit) gain(atkNpc, atkSucc - diff); else gain(defNpc, shortfall);
  const detail = `${hit ? `hit, ${atkSucc - diff} extra successes for the ${atkNpc ? "NPC" : "PC"} attacker` : `miss, shortfall ${shortfall} to the ${defNpc ? "NPC" : "PC"} defender`}; before M ${before.momentum} T ${before.threat}`;
  return [
    ...out1(after.momentum === m, `Momentum after the attack: the app shows ${after.momentum}, the rules say ${m}`, detail),
    ...out1(after.threat === t, `Threat after the attack: the app shows ${after.threat}, the rules say ${t}`, detail),
  ];
}

function defeatTrack({ before, score, after, req, defeatedShown, tier }) {
  const want = before + score;
  const defeated = tier === "minor" ? true : req >= 1 && want >= req;
  return [
    ...out1(after === want, `Defeat track: the app shows ${after}, the rules say ${before} + ${score} = ${want}`),
    ...out1(defeatedShown === defeated, `Defeated: the app says ${defeatedShown ? "yes" : "no"}, the rules say ${defeated ? "yes" : "no"}`, `${want} / ${req}${tier === "minor" ? " (a Minor NPC falls to one hit)" : ""}`),
  ];
}

function turnPassed({ sideBefore, actorSide, kept, sideAfter }) {
  const want = kept ? actorSide : actorSide === "a" ? "b" : "a";
  return out1(sideAfter === want, `After the turn side ${sideAfter.toUpperCase()} acts, the rules say side ${want.toUpperCase()}`, `${actorSide.toUpperCase()} acted${kept ? " and kept the initiative" : ""} (was ${sideBefore.toUpperCase()})`);
}
function newRound({ lastActorSide, sideAfter }) {
  const want = lastActorSide === "a" ? "b" : "a";
  return out1(sideAfter === want, `The new round opens with side ${sideAfter.toUpperCase()}, the rules say side ${want.toUpperCase()} (opposite the last actor)`);
}
function keepCost({ before, after }) {
  const m = before.momentum >= KEEP_COST ? before.momentum - KEEP_COST : before.momentum;
  const t = before.momentum >= KEEP_COST ? before.threat : before.threat + KEEP_COST;
  return [...out1(after.momentum === m, `Keep the Initiative: Momentum shows ${after.momentum}, the rules say ${m}`), ...out1(after.threat === t, `Keep the Initiative: Threat shows ${after.threat}, the rules say ${t}`)];
}

// What an advance costs, from the character's own numbers on the sheet.
function advanceCost(type, a, target) {
  if (type === "skill") return ADV.skillBase + ADV.skillPerPrev * a.skillAdvances;
  if (type === "focus") return a.focuses;
  if (type === "talent") return ADV.talentPer * a.talents;
  if (type === "assetQuality") return ADV.qualityPer * (a.assets[target] || 0);
  return null;
}
function advancePurchase({ type, target, before, after, shownCost }) {
  const cost = advanceCost(type, before, target);
  const out = [...out1(shownCost === cost, `${type} advance costs ${shownCost}, the rules say ${cost}`)];
  out.push(...out1(after.points === before.points - cost, `Points after buying: ${after.points}, the rules say ${before.points} − ${cost}`));
  out.push(...out1(after.purchased === before.purchased + 1, `Advances this adventure: ${after.purchased}, the rules say ${before.purchased + 1}`));
  if (type === "skill") {
    out.push(...out1(after.skills[target] === Math.min(ADV.skillCap, before.skills[target] + 1), `${target} after the advance: ${after.skills[target]}, the rules say ${before.skills[target] + 1}`));
    out.push(...out1(!before.skillsAdvanced.includes(target), `${target} was advanced a second time (each skill once)`));
    out.push(...out1(before.skills[target] < ADV.skillCap, `${target} advanced past ${ADV.skillCap}`));
  }
  if (type === "focus") out.push(...out1(after.focuses === before.focuses + 1, `Focuses after the advance: ${after.focuses}, the rules say ${before.focuses + 1}`));
  return out;
}
function advanceGate({ purchased, canBuy }) {
  const want = purchased < ADV.perAdventure;
  return out1(canBuy === want, `Buying an advance is ${canBuy ? "open" : "closed"} with ${purchased} bought this adventure, the rules allow ${ADV.perAdventure}`);
}
function startDetermination({ det, talents }) {
  const want = Math.min(DET_CAP, 1 + (talents.includes("Unquestionable Loyalty") ? 1 : 0));
  return out1(det === want, `Determination at the start of the adventure: ${det}, the rules say ${want}`);
}
function defeatRequirement({ req, rating }) {
  return out1(req === rating, `A PC's defeat requirement starts at ${req}, the rules say the defending skill (${rating})`);
}


// ----- House creation (Core House chapter; skill arrays from The Great Game) -----
// Starting domains by type: Nascent 0P/1S · Minor 1P/1S · Major 1P/2S · Great 2P/3S.
// Starting enemies: Nascent 0 · Minor 1 · Major 2 · Great 3. GM starting Threat per player: 0/1/2/3.
// House skills (Great Game): Nascent 6/5/5/4/4 · Minor 7/6/6/5/4 · Major 8/7/6/5/4 · Great 9/8/7/6/5.
const HOUSE = {
  domains: { nascent: [0, 1], minor: [1, 1], major: [1, 2], great: [2, 3] },
  enemies: { nascent: 0, minor: 1, major: 2, great: 3 },
  threat: { nascent: 0, minor: 1, major: 2, great: 3 },
  skills: { nascent: [6, 5, 5, 4, 4], minor: [7, 6, 6, 5, 4], major: [8, 7, 6, 5, 4], great: [9, 8, 7, 6, 5] },
};
function houseBuild(h, greatGame) {
  const out = [];
  const t = h && h.type;
  if (!HOUSE.domains[t]) return [`House type "${t}" is not one of the four`];
  const [p, s] = HOUSE.domains[t];
  const np = h.domains.filter((d) => d.tier === "primary").length, ns = h.domains.filter((d) => d.tier === "secondary").length;
  if (np !== p || ns !== s) out.push(`A ${t} House starts with ${p} primary + ${s} secondary domains, got ${np} + ${ns}`);
  if ((h.enemies || []).length < HOUSE.enemies[t]) out.push(`A ${t} House starts with ${HOUSE.enemies[t]} enemies, got ${(h.enemies || []).length}`);
  if (greatGame) {
    const got = Object.values(h.skills || {}).map(Number).sort((a, b) => b - a).join("/");
    if (got !== HOUSE.skills[t].join("/")) out.push(`A ${t} House's skills should be ${HOUSE.skills[t].join("/")}, got ${got}`);
  }
  return out;
}
const houseStartingThreat = (type, players) => HOUSE.threat[type] * players;

// ----- Character creation (§3.5) -----
// Skills: primary 6, secondary 5, rest 4, then +5 points, none above 8. Four focuses, at least one
// on the primary and one on the secondary skill. Three talents. Drives 8/7/6/5/4, a statement on
// each of the 8/7/6 drives. Three assets, at least one tangible.
function characterBuild(c, primary, secondary) {
  const out = [];
  const sk = c.skills || {};
  const total = Object.values(sk).reduce((a, b) => a + Number(b), 0);
  if (total !== 6 + 5 + 4 * 3 + 5) out.push(`Skills should total 28 (6/5/4/4/4 + 5), got ${total}`);
  if (Object.values(sk).some((v) => v > 8 || v < 4)) out.push(`A skill is outside 4–8: ${JSON.stringify(sk)}`);
  if (sk[primary] < 6 || sk[secondary] < 5) out.push(`Primary ${primary} ${sk[primary]} / secondary ${secondary} ${sk[secondary]} are below their base`);
  const fo = c.focuses || [];
  if (fo.length !== 4) out.push(`Four focuses, got ${fo.length}`);
  if (!fo.some((f) => f.skill === primary) || !fo.some((f) => f.skill === secondary)) out.push("Needs a focus on the primary and on the secondary skill");
  if ((c.talents || []).length !== 3) out.push(`Three talents, got ${(c.talents || []).length}`);
  const dv = Object.values(c.drives || {}).map(Number).sort((a, b) => b - a).join("/");
  if (dv !== "8/7/6/5/4") out.push(`Drives should be 8/7/6/5/4, got ${dv}`);
  for (const [d, v] of Object.entries(c.drives || {})) if (v >= 6 && !(c.driveStatements && c.driveStatements[d] && c.driveStatements[d].text)) out.push(`The ${d} drive (${v}) has no statement`);
  const as = c.assets || [];
  if (as.length !== 3) out.push(`Three assets, got ${as.length}`);
  if (!as.some((a) => a.tangible === true)) out.push("At least one asset must be tangible");
  return out;
}

// Difficulty after traits and opposition (§3.1 / §3.6): a negative trait +1, a positive one −1
// (0–5); in an opposed test the defender's successes + 1 per defensive asset set the Difficulty,
// and a failed active roll gives the defender the shortfall as Momentum.
function rollDifficulty(r) {
  const out = [];
  const opp = String(r.opposed || "").split(",").filter((x) => x !== "").map(Number);
  const base = opp.length ? opp[0] + opp[1] : num(r.setDiff);
  const raw = base + (num(r.traitsNeg) || 0) - (num(r.traitsPos) || 0) + (num(r.talentDiff) || 0);
  const want = Math.max(0, opp.length ? raw : Math.min(5, raw));
  if (num(r.diff) !== want) out.push({ type: "rules", message: `Difficulty: the app says ${r.diff}, the rules say ${want}`, detail: `${opp.length ? `defender ${opp[0]} + ${opp[1]} assets` : `set ${r.setDiff}`}, ${r.traitsNeg || 0} negative / ${r.traitsPos || 0} positive traits` });
  if (opp.length) {
    const sf = r.passed === "yes" ? 0 : num(r.diff) - num(r.successes);
    if (num(r.shortfall) !== sf) out.push({ type: "rules", message: `Opposed: the defender gains ${r.shortfall} Momentum, the rules say ${sf}` });
  }
  return out;
}

module.exports = { rollDifficulty, characterBuild, houseBuild, houseStartingThreat, HOUSE, roll, momentumAfterRoll, sceneEnd, taskProgress, MOMENTUM_CAP, rollExtras, determinationGate, rerollKept, poolsAfterRoll,
  attack, poolsAfterAttack, defeatTrack, turnPassed, newRound, keepCost, advanceCost, advancePurchase, advanceGate, startDetermination, defeatRequirement, buyCost, successesOf };
