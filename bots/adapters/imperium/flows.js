/* Imperium Player flows — how a bot does each thing, through data-bot tags only (taps and reads,
   never the app's own code). index.js strings these into sessions. */
const ref = require("./referee");

const wait = (ctx, ms = 120) => ctx.page.waitForTimeout(ms);
const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
// One story for the whole table (on a phone-each run every device has its own ctx.mem; the bots are shared).
const story = (ctx, kind, text, mech) => { const m = ctx.bots[0].mem; (m.story = m.story || []).push({ kind, text, mech }); };
const stat = (ctx, k, n = 1) => { ctx.mem.stats[k] = (ctx.mem.stats[k] || 0) + n; };
const report = async (ctx, bot, list) => { for (const f of list) await ctx.find(f.type, f.message, f.detail, bot); };
// A referee check for inventory rules (rules.js): every id counts as run, findings go on the first.
// An id is listed only when the situation it covers came up (a natural 1 for "crit-natural-1"…).
async function verify(ctx, bot, ids, list) {
  const [first, ...rest] = [...new Set([].concat(ids).filter(Boolean))];
  if (!first) return report(ctx, bot, list);
  await ctx.verify(bot, first, list);
  for (const id of rest) await ctx.verify(bot, id, []);
}
const diceOf = (r) => String(r.dice || "").split(",").filter(Boolean).map(Number);
function rollIds(r) {
  const d = diceOf(r), comp = num(r.comp) || 20;
  return ["die-success", "difficulty-pass", d.includes(1) && "crit-natural-1", r.focus === "yes" && d.some((x) => x !== 1 && x <= num(r.rating)) && "crit-focus",
    d.some((x) => x >= comp) && "complication", r.passed === "yes" && num(r.momentum) > 0 && "momentum-extra", r.sac === "yes" && "succeed-at-cost"];
}
function extrasIds(r) {
  return ["dice-pool", num(r.bought) > 0 && "buy-dice-cost", r.auto1 === "yes" && "determination-auto1", num(r.rerolls) > 0 && "determination-reroll", r.passed !== "yes" && num(r.diff) >= 3 && "earn-failure"];
}

async function pool(ctx, key) { const p = await ctx.screen.read("pool", { pool: key }); return p ? num(p.amount) : null; }

// ----- getting around -----
async function onPlay(ctx) { return (await ctx.screen.has("scene")) || (await ctx.screen.has("scene-new")); }

async function toPlay(ctx, bot) {
  if (await onPlay(ctx)) return true;
  await ctx.screen.closeDialogs(3);
  if (await ctx.screen.has("back-to-story")) await ctx.screen.tap("back-to-story");
  else await ctx.need(bot, "nav", { where: { route: "table" } }, "Back to play:");
  await ctx.screen.waitFor("scene", null, 600) || (await ctx.screen.waitFor("scene-new", null, 1200));
  if (!(await onPlay(ctx)) && (await ctx.screen.has("back-to-story"))) { await ctx.screen.tap("back-to-story"); await wait(ctx, 200); }
  if (!(await onPlay(ctx))) { await ctx.find("stall", "The Play tab did not open the scene screen", "", bot); return false; }
  return true;
}

async function toPrep(ctx, bot) {
  await ctx.screen.closeDialogs(3);
  if (!(await ctx.need(bot, "nav", { where: { route: "prep" } }, "Open Prep:"))) return false;
  return ctx.screen.waitFor("prep-tile", null, 1500);
}

// ----- characters -----
async function makeCharacter(ctx, bot, kind, taken) {
  if (!(await toPrep(ctx, bot))) return null;
  if (kind === "random") {
    if (!(await ctx.need(bot, "prep-tile", { where: { tile: "Random" } }, "Make a character:"))) return null;
    if (!(await ctx.screen.waitFor("wizard-finish", null, 3000))) { await ctx.find("stall", "Random character did not reach the Review step", "", bot); return null; }
    await ctx.need(bot, "wizard-finish", null, "Create the rolled character:");
  } else {
    if (!(await ctx.need(bot, "prep-tile", { where: { tile: "Play an iconic" } }, "Make a character:"))) return null;
    await ctx.screen.waitFor("pregen", null, 1500);
    const pool = (await ctx.screen.all("pregen")).filter((p) => !taken.includes(p.name));
    const pick = ctx.rng.pick(pool);
    if (!pick) { await ctx.find("stall", "No iconic left to pick", "", bot); return null; }
    if (!(await ctx.need(bot, "pregen", { where: { name: pick.name } }, "Pick an iconic:"))) return null;
  }
  await wait(ctx, 250);
  if (!(await toPlay(ctx, bot))) return null;
  const who = await ctx.screen.read("active-character");
  if (!who) { await ctx.find("stall", "No active character after creating one", "", bot); return null; }
  return who.name;
}

// Pass-and-play: hand the device to this bot's character.
async function becomes(ctx, bot) {
  const want = bot.mem.name;
  if (!want) return false;
  const now = await ctx.screen.read("active-character");
  if (now && now.name === want) return true;
  if (!(await toPlay(ctx, bot))) return false;
  if (!(await ctx.need(bot, "open-sheet", null, "Switch character:"))) return false;
  if (!(await ctx.need(bot, "roster", null, "Switch character:"))) return false;
  if (!(await ctx.need(bot, "char-switch", { where: { name: want } }, "Switch character:"))) return false;
  await wait(ctx, 150);
  if (!(await toPlay(ctx, bot))) return false;
  const after = await ctx.screen.read("active-character");
  if (!after || after.name !== want) { await ctx.find("consistency", `Switched to ${want} but the scene shows ${after ? after.name : "nobody"}`, "", bot); return false; }
  return true;
}

