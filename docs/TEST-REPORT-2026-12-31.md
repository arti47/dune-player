# Imperium Player — quick test, 2026-12-31

**Build:** branch `claude/claude-md-review-9ns2vl` at commit `50ab95f`, app `imperium-v0.155.0`, play-bots 1.9.0.
**Level:** quick. **Tester:** the play-bots game-tester skill (first run in this project).
**Evidence folder:** `docs/test-report-2026-12-31/` (screenshots, the AI playtester's transcript, the lessons-check scripts `check.js`/`c1.js`/`c2.js` with their saved output `lessons-log.json`/`c1-output.txt`/`c2-output.txt`, and the raw bot logs `test-summary.txt`, `rules.log`, `ux.log`, `ui.log`).
**Source used for rules:** the project's data files, cited by file and line, and CLAUDE.md §3 where no data field states the rule. The rulebook notebook was **not queried** in this run. So every rules finding is **unconfirmed against the rulebook**, and none cites a page number.

## Summary

The automated checks are all green: 832 tests, the rules checks, the UX bots and the UI pictures. The AI player and the lessons check, which read the screen rather than tapping hidden tags, found **2 ways to lose a roll**, **2 places where half-done work is lost on reload**, and **3 rules or play gaps**:
- the turn doesn't pass after an attack;
- iconic characters can't have an ambition, so solo play earns almost no advancement;
- a defeated character can still roll.

None of these break the app outright. Play went from first launch to the end of an adventure.

## What ran

### Verified
| Step | Command | Summary line |
|---|---|---|
| 1 Bugs | `npm test` | `All checks passed.` — 832 ✓, 0 ✗, exit 0 |
| 2 Rules | `npm run bots:rules` | `0 fail · 0 warn` · coverage 15 of 73 rules checked in this run · exit 0 |
| 4 Play | one `solo-rpg-playtester` agent session; the agent built its own Playwright driver, as its instructions say to do when none fits (390 px, Gurney Halleck, solo, 2 scenes, a 3-round skirmish, End scene, End adventure) | played to the end; 0 JavaScript errors; transcript (`playtest-transcript.md`, `playtest-raw.log`) + all 65 screenshots kept in the evidence folder; 0 JavaScript errors reported for steps 18 on (the persistent-browser part); steps 1–17 not stated |
| 5 Ease of use | `npm run bots:ux` | `Ease 100/100 · 0 fail · 17 warn · 0 budget(s) broken` · exit 0 |
| 5 Ease of use | `npm run bots:ui` | `72/72 pictures as approved · 0 changed · 0 new · 0 fail · 0 warn` · exit 0. Also listed: "Roll — options before rolling · light: 3 problems". In `bots/reports/ui/results.json` these are overlaps of the sticky Cancel/Roll bar, already marked accepted. There are 14 more notes on labels shortened with … when the test doubles the text. |
| 5 Ease of use | lessons check (own Playwright scripts `check.js`, `c1.js`, `c2.js`, 390 px and 320 px) | 34 patterns: 19 passed, 9 failed, 6 not checked |

### Not verified
- **3 Balance:** not run at the quick level.
- Full-level steps not run: explore, health, chaos, full campaigns, all 23 UX personas, understanding readers, ux-stranger personas.
- **Rulebook comparison:** the notebook wasn't queried. Rules findings rest on CLAUDE.md §3 and `data.js`.
- **Real phone:** headless Chromium only.
- **Two devices at once:** the phone-each modes weren't run in this quick test.
- **Coached game** (the last step of every level): not played. It needs the owner, so it is offered in the message that came with this report.
- **Not covered by the AI player:** building a character, the House, more than one enemy, being defeated through play, long efforts, a second adventure.

## Findings

Confidence follows LESSONS L7:
- **observed** = seen through the screen, with a screenshot or a saved transcript line;
- **simulated** = the state was set in code.

**About randomness:**
- The AI player ran with a seeded `Math.random` (seed 7).
- It twice put back dice it had already rolled, using the app's dice hook (`__pbDice`): transcript steps 13 and 32. Those replays feed R15; R1's lost roll (step 31) happened before any replay.
- My own scripts `c2.js` and `check.js` set dice with the same hook, so findings that depend on those rolls are labelled **simulated**.

```
[R1] [Critical] Tapping the ⓘ in "Succeed at a cost" throws away the roll
Pass: AI play | Build/seed: 50ab95f, playtester seed | Confidence: observed
Steps: Make a roll that fails → in the result, tap the words "Succeed at a cost: bare success for +1 complication" where the ⓘ sits on the second line.
Expected: The tick box toggles, or the rules open without losing the result.
Actual: The app jumps to the Rules library; the roll is gone (no story line, Momentum and the bought die not charged).
Evidence: 47-move-roll.png (the ⓘ sits inside the label); playtest-transcript.md steps 30–31. No screenshot of the jump itself was saved.
Suggested fix: Move the ⓘ out of the label, or keep the result when leaving (see R2).
```
```
[R2] [Critical] A roll result is lost on reload before "Apply result"
Pass: lessons check C2 | Build/seed: 50ab95f, dice set by hook to 1 and 2 | Confidence: simulated (dice set in code; every tap was on screen)
Steps: Play → Move → pick a drive → Difficulty 1 → Roll → the result shows (dice 1 and 2) → reload the page.
Expected: The result comes back, or is already in the story.
Actual: No dialog, no story line, roll log still 0 entries.
Evidence: c2-result-open.png, c2-after-reload.png; c2-output.txt lines 2–3: "rollLog before reload 0" / "after reload: result dialog false rollLog 0 story rolls 0".
Suggested fix: Write the roll when it is rolled; Apply then only confirms spends (lesson C2).
```
```
[R3] [Major] The character wizard is lost on reload
Pass: lessons check C1 | Build/seed: 50ab95f | Confidence: observed
Steps: Prep → New character → Next → pick an archetype → Next (Step 3 of 9, Skills) → reload.
Expected: "Carry on / Start again", or back at Step 3.
Actual: Back on Prep; nothing kept (no draft key in storage).
Evidence: c1-step3.png, c1-after.png; c1-output.txt: "after reload: NO WIZARD: New character…" and "draft keys []".
Suggested fix: Save the wizard state after each change; offer Carry on on return.
```
```
[R4] [Minor] Words typed in Set the scene are lost on reload
Pass: lessons check + AI play | Build/seed: 50ab95f | Confidence: observed
Steps: Play → Set the scene → type "The spice silo, at dawn" in Where are you? → reload.
Expected: The words are still there.
Actual: The box is empty. (The AI player's scene started as "AN UNNAMED PLACE" after a reload.)
Evidence: lessons-log.json "C7 Where box after reload": ""; playtest-transcript.md (reload note).
Suggested fix: Keep the keyword and opening boxes as you type.
```
```
[R5] [Major] The turn doesn't pass after an attack
Pass: AI play | Build/seed: 50ab95f | Confidence: observed
Steps: Start a skirmish with one NPC → "Gurney Halleck attacks" → roll both sides → Apply hit.
Expected: An attack is the character's one action, and initiative passes to the other side. Source: CLAUDE.md §3.12, "One action per turn… after each turn initiative passes to an opposing side". No data field states this: `data.js:322–326` (`initiative`) covers only Keep the Initiative and the next round's opener. Unconfirmed against the rulebook.
Actual: Banner still "SIDE A (YOURS) TO ACT — Your turn: Gurney Halleck acts", Attack still highlighted; only "does something else (Take turn)" passes the turn, so a solo player can attack repeatedly.
Evidence: 30-after-hit.png; playtest-transcript.md.
Suggested fix: Applying an attack ends that fighter's turn (with Keep the Initiative still offered).
```
```
[R6] [Major] Iconic characters have no ambition and can't get one — solo play earns almost no advancement
Pass: AI play | Build/seed: 50ab95f | Confidence: observed
Steps: Play an iconic (Gurney) → play an adventure → look for a way to write an ambition (all sheet tabs, search "ambition").
Expected: An ambition can be written, so the Ambition earn trigger can be used. Source: `data.js:805–806`, DATA.advancement.earn Ambition, 1 point minor and 3 points major.
Actual: Pregens are built with ambition '' (data-pregens.js:17); the sheet shows "—" and only a Creation-in-Play character can define one (src/sheet.js:966). After a whole adventure Gurney had 1 point. The cheapest advance was a retrained focus at 2; without retraining, a new focus cost 4 (transcript step 37).
Evidence: 55-advancement.png, 56-purchase.png, 65-search-ambition.png.
Suggested fix: Let any character write or change its ambition on the sheet (the rules' ambition-change rule already lives in DATA.creationGuidance).
```
```
[R7] [Major] A fight doesn't say it is over; End conflict is hidden
Pass: AI play | Build/seed: 50ab95f | Confidence: observed
Steps: Defeat the only enemy (track 6/5).
Expected: The app says the other side is defeated and offers lasting defeat (`data.js:314`, lastingDefeatMomentumCost 2) and End conflict.
Actual: Banner still "Your turn: Gurney Halleck acts"; End conflict only under "⋯ Conflict options"; lasting defeat never offered.
Evidence: 36-soldier-defeated.png.
Suggested fix: When one side is all defeated, show "Side B is defeated" with Lasting defeat (2 Momentum) and End conflict.
```
```
[R8] [Major] A defeated character can still roll every skill
Pass: lessons check B6 | Build/seed: 50ab95f | Confidence: simulated (defeat + lasting defeat set in code)
Steps: Mark Paul defeated with lasting defeat → Play.
Expected: A defeated character is out of the scene. Source: `data.js:316`, where recovery's outcome is "Rejoin the scene"; the app's own defeat text says "out of this scene, not dead" (`src/combat.js:392`). So rolls should be refused, or stopped with a clear "out of this scene", until recovery or a new scene.
Actual: A "You are defeated" note shows, but all five skill buttons stay active and the loop card still asks for the next roll.
Evidence: lessons-b6-defeated.png; lessons-log.json "B6 verbs still enabled": [true ×5].
Suggested fix: While defeated, the skill buttons say why they're off; main button = Open sheet (Resist / recovery).
```
```
[R9] [Major] The defender gets no focus in the attack dialog
Pass: AI play | Build/seed: 50ab95f | Confidence: observed
Steps: NPC attacks Gurney → Roll defender.
Expected: A defender with an applicable focus crits on dice at or under their skill. Source: `data.js:249`, crit.focusWidensToSkill, for any test; the defender's roll is a test, `data.js:255–257` opposedTest.defenderRollsFirst.
Actual: There is no focus toggle for the defender, so Gurney's dice 5 and 2 counted as single successes despite his Short Blades focus.
Evidence: 32-npc-attack.png; playtest-transcript.md (the NPC's attack); src/combat.js 675–753 (the defender's pool has no focus option).
Suggested fix: Add the focus toggle to the defender's pool.
```
```
[R10] [Minor] Wrong reason on the disabled Determination option
Pass: AI play | Confidence: observed
Pass: AI play | Build/seed: 50ab95f
Steps: Determination 0, drive Truth with a statement → Roll → More options.
Expected: "No Determination left".
Actual: "Determination: needs an unchallenged statement on this drive".
Evidence: playtest-transcript.md. The text is at src/roller.js:485, and the check at src/roller.js:111 folds "Determination > 0" into the statement test. The message is hidden behind the buttons in 46-advanced.png, so the screenshot doesn't show it.
Suggested fix: Give the real reason (no Determination vs no statement).
```
```
[R11] [Minor] Spec section numbers shown to players
Confidence: observed
Pass: AI play + code read | Build/seed: 50ab95f
Steps: Attack and miss → read the result. Also: End scene with a challenged statement; open the Scene card and the defeat help.
Expected: Plain words; no spec section numbers.
Actual: "…banks the shortfall (2) as Momentum (§3.7)" in a missed attack's result. The same kind of text appears in src/combat.js at line 805 and at lines 82, 168 and 384.
Evidence: playtest-transcript.md (missed attack); src/combat.js:805, 82, 168, 384.
Suggested fix: Drop the § references from player text.
```
```
[R12] [Minor] "Join them for me" writes broken sentences
Confidence: observed
Pass: AI play | Build/seed: 50ab95f, seed 7
Steps: Set the scene → fill the four boxes (stakes as "learning…") → Join them for me.
Expected: A readable sentence.
Actual: "Gurney means to learning…", "at the Gate Three"; a scene idea reads "at the a smugglers' tavern".
Evidence: 07-scene1-opening.png ("means to learning"); playtest-transcript.md step 8 ("at the a smugglers' tavern", 10-scene-edited.png) and step 28 ("the Gate Three", "means to catching"; 44-scene2-begun.png shows the player's own opening, not the draft).
Suggested fix: Don't add "the" before a name or article; keep the stakes phrase as typed after "means to" or use "wants:".
```
```
[R13] [Minor] Interrupted scene check points at people the journal doesn't have
Confidence: observed
Pass: AI play | Build/seed: 50ab95f, seed 7
Steps: Fresh game → first scene → Begin scene → check comes up Interrupted.
Expected: Ideas that don't need journal people when the journal is empty.
Actual: "someone already in your journal makes a move" while the journal is empty.
Evidence: 08-scene1-begun.png.
Suggested fix: With no one in the journal, use the "someone new" ideas.
```
```
[R14] [Minor] A new complication isn't shown on the next roll
Confidence: observed
Pass: AI play | Build/seed: 50ab95f
Steps: Name a complication ("Courier is alerted") → Fight → pick a drive → Difficulty step.
Expected: The trait is offered on the Difficulty step. Source: `data.js:250` traitRule, "because of [trait] this is … harder … the GM adjusts Difficulty".
Actual: The Difficulty step doesn't mention it; it only appears under More options → Advanced.
Evidence: playtest-transcript.md step 35 (no screenshot of the Difficulty step was saved; 52-fight-roll.png is the result).
Suggested fix: On the Difficulty step, list the character's negative traits with "makes this harder?".
```
```
[R15] [Minor] The story leaves things out
Confidence: observed
Pass: AI play | Build/seed: 50ab95f, seed 7 | Confidence: observed — the two rolls involved were replayed with the dice hook (steps 13, 32), but the missing story wording doesn't depend on the dice values
Steps: Make a Determination re-roll, a "succeed at a cost" roll and a thread move → Story so far.
Expected: The story says what happened.
Actual:
- The Determination re-roll isn't in the story.
- "Succeed at a cost" reads as plain "— success."
- The foe changes name ("two mercenaries" → "House Soldier").
- "Thread moved: …?." has doubled punctuation.
Evidence: playtest-transcript.md steps 14, 20, 32 and 40; chapters in 62-chapter1.png, 63-chapter2.png.
Suggested fix: Write the re-roll and "success at a cost" into the roll line; don't add a full stop after ? or !.
```
```
[R16] [Minor] End summaries leave out changes
Confidence: observed
Pass: AI play | Build/seed: 50ab95f
Steps: End scene (solo, in control, one thread moved); later End adventure.
Expected: The summary lists every change, before → after.
Actual: The End scene summary omits the Chaos change (5 → 4) and the thread moves. The End adventure summary says "Determination reset to start" without the new value.
Evidence: 42-scene-summary.png, 59-adventure-summary.png; playtest-transcript.md steps 27 and 38.
Suggested fix: List every change with before → after.
```
```
[R17] [Minor] Several names for one thing
Confidence: observed
Pass: lessons check + code read | Build/seed: 50ab95f
Steps: Open Library → Tutorial; Play → Long effort; start a fight; Settings.
Expected: One name for each screen.
Actual:
- Tutorial (segment, Prep tile) vs Learn to play (screen title, welcome).
- Long effort (Play chip) vs Tasks vs Extended tasks (screen title).
- Conflict vs Fight vs Battle (app bar).
- Journal (route) vs Solo play (setting).
Evidence: src/router.js lines 38–44; the "G3 tutorial screen" text in lessons-log.json; 30-after-hit.png ("BATTLE").
Suggested fix: Pick one name per screen and use it everywhere (lesson D1).
```
```
[R18] [Minor] "Chaos 5" and "TN 12" appear without a meaning
Confidence: observed
Pass: lessons check | Build/seed: 50ab95f
Steps: Fresh game → Alone → Set the scene; then make a roll.
Expected: A number says what it is where it first appears.
Actual:
- Set the scene says "…homebrew solo tool) Chaos 5." with no line on what Chaos is.
- Story roll lines end "0 successes · TN 12".
Evidence: lessons-a2-set-scene.png; lessons-log.json.
Suggested fix: "Chaos 5 — how likely things go off script (1–9)"; "TN 12 = roll 12 or under".
```
```
[R19] [Minor] Small wording slips
Confidence: observed
Pass: AI play | Build/seed: 50ab95f, seed 7
Steps: Play the session in the transcript.
Expected: Correct wording.
Actual:
- "1 successes" (in the attack dialog).
- The full roll dialog offers "Applicable focus" when the character has no focus on that skill.
- The guided roll says "Focus applies: Music (Baliset)" for a persuasion.
- The oracle's "No, but… (complication)" has no hint on how to read it.
Evidence: playtest-transcript.md steps 10 (oracle "No, but…"), 16 (Focus applies: Music), 24 ("1 successes") and 29 (Applicable focus, 45-more-options.png); 33-attack2.png, 34-npc-attack2.png; src/combat.js:737, 763.
Suggested fix: Plural fix; offer only focuses on the chosen skill; one line under "but…" answers.
```
```
[R20] [Minor] The first-launch lesson offer is marked seen before it is answered
Confidence: observed (triggered by a reload)
Pass: AI play | Build/seed: 50ab95f
Steps: Fresh launch → the lesson offer shows → reload without answering.
Expected: The offer comes back until it is answered.
Actual: The offer is marked seen as soon as it shows; a reload without answering means it never comes back.
Evidence: playtest-transcript.md step 1, 02-welcome.png.
Suggested fix: Mark it seen when Maybe later or Learn to play is tapped.
```
```
[R21] [Idea] No Minor (one-hit) NPCs to fight
Confidence: observed
Pass: AI play | Build/seed: 50ab95f
Steps: Cast chip "two mercenaries" → Link a stat block → look for a Minor NPC.
Expected: A Minor NPC can be added. Source: `data-npcs.js:22–30` tierRecipes.minor (skills 6/5/5/4/4) and `data.js:308` defeat.minorNpcsDefeatedInstantly.
Actual: The compendium has no Minor NPC, so "two thugs" became one Notable House Soldier with a 5-point track. The rules inventory already lists "defeat-minor-npc" as a gap (rules.log).
Evidence: playtest-transcript.md steps 19–20; rules.log "gaps: defeat-minor-npc".
Suggested fix: A "Minor NPC" quick-add built from tierRecipes.minor.
```
```
[R22] [Idea] The app never asks whether the experience level still fits
Pass: code read | Build/seed: 50ab95f | Confidence: predicted (no prompt found; play was too short to show one)
Steps: Search src/ for a later prompt about the experience level.
Expected: A later check that the level still fits (lesson G1).
Actual: The level is set only in Settings → Appearance; no code asks again.
Evidence: no match for a level reminder in src/ (callers of `level(`: src/screens.js, src/ritual.js, src/settings.js, src/help.js — none asks again).
Suggested fix: After two sessions, ask once whether Novice / Player / Veteran still suits (lesson G1).
```

```
[R23] [Minor] Story roll lines read "Paul Atreides figure out (…)"
Pass: lessons check | Build/seed: 50ab95f | Confidence: observed
Steps: Play → Figure out → roll → read the story line.
Expected: "Paul Atreides tried to figure out…" or "Paul Atreides — figure out…".
Actual: "Paul Atreides figure out (Understand + Duty) — failure."
Evidence: lessons-log.json "B6 screen…" text; lessons-b6-defeated.png. (The roll's dice were set to 18 and 19 by hook; the sentence wording doesn't depend on them.)
Suggested fix: Put "tried to" before the verb when no action text was typed.
```

```
[R24] [Idea] Set the scene asks for the stakes last
Pass: lessons check | Build/seed: 50ab95f | Confidence: observed
Steps: Fresh game → Alone → Set the scene.
Expected: The goal (what is at stake) first, then the details (lesson A1).
Actual: Where → Who → What is at stake → What is in the way.
Evidence: lessons-a2-set-scene.png; lessons-log.json "A set-the-scene text".
Suggested fix: Ask "What is at stake?" first.
```
```
[R25] [Idea] No real-phone checklist
Pass: file check | Build/seed: 50ab95f | Confidence: observed
Steps: Look for a real-phone check before release (lesson E6).
Expected: docs/REAL-PHONE-CHECKLIST.md or equivalent.
Actual: none in docs/ (ls docs/).
Evidence: docs/ listing: LESSONS-FOR-OTHER-APPS.md, UNDERSTANDING-REPORT.html, game-app-testing-guide.md, play-together-prompt.md, TEST-REPORT-2026-12-31.md.
Suggested fix: A short checklist run on a real phone before each release.
```

## Top 5 fixes (player impact against effort)
1. **R1 + R2: never lose a roll.** Write the roll the moment it's rolled, and move the ⓘ out of the "Succeed at a cost" label. High impact, small to medium effort.
2. **R5: the turn passes after an attack.** It's a rules fix and stops endless attacks. High impact, small effort.
3. **R6: let any character write an ambition.** This unlocks the main way to earn advancement in solo play. High impact, small effort.
4. **R7 + R8: end states stop play.** Say when a fight is won, and stop a defeated character's rolls. Medium impact, small to medium effort.
5. **R3 + R4: save half-done work.** Keep the wizard draft and the Set the scene boxes across a reload. Medium impact, medium effort.

## Lessons check (docs/LESSONS-FOR-OTHER-APPS.md, Part 1)

The project copy matches the newest play-bots copy, so there was nothing to merge.

| Pattern | Result | Evidence |
|---|---|---|
| A Ask for the goal before the details | **failed (Idea)** → R24 | Set the scene asks Where → Who → What is at stake (stakes third); the solo/GM question comes first. lessons-a2-set-scene.png |
| A Say what a word means where it first appears | **failed** → R18 | Chaos, TN unexplained on first screens |
| A An empty screen says how to begin | passed | "Scene 1 · Set the scene · 1 The keywords" on first visit |
| A Help with a blank box | passed | all 5 Set-the-scene boxes have an idea die (lessons-log.json) |
| B One bright button per moment | passed | Set the scene 1, after a roll 1. On the welcome screen the log counts 2 ("Start", "Learn to play"), but Start sits behind the lesson dialog, so only one shows (lessons-a1-welcome.png) |
| B Every result ends with a way on | passed | roll result ends with Apply result |
| B Keep the action where the hand is | passed | "What do you do?" panel pinned at the bottom (lessons-e320-home.png) |
| B One line above the first button | passed | words before the first button: roll result 9, End menu 3, End sheet 25 |
| B Order of buttons = order of use | passed | Re-roll selected, then Apply result last |
| B End states stop play | **failed** → R7, R8 | 36-soldier-defeated.png, lessons-b6-defeated.png |
| C Save half-done work | **failed** → R3, R4 | c1-output.txt; lessons-log.json "C7 Where box after reload": "" |
| C Write a result the moment it happens | **failed** → R2 | c2 output |
| C Closing a question changes nothing | passed | End sheet closed with Escape after picking "in control": story, pools, feed unchanged |
| C Don't spend a limited resource for nothing | not checked | — |
| C Owed things stay visible | passed | Name the complication stays until named (51-name-comp.png) |
| C Two devices at once | not checked | phone-each modes not run at quick level |
| C Typed words in an open dialog | not checked | dialogs were not reloaded mid-typing (R4 is a screen box, counted under "Save half-done work") |
| D One name per thing | **failed** → R17 | router.js titles |
| D No twin buttons | passed | no duplicate labels on the open scene |
| D Deleting must be findable | not checked | — |
| D A docked card mustn't cover the screen it duplicates | passed | at 320 px the newest story line and its box stay visible above the panel (lessons-e320-home.png) |
| E Every input gets the theme | passed | 0 inputs under 16 px on 9 screens at 390 and 320 px |
| E Zoom | not checked (tag read only) | viewport tag `width=device-width, initial-scale=1, viewport-fit=cover`, no max-scale (index.html); pinch and double-tap not tried |
| E Whole words at 320 px | passed | 0 px overflow on 8 screens at 320 px; UI bots' 200% text check clean |
| E Hidden must mean hidden | passed | 0 `[hidden]` elements displayed on 8 screens |
| E Decorations over text | not checked | — |
| E Real phone before release | **failed (Idea)** → R25 | no docs/REAL-PHONE-CHECKLIST.md |
| F Names with nicknames | passed | c2-output.txt line 1: `callName('Joruna "Skinflint" Vey')` → "Joruna", `callName("Lady Margot d'Arcy")` → "Margot". Note: `openingDraft` uses the full name with the nickname |
| F Capitals in generated sentences | passed | "Paul arrives at…" keeps capitals (lessons-log.json); the grammar slip in the same line is R23 |
| F Say what a number is | **failed** → R18 | "TN 12" on story lines (the roll result itself says "over 12, so they miss") |
| G Ask the level, then check it later | **failed (Idea)** → R22 | — |
| G Random help automatic where the rules say so | passed | Begin scene rolls the scene check by itself |
| G Practice mustn't count | passed | tutorial visit left characters, roll log and pools unchanged |
| G Stay true to the source rules | passed (data) | bots:rules 0 fail; R5, R9 are engine behaviour gaps against CLAUDE.md §3 |

New entries were added to Part 2 of `docs/LESSONS-FOR-OTHER-APPS.md` as an "Imperium Player" log.

## 10-minute script for real playtesters
1. Open the app fresh. Say aloud what you think you should tap first. (1 min)
2. Pick a hero, choose Alone, set a scene with your own words, Begin. (2 min)
3. Make one risky roll; read the result aloud and say what it means. Then reload the page *before* tapping Apply result — what happened? (2 min)
4. Write one sentence of what happened; add a thread if something new came up. (1 min)
5. Start a fight with someone in the scene; attack once. Say whose turn it is now. (2 min)
6. End the scene, then end the adventure. Say how you would get better at something. (2 min)
Write down every "huh?" with what was on screen.
