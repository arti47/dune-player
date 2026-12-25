/* Imperium Player UI checks (npx play-bots ui): every main screen, each opened through the screen as
   a person would, pictured in light and dark on a phone and a desktop and compared with the approved
   pictures (bots/approved/ui/). setup() makes Paul Atreides and opens a scene once; that stored data
   is loaded before every screen. */
const SET = (theme) => `(() => { try { const k = "imperium.settings"; const s = JSON.parse(localStorage.getItem(k) || "{}");
  if (s.theme !== ${JSON.stringify(theme)}) localStorage.setItem(k, JSON.stringify(Object.assign(s, { theme: ${JSON.stringify(theme)} }))); } catch (_) {} })();`;

async function toPlay(u) {
  await u.closeDialogs();
  if (await u.has("scene")) return;
  if (await u.has("back-to-story")) await u.tap("back-to-story");
  else await u.tap("nav", { where: { route: "table" } });
  await u.waitFor("scene", null, 2000);
}

async function sheetTab(u, tab) {
  await u.go("sheet");
  await u.waitFor("sheet-tab", null, 2000);
  await u.tap("sheet-tab", { where: { tab } });
  await u.wait(250);
}

// The roll steps up to the Roll button, Paul's Understand + his top drive at Difficulty 1.
async function ritual(u) {
  await toPlay(u);
  await u.tap("verb", { where: { skill: "understand" } });
  await u.waitFor("ritual-drive", null, 2000);
  const d = (await u.all("ritual-drive"))[0];
  await u.tap("ritual-drive", { where: { drive: d.drive } });
  await u.tap("ritual-diff", { where: { value: 1 } });
}

module.exports = {
  mode: "solo",
  format: "jpeg",
  mask: [".toast"],   // result toasts fade on a timer
  // Reviewed by eye (2026-12-16): both are by design.
  accept: [
    { kind: "overlap", screen: "Roll — options", why: "The roll dialog's Cancel/Roll bar is sticky; the options scroll underneath it." },
    { kind: "main-varies", why: "Primary buttons differ on purpose: orange call-to-action buttons, the character card on Prep, the d20 Roll pill." },
  ],   // dune backdrop + sand grain: a fifth of the size, compares the same
  themes: {
    light: { colorScheme: "light", init: SET("light") },
    dark: { colorScheme: "dark", init: SET("dark") },
  },
  async setup(u) {
    await u.tap("nav", { where: { route: "prep" } });
    await u.waitFor("prep-tile", null, 2000);
    await u.tap("prep-tile", { where: { tile: "Play an iconic" } });
    await u.waitFor("pregen", null, 2000);
    await u.tap("pregen", { where: { name: "Paul Atreides" } });
    await u.wait(300);
    await u.closeDialogs();
    await u.tap("nav", { where: { route: "table" } });
    await u.wait(300);
    if (await u.has("play-mode")) await u.tap("play-mode", { where: { value: "gm" } });   // asked once at the first scene (v0.152.0)
    await u.waitFor("scene-new", null, 2000);
    await u.type("scene-where", "The Arrakeen palace, at night");
    await u.type("scene-who", "Thufir Hawat");
    await u.type("scene-stakes", "Find the traitor");
    await u.tap("scene-begin");
    await u.waitFor("scene", null, 2000);
  },
  screens: [
    { name: "First run", storage: false, async open(u) { await u.wait(300); } },
    { name: "Play — scene", async open(u) { await toPlay(u); } },
    { name: "Prep", async open(u) { await u.go("prep"); await u.waitFor("prep-tile", null, 2000); } },
    { name: "Character — Overview", open: (u) => sheetTab(u, "overview") },
    { name: "Character — Stats", open: (u) => sheetTab(u, "stats") },
    { name: "Character — Traits & assets", open: (u) => sheetTab(u, "traits") },
    { name: "Character — Advancement", open: (u) => sheetTab(u, "advance") },
    { name: "Character — Notes & log", open: (u) => sheetTab(u, "notes") },
    { name: "Roll — choose the drive", async open(u) { await toPlay(u); await u.tap("verb", { where: { skill: "understand" } }); await u.waitFor("ritual-drive", null, 2000); } },
    { name: "Roll — options before rolling", async open(u) { await ritual(u); await u.tap("ritual-more"); await u.waitFor("roll-go", null, 2000); } },
    { name: "Roll — the result", async open(u) {
      await ritual(u);
      await u.dice([[20, 1], [20, 12]]);
      await u.tap("ritual-go");
      await u.waitFor("roll-result", null, 2500);
    } },
    { name: "Play — after a roll", async open(u) {
      await ritual(u);
      await u.dice([[20, 1], [20, 12]]);
      await u.tap("ritual-go");
      await u.waitFor("roll-result", null, 2500);
      await u.tap("roll-apply");
      await u.wait(300);
      await toPlay(u);
    } },
    { name: "Fight", async open(u) {
      await toPlay(u);
      await u.tap("cast-add");
      await u.waitFor("npc-entry", null, 2000);
      await u.tap("npc-entry", { where: { name: "Sardaukar" } });
      await u.tap("npc-pick", { where: { name: "Sardaukar" } });
      await u.waitFor("cast", { name: "Sardaukar" }, 2000);
      await u.tap("cast", { where: { name: "Sardaukar" } });
      await u.waitFor("fight-type", null, 2000);
      await u.tap("fight-type", { where: { type: "duel" } });
      await u.waitFor("fighter", null, 2500);
    } },
    { name: "Tasks", async open(u) { await u.go("tasks"); await u.waitFor("task-starter", null, 2000); } },
    { name: "Rules library", async open(u) { await u.go("rules"); await u.wait(400); } },
    { name: "Learn to play", async open(u) { await u.go("tutorial"); await u.wait(400); } },
    { name: "How to play", async open(u) { await u.go("play"); await u.wait(400); } },
    { name: "Settings", async open(u) { await u.go("settings"); await u.wait(400); } },
  ],
};
