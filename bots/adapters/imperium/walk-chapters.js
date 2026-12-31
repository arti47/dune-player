/* The walkthrough's chapters, in play order. Each step: do something a player would do, check the
   rule it touches, take a screenshot, and say in plain words what happened (W.snap). */
const H = require("./walkthrough");
const F = require("./flows");
const { chapter, snap, P, btn, click, tap, bot, go, closeDialogs, choose, fill, stored, num, ref } = H;

// ----- 1. First launch and the tutorial -----
async function firstLaunch(ctx, me) {
  chapter(ctx, "First launch", "Open the app for the first time and let it teach you the dice.");
  await ctx.act(me, "opens the app", async () => {
    await P(ctx).waitForSelector("[data-bot=confirm-ok]", { timeout: 4000 }).catch(() => null);
    await snap(ctx, "The app offers to teach you", "On a fresh install Imperium Player opens on a short welcome and asks if you would like to learn to play. Tap **Learn to play**. (Maybe later skips it; you can always find the lessons under Prep → Learn to play.)");
  });
  await ctx.act(me, "starts the tutorial", async () => {
    await click(ctx, bot(ctx, "confirm-ok"), "accept the tutorial");
    await snap(ctx, "Pick a teacher", "The tutorial plays on a throwaway copy of one of the book's iconic characters, so nothing you do here touches your real game. Pick anyone. This walkthrough picks **Thufir Hawat**, a Mentat.");
    await tap(ctx, /Thufir/, "pick Thufir Hawat");
    await snap(ctx, "Six short lessons", "Each lesson takes a few minutes. Do them in order the first time; a tick appears beside each one you finish.");
  });
  await ctx.act(me, "takes the first lesson", async () => {
    await click(ctx, btn(ctx, "Start"), "start the first lesson");
    for (let i = 0; i < 8; i++) {
      const next = btn(ctx, /^(Next|Finish)$/);
      if (!(await next.count())) break;
      const label = (await next.innerText()).trim();
      if (i === 2) await snap(ctx, "Your first test, with scripted dice", "The lesson rolls fixed dice so you always see the important cases: a die at or under your target number is a success, a natural 1 counts twice, and a 20 is a complication. These are the same rules the real dice use.", { rules: ["target-number", "die-success", "crit-natural-1"] });
      await click(ctx, next, `tap ${label} in the lesson`);
      if (label === "Finish") break;
    }
    await snap(ctx, "Lesson done", "Finished lessons get a tick. The other five cover Momentum, Threat and Determination; drives and statements; making a character; conflict; and ending scenes and adventures.");
  });
}

// ----- 2. Settings: what to switch on for solo play -----
async function settings(ctx, me) {
  chapter(ctx, "Set up for solo play", "Switch on the solo tools, the GM screen and the sourcebooks you own.");
  await ctx.act(me, "opens Settings", async () => {
    await go(ctx, "#/settings");
    await snap(ctx, "Settings, folded into groups", "Prep → Settings. Each group folds to one line; tap a group's title to open it. The app starts in the dark desert theme; Appearance switches it.");
  });
  await ctx.act(me, "switches on solo play and the GM screen", async () => {
    const fold = (key) => click(ctx, bot(ctx, "fold", { key }), `open the ${key} group`);
    const openIfShut = async (key, id) => { if (!(await P(ctx).locator(`#${id}`).isVisible().catch(() => false))) await fold(key); };
    await openIfShut("features", "tg-journal");
    for (const id of ["tg-journal", "tg-oracle", "tg-gmScreen"]) await P(ctx).locator(`#${id}`).check().catch((e) => ctx.find("stall", `Walkthrough: could not switch on ${id}`, e.message));
    await P(ctx).waitForTimeout(200);
    await P(ctx).locator("#tg-journal").scrollIntoViewIfNeeded();
    await snap(ctx, "Solo play, Meaning Tables, GM screen", "**Solo play** adds the solo oracle (yes/no answers) and the Chaos Factor; **Meaning Tables** adds a four-word idea generator; the **GM screen** gives you story hooks, enemy and planet generators and the NPC stat blocks. All three are homebrew helpers or GM tools, labelled as such; the rules of the game don't change.");
  });
  await ctx.act(me, "switches on the sourcebooks", async () => {
    const shown = await P(ctx).locator("#tg-greatGame").isVisible().catch(() => false);
    if (!shown) await click(ctx, bot(ctx, "fold", { key: "expansions" }), "open the Expansions group");
    for (const id of ["tg-sandAndDust", "tg-greatGame", "tg-powerAndPawns"]) await P(ctx).locator(`#${id}`).check().catch((e) => ctx.find("stall", `Walkthrough: could not switch on ${id}`, e.message));
    await P(ctx).waitForTimeout(200);
    await P(ctx).locator("#tg-greatGame").scrollIntoViewIfNeeded();
    await snap(ctx, "Sourcebooks on", "Switch on the books you own. **Sand and Dust** adds Fremen archetypes, talents and NPCs; **The Great Game** adds House skills, Wealth and the yearly House session; **Power and Pawns** adds court factions, Guild archetypes and six alternative drives. Each book's content appears only while its switch is on.");
  });
}

// ----- 3. The rules library and search -----
async function library(ctx, me) {
  chapter(ctx, "Look things up", "Every rule the app uses has a card in the Library, and the search finds screens, actions and rules.");
  await ctx.act(me, "opens the rules library", async () => {
    await go(ctx, "#/rules");
    await snap(ctx, "The rules library", "Prep → Rules library. Cards are grouped (Start here, Dice & tests, Conflict & scenes, Growth & gear, Arrakis, House) and fold to one line. Every number in them comes from the book's data, never typed twice.");
    const search = P(ctx).getByRole("searchbox").first();
    await fill(ctx, search, "Determination", "search the rules");
    await P(ctx).waitForTimeout(300);
    await snap(ctx, "Search opens every match", "Type in the search bar and every card that mentions the word opens. Here: Determination — its earn and spend rules, the cap of 3, and the cards that mention it.");
  });
  await ctx.act(me, "uses the app-bar search", async () => {
    await click(ctx, btn(ctx, "Search screens, actions and rules"), "open the app-bar search");
    await P(ctx).keyboard.type("momentum");
    await P(ctx).waitForTimeout(300);
    await snap(ctx, "Search from anywhere", "The magnifier in the app bar searches screens, quick actions (Roll, New character, End scene) and every rules card by title. Tap a card's name to open it.");
    await closeDialogs(ctx);
  });
}


// ----- 4. The House (core wizard + The Great Game numbers) -----
const charById = async (ctx, id) => { const l = await stored(ctx, "imperium.characters"); return (Array.isArray(l) ? l : Object.values(l || {})).find((c) => c.id === id); };
const modalBtn = (ctx, name) => P(ctx).locator(".modal-overlay").last().getByRole("button", { name, exact: true }).first();
const ph = (ctx, text) => P(ctx).getByPlaceholder(text).first();
async function house(ctx, me) {
  chapter(ctx, "Found your House", "Every character serves a noble House. Build it first: it is the group's home base, and its size sets how much Threat the GM starts with.");
  await ctx.act(me, "starts the House wizard", async () => {
    await go(ctx, "#/prep");
    await snap(ctx, "Prep", "The **Prep** tab holds everything you do before and between sessions: characters, the House, the GM screen, Settings and the Library.");
    await tap(ctx, /Create a House/, "open the House wizard");
    await fill(ctx, ph(ctx, "House name (e.g. House Varrick)"), "House Veyran", "name the House");
    await tap(ctx, /^House Minor/, "pick House Minor");
    const skills = { Understand: "7", Communicate: "6", Discipline: "6", Battle: "5", Move: "4" };
    for (const [s, v] of Object.entries(skills)) await choose(ctx, `${s} value`, v);
    await snap(ctx, "Step 1 · Type and House skills", "Name the House and pick its size: **Nascent, Minor, Major or Great**. The size sets its starting domains and the GM's starting Threat (a House Minor: 1 primary + 1 secondary domain, 1 Threat per player). With The Great Game on, you also spread the House skill array — 7/6/6/5/4 for a House Minor — over the five skills. House Veyran is a small, clever House: Understand 7.", { rules: ["creation-house"] });
    await click(ctx, bot(ctx, "wizard-next"), "go to Domains");
  });
  await ctx.act(me, "chooses domains", async () => {
    await choose(ctx, "Science tier", "primary");
    await choose(ctx, "Science subtype", "expertise");
    await choose(ctx, "Espionage tier", "secondary");
    await choose(ctx, "Espionage subtype", "understanding");
    await P(ctx).getByRole("combobox", { name: "Espionage tier" }).scrollIntoViewIfNeeded();
    await snap(ctx, "Step 2 · Domains", "Domains are what the House is known for. A **primary** domain is a near-monopoly; a **secondary** one is a field it is still growing in. Veyran's primary is **Science** (its scholars' expertise), its secondary **Espionage**. Once the count for each tier is reached, the other options grey out. With The Great Game on, each domain's subtype sets its yearly Resources and Wealth, totalled at the bottom.");
    await click(ctx, bot(ctx, "wizard-next"), "go to Homeworld");
  });
  await ctx.act(me, "describes the homeworld and banner", async () => {
    await fill(ctx, ph(ctx, "Homeworld name (e.g. Kaitain)"), "Tessaly IV", "name the homeworld");
    for (const l of ["Weather", "Habitation", "Crime rate", "Stance on crime", "Contentment", "Public wealth"])
      await P(ctx).getByRole("combobox", { name: l }).first().selectOption({ index: 2 }).catch((e) => ctx.find("stall", `Walkthrough: could not set ${l}`, e.message));
    await snap(ctx, "Step 3 · Homeworld", "Answer the book's questions about the House's world: weather, how people live, crime and how it is dealt with, how content people are, and how wealthy. They are prompts for the story, not numbers.");
    await click(ctx, bot(ctx, "wizard-next"), "go to Banner");
    await fill(ctx, ph(ctx, "e.g. A hawk over crossed blades"), "An open book under a lamp", "describe the crest");
    await fill(ctx, ph(ctx, "1–2 colours, e.g. crimson & bone"), "indigo & silver", "pick colours");
    await snap(ctx, "Step 4 · Banner", "Describe a crest and one or two colours in your own words. The app draws a pennant from them — try words like hawk, book, sword or sun, and ordinary colour names.");
    await click(ctx, bot(ctx, "wizard-next"), "go to Traits");
  });
  await ctx.act(me, "gives the House traits and roles", async () => {
    await choose(ctx, "Reputation examples", "Secretive");
    await snap(ctx, "Step 5 · House traits", "A House has two traits: one for its primary domain (filled in for you — Science) and one for its reputation. Pick one of the book's examples or write your own. In play, spending 1 Momentum lets a character use the House's traits for a scene.");
    await click(ctx, bot(ctx, "wizard-next"), "go to Roles");
    await fill(ctx, P(ctx).getByLabel("Ruler", { exact: true }).first(), "Baron Ilias Veyran", "name the Ruler");
    await fill(ctx, P(ctx).getByLabel("Spymaster", { exact: true }).first(), "Mistress Oriane", "name the Spymaster");
    await P(ctx).getByLabel("Ruler", { exact: true }).first().scrollIntoViewIfNeeded();
    await snap(ctx, "Step 6 · Roles", "Thirteen House roles, from Ruler to Warmaster. Fill in a character or an NPC for any of them; leave the rest empty. Your own character can take a role later, from the character wizard's last step.");
    await click(ctx, bot(ctx, "wizard-next"), "go to Enemies");
  });
  await ctx.act(me, "names an enemy", async () => {
    await fill(ctx, ph(ctx, "Rival House name (e.g. House Acturi)"), "House Corvane", "name the rival");
    await tap(ctx, "Roll Hatred & Reason", "roll the enemy tables");
    await snap(ctx, "Step 7 · Enemies", "A House Minor starts with **one** enemy (a Major with two, a Great House with three). Name the rival and roll the two d20 tables: **Hatred** (Dislike, Rival, Loathing or Kanly — Dislike makes dealings 1 step harder) and **Reason** (Competition, Debt, an ancient feud… or no reason at all).");
    await tap(ctx, "Add enemy", "add the enemy");
    const before = await stored(ctx, "imperium.house");
    await click(ctx, bot(ctx, "wizard-finish"), "establish the House");
    const h = await stored(ctx, "imperium.house");
    if (!h || before) await ctx.find("stall", "Walkthrough: the House was not saved", JSON.stringify(h).slice(0, 120));
    else await ctx.verify(me, "creation-house", ref.houseBuild(h, true));
    me.mem.houseType = h && h.type;
    await go(ctx, "#/prep");
    await snap(ctx, "House established", "The House is saved and shared by every character on this device. The referee checked it against the book: a House Minor with 1 primary and 1 secondary domain, one enemy, and House skills 7/6/6/5/4.", { rules: ["creation-house"] });
  });
}

