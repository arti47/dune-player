# Playtest transcript — Imperium Player, solo, 2026-12-31 (run b)

- App: http://localhost:8417/index.html, Chromium (Playwright) at 390×844, fresh persistent profile in the session scratchpad, requests to gstatic.com aborted.
- Driver: `drive.cjs` (one sequence of steps per call, controls found by visible text; profile kept on disk between calls). Helpers: `d.sh` (run steps), `w.sh` (reopen the wizard draft), `atk.sh` (one attack in the fight). Raw log: `raw-log.txt`.
- No dice hook and no game state set in code. Dice were random throughout.
- **Driver side effect, stated plainly:** each driver call ends by closing the browser and the next one reloads the page. Three times this changed play: (a) step 13: a roll result was still on screen when the call ended, so on reload the app wrote it, and my next call rolled the same action again — two rolls are logged for one action; (b) steps 30–33: two rolled attacks were dropped when the page reloaded (or I closed them), and I rolled the attack again; (c) step 38: the Altered twist I meant to add was never written because its idea list changes on every reload. These are listed below as they happened.
- Console: the whole run logged only `Failed to load resource: net::ERR_FAILED` + `Cloud sync failed to start (carrying on locally): … gstatic.com/firebasejs/…` (132 each — once per page load, caused by the gstatic block the brief asked for). No page errors and no other console errors.
- Note: files named `c*.png` and `lessons-*` in this folder were not made by this run.