// ----- scenes -----
async function beginScene(ctx, bot, { solo }) {
  if (!(await toPlay(ctx, bot))) return false;
  if (await ctx.screen.has("scene")) return true;   // already open
  const r = ctx.rng;
  if (r.chance(0.45)) {
    await ctx.need(bot, "scene-hook", null, "Start from a Story Hook:");
    const h = await ctx.screen.read("scene-hazard");
    if (!h) await ctx.find("stall", "Start from a Story Hook showed no Hazard", "", bot);
  } else {
    for (const [field, kind] of [["scene-where", "where"], ["scene-who", "who"], ["scene-stakes", "stakes"]]) {
      if (r.chance(0.7)) await ctx.need(bot, "spark", { where: { kind } }, "Roll an idea:");
      else await ctx.screen.type(field, r.pick(["The spice silo", "The palace gardens", "A Guild office", "The shield wall"]));
    }
  }
  const fields = await Promise.all(["scene-where", "scene-who", "scene-stakes"].map((f) => ctx.screen.read(f)));
  if (fields.some((f) => !f || !String(f.value || "").trim())) await ctx.find("stall", "A scene field stayed empty after rolling an idea", fields.map((f) => f && f.value).join(" | "), bot);
  const begin = solo && r.chance(0.6) ? "scene-begin-check" : "scene-begin";
  // The opening: the check needs one (it tests the scene you expect); otherwise sometimes.
  if (begin === "scene-begin-check" || r.chance(0.5)) {
    if (r.chance(0.6)) await ctx.need(bot, "scene-join", null, "Join the keywords into an opening:");
    else await ctx.screen.type("scene-opening", r.pick(["Night falls as I arrive.", "The guards eye me warily.", "Dust hangs in the air; someone is watching."]));
  }
  if (!(await ctx.need(bot, begin, null, "Begin the scene:"))) return false;
  // A Story Hook whose stakes match a resolved thread asks first: reopen it, or start a new one.
  await wait(ctx, 150);
  if (await ctx.screen.has("confirm-ok")) {
    const reopen = r.chance(0.5);
    await ctx.need(bot, reopen ? "confirm-ok" : "confirm-cancel", null, reopen ? "Reopen the resolved thread:" : "Start a new thread:");
    stat(ctx, "resolved threads answered");
  }
  if (!(await ctx.screen.waitFor("scene", null, 1500))) { await ctx.find("stall", "Begin scene did not open the scene", "", bot); return false; }
  // Altered check: pick a twist (or write one) and add it to the story.
  if (await ctx.screen.has("altered")) {
    if (r.chance(0.7)) await ctx.need(bot, "altered-idea", null, "Pick a twist:");
    else await ctx.screen.type("altered-text", "The riot has already started.");
    await ctx.need(bot, "altered-add", null, "Add the twist:");
    stat(ctx, "altered twists");
  }
  const s = await ctx.screen.read("scene");
  story(ctx, "scene", `Scene ${s.n}: ${s.where}`, fields.map((f) => f && f.value).filter(Boolean).slice(1).join(" · "));
  stat(ctx, "scenes begun");
  return true;
}

const DRIVE_PREF = { fighter: "top", caster: "statement", cautious: "statement", chaos: "any" };

async function pools3(ctx) { return { momentum: await pool(ctx, "momentum"), threat: await pool(ctx, "threat"), determination: await pool(ctx, "determination") }; }
const ledger = (bot) => (bot.mem.adv = bot.mem.adv || { earned: 0, seen: null });

// A defeated character can't roll (v0.156.0): the bot brings them back from the sheet (Clear defeat,
// as a player does in a later scene), then plays on.
async function backFromDefeat(ctx, bot) {
  if (!(await ctx.need(bot, "open-sheet", null, "Out of the scene — open the sheet:"))) return;
  await ctx.screen.tap("sheet-tab", { where: { tab: "overview" } });
  if (!(await ctx.screen.waitFor("defeat-clear", null, 1200))) { await ctx.find("stall", "Defeated, but the sheet offers no way back", "", bot); return; }
  await ctx.need(bot, "defeat-clear", null, "They are back — Clear defeat:");
  await wait(ctx, 150);
  story(ctx, "fight", `${bot.mem.name} is back on their feet`);
}

