/* Imperium Player adapter for play-bots — the Dune: Adventures in the Imperium play aid.
   Modes: solo (Solo play on: scene check, oracle, Chaos), pass-and-play groups with a GM bot
   (p2-gm, p3-gm: GM screen, starting Threat, story hooks, sets each test's Difficulty) and GM-less
   (p2-co, p3-co: the homebrew oracle stands in). One device; the bots switch characters on the
   sheet. Cloud sync stays off through the app's own "This device only" setting.
   A phone each (p2-gm-tabs, p3-co-tabs): every seat has its own tab; cloud sync is on and runs
   against fakefire, play-bots' stand-in Firebase (this app's database.rules.json enforced). The GM
   opens a campaign, players join by code and claim their characters, then pools are played on each
   phone and compared after the network goes quiet.
   Referee: referee.js, from the rulebook. Flows: flows.js, data-bot tags only. */
const F = require("./flows");
const RULES = require("./rules");

const MODES = ["solo", "p2-gm", "p3-gm", "p2-co", "p3-co", "p2-gm-tabs", "p3-co-tabs", "walkthrough"];   // append new modes at the end (seeds)
const WALK = (m) => m === "walkthrough";   // the scripted solo walkthrough (walk-chapters.js); not in the quick set
const SKILLS = ["battle", "communicate", "discipline", "move", "understand"];
const players = (m) => (m === "solo" || WALK(m) ? 1 : Number(m[1]));
const tabs = (m) => m.endsWith("-tabs");
const hasGM = (m) => !WALK(m) && m.replace(/-tabs$/, "").endsWith("-gm");
const soloTools = (m) => !hasGM(m);   // solo + GM-less tables use the homebrew oracle and Chaos

// Play-style intents → what that means in this game.
const INTENT_SKILL = { attack: "battle", cast: "understand", try: null, move: "move", rest: "discipline", inspire: "communicate", npc: "communicate", travel: "move" };

