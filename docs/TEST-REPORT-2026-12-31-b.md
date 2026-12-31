# Imperium Player — quick test (second run), 2026-12-31

**Build:** branch `claude/claude-md-review-9ns2vl` at commit `27aeeda` (= main), app `imperium-v0.156.0`, play-bots 1.9.0.
**Level:** quick. **Tester:** the play-bots game-tester skill (second run in this project; the first, on v0.155.0, is `docs/TEST-REPORT-2026-12-31.md`, and all 25 of its findings were fixed in v0.156.0).
**Evidence folder:** `docs/test-report-2026-12-31-b/`. It holds:
- the AI playtester's transcript, raw log, driver and 122 screenshots (`01-…` to `122-…`);
- my lessons-check scripts (`lessons-*.cjs`), their saved output (`lessons-*-output.txt`) and screenshots (`lessons-*.png`, `c3-…` to `c7-…`);
- the bot logs (`bots-*.log`).

**Source used for rules:** the project's data files, cited by file and line, and CLAUDE.md §3 where no data field states the rule. The rulebook notebook was **not queried**: this session has no NotebookLM tool, so the notebook can't be reached. So every rules finding is **unconfirmed against the rulebook**, and none cites a page number.

## Summary

All the automated checks are green: 861 tests, 12 bot modes, the rules checks, the UX bots and the 72 UI pictures. Of the first run's lessons-check failures, these were re-checked and stay fixed: the goal asked first, saving half-done work, and (on simulated dice or a simulated clock) word meanings, rolls kept on reload and the help-level question. A phone checklist now exists. See the lessons table below.

The new problems are almost all in **fights**:
- a rolled attack can be thrown away by closing the dialog, a free re-roll;
- when your own side loses, the screen offers only "End the fight", not Resist Defeat;
- the attack dialog ignores complications and offers no bought dice or Determination;
- after a win, two bright buttons compete, and the beaten side still says "To act".

Outside fights: the Subtle Step talent's free die never applies, and an advance can be bought mid-adventure although the data says between adventures only. Play went from a hand-built character and a House through two adventures without getting stuck.

## What ran

### Verified
| Step | Command | Summary line |
|---|---|---|
| 1 Bugs | `npm test` | `All checks passed.` — 861 ✓, 0 ✗, exit 0 (`bots-test.log`) |
| 1 Bugs | `npm run bots:quick` | `BOTS PASSED — 12/12 modes clean (Imperium Player) · fixed seeds` · `Rules coverage: 60 of 73 rules checked in this run (82%)` · exit 0. The 12 include the two phone-each modes and 5 saved failures replayed. |
| 2 Rules | `npm run bots:rules` | `0 fail · 0 warn` · `Rules coverage: 15 of 73 rules checked in this run (21%)` · exit 0 |
| 4 Play | one `solo-rpg-playtester` session: its own Playwright driver, 390 px, random dice, **nothing set in code**. It built Ilesa Vane by hand (Infiltrator), founded House Varrow (Minor), played 3 scenes over 2 adventures (6 rolls, oracle, thread, long effort, a 5-round skirmish, defeat + Resist Defeat, End adventure, a retrained advance, a roll in adventure 2) | played to the end; 0 page errors; console only `net::ERR_FAILED` + "Cloud sync failed to start" from the gstatic block that was asked for (`playtest-transcript.md`) |
| 5 Ease of use | `npm run bots:ux` | `Ease 100/100 · 0 fail · 21 warn · 0 budget(s) broken` · exit 0 |
| 5 Ease of use | `npm run bots:ui` | `72/72 pictures as approved · 0 changed · 0 new · 0 fail · 0 warn` · exit 0 |
| 5 Ease of use | lessons check: last run's scripts re-run (`lessons-check.cjs`, `lessons-c1.cjs`, `lessons-c2.cjs`) + 5 new (`lessons-c3…c7.cjs`), 390 px and 320 px | 34 patterns: 21 passed, 6 failed, 7 not checked |

### Not verified
- **3 Balance:** not run at the quick level.
- **Full-level steps:** explore, health, chaos, full campaigns, all 23 UX personas, understanding readers and ux-stranger personas were not run.
- **Rulebook comparison:** the notebook wasn't queried. Three questions for the book are listed after the findings.
- **Real phone:** headless Chromium only. `docs/REAL-PHONE-CHECKLIST.md` exists but was not run.
- **Coached game** (the last step of every level): not played. It needs the owner, so it is offered in the message that came with this report.
- **Not covered by the AI player:** Determination re-roll and auto-1, Keep the Initiative, lasting defeat and the recovery task, House editing and the yearly House session, any expansion toggle.

