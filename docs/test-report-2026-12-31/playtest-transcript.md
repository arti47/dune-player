# Imperium Player — solo playtest transcript (2026-12-31)

**Setup.** Served `/home/user/dune-player` with `python3 -m http.server 8477`. The driver is my own
Playwright script, using a 390×844 phone viewport, the service worker blocked, every non-local
request aborted and a seeded `Math.random` (seed 7). It presses controls by their visible label.
- `drive.js` reloads the page on every call. I used it for steps 1–17.
- `daemon.js` and `d` keep one page alive between calls. I used them from step 18 on, because a
  roll result in an open dialog cannot survive a reload.

Raw command log: `raw.log`. Screenshots: `shots/NN-*.png`. No repo files were changed by me.

Character: **Gurney Halleck** (iconic pregen). Solo play on. Two scenes, one skirmish, End scene, End adventure.

Legend: **E** = expected, **H** = happened. [seen] = observed on screen; [guess] = inference.

---

## First launch
1. **Fresh load** → a dialog: "New to this game? A short, hands-on lesson… Maybe later / Learn to play". (`01-first-launch.png`)
   My first driver attempt showed a blank screen because my network block also matched the local
   `firebase-config.js`. That was a driver bug, fixed in the driver.
2. **Next call (page reloaded without answering the dialog)** → the dialog was gone and never came
   back. The welcome carousel showed instead. E: an unanswered first-launch offer comes back. H:
   it is marked seen as soon as it is shown. [seen, triggered by reload] (`02-welcome.png`)
3. **Start → Next** → slide 2 "ROLL UNDER YOUR NUMBER", then slide 3 "PICK A HERO": 12 heroes plus
   Build my own, How to play, Playing solo?, Random character. (`03-slide2.png`, `04-pick-hero.png`)
4. **Playing solo?** → toast "Solo play is on: the scene check, Chaos and the yes/no oracle join your scenes. Now pick a hero." It stayed on the picker as expected. (`05-solo-on.png`)
5. **Gurney Warrior** → Play / Now: "SCENE 1 · SET THE SCENE", with three numbered steps (keywords, Opening, Begin). (`06-now-gurney.png`)
   Sheet facts (from storage): Battle 8, Communicate 6, Discipline 7, Move 6, Understand 5.
   Drives: Duty 8, Justice 7, Truth 6, Power 5, Faith 4. Statements on Duty, Justice and Truth.
   Determination 1. **No ambition and no assets.**

## Scene 1 — a smugglers' tavern
6. **Filled Where / Who / At stake / In the way → Join them for me.** The draft read: "…Gurney means
   to learning who is selling Atreides patrol routes… Tuek's factor Esmar, two off-world mercenaries
   are here." E: a readable sentence. H: broken grammar ("means to learning"), because "What is at
   stake?" invites a noun or gerund phrase. [seen] (`07-scene1-opening.png`)
7. **Wrote my own opening → Begin scene (next call).** The header read "AN UNNAMED PLACE / HERE
   Someone". The four keyword boxes from the previous call had been lost: the page reloaded between
   calls and unsaved keywords are not kept. [seen, triggered by reload] Scene check: **"Interrupted
   — Set the framed scene aside… someone already in your journal makes a move."** Its ideas read
   "Someone from your past…". But on the first scene of a new game the journal is empty: there is no
   "someone from your past". [seen] (`08-scene1-begun.png`)
8. **Edit → refilled the keywords → Save.** The header now shows the place, the stakes and the cast
   chips, and the ideas name Esmar. One idea reads **"Esmar turns up at the a smugglers' tavern in
   Arrakeen"**: a doubled article. [seen] (`09-edit-scene.png`, `10-scene-edited.png`)
9. **Wrote the interruption → Add.** The loop card shows "What does Gurney do next? Risky → tap a skill…". Clear. (`11-interrupt-added.png`)
10. **Ask → "Is the runner still alive and able to talk?" → Likely 65%.** Result: **"No, but…
    (complication)", rolled 88.** E: a hint on how to read "No, but… (complication)". H: the guide
    only said "Treat it as true in the story." It did not say what "but… (complication)" adds, and
    whether it is good or bad. [seen] (`12-ask-dialog.png`, `13-oracle-answer.png`)
11. **Write** showed the scene keywords and the last line. Added a prose line. (`14-write-dialog.png`)
12. **+ Thread** → "Who in the Arrakeen garrison is selling patrol routes…?" It appeared under THREADS. (`15-thread-dialog.png`)
13. **Move 6 → "palm the strip…" → Duty → Difficulty 2 → Roll** → **17, 14: FAILURE**, 1 of 2. A
    Determination re-roll was offered: "1 Determination re-rolls them all (1 left)". (`16`, `17`, `18-roll-result.png`)
    *The driver reloaded here and lost this open result. In the persistent daemon I restored the
    same dice (17, 14) with the app's own dice hook (`__pbDice`), so this was not a free re-roll.*