module.exports = {
  name: "Imperium Player",
  appRoot: ".",
  entry: "/index.html",
  viewport: { width: 390, height: 844 },
  blockRoutes: ["**/firebasejs/**"],   // belt and braces: "This device only" already keeps Firebase unloaded
  modes: MODES,
  quickModes: MODES.filter((m) => !WALK(m)),
  quick: { sessions: 1, scenes: 2, beats: 6 },
  full: { sessions: 3, scenes: 3, beats: 10 },
  modeLabel: (m) => ({ solo: "Solo (Solo play tools)", "p2-gm": "2 players + GM", "p3-gm": "3 players + GM", "p2-co": "2 players, GM-less", "p3-co": "3 players, GM-less",
    "p2-gm-tabs": "2 players + GM · a phone each", "p3-co-tabs": "3 players, GM-less · a phone each", walkthrough: "Solo walkthrough (every function, screenshots)" }[m] || m),
  // A phone each: device = seat order (the GM's phone first).
  seats: (m) => {
    const list = [...(hasGM(m) ? [{ role: "gm", seat: 0 }] : []), ...Array.from({ length: players(m) }, (_, i) => ({ role: "player", seat: i + 1 }))];
    return tabs(m) ? list.map((x, i) => ({ ...x, device: i })) : list;
  },
  network: (m) => (tabs(m) ? {
    devices: [...(hasGM(m) ? ["GM's phone"] : []), ...Array.from({ length: players(m) }, (_, i) => `P${i + 1}'s phone`)],
    rulesFile: "database.rules.json", sdk: "**/firebasejs/**",
    // Join codes are read before a player is a member (join by code), so reading is meant to be open.
    // The probe skips both read and write here; writes (owner only) are checked by npm test.
    public: ["^/joinCodes"],
  } : null),

  initScript(m) {
    // The walkthrough starts as a brand-new install (first-launch prompt included), cloud sync off.
    if (WALK(m)) return `(() => { try { if (localStorage.getItem("bots.init")) return; localStorage.setItem("bots.init", "1");
      localStorage.setItem("imperium.settings", ${JSON.stringify(JSON.stringify({ localOnly: true, haptics: false }))}); } catch (_) {} })();`;
    const settings = { localOnly: !tabs(m), tutorial: { seen: true, completedLessons: [], pregenId: null }, haptics: false, level: "player",
      journal: soloTools(m), gmScreen: hasGM(m) };
    return `(() => { try { if (localStorage.getItem("bots.init")) return; localStorage.setItem("bots.init", "1");
      localStorage.setItem("imperium.settings", JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("imperium.settings") || "{}"), ${JSON.stringify(settings)}))); } catch (_) {} })();`;
  },

  // Dialogs close by tapping their backdrop; toasts are .toast.
  screenMap: { "dialog-close": { css: ".modal-overlay" }, toast: { css: ".toast" } },

  rules: RULES,        // the rules inventory the report's coverage matrix is measured against
  mutants: require("./mutants"),
  rulebook: require("./rulebook"),   // rules checks (npx play-bots rules): dice odds, rulebook examples, edge values, random states, planted numbers
  ui: require("./ui-screens"),   // UI checks (npx play-bots ui): approved pictures, odd screens, longer text, consistency
  ux: require("./ux"),
  understand: require("./understand"),   // understanding checks (npx play-bots understand): does a beginner know what to do?
  // Free exploration (npx play-bots explore). Battle needs a fight set up first (the UX "fight" task
  // and the scripted modes reach it), so a random walk isn't expected to land there.
  explore: { screens: ["Play", "Prep", "Character", "Rules library", "Learn to play"] },
  styleHints: { fighter: { skills: ["battle", "move"] }, caster: { skills: ["understand", "communicate"] }, cautious: { skills: ["discipline", "understand"] }, chaos: { skills: SKILLS } },

  async setup(ctx) {
    if (WALK(ctx.mode)) return;
    if (tabs(ctx.mode)) return setupTabs(ctx);
    const taken = [];
    for (const p of ctx.bots.filter((b) => b.role === "player")) {
      // Mixed by seat: seat 1 rolls a random build through the wizard, the others pick iconics.
      const name = await ctx.act(p, p.seat === 1 ? "rolls a random character" : "picks an iconic", () => F.makeCharacter(ctx, p, p.seat === 1 ? "random" : "iconic", taken));
      p.mem.name = name; if (name) taken.push(name);
      F.story(ctx, "character", `${p.name} (${p.style}) plays ${name || "nobody"}`);
    }
  },

  async playSession(ctx, si) {
    if (WALK(ctx.mode)) return si === 0 ? walkthrough(ctx) : undefined;
    if (tabs(ctx.mode)) return sessionTabs(ctx, si);
    const m = ctx.mode;
    const ps = ctx.bots.filter((b) => b.role === "player" && b.mem.name);
    const gm = ctx.bots.find((b) => b.role === "gm");
    if (!ps.length) return ctx.find("stall", "No characters to play");
    const solo = soloTools(m);
    if (gm && si === 0) await ctx.act(gm, "seeds starting Threat", () => F.gmSeedThreat(ctx, gm, ps.length));
    let adventureOver = false;
    for (let sc = 0; sc < ctx.opts.scenes; sc++) {
      let fought = false;
      const framer = gm || ps[sc % ps.length];
      if (gm) await ctx.act(gm, "rolls a story hook", () => F.gmHook(ctx, gm));
      else await ctx.act(framer, "hands over the device", () => F.becomes(ctx, framer));
      await ctx.act(framer, "sets the scene", () => F.beginScene(ctx, framer, { solo }));
      for (let k = 0; k < ctx.opts.beats; k++) {
        const p = ps[k % ps.length];
        await ctx.act(p, "takes the device", () => F.becomes(ctx, p));
        const avail = ["attack", "cast", "try", "move", "rest", "inspire", "note", "quest", ...(solo ? ["ask"] : [])];
        // Once per game each player makes a long effort (at Difficulty 0, so it passes): the task
        // scoring and the sandworm requirements get checked in every game, not only on lucky seeds.
        const forceQuest = !p.mem.quested && k >= Math.min(ps.length, ctx.opts.beats - 1);
        const intent = forceQuest ? "quest" : ctx.intent(p, avail);
        if (intent === "quest") p.mem.quested = true;
        const skill = INTENT_SKILL[intent] || ctx.rng.pick((ctx.adapter.styleHints[p.style] || {}).skills || SKILLS);
        // Difficulty: the GM bot sets it at a GM table; otherwise the player judges it.
        const r = gm ? gm.rng : ctx.rng;
        const diff = forceQuest ? 0 : r.weighted([[0, 1], [1, 4], [2, 4], [3, 2], [4, 0.5]])[0];
        // Every game has at least one fight (in its last scene if none came up), so attacks, turns
        // and Keep the Initiative are checked on every seed.
        const forceFight = !fought && !forceQuest && sc === ctx.opts.scenes - 1 && k === 0 && !ps.some((x) => x.mem.fought);
        if (forceFight) { fought = true; await ctx.act(p, "picks a fight", () => F.fight(ctx, p, gm)); }
        else if (intent === "note") await ctx.act(p, "writes the story", () => F.write(ctx, p));
        else if (intent === "ask") await ctx.act(p, "asks the oracle", () => F.ask(ctx, p));
        else if (intent === "quest") await ctx.act(p, `makes a long effort (${skill}, D${diff})`, () => F.longEffort(ctx, p, skill, diff));
        else if (intent === "attack" && !fought && ctx.rng.chance(0.5)) { fought = true; await ctx.act(p, "picks a fight", () => F.fight(ctx, p, gm)); }
        else {
          const extras = ctx.rng.chance(0.4);   // More options: buy dice, Determination
          await ctx.act(p, `tests ${skill} at Difficulty ${diff}${extras ? " with options" : ""}`, () => F.test(ctx, p, skill, diff, { extras }));
        }
      }
      const ender = gm ? ps[0] : framer;
      if (!gm) await ctx.act(ender, "takes the device", () => F.becomes(ctx, ender));
      // The adventure ends in the session's last scene (End adventure is offered from an open scene).
      if (sc === ctx.opts.scenes - 1) { await ctx.act(ender, "takes the device", () => F.becomes(ctx, ender)); adventureOver = await ctx.act(ender, "ends the adventure", () => F.endAdventure(ctx, ender)); }
      await ctx.act(ender, "ends the scene", () => F.endScene(ctx, ender, { solo }));
    }
    // Between adventures each character buys an advance.
    if (adventureOver) for (const p of ps) await ctx.act(p, "buys an advance", () => F.advance(ctx, p));
  },

  async finish(ctx) {},

  async story(ctx) { return ctx.mem.story || []; },

  async invariants(ctx) {
    const out = [];
    const wide = await ctx.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth).catch(() => 0);
    if (wide > 2) out.push({ message: `The page scrolls sideways (${wide}px)` });
    for (const p of await ctx.screen.all("pool")) {
      const v = Number(p.amount), max = p.max === "" ? null : Number(p.max);
      if (!(v >= 0)) out.push({ message: `${p.pool} shows ${p.amount}` });
      // The book's caps (§3.1): Momentum 6, Determination 3 — counted toward rules coverage when the pool is full.
      const cap = { momentum: 6, determination: 3 }[p.pool];
      if (cap != null && v >= cap) await ctx.verify(null, `${p.pool}-cap`, v > cap || (max != null && max !== cap) ? [{ type: "invariant", message: `${p.pool} ${v} with a cap of ${max}, the rules say ${cap}` }] : []);
      else if (max != null && v > max) out.push({ message: `${p.pool} ${v} is above its cap ${max}` });
    }
    for (const l of await ctx.screen.all("story-line", { kind: "roll" })) {
      for (const d of String(l.dice || "").split(",").filter(Boolean).map(Number)) if (!(d >= 1 && d <= 20)) out.push({ message: `A story roll shows a d20 of ${d}` });
    }
    return out;
  },

  drive: {
    route: "() => location.hash.slice(2) || 'home'",
    goRoute: "(r) => { location.hash = '#/' + r; }",
    selectors: { dialog: ".modal", toast: ".toast" },
    stateLines: `() => {
      const q = (s) => document.querySelector(s);
      const who = q('[data-bot=active-character]');
      const sc = q('[data-bot=scene]');
      const pools = [...document.querySelectorAll('[data-bot=pool]')].map((p) => p.dataset.botPool + ' ' + p.dataset.botAmount).join(' · ');
      const lines = [...document.querySelectorAll('[data-bot=story-line]')].slice(-5).map((l) => '  · ' + l.textContent.replace(/\\s+/g, ' ').trim().slice(0, 140));
      return [who ? 'Playing: ' + who.dataset.botName : 'No character', sc ? 'Scene ' + sc.dataset.botN + ': ' + sc.dataset.botWhere : 'No scene open', pools ? 'Pools: ' + pools : '', ...lines].filter(Boolean);
    }`,
  },
};