## Findings

Confidence follows LESSONS L7 and L8:
- **observed** = seen through the screen, with a screenshot or a saved transcript line;
- **simulated** = some state or the clock was set in code.

The AI player rolled with the app's own random dice and set nothing in code. Its driver closed the browser between calls, which reloaded the page. Its transcript names three places where that reload changed the run (steps 24, 37–39 and 35). Q1 comes partly from that reload, and partly from a deliberate Close at step 38. (The transcript's header numbers the three driver side effects as steps 13, 30–33 and 38; its own table, which this report follows, puts them at 24, 37–39 and 35.) Two of my lessons scripts set dice with the dice hook (`__pbDice`): `lessons-check.cjs` (lines 59 and 72) and `lessons-c2.cjs` (lines 19 and 24), re-run from the first test. Every lessons row that rests on those rolls is marked **simulated**. `lessons-c4.cjs` ages the story's clock in code for the help-level check, also **simulated**. `lessons-check.cjs` also sets a defeat in code (line 96). `lessons-c3`, `c5`, `c6` and `c7` set no dice; `c3` sets one setting (tutorial seen) to skip the lesson offer. `lessons-c8.cjs` sets a defeat in code (simulated). `c4` set no dice for its fight. No finding rests on preset dice.

```
[Q1] [Critical] A rolled attack is thrown away by closing the dialog or reloading
Pass: AI play | Build/seed: 27aeeda, random dice | Confidence: observed
Steps: Conflict → your fighter's Attack → Roll defender → Roll attack → a miss ([20, 19], 0 successes, a complication) → tap Close.
Expected: The attack is written (shortfall to Threat, the complication, the turn passes), as an ordinary roll now is since v0.156.0.
Actual: Nothing is written: no Threat, no complication, and it is still the same fighter's turn. The player can roll the attack again: a free re-roll.
Evidence: playtest-transcript.md steps 37–39; 74-attack2-result.png → 75-after-close.png (Threat 0, "Side A (yours) to act"). Code: src/combat.js attackDialog opens `modal([wrap], { labelledBy: 'atk-title' })` with no close handler.
Suggested fix: Treat the attack like a roll: keep the rolled result as a pending plan, and write it on any close or the next start.
```
```
[Q2] [Major] When your side loses, the screen offers "End the fight" but not Resist Defeat
Pass: AI play | Build/seed: 27aeeda, random dice | Confidence: observed
Steps: In a skirmish, let the NPC's hit fill your character's defeat track.
Expected: Resist Defeat (once per scene: data.js:312 `resistDefeat: { oncePerScene: true, cost: '1 Momentum/Threat + attacker asset Quality' }`; CLAUDE.md §3.7) is offered at that moment, before the fight is closed.
Actual: The banner reads "THE FIGHT IS WON — Side A is defeated… Make it lasting (2 Threat) · End the fight". Resist Defeat sits behind the fighter's ⋯ → "Open sheet — Resist Defeat / recovery". The AI player found it only by searching. A beginner would press the bright End the fight and lose the chance.
Evidence: 89-fight-won.png, 90-ilesa-fighter-tap.png, 91-ilesa-more.png; transcript step 47.
Suggested fix: When the beaten side holds a player character who hasn't resisted this scene, show "Resist Defeat" (with its cost) first in the won block.
```
```
[Q3] [Major] The Subtle Step talent's free die is never applied
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: Character with Subtle Step (the Infiltrator's suggested talent) → a stealth Move test → More options → buy 1 extra die.
Expected: The first bought die is free (data.js:1298–1300: "On stealth Move tests …, the first bought d20 is free", `auto: { type: 'firstBoughtDieFree', condition: 'stealth' }`). CLAUDE.md §3.9: every talent with a dice effect is automated.
Actual: "Cost: 1 Momentum".
Evidence: 58-bought-die.png; transcript step 30. Code: `firstBoughtDieFree` appears only in data.js; nothing in src/ reads it.
Suggested fix: In the roller, when the character has Subtle Step, offer "this is a stealth test" and take 1 off the first die's cost.
```
```
[Q4] [Major] The attack dialog ignores complications, and offers no bought dice and no Determination
Pass: AI play + code read | Build/seed: 27aeeda, random dice | Confidence: observed
Steps: Get a complication ("Spotted in the rafters", later "Lasgun-burned shoulder") → attack in a conflict.
Expected: An attack is a skill test. A trait makes a test harder or easier (data.js:250 `traitRule`; CLAUDE.md §3.6: a negative trait is +1 Difficulty on affected tests), extra d20s can be bought before rolling (data.js:158 "Buy extra d20 … before rolling (max 3)"), and Determination can be spent on a test (data.js:203–209 `determination.spends`; CLAUDE.md §3.1). The ordinary roll steps offer all three (54-roll3-difficulty.png shows the complication chip on the Difficulty step).
Actual: The attack dialog offers only the defender's skill and drive, defensive assets, focus, the attacker's drive and Keep the Initiative. Neither complication was offered in any of the five rounds ("Spotted in the rafters" from round 1, "Lasgun-burned shoulder" from round 5).
Evidence: 82-r2-ilesa-attack.png, 84-r3-ilesa-attack.png, 87-r4-ilesa-attack.png, 100-r5-ilesa-attack.png; transcript steps 40–46 and 50. Code: src/combat.js attackDialog has no trait, buy-dice or Determination controls.
Suggested fix: Add a folded "More options" to the attack dialog that reuses the roller's traits, buy-dice and Determination rows.
```
```
[Q5] [Minor] An advance can be bought in the middle of an adventure; the data says between adventures only
Pass: lessons check | Build/seed: 27aeeda | Confidence: observed
Steps: Duncan Idaho → Character → Advancement → tap earn buttons to 6 points → Purchase an advance → New focus → pick a skill → Buy advance. No End adventure was done.
Expected: data.js:831 has `advancement.betweenAdventuresOnly: true`. CLAUDE.md §3.17 lists the purchase under End of adventure.
Actual: The purchase goes through mid-adventure ("purchased this adventure 1", 0 adventure ends in the story). The Advancement tab says "You can buy 1 each adventure, now or when it ends".
Evidence: lessons-c7-output.txt; c7-buy-mid-adventure.png; 107-advancement-tab.png. Code: `betweenAdventuresOnly` is read nowhere in src/.
Note: the screen's wording ("now or when it ends") came from the owner-approved Understanding test, round 2 (CLAUDE.md changelog, v0.153.0). So the app and its data disagree, but which is right is a rulebook question; rated Minor until the book answers.
Suggested fix: Ask the rulebook which is right. Then either gate Buy to the end of an adventure, or set the data flag to false so the app and its data agree.
```
```
[Q6] [Minor] Resist Defeat leaves no line in the story
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: Defeated in a fight → sheet → Resist Defeat → name the complication.
Expected: The story says the character stayed in, hurt (as hits and defeats are written).
Actual: The story still ends "House Soldier hit Ilesa Vane for 2 — defeated." Nothing says she resisted.
Evidence: 96-resisted.png, 98-story-scene2.png; transcript steps 49–50. Code: the resist handler in src/combat.js saves the character but writes no story line.
Suggested fix: Add a line: "<name> resists defeat — <complication>."
```
```
[Q7] [Minor] After a win, two bright buttons and the beaten side still says "To act"
Pass: lessons check | Build/seed: 27aeeda, random dice | Confidence: observed
Steps: Conflict → Dueling → add a Minor NPC → attack until it falls.
Expected: One filled button (End the fight), no turn shown for a defeated side.
Actual: Filled buttons "End the fight" and "Next round"; Side B card reads "Side B | 1 | TO ACT". After the attack the page sits on the zones and Next round, below the "The fight is won" block.
Evidence: lessons-c4-output.txt ("B filled buttons after the win [ 'End the fight', 'Next round' ]", "Side B | 1 | TO ACT"); c4-fight-won.png, c4-fight-won-top.png.
Suggested fix: Once a side is beaten, make Next round an outline button (or hide it), drop the "To act" tag, and scroll the won block into view.
```
```
[Q8] [Minor] Words typed in the Write dialog are lost on reload
Pass: lessons check | Build/seed: 27aeeda | Confidence: observed
Steps: Open a scene → Write → type a sentence → reload → Write.
Expected: The words come back (Set the scene does this since v0.156.0).
Actual: The box is empty; the words are nowhere on the page.
Evidence: lessons-c5-output.txt ("C typed words kept anywhere after reload false", "C Write box after reopening \"\""); c5-write-typed.png, c5-write-after-reload.png.
Suggested fix: Keep a draft of the Write box, as the scene boxes do.
```
```
[Q9] [Minor] Delete character is only at the bottom of the fifth sheet card
Pass: lessons check | Build/seed: 27aeeda | Confidence: observed
Steps: Prep → your character → look for a way to delete it.
Expected: Deleting sits where characters are managed (the Characters list), or is named where a player looks.
Actual: It is only on the "Notes & log" card, the fifth of five cards shown as dots, below the notes and the roll log. The Characters dialog has no delete.
Evidence: lessons-c5-output.txt ("D Delete character found on tab Notes & log"); c5-delete.png.
Suggested fix: Add Delete beside each character in the Characters dialog (keep the confirm).
```
```
[Q10] [Minor] A person in the scene becomes their stat block's name in the fight
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: Who is here: "Captain Ruel" → tap him → Link a stat block → House Soldier → Fight.
Expected: The fighter is called Captain Ruel.
Actual: The fight card and fight lines say "House Soldier", while the story says "You face Captain Ruel".
Evidence: 69-ruel-statblock.png, 71-conflict-start.png; transcript step 36. Code: src/combat.js `npcCombatant` uses the stat block's `n.name`.
Suggested fix: Pass the person's name when a linked contact starts or joins a fight.
```
```
[Q11] [Minor] Inside a fight, only attacks can be rolled
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: In a skirmish, try to run for it.
Expected: A way to roll another skill (Move to escape) as your action. No data field lists the actions of a turn; CLAUDE.md §3.12 says "One action per turn (move self/asset 1 zone, attack, create trait/asset, etc.)".
Actual: "Ilesa Vane does something else (Take turn)" just passes the turn, and the floating Roll is hidden during fights. The player ended the conflict, then rolled Move from the story.
Evidence: 102-conflict-options.png, 105-escape-roll.png; transcript steps 51–52.
Suggested fix: Make "does something else" open the roll steps (skill → drive → Difficulty), then pass the turn when the roll is applied.
```
```
[Q12] [Minor] Help text shows a code name: "houseDomains"
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: House wizard → Traits → the help.
Expected: Plain words.
Actual: "…use the domain names in houseDomains (Artistic, Espionage, …)".
Evidence: 27-house-traits.png; data.js:795 `domainTraitNote`.
Suggested fix: "…use one of the domain names: Artistic, Espionage, …".
```
```
[Q13] [Minor] Step 8 of 9 says "Review complete" before the Review step
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: Character wizard → step 8 (Finishing).
Expected: The line fits step 8, whose next step is Review.
Actual: "Review complete. “Create character” saves and opens your sheet." There is no Create button on step 8; Review is step 9.
Evidence: 18-finishing.png; src/wizard.js:1003.
Suggested fix: "Next: check everything on the Review step, then Create character."
```
```
[Q14] [Idea] Link a long effort to the roll just made
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: Start a long effort → roll a test for it in the story → go to Long efforts → Record success.
Expected: A passed roll can be added to a chosen long effort from the roll's result.
Actual: Record success doesn't roll and doesn't know about the roll just made; the player leaves the story and adds the points by hand.
Evidence: transcript step 32; 60-task-from-pill.png, 61-task-2of6.png.
Suggested fix: On a passed roll, offer "Add to: <open long effort>".
```
```
[Q15] [Idea] Playing alone, the starting Threat is never set
Pass: AI play | Build/seed: 27aeeda | Confidence: observed
Steps: Create a House Minor → play solo.
Expected: The House screen says "1 Threat/player" (data.js:617–618 `houseStartingThreat`: "At the start of each session the gamemaster begins with this much Threat per player"); something sets it at the start of a session.
Actual: Threat starts at 0. Only the GM screen (off by default) has the seed button.
Evidence: transcript steps 19 and 54; 32-house-established.png, 111-adventure-summary.png.
Suggested fix: Playing alone, offer "Set starting Threat (n)" in the first scene of each adventure.
```