// One skill test: verb → drive → Difficulty → Roll (or More options: buy dice, Determination
// auto-1) → referee → maybe a Determination re-roll → Apply → pools + story checked.
async function test(ctx, bot, skill, difficulty, { extras = false } = {}) {
  if (!(await toPlay(ctx, bot)) || !(await ctx.screen.has("scene"))) return null;
  if (await ctx.screen.has("choice-out")) { await backFromDefeat(ctx, bot); if (!(await toPlay(ctx, bot)) || await ctx.screen.has("choice-out")) return null; }
  const before = await pools3(ctx);
  if (!(await ctx.need(bot, "verb", { where: { skill } }, "Take an action:"))) return null;
  if (!(await ctx.screen.waitFor("ritual-drive", null, 1500))) { await ctx.find("stall", "The roll did not reach the drive step", "", bot); return null; }
  const r = ctx.rng;
  if (await ctx.screen.has("ritual-action")) {
    if (r.chance(0.5)) await ctx.screen.tap("spark", { where: { kind: "action" } });
    else await ctx.screen.type("ritual-action", r.pick(["slip past the guards", "read the room", "hold the line", "find the hidden ledger"]));
  }
  const drives = await ctx.screen.all("ritual-drive");
  const pref = DRIVE_PREF[bot.style] || "any";
  const withStmt = drives.filter((d) => d.statement === "yes");
  const noStmt = drives.filter((d) => d.statement !== "yes");
  // With options, sometimes try a drive with no statement: Determination must then be refused.
  const drive = extras && noStmt.length && r.chance(0.3) ? r.pick(noStmt)
    : pref === "top" ? drives[0] : pref === "statement" && withStmt.length ? r.pick(withStmt) : r.pick(drives);
  const statement = drive.statement === "yes";
  if (!(await ctx.need(bot, "ritual-drive", { where: { drive: drive.drive } }, "Pick a drive:"))) return null;
  if (!(await ctx.need(bot, "ritual-diff", { where: { value: difficulty } }, "Set the Difficulty:"))) return null;
  if ((await ctx.screen.has("ritual-focus")) && r.chance(0.5)) await ctx.screen.tap("ritual-focus");
  let used = null;
  if (extras) used = await rollWithOptions(ctx, bot, { before, statement });
  else if (!(await ctx.need(bot, "ritual-go", null, "Roll:"))) return null;
  if (extras && !used) return null;
  if (!(await ctx.screen.waitFor("roll-result", null, 2000))) { await ctx.find("stall", "Pressed Roll but no result appeared", "", bot); return null; }
  let res = await ctx.screen.read("roll-result");
  if (num(res.tn) !== num(drive.tn)) await ctx.find("consistency", `The drive step showed TN ${drive.tn}, the roll used TN ${res.tn}`, `${skill} + ${drive.drive}`, bot);
  if (res.skill !== skill || res.drive !== drive.drive) await ctx.find("consistency", `Chose ${skill} + ${drive.drive}, the roll used ${res.skill} + ${res.drive}`, "", bot);
  if (num(res.diff) !== difficulty) await ctx.find("consistency", `Chose Difficulty ${difficulty}, the roll used ${res.diff}`, "", bot);
  if (used && num(res.bought) !== used.bought) await ctx.find("consistency", `Bought ${used.bought} dice, the roll shows ${res.bought}`, "", bot);
  await verify(ctx, bot, rollIds(res), ref.roll(res));
  await verify(ctx, bot, extrasIds(res), ref.rollExtras(res, { statement }));
  await verify(ctx, bot, "target-number", num(res.tn) === num(res.rating) + num(drive.rating) ? [] : [{ type: "rules", message: `Target number ${res.tn}, the rules say ${res.rating} + ${drive.rating} (Skill + Drive)` }]);
  // A failed roll with Determination to spend: re-roll the dice that missed.
  if (extras && res.passed !== "yes" && res.canReroll === "yes" && r.chance(0.6)) {
    const dice = String(res.dice).split(",").map(Number);
    const chosen = dice.map((d, k) => (d > num(res.tn) ? k : -1)).filter((k) => k >= 0);
    if (chosen.length) {
      for (const k of chosen) await ctx.screen.tap("roll-die", { where: { index: k } });
      if (await ctx.need(bot, "roll-reroll", null, "Re-roll with Determination:")) {
        await wait(ctx, 120);
        const res2 = await ctx.screen.read("roll-result");
        await verify(ctx, bot, "determination-reroll", ref.rerollKept(dice, String(res2.dice).split(",").map(Number), chosen));
        await verify(ctx, bot, rollIds(res2), ref.roll(res2));
        await verify(ctx, bot, extrasIds(res2), ref.rollExtras(res2, { statement }));
        story(ctx, "roll", `${bot.mem.name} spends Determination to re-roll ${chosen.length} ${chosen.length === 1 ? "die" : "dice"}`, `[${res.dice}] → [${res2.dice}]`);
        stat(ctx, "Determination re-rolls");
        res = res2;
      }
    }
  }
  // Still failed: sometimes succeed at a cost (a bare success for one complication).
  if (res.passed !== "yes" && (await ctx.screen.has("roll-sac")) && r.chance(0.25)) {
    await ctx.screen.check("roll-sac", true);
    await wait(ctx, 100);
    res = await ctx.screen.read("roll-result");
    await verify(ctx, bot, rollIds(res), ref.roll(res));
    await verify(ctx, bot, extrasIds(res), ref.rollExtras(res, { statement }));
    stat(ctx, "succeed at a cost");
  }
  if (!(await ctx.need(bot, "roll-apply", null, "Apply the result:"))) return null;
  await wait(ctx, 200);
  await toPlay(ctx, bot);
  const after = await pools3(ctx);
  if (before.momentum != null && after.momentum != null) {
    const capped = before.momentum + (num(res.momentum) || 0) > 6 && "momentum-cap";
    if (before.threat == null || after.threat == null) await verify(ctx, bot, ["momentum-extra", capped], ref.momentumAfterRoll(before.momentum, num(res.momentum), after.momentum));
    else await verify(ctx, bot, ["momentum-extra", capped, num(res.bought) > 0 && (res.buyWith === "threat" ? "buy-dice-threat" : "buy-dice-cost"), (res.auto1 === "yes" || num(res.rerolls) > 0) && "determination-auto1"], ref.poolsAfterRoll(before, after, res));
  }
  // Advancement ledger: the book's earn for this roll (the app's own answer is checked above).
  if (res.passed !== "yes" && num(res.diff) >= 3) ledger(bot).earned += 1;
  const lines = await ctx.screen.all("story-line", { kind: "roll" });
  const last = lines[lines.length - 1];
  if (!last) await ctx.find("invariant", "A roll never reached the story", "", bot);
  else if (last.dice !== res.dice || num(last.successes) !== num(res.successes)) await ctx.find("consistency", "The story's newest roll differs from the roll just applied", `story [${last.dice}] ${last.successes} · roll [${res.dice}] ${res.successes}`, bot);
  const passed = res.passed === "yes";
  stat(ctx, "rolls"); if (passed) stat(ctx, "successes"); if (num(res.complications)) stat(ctx, "complications", num(res.complications));
  story(ctx, "roll", `${bot.mem.name}: ${skill} + ${drive.drive}, Difficulty ${difficulty} — ${passed ? "success" : "failure"}`, `[${res.dice}] TN ${res.tn} · ${res.successes} successes · +${res.momentum} Momentum${num(res.bought) ? ` · bought ${res.bought} (${res.cost} ${res.buyWith})` : ""}${res.auto1 === "yes" ? " · Determination auto-1" : ""}${num(res.complications) ? ` · ${res.complications} complication(s)` : ""}`);
  // The player's own line under the result, and naming a complication as a trait.
  if (await ctx.screen.has("narrate")) {
    if (r.chance(0.4)) { await ctx.screen.type("narrate", passed ? "It works, barely." : "It goes wrong at the worst moment."); await ctx.screen.tap("narrate-add"); await wait(ctx, 150); }
  }
  if (num(res.complications) && (await ctx.screen.has("name-complication")) && r.chance(0.6)) {
    await ctx.screen.tap("name-complication");
    if (await ctx.screen.waitFor("prompt-input", null, 800)) {
      await ctx.screen.tap("spark", { where: { kind: "complication" } });
      const v = await ctx.screen.read("prompt-input");
      if (!v || !String(v.value || "").trim()) await ctx.find("stall", "The complication die left the name empty", "", bot);
      await ctx.need(bot, "prompt-ok", null, "Name the complication:");
      await wait(ctx, 150);
    }
  }
  return { passed, res };
}

