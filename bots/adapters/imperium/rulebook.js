/* Imperium Player rules checks (npx play-bots rules) — written from the Dune: Adventures in the
   Imperium core rulebook (the rules as extracted in CLAUDE.md §3), never from the app's code. Every
   check plays through the real screen; set dice go through the app's one dice hook
   (globalThis.__pbDice in src/core.js, consumed by d20()/dN()). */
const ref = require("./referee");

const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
const diceOf = (r) => String(r.dice || "").split(",").filter(Boolean).map(Number);
const CORE = "Rulebook — Core";
const TESTS = `${CORE}, Skill tests chapter`;   // page numbers: see rules.js note

// ----- getting around (tags only) -----
async function toPlay(u) {
  await u.closeDialogs();
  if (await u.has("scene")) return;
  if (await u.has("back-to-story")) await u.tap("back-to-story");
  else if (!(await u.has("scene-new"))) await u.tap("nav", { where: { route: "table" } });
  await u.wait(200);
}

// Paul Atreides (iconic pregen) in an open scene.
async function hero(u) {
  await u.tap("nav", { where: { route: "prep" } });
  await u.waitFor("prep-tile", null, 2000);
  await u.tap("prep-tile", { where: { tile: "Play an iconic" } });
  await u.waitFor("pregen", null, 2000);
  await u.tap("pregen", { where: { name: "Paul Atreides" } });
  await u.wait(250);
  await toPlay(u);
  if (!(await u.has("scene"))) {
    await u.type("scene-where", "The palace");
    await u.tap("scene-begin");
    await u.waitFor("scene", null, 2000);
  }
}

// The ritual up to the Roll button: skill, drive (first = highest), Difficulty, focus. Returns the
// drive row the screen showed (its TN and rating).
async function ritual(u, { skill = "battle", drive = null, diff = 1, focus = false } = {}) {
  await toPlay(u);
  const verb = await u.read("verb", { skill });
  await u.tap("verb", { where: { skill } });
  await u.waitFor("ritual-drive", null, 2000);
  const drives = await u.all("ritual-drive");
  const d = drive ? drives.find((x) => x.drive === drive) : drives[0];
  await u.tap("ritual-drive", { where: { drive: d.drive } });
  await u.tap("ritual-diff", { where: { value: diff } });
  if (focus) {
    const f = await u.read("ritual-focus");
    if (!f) throw new Error(`no focus to apply on ${skill}`);
    if (f.on !== "yes") await u.tap("ritual-focus");
  }
  return { ...d, skillRating: num(verb && verb.rating) };
}

// One roll through the real Roll button. `dice` (d20 faces, in order) are set just before it.
async function roll(u, opts = {}) {
  const d = await ritual(u, opts);
  const dice = typeof opts.dice === "function" ? opts.dice(num(d.tn), d) : opts.dice;
  if (dice) await u.dice(dice.map((v) => [20, v]));
  await u.tap("ritual-go");
  await u.waitFor("roll-result", null, 2500);
  const r = await u.read("roll-result");
  if (opts.apply) { await u.tap("roll-apply"); await u.wait(200); } else await u.closeDialogs();
  return { ...r, driveRating: d.rating, ritualTn: d.tn, skillRating: d.skillRating };
}

// "More options": the full roll dialog (buy dice, complication range), then Roll.
async function rollOptions(u, { skill = "battle", diff = 1, buy = 0, range = null, dice } = {}) {
  const d = await ritual(u, { skill, diff });
  await u.tap("ritual-more");
  await u.waitFor("roll-go", null, 2000);
  if (await u.has("roll-adv-chip")) await u.tap("roll-adv-chip");
  else { const a = await u.read("roll-adv"); if (a && a.open !== "yes") await u.tap("roll-adv"); }
  for (let k = 0; k < buy; k++) await u.tap("roll-buy", { where: { dir: "up" } });
  if (buy) await u.choose("roll-buy-with", "threat");
  if (range) await u.choose("roll-comp-range", range);
  const list = typeof dice === "function" ? dice(num(d.tn)) : dice;
  if (list) await u.dice(list.map((v) => [20, v]));
  await u.tap("roll-go");
  await u.waitFor("roll-result", null, 2500);
  const r = await u.read("roll-result");
  await u.closeDialogs();
  return r;
}

