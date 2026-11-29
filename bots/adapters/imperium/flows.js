/* Imperium Player flows — how a bot does each thing, through data-bot tags only (taps and reads,
   never the app's own code). index.js strings these into sessions. */
const ref = require("./referee");

const wait = (ctx, ms = 120) => ctx.page.waitForTimeout(ms);
const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
// One story for the whole table (on a phone-each run every device has its own ctx.mem; the bots are shared).
const story = (ctx, kind, text, mech) => { const m = ctx.bots[0].mem; (m.story = m.story || []).push({ kind, text, mech }); };
const stat = (ctx, k, n = 1) => { ctx.mem.stats[k] = (ctx.mem.stats[k] || 0) + n; };
const report = async (ctx, bot, list) => { for (const f of list) await ctx.find(f.type, f.message, f.detail, bot); };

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
  if (!(await ctx.need(bot, begin, null, "Begin the scene:"))) return false;
  if (!(await ctx.screen.waitFor("scene", null, 1500))) { await ctx.find("stall", "Begin scene did not open the scene", "", bot); return false; }
  const s = await ctx.screen.read("scene");
  story(ctx, "scene", `Scene ${s.n}: ${s.where}`, fields.map((f) => f && f.value).filter(Boolean).slice(1).join(" · "));
  stat(ctx, "scenes begun");
  return true;
}

const DRIVE_PREF = { fighter: "top", caster: "statement", cautious: "statement", chaos: "any" };

// One skill test: verb → drive → Difficulty → Roll → referee → Apply → pools + story checked.
async function test(ctx, bot, skill, difficulty) {
  if (!(await toPlay(ctx, bot)) || !(await ctx.screen.has("scene"))) return null;
  const momentumBefore = await pool(ctx, "momentum");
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
  const drive = pref === "top" ? drives[0] : pref === "statement" && withStmt.length ? r.pick(withStmt) : r.pick(drives);
  if (!(await ctx.need(bot, "ritual-drive", { where: { drive: drive.drive } }, "Pick a drive:"))) return null;
  if (!(await ctx.need(bot, "ritual-diff", { where: { value: difficulty } }, "Set the Difficulty:"))) return null;
  if ((await ctx.screen.has("ritual-focus")) && r.chance(0.5)) await ctx.screen.tap("ritual-focus");
  if (!(await ctx.need(bot, "ritual-go", null, "Roll:"))) return null;
  if (!(await ctx.screen.waitFor("roll-result", null, 2000))) { await ctx.find("stall", "Pressed Roll but no result appeared", "", bot); return null; }
  const res = await ctx.screen.read("roll-result");
  if (num(res.tn) !== num(drive.tn)) await ctx.find("consistency", `The drive step showed TN ${drive.tn}, the roll used TN ${res.tn}`, `${skill} + ${drive.drive}`, bot);
  if (res.skill !== skill || res.drive !== drive.drive) await ctx.find("consistency", `Chose ${skill} + ${drive.drive}, the roll used ${res.skill} + ${res.drive}`, "", bot);
  if (num(res.diff) !== difficulty) await ctx.find("consistency", `Chose Difficulty ${difficulty}, the roll used ${res.diff}`, "", bot);
  await report(ctx, bot, ref.roll(res));
  if (!(await ctx.need(bot, "roll-apply", null, "Apply the result:"))) return null;
  await wait(ctx, 200);
  await toPlay(ctx, bot);
  const momentumAfter = await pool(ctx, "momentum");
  if (momentumBefore != null && momentumAfter != null) await report(ctx, bot, ref.momentumAfterRoll(momentumBefore, num(res.momentum), momentumAfter));
  const lines = await ctx.screen.all("story-line", { kind: "roll" });
  const last = lines[lines.length - 1];
  if (!last) await ctx.find("invariant", "A roll never reached the story", "", bot);
  else if (last.dice !== res.dice || num(last.successes) !== num(res.successes)) await ctx.find("consistency", "The story's newest roll differs from the roll just applied", `story [${last.dice}] ${last.successes} · roll [${res.dice}] ${res.successes}`, bot);
  const passed = res.passed === "yes";
  stat(ctx, "rolls"); if (passed) stat(ctx, "successes"); if (num(res.complications)) stat(ctx, "complications", num(res.complications));
  story(ctx, "roll", `${bot.mem.name}: ${skill} + ${drive.drive}, Difficulty ${difficulty} — ${passed ? "success" : "failure"}`, `[${res.dice}] TN ${res.tn} · ${res.successes} successes · +${res.momentum} Momentum${num(res.complications) ? ` · ${res.complications} complication(s)` : ""}`);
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
  if (!(chance >= 5 && chance <= 95)) await ctx.find("invariant", `Oracle odds out of range: ${chance}%`, "", bot);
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
    else await report(ctx, bot, ref.taskProgress(before, num(after.progress)));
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
  let inControl = null;
  if (solo) {
    if (!(await ctx.screen.waitFor("in-control", null, 1000))) return ctx.find("stall", "Solo End scene did not ask whether you were in control", "", bot);
    inControl = ctx.rng.chance(0.5);
    await ctx.need(bot, "in-control", { where: { value: inControl ? "yes" : "no" } }, "In control?");
  }
  if (await ctx.screen.waitFor("thread-mark", null, 500)) {
    const marks = await ctx.screen.all("thread-mark", { mark: "none" });
    for (const m of marks) if (ctx.rng.chance(0.3)) await ctx.screen.tap("thread-mark", { where: { thread: m.thread, mark: ctx.rng.pick(["moved", "resolved"]) } });
    await ctx.need(bot, "review-go", null, "Thread review:");
  }
  if (!(await ctx.need(bot, "confirm-ok", null, "Confirm End scene:"))) return;
  if (!(await ctx.screen.waitFor("lifecycle-summary", null, 1500))) return ctx.find("stall", "End scene showed no summary", "", bot);
  await ctx.need(bot, "lifecycle-done", null, "Close the summary:");
  await wait(ctx, 200);
  await toPlay(ctx, bot);
  const momentumAfter = await pool(ctx, "momentum");
  const fresh = await ctx.screen.read("scene-new");
  if (!fresh) await ctx.find("stall", "After End scene there is no Set the scene card", "", bot);
  const chaosAfter = solo && fresh ? num(fresh.chaos) : null;
  await report(ctx, bot, ref.sceneEnd({ momentumBefore, momentumAfter, chaosBefore, chaosAfter, inControl }));
  story(ctx, "end", `Scene ${sc.n} ends${solo ? ` (${inControl ? "in control" : "not in control"}, Chaos ${chaosBefore} → ${chaosAfter})` : ""}`, `Momentum ${momentumBefore} → ${momentumAfter}`);
  stat(ctx, "scenes ended");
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
  if (threat !== 2 * players) await ctx.find("rules", `Starting Threat shows ${threat}, the rules say ${2 * players} (2 per player)`, "", gm);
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

module.exports = { campaignCard, hostCampaign, chooseRole, joinCampaign, claimCharacter, party, bumpPool, gmToScreen, wait, num, pool, toPlay, toPrep, makeCharacter, becomes, beginScene, test, write, ask, longEffort, endScene, gmSeedThreat, gmHook, story, stat };