// "More options" from the roll steps: buy 1–2 dice (Momentum if the pool covers it, else Threat)
// and maybe spend Determination for an automatic 1, then roll.
async function rollWithOptions(ctx, bot, { before, statement }) {
  const r = ctx.rng;
  if (!(await ctx.need(bot, "ritual-more", null, "More options:"))) return null;
  if (!(await ctx.screen.waitFor("roll-go", null, 1500))) { await ctx.find("stall", "More options opened no roll dialog", "", bot); return null; }
  if (await ctx.screen.has("roll-adv-chip")) await ctx.screen.tap("roll-adv-chip");
  else { const a = await ctx.screen.read("roll-adv"); if (a && a.open !== "yes") await ctx.screen.tap("roll-adv"); }
  if (!(await ctx.screen.waitFor("roll-buy", null, 800))) { await ctx.find("stall", "Advanced options show no way to buy dice", "", bot); return null; }
  const bought = r.weighted([[0, 1], [1, 3], [2, 2]])[0];
  for (let k = 0; k < bought; k++) await ctx.screen.tap("roll-buy", { where: { dir: "up" } });
  let buyWith = "";
  if (bought) {
    buyWith = before.momentum != null && before.momentum >= ref.buyCost(bought) && r.chance(0.6) ? "momentum" : "threat";
    await ctx.screen.choose("roll-buy-with", buyWith);
  }
  const gate = await ctx.screen.read("roll-auto1");
  if (gate) {
    await verify(ctx, bot, "determination-gate", ref.determinationGate({ shownEligible: gate.eligible === "yes", statement, det: before.determination ?? num(gate.det) }));
    if (gate.eligible === "yes" && r.chance(0.5)) await ctx.screen.check("roll-auto1", true);
  }
  if (!(await ctx.need(bot, "roll-go", null, "Roll:"))) return null;
  stat(ctx, "rolls with options");
  return { bought, buyWith };
}

async function write(ctx, bot) {
  if (!(await ctx.need(bot, "choice", { where: { choice: "write" } }, "Write the story:"))) return;
  if (!(await ctx.screen.waitFor("note-text", null, 800))) return ctx.find("stall", "Write opened no text box", "", bot);
  await ctx.screen.tap("spark", { where: { kind: "story" } });
  const t = await ctx.screen.read("note-text");
  await ctx.need(bot, "note-add", null, "Add to the story:");
  await wait(ctx, 150);
  story(ctx, "note", `${bot.mem.name}: ${t ? t.value : ""}`);
}

async function ask(ctx, bot) {
  if (!(await ctx.screen.has("choice", { choice: "ask" }))) return false;
  await ctx.need(bot, "choice", { where: { choice: "ask" } }, "Ask the oracle:");
  if (!(await ctx.screen.waitFor("ask-tier", null, 800))) { await ctx.find("stall", "Ask opened no likelihood buttons", "", bot); return true; }
  const q = ctx.rng.pick(["Is anyone watching?", "Does the guard recognise me?", "Is the door locked?", "Is the message genuine?"]);
  await ctx.screen.type("ask-question", q);
  const tiers = await ctx.screen.all("ask-tier");
  const t = ctx.rng.pick(tiers);
  const chance = num(t.chance);
  await verify(ctx, bot, "homebrew-oracle-odds", chance >= 5 && chance <= 95 ? [] : [{ type: "invariant", message: `Oracle odds out of range: ${chance}%` }]);
  await ctx.need(bot, "ask-tier", { where: { tier: t.tier } }, "Ask the oracle:");
  await wait(ctx, 150);
  const lines = await ctx.screen.all("story-line", { kind: "oracle" });
  if (!lines.length) await ctx.find("invariant", "The oracle's answer never reached the story", "", bot);
  else story(ctx, "oracle", lines[lines.length - 1].text);
  stat(ctx, "oracle questions");
  return true;
}

// A long effort: the passed test scores progress on an extended task.
async function longEffort(ctx, bot, skill, difficulty) {
  const t = await test(ctx, bot, skill, difficulty);
  if (!t || !t.passed) return;
  if (!(await ctx.need(bot, "choice", { where: { choice: "long-effort" } }, "Long effort:"))) return;
  await wait(ctx, 200);
  if (!(await ctx.screen.has("task"))) {
    const starters = await ctx.screen.all("task-starter");
    const reqs = starters.map((x) => num(x.req)).sort((a, b) => a - b);
    await verify(ctx, bot, "sandworm-riding", reqs.join() === "4,8,12,16" ? [] : [{ type: "rules", message: `Sandworm riding requirements ${reqs.join(" / ")}, the rules say 4 / 8 / 12 / 16` }]);
    const s = starters.sort((a, b) => num(a.req) - num(b.req))[0];
    if (!s) { await ctx.find("stall", "No task starters on an empty Tasks screen", "", bot); return; }
    await ctx.need(bot, "task-starter", { where: { req: s.req } }, "Start a task:");
    await wait(ctx, 150);
  }
  const open = (await ctx.screen.all("task")).filter((x) => num(x.progress) < num(x.req));
  const task = open[0];
  if (task) {
    const before = num(task.progress);
    await ctx.need(bot, "task-record", { where: { id: task.id } }, "Record success:");
    await ctx.need(bot, "task-add", null, "Add progress:");
    await wait(ctx, 150);
    const after = await ctx.screen.read("task", { id: task.id });
    if (!after) await ctx.find("stall", "The task vanished after recording progress", "", bot);
    else await verify(ctx, bot, "extended-task", ref.taskProgress(before, num(after.progress)));
    story(ctx, "task", `${task.name}: ${before} → ${after ? after.progress : "?"} / ${task.req}`);
    stat(ctx, "task progress");
  }
  await toPlay(ctx, bot);
}