// ----- 5. A year of House Management (The Great Game) -----
async function houseYear(ctx, me) {
  chapter(ctx, "A year in the life of the House", "With The Great Game on, the House tab runs the book's yearly House session one step at a time: News, Income, Event, Upkeep, Ventures, End of year.");
  const next = () => click(ctx, btn(ctx, /^Next/), "go to the next step");
  const wealth = async () => num((await stored(ctx, "imperium.house")).wealth);
  await ctx.act(me, "opens the House tab", async () => {
    await go(ctx, "#/house");
    await tap(ctx, "Begin House management", "begin House management");
    await snap(ctx, "The year begins: News", "Tap **Begin House management**. The strip at the top shows Status, Wealth and Resources; the dots below are the six steps of the year. Step 1, **News**, is the GM's: what happened in the Imperium this year.");
    await next();
  });
  await ctx.act(me, "collects income", async () => {
    const w0 = await wealth();
    await tap(ctx, "Collect income", "collect income");
    await snap(ctx, "Step 2 · Income", "Each domain earns Resources and Wealth by its tier and subtype; the total is added once a year. The button then greys out so it can't be collected twice.");
    if ((await wealth()) <= w0) await ctx.find("rules", "Collecting income did not raise Wealth", `${w0} → ${await wealth()}`);
    await next();
  });
  await ctx.act(me, "rolls for an event", async () => {
    await tap(ctx, "Roll for an event", "roll the event");
    await snap(ctx, "Step 3 · Event", "Roll a d20 on the column for the House's status. Low status means more crises; high status more opportunities. Most years are quiet.");
    await next();
  });
  await ctx.act(me, "pays upkeep", async () => {
    await P(ctx).getByRole("combobox", { name: "Military Power" }).first().selectOption({ index: 1 }).catch(() => null);
    await tap(ctx, /^Pay upkeep/, "pay upkeep");
    await snap(ctx, "Step 4 · Upkeep", "Choose how much the House spends on soldiers, on keeping the people loyal and on its nobles' lifestyle; high House skills cost upkeep too. Pay it once — the total comes off Wealth.");
    await next();
  });
  await ctx.act(me, "attempts a venture", async () => {
    await tap(ctx, "Attempt venture", "open a venture");
    await tap(ctx, "More dice", "buy a die");
    await snap(ctx, "Step 5 · A venture", "Ventures are the House's projects — build something, or win a boon. Each is a test of a House skill plus the leader's drive, like a character's test; you may buy extra dice with Wealth (5, then 10, then 15). Two ventures a year.");
    await tap(ctx, "Roll venture", "roll the venture");
    await snap(ctx, "The venture's result", "Successes at or under the target number count as usual (a 1 counts twice). A successful boon raises the House's Status by 1; a failed one lowers it.");
    await tap(ctx, "Apply result", "apply the venture");
    await next();
  });
  await ctx.act(me, "ends the year", async () => {
    await tap(ctx, "Roll Wealth theft", "roll for theft");
    await snap(ctx, "Step 6 · End of year", "Resources above the stockpile limit are lost, and a House holding 20+ Wealth risks some of it being stolen (a d20 roll). Then end the year: the next starts again at News.", { toasts: true });
    await tap(ctx, /^End year/, "end the year");
    await click(ctx, bot(ctx, "confirm-ok"), "confirm the end of the year");
    await snap(ctx, "Year 2", "The year counter moves on and the steps reset. The session log (folded at the bottom) keeps every income, event, upkeep and venture.");
  });
}

// ----- 6. Your character, by hand -----
const SKILL = { battle: "Battle", communicate: "Communicate", discipline: "Discipline", move: "Move", understand: "Understand" };
async function character(ctx, me) {
  chapter(ctx, "Make your character", "Eight steps in the book's order, then a review. This walkthrough builds **Corin Asheval**, a Mentat Strategist who serves House Veyran.");
  const next = (what) => click(ctx, bot(ctx, "wizard-next"), what);
  const byId = (id) => P(ctx).locator(`[id="${id}"]`).first();
  await ctx.act(me, "chooses a concept", async () => {
    await go(ctx, "#/prep");
    await tap(ctx, /^New character/, "open the character wizard");
    await tap(ctx, /^Mentat/, "pick the Mentat template");
    await snap(ctx, "Step 1 · Concept", "First, how to build: **Complete now** (all eight steps) or **Define in play** (start with only a concept and archetype and fill the rest in as play demands — we'll use that for a second character later). Then an optional **faction template**: Bene Gesserit, Fremen, Mentat, Spacing Guild or Suk (more with the sourcebooks on). A template gives a trait and a mandatory talent. Corin is a **Mentat**, a human computer.");
    await next("go to Archetype");
  });
  await ctx.act(me, "chooses an archetype", async () => {
    await tap(ctx, /^Strategist/, "pick Strategist");
    await snap(ctx, "Step 2 · Archetype", "The archetype is what the character does. It sets the **primary** skill (starts at 6) and **secondary** skill (5), gives a trait, and suggests two focuses, a talent and two drives. The archetypes the Mentat template suggests come first. A **Strategist**: Understand primary, Battle secondary.");
    await next("go to Skills");
  });
  await ctx.act(me, "spends five skill points", async () => {
    for (const [s, n] of [["Understand", 2], ["Battle", 1], ["Communicate", 1], ["Discipline", 1]])
      for (let i = 0; i < n; i++) await tap(ctx, `Increase ${s}`, `raise ${s}`);
    await snap(ctx, "Step 3 · Skills", "Every skill starts at 4; the primary at 6, the secondary at 5. Then spend **5 points**, none above 8. Corin: Understand 8, Battle 6, Communicate 5, Discipline 5, Move 4. A skill plus a drive is the **target number** you roll under.");
    await next("go to Focuses");
  });
  await ctx.act(me, "picks focuses", async () => {
    await choose(ctx, "Focus 3 skill", "understand");
    await choose(ctx, "Focus 3 name", "Deductive Reasoning");
    await choose(ctx, "Focus 4 skill", "discipline");
    await choose(ctx, "Focus 4 name", "Composure");
    await snap(ctx, "Step 4 · Focuses", "Four focuses — narrow specialities. With a focus that fits the test, any die at or under the **skill** (not just a 1) counts as two successes. The first two must be on the primary and secondary skills (the archetype's suggestions are filled in); the other two are free. The names come from the book's lists.");
    await next("go to Talents");
  });
  await ctx.act(me, "picks talents", async () => {
    await click(ctx, byId("mand-Mentat Discipline"), "take Mentat Discipline");
    await click(ctx, byId("tal-Master-at-Arms"), "take Master-at-Arms");
    await fill(ctx, P(ctx).getByRole("searchbox", { name: "Search talents" }).first(), "Bold", "search for Bold");
    await choose(ctx, "Bold — choose skill", "Understand");
    await tap(ctx, "Add", "add Bold (Understand)", true);
    await P(ctx).locator("[id='mand-Mentat Discipline']").scrollIntoViewIfNeeded();
    await snap(ctx, "Step 5 · Talents", "Three talents. The Mentat template **requires** one of its talents — Corin takes **Mentat Discipline** (one die counts as a 1 on a test using data). Then the archetype's **Master-at-Arms**, and **Bold (Understand)**: talents tied to a skill pick that skill, and can be taken again for another. Faction-only talents show only to members of that faction.");
    await next("go to Drives");
  });
  await ctx.act(me, "ranks drives and writes statements", async () => {
    await choose(ctx, "Swap Duty for another drive", "honor");
    await choose(ctx, "Honor value", "6");
    await choose(ctx, "Truth value", "5");
    await choose(ctx, "Justice value", "4");
    for (const d of ["Power", "Faith", "Honor"]) await P(ctx).getByRole("combobox", { name: `${d} example statements` }).first().selectOption({ index: 1 }).catch((e) => ctx.find("stall", `Walkthrough: no ${d} statement`, e.message));
    await P(ctx).getByRole("combobox", { name: "Power value" }).scrollIntoViewIfNeeded();
    await snap(ctx, "Step 6 · Drives and statements", "Five drives — what the character believes in — ranked **8/7/6/5/4**. The archetype suggests the top two (Power 8, Faith 7). With **Power and Pawns** on you may swap a standard drive for one of six others; Corin trades Duty for **Honor**. Write a **statement** for each drive rated 6+ (pick one of the book's examples, or write your own). A drive with an unchallenged statement is what lets you spend Determination.");
    await P(ctx).getByRole("textbox", { name: "Honor statement" }).scrollIntoViewIfNeeded().catch(() => null);
    await snap(ctx, "Statements", "Each statement says what the drive means to this character. The tips above them say what makes a good one: something you might be tested on, that could go wrong.");
    await next("go to Assets");
  });
  await ctx.act(me, "chooses assets", async () => {
    for (const a of ["Maula Pistol", "Shield (Full or Half)", "Informant"]) {
      await fill(ctx, P(ctx).getByRole("searchbox", { name: "Search assets" }).first(), a, `search for ${a}`);
      await click(ctx, byId(`as-${a}`), `take ${a}`);
    }
    await snap(ctx, "Step 7 · Assets", "Three assets, at least one **tangible** (a thing you can hold). Assets are gear, people and resources; some carry a Quality that adds to what they do. Corin: a Maula Pistol, a personal Shield, and an Informant who feeds him gossip.");
    await next("go to Finishing");
  });
  await ctx.act(me, "finishes the character", async () => {
    await fill(ctx, ph(ctx, "Character name"), "Corin Asheval", "name the character");
    await fill(ctx, ph(ctx, "e.g. Honourable, Ruthless, Secretive"), "Cold reckoner", "give a trait");
    await tap(ctx, /^Roll a Power ambition theme/, "roll an ambition theme");
    await choose(ctx, "House role", "advisor");
    await snap(ctx, "Step 8 · Finishing", "A name, a reputation trait, and an **Ambition**: a long-term goal tied to the highest drive (Power). The d20 beside a field rolls an idea — here one of the book's Power ambition themes. With a House saved, pick a role in it: Corin is House Veyran's **Advisor**.");
    await next("go to Review");
    await snap(ctx, "Review", "Everything on one page before saving. **Edit** jumps back to any section; the numbered dots at the top do the same.");
    await click(ctx, bot(ctx, "wizard-finish"), "create the character");
    const list = await stored(ctx, "imperium.characters");
    const c = Object.values(list || {}).find((x) => x.identity && x.identity.name === "Corin Asheval");
    if (!c) return ctx.find("stall", "Walkthrough: Corin was not saved", "");
    me.mem.heroId = c.id;
    await ctx.verify(me, "creation-character", ref.characterBuild(c, "understand", "battle"));
    await snap(ctx, "Corin's sheet", "The character opens on the **Overview**. The card at the top flips to show the back (ambition, statements, traits). The referee checked the build against the book: skills total 28 with none above 8, four focuses on the right skills, three talents, drives 8/7/6/5/4 with three statements, three assets with one tangible.", { rules: ["creation-character"] });
  });
}

