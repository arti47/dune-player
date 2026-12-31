/* Imperium Player UX bots (npx play-bots ux): what a newcomer does from a first launch, step by
   step, by visible label — the play-bots personas play these and report where people get stuck.
   Every task starts on a fresh device (first launch: the "Learn to play" prompt, then the welcome
   slides). Budgets are for a newcomer; personas scale them. Modelled on Dragonbane's ux.js. */

// Learning curve (play-bots 1.7.0): the newbie plays each task three times on the same device, the
// app reopened in between with its storage kept. Attempt 1 is a first launch; on attempts 2–3 the
// tutorial prompt and welcome slides are gone (a character exists) and the app reopens where it was
// left — the Play tab, a fight, or a screen from the last task.

// First launch as a newcomer: skip the tutorial prompt, read the two welcome slides, pick a hero.
// On a repeat: go back to the Play tab's scene.
async function firstRun(u, { hero = "Play Paul Atreides" } = {}) {
  if (u.attempt > 1 && !(await u.sees("Maybe later"))) return toPlay(u);
  await u.tap("Maybe later");
  await u.tap("Start");
  if (await u.sees("Next")) await u.tap("Next");        // an impatient double tap on Start may already be on the last slide
  if (await u.sees(hero)) await u.tap(hero);           // …or have picked a hero already (the hero grid sits under Next)
}
// Back to the scene from wherever the app reopened (a dialog, a fight, Prep, the sheet).
async function toPlay(u) {
  await closeStray(u);
  await pickMode(u);
  if (await u.sees("Back to the story")) { await u.tap("Back to the story"); return; }
  if (!(await u.sees("Start from a Story Hook")) && !(await u.sees("Figure out"))) await u.tap("Play");
  if (await u.sees("Back to the story")) await u.tap("Back to the story");   // Play opened on a live fight
}
// Open a scene from the book's Story Hook table (the quickest way in). A repeat may find one open.
// The first scene asks once: alone or with a GM (v0.152.0). A newcomer playing on their own picks Alone.
async function pickMode(u) { if (await u.sees("With a GM")) await u.tap("Alone"); }
async function openScene(u) {
  await pickMode(u);
  if (!(await u.sees("Start from a Story Hook"))) return;
  await u.tap("Start from a Story Hook");
  await u.tap("Begin scene");
  await closeStray(u);
}
// An impatient double tap can land on the control that appears under the finger (a skill verb
// after Begin scene): close what it opened, as a person would, and carry on.
async function closeStray(u) {
  if (await u.eval(() => !!document.querySelector(".modal"))) { await u.eval(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))); await u.wait(250); }
}
// One attack in the open fight: the defender rolls first, then you, then apply.
async function attackOnce(u) {
  await u.tap("Attack");
  await u.tap("Roll defender");
  await u.tap("Roll attack", { result: true });
  if (await u.sees("Apply")) await u.tap("Apply"); else await u.tap("Bank");   // a hit applies to the track; a miss banks the shortfall
  await u.expect("Next round", "The fight carries on");
}
// Prep's tile (repeats reach the tutorial and the Random character from there).
async function prepTile(u, label) {
  await closeStray(u);
  if (await u.sees("Back to the story")) await u.tap("Back to the story");
  await u.tap("Prep");
  await u.tap(label);
}