async function endScene(ctx, bot, { solo }) {
  if (!(await toPlay(ctx, bot)) || !(await ctx.screen.has("scene"))) return;
  const momentumBefore = await pool(ctx, "momentum");
  const sc = await ctx.screen.read("scene");
  const chaosBefore = solo ? num(sc.chaos) : null;
  if (!(await ctx.need(bot, "choice", { where: { choice: "end" } }, "End the scene:"))) return;
  if (!(await ctx.need(bot, "end-option", { where: { option: "end-scene" } }, "End the scene:"))) return;
  if (!(await ctx.screen.waitFor("end-sheet", null, 1000))) return ctx.find("stall", "End scene showed no End sheet", "", bot);
  let inControl = null;
  if (solo) {
    if (!(await ctx.screen.has("in-control"))) return ctx.find("stall", "Solo End scene did not ask whether you were in control", "", bot);
    inControl = ctx.rng.chance(0.5);
    await ctx.need(bot, "in-control", { where: { value: inControl ? "yes" : "no" } }, "In control?");
  }
  const marks = await ctx.screen.all("thread-mark", { mark: "none" });
  for (const m of marks) if (ctx.rng.chance(0.3)) await ctx.screen.tap("thread-mark", { where: { thread: m.thread, mark: ctx.rng.pick(["moved", "resolved"]) } });
  if (!(await ctx.need(bot, "end-go", null, "End the scene:"))) return;
  if (!(await ctx.screen.waitFor("lifecycle-summary", null, 1500))) return ctx.find("stall", "End scene showed no summary", "", bot);
  await ctx.need(bot, "lifecycle-done", null, "Close the summary:");
  await wait(ctx, 200);
  await toPlay(ctx, bot);
  const momentumAfter = await pool(ctx, "momentum");
  const fresh = await ctx.screen.read("scene-new");
  if (!fresh) await ctx.find("stall", "After End scene there is no Set the scene card", "", bot);
  const chaosAfter = solo && fresh ? num(fresh.chaos) : null;
  await verify(ctx, bot, ["momentum-scene-decay", solo && "homebrew-chaos"], ref.sceneEnd({ momentumBefore, momentumAfter, chaosBefore, chaosAfter, inControl }));
  story(ctx, "end", `Scene ${sc.n} ends${solo ? ` (${inControl ? "in control" : "not in control"}, Chaos ${chaosBefore} → ${chaosAfter})` : ""}`, `Momentum ${momentumBefore} → ${momentumAfter}`);
  stat(ctx, "scenes ended");
}

// ----- a fight: an NPC from the compendium joins the scene, then attacks both ways -----
const DEFEND_SKILL = { duel: "battle", skirmish: "battle", warfare: "battle", espionage: "discipline", intrigue: "discipline" };

async function pickFight(ctx, bot) {
  if (!(await toPlay(ctx, bot)) || !(await ctx.screen.has("scene"))) return null;
  if (!(await ctx.need(bot, "cast-add", null, "Someone else is here:"))) return null;
  if (!(await ctx.screen.waitFor("npc-entry", null, 1200))) { await ctx.find("stall", "Adding someone showed no NPC compendium", "", bot); return null; }
  const entries = (await ctx.screen.all("npc-entry")).filter((e) => e.tier === "minor" || e.tier === "notable");
  const n = ctx.rng.pick(entries.length ? entries : await ctx.screen.all("npc-entry"));
  await ctx.screen.tap("npc-entry", { where: { name: n.name } });
  if (!(await ctx.need(bot, "npc-pick", { where: { name: n.name } }, "Add them to the scene:"))) return null;
  await wait(ctx, 150);
  const shown = n.name.replace(/\s*\(.*\)\s*$/, "").trim();   // the cast shows "Spy" for "Spy (Infiltrator)"
  if (!(await ctx.screen.waitFor("cast", { name: shown }, 1200))) { await ctx.find("stall", `${n.name} was added but is not in the scene's cast`, "", bot); return null; }
  await ctx.screen.tap("cast", { where: { name: shown } });
  if (await ctx.screen.waitFor("fight-join", null, 400)) await ctx.need(bot, "fight-join", null, "Fight them:");
  else {
    if (!(await ctx.screen.waitFor("fight-type", null, 1000))) { await ctx.find("stall", `${n.name}'s sheet offers no way to fight them`, "", bot); return null; }
    const t = ctx.rng.pick(await ctx.screen.all("fight-type"));
    await ctx.need(bot, "fight-type", { where: { type: t.type } }, "Pick the kind of conflict:");
  }
  if (!(await ctx.screen.waitFor("fighter", null, 2000))) { await ctx.find("stall", "Starting a fight did not open the conflict", "", bot); return null; }
  const c = await ctx.screen.read("conflict");
  story(ctx, "fight", `${bot.mem.name} fights ${n.name} (${n.tier}) — ${c ? c.type : "?"}`);
  stat(ctx, "fights");
  return { npc: n.name, type: c && c.type };
}

const fighters = (ctx) => ctx.screen.all("fighter");
async function pools2(ctx) { return { momentum: await pool(ctx, "momentum"), threat: await pool(ctx, "threat") }; }

// One attack through the attack dialog; the referee checks the contest, the track and the pools.
async function attackOnce(ctx, bot, attacker, { checkReq } = {}) {
  const before = await pools2(ctx);
  const fsBefore = await fighters(ctx);
  if (!(await ctx.need(bot, "fighter-attack", { where: { id: attacker.id } }, `Attack with ${attacker.name}:`))) return null;
  if (!(await ctx.screen.waitFor("atk-def-roll", null, 1200))) { await ctx.find("stall", "The attack opened no defender roll", "", bot); return null; }
  if (ctx.rng.chance(0.3)) await ctx.screen.tap("atk-assets", { where: { dir: "up" } });   // a shield or cover in the defender's zone
  await ctx.need(bot, "atk-def-roll", null, "The defender rolls first:");
  const def = await ctx.screen.read("atk-def");
  if (!def) { await ctx.find("stall", "Rolling the defender showed no result", "", bot); return null; }
  if (!(await ctx.need(bot, "atk-roll", null, "Roll the attack:"))) return null;
  const atk = await ctx.screen.read("atk-atk");
  const res = await ctx.screen.read("atk-resolve");
  if (!atk || !res) { await ctx.find("stall", "Rolling the attack showed no result", "", bot); return null; }
  await verify(ctx, bot, ["opposed-test", res.hit === "yes" && "attack-hit-score", num(def.assets) > 0 && "attack-defence-assets"], ref.attack({ def, atk, res: { ...res, quality: 0 } }));
  const target = fsBefore.find((f) => f.id === res.target);
  if (checkReq && target && target.npc === "no") await verify(ctx, bot, "defeat-requirement-pc", ref.defeatRequirement({ req: num(target.req), rating: num(def.rating) }));
  if (!(await ctx.need(bot, "atk-apply", null, "Apply the attack:"))) return null;
  await wait(ctx, 200);
  const after = await pools2(ctx);
  const fsAfter = await fighters(ctx);
  const t2 = fsAfter.find((f) => f.id === res.target);
  const hit = res.hit === "yes";
  if (hit && target && t2) await verify(ctx, bot, ["defeat-track", target.tier === "minor" && "defeat-minor-npc"], ref.defeatTrack({ before: num(target.progress), score: num(res.score), after: num(t2.progress), req: num(t2.req), defeatedShown: t2.defeated === "yes", tier: target.tier }));
  if (before.momentum != null && after.momentum != null && before.threat != null && after.threat != null)
    await verify(ctx, bot, [hit && num(atk.successes) > num(res.diff) && "attack-momentum", !hit && num(res.shortfall) > 0 && "opposed-shortfall", (atk.npc === "yes" || def.npc === "yes") && (hit ? num(atk.successes) > num(res.diff) : num(res.shortfall) > 0) && "attack-momentum"], ref.poolsAfterAttack({ before, after, hit, atkSucc: num(atk.successes), diff: num(res.diff), shortfall: num(res.shortfall), atkNpc: atk.npc === "yes", defNpc: def.npc === "yes" }));
  story(ctx, "fight", `${attacker.name} attacks ${target ? target.name : "?"} — ${hit ? `hit for ${res.score}${t2 && t2.defeated === "yes" ? ", defeated" : ""}` : `miss, short by ${res.shortfall}`}`, `defender [${def.dice}] ${def.successes} · attacker [${atk.dice}] ${atk.successes} vs ${res.diff}`);
  stat(ctx, "attacks");
  return { hit, target: t2 };
}