### Claims from the AI player I did not uphold
- **Suggested focus on the wrong skill (its R1):** the wizard puts the archetype's second focus on the secondary skill. The step itself quotes the rule it follows: "Your archetype offers two — one on your primary skill and one on your secondary" (10-focuses.png), and a focus "can apply to any skill where it fits". Precision is listed under Discipline in data.js:87, but by that rule it may still sit on Move. Not a finding; worth a rulebook look only if the owner wants.
- **Tick boxes without a name (More options):** not reproduced. All 6 tick boxes there have a name (lessons-c6-output.txt).
- **House Roles "Choose a character" gives plain text boxes:** the boxes carry a list of the device's characters (src/wizard.js:1502–1509, `list: 'role-chars'`), shown when you type in a box. Not a finding.
- **"Session 1 · Scene 3" in a new adventure:** the counter counts sittings, not adventures. Not a finding.

### Questions for the rulebook (not findings)
1. **Asset Quality +1 at Quality 0 costs 0 points** (data.js:827 `assetQuality: { perCurrentQuality: 3 }`, 109-asset-quality-cost.png). Is that the book's formula?
2. **Does the Pain point stay after Resist Defeat?** The app awards it before resisting and keeps it (93-pain-taken.png, 96-resisted.png).
3. **Advances: during or between adventures?** See Q5.