14. **Tapped 17 → Re-roll selected** → 3, 14: SUCCESS, Determination 1 → 0. **Apply result.** (`19-reroll.png`, `20-after-apply.png`)
    The story line reads "…tried to palm the spice-paper strip… — success. 3 14 · 2 successes · TN 14".
    **The story never says Determination was spent or that a die was re-rolled.** The roll log note
    has it ("1 Determination"); the story does not. [seen]
15. **Say what happened → Add; House nudge → Not now.**
16. **Persuade 6 → "lean on Esmar…" → Justice → 3.** The ritual says "Focus applies: Music (Baliset)
    — tap if it fits". That reads as if the focus applies, when it is just Gurney's only Communicate
    focus. I left it off. **Roll → 15, 17: FAILURE**, "+1 advancement (Failure)". Applied. (`21-persuade-roll.png`)
17. **Stuck? Roll an idea** → "Something gives way at the worst possible moment." This is generic and
    a poor fit for a failed persuasion, though it is only flavour. Wrote my own line. (`22-fail-idea.png`)
18. **Ask "Do the mercenaries draw steel?" Likely** → Yes (rolled 8).
19. **Tapped the "two mercenaries" cast chip** → "No stat block yet — link one to roll against them or
    fight them." → **Link a stat block**. The compendium has 37 entries: no mercenary, and **no Minor
    (one-hit) NPC at all**. Everything is notable or major, so two thugs become one Notable House
    Soldier with a 5-point defeat track. [seen] Picked House Soldier → Use for two mercenaries. Nothing
    confirmed the link on screen. (`23`, `24`, `25-after-link.png`)
20. **Chip again** → stat block + "Fight them — pick the kind of conflict" → **Skirmish** → `#/conflict`.
    The fighter is named **"House Soldier"**, not "two mercenaries". The story then reads "You face two
    mercenaries — Skirmish." followed by "Gurney Halleck hit House Soldier…": two names for one foe. [seen] (`26`, `27-conflict.png`)
21. **Gurney Halleck attacks.** In the attack dialog I added the soldier's Shield Belt by hand
    (Defensive assets +1). The dialog doesn't read it from the stat block. Rolled defender, then
    attack. Defender rolled **[16, 20] → "0 successes · 1 comp"**, and nothing says what the NPC's
    complication does. Gurney [17, 3] with focus → HIT, Apply (+2, +1 Momentum).
    **No control to buy extra dice or spend Determination in the attack dialog.** [seen] (`28`, `29`, `30-after-hit.png`)
22. **After Apply hit**, the banner still read **"SIDE A (YOURS) TO ACT — Your turn: Gurney Halleck acts. [Gurney Halleck attacks]"**.
    E: attacking is the turn's action, so the turn passes. H: the turn only passes when you press
    "**Gurney Halleck does something else (Take turn)**". A solo player can attack again and again. [seen] (`30-after-hit.png`, `31-take-turn.png`)
23. **House Soldier attacks** (I ran the NPC). Gurney defends with Battle + Duty, rolled [5, 2] → 2
    successes. **The defender has no focus toggle.** With Short Blades both dice are at or under 8,
    which would make 4 successes. Soldier [14, 19] → MISS. The dialog reads **"Failed attack — the
    defender banks the shortfall (2) as Momentum (§3.7)."** That is a spec section number shown to a
    player. [seen] Bank 2 Momentum. (`32-npc-attack.png`)
24. **Take turn → Next round → attack (HIT, 4/5) → Take turn → soldier attack (HIT on Gurney, 2/8) → Take turn → Next round → attack (HIT).** Soldier **DEFEATED 6/5**. "1 successes" grammar on the defender lines. (`33`, `34`, `35`)
25. **After the only enemy was defeated**, the banner still says "Your turn: Gurney Halleck acts" with
    a highlighted **Gurney Halleck attacks**. Nothing says the fight is won and nothing offers lasting
    defeat. **End conflict is hidden behind the "⋯ Conflict options" button.** [seen] (`36-soldier-defeated.png`, `37`, `38`)
26. **End conflict → Back to the story.** The story lists the fight lines and "The fight is over." Wrote a prose line. (`39-back-story.png`)
27. **End → End scene** → one sheet: "Did things go Gurney's way?", a thread review and the rules. Picked Yes mostly / Moved / a new thread → **End scene** → summary "Momentum 4 → 3 · No temporary assets to expire".
    **The summary leaves out the Chaos change (5 → 4) and the thread changes**, though both happened. [seen] (`40`, `41`, `42-scene-summary.png`, `43-after-scene1.png`)