// ----- 7. A tour of the sheet -----
async function sheetTour(ctx, me) {
  chapter(ctx, "Read your sheet", "The character screen has five sections; swipe sideways or use the arrows and dots.");
  const tab = async (t) => { await ctx.screen.tap("sheet-tab", { where: { tab: t } }); await P(ctx).waitForTimeout(250); await P(ctx).evaluate(() => window.scrollTo(0, 0)); };
  await ctx.act(me, "tours the sheet", async () => {
    await go(ctx, "#/sheet");
    await tab("stats");
    await snap(ctx, "Stats", "Skills and drives drawn as two compasses, then the numbers, focuses and talents. Tap a talent to read what it does.");
    await tab("traits");
    await snap(ctx, "Traits & assets", "Traits (from the archetype, the faction, your reputation — and later, complications) and assets. **Declaration** spends Determination to reveal a new trait; assets have a Quality and can be temporary or permanent (at most 5 permanent).");
    await tab("advance");
    await snap(ctx, "Advancement", "Advancement points and what they buy. We'll come back here at the end of the adventure.");
    await tab("notes");
    await snap(ctx, "Notes & log", "Free notes, the roll log, and **Save a copy of this sheet** — a readable text (Markdown) copy of the character that can be imported again on another device.");
    const dl = P(ctx).waitForEvent("download", { timeout: 4000 }).catch(() => null);
    await tap(ctx, /Save a copy of this sheet/, "export the sheet");
    const file = await dl;
    if (!file) await ctx.find("stall", "Walkthrough: Export sheet downloaded nothing", "");
    else me.mem.mdName = file.suggestedFilename();
    await tab("overview");
  });
}

// ----- 8. A supporting character, made in play -----
async function ally(ctx, me) {
  chapter(ctx, "An ally, made in play", "Corin won't be alone. **Tamsin Dray**, a House Veyran Protector, starts with only a concept and an archetype; the rest is filled in when play needs it — the book's *Creation in Play*.");
  await ctx.act(me, "starts an ally in play", async () => {
    await go(ctx, "#/prep");
    await tap(ctx, /^New character/, "open the wizard");
    await tap(ctx, /^Define in play/, "choose Define in play");
    await fill(ctx, ph(ctx, "Character name"), "Tamsin Dray", "name the ally");
    await snap(ctx, "Define in play", "Choose **Define in play** on step 1. Only two steps remain: the concept and the archetype. Skills start at the archetype's primary 7 and secondary 6 (the rest at 4), drives at 4.");
    await click(ctx, bot(ctx, "wizard-next"), "go to Archetype");
    await tap(ctx, /^Protector/, "pick Protector");
    await click(ctx, bot(ctx, "wizard-finish"), "start playing");
    const list = await stored(ctx, "imperium.characters");
    const t = Object.values(list || {}).find((x) => x.identity && x.identity.name === "Tamsin Dray");
    me.mem.allyId = t && t.id;
    const sk = t ? Object.values(t.skills).sort((a, b) => b - a).join("/") : "";
    await ctx.verify(me, "creation-in-play", t && t.creationInPlay && t.creationInPlay.active && sk === "7/6/4/4/4" ? [] : [{ type: "rules", message: `Creation in Play: skills should start 7/6/4/4/4, got ${sk}` }]);
    await snap(ctx, "Tamsin, incomplete", "The sheet shows the **Creation in Play** tracker: seven things left to define (a trait, three skills at 4/5/6, two focuses, two talents, four drives, an ambition, two assets), each a limited number of times. Until everything is defined her statements can't be challenged.", { rules: ["creation-in-play"] });
  });
  await ctx.act(me, "defines a drive in play", async () => {
    const det0 = (await charById(ctx, me.mem.allyId)).determination;
    const defs = P(ctx).getByRole("button", { name: "Define", exact: true });
    await click(ctx, defs.nth(4), "define a drive");   // trait · skills · focuses · talents · drives …
    await choose(ctx, "Drive", "duty");
    await choose(ctx, "Rating", "8");
    await fill(ctx, P(ctx).getByPlaceholder("A short belief this drive expresses"), "No one under my guard is lost.", "write the statement");
    await snap(ctx, "Define a drive", "When the story asks what Tamsin cares about, define a drive: pick its importance (8/7/6/5/4, each once). A drive rated 6 or more needs a statement — and writing one in play earns **1 Determination** at once.");
    await click(ctx, modalBtn(ctx, "Define"), "define the drive");
    const t = (await charById(ctx, me.mem.allyId));
    await ctx.verify(me, "determination-earn", t.determination === Math.min(3, det0 + 1) ? [] : [{ type: "rules", message: `Writing a statement in play: Determination ${det0} → ${t.determination}, the rules say ${Math.min(3, det0 + 1)}` }]);
    await snap(ctx, "Statement written, +1 Determination", "Duty 8 with its statement, and Determination went from 1 to 2. The other options stay open for later scenes.", { rules: ["determination-earn"] });
    await click(ctx, P(ctx).getByRole("button", { name: "Define", exact: true }).nth(1), "define a skill");
    await choose(ctx, "Skill", "discipline");
    await choose(ctx, "Rating", "6");
    await click(ctx, modalBtn(ctx, "Define"), "define the skill");
  });
}

// ----- 9. The GM screen -----
async function gmTools(ctx, me) {
  chapter(ctx, "The GM screen", "Playing solo, you are also the GM. The GM screen holds the GM's pools and tables.");
  await ctx.act(me, "seeds starting Threat", async () => {
    await go(ctx, "#/gm");
    const b = await ctx.screen.read("gm-seed-threat");
    const players = num(b && b.players);
    await ctx.screen.tap("gm-seed-threat");
    await click(ctx, bot(ctx, "confirm-ok"), "confirm the Threat");
    const threat = num((await stored(ctx, "imperium.pools")).threat);
    const want = ref.houseStartingThreat(me.mem.houseType, players);
    await ctx.verify(me, "threat-start", threat === want ? [] : [{ type: "rules", message: `Starting Threat ${threat}, the rules say ${want} (House ${me.mem.houseType}: ${ref.HOUSE.threat[me.mem.houseType]} per player × ${players})` }]);
    await snap(ctx, "Starting Threat", `**Threat** is the GM's pool for making trouble. An adventure starts with Threat set by the House's size — a House Minor gives **1 per player** (without a House the book's rule of thumb is 2 per player). With ${players} characters on this device that's ${want}.`, { rules: ["threat-start"] });
  });
  await ctx.act(me, "rolls the GM tables", async () => {
    await ctx.screen.tap("hook-roll");
    await P(ctx).waitForTimeout(200);
    await P(ctx).locator("[data-bot=hook-roll]").scrollIntoViewIfNeeded();
    await snap(ctx, "Story Hook Generator", "The book's d20 Story Hook table: a Plot, a Goal, a Location, a Hazard and a Character. Roll one to spark an adventure.");
    await tap(ctx, "Roll an enemy", "roll an enemy");
    await tap(ctx, "Generate a planet", "generate a planet");
    await P(ctx).getByRole("button", { name: "Generate a planet" }).scrollIntoViewIfNeeded();
    await snap(ctx, "Enemy and planet generators", "Roll a rival House's Hatred and Reason, or (with The Great Game) a planet's type, allegiance, military power and population.");
    await fill(ctx, P(ctx).getByRole("searchbox", { name: "Search NPCs" }).first(), "sardaukar", "search the compendium");
    await P(ctx).waitForTimeout(200);
    await P(ctx).locator("[data-bot=npc-entry]").first().click().catch(() => null);
    await P(ctx).locator("[data-bot=npc-entry]").first().scrollIntoViewIfNeeded().catch(() => null);
    await snap(ctx, "The NPC compendium", "Every stat block from the book — 25 archetypes and 12 iconic characters — plus the sourcebooks' NPCs when they're on. Search, then tap one to open its skills, drives, focuses and talents.");
  });
}