| # | What I saw | What I tapped / typed | What happened | Screenshot |
|---|---|---|---|---|
| 1 | First launch: “New to this game? A short, hands-on lesson…” | Maybe later | Welcome carousel | 01-first-launch, 02-welcome |
| 2 | Carousel → “Pick a hero” (12 iconics, Build my own, quiet links) | Start, Next, **Playing solo?** | Toast: “Solo play is on: the scene check, Chaos and the yes/no oracle join your scenes. Now pick a hero.” | 03-pick-hero, 04-solo-on |
| 3 | Wizard Step 1 of 9, Concept | Build my own → Complete now → No faction template → Next | Archetype list (20) | 05-wizard-step1, 06-wizard-archetype |
| 4 | Reopened after a reload: “Carry on with the character you were building? You had reached step 1.” | Carry on | Draft kept (draft works across reloads) | 06-wizard-archetype |
| 5 | Archetype | Infiltrator (Discipline / Move) | Skills: Discipline 6 primary, Move 5 secondary, rest 4, 5 points | 07, 08-skills |
| 6 | Skills | +2 Discipline, +2 Move, +1 Battle, one more + on Discipline | Points 0; Discipline stayed at the cap of 8 | 09-skills-spent |
| 7 | Focuses: Discipline “Infiltration” and **Move “Precision”** pre-filled, both tagged SUGGESTED | changed Move to Stealth; free focuses Short Blades (Battle), Traps (Understand) | “Precision” disappears from the Move list once unselected — see Issue R1 | 10-focuses, 11-focuses-done |
| 8 | Talents: Subtle Step suggested, not ticked | Subtle Step, Driven, Deliberate Motion | 3/3 | 12-talents, 13-talents-picked |
| 9 | Drives: Truth 8, Power 7 pre-filled | Duty 6, Faith 5, Justice 4; wrote my own three statements | OK | 14-drives, 15-drives-done |
| 10 | Assets | Bodkin, Cibus Hood, Shigawire Garrote | 3/3 | 16-assets, 17-assets-picked |
| 11 | Finishing (step 8 says “Review complete. ‘Create character’ saves…” although Review is step 9) | Name Ilesa Vane, trait “Quiet as dust”, Ambition “Expose the traitor who sold my first master”, appearance | → Review | 18-finishing, 19-finishing-filled |
| 12 | Review shows every section correctly | Create character | Sheet; Determination 1 | 20-review, 21-sheet |
| 13 | Prep → Create a House: “1. House · Type” | House Varrow, House Minor (“1P / 1S domains · 1 Threat/player”) | Domains | 22-prep, 23-house-type |
| 14 | Domains | Espionage primary, Political secondary | Homeworld | 24-house-domains |
| 15 | Homeworld | Tessaly IV, Always rainy, Mainly towns, Violent, Hard on crime, labour in fear, keeps its wealth | Banner | 25-house-homeworld |
| 16 | Banner | Crest “Silver key”, colours “grey and silver” | Traits | 26-house-banner |
| 17 | Traits: help text reads “…use the domain names **in houseDomains** (Artistic, …)” | Reputation “Secretive” | Roles — Issue U5 | 27-house-traits |
| 18 | Roles: “Choose a character or type an NPC name” — plain text boxes | Ruler “Lord Corvin Varrow”, Spymaster “Ilesa Vane” | Enemies | 28-house-roles |
| 19 | Enemies (House Minor needs 1) | Name House Orlenn, Roll Hatred & Reason, Add enemy, Establish House | Lands on Play, Scene 1 “Set the scene”. Threat shows 0 (House Minor said 1 Threat/player) — Issue R7 | 29, 30, 31, 32-house-established |
| 20 | Set the scene | Stakes “steal the Orlenn cipher ledger”, Where “the Orlenn counting-house in Tessaly port”, Who “Master Hask (the night clerk)”, In the way “a shielded vault door”, **Join them for me** | Good opening sentence drafted | 33-scene-keywords |
| 21 | | Begin scene | Scene check “Interrupted” (d10 3 vs Chaos 5) with 3 ideas | 34-scene-begun |
| 22 | | “Guards arrive at the Orlenn counting-house…” → Add | Guide card “What does Ilesa do next?” | 35-interrupt-added |
| 23 | Move 7 → “Why is Ilesa doing this?” (5 drives, roll-under numbers) | “slip into the rafters…”, Power, Difficulty 2, focus Stealth, Roll | **Success**: [7, 3], TN 14, both count double (focus ≤ 7) → 4 successes, +2 Momentum. Correct. | 36, 37, 38-roll1-result |
| 24 | (driver side effect a) the result was on screen when the call ended; the reload wrote it; my next call rolled the action again | Apply result | Story now shows two rolls for one action ([7,3] +2 and [12,5] +1); Momentum 3. Rolls have no Remove — only prose lines do | 39-after-apply, 40-removed-duplicate |
| 25 | | Say what happened → Add; **Ask** “Is the ledger kept inside the shielded vault?”, Likely 65% | “No · rolled 72 (Yes needed 65 or less)” | 41-ask-open, 42-oracle-answer |
| 26 | Write sheet shows Where/Who/At stake/In the way + last line | Wrote “The vault is a decoy…” | Added | 43-write-sheet |
| 27 | + Thread | “Why does a night clerk carry House Orlenn cipher ledger?” | Thread chip appears | 44, 45-thread-added |
| 28 | Endure (Discipline) 8 + Duty 6, Difficulty 1, focus Infiltration offered | Roll → Apply | **Failure** [20, 16], 1 complication. Named it “Spotted in the rafters” (becomes a trait) | 46-roll2-result, 47, 48, 49-complication-named |
| 29 | Long effort → Long efforts screen (sandworm starters, Custom task) | Custom task “Lift the ledger from Hask unseen”, requirement 6, Create | Task 0/6 with **Record success** (no roll) | 50, 51, 52-task-created, 53-record-success |
| 30 | Back to story, Move + Power, Difficulty 2; Difficulty step lists “Spotted in the rafters (+1)” | Tapped it (need 3), focus, More options → Advanced → bought 1 die | “Cost: 1 Momentum” — **Subtle Step’s free first die on a stealth Move test is not applied** — Issue R2 | 54, 55, 56, 57-advanced, 58-bought-die |
| 31 | | Roll → Apply | **Success** [2, 9, 10] vs Difficulty 3: 4 successes, +1 Momentum; Momentum 3 −1 +1 = 3. Correct | 59-roll3-result |
| 32 | Tapping the task pill in the header | Record success → Add progress | 2/6, story line “+2 (2/6)”. I had to leave the story and enter it by hand — Issue U3 | 60, 61-task-2of6 |
| 33 | End → End scene sheet (in control? thread review, rules) | Yes, mostly; No change; End scene | “Momentum 3 → 2 · Chaos 5 → 4” | 62, 63, 64-scene1-summary |
| 34 | Scene 2 | Docks, Captain Ruel (Orlenn house guard), “Orlenn guards closing the dock gate”, my opening, Begin scene | Scene check **Altered** (d10 4 vs Chaos 4) + 3 twists | 65-scene2-begun |
| 35 | (driver side effect c) I tried to add “Ilesa has been seen…” twice; the twist list changes on every reload, so it never matched; once I moved on, the Altered box was gone | — | The story has no Altered detail for scene 2 | 98-story-scene2 |
| 36 | Tap Captain Ruel: “No stat block yet” | Link a stat block → House Soldier — notable → Use for Captain Ruel → Skirmish | Conflict opens; the fighter card is called **“House Soldier”, not Captain Ruel** — Issue U4 | 66–71-conflict-start |
| 37 | Attack dialog: defender rolls first; defensive-assets stepper; attacker drive; focus | +1 defensive asset (his Shield Belt), Duty, Short Blades focus, Roll defender, Roll attack | Defender [13,11] 1 + 1 asset = Difficulty 2; Ilesa [15,10] 1 → MISS, “Bank 1 Threat”. (driver side effect b) the call ended without Bank; on reload **the attack was gone** and it was still Ilesa’s turn | 72, 73-attack1-result |
| 38 | Tested Close: rolled again → [20, 19] 0 successes, 1 complication, MISS → tapped **Close** | — | Nothing written: no Threat, no complication, still Ilesa’s turn — Issue S1 | 74-attack2-result, 75-after-close |
| 39 | Rolled again → HIT [5,5] (driver ended the call before Apply — lost again). Rolled a fourth time and pressed the button in the same call | Bank 2 Threat | MISS (attack 4 is the one that counts), Threat 2, Side B to act | 76, 77, 78-after-attack |
| 40–46 | Rounds 1–4, defender always first. Soldier: HIT 2 (2/5), HIT 2 (4/5); Ilesa: four misses, each giving the GM 1–2 Threat; one Soldier miss banked 1 Momentum to my side | Next round between rounds | The arithmetic checked out on every roll. Ilesa’s complications (“Spotted”, later the shoulder) are **never offered in the attack dialog** — Issue R4 | 79–88 |
| 47 | Round 4 Soldier HIT → Ilesa 6/5. Banner: “THE FIGHT IS WON — Side A is defeated… Make it lasting (2 Threat) · End the fight” | — | **Resist Defeat was not offered when the hit landed**; it is behind the fighter’s ⋯ → “Open sheet — Resist Defeat / recovery” — Issue S2 | 89-fight-won, 90, 91-ilesa-more |
| 48 | Sheet Defeat box: “1 · Take the point below. 2 · Stay in now with Resist Defeat, or let an ally bring Ilesa back later…” | +1 advancement point (Pain) | Points 1 | 92-sheet-defeated, 93-pain-taken |
| 49 | Resist Defeat → “Quality of the weapon…” 0 → “what problem does it leave?” | “Lasgun-burned shoulder” | Momentum 3 → 2, defeat 0/5, trait added, back in the fight (round 4; already acted). The Pain point stayed — Issue R5. **The story still ends “House Soldier hit Ilesa Vane for 2 — defeated.”** — nothing says she resisted — Issue S3 | 94, 95, 96-resisted, 97, 98-story-scene2, 99 |
| 50 | Round 5: Ilesa misses ([12,9] vs Difficulty 3), Soldier misses (2 Momentum to me) | — | Momentum 4, Threat 9 | 100, 101 |
| 51 | Wanted to run for it. “Ilesa Vane does something else (Take turn)” only passes the turn; no roll. Ended via Conflict options → End conflict (confirm) | — | “The fight is over.” | 102, 103, 104-conflict-ended |
| 52 | Move + Duty, Difficulty 2 + “Lasgun-burned shoulder” = 3 | Roll → Apply | **Failure** [19, 6]; “+1 advancement (Failure)” shown (Difficulty 3+). Wrote that the ledger is lost in the harbour | 105-escape-roll, 106 |
| 53 | Sheet → Advancement “2 points … You can buy 1 each adventure, now or when it ends” | +1 Ambition (minor), Purchase an advance | 3 points. Skill +1 costs 10, New focus 4, **Asset Quality +1 costs 0** — Issue R3 | 107, 108, 109-asset-quality-cost |
| 54 | End → End adventure sheet | No, not really; thread Moved; new thread “Who in House Orlenn will dive for the lost ledger?”; End adventure | Summary: Momentum 4 → 3, Resist Defeat reset, Determination 1 → 1, gate reset, Chaos 4 → 5, thread lines. Threat stayed 9 — Issue R7 | 110, 111-adventure-summary |
| 55 | “THE END OF THIS ADVENTURE … Read your story · Spend advancement points (3)” | Spend advancement points → Advancement → Purchase: New focus, Retrain (drop Traps), Move → Swim | “Cost 2 of 3 points · retrained from 4” → Buy. 1 point left; focuses now Infiltration, Stealth, Short Blades, Swim | 112, 113, 114, 115, 116-bought, 117 |
| 56 | New adventure: Scene 3 (still “Session 1 · Scene 3”) | Fishmonger’s loft, Old Sefa (a harbour diver), my opening, Begin scene | Interrupted (d10 1 vs Chaos 5, “Ambiguous omen”); wrote my own event | 118-adv2-scene |
| 57 | Persuade (Communicate 4) + Truth 8, Difficulty 1 | Roll → Apply, Say what happened | **Success** [3, 6] TN 12 → 2 successes, +1 Momentum (Momentum 4). Story line added | 119, 120, 121-adv2-story-full |
| 58 | Prep shows House Varrow | — | House saved | 122-prep-house |
