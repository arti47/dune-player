/* Imperium Player — understanding checks (play-bots 1.8, npx play-bots understand).
   Does a person who has never played know what to do on every screen? Each screen below is opened
   the way a player reaches it, and `truth` says what the player should do there (for marking).
   Covers every main screen and the moments of a real game: each kind of roll result, things going
   wrong, the scene check, ending a scene, coming back another day, and ending the adventure.
   setup() makes Paul Atreides with Solo play on and opens a scene; that data is loaded before every
   screen. Nothing here changes the app. */

const SOLO = `(() => { try { const k = "imperium.settings"; const s = JSON.parse(localStorage.getItem(k) || "{}");
  s.journal = true; s.oracle = true; s.theme = "dark"; localStorage.setItem(k, JSON.stringify(s)); } catch (_) {} })()`;

async function toPlay(u) {
  await u.closeDialogs();
  if (await u.has("scene")) return;
  if (await u.has("back-to-story")) await u.tap("back-to-story");
  else await u.tap("nav", { where: { route: "table" } });
  await u.wait(300);
}
async function reload(u) { await u.page.reload({ waitUntil: "load" }); await u.wait(500); }
// No scene yet: forget the story so far (the character stays).
async function noScene(u) {
  await u.eval(() => ["imperium.story", "imperium.feed", "imperium.rollLog"].forEach((k) => localStorage.removeItem(k)));
  await reload(u); await toPlay(u);
}
async function beginWithCheck(u, d10) {
  await noScene(u);
  await u.type("scene-where", "The Arrakeen palace, at night");
  await u.type("scene-who", "Thufir Hawat, two guards");
  await u.type("scene-stakes", "Find the traitor");
  await u.tap("scene-join");
  await u.dice([[10, d10], [100, 40], [100, 60], [100, 70], [100, 80]]);
  await u.tap("scene-begin-check");
  await u.waitFor("scene", null, 2500);
  await u.wait(300);
}
// Roll up to the result: Figure out (Understand) with Paul's top drive at Difficulty 1.
async function rollTo(u, dice) {
  await toPlay(u);
  await u.tap("verb", { where: { skill: "understand" } });
  await u.waitFor("ritual-drive", null, 2000);
  const d = (await u.all("ritual-drive"))[0];
  await u.tap("ritual-drive", { where: { drive: d.drive } });
  await u.tap("ritual-diff", { where: { value: 1 } });
  await u.dice(dice.map((v) => [20, v]));
  await u.tap("ritual-go");
  await u.waitFor("roll-result", null, 2500);
}
const SUCCESS = [3, 12], FAILURE = [18, 19], COMPLICATION = [20, 4];
async function applied(u, dice) { await rollTo(u, dice); await u.tap("roll-apply"); await u.wait(400); await toPlay(u); }
async function clickText(u, text) {
  await u.eval((t) => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === t); if (b) b.click(); }, text);
  await u.wait(400);
}
async function sheetTab(u, tab) { await u.go("sheet"); await u.waitFor("sheet-tab", null, 2000); await u.tap("sheet-tab", { where: { tab } }); await u.wait(300); }
async function endSheet(u, which) { await toPlay(u); await u.tap("choice", { where: { choice: "end" } }); await u.tap("end-option", { where: { option: which } }); await u.waitFor("end-sheet", null, 2000); }