// ----- 10. The first scene -----
async function become(ctx, me, name) { me.mem.name = name; return F.becomes(ctx, me); }
async function scene(ctx, me) {
  chapter(ctx, "Set the scene", "Play happens in scenes: one place, one time, one cast. The **Play** tab is the scene screen.");
  await ctx.act(me, "frames a scene from a Story Hook", async () => {
    await become(ctx, me, "Corin Asheval");
    await F.toPlay(ctx, me);
    await snap(ctx, "No scene yet", "With no scene open, Play sets the scene in three steps. First the keywords: **where are you, who is here, what is at stake, and what is in the way?** Type answers, roll the d20 beside a field for an idea, or start from the book's Story Hook table.");
    await ctx.screen.tap("scene-hook");
    await P(ctx).waitForTimeout(250);
    await snap(ctx, "From a Story Hook", "**Start from a Story Hook** fills all four from the d20 table; the Hazard goes in *in the way*. Beginning the scene also records the hook's plot as an open thread and its character and place in your notes.");
    await ctx.screen.tap("scene-join");
    await P(ctx).waitForTimeout(200);
    await snap(ctx, "The opening", "Step 2: **Join them for me** writes the keywords into an opening (where you are → who is there → what you want → what is in the way). Edit it into your own words; it becomes the first line of the story.");
    await ctx.screen.tap("scene-begin-check");
    await P(ctx).waitForTimeout(300);
    await snap(ctx, "The scene is open", "Solo, **Begin scene** first rolls the scene check (a homebrew solo tool): it rolls a d10 against the Chaos Factor: the scene may go as framed, be *altered*, or be *interrupted* by a random event. Above the story: the scene header, the threads at stake, and who is here.");
  });
  await ctx.act(me, "asks the oracle and writes", async () => {
    await ctx.screen.tap("choice", { where: { choice: "ask" } });
    await ctx.screen.waitFor("ask-tier", null, 1000);
    await ctx.screen.type("ask-question", "Is the courier already here?");
    const tiers = await ctx.screen.all("ask-tier");
    await snap(ctx, "Ask a yes/no question", "Solo, the **oracle** stands in for a GM's answer. Ask a yes/no question and say how likely it is; the odds shift with the Chaos Factor. Doubles add a twist. (Homebrew, labelled as such.)");
    const t = tiers[2] || tiers[0];
    await ctx.verify(me, "homebrew-oracle-odds", num(t.chance) >= 5 && num(t.chance) <= 95 ? [] : [{ type: "invariant", message: `Oracle odds ${t.chance}%` }]);
    await ctx.screen.tap("ask-tier", { where: { tier: t.tier } });
    await P(ctx).waitForTimeout(250);
    await ctx.screen.tap("choice", { where: { choice: "spark" } });
    await P(ctx).waitForTimeout(250);
    await snap(ctx, "Meaning Tables", "Stuck for what happens next? **Spark** rolls four homebrew word tables — an action, a descriptor, an event and a piece of Dune lore. Tap a lore word for a one-line reminder. **Add to scene** drops the words into the story.");
    await tap(ctx, "Add to scene", "add the spark");
    await closeDialogs(ctx);
    await ctx.screen.tap("choice", { where: { choice: "write" } });
    await ctx.screen.waitFor("note-text", null, 800);
    await ctx.screen.type("note-text", "The courier is late. Corin counts the guards on the gallery twice, and gets two different numbers.");
    await ctx.screen.tap("note-add");
    await P(ctx).waitForTimeout(250);
    await snap(ctx, "The story so far", "Everything lands in one running story: the oracle's answer, the spark, and your own lines. **Write** adds prose; nothing has to be rolled until something is risky.");
  });
}