module.exports = {
  firstLaunch: true,                 // every task starts as a person's first launch
  tasks: [
    { id: "first-roll", goal: "Open the app, pick a hero, start a scene, make your first roll and carry on", budget: { taps: 13, seconds: 45 },
      async run(u) {
        await firstRun(u);
        await openScene(u);
        await u.tap("Figure out");
        // Novice/Player levels walk the three steps; Veteran opens the full roll dialog directly.
        if (await u.eval(() => !!document.querySelector("[data-bot=ritual-drive]"))) await u.tap({ tag: "ritual-drive", label: "a drive (why it matters)" });
        await u.tap("Roll", { result: true });
        // An impatient double tap on Roll may already have applied it (the tolerance the other tasks have).
        if (!(await u.eval(() => !!document.querySelector("[data-bot=story-line][data-bot-kind=roll]")))) await u.tap("Apply result", { why: "After a roll, a newcomer looks for a way to carry on" });
        await u.expect("[data-bot=story-line][data-bot-kind=roll]", "The roll shows in the story");
      } },
    { id: "write", goal: "Start a scene and write a line in the story", budget: { taps: 11, seconds: 35 },   // +1: alone or with a GM (asked once)
      async run(u) {
        await firstRun(u);
        await openScene(u);
        await u.tap("Write");
        await u.type("Story line", "Paul watches the stillsuit seller's hands, not her face.");
        await u.tap("Add to the story");
        await u.expect("[data-bot=story-line][data-bot-kind=note]", "The line shows in the story");
      } },
    { id: "end-scene", goal: "Start a scene, then end it and see what changed", budget: { taps: 15, seconds: 40 },
      async run(u) {
        await firstRun(u);
        await openScene(u);
        await u.tap("End");
        if (await u.sees("Begin new session")) await u.tap("Cancel");   // a double tap on End landed on "New session"
        if (!(await u.sees("End scene"))) await u.tap("End");
        await u.tap("End scene");                                        // the option in the End sheet
        if (await u.sees("Continue")) await u.tap("Continue");           // did any thread move? (the hook opened one)
        if (await u.sees("Yes, mostly")) await u.tap("Yes, mostly");    // solo: did things go your way? (v0.152.0 wording)
        if (await u.sees("End scene")) await u.tap("End scene", { result: true });   // the confirm (a double tap may have answered it)
        if (await u.sees("Done")) await u.tap("Done");
        await u.expect("[data-bot=scene-new]", "A new scene can be set");
      } },
    { id: "fight", goal: "Bring a Sardaukar into the scene, fight them, and attack once", budget: { taps: 19, seconds: 60 },   // +1: alone or with a GM
      async run(u) {
        // A repeat finds the last duel still running: the Play tab opens it (battle mode).
        if (u.attempt > 1 && !(await u.sees("Maybe later"))) {
          await closeStray(u);
          if (!(await u.sees("Attack"))) await u.tap("Play");
        }
        if (await u.sees("Attack")) return attackOnce(u);
        await firstRun(u);
        await openScene(u);
        await u.tap("Someone");
        await u.type("Search NPCs", "Sardaukar", { odd: false });
        await u.tap("Sardaukar — major");                     // open the stat block
        await u.tap("Add to scene");
        await u.tap("Sardaukar");
        await u.tap("Dueling");
        await attackOnce(u);
      } },
    { id: "look-up", goal: "Look up what Momentum is", budget: { taps: 5, seconds: 25 },
      async run(u) {
        if (await u.sees("Maybe later")) await u.tap("Maybe later");
        await closeStray(u);
        await u.tap("Search screens, actions and rules");
        await u.type("Search", "momentum", { odd: false });
        await u.tap("Momentum spends");
        await u.expect("Obtain Information", "The rules card opens");
      } },
    { id: "learn-dice", goal: "Take the first tutorial lesson", budget: { taps: 12, seconds: 45 },
      async run(u) {
        if (u.attempt > 1 && !(await u.sees("Learn to play"))) await prepTile(u, "Learn to play");
        else await u.tap("Learn to play");
        if (await u.sees("Thufir Hawat")) await u.tap("Thufir Hawat");   // the pick is remembered after the first time
        if (await u.sees("Start")) await u.tap("Start");
        for (let i = 0; i < 6 && !(await u.sees("Finish")); i++) {
          if (await u.sees("Next")) await u.tap("Next"); else if (await u.sees("Start")) await u.tap("Start"); else break;
        }
        await u.tap("Finish");
        await u.expect("Momentum, Threat & Determination", "The lesson menu shows what's next");
      } },
    { id: "own-character", goal: "Roll a random character, look it over, and keep it", budget: { taps: 6, seconds: 30 },
      async run(u) {
        if (u.attempt > 1 && !(await u.sees("Maybe later"))) await prepTile(u, "Random");
        else {
          await u.tap("Maybe later");
          await u.tap("Start");
          await u.tap("Next");
          await u.tap("Random character");
        }
        await u.tap("Create character");
        await u.expect("#app-screen .app-title, [data-bot=sheet-tab]", "The new character's sheet opens");
      } },
  ],
  // Rulebook words (play-bots 1.7.0 off-book check): the Core rulebook's own term on the left, the
  // words other games use for the same thing on the right — the app must say it the book's way.
  terms: [
    { use: "Difficulty", not: ["DC", "difficulty class", "target difficulty"] },
    { use: "complication", not: ["fumble", "botch", "critical failure"] },
    { use: "critical success", not: ["natural crit", "crit hit"] },
    { use: "skill test", not: ["skill check", "ability check", "saving throw"] },
    { use: "focus", not: ["specialty", "specialisation", "specialization"] },
    { use: "Threat", not: ["Doom", "GM points"] },
    { use: "Momentum", not: ["stunt points", "hero points"] },
    { use: "defeat", not: ["hit points", "HP", "wounds"] },
    { use: "asset", not: ["inventory", "equipment slot"] },
  ],
  // Game words a newcomer won't know, and what to say instead.
  jargon: [
    { word: "Momentum", plain: "spare successes the group saves up" },
    { word: "Threat", plain: "the GM's pool for making trouble" },
    { word: "Determination", plain: "a re-roll you earn from your beliefs" },
    { word: "TN", plain: "the number to roll under" }, { word: "target number", plain: "the number to roll under" },
    { word: "Difficulty", plain: "how many successes you need" },
    { word: "complication", plain: "something goes wrong" },
    { word: "drive", plain: "what your character cares about" }, { word: "statement", plain: "a belief tied to a drive" },
    { word: "focus", plain: "a speciality" }, { word: "talent", plain: "a special ability" },
    { word: "trait", plain: "a fact about someone that makes things easier or harder" },
    { word: "asset", plain: "gear, people or resources" }, { word: "Quality", plain: "how good an asset is" },
    { word: "2d20", plain: "two twenty-sided dice" }, { word: "d20", plain: "a twenty-sided die" },
    { word: "Keep the Initiative", plain: "act again before the other side" },
    { word: "defeat track", plain: "how close someone is to losing" },
    { word: "Story Hook", plain: "a ready-made adventure idea" },
    { word: "Chaos", plain: "how unpredictable the story is (solo)" },
  ],
  // Design choices the owner accepted (2026-12-13), each with its reason.
  accept: [
    { kind: "no-primary", screen: "^Play$", why: "Choosing what to do is the game: the five verbs are equal choices, none is the default." },
    { kind: "choice-overload", screen: "^Play$", why: "The scene screen offers the whole game's actions on purpose; they are grouped (verbs, then tools)." },
    { kind: "reading-level", screen: "^Play|Who else is here|Sardaukar|›", why: "Stat blocks and Story Hook text are game content from the rulebook; the story is the user's own prose." },
    { kind: "choice-overload", screen: "Who else is here", why: "A searchable list of NPCs; the search box is the first control." },
    { kind: "lost-place", why: "Every change is saved at once; after a reload or Back the app reopens the last screen and state." },
    { kind: "out-of-thumb", screen: "^(Play|Prep)$", why: "The scene header and Prep tiles are read, not tapped in a hurry; the main actions sit in the pinned bottom panel." },
    { kind: "late-in-reading-order", screen: "^(Play|Character)$", why: "The story or the character comes first by design; the actions follow what they act on." },
    { kind: "no-primary", screen: "Rules library", why: "A table of contents: every rule card is equal." },
    { kind: "choice-overload", screen: "Rules library", why: "A table of contents, grouped and searchable." },
    { kind: "no-primary", screen: "Learn to play", why: "A lesson menu: each lesson is equal; the text says to go in order." },
    { kind: "choice-overload", screen: "Learn to play|Prep", why: "Menus (lessons, prep tiles) are lists of equal choices." },
    // Accepted 2026-12-17 (23-persona run, owner's choice):
    { kind: "jargon", why: "Game words are the game: the rulebook's terms are kept and explained — ? help sheets, the Jargon buster card, and plain-word glosses at the Novice level." },
    { kind: "no-primary", screen: "Search", why: "Search results are a list of equal matches." },
    { kind: "choice-overload", screen: "Search", why: "Search results are a list of equal matches; typing narrows them." },
    { kind: "no-primary", screen: "End or begin", why: "End scene, End adventure and New session are equal, deliberate choices; none is the default." },
    { kind: "no-primary", screen: "Sardaukar|Who else is here", why: "The five conflict types (and the NPC list) are equal choices." },
    { kind: "choice-overload", screen: "Sardaukar", why: "Five conflict types plus the stat block: the book's own list." },
    { kind: "small-target", screen: "^(Play|Prep)$", why: "Only the wizard's nine step dots (30px) remain: 9 × 44px does not fit a 360px phone; they are shortcuts beside the full-size Back / Next." },
    { kind: "no-primary", screen: "Attack —", why: "The attack dialog walks its steps in order (defender first); the next step is filled once the previous is done." },
  ],
  explained: ".gloss, .field-hint, .rule-card, .help-sheet, .ritual-tile, .ritual-row, .intro, .screen-lead",
  result: ".roll-verdict, [data-bot=atk-resolve], [data-bot=lifecycle-summary]",
  nav: ".bottom-nav",
  help: ".help-btn, #app-help button",
  dialog: ".modal",
  screen: "#screen",
  // Screen name: the app-bar title, plus the open dialog's heading.
  route: "() => { const t = (document.querySelector('.app-title') || {}).textContent?.trim() || 'start'; const d = document.querySelector('.modal h2, .modal h3'); return d ? t + ' › ' + d.textContent.trim().slice(0, 40) : t; }",
  // The persona's level → the app's own experience level (Novice / Player / Veteran). This device
  // stays off cloud sync (the bots have no Firebase).
  level: (lvl) => `(() => { try { localStorage.setItem("imperium.settings", JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("imperium.settings") || "{}"), { localOnly: true, level: ${JSON.stringify({ new: "novice", some: "player", veteran: "veteran" }[lvl] || "novice")} }))); } catch (_) {} })();`,
  undo: [{ id: "remove-trait", what: "Remove a trait from your character by mistake",
    async mistake(u) {
      await firstRun(u);
      await u.tap("Open Paul Atreides’s sheet");
      await u.tap("Traits");
      await u.eval(() => { const b = document.querySelector("#screen [aria-label^='Remove ']"); if (b) b.click(); });
      await u.wait(300);
    }, undo: ["Undo"] }],
  update: { sw: "service-worker.js", prompt: ".toast-action:not(.toast-undo)" },
  screens: ["Play", "Prep", "Character", "Battle", "Rules library", "Learn to play"],   // app-bar titles
  ends: [],
  quiz: [
    { q: "How much Momentum does the group have right now?", answer: "() => (document.querySelector('[data-bot=pool][data-bot-pool=momentum]') || {}).dataset?.botAmount || ''" },
    { q: "What do you add together to get the number you roll under?", answer: "() => 'a skill plus a drive'" },
    { q: "What does a natural 20 on a die cause?", answer: "() => 'a complication'" },
  ],
  strangerGoals: [
    "Pick a hero, start a scene and make your first roll, then carry on with the story",
    "Bring someone into the scene and fight them",
    "End the scene, then end the adventure and buy an advance",
    "Make your own character",
  ],
};