module.exports = {
  // For `understand play`: a mix so a beginner meets success, failure, a complication, and each scene check.
  dice: [[10, 8], [20, 3], [20, 12], [20, 18], [20, 19], [100, 90], [20, 20], [20, 4], [10, 3], [100, 30], [100, 55], [100, 66], [100, 77],
    [20, 1], [20, 15], [20, 9], [20, 17], [10, 2], [20, 6], [20, 14], [20, 16], [20, 11]],
  hint: "It's a story game you can play alone: you say what your character does, and dice decide how risky things turn out.",
  async setup(u) {
    await u.eval(SOLO);
    await reload(u);
    await u.closeDialogs();
    await u.tap("nav", { where: { route: "prep" } });
    await u.waitFor("prep-tile", null, 2000);
    await u.tap("prep-tile", { where: { tile: "Play an iconic" } });
    await u.waitFor("pregen", null, 2000);
    await u.tap("pregen", { where: { name: "Paul Atreides" } });
    await u.wait(300);
    await u.closeDialogs();
    await u.tap("nav", { where: { route: "table" } });
    await u.waitFor("scene-new", null, 2000);
    await u.type("scene-where", "The Arrakeen palace, at night");
    await u.type("scene-who", "Thufir Hawat");
    await u.type("scene-stakes", "Find the traitor");
    await u.tap("scene-join");
    await u.dice([[10, 9]]);
    await u.tap("scene-begin-check");
    await u.waitFor("scene", null, 2500);
  },
  screens: [
    // ---- first launch ----
    { name: "First launch", storage: false, async open(u) { await u.wait(500); },
      truth: "A first-launch offer: press Learn to play for short lessons, or Maybe later to go straight to the game. Either is fine." },
    { name: "Welcome — pick a hero", storage: false, async open(u) {
      await u.wait(400); await clickText(u, "Maybe later"); await clickText(u, "Start"); await clickText(u, "Next"); },
      truth: "Tap one of the heroes to start playing straight away with a ready-made character (or Build my own to make one). 'Playing solo?' switches on the tools for playing alone." },
    // ---- the scene ----
    { name: "First scene — alone or with a GM?", async open(u) {
      await u.eval(() => { const k = "imperium.settings"; const st = JSON.parse(localStorage.getItem(k) || "{}"); delete st.journal; delete st.soloAsked; localStorage.setItem(k, JSON.stringify(st)); });
      await noScene(u); },
      truth: "Say whether you play alone (the app adds a scene check, a yes/no oracle and story ideas) or with a GM (a person runs the game): tap Alone or With a GM. It is asked once and can be changed in Settings." },
    { name: "Set the scene", open: noScene,
      truth: "Fill in where you are, who is here and what is at stake (type, or tap a die beside a box for an idea; or Start from a Story Hook), write or join an opening, then press Begin scene. Playing solo, Begin scene also rolls a scene check." },
    { name: "Scene begins as expected", open: (u) => beginWithCheck(u, 9),
      truth: "The scene starts as written. Decide what your character does: something risky → tap one of the five skill tiles (Fight, Persuade, Endure, Move, Figure out); something easy → tap Write." },
    { name: "Scene check — Altered", open: (u) => beginWithCheck(u, 2),
      truth: "One detail of your opening is different: tap one of the suggested twists (or write your own) in the box under the check and press Add. Then decide what your character does." },
    { name: "Scene check — Interrupted", open: (u) => beginWithCheck(u, 3),
      truth: "Something else happens first: tap one of the suggested sentences (or write your own) in the box under the check and press Add. Then decide what your character does." },
    // ---- a roll ----
    { name: "Roll — why", async open(u) { await toPlay(u); await u.tap("verb", { where: { skill: "understand" } }); await u.waitFor("ritual-drive", null, 2000); },
      truth: "Optionally type what you try in the top box, then tap the drive (reason) that truly fits why your character does it. The big number beside each is the number to roll under." },
    { name: "Roll — how hard", async open(u) { await toPlay(u); await u.tap("verb", { where: { skill: "understand" } }); await u.waitFor("ritual-drive", null, 2000); const d = (await u.all("ritual-drive"))[0]; await u.tap("ritual-drive", { where: { drive: d.drive } }); await u.wait(300); },
      truth: "Pick how hard it is (0–5; playing alone you decide), turn on the focus if it fits, then press Roll." },
    { name: "Result — success", open: (u) => rollTo(u, SUCCESS),
      truth: "It worked, with one success to spare (+1 Momentum, a bonus to spend later). Press Apply result. Re-roll is optional and costs Determination." },
    { name: "Result — failure", open: (u) => rollTo(u, FAILURE),
      truth: "It failed. Press Apply result (or tick Succeed at a cost to succeed but take a complication)." },
    { name: "Result — success with a complication", open: (u) => rollTo(u, COMPLICATION),
      truth: "It worked, but the 20 is a complication: something goes wrong as well. Press Apply result, then say what happened and name the complication." },
    { name: "After a success", open: (u) => applied(u, SUCCESS),
      truth: "Write one sentence in the box under the roll saying what happened (the die beside it gives an idea), then press Add." },
    { name: "After a failure", open: (u) => applied(u, FAILURE),
      truth: "Write one sentence in the box under the roll saying how it went wrong, then press Add. Then decide what your character does next." },
    { name: "After a complication", async open(u) { await applied(u, COMPLICATION); await u.type("narrate", "Paul finds the clue, but a guard sees him."); await u.tap("narrate-add"); await u.wait(400); },
      truth: "Press Name the complication under the roll and give it a short name (e.g. Seen by a guard); it becomes a trait on your character until it stops being true." },
    // ---- asking, threads ----
    { name: "Ask a yes/no question", async open(u) { await toPlay(u); await u.tap("choice", { where: { choice: "ask" } }); await u.wait(400); },
      truth: "Type a yes/no question about the story, then tap how likely it is (Unlikely / Even / Likely); the answer goes into the story." },
    { name: "The answer is No", async open(u) { await toPlay(u); await u.tap("choice", { where: { choice: "ask" } }); await u.wait(300); await u.type("ask-question", "Is Thufir in the room?"); await u.dice([[100, 95]]); await u.tap("ask-tier", { where: { tier: "even" } }); await u.wait(400); },
      truth: "The answer is No: take it as true in the story, then decide what your character does next (skill tile, Write, or Ask again)." },
    { name: "Add a thread", async open(u) { await applied(u, SUCCESS); await u.type("narrate", "Paul learns the traitor is someone close to the Duke."); await u.tap("narrate-add"); await u.wait(400); },
      truth: "The story raised a new question you want answered later: press + Thread and write it (e.g. Who is the traitor?). It is optional; carry on with a skill tile or Write otherwise." },
    // ---- when something goes wrong ----
    { name: "A fight", async open(u) {
      await toPlay(u); await u.tap("cast-add"); await u.waitFor("npc-entry", null, 2000);
      await u.tap("npc-entry", { where: { name: "Sardaukar" } }); await u.tap("npc-pick", { where: { name: "Sardaukar" } });
      await u.waitFor("cast", { name: "Sardaukar" }, 2000); await u.tap("cast", { where: { name: "Sardaukar" } });
      await u.waitFor("fight-type", null, 2000); await u.tap("fight-type", { where: { type: "duel" } }); await u.waitFor("fighter", null, 2500); },
      truth: "A turn-by-turn fight. The side named at the top acts: press Attack on your character to attack the enemy, or Take turn to pass. Next round when everyone has acted; End conflict (in ⋯) when it is over." },
    { name: "Defeated", async open(u) {
      await u.eval(() => { const k = "imperium.characters"; const list = JSON.parse(localStorage.getItem(k) || "[]"); const c = Array.isArray(list) ? list[0] : Object.values(list)[0];
        if (c) { c.state = { ...(c.state || {}), defeated: true, defeatTrack: { req: 4, progress: 4 } }; localStorage.setItem(k, JSON.stringify(Array.isArray(list) ? list : { ...list, [c.id]: c })); } });
      await reload(u); await sheetTab(u, "overview");
      await u.eval(() => { const b = document.querySelector('[data-bot="pain"]'); if (b) b.scrollIntoView({ block: "center" }); }); await u.wait(300); },
      truth: "Your character is defeated (out of this scene, not dead). Take the +1 advancement point (Pain), and choose: Resist Defeat to stay in (costs Momentum and a complication), or start a recovery task." },
    // ---- ending a scene ----
    { name: "End the scene", open: (u) => endSheet(u, "end-scene"),
      truth: "Answer whether things went your character's way (Yes, mostly / No, not really — homebrew, changes Chaos), mark any thread that moved or was resolved, then press End scene. Cancel goes back." },
    { name: "Scene ended — summary", async open(u) { await endSheet(u, "end-scene"); await u.tap("in-control", { where: { value: "yes" } }); await u.tap("end-go"); await u.waitFor("lifecycle-summary", null, 2500); },
      truth: "A list of what changed (Momentum −1 and so on). Press Done; Undo takes it all back if it was a mistake." },
    { name: "The next scene", async open(u) { await endSheet(u, "end-scene"); await u.tap("in-control", { where: { value: "yes" } }); await u.tap("end-go"); await u.waitFor("lifecycle-summary", null, 2500); await u.tap("lifecycle-done"); await u.wait(400); await toPlay(u); },
      truth: "Scene 2: set the next scene the same way (where, who, at stake, opening, Begin scene)." },
    // ---- coming back another day ----
    { name: "Coming back the next day", async open(u) {
      await applied(u, SUCCESS);
      await u.eval(() => { const day = 26 * 3600 * 1000; for (const k of ["imperium.feed", "imperium.rollLog"]) { const v = JSON.parse(localStorage.getItem(k) || "[]"); if (Array.isArray(v)) localStorage.setItem(k, JSON.stringify(v.map((x) => ({ ...x, ts: (x.ts || Date.now()) - day })))); } });
      await reload(u); await toPlay(u);
      await u.eval(() => { const b = document.querySelector('[data-bot="begin-session"]'); if (b) b.scrollIntoView({ block: "center" }); }); await u.wait(300); },
      truth: "Welcome back: a recap of last time. Press Begin session (or Not now) and carry on from the story where you left it; Story so far reads it back." },
    { name: "Story so far", async open(u) { await applied(u, SUCCESS); await clickText(u, "Story so far"); },
      truth: "The story as chapters, one per scene: tap a chapter to read it back. Close returns to play." },
    // ---- the ending ----
    { name: "End the adventure", open: (u) => endSheet(u, "end-adventure"),
      truth: "To finish the adventure: say whether you were in control, mark threads, then press End adventure. Determination resets and each character may buy one advance." },
    { name: "After the adventure", async open(u) {
      await endSheet(u, "end-adventure"); await u.tap("in-control", { where: { value: "yes" } }); await u.tap("end-go");
      await u.waitFor("lifecycle-summary", null, 2500); await u.tap("lifecycle-done"); await u.wait(400); await toPlay(u); },
      truth: "The adventure is over and the character is kept: Read your story to read it back, Spend advancement points if offered, or set the first scene of a new adventure below." },
    { name: "Spend advancement points", async open(u) {
      await u.eval(() => { const k = "imperium.characters"; const list = JSON.parse(localStorage.getItem(k) || "[]"); const c = Array.isArray(list) ? list[0] : Object.values(list)[0];
        if (c) { c.advancement = { ...(c.advancement || {}), points: 12 }; localStorage.setItem(k, JSON.stringify(Array.isArray(list) ? list : { ...list, [c.id]: c })); } });
      await reload(u); await sheetTab(u, "advance"); },
      truth: "You have advancement points: press Purchase an advance and choose what to improve (one advance per adventure)." },
    // ---- the other screens ----
    { name: "Prep", async open(u) { await u.go("prep"); await u.waitFor("prep-tile", null, 2000); },
      truth: "Getting ready: your character card opens the sheet; tiles make a new or iconic or random character, a House, Settings, rules and lessons. To play, tap Play at the bottom." },
    { name: "Character — Overview", open: (u) => sheetTab(u, "overview"),
      truth: "Your character's overview: drive statements, ambition, details. Nothing to do; read it, or use the arrows/dots to see the other sections. Play at the bottom goes back to the story." },
    { name: "Character — Stats", open: (u) => sheetTab(u, "stats"), truth: "Skills, drives, focuses and talents: reference, nothing to do." },
    { name: "Character — Traits & assets", open: (u) => sheetTab(u, "traits"), truth: "Traits and assets: add or remove them as the story changes; nothing is required." },
    { name: "Character — Notes & log", open: (u) => sheetTab(u, "notes"), truth: "Your notes and the list of past rolls: write notes if you like; nothing is required." },
    { name: "Long efforts (tasks)", async open(u) { await u.go("tasks"); await u.waitFor("task-starter", null, 2000); },
      truth: "For something that takes several rolls: tap a starter (or Custom task) to make one, then record successes on it. Back to the story to return." },
    { name: "Rules library", async open(u) { await u.go("rules"); await u.wait(400); }, truth: "A reference: search or tap a rule to read it. Nothing to do." },
    { name: "Learn to play", async open(u) { await u.go("tutorial"); await u.wait(400); }, truth: "Lessons: pick a hero for the lessons, then start a lesson. Nothing you do here changes your game." },
    { name: "How to play", async open(u) { await u.go("play"); await u.wait(400); }, truth: "A checklist of a whole game (start, keep going, end well); each step's button does it. Tick steps as you go." },
    { name: "Settings", async open(u) { await u.go("settings"); await u.wait(400); }, truth: "Options: change only what you want; Back up or report a problem under Backup & data. Nothing is required." },
  ],
};