## Top 5 fixes (player impact against effort)
| # | Fix | Impact | Effort |
|---|---|---|---|
| 1 | Q1: write a rolled attack on any close/reload (reuse the roller's pending plan) | stops free re-rolls in every fight | small |
| 2 | Q2: offer Resist Defeat first when your side is beaten | a core rule players otherwise miss | small |
| 3 | Q3: Subtle Step's free first die | a suggested talent that does nothing | small |
| 4 | Q7: one bright button after a win, no "To act" on a beaten side | every fight ends clearly | small |
| 5 | Q4: complications, bought dice and Determination in attacks | fights follow the same rules as rolls | medium |

Q5 needs a rulebook answer first.

## Lessons check (docs/LESSONS-FOR-OTHER-APPS.md, Part 1)

The project copy has the same patterns as the newest play-bots copy, so there was nothing to merge.

| Pattern | Result | Evidence |
|---|---|---|
| A Ask for the goal before the details | passed | Set the scene asks "What is at stake?" first (lessons-check-output.txt "A set-the-scene text"; lessons-a2-set-scene.png) |
| A Say what a word means where it first appears | passed (simulated dice) | "Chaos 5 (how likely the scene goes off script, 1 calm to 9 wild)"; "dice 12 or under succeed" (lessons-check-output.txt) |
| A An empty screen says how to begin | passed | "SCENE 1 · SET THE SCENE · 1 The keywords" on first visit (lessons-check-output.txt "A set-the-scene text") |
| A Help with a blank box | passed | all 5 Set-the-scene boxes have an idea die (lessons-check-output.txt) |
| B One bright button per moment | **failed** → Q7 | after a win: "End the fight" and "Next round" (lessons-c4-output.txt). Other screens: Set the scene 1, open scene 0, after a roll 1; the welcome's second ("Learn to play") sits behind the lesson dialog as before |
| B Every result ends with a way on | passed (simulated dice) | roll result ends with Apply result |
| B Keep the action where the hand is | passed (simulated dice and defeat) | "What do you do?" panel pinned at the bottom (lessons-e320-home.png) |
| B One line above the first button | passed (simulated dice) | words before the first button: roll result 9, End menu 3, End sheet 25 |
| B Order of buttons = order of use | passed (simulated dice) | Re-roll selected, then Apply result last |
| B End states stop play | passed (simulated defeat) | a defeated character's skill buttons are off (lessons-check-output.txt "B6 verbs still enabled [false…]", simulated defeat); a won fight shows "The fight is won" (c4-fight-won-top.png) |
| C Save half-done work | passed | Where box kept after reload (lessons-check-output.txt "C7"); the wizard reopens at step 3 (lessons-c1-output.txt) with the Duelist's skills, Battle primary and Move secondary (c3-carry-on.png). `lessons-c3-output.txt` prints "Duelist shown: false" because the word Duelist isn't on step 3; the skills on screen are the Duelist's. `lessons-check-output.txt` says "C1 typed name kept false": that script typed into `.wizard input[type=text]`, which step 1 doesn't have, so nothing was typed. Keeping a typed character name was not checked |
| C Write a result the moment it happens | **failed** → Q1 | rolls are kept (simulated: lessons-c2-output.txt "after reload: … rollLog 1", dice set by hook), attacks are not (observed: 75-after-close.png) |
| C Closing a question changes nothing | passed | End sheet closed with Escape after picking "in control": unchanged (lessons-check-output.txt) |
| C Don't spend a limited resource for nothing | not checked (code read only) | Re-roll selected with no die picked refuses with "Select at least one die to re-roll." (src/roller.js:670); not tried on screen |
| C Owed things stay visible | not checked | not re-checked this run |
| C Two devices at once | not checked (bots only) | bots:quick phone-each modes p2-gm-tabs and p3-co-tabs clean (bots-quick.log) |
| C Typed words in an open dialog | **failed** → Q8 | lessons-c5-output.txt |
| D One name per thing | **failed** → Q10 | "Captain Ruel" in the story, "House Soldier" in the fight (71-conflict-start.png) |
| D No twin buttons | passed (simulated dice) | none on the open scene (lessons-check-output.txt) |
| D Deleting must be findable | **failed** → Q9 | lessons-c5-output.txt, c5-delete.png |
| D A docked card mustn't cover the screen it duplicates | passed (simulated defeat) | lessons-e320-home.png, taken mid-scroll, shows the panel over the "You are defeated…" line. Scrolled to the bottom, that line and its Open sheet button sit fully above the panel and take taps at 320 and 390 px (lessons-c8-output.txt "onTop":true; c8-defeated-320.png, c8-defeated-390.png) |
| E Every input gets the theme | passed | 0 inputs under 16 px (lessons-check-output.txt E1, E3) |
| E Zoom | not checked (tag read only) | the viewport tag sets no max-scale (index.html); pinch not tried |
| E Whole words at 320 px | passed | 0 px overflow on 8 screens at 320 px (lessons-check-output.txt E3); UI bots' 200% text check clean |
| E Hidden must mean hidden | passed | 0 `[hidden]` elements shown on 8 screens |
| E Decorations over text | not checked | — |
| E Real phone before release | not checked (the file exists; no phone) | docs/REAL-PHONE-CHECKLIST.md exists; not run on a phone in this test |
| F Names with nicknames | not checked (code only) | `callName('Joruna "Skinflint" Vey')` → "Joruna" in code (lessons-c2-output.txt). The script passed the full name to `openingDraft` itself, so its draft repeats the nickname; the app passes `callName` (src/feed.js:240, 251). Not tried through the screen |
| F Capitals in generated sentences | passed | "Paul arrives at the spice silo, at dawn." (lessons-check-output.txt) |
| F Say what a number is | passed (simulated dice) | "18 and 19 are over 12, so they miss" (lessons-check-output.txt F3) |
| G Ask the level, then check it later | passed (simulated) | after 2 sessions and a 7-hour gap set in code: "Is the help still right for you?" (lessons-c4-output.txt, c4-level-check.png) |
| G Random help automatic where the rules say so | passed | Begin scene rolls the scene check by itself, with random dice in AI play (65-scene2-begun.png: "Altered (d10 4 vs Chaos 4)", transcript step 34) |
| G Practice mustn't count | passed | tutorial visit left data unchanged (lessons-check-output.txt G3) |
| G Stay true to the source rules | **failed** → Q3, Q4, Q5 | bots:rules 0 fail; Q3–Q5 are engine gaps against data.js and CLAUDE.md §3 |

Counts: 21 passed (10 of them on simulated dice, a simulated defeat or a simulated clock), 6 failed, 7 not checked. The 6 failures, plus Q2 (a fight pattern no Part 1 row covers yet), were added to Part 2 of `docs/LESSONS-FOR-OTHER-APPS.md` (Imperium log, rows 14–20: 7 rows; row 19 is Q2).

## 10-minute script for real playtesters
1. Open the app fresh, pick a hero, choose Alone, set a scene in your own words and Begin. (2 min)
2. Tap someone in "Here", link a stat block, and Fight. Say what the fighter is called. (1 min)
3. Attack once; before tapping the result button, close the dialog. Is it still your turn? (2 min)
4. Keep fighting until your character falls. Say what you would tap now, and why. (2 min)
5. Try to do something other than attack on your turn (run, hide). How? (1 min)
6. End the scene, then try to buy an advance. Did the app let you, and when? (2 min)
Write down every "huh?" with what was on screen.