// ----- 11. Rolling dice -----
const STMT = new Set(["power", "faith", "honor"]);
async function rollTest(ctx, me, { skill, drive, diff, focus, action, setup, before: beforeShot }) {
  await F.toPlay(ctx, me);
  const before = await F.pools3(ctx);
  await ctx.screen.tap("verb", { where: { skill } });
  if (!(await ctx.screen.waitFor("ritual-drive", null, 1500))) { await ctx.find("stall", "Walkthrough: the roll steps did not open", ""); return null; }
  if (action) await ctx.screen.type("ritual-action", action);
  const dr = await ctx.screen.read("ritual-drive", { drive });
  me.mem.lastDriveRating = dr ? num(dr.rating) : null;
  await ctx.screen.tap("ritual-drive", { where: { drive } });
  await ctx.screen.tap("ritual-diff", { where: { value: diff } });
  if (focus) { const f = await ctx.screen.read("ritual-focus"); if (f && f.on !== "yes") await ctx.screen.tap("ritual-focus"); }
  if (beforeShot) await beforeShot();
  if (setup) {
    await ctx.screen.tap("ritual-more");
    await ctx.screen.waitFor("roll-go", null, 1500);
    if (await ctx.screen.has("roll-adv-chip")) await ctx.screen.tap("roll-adv-chip");
    else { const a = await ctx.screen.read("roll-adv"); if (a && a.open !== "yes") await ctx.screen.tap("roll-adv"); }
    await setup();
    await ctx.screen.tap("roll-go");
  } else await ctx.screen.tap("ritual-go");
  if (!(await ctx.screen.waitFor("roll-result", null, 2000))) { await ctx.find("stall", "Walkthrough: no roll result", ""); return null; }
  return { before, res: await checkRoll(ctx, me, drive) };
}
async function checkRoll(ctx, me, drive) {
  const res = await ctx.screen.read("roll-result");
  const opp = !!res.opposed, comp = num(res.comp) < 20, assists = !!res.assists, traits = num(res.traitsNeg) + num(res.traitsPos) > 0;
  if (me.mem.lastDriveRating != null) await F.verify(ctx, me, "target-number", num(res.tn) === num(res.rating) + me.mem.lastDriveRating ? [] : [{ type: "rules", message: `Target number ${res.tn}, the rules say ${res.rating} + ${me.mem.lastDriveRating}` }]);
  await F.verify(ctx, me, F.rollIds(res), ref.roll(res));
  await F.verify(ctx, me, F.extrasIds(res), ref.rollExtras(res, { statement: STMT.has(drive) }));
  await F.verify(ctx, me, ["difficulty-pass", traits && "trait-difficulty", opp && "opposed-test", opp && res.passed !== "yes" && "opposed-shortfall", comp && "complication-range", assists && "assist"], ref.rollDifficulty(res));
  return res;
}
async function applyRoll(ctx, me, before, res) {
  await ctx.screen.tap("roll-apply");
  await P(ctx).waitForTimeout(250);
  await F.toPlay(ctx, me);
  const after = await F.pools3(ctx);
  if (!res.opposed) await F.verify(ctx, me, ["momentum-extra", num(res.bought) > 0 && (res.buyWith === "threat" ? "buy-dice-threat" : "buy-dice-cost"), res.auto1 === "yes" && "determination-auto1", num(res.rerolls) > 0 && "determination-reroll"], ref.poolsAfterRoll(before, after, res));
  return after;
}
async function dice(ctx, me) {
  chapter(ctx, "Roll the dice", "Roll only when the outcome is uncertain and something is at stake. Every roll goes through the same three questions — what are you doing, why does it matter, how hard is it.");
  await ctx.act(me, "makes a first test", async () => {
    const r = await rollTest(ctx, me, { skill: "understand", drive: "power", diff: 2, focus: true, action: "spot the forged seal on the courier's pass",
      before: async () => snap(ctx, "What, why, how hard", "Tap a verb — **Figure out** is Understand. Say exactly what you're trying. Pick the **drive** that makes it matter (Power: Corin wants the advantage); the target number is skill + drive, 8 + 8 = **16**. The GM (you, solo) sets the **Difficulty**: 2, Challenging. A fitting **focus** (Deductive Reasoning) makes any die ≤ 8 count twice.", { rules: ["target-number"] }) });
    if (!r) return;
    await snap(ctx, "The result", `Roll 2d20. Each die at or under 16 is a success; with the focus a die at or under 8 is two; a 1 is always two; a 20 is a complication. Meet the Difficulty to succeed — every success beyond it becomes **Momentum** for the group. Here: [${r.res.dice}] → ${r.res.successes} successes, ${r.res.passed === "yes" ? `success, +${r.res.momentum} Momentum` : "a failure"}. The referee recounted it from the book.`, { rules: F.rollIds(r.res).filter(Boolean) });
    await applyRoll(ctx, me, r.before, r.res);
    await snap(ctx, "Into the story", `**Apply** writes the roll into the story as a sentence${r.res.passed === "yes" ? " and adds the Momentum to the group pool (it holds at most 6)" : "; a failure earns nothing, but the story goes on — failing forward is part of the game"}. Under the newest roll: **Say what happened** adds your own line.`);
  });
  await ctx.act(me, "buys dice with Threat and uses Bold", async () => {
    const r = await rollTest(ctx, me, { skill: "understand", drive: "faith", diff: 3, action: "work out which guard was bribed",
      setup: async () => {
        await ctx.screen.tap("roll-buy", { where: { dir: "up" } });
        await ctx.screen.choose("roll-buy-with", "threat");
        await P(ctx).locator("#roll-tauto1").check().catch((e) => ctx.find("stall", "Walkthrough: no Mentat Discipline toggle", e.message));
        await P(ctx).waitForTimeout(150);
        await P(ctx).locator("[data-bot=roll-buy]").first().scrollIntoViewIfNeeded();
        await snap(ctx, "More options", "**More options** opens the full roll. **Buy dice**: up to 3 extra d20s, costing 1, 2 and 3 Momentum — or the same amount added to the GM's **Threat**. Corin buys one with Threat. Talents that change the roll appear here when they apply: **Mentat Discipline** makes one die count as a 1 on a test using data.", { rules: ["buy-dice-cost", "buy-dice-threat"] });
      } });
    if (!r) return;
    let res = r.res;
    const mentatOne = String(res.dice).split(",").map(Number).includes(1);
    await ctx.verify(me, "talent-mentat-discipline", mentatOne ? [] : [{ type: "rules", message: "Mentat Discipline: no die shows a 1" }]);
    const boldBtn = P(ctx).getByRole("button", { name: /Bold/ }).first();
    if (await boldBtn.count()) {
      const dice = String(res.dice).split(",").map(Number);
      const k = dice.findIndex((d) => d !== 1 && d > num(res.tn)) >= 0 ? dice.findIndex((d) => d !== 1 && d > num(res.tn)) : dice.findIndex((d) => d !== 1);
      await ctx.screen.tap("roll-die", { where: { index: k } });
      await snap(ctx, "A free re-roll from Bold", `Three dice: two plus the one bought with Threat, and one already a 1 from Mentat Discipline. **Bold (Understand)** gives a free re-roll of one die when you bought dice with Threat on an Understand test — select a die, then tap it.`);
      await click(ctx, boldBtn, "use Bold");
      const res2 = await checkRoll(ctx, me, "faith");
      const d2 = String(res2.dice).split(",").map(Number);
      await ctx.verify(me, "talent-bold", d2.filter((d, i) => i !== k && d !== dice[i]).length === 0 ? [] : [{ type: "rules", message: `Bold re-rolled more than one die: [${dice}] → [${d2}]` }]);
      res = res2;
    }
    await snap(ctx, "Bought die, talents used", `[${res.dice}] against TN ${res.tn}: ${res.successes} successes at Difficulty 3 — ${res.passed === "yes" ? `success, +${res.momentum} Momentum` : "failure"}. The bought die cost the GM-side ${res.cost} Threat.`);
    await applyRoll(ctx, me, r.before, res);
  });
  await ctx.act(me, "gets help and leans on a trait", async () => {
    const r = await rollTest(ctx, me, { skill: "communicate", drive: "honor", diff: 2, action: "talk the steward into opening the archive",
      setup: async () => {
        await choose(ctx, "Add assistant", me.mem.allyId);
        await choose(ctx, "Assist skill", "communicate");
        await P(ctx).locator("[id^=roll-tr-]").nth(2).check().catch((e) => ctx.find("stall", "Walkthrough: no trait toggle", e.message));
        await choose(ctx, "Complication range", "risky");
        await P(ctx).getByRole("combobox", { name: "Add assistant" }).scrollIntoViewIfNeeded().catch(() => null);
        await snap(ctx, "Assist, trait, complication range", "Three more things a roll can carry. An **assist**: Tamsin rolls one d20 against her own skill + drive, and her successes count **only if Corin scores at least one**. A **trait** that helps makes the test one step easier (Cold reckoner, −1); a harmful one, one harder. And the GM may widen the **complication range** when things are risky — *Risky* means a 19 or 20 is a complication.", { rules: ["assist", "trait-difficulty", "complication-range"] });
      } });
    if (!r) return;
    await snap(ctx, "Assisted roll", `Corin [${r.res.dice}], Tamsin's assist die below. ${r.res.successes} successes at Difficulty ${r.res.diff} (2, −1 for the trait) — ${r.res.passed === "yes" ? "success" : "failure"}${num(r.res.complications) ? `, with ${r.res.complications} complication(s)` : ""}.`);
    await applyRoll(ctx, me, r.before, r.res);
  });
  await ctx.act(me, "makes an opposed test", async () => {
    const r = await rollTest(ctx, me, { skill: "discipline", drive: "power", diff: 1, action: "keep a straight face under the steward's questions",
      setup: async () => {
        await P(ctx).locator("#roll-opp").check();
        await P(ctx).waitForTimeout(150);
        await tap(ctx, "More defender successes", "set the defender's successes");
        await tap(ctx, "More defensive assets", "add a defensive asset");
        await P(ctx).locator("#roll-opp").scrollIntoViewIfNeeded();
        await snap(ctx, "Opposed test", "When someone resists, the **defender rolls first**. Their successes — plus 1 for each defensive asset — become your Difficulty. Enter them by hand (as here: 1 success + 1 asset = Difficulty 2), or pick another character to roll. **A tie goes to the active character.** If you fail, the defender gains the shortfall as Momentum.", { rules: ["opposed-test"] });
      } });
    if (!r) return;
    await snap(ctx, "Opposed result", `[${r.res.dice}] → ${r.res.successes} against Difficulty ${r.res.diff}: ${r.res.passed === "yes" ? "Corin holds his nerve." : `he cracks; the steward banks ${r.res.shortfall} Momentum.`}`, { rules: r.res.passed === "yes" ? ["opposed-test"] : ["opposed-test", "opposed-shortfall"] });
    await applyRoll(ctx, me, r.before, r.res);
  });
  await ctx.act(me, "complies with a drive statement", async () => {
    await go(ctx, "#/sheet");
    await ctx.screen.tap("sheet-tab", { where: { tab: "overview" } });
    const c0 = await charById(ctx, me.mem.heroId);
    await ctx.screen.tap("stmt-comply", { where: { drive: "faith" } });
    await ctx.screen.waitFor("prompt-input", null, 800);
    await ctx.screen.type("prompt-input", "Shaken faith");
    await snap(ctx, "The GM offers Determination", "Determination is earned when a **drive statement gets in the way**. The GM (you) offers a point; accept it and either **comply** — do what the statement says and take a complication now — or **challenge** it and cross it out. Corin's faith says *certainty where others might doubt*; he follows it into a trap and is **Shaken**.", { rules: ["determination-earn"] });
    await ctx.screen.tap("prompt-ok");
    await P(ctx).waitForTimeout(200);
    const c1 = await charById(ctx, me.mem.heroId);
    await ctx.verify(me, "determination-earn", c1.determination === Math.min(3, c0.determination + 1) && c1.traits.some((t) => t.negative && t.name === "Shaken faith") ? [] : [{ type: "rules", message: `Comply: Determination ${c0.determination} → ${c1.determination}, the rules say +1 (cap 3), plus a complication` }]);
  });
  await ctx.act(me, "fails a hard test and pushes", async () => {
    const r = await rollTest(ctx, me, { skill: "move", drive: "power", diff: 5, action: "scale the archive wall in the dark",
      setup: async () => {
        const g = await ctx.screen.read("roll-auto1");
        await F.verify(ctx, me, "determination-gate", ref.determinationGate({ shownEligible: g && g.eligible === "yes", statement: true, det: num(g && g.det) }));
        await P(ctx).locator("#roll-auto1").check();
        await P(ctx).waitForTimeout(100);
        await snap(ctx, "Spend Determination before the roll", "**Determination** (at most 3) is spent when a drive statement backs the action — Power: *Power must be used wisely and cleverly*. Before rolling, 1 point makes one die a **natural 1**. Without a statement on the chosen drive the box is greyed out.", { rules: ["determination-gate", "determination-auto1"] });
      } });
    if (!r) return;
    let res = r.res;
    if (res.passed !== "yes" && res.canReroll === "yes") {
      const dice = String(res.dice).split(",").map(Number);
      const miss = dice.map((d, i) => (d > num(res.tn) ? i : -1)).filter((i) => i >= 0);
      for (const i of miss) await ctx.screen.tap("roll-die", { where: { index: i } });
      await snap(ctx, "Re-roll with Determination", "Difficulty 5 (Epic) is a lot for two dice. After the roll, another point of Determination **re-rolls any dice you pick**; the others keep their faces. Tap the misses, then **Re-roll selected**.");
      await ctx.screen.tap("roll-reroll");
      await P(ctx).waitForTimeout(150);
      const res2 = await checkRoll(ctx, me, "power");
      await F.verify(ctx, me, "determination-reroll", ref.rerollKept(dice, String(res2.dice).split(",").map(Number), miss));
      res = res2;
    }
    if (res.passed !== "yes" && (await ctx.screen.has("roll-sac"))) {
      await snap(ctx, "Still short", `[${res.dice}]: ${res.successes} of 5. A failed test at Difficulty 3 or more earns an **advancement point** (shown on the result). And any failure can be turned around:`, { rules: ["earn-failure"] });
      await ctx.screen.check("roll-sac", true);
      await P(ctx).waitForTimeout(120);
      res = await checkRoll(ctx, me, "power");
      await snap(ctx, "Succeed at a cost", "**Succeed at a cost**: take the bare success (exactly the Difficulty, no Momentum) and accept one more **complication**. Corin is over the wall — but something went wrong on the way.", { rules: ["succeed-at-cost"] });
    }
    me.mem.failEarn = (me.mem.failEarn || 0) + (num(res.earn) || 0);
    await applyRoll(ctx, me, r.before, res);
    if (await ctx.screen.has("name-complication")) {
      await ctx.screen.tap("name-complication");
      if (await ctx.screen.waitFor("prompt-input", null, 800)) {
        await ctx.screen.type("prompt-input", "Torn sleeve");
        await snap(ctx, "Name the complication", "A complication becomes a **negative trait** on the character — a sprained wrist, a torn sleeve someone will notice. It makes the tests it touches one step harder until it's dealt with.");
        await ctx.screen.tap("prompt-ok");
        await P(ctx).waitForTimeout(150);
      }
    }
    await snap(ctx, "The story so far", "Every roll reads as a sentence in the story, with the dice, successes and what changed underneath.", { full: false });
  });
}