// ===== The solo walkthrough =====
async function walkthrough(ctx) {
  const C = require("./walk-chapters");
  const H = require("./walkthrough");
  const me = ctx.bots[0];
  const only = process.env.WALK_ONLY ? Number(process.env.WALK_ONLY) : Infinity;   // build-time: stop after chapter n
  const order = C.ORDER || Object.keys(C).filter((k) => typeof C[k] === "function");
  require("fs").rmSync(H.OUT, { recursive: true, force: true });
  for (const [i, name] of order.entries()) {
    if (i >= only) break;
    await C[name](ctx, me);
  }
  const w = H.W(ctx);
  require("fs").writeFileSync(require("path").join(H.OUT, "walk.json"), JSON.stringify(w, null, 2));
}

// ===== A phone each =====
async function setupTabs(ctx) {
  const ps = ctx.bots.filter((b) => b.role === "player");
  const gm = ctx.bots.find((b) => b.role === "gm");
  const taken = [];
  for (const p of ps) {
    // Each player builds their character on their own phone (seat 1 rolls one, the rest pick iconics).
    const name = await ctx.act(p, p.seat === 1 ? "rolls a random character" : "picks an iconic", (c) => F.makeCharacter(c, p, p.seat === 1 ? "random" : "iconic", taken));
    p.mem.name = name; if (name) taken.push(name);
    F.story(ctx, "character", `${p.name} (${p.style}) plays ${name || "nobody"} on ${p.device.name}`);
  }
  const host = gm || ps[0];
  const code = await ctx.act(host, "opens a campaign", (c) => F.hostCampaign(c, host, { gm: !!gm }));
  if (!code) return;
  if (host.role === "player") await ctx.act(host, "claims their character", (c) => F.claimCharacter(c, host));
  for (const p of ps) {
    if (p === host) continue;
    const ok = await ctx.act(p, "joins by code", (c) => F.joinCampaign(c, p, code));
    if (ok) await ctx.act(p, "claims their character", (c) => F.claimCharacter(c, p));
  }
  await ctx.settle();
  // Every phone lists the same party: names, roles and characters.
  await comparePhones(ctx, "party list", async (c, b) => { await F.campaignCard(c, b); return (await F.party(c)).join(" ; "); });
  const seen = await ctx.on(host).screen.all("party-row");
  if (seen.length !== ctx.bots.length) await ctx.find("sync", `The party lists ${seen.length} members, the table seats ${ctx.bots.length}`, seen.map((r) => r.name).join(", "), host);
}