// Take the turn (sometimes keeping the initiative) and check who acts next.
async function takeTurn(ctx, bot, f, { forceKeep = false } = {}) {
  const c = await ctx.screen.read("conflict");
  const keep = c.kept !== "yes" && f.npc === "no" && (forceKeep || ctx.rng.chance(0.2));
  if (keep) bot.mem.kept = true;
  const before = await pools2(ctx);
  if (keep) await ctx.screen.check("fighter-keep", true, { where: { id: f.id } });
  if (!(await ctx.need(bot, "fighter-turn", { where: { id: f.id } }, `End ${f.name}'s turn:`))) return false;
  await wait(ctx, 150);
  const c2 = await ctx.screen.read("conflict");
  if (!c2) return false;
  await verify(ctx, bot, "turn-passing", ref.turnPassed({ sideBefore: c.side, actorSide: f.side, kept: keep, sideAfter: c2.side }));
  if (keep) await verify(ctx, bot, "keep-initiative-cost", ref.keepCost({ before, after: await pools2(ctx) }));
  return true;
}

// A short conflict: up to 3 rounds of each side attacking, then the fight ends.
async function fight(ctx, bot, gm) {
  const started = await pickFight(ctx, bot);
  if (!started) return;
  let lastActorSide = null;
  const first = !bot.mem.fought; bot.mem.fought = true;
  const pc0 = (await fighters(ctx)).find((f) => f.npc === "no" && f.char);
  const downBefore = !!pc0 && pc0.defeated === "yes";   // still out from an earlier fight: no new Pain point
  for (let round = 0; round < 3; round++) {
    for (let turn = 0; turn < 2; turn++) {
      const c = await ctx.screen.read("conflict");
      if (!c) return;
      const fs = await fighters(ctx);
      const side = c.side;
      const actor = fs.find((f) => f.side === side && f.defeated !== "yes" && f.acted !== "yes");
      const foes = fs.filter((f) => f.side !== side && f.defeated !== "yes");
      if (!actor || !foes.length) break;
      const who = actor.npc === "yes" ? (gm || bot) : bot;
      // v0.156.0: an attack is the fighter's action, so applying it passes the turn. Now and then a
      // PC does something else instead (Take turn, sometimes keeping the initiative).
      // Once per game a player keeps the initiative, so its cost is checked in every fight-bearing game.
      const keepNow = actor.npc === "no" && !who.mem.kept;
      if (actor.npc === "no" && (keepNow || ctx.rng.chance(0.15))) { if (await takeTurn(ctx, who, actor, { forceKeep: keepNow })) lastActorSide = actor.side; }
      else {
        const res = await attackOnce(ctx, who, actor, { checkReq: first && round === 0 && actor.npc === "yes" });
        const c2 = await ctx.screen.read("conflict");
        if (res && c2) { await verify(ctx, who, "turn-passing", ref.turnPassed({ sideBefore: c.side, actorSide: actor.side, kept: false, sideAfter: c2.side })); lastActorSide = actor.side; }
      }
      const fs2 = await fighters(ctx);
      if (!fs2.some((f) => f.side === "a" && f.defeated !== "yes") || !fs2.some((f) => f.side === "b" && f.defeated !== "yes")) { round = 9; break; }
    }
    if (round > 8) break;
    if (lastActorSide && (await ctx.screen.has("conflict-next"))) {
      await ctx.need(bot, "conflict-next", null, "Next round:");
      await wait(ctx, 120);
      const c3 = await ctx.screen.read("conflict");
      if (c3) await verify(ctx, bot, "round-opener", ref.newRound({ lastActorSide, sideAfter: c3.side }));
    }
  }
  const pc = (await fighters(ctx)).find((f) => f.npc === "no" && f.char);
  const pcDown = pc && pc.defeated === "yes" && !downBefore;
  await ctx.need(bot, "conflict-more", null, "Conflict options:");
  await ctx.need(bot, "conflict-end", null, "End the conflict:");
  await ctx.need(bot, "confirm-ok", null, "End the conflict:");
  await wait(ctx, 150);
  story(ctx, "fight", `The fight ends${pcDown ? ` — ${bot.mem.name} is defeated` : ""}`);
  if (pcDown) await takePain(ctx, bot);
  await toPlay(ctx, bot);
}

// Defeated in a conflict: the Pain point, once, from the character sheet.
async function takePain(ctx, bot) {
  if (!(await toPlay(ctx, bot))) return;
  if (!(await ctx.need(bot, "open-sheet", null, "Open the sheet:"))) return;
  await ctx.screen.tap("sheet-tab", { where: { tab: "overview" } });
  if (!(await ctx.screen.waitFor("pain", null, 1000))) { await ctx.find("stall", "Defeated in a conflict, but the sheet offers no Pain advancement point", "", bot); return; }
  await ctx.need(bot, "pain", null, "Take the Pain point:");
  await wait(ctx, 150);
  ledger(bot).earned += 1;
  await verify(ctx, bot, "earn-pain", (await ctx.screen.has("pain")) ? [{ type: "rules", message: "The Pain point can be taken a second time for the same defeat" }] : []);
  stat(ctx, "Pain points");
}

