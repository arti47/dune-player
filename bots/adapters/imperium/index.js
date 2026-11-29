/* Imperium Player adapter for play-bots — the Dune: Adventures in the Imperium play aid.
   Modes: solo (Solo play on: scene check, oracle, Chaos), pass-and-play groups with a GM bot
   (p2-gm, p3-gm: GM screen, starting Threat, story hooks, sets each test's Difficulty) and GM-less
   (p2-co, p3-co: the homebrew oracle stands in). One device; the bots switch characters on the
   sheet. Cloud sync stays off through the app's own "This device only" setting.
   Referee: referee.js, from the rulebook. Flows: flows.js, data-bot tags only. */
const F = require("./flows");

const MODES = ["solo", "p2-gm", "p3-gm", "p2-co", "p3-co"];   // append new modes at the end (seeds)
const SKILLS = ["battle", "communicate", "discipline", "move", "understand"];
const players = (m) => (m === "solo" ? 1 : Number(m[1]));
const hasGM = (m) => m.endsWith("-gm");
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
  quickModes: MODES,
  quick: { sessions: 1, scenes: 2, beats: 6 },
  full: { sessions: 3, scenes: 3, beats: 10 },
  modeLabel: (m) => ({ solo: "Solo (Solo play tools)", "p2-gm": "2 players + GM", "p3-gm": "3 players + GM", "p2-co": "2 players, GM-less", "p3-co": "3 players, GM-less" }[m] || m),
  seats: (m) => [
    ...(hasGM(m) ? [{ role: "gm", seat: 0 }] : []),
    ...Array.from({ length: players(m) }, (_, i) => ({ role: "player", seat: i + 1 })),
  ],
  network: () => null,

  initScript(m) {
    const settings = { localOnly: true, tutorial: { seen: true, completedLessons: [], pregenId: null }, haptics: false, level: "player",
      journal: soloTools(m), gmScreen: hasGM(m) };
    return `(() => { try { if (localStorage.getItem("bots.init")) return; localStorage.setItem("bots.init", "1");
      localStorage.setItem("imperium.settings", ${JSON.stringify(JSON.stringify(settings))}); } catch (_) {} })();`;
  },

  // Dialogs close by tapping their backdrop; toasts are .toast.
  screenMap: { "dialog-close": { css: ".modal-overlay" }, toast: { css: ".toast" } },

  styleHints: { fighter: { skills: ["battle", "move"] }, caster: { skills: ["understand", "communicate"] }, cautious: { skills: ["discipline", "understand"] }, chaos: { skills: SKILLS } },

  async setup(ctx) {
    const taken = [];
    for (const p of ctx.bots.filter((b) => b.role === "player")) {
      // Mixed by seat: seat 1 rolls a random build through the wizard, the others pick iconics.
      const name = await ctx.act(p, p.seat === 1 ? "rolls a random character" : "picks an iconic", () => F.makeCharacter(ctx, p, p.seat === 1 ? "random" : "iconic", taken));
      p.mem.name = name; if (name) taken.push(name);
      F.story(ctx, "character", `${p.name} (${p.style}) plays ${name || "nobody"}`);
    }
  },

  async playSession(ctx, si) {
    const m = ctx.mode;
    const ps = ctx.bots.filter((b) => b.role === "player" && b.mem.name);
    const gm = ctx.bots.find((b) => b.role === "gm");
    if (!ps.length) return ctx.find("stall", "No characters to play");
    const solo = soloTools(m);
    if (gm && si === 0) await ctx.act(gm, "seeds starting Threat", () => F.gmSeedThreat(ctx, gm, ps.length));
    for (let sc = 0; sc < ctx.opts.scenes; sc++) {
      const framer = gm || ps[sc % ps.length];
      if (gm) await ctx.act(gm, "rolls a story hook", () => F.gmHook(ctx, gm));
      else await ctx.act(framer, "hands over the device", () => F.becomes(ctx, framer));
      await ctx.act(framer, "sets the scene", () => F.beginScene(ctx, framer, { solo }));
      for (let k = 0; k < ctx.opts.beats; k++) {
        const p = ps[k % ps.length];
        await ctx.act(p, "takes the device", () => F.becomes(ctx, p));
        const avail = ["attack", "cast", "try", "move", "rest", "inspire", "note", "quest", ...(solo ? ["ask"] : [])];
        const intent = ctx.intent(p, avail);
        const skill = INTENT_SKILL[intent] || ctx.rng.pick((ctx.adapter.styleHints[p.style] || {}).skills || SKILLS);
        // Difficulty: the GM bot sets it at a GM table; otherwise the player judges it.
        const r = gm ? gm.rng : ctx.rng;
        const diff = r.weighted([[0, 1], [1, 4], [2, 4], [3, 2], [4, 0.5]])[0];
        if (intent === "note") await ctx.act(p, "writes the story", () => F.write(ctx, p));
        else if (intent === "ask") await ctx.act(p, "asks the oracle", () => F.ask(ctx, p));
        else if (intent === "quest") await ctx.act(p, `makes a long effort (${skill}, D${diff})`, () => F.longEffort(ctx, p, skill, diff));
        else await ctx.act(p, `tests ${skill} at Difficulty ${diff}`, () => F.test(ctx, p, skill, diff));
      }
      const ender = gm ? ps[0] : framer;
      if (!gm) await ctx.act(ender, "takes the device", () => F.becomes(ctx, ender));
      await ctx.act(ender, "ends the scene", () => F.endScene(ctx, ender, { solo }));
    }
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
      if (max != null && v > max) out.push({ message: `${p.pool} ${v} is above its cap ${max}` });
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