async function sessionTabs(ctx, si) {
  const ps = ctx.bots.filter((b) => b.role === "player" && b.mem.name);
  const gm = ctx.bots.find((b) => b.role === "gm");
  const solo = !gm;
  if (gm && si === 0) await ctx.act(gm, "seeds starting Threat", (c) => F.gmSeedThreat(c, gm, ps.length));
  for (let sc = 0; sc < ctx.opts.scenes; sc++) {
    // Scenes and the story live on each phone; every player opens one on their own device.
    for (const p of ps) await ctx.act(p, "sets the scene on their phone", (c) => F.beginScene(c, p, { solo }));
    for (let k = 0; k < ctx.opts.beats; k++) {
      const p = ps[k % ps.length];
      await ctx.settle();   // the referee's "Momentum before" must be the shared value
      const skill = ctx.on(p).rng.pick(SKILLS);
      const diff = (gm ? gm.rng : ctx.on(p).rng).weighted([[0, 1], [1, 4], [2, 4], [3, 2]])[0];
      await ctx.act(p, `tests ${skill} at Difficulty ${diff}`, (c) => F.test(c, p, skill, diff));
      if (gm && k % 2 === 1) await ctx.act(gm, "raises Threat", async (c) => { await F.gmToScreen(c, gm); await F.bumpPool(c, gm, "threat", "up"); });
      if (k % 3 === 2) { await ctx.settle(); await comparePools(ctx); }
    }
    const ender = ps[0];
    await ctx.act(ender, "ends the scene", (c) => F.endScene(c, ender, { solo }));
    await ctx.settle();
    await comparePools(ctx);
  }
}

// After the network is quiet, every phone must show the same shared pools — read from the screen
// each phone is on (no navigation first: a phone that doesn't redraw on a remote change shows it).
async function comparePools(ctx) {
  for (const key of ["momentum", "threat"]) {
    await comparePhones(ctx, key, async (c) => { const p = await c.screen.read("pool", { pool: key }); return p ? p.amount : null; });
  }
}

async function comparePhones(ctx, what, readFn) {
  const vals = [];
  for (const d of ctx.devices) {
    const b = ctx.bots.find((x) => x.device === d);
    const v = await readFn(ctx.on(b), b);
    if (v != null) vals.push([d.name, v]);
  }
  if (new Set(vals.map((x) => String(x[1]))).size > 1) await ctx.find("consistency", `The phones show different ${what}`, vals.map(([n, v]) => `${n}: ${v}`).join(" · "));
}