// ----- the end of an adventure, then each character buys an advance -----
async function endAdventure(ctx, bot) {
  if (!(await toPlay(ctx, bot))) return false;
  if (!(await ctx.need(bot, "choice", { where: { choice: "end" } }, "End or begin:"))) return false;
  if (!(await ctx.need(bot, "end-option", { where: { option: "end-adventure" } }, "End the adventure:"))) return false;
  if (!(await ctx.screen.waitFor("end-sheet", null, 1000))) { await ctx.find("stall", "End adventure showed no End sheet", "", bot); return false; }
  if (await ctx.screen.has("in-control")) await ctx.need(bot, "in-control", { where: { value: ctx.rng.chance(0.5) ? "yes" : "no" } }, "In control?");
  if (!(await ctx.need(bot, "end-go", null, "End the adventure:"))) return false;
  if (!(await ctx.screen.waitFor("lifecycle-summary", null, 1500))) { await ctx.find("stall", "End adventure showed no summary", "", bot); return false; }
  await ctx.need(bot, "lifecycle-done", null, "Close the summary:");
  await wait(ctx, 150);
  story(ctx, "end", "The adventure ends");
  stat(ctx, "adventures ended");
  return true;
}

const advReading = (a) => ({ points: num(a.points), purchased: num(a.purchased), focuses: num(a.focuses), talents: num(a.talents), skillAdvances: num(a.skillAdvances),
  skillsAdvanced: String(a.skillsAdvanced || "").split(",").filter(Boolean), skills: Object.fromEntries(String(a.skills).split(",").map((x) => { const [k, v] = x.split(":"); return [k, Number(v)]; })),
  assets: String(a.assets || "").split(",").filter((x) => x !== "").map(Number) });

async function advance(ctx, bot) {
  if (!(await becomes(ctx, bot))) return;
  if (!(await ctx.need(bot, "open-sheet", null, "Open the sheet:"))) return;
  // Determination after End adventure, and the talents that change it.
  await ctx.screen.tap("sheet-tab", { where: { tab: "stats" } });
  await wait(ctx, 100);
  const talents = (await ctx.screen.all("talent")).map((t) => t.name);
  const det = await pool(ctx, "determination");
  if (det != null) await verify(ctx, bot, "determination-start", ref.startDetermination({ det, talents }));
  await ctx.screen.tap("sheet-tab", { where: { tab: "advance" } });
  if (!(await ctx.screen.waitFor("adv", null, 1000))) { await ctx.find("stall", "The Advancement section did not open", "", bot); return; }
  let a = advReading(await ctx.screen.read("adv"));
  const L = ledger(bot);
  await verify(ctx, bot, "advance-points", a.points === L.earned - (L.spent || 0) ? [] : [{ type: "rules", message: `Advancement points show ${a.points}, the rules say ${L.earned - (L.spent || 0)}`, detail: `earned ${L.earned} (Failure at Difficulty 3+, Pain, awards), spent ${L.spent || 0}` }]);
  // Pick the cheapest advance the book allows; a GM award (major Ambition, 3) if short.
  const options = () => {
    const out = [];
    const focusSkill = Object.keys(a.skills).find((k) => a.skills[k] >= 6);
    if (focusSkill) out.push({ type: "focus", target: focusSkill, cost: ref.advanceCost("focus", a) });
    a.assets.forEach((q, i) => out.push({ type: "assetQuality", target: i, cost: ref.advanceCost("assetQuality", a, i) }));
    const sk = Object.keys(a.skills).find((k) => a.skills[k] < 8 && !a.skillsAdvanced.includes(k));
    if (sk) out.push({ type: "skill", target: sk, cost: ref.advanceCost("skill", a) });
    return out.sort((x, y) => x.cost - y.cost);
  };
  let pick = options().find((o) => o.cost <= a.points && o.cost > 0) || null;
  for (let k = 0; !pick && k < 3; k++) {
    await ctx.need(bot, "adv-earn", { where: { trigger: "Ambition", points: 3 } }, "A GM award for the ambition:");
    await wait(ctx, 100);
    L.earned += 3;
    a = advReading(await ctx.screen.read("adv"));
    pick = options().find((o) => o.cost <= a.points && o.cost > 0) || null;
  }
  if (!pick) return;
  const open = await ctx.screen.read("adv-open");
  await verify(ctx, bot, "advance-per-adventure", ref.advanceGate({ purchased: a.purchased, canBuy: !!open && !open.disabled }));
  if (!open || open.disabled) return;
  await ctx.need(bot, "adv-open", null, "Purchase an advance:");
  await ctx.screen.choose("adv-type", pick.type);
  await ctx.screen.choose("adv-target", String(pick.target));
  if (pick.type === "focus") {
    const p = await ctx.screen.read("adv-param");
    const opt = p && (p.options || []).find((o) => o.value);
    if (!opt) { await ctx.find("stall", `No focus left to learn on ${pick.target}`, "", bot); await ctx.screen.closeDialogs(2); return; }
    await ctx.screen.choose("adv-param", opt.value);
  }
  const cost = await ctx.screen.read("adv-cost");
  if (!(await ctx.need(bot, "adv-buy", null, "Buy the advance:"))) { await ctx.screen.closeDialogs(2); return; }
  await wait(ctx, 150);
  const b = advReading(await ctx.screen.read("adv"));
  await verify(ctx, bot, { skill: "advance-skill", focus: "advance-focus", assetQuality: "advance-asset-quality" }[pick.type], ref.advancePurchase({ type: pick.type, target: pick.target, before: a, after: b, shownCost: num(cost.cost) }));
  L.spent = (L.spent || 0) + ref.advanceCost(pick.type, a, pick.target);
  const open2 = await ctx.screen.read("adv-open");
  await verify(ctx, bot, "advance-per-adventure", ref.advanceGate({ purchased: b.purchased, canBuy: !!open2 && !open2.disabled }));
  story(ctx, "advance", `${bot.mem.name} buys an advance: ${pick.type}${pick.type === "assetQuality" ? "" : ` (${pick.target})`} for ${cost.cost}`);
  stat(ctx, "advances");
  await toPlay(ctx, bot);
}