const pool = async (u, key) => { const p = await u.read("pool", { pool: key }); return p ? num(p.amount) : null; };
const fromRef = (list) => list.map((f) => f.message + (f.detail ? ` (${f.detail})` : ""));
const sameAs = (got, want, what) => (got === want ? [] : [`${what}: the app says ${got}, the rules say ${want}`]);

module.exports = {
  mode: "solo",
  setDice: "(list) => { globalThis.__pbDice = list.map((d) => d.slice()); }",
  setup: hero,

  // ----- dice fairness and odds, through the real Roll button -----
  dice: [
    { id: "d20-faces", rule: "die-success", rolls: 300, roll: (u) => roll(u, { skill: "battle", diff: 1 }),
      value: (r) => diceOf(r), expect: { faces: 20 } },
    // At Difficulty 1 with no focus, a test passes when either d20 is at or under the TN.
    { id: "pass-chance", rule: "difficulty-pass", from: "d20-faces",
      expect: { p: (r) => 1 - Math.pow((20 - Math.min(20, num(r.tn))) / 20, 2), hit: (r) => r.passed === "yes" } },
    // Normal range: a complication on each natural 20.
    { id: "complication-chance", rule: "complication", from: "d20-faces",
      expect: { p: () => 1 - Math.pow(19 / 20, 2), hit: (r) => num(r.complications) > 0 } },
  ],

  // ----- worked examples and edge values, dice set first -----
  cases: [
    { id: "target-number", kind: "example", rule: "target-number", cite: TESTS,
      run: (u) => roll(u, { skill: "understand", dice: [10, 10] }),
      expect: (r) => sameAs(num(r.tn), num(r.skillRating) + num(r.driveRating), "Target number (Skill + Drive)") },
    { id: "two-dice", kind: "edge", rule: "dice-pool", cite: TESTS,
      run: (u) => roll(u, { dice: [10, 10] }), expect: (r) => sameAs(diceOf(r).length, 2, "Dice rolled with nothing bought") },
    { id: "die-on-target", kind: "edge", rule: "die-success", cite: TESTS,
      run: (u) => roll(u, { diff: 1, dice: (tn) => [tn, Math.min(19, tn + 1)] }),
      expect: (r) => sameAs(num(r.successes), 1, `Dice [${r.dice}] vs TN ${r.tn}`).concat(fromRef(ref.roll(r))) },
    { id: "die-one-past", kind: "edge", rule: "die-success", cite: TESTS,
      run: (u) => roll(u, { diff: 1, dice: (tn) => [tn + 1, tn + 1] }),
      expect: (r) => sameAs(num(r.successes), 0, `Dice [${r.dice}] vs TN ${r.tn}`).concat(sameAs(r.passed, "no", "Outcome")) },
    { id: "natural-one", kind: "edge", rule: "crit-natural-1", cite: TESTS,
      run: (u) => roll(u, { diff: 2, dice: (tn) => [1, tn + 1] }),
      expect: (r) => sameAs(num(r.successes), 2, `A natural 1 (dice [${r.dice}])`).concat(sameAs(r.passed, "yes", "Outcome at Difficulty 2")) },
    { id: "natural-twenty", kind: "edge", rule: "complication", cite: TESTS,
      run: (u) => roll(u, { diff: 1, dice: (tn) => [20, Math.min(tn, 5)] }),
      expect: (r) => sameAs(num(r.complications), 1, `A 20 (dice [${r.dice}])`).concat(sameAs(r.passed, "yes", "Outcome")) },
    { id: "focus-on-skill", kind: "edge", rule: "crit-focus", cite: `${TESTS} · focuses: Ch. 3 Characters`,
      run: (u) => roll(u, { skill: "understand", focus: true, diff: 1, dice: (tn, d) => [d.skillRating, tn + 1] }),
      expect: (r) => sameAs(num(r.successes), 2, `With a focus, a die equal to the Skill ${r.rating} (dice [${r.dice}])`) },
    { id: "focus-one-past-skill", kind: "edge", rule: "crit-focus", cite: `${TESTS} · focuses: Ch. 3 Characters`,
      run: (u) => roll(u, { skill: "understand", focus: true, diff: 1, dice: (tn, d) => [d.skillRating + 1, tn + 1] }),
      expect: (r) => sameAs(num(r.successes), 1, `With a focus, a die one over the Skill ${r.rating} (dice [${r.dice}])`) },
    { id: "difficulty-met", kind: "edge", rule: "difficulty-pass", cite: TESTS,
      run: (u) => roll(u, { diff: 2, dice: (tn) => [1, tn + 1] }),
      expect: (r) => sameAs(r.passed, "yes", "2 successes at Difficulty 2").concat(sameAs(num(r.momentum), 0, "Momentum with no extra successes")) },
    { id: "difficulty-one-short", kind: "edge", rule: "difficulty-pass", cite: TESTS,
      run: (u) => roll(u, { diff: 3, dice: (tn) => [1, tn + 1] }),
      expect: (r) => sameAs(r.passed, "no", "2 successes at Difficulty 3") },
    { id: "momentum-extra", kind: "example", rule: "momentum-extra", cite: TESTS,
      run: (u) => roll(u, { diff: 0, dice: [1, 1] }),
      expect: (r) => sameAs(num(r.successes), 4, "Two natural 1s").concat(sameAs(num(r.momentum), 4, "Momentum at Difficulty 0")) },
    { id: "momentum-cap", kind: "edge", rule: "momentum-cap", cite: TESTS,
      async run(u) { await roll(u, { diff: 0, dice: [1, 1], apply: true }); await roll(u, { diff: 0, dice: [1, 1], apply: true }); await toPlay(u); return { momentum: await pool(u, "momentum") }; },
      expect: (r) => sameAs(r.momentum, 6, "Momentum after earning 4 + 4 (the pool holds 6)") },
    { id: "scene-decay", kind: "example", rule: "momentum-scene-decay", cite: `${CORE}, scene and adventure rules`,
      async run(u) {
        await roll(u, { diff: 0, dice: [1, 10], apply: true });
        await toPlay(u);
        const before = await pool(u, "momentum");
        await u.tap("choice", { where: { choice: "end" } });
        await u.tap("end-option", { where: { option: "end-scene" } });
        if (await u.waitFor("in-control", null, 1000)) await u.tap("in-control", { where: { value: "yes" } });
        if (await u.waitFor("thread-mark", null, 500)) await u.tap("review-go");
        await u.tap("confirm-ok");
        await u.waitFor("lifecycle-summary", null, 2000);
        await u.tap("lifecycle-done");
        await toPlay(u);
        return { before, after: await pool(u, "momentum") };
      },
      expect: (r) => sameAs(r.after, Math.max(0, r.before - 1), `Momentum after End scene (was ${r.before})`) },
    { id: "buy-one-die", kind: "example", rule: "buy-dice-cost", rules: ["buy-dice-threat"], cite: `${TESTS} (buying dice)`,
      run: (u) => rollOptions(u, { buy: 1, dice: [10, 10, 10] }),
      expect: (r) => sameAs(diceOf(r).length, 3, "Dice rolled with 1 bought").concat(sameAs(num(r.cost), 1, "Cost of the first die")) },
    { id: "buy-three-dice", kind: "edge", rule: "buy-dice-cost", rules: ["dice-pool"], cite: `${TESTS} (buying dice)`,
      run: (u) => rollOptions(u, { buy: 3, dice: [10, 10, 10, 10, 10] }),
      expect: (r) => sameAs(diceOf(r).length, 5, "Dice rolled with 3 bought (the most: 5 in all)").concat(sameAs(num(r.cost), 6, "Cost of 3 bought dice (1 + 2 + 3)")) },
    { id: "risky-19", kind: "edge", rule: "complication-range", cite: `${TESTS} (complication range)`,
      run: (u) => rollOptions(u, { range: "risky", dice: (tn) => [19, Math.min(tn, 5)] }),
      expect: (r) => sameAs(num(r.complications), 1, `A 19 at Risky (19–20)`) },
    { id: "normal-19", kind: "edge", rule: "complication-range", cite: `${TESTS} (complication range)`,
      run: (u) => rollOptions(u, { dice: (tn) => [19, Math.min(tn, 5)] }),
      expect: (r) => sameAs(num(r.complications), 0, `A 19 at Normal (20 only)`) },
    { id: "sandworm-requirements", kind: "example", rule: "sandworm-riding", cite: `${CORE}, Sandworms (riding requirements)`,
      async run(u) { await u.go("tasks"); await u.waitFor("task-starter", null, 2000); return { reqs: (await u.all("task-starter")).map((s) => num(s.req)).filter((n) => n != null).sort((a, b) => a - b) }; },
      expect: (r) => sameAs(r.reqs.join(" / "), "4 / 8 / 12 / 16", "Sandworm riding requirements") },
    { id: "task-two-points", kind: "example", rule: "extended-task", cite: `${TESTS} (extended tasks)`,
      async run(u) {
        await u.go("tasks"); await u.waitFor("task-starter", null, 2000);
        await u.tap("task-starter", { where: { req: "8" } }); await u.wait(200);
        const t = (await u.all("task"))[0];
        await u.tap("task-record", { where: { id: t.id } }); await u.tap("task-add"); await u.wait(200);
        const after = await u.read("task", { id: t.id });
        return { before: num(t.progress), after: num(after.progress) };
      },
      expect: (r) => sameAs(r.after - r.before, 2, "Points for one passed test with no asset") },
  ],

  // ----- many random characters and rolls through the screen -----
  random: [
    { id: "random-character", rule: "creation-character", count: 30,
      async make(u) {
        await u.tap("nav", { where: { route: "prep" } });
        await u.waitFor("prep-tile", null, 2000);
        await u.tap("prep-tile", { where: { tile: "Random" } });
        await u.waitFor("wizard-finish", null, 3000);
        const count = () => u.eval(() => JSON.parse(localStorage.getItem("imperium.characters") || "[]").length);
        const before = await count();
        await u.tap("wizard-finish");
        for (let i = 0; i < 20 && (await count()) === before; i++) await u.wait(150);
        return u.eval(() => { const id = localStorage.getItem("imperium.currentCharacterId"); return JSON.parse(localStorage.getItem("imperium.characters") || "[]").find((c) => c.id === id) || null; });
      },
      check(c) {
        if (!c) return ["No character was saved"];
        const sk = c.skills || {};
        const top = Object.entries(sk).sort((a, b) => b[1] - a[1]);
        // Primary 6 and secondary 5 before the free points: at least one skill 6+ and another 5+.
        return ref.characterBuild(c, top[0][0], top[1][0]).filter((p) => !/Needs a focus on the primary/.test(p));
      } },
    { id: "random-roll", rule: "die-success", rules: ["crit-natural-1", "complication", "difficulty-pass", "momentum-extra"], count: 40,
      make: (u) => roll(u, { skill: ["battle", "communicate", "discipline", "move", "understand"][Math.floor(Math.random() * 5)], diff: Math.floor(Math.random() * 4) }),
      check: (r) => fromRef(ref.roll(r)).concat(diceOf(r).length === 2 ? [] : [`${diceOf(r).length} dice rolled, the rules say 2`]) },
  ],

  // ----- planted changes to the rules numbers: each must be noticed -----
  data: [
    { file: "data.js", pattern: "base: (\\d+), max: 5" },
    { file: "data.js", pattern: "momentumRules: \\{ cap: (\\d+)" },
    { file: "data.js", pattern: "crit: \\{ naturalOne: (\\d+)" },
    // Lookbehind: the engine plants the change at the first copy of the number inside the match, and
    // occursOn: '20' comes before threshold: 20 on these lines.
    { file: "data.js", pattern: "(?<=id: 'normal',.*threshold: )(\\d+)" },
    { file: "data.js", pattern: "(?<=id: 'risky',.*threshold: )(\\d+)" },
    { file: "data.js", pattern: "size: 'Adult',\\s+requirement: (\\d+)" },
    { file: "data.js", pattern: "skillArray: \\{ primary: (\\d+), secondary: 5" },
    { file: "data.js", pattern: "driveArray: \\[(\\d+), 7" },
  ],
};