// ----- 12. Statements under pressure -----
async function statements(ctx, me) {
  chapter(ctx, "Statements under pressure", "Challenge a statement, recover it two ways, and spend Determination on a Declaration.");
  const hero = () => charById(ctx, me.mem.heroId);
  const overview = async () => { await go(ctx, "#/sheet"); await ctx.screen.tap("sheet-tab", { where: { tab: "overview" } }); await P(ctx).waitForTimeout(150); };
  await ctx.act(me, "challenges a statement", async () => {
    await overview();
    const c0 = await hero();
    await ctx.screen.tap("stmt-challenge", { where: { drive: "honor" } });
    await P(ctx).waitForTimeout(200);
    const c1 = await hero();
    await ctx.verify(me, "determination-earn", c1.driveStatements.honor.challenged && c1.determination === Math.min(3, c0.determination + 1) ? [] : [{ type: "rules", message: `Challenge: Determination ${c0.determination} → ${c1.determination}, the rules say +1, and the statement crossed out` }]);
    await P(ctx).locator("[data-bot=stmt-recover]").first().scrollIntoViewIfNeeded();
    await snap(ctx, "Challenge", "This time Corin **challenges** his Honor statement (*never kill an unarmed foe*) — he does it anyway. He takes the GM's point of Determination and the statement is crossed out: until it's recovered he can't spend Determination on Honor.", { rules: ["determination-earn"] });
  });
  await ctx.act(me, "makes a Declaration", async () => {
    await ctx.screen.tap("sheet-tab", { where: { tab: "traits" } });
    await tap(ctx, "Declaration", "open Declaration");
    await fill(ctx, P(ctx).getByPlaceholder("e.g. Hidden passage, Ally in the guard, Exposed weakness"), "Ally in the archive guard", "name the trait");
    await snap(ctx, "Declaration", "Spend 1 Determination to **declare something true** — create (or change, or remove) a trait. A statement must support it; Corin's Power statement does.", { rules: ["determination-declaration"] });
    const c0 = await hero();
    await click(ctx, modalBtn(ctx, "Declare (−1 Det)"), "declare");
    const c1 = await hero();
    await ctx.verify(me, "determination-declaration", c1.determination === c0.determination - 1 && c1.traits.some((t) => t.name === "Ally in the archive guard") ? [] : [{ type: "rules", message: `Declaration: Determination ${c0.determination} → ${c1.determination}, the rules say −1, and a new trait` }]);
  });
  await ctx.act(me, "recovers statements", async () => {
    await overview();
    await ctx.screen.tap("stmt-recover", { where: { drive: "honor" } });
    await P(ctx).waitForTimeout(200);
    await snap(ctx, "Recover a statement", "A challenged statement comes back after a quiet scene of reflection, or between adventures. Two ways: **write a new statement** (the drive keeps its rating), or **lower the drive by 1 and raise the next-lowest by 1**. The statement stays only if the drive is still 6 or more — and a drive that rises to 6 needs a statement of its own.", { rules: ["statement-recovery"] });
    const c0 = await hero();
    const promoted = P(ctx).getByRole("textbox", { name: /^New .* statement$/ });
    if (await promoted.count()) await fill(ctx, promoted.first(), "The truth is a weapon; keep it sharp.", "write the promoted statement");
    await click(ctx, P(ctx).locator(".modal-overlay").last().getByRole("button", { name: /^−1 Honor/ }), "shift the drives");
    const c1 = await hero();
    const hon = c1.drives.honor, tru = c1.drives.truth;
    await ctx.verify(me, "statement-recovery", hon === c0.drives.honor - 1 && tru === c0.drives.truth + 1 && !(c1.driveStatements.honor && hon < 6) && (tru < 6 || (c1.driveStatements.truth && c1.driveStatements.truth.text)) ? [] : [{ type: "rules", message: `Recover by shifting: Honor ${c0.drives.honor} → ${hon}, Truth ${c0.drives.truth} → ${tru}` }]);
    await snap(ctx, "Drives shifted", `Honor drops ${c0.drives.honor} → ${hon} and loses its statement; Truth rises ${c0.drives.truth} → ${tru} and gains one. The drives still read 8/7/6/5/4.`, { rules: ["statement-recovery"] });
    // The other route: challenge Faith (earning a point), then recover it with a new statement.
    await overview();
    await ctx.screen.tap("stmt-challenge", { where: { drive: "faith" } });
    await P(ctx).waitForTimeout(150);
    await ctx.screen.tap("stmt-recover", { where: { drive: "faith" } });
    await fill(ctx, P(ctx).getByRole("textbox", { name: "New statement" }).first(), "Faith is a tool; I keep it oiled and out of sight.", "write the new statement");
    await snap(ctx, "Or write a new statement", "Faith goes the other way: challenged again (another point of Determination), then recovered by **writing a new statement**. The rating stays 7.", { rules: ["statement-recovery"] });
    const f0 = (await hero()).drives.faith;
    await click(ctx, modalBtn(ctx, "Recover with new statement"), "recover with a new statement");
    const c2 = await hero();
    await ctx.verify(me, "statement-recovery", c2.drives.faith === f0 && !c2.driveStatements.faith.challenged && /oiled/.test(c2.driveStatements.faith.text) ? [] : [{ type: "rules", message: "Recover with a new statement: the drive should keep its rating and the new statement replace the old" }]);
  });
}

// ----- 13. A fight -----
async function fight(ctx, me) {
  chapter(ctx, "A fight", "Conflicts are opposed tests, one action per turn, with the initiative passing between sides. A Sardaukar finds Corin in the archive.");
  const hero = () => charById(ctx, me.mem.heroId);
  await ctx.act(me, "starts a duel", async () => {
    await F.toPlay(ctx, me);
    await ctx.screen.tap("cast-add");
    await ctx.screen.waitFor("npc-entry", null, 1500);
    await P(ctx).locator("[data-bot=npc-entry][data-bot-name='Sardaukar']").first().click();
    await ctx.screen.tap("npc-pick", { where: { name: "Sardaukar" } });
    await P(ctx).waitForTimeout(200);
    await ctx.screen.tap("cast", { where: { name: "Sardaukar" } });
    await ctx.screen.waitFor("fight-type", null, 1500);
    await snap(ctx, "Someone is here", "Add someone to the scene from the compendium; tap their name for their stat block. **Fight** offers the five kinds of conflict — Dueling, Skirmish, Warfare, Espionage, Intrigue — which differ in scale and in the skills used to attack and defend.");
    await ctx.screen.tap("fight-type", { where: { type: "duel" } });
    await ctx.screen.waitFor("fighter", null, 2000);
    const cf = (await ctx.screen.all("fighter")).find((f) => f.npc === "no");
    const hb = await charById(ctx, me.mem.heroId);
    if (cf) await ctx.verify(me, "defeat-requirement-pc", ref.defeatRequirement({ req: num(cf.req), rating: hb.skills.battle }));
    await snap(ctx, "The conflict board", "Each side gets a card; each fighter a defeat bar, **Attack**, **Take turn** and **Keep** (the initiative). Corin's defeat requirement starts at his Battle skill, 6; a Notable or Major NPC has a track too, a Minor one falls to a single hit.");
  });
  const fighters = () => ctx.screen.all("fighter");
  const corin = async () => (await fighters()).find((f) => f.npc === "no");
  const npc = async () => (await fighters()).find((f) => f.npc === "yes");
  await ctx.act(me, "keeps the initiative, then attacks", async () => {
    let c = await corin();
    // Corin first does something else (he draws his blade and moves) and keeps the initiative for 2.
    const before = await F.pools3(ctx);
    const con = await ctx.screen.read("conflict");
    await ctx.screen.check("fighter-keep", true, { where: { id: c.id } });
    await ctx.screen.tap("fighter-turn", { where: { id: c.id } });
    await P(ctx).waitForTimeout(200);
    const after = await F.pools3(ctx);
    const con2 = await ctx.screen.read("conflict");
    await F.verify(ctx, me, "keep-initiative-cost", ref.keepCost({ before, after }));
    const k2 = await ctx.screen.read("fighter-keep", { id: c.id });
    await ctx.verify(me, "keep-initiative-twice", k2 && !k2.disabled ? [{ type: "rules", message: "Keep the Initiative can be ticked again right after keeping it" }] : []);
    await F.verify(ctx, me, "turn-passing", ref.turnPassed({ sideBefore: con.side, actorSide: c.side, kept: true, sideAfter: con2.side }));
    await snap(ctx, "Keep the Initiative", "One action per turn: Corin draws and closes in (**Take turn**). After a turn the initiative passes to the other side — unless you **Keep the Initiative** for 2 Momentum (or 2 Threat to the GM if the pool is short). Then an ally acts next at +1 Difficulty, or, solo, Corin's side goes again. Never twice in a row.", { rules: ["keep-initiative-cost", "turn-passing"] });
    c = await corin();
    await ctx.screen.tap("fighter-attack", { where: { id: c.id } });
    await ctx.screen.waitFor("atk-def-roll", null, 1500);
    await ctx.screen.tap("atk-def-roll");
    await P(ctx).waitForTimeout(150);
    await snap(ctx, "Attack: the defender rolls first", "An attack is an opposed test. The **defender rolls first**; their successes (+1 per defensive asset in their zone) are the attacker's Difficulty.", { rules: ["opposed-test", "attack-defence-assets"] });
    await ctx.screen.tap("atk-roll");
    await P(ctx).waitForTimeout(150);
    const def = await ctx.screen.read("atk-def"), atk = await ctx.screen.read("atk-atk"), res = await ctx.screen.read("atk-resolve");
    await F.verify(ctx, me, ["opposed-test", res.hit === "yes" && "attack-hit-score"], ref.attack({ def, atk, res: { ...res, quality: 0 } }));
    await snap(ctx, "Attack: Corin rolls", `Then the attacker rolls; a **tie goes to the attacker**. ${res.hit === "yes" ? `A hit scores **2 + the weapon's Quality** on the target's defeat track: ${res.score}.` : `A miss: the defender banks the shortfall (${res.shortfall}) as Momentum — for an NPC, that goes to Threat.`} Applying it ends Corin's turn.`, { rules: ["attack-hit-score"] });
    const con3 = await ctx.screen.read("conflict");
    await ctx.screen.tap("atk-apply");
    await P(ctx).waitForTimeout(200);
    const con4 = await ctx.screen.read("conflict");
    await F.verify(ctx, me, "turn-passing", ref.turnPassed({ sideBefore: con3.side, actorSide: c.side, kept: false, sideAfter: con4.side }));
  });
  await ctx.act(me, "takes an extra action", async () => {
    const c = await corin();
    const d0 = (await hero()).determination;
    await click(ctx, P(ctx).getByRole("button", { name: `More actions for ${c.name}` }), "open the fighter's actions");
    await snap(ctx, "Fighter actions", "The ⋯ sheet holds the rarer actions: adjust the defeat requirement, record a hit by hand, open the sheet — and spend **1 Determination for an extra action**, which stacks with Keep the Initiative.");
    await click(ctx, modalBtn(ctx, "Extra action (1 Determination)"), "take an extra action");
    const d1 = (await hero()).determination;
    await ctx.verify(me, "determination-extra-action", d1 === d0 - 1 ? [] : [{ type: "rules", message: `Extra action: Determination ${d0} → ${d1}, the rules say −1` }]);
  });
  await ctx.act(me, "fights until defeated", async () => {
    let lastSide = null;
    for (let i = 0; i < 14; i++) {
      const c = await corin();
      if (!c || c.defeated === "yes") break;
      const con = await ctx.screen.read("conflict");
      const fs = await fighters();
      const actor = fs.find((f) => f.side === con.side && f.acted !== "yes" && f.defeated !== "yes");
      if (!actor) {
        await ctx.screen.tap("conflict-next");
        await P(ctx).waitForTimeout(150);
        const c3 = await ctx.screen.read("conflict");
        if (lastSide) await F.verify(ctx, me, "round-opener", ref.newRound({ lastActorSide: lastSide, sideAfter: c3.side }));
        continue;
      }
      // Corin presses the attack until he is out; applying an attack ends the turn.
      await F.attackOnce(ctx, me, actor, {});
      lastSide = actor.side;
      if ((await npc()).defeated === "yes") break;
    }
    let c = await corin();
    if (c && c.defeated !== "yes") {   // the dice favoured Corin: the GM narrates the knife that finally lands
      for (let k = 0; k < 4 && (await corin()).defeated !== "yes"; k++) {
        await click(ctx, P(ctx).getByRole("button", { name: `More actions for ${c.name}` }), "open Corin's actions");
        await click(ctx, modalBtn(ctx, /^Record a hit/), "record a hit");
      }
    }
    await snap(ctx, "Defeated", "When the track fills, the character is **defeated** — out of the scene, not necessarily dead. In a duel that might mean yielding, or being knocked senseless.", { rules: ["defeat-track"] });
    await ctx.screen.tap("conflict-more");
    await ctx.screen.tap("conflict-end");
    await click(ctx, bot(ctx, "confirm-ok"), "end the conflict");
  });
  await ctx.act(me, "deals with defeat", async () => {
    await go(ctx, "#/sheet");
    await ctx.screen.tap("sheet-tab", { where: { tab: "overview" } });
    const adv0 = (await hero()).advancement.points;
    await ctx.screen.tap("pain");
    await P(ctx).waitForTimeout(150);
    await ctx.verify(me, "earn-pain", (await hero()).advancement.points === adv0 + 1 && !(await ctx.screen.has("pain")) ? [] : [{ type: "rules", message: "Pain: +1 advancement point, once per defeat" }]);
    await P(ctx).locator("[data-bot=resist]").scrollIntoViewIfNeeded().catch(() => null);
    await snap(ctx, "On the sheet: what defeat means", "The same defeat track is on the sheet. Being defeated earns **1 advancement point (Pain)**, once. Then the guided steps: **Resist Defeat**, a lasting defeat, stabilising, and recovery.", { rules: ["earn-pain"] });
    const m0 = (await F.pools3(ctx)).momentum;
    if (m0 >= 1) {
      await ctx.screen.tap("resist");
      await ctx.screen.waitFor("prompt-input", null, 800);
      await ctx.screen.tap("prompt-ok");
      await ctx.screen.waitFor("prompt-input", null, 800);
      await ctx.screen.type("prompt-input", "Cut across the ribs");
      await ctx.screen.tap("prompt-ok");
      await P(ctx).waitForTimeout(200);
      const c1 = await hero(), m1 = (await F.pools3(ctx)).momentum;
      await ctx.verify(me, "resist-defeat", !c1.state.defeated && c1.state.resistUsedThisScene && m1 === m0 - 1 && c1.traits.some((t) => t.negative && t.name === "Cut across the ribs") ? [] : [{ type: "rules", message: `Resist Defeat (attacker Quality 0): Momentum ${m0} → ${m1}, the rules say −1, back in the scene with a complication` }]);
      await snap(ctx, "Resist Defeat", "Once per scene, **Resist Defeat**: pay 1 Momentum plus the attacking weapon's Quality, take a complication, and stay in the fight. Corin staggers up — *cut across the ribs*.", { rules: ["resist-defeat"] });
      for (let k = 0; k < 6 && !(await hero()).state.defeated; k++) {
        if (!(await P(ctx).getByRole("button", { name: "Record a hit", exact: true }).isVisible().catch(() => false))) await P(ctx).locator(".defeat-block > summary").first().click().catch(() => null);
        await tap(ctx, "Record a hit", "record a hit on the sheet", true);
        await ctx.screen.waitFor("prompt-input", null, 800);
        await ctx.screen.tap("prompt-ok");
        await P(ctx).waitForTimeout(150);
      }
    }
    await ctx.verify(me, "resist-defeat", (await ctx.screen.has("resist")) ? [{ type: "rules", message: "Resist Defeat offered twice in one scene" }] : []);
    await P(ctx).locator("#def-lasting").check();
    await P(ctx).waitForTimeout(150);
    await ctx.verify(me, "lasting-defeat", (await hero()).state.lastingDefeat ? [] : [{ type: "rules", message: "Lasting defeat not recorded" }]);
    await ctx.screen.tap("stabilize");
    await P(ctx).waitForTimeout(150);
    await ctx.verify(me, "stabilize", (await hero()).state.stabilized ? [] : [{ type: "rules", message: "Stabilize not recorded" }]);
    await P(ctx).locator("[data-bot=recovery]").scrollIntoViewIfNeeded();
    await snap(ctx, "Lasting defeat and stabilising", "Down again, and Resist is spent for this scene. The attacker may spend 2 Momentum to make the defeat **lasting** — death or maiming, in a duel. An ally can **stabilise** him with a Difficulty 2 test: no permanent harm, but he's out of the scene.", { rules: ["lasting-defeat", "stabilize"] });
    const t0 = (await stored(ctx, "imperium.tasks")) || [];
    await ctx.screen.tap("recovery");
    await ctx.screen.waitFor("prompt-input", null, 800);
    await ctx.screen.tap("prompt-ok");
    await P(ctx).waitForTimeout(200);
    const t1 = (await stored(ctx, "imperium.tasks")) || [];
    const rec = t1.find((t) => !t0.some((x) => x.id === t.id));
    me.mem.recoveryTask = rec && rec.id;
    await ctx.verify(me, "defeat-recovery", rec && rec.requirement === 4 ? [] : [{ type: "rules", message: `Recovery task requirement ${rec && rec.requirement}, the rules say 4 + Quality 0 = 4` }]);
  });
}