// ----- the GM bot -----
async function gmScreen(ctx, gm) {
  if (!(await toPrep(ctx, gm))) return false;
  if (!(await ctx.need(gm, "prep-tile", { where: { tile: "GM screen" } }, "Open the GM screen:"))) return false;
  return ctx.screen.waitFor("hook-roll", null, 1500);
}

async function gmSeedThreat(ctx, gm, players) {
  if (!(await gmScreen(ctx, gm))) return;
  const b = await ctx.screen.read("gm-seed-threat");
  if (!b) return ctx.find("stall", "No Start adventure Threat button on the GM screen", "", gm);
  if (num(b.players) !== players) await ctx.find("consistency", `The GM screen counts ${b.players} players, the table seats ${players}`, "", gm);
  await ctx.need(gm, "gm-seed-threat", null, "Seed Threat:");
  await ctx.need(gm, "confirm-ok", null, "Seed Threat:");
  await wait(ctx, 150);
  const threat = await pool(ctx, "threat");
  // Core: about 2 Threat per player at the start of an adventure.
  await verify(ctx, gm, "threat-start", threat === 2 * players ? [] : [{ type: "rules", message: `Starting Threat shows ${threat}, the rules say ${2 * players} (2 per player)` }]);
  story(ctx, "gm", `The GM starts the adventure with ${threat} Threat`);
}

async function gmHook(ctx, gm) {
  if (!(await gmScreen(ctx, gm))) return;
  await ctx.need(gm, "hook-roll", null, "Roll a hook:");
  await wait(ctx, 100);
  stat(ctx, "story hooks");
  await toPlay(ctx, gm);
}

// ----- a phone each: the campaign, the party, the shared pools -----
async function campaignCard(ctx, bot) {
  if (!(await toPrep(ctx, bot))) return false;
  if (!(await ctx.need(bot, "prep-tile", { where: { tile: "Settings" } }, "Open Settings:"))) return false;
  await ctx.screen.waitFor("fold", { key: "campaign" }, 1500);
  if (!(await ctx.screen.has("camp-create")) && !(await ctx.screen.has("camp-code"))) await ctx.need(bot, "fold", { where: { key: "campaign" } }, "Open Campaign & party:");
  return (await ctx.screen.waitFor("camp-create", null, 1200)) || ctx.screen.waitFor("camp-code", null, 800);
}

async function hostCampaign(ctx, bot, { gm }) {
  if (!(await campaignCard(ctx, bot))) return null;
  if (!(await ctx.need(bot, "camp-create", null, "Create a campaign:"))) return null;
  await ctx.screen.type("prompt-input", "The Spice Must Flow");
  await ctx.need(bot, "prompt-ok", null, "Name the campaign:");
  if (!(await ctx.screen.waitFor("camp-code", null, 2000))) { await ctx.find("stall", "Creating a campaign showed no join code", "", bot); return null; }
  const code = (await ctx.screen.read("camp-code")).code;
  if (!/^[a-z]+-[a-z]+-[a-z]+$/.test(code || "")) await ctx.find("invariant", `The join code "${code}" is not three words`, "", bot);
  if (gm) await chooseRole(ctx, bot, "gm");
  story(ctx, "party", `${bot.name} opens the campaign — join code ${code}`);
  return code;
}

async function chooseRole(ctx, bot, role) {
  const r = await ctx.screen.choose("camp-role", role);
  if (!r.ok) await ctx.find("stall", `Could not set the role to ${role} (${r.why})`, "", bot);
  await wait(ctx, 200);
  await ctx.screen.waitFor("camp-role", null, 1000);
}

async function joinCampaign(ctx, bot, code) {
  if (!(await campaignCard(ctx, bot))) return false;
  if (!(await ctx.need(bot, "camp-join", null, "Join by code:"))) return false;
  await ctx.screen.type("prompt-input", code);
  await ctx.need(bot, "prompt-ok", null, "Enter the join code:");
  if (!(await ctx.screen.waitFor("camp-code", null, 6000))) { await ctx.find("sync", `Joining with the code ${code} never showed the campaign`, (await ctx.screen.toasts()).map((t) => t.text).join(" · "), bot); return false; }
  story(ctx, "party", `${bot.name} joins with the code`);
  return true;
}

// Pick this bot's character in the campaign (the party list shows it on every phone).
async function claimCharacter(ctx, bot) {
  const sel = await ctx.screen.read("camp-char");
  const opt = sel && (sel.options || []).find((o) => o.text === bot.mem.name);
  if (!opt) { await ctx.find("stall", `${bot.mem.name} is not offered as "Your character"`, "", bot); return; }
  await ctx.screen.choose("camp-char", opt.value);
  await wait(ctx, 200);
}

async function party(ctx) {
  return (await ctx.screen.all("party-row")).map((r) => `${r.name}|${r.role}|${r.character}`).sort();
}

// Bump a shared pool through its chip's sheet (−/+), then close the sheet.
async function bumpPool(ctx, bot, key, dir) {
  if (!(await ctx.need(bot, "pool", { where: { pool: key } }, `Adjust ${key}:`))) return false;
  if (!(await ctx.need(bot, "pool-step", { where: { pool: key, dir } }, `Adjust ${key}:`))) return false;
  await ctx.need(bot, "pool-done", null, `Close the ${key} sheet:`);
  await wait(ctx, 120);
  return true;
}

async function gmToScreen(ctx, gm) {
  if (await ctx.screen.has("hook-roll")) return true;
  if (!(await toPrep(ctx, gm))) return false;
  if (!(await ctx.need(gm, "prep-tile", { where: { tile: "GM screen" } }, "Open the GM screen:"))) return false;
  return ctx.screen.waitFor("hook-roll", null, 1500);
}

module.exports = { verify, rollIds, extrasIds, pools3, ledger, advReading, attackOnce, takeTurn, takePain, fight, endAdventure, advance, campaignCard, hostCampaign, chooseRole, joinCampaign, claimCharacter, party, bumpPool, gmToScreen, wait, num, pool, toPlay, toPrep, makeCharacter, becomes, beginScene, test, write, ask, longEffort, endScene, gmSeedThreat, gmHook, story, stat };