## Scene 2 — Gate Three
28. **Keywords → Join them for me** → "Gurney arrives at **the Gate Three**… Gurney **means to catching** Kessel…" — same grammar bugs. Wrote my own opening → **Begin scene** → "As expected (d10 9 vs Chaos 4)". (`44-scene2-begun.png`)
29. **Move 6 → Truth → 2 → More options.** The full roll dialog offers **"Applicable focus (crit on ≤ 6)"**, though Gurney has **no Move focus**. [seen] (`45-more-options.png`)
    Advanced: **"Determination: needs an unchallenged statement on this drive" (disabled)**. Truth
    *has* an unchallenged statement. The real reason is that Determination is 0, so the message is
    wrong. [seen] (`46-advanced.png`)
30. **Buy 1 die (1 Momentum) → Roll → 11, 14, 13: FAILURE.** (`47-move-roll.png`)
31. **I tapped the "Succeed at a cost…" label** to tick it. The tap landed on the **ⓘ link inside the
    label**, which on a 390px phone wraps to the middle of line 2. The app **jumped to the Rules
    Library and threw the result away**: no roll in the story, Momentum still 3, the bought die not
    charged. No warning. [seen] (`47-move-roll.png` shows the layout; result screen = Rules library)
    A player can lose a roll this way, or get a free re-roll this way.
32. Restored the same dice (11, 14, 13) through the dice hook and ticked the checkbox itself →
    "Succeeded at a cost: counts as exactly 2 successes… plus one complication." → Apply. Momentum
    3 → 2. The story line reads **"— success."**, with "1 complication" in small print. It never says
    "at a cost". [seen] (`49-cost-ticked.png`, `50-cost-applied.png`)
33. **Say what happened → Name the complication → "Courier is alerted" → Add trait.** It becomes a
    trait *on Gurney*. Clear prompt. (`51-name-comp.png`)
34. **Ask "Does the courier flee…?" Even (45% at Chaos 4)** → No (rolled 46).
35. **Fight 8 → Duty → 3.** E: the new negative trait "Courier is alerted" is offered or applied as
    +1 Difficulty. H: the roll ritual's Difficulty step never mentions it. It sits only inside More
    options → Advanced. [seen] Tapped the "Short Blades / Tactics" focus → Roll **7, 14 → 3 successes
    (7 counts double)** → SUCCESS. (`52-fight-roll.png`)
36. **Persuade → Justice → 2 → 7, 7 SUCCESS.** Prose lines: Kessel names Esmar; Gurney delivers him to Thufir. (`53-persuade2.png`)

## Advancement and End adventure
37. **Sheet → Advancement**: "ADVANCEMENT · 1 POINT". **Purchase an advance**: Skill 10, New focus
    4, retrained 2, New talent 12. **Nothing is affordable.** The earn buttons:
    - **+1 / +3 Ambition**: Gurney has **no ambition**, and there is **no control anywhere to write one**. I checked every sheet tab and searched "ambition"; the search found only the rule.
    - **Peril**: "GM spends 4+ Threat". Solo has no GM, and Threat stayed 0.
    - **Impressing the Group**: there is no group.

    So solo play earned 1 point in a whole adventure. [seen] (`54-sheet.png`, `55-advancement.png`, `56-purchase.png`, `65-search-ambition.png`)
38. **Back → End → End adventure** → one sheet (way? / thread review / rules) → Yes mostly, thread 1
    Resolved, thread 2 Moved → **End adventure** → "Momentum 2 → 1 · Determination reset to start
    (cap 3) · No challenged statements to recover · Advance-purchase gate reset". The summary doesn't
    say the value Determination reset to; the header shows 1. (`57`, `58`, `59-adventure-summary.png`)
39. **Done** → "THE END OF THIS ADVENTURE — Read your story / **Spend advancement points (1)**", then
    a new Set the scene card (Chaos 3). The Spend button is offered although nothing can be bought.
    Tapping it opens the sheet. (`60-the-end.png`, `64-spend-points.png`)
40. **Read your story** → Chapter 1 (21 lines) and Chapter 2 (14 lines) read back in order, with
    "Thread moved: …?." (doubled punctuation). The record matches play apart from what is noted
    above: no Determination re-roll, no "at a cost", two names for the foe. (`61`, `62-chapter1.png`, `63-chapter2.png`)
41. **After End adventure** the sheet still shows **DEFEAT 2 / 8** from the finished skirmish, and
    "Courier is alerted" is still a trait. Nothing prompted me to clear either. [seen] Traits not
    expiring is by design (§3.17). [guess] The leftover defeat progress looks unintended.

Console: 0 JS errors in the persistent-browser session. The only messages were the expected warning
that the blocked Firebase CDN failed and the app is "carrying on locally".