// ----- 14. Long efforts -----
async function tasks(ctx, me) {
  chapter(ctx, "Long efforts", "Some things take more than one roll: recovery, riding a sandworm, a siege. These are **extended tasks**.");
  const hero = () => charById(ctx, me.mem.heroId);
  await ctx.act(me, "works on the recovery task", async () => {
    await go(ctx, "#/tasks");
    await snap(ctx, "Tasks", "Each task has a requirement. Every passed test scores **2 points + the Quality of an asset that helps**; Momentum can add points, a complication can take some away. Several characters can work on the same task. Corin's recovery needs 4.", { rules: ["extended-task"] });
    const t = (await ctx.screen.all("task")).find((x) => x.id === me.mem.recoveryTask) || (await ctx.screen.all("task"))[0];
    await ctx.screen.tap("task-record", { where: { id: t.id } });
    await tap(ctx, "Increase quality", "add the asset's Quality");
    await tap(ctx, "Increase complication points", "lose a point to a complication");
    await snap(ctx, "Record a success", "Tamsin passes a test to bind his wound with a Medic Kit (Quality 1) — but slips (a complication costs a point): 2 + 1 − 1 = **2**.", { rules: ["extended-task", "extended-task-complication"] });
    await ctx.screen.tap("task-add");
    await P(ctx).waitForTimeout(200);
    const t2 = await ctx.screen.read("task", { id: t.id });
    await ctx.verify(me, "extended-task-complication", num(t2.progress) === num(t.progress) + 2 ? [] : [{ type: "rules", message: `Task progress ${t.progress} → ${t2.progress}, the rules say +2 (2 + Quality 1 − 1 complication)` }]);
    await ctx.screen.tap("task-record", { where: { id: t.id } });
    await ctx.screen.tap("task-add");
    await P(ctx).waitForTimeout(200);
    const t3 = await ctx.screen.read("task", { id: t.id });
    await ctx.verify(me, "extended-task", ref.taskProgress(num(t2.progress), num(t3.progress)));
  });
  await ctx.act(me, "looks at the sandworm starters", async () => {
    for (let k = 0; k < 4 && (await P(ctx).getByRole("button", { name: /^Delete / }).count()); k++) await click(ctx, P(ctx).getByRole("button", { name: /^Delete / }).first(), "clear a finished task");
    await P(ctx).waitForTimeout(200);
    const starters = await ctx.screen.all("task-starter");
    if (starters.length) {
      const reqs = starters.map((x) => num(x.req)).sort((a, b) => a - b);
      await ctx.verify(me, "sandworm-riding", reqs.join() === "4,8,12,16" ? [] : [{ type: "rules", message: `Sandworm riding requirements ${reqs.join(" / ")}, the rules say 4 / 8 / 12 / 16` }]);
    }
    await go(ctx, "#/sheet");
    await ctx.screen.tap("sheet-tab", { where: { tab: "overview" } });
    await P(ctx).locator("[data-bot=defeat-clear]").scrollIntoViewIfNeeded().catch(() => null);
    await ctx.screen.tap("defeat-clear");
    await P(ctx).waitForTimeout(150);
    await ctx.verify(me, "defeat-recovery", (await hero()).state.defeated ? [{ type: "rules", message: "Clear defeat left the character defeated" }] : []);
    await go(ctx, "#/tasks");
    await snap(ctx, "Done, and the starters", "Two passed tests and Corin is back on his feet. With no open tasks the screen offers starters, including the book's **sandworm rides**: Juvenile 4, Adult 8, Large Adult 12, Shai-Hulud 16.", { rules: ["sandworm-riding"] });
  });
}

// ----- 15. Ending the scene -----
async function sceneEnd(ctx, me) {
  chapter(ctx, "End the scene", "Ending a scene is a rules event, not just a page break.");
  const hero = () => charById(ctx, me.mem.heroId);
  await ctx.act(me, "takes a temporary asset", async () => {
    await go(ctx, "#/sheet");
    await ctx.screen.tap("sheet-tab", { where: { tab: "traits" } });
    await click(ctx, P(ctx).getByRole("button", { name: "Add asset" }), "add an asset");
    await fill(ctx, P(ctx).getByPlaceholder("e.g. Crysknife, Spy Network"), "Stolen archive key", "name the asset");
    await click(ctx, modalBtn(ctx, "Add"), "add it");
    await snap(ctx, "A temporary asset", "Things picked up in play are **assets** too — Quality 0 and **temporary** unless Momentum is spent to keep them. Corin pockets a stolen archive key.");
  });
  await ctx.act(me, "ends the scene", async () => {
    await F.toPlay(ctx, me);
    const m0 = (await F.pools3(ctx)).momentum;
    const sc = await ctx.screen.read("scene");
    const chaos0 = num(sc && sc.chaos);
    const h0 = await hero();
    await ctx.screen.tap("choice", { where: { choice: "end" } });
    await P(ctx).waitForTimeout(200);
    await snap(ctx, "End", "**End** offers: end the scene, end the adventure, or start a new session.");
    await ctx.screen.tap("end-option", { where: { option: "end-scene" } });
    await ctx.screen.waitFor("in-control", null, 1000);
    await ctx.screen.tap("in-control", { where: { value: "no" } });
    const marks = await ctx.screen.all("thread-mark", { mark: "resolved" });
    if (marks[0]) await ctx.screen.tap("thread-mark", { where: { thread: marks[0].thread, mark: "moved" } });
    await snap(ctx, "End the scene", "One sheet. Solo (homebrew): were you **in control**? In control lowers the Chaos Factor by 1, not in control raises it. Each open **thread** gets a quick review — no change, moved, or resolved — and the answers go into the story. Below, what the rules do at the end of a scene.");
    await ctx.screen.tap("end-go");
    await ctx.screen.waitFor("lifecycle-summary", null, 1500);
    await snap(ctx, "What changed", "The summary lists everything the scene's end changed, with one **Undo**: Momentum −1, temporary assets gone, Resist Defeat available again, and the Chaos Factor moved.", { rules: ["momentum-scene-decay", "scene-temp-assets", "scene-resist-reset"] });
    await ctx.screen.tap("lifecycle-done");
    await P(ctx).waitForTimeout(200);
    await F.toPlay(ctx, me);
    const m1 = (await F.pools3(ctx)).momentum;
    const fresh = await ctx.screen.read("scene-new");
    await F.verify(ctx, me, ["momentum-scene-decay", "homebrew-chaos"], ref.sceneEnd({ momentumBefore: m0, momentumAfter: m1, chaosBefore: chaos0, chaosAfter: num(fresh && fresh.chaos), inControl: false }));
    const h1 = await hero();
    await ctx.verify(me, "scene-temp-assets", h1.assets.some((a) => a.permanent === false) ? [{ type: "rules", message: "A temporary asset survived the end of the scene" }] : (h0.assets.some((a) => a.permanent === false) ? [] : [{ type: "stall", message: "No temporary asset to expire" }]));
    await ctx.verify(me, "scene-resist-reset", h1.state.resistUsedThisScene ? [{ type: "rules", message: "Resist Defeat still marked used after the scene ended" }] : []);
  });
}

// ----- 16. The end of the adventure -----
async function adventureEnd(ctx, me) {
  chapter(ctx, "End the adventure, grow", "At the end of an adventure Determination resets and each character may buy **one** advance.");
  const hero = () => charById(ctx, me.mem.heroId);
  await ctx.act(me, "ends the adventure", async () => {
    await F.toPlay(ctx, me);
    if (!(await ctx.screen.has("scene"))) { await ctx.screen.tap("scene-hook"); await ctx.screen.tap("scene-begin"); await P(ctx).waitForTimeout(200); }
    await ctx.screen.tap("choice", { where: { choice: "end" } });
    await ctx.screen.tap("end-option", { where: { option: "end-adventure" } });
    await ctx.screen.waitFor("end-sheet", null, 1000);
    if (await ctx.screen.has("in-control")) await ctx.screen.tap("in-control", { where: { value: "yes" } });
    await ctx.screen.tap("end-go");
    await ctx.screen.waitFor("lifecycle-summary", null, 1500);
    await snap(ctx, "End adventure", "Determination goes back to **1** (more with certain talents), challenged statements recover, and the one-advance-per-adventure limit resets.", { rules: ["determination-start"] });
    await ctx.screen.tap("lifecycle-done");
    const h = await hero();
    await ctx.verify(me, "determination-start", ref.startDetermination({ det: h.determination, talents: h.talents.map((t) => t.name) }));
  });
  await ctx.act(me, "buys a talent with retraining", async () => {
    await go(ctx, "#/sheet");
    await ctx.screen.tap("sheet-tab", { where: { tab: "advance" } });
    for (let k = 0; k < 2; k++) await ctx.screen.tap("adv-earn", { where: { trigger: "Ambition", points: 3 } });
    await P(ctx).waitForTimeout(150);
    const a = F.advReading(await ctx.screen.read("adv"));
    await snap(ctx, "Advancement points", `Points come from **Pain** (defeated), **Failure** (failing a Difficulty 3+ test), **Peril**, **Impressing the group**, and **Ambition** — the GM awards 1 for a step toward it, 3 for a big one. Corin has ${a.points}.`, { rules: ["advance-points"] });
    await ctx.screen.tap("adv-open");
    await ctx.screen.choose("adv-type", "talent");
    await choose(ctx, "Talent", "Calculated Prediction");
    const base = await ctx.screen.read("adv-cost");
    await P(ctx).locator("#adv-retrain").check();
    await P(ctx).waitForTimeout(150);
    await P(ctx).getByRole("combobox", { name: "Remove a talent" }).first().selectOption({ index: 2 }).catch((e) => ctx.find("stall", "Walkthrough: nothing to drop for retraining", e.message));
    await P(ctx).waitForTimeout(150);
    const cost = await ctx.screen.read("adv-cost");
    const want = 3 * a.talents;
    await ctx.verify(me, "advance-talent", num(base.cost) === want ? [] : [{ type: "rules", message: `A new talent costs ${base.cost}, the rules say 3 × ${a.talents} = ${want}` }]);
    await ctx.verify(me, "advance-retrain", num(cost.cost) === Math.ceil(want / 2) ? [] : [{ type: "rules", message: `Retrained cost ${cost.cost}, the rules say ${Math.ceil(want / 2)} (half, rounded up)` }]);
    await snap(ctx, "Buy an advance", `A new talent costs **3 × talents owned** = ${want}. **Retraining** halves it (rounded up, ${Math.ceil(want / 2)}) by permanently giving up something of the same kind — here a talent. Corin learns **Calculated Prediction** and lets **Master-at-Arms** go.`, { rules: ["advance-talent", "advance-retrain"] });
    await ctx.screen.tap("adv-buy");
    await P(ctx).waitForTimeout(200);
    const b = F.advReading(await ctx.screen.read("adv"));
    await ctx.verify(me, "advance-points", b.points === a.points - num(cost.cost) ? [] : [{ type: "rules", message: `Points ${a.points} → ${b.points}, the rules say −${cost.cost}` }]);
    const open = await ctx.screen.read("adv-open");
    await F.verify(ctx, me, "advance-per-adventure", ref.advanceGate({ purchased: b.purchased, canBuy: !!open && !open.disabled }));
    await snap(ctx, "One per adventure", "One advance per adventure: the button is now closed until the next one ends. Drives never advance with points — only through challenges and recovery.", { rules: ["advance-per-adventure"] });
  });
  await ctx.act(me, "uses the new talent", async () => {
    await F.toPlay(ctx, me);
    if (!(await ctx.screen.has("scene"))) { await ctx.screen.tap("scene-hook"); await ctx.screen.tap("scene-begin"); await P(ctx).waitForTimeout(200); }
    const r = await rollTest(ctx, me, { skill: "understand", drive: "power", diff: 2, action: "predict House Corvane's next move",
      setup: async () => {
        await P(ctx).locator("#roll-cp").check().catch((e) => ctx.find("stall", "Walkthrough: no Calculated Prediction toggle", e.message));
        await P(ctx).waitForTimeout(120);
        await P(ctx).locator("#roll-cp").scrollIntoViewIfNeeded().catch(() => null);
        await snap(ctx, "Calculated Prediction", "Talents with dice effects are built into the roll. **Calculated Prediction** turns the roll into an Understand test at Difficulty 4: success gives one prediction, and each 2 Momentum spent buys another.");
      } });
    if (r) {
      await snap(ctx, "Predictions", `[${r.res.dice}] at Difficulty ${r.res.diff}: ${r.res.passed === "yes" ? "Corin sees the shape of what's coming." : "the future stays murky this time."}`);
      await applyRoll(ctx, me, r.before, r.res);
    }
  });
}

async function architect(ctx, me) {
  chapter(ctx, "Acting for the House", "Some actions are the House's, not one person's: spies, armies, trade. Then Corin rolls with the **House's skill**.");
  await ctx.act(me, "rolls in Architect mode", async () => {
    const house = await stored(ctx, "imperium.house");
    const r = await rollTest(ctx, me, { skill: "understand", drive: "power", diff: 2, action: "have House Veyran's scholars trace Corvane's money",
      setup: async () => {
        await P(ctx).locator("#roll-arch").check().catch((e) => ctx.find("stall", "Walkthrough: no Architect toggle", e.message));
        await P(ctx).waitForTimeout(120);
        await P(ctx).locator("#roll-arch").scrollIntoViewIfNeeded().catch(() => null);
        await snap(ctx, "Architect mode", "With The Great Game's House skills, **Architect mode** swaps Corin's skill for the House's: the target number becomes **House skill + Corin's drive** (Understand 7 + Power 8 = 15).", { rules: ["architect-mode"] });
      } });
    if (!r) return;
    const want = house.skills.understand + me.mem.lastDriveRating;
    await ctx.verify(me, "architect-mode", num(r.res.tn) === want ? [] : [{ type: "rules", message: `Architect mode TN ${r.res.tn}, the rules say House Understand ${house.skills.understand} + Power ${me.mem.lastDriveRating} = ${want}` }]);
    await ctx.screen.tap("roll-apply");
    await P(ctx).waitForTimeout(200);
  });
}

// ----- 17. Keep it safe -----
async function backup(ctx, me) {
  chapter(ctx, "Keep it safe", "Everything lives on this device. Back it up.");
  await ctx.act(me, "exports a backup", async () => {
    await go(ctx, "#/settings");
    if (!(await P(ctx).getByRole("button", { name: "Export JSON" }).isVisible().catch(() => false))) await click(ctx, bot(ctx, "fold", { key: "data" }), "open Backup & data");
    const dl = P(ctx).waitForEvent("download", { timeout: 4000 }).catch(() => null);
    await tap(ctx, "Export JSON", "export a backup");
    const f = await dl;
    if (!f) await ctx.find("stall", "Walkthrough: Export JSON downloaded nothing", "");
    await P(ctx).getByRole("button", { name: "Export JSON" }).scrollIntoViewIfNeeded();
    await snap(ctx, "Backup & data", "Settings → **Backup & data**: **Export JSON** saves every character, the House, the pools, the story and the solo journal to one file; **Import** restores it on any device. Each character can also travel alone as Markdown.");
  });
}

module.exports = { firstLaunch, settings, library, house, houseYear, character, sheetTour, ally, gmTools, scene, dice, statements, fight, tasks, sceneEnd, adventureEnd, architect, backup };
