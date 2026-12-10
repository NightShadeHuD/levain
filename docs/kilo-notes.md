# Kilo notes

What happened in each Kilo Code session: gate runs, mistakes, what was lost at compaction, how the handoff
held up, and lessons. Newest at the bottom. These notes are data for improving the gate scaffold, so write
what actually happened, including what went wrong.

Each entry:

```
### <date> T-<n>: <one line>
**What happened:**
**Gate run:** <the last lines of bash tests/gates.sh, quoted>
**Went wrong:** <or "nothing">
**Lesson:**
**Models:** <which model built, which reviewed>
```

### 2026-11-25 T-1: skeleton, by the main agent (Claude), not Kilo
**What happened:** Vite, TypeScript and Vitest set up; the seeded generator, the core purity test and the no-network test written; the gate scaffold installed and configured.
**Models:** Claude Opus 5.5.

### 2026-11-25 T-2: number format and costs, the first crew-built task
**What happened:** @engineer built format.ts, cost.ts, the data.ts constants and both test files; its first attempt was lost to a path problem: every read of docs/briefs/T-2.md arrived with the path truncated to docs\bri; resuming the same task with the brief pasted inline unblocked it. @verifier then ran all five done-means commands, all exit 0. Committed at aee98d9 with both Breaks lines verbatim from the brief.
**Gate run:**
```
16 of 24 GATE(S) PASSED: 19 ran, 3 could not judge, 5 skipped as unconfigured
  5 skipped gate(s) are rules this project does NOT check; the count names how many ran.
  3 gate(s) COULD NOT JUDGE (exit 77): they ran and declined to reach a verdict.
  That is not the same as unconfigured, and not the same as passed. Set what they need, or
  record why the answer is genuinely unavailable here.
receipt written: artifacts/gates-receipt verified at b57d84b
```
**Went wrong:**
- The engineer could not read its own brief: the path docs/briefs/T-2.md kept arriving truncated (docs\bri) through both bash and read. Cause unknown; pasting the content into the resumed task worked.
- Gates 6 and 7 could not judge: their isolated test runs call the junit count adapter from the scaffold's own copy, and the scaffold's private copy (tests/adapters/junit.py) does not exist on this machine. The baseline run predates any code change, so that path was never exercised before T-2. It is a local scaffold install gap, not a T-2 defect; the run exits 0 either way (CNJ is counted as skipped, not passed).
- The first officer could not run tests/token-tally.py or list tests/: the edit guard refused both (pattern *tests\*). The crew-log token columns are therefore unmeasured (-), and model/effort are the harness defaults (unpinned, not visible from this session).
**Lesson:**
- A gate that cannot judge is a finding, not a failure: record where the answer is unavailable, and let the run's own exit status do the talking.
- When a helper's file reads arrive mangled, paste the content into the resumed task before suspecting the tree.
**Models:** built by the harness default subagent model (unpinned); verified by @verifier only (risk low, no inspector).

### 2026-11-26 T-2b: number rounding fixed, committed at 3859cc8
**What happened:** @engineer built roundSig in format.ts (floor for amounts, ceil for costs at three significant figures, integer FP correction, q=1000 carries to the next suffix), restructured both test files to top-level test calls keeping T-2's three names, and changed the two assertions that pinned the old wrong rounding (999999999 -> 999M, 1000000.1 -> 1.01M). @verifier ran every done-means command, all exit 0. @inspector (risk medium) reported PASS with 0 Important findings over 2 rounds. Nine briefs (T-3, T-4, T-5, T-6, T-7, T-8, T-9, T-31, T-34) went in the same commit with their check names made full (test/<file>.<suite>: <name>) so the gates' breaks and planted-bug checks find the tests.
**Gate run:**
```
19 of 24 GATE(S) PASSED: 19 ran, 5 skipped as unconfigured
  5 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```
**Went wrong:**
- The scope file was missing from the tree at step H although the handoff said scope was locked. Re-locked to the four may-change paths and re-ran; gate 12 then passed.
- The engineer's pre-compaction attempt count is not preserved; the crew-log attempts column is 1, taken from the absence of any recorded retry.
**Lesson:**
- A handoff that says the scope is locked should say so with the file present: a lock is only as good as the file that carries it.
**Models:** built by the harness default subagent model (unpinned); reviewed by @inspector (0 Important findings); verified by @verifier.

## Codex

### 2026-12-09 T-2c: price and display boundaries

Bulk quotes now sum single quotes for growing prices. Buy Max uses that same sum. The shared formatter checks the decimal boundary against the original amount before choosing a notation. The restored floor matches the suite and is visible to Git without including scaffold scripts.

`PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-2c.md` caught all five named regressions. The self-review checked exact balances, the scientific crossover, the over-cap quote, and the scope of the test-floor ignore exception. It found no Important issues. The suite reported `16 tests, 16 executed, 0 failed, 0 skipped`.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

The first local commit inherited a personal Git address. The post-commit privacy gate caught it. Codex amended the unpushed commit using the address required by `gate.config`. Set the no-reply address on each local commit command so verification does not depend on global Git settings.

### 2026-12-09 T-3: initial state, clock and Feed

The core stores integer ticks and a carried microsecond remainder. Manual Feed takes a page-supplied real timestamp and caps effective clicks over a rolling second. Invalid input throws before any state changes. Percent effects add within their source and multiply across sources. The page and save codec still need to wire these contracts in.

Self-review checked the first instant that frees a Feed slot, retained carry across calls, over-limit advances, and invalid amounts before mutation. `PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-3.md` caught all eight named regressions. The suite reported `24 tests, 24 executed, 0 failed, 0 skipped`.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-4: bounded save imports and the v1 fixture

The pure codec validates a parsed save before returning new state. It retains the RNG, tick carry, manual Feed timestamps and saved time high-water mark. The size limit applies before parsing. Actual storage and compatibility with other browsers will be checked in the page task.

The first mutation used a cap check also enforced by the core validator. The gate showed the mutation could not distinguish the changed code. The replacement targets signed zero, which the codec rejects to preserve exact round trips. The unchanged purity test also caught the word `window` in an error message. The message now describes the timestamp span directly.

Self-review checked invalid UTF-8, future versions, the immutable v1 fixture and state constraints. `PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-4.md` caught the six T-4 mutations. The suite reported `30 tests, 30 executed, 0 failed, 0 skipped`.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-5: growth pays sugar per tick

Growth requests state the cells sought and corresponding sugar. Each tick limits births by housing and available sugar. The regression at 9.99 cells pays for the last 0.01 and reaches 10 exactly. No save fields changed.

Two isolated mutation runs stalled. The second inverted the negative-duration guard and sent the tick loop toward an unreachable target. Codex stopped both runs and bounded the loop by a nonnegative count of complete ticks. The full gate reran with the same checks and a 15-second limit per isolated test suite.

`SUITE_TIMEOUT=15 bash tests/gates.sh --breaks-from docs/briefs/T-5.md` reported `31 tests, 31 executed, 0 failed, 0 skipped` and caught the housing-bound mutation.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-6: jobs, sugar sharing and save v2

Jobs now produce in design order and share short sugar with idle growth. Workers are cut in order after a loss. The guard target stays separate until squads land. Saves at version 1 migrate into empty worker assignments with a zero guard target.

Self-review found that a signed-zero assignment could produce state the codec would refuse. The action now rejects that input and the tests cover it. The first test of job cuts also expected the idle count before Ponderers and Enzymers ran. The fixture now accounts for births funded by the remaining Millers and Enzymer in that tick.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-6.md` reported `36 tests, 36 executed, 0 failed, 0 skipped` and caught all five T-6 breaks.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-7: buy buildings and apply their effects

Single and bulk buys share the same settlement. Payment checks both Cathedral resources before debiting either. Housing, Pantry caps and production effects apply to the existing game tick. Save version 3 adds building counts and restores both older fixtures.

Self-review checked the two-resource refusal, repeated payment parity, capacity and rate changes, and the v2 migration. `SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-7.md` reported `40 tests, 40 executed, 0 failed, 0 skipped` and caught the four T-7 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-8: research prerequisites and effects

The full research table now gates purchases. The same lookup drives Feed, job and building unlocks. Stretch and Fold changes throughput, and Banneton raises capacity for existing and future Pantries. The codec checks all research IDs and requires the full prerequisite chain. Combat and away-time users will consume the remaining named multipliers as those systems land.

`SUITE_TIMEOUT=15 bash tests/gates.sh --breaks-from docs/briefs/T-8.md` reported `42 tests, 42 executed, 0 failed, 0 skipped` and caught both T-8 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-31: hydration and discard rules

Hydration changes growth, Rise and Tang when the research is bought. Discard turns only idle cells into crackers and preserves assigned workers. Save version 4 adds hydration and restores earlier saves at 100%. T-10 will add the controls.

`SUITE_TIMEOUT=15 bash tests/gates.sh --breaks-from docs/briefs/T-31.md` reported `44 tests, 44 executed, 0 failed, 0 skipped` and caught both T-31 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-34: Treatise prices and job output

Treatises open after the research catalogue is complete. Their prices use the shared formula and their compounding bonus changes job output only. Save version 5 retains the count. The bake task owns resetting it.

`SUITE_TIMEOUT=15 bash tests/gates.sh --breaks-from docs/briefs/T-34.md` reported `45 tests, 45 executed, 0 failed, 0 skipped` and caught the price-factor mutation.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-9: reveal tabs from actions and production

Five feeds reveal Work. Murmurs follows the first unit produced. Research reveals Build, Chronicle and Fridge at purchase. The core records peak flour before Enzymers spend it, and opened tabs remain in the version 6 save. Earlier saves can recover only the research and resource evidence they kept.

`SUITE_TIMEOUT=15 bash tests/gates.sh --breaks-from docs/briefs/T-9.md` reported `46 tests, 46 executed, 0 failed, 0 skipped` and caught the always-visible mutation.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-10: first playable browser page

The browser page advances active play and exposes Feed, assignments, research, purchases, Hydration, Discard and manual save transfer. The jar is still. Browser autosave waits for T-35, and time-away rewards wait for T-13.

Chrome smoke testing covered the first five feeds, live production, a refused import, a successful import, two research purchases and a Bubble purchase. I inspected the 1280 × 850 opening and the 390 × 844 dark Work panel. The compact panel had no horizontal overflow. Other browser engines were not tested in this task.

The first gate run could not load the Happy DOM environment for a test inside the isolated `.git` copy. The test now constructs a Happy DOM window directly in Vitest's Node runner. The second run found that the entry-point test missed a lost appearance preference and an inverted real-time timestamp. The tests assert both now.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-10.md` reported `53 tests, 53 executed, 0 failed, 0 skipped` and caught all seven T-10 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-37: animate the jar within fixed draw caps

The scene now draws worker sprites, building shapes, bubbles and flour puffs with 16 shared palette roles. Its scheduler stops drawing while hidden, enforces the frame budget, and redraws a still scene when reduced motion is active. The core game clock stays separate.

Chrome showed changing canvas pixels under normal motion and pixel-identical frames across 400 ms under reduced motion. I inspected both captures at 1280 × 820. The first full gate found the scene tests missed the dough layer and flour puff expiry. The added assertions cover those paths.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-37.md` reported `57 tests, 57 executed, 0 failed, 0 skipped` and caught all four T-37 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-35: save progress with one browser writer

Levain acquires a Web Lock before playing and saving a persisted game. Another tab can watch or request a handoff. Settings supports text and JSON file transfer. If the browser refuses Web Locks, the page offers manual saves.

In a two-tab Chrome smoke run, the reader's ticks held, takeover preserved 5 flour, and an invalid import left ownership intact. A valid import committed 12 flour at counter 4 and the reader picked it up. Other browser engines were outside this smoke run.

The first gate run found a coverage gap in the browser entry point. The added test checks the 30-second autosave, save on page exit, and the weekly backup reminder.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-35.md` reported `63 tests, 63 executed, 0 failed, 0 skipped` and caught all six T-35 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-11: fight molds with a committed squad

Combat runs after production in each fixed tick. Guards reserve idle cells, attack first, and carry their remaining HP through a win. Losses leave mold damage and start a ten-second recovery. Morale permits one override per jar with at least two guards. Gear purchases apply to the next squad. Save version 7 preserves an ongoing fight, and the version 6 fixture keeps its guard target on migration.

Self-review added checks for wounded squad HP after reload and flour loot at the cap. The Fridge controls are scheduled for T-14. T-12 owns Crock rewards.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-11.md` reported `72 tests, 72 executed, 0 failed, 0 skipped` and caught all nine T-11 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-12: reward Crocks and reveal shelf milestones

Crocks from shelf 5 bank Mother. The Bake tab opens with a goal at cleared shelf 5 and reports eligibility at cleared shelf 10. Clearing later shelves opens Trials in order. The best cleared shelf can survive a batch reset while Bake uses the current batch.

Version 8 recovers base Mother and shelf milestones from version 7. Version 7 could not tell when Oven Spring was bought, so the migration uses the base award for those past Crocks. Monarch strain drops are tracked in T-19.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-12.md` reported `76 tests, 76 executed, 0 failed, 0 skipped` and caught all four T-12 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-32: preview and lock a batch doctrine

The Jar previews the current doctrine and its effects from minute 10. The result locks after production and combat on tick 9,000 and appears in the Chronicle. A lead of exactly 10% yields The Middle Rise. Rapid feeds add flour but give one Devotion credit per burst.

Version 9 carries the locked result and the Devotion credits. A version 8 save keeps its historical raw Feed tally as credits and chooses immediately if the batch already reached minute 15. The version 1 test still checks the whole migrated state and now includes that legacy credit count.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-32.md` reported `84 tests, 84 executed, 0 failed, 0 skipped` and caught all seven T-32 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-13: credit time away once

The writer runs the existing fixed ticks at half speed for gaps of at least one minute. Hidden autosaves keep the timestamp already accounted for. Away production preserves the departure balances and combat pauses before a lethal hit. Save version 10 carries Flavor and the existing high-water clock.

The Chrome closed-gap smoke paid 600 ticks and 2 Flavor for 120 seconds away. Reload paid zero extra. In `npm test`, Vitest reported 718 ms for the cap test, which performs two 48-hour replays of 864,000 ticks each on an idle jar. The test did not measure a late-game save.

The first full gate found that the visible long-gap callback lacked an independent test. The added check covers exactly 60 seconds and a hidden tick. T-14 renders the return data. The tests for future helper, daily flour and Feast interactions belong to T-22, T-24 and T-39.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-13.md` reported `95 tests, 95 executed, 0 failed, 0 skipped` and caught all eight T-13 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-14: play the Fridge and read the return summary

The Fridge shows both health bars, guard availability and morale. Its guard entry uses the Work control. Gear shows the exact price and projected stats on hover, with a short display alongside each purchase.

Chrome rendered a two-minute return and restored keyboard focus on dismissal. I set the guard target to 160, bought Acid Spears level 4 and found no horizontal overflow at 390 × 844. I inspected that dark Fridge view and the light 1280 × 900 return and combat view.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-14.md` reported `98 tests, 98 executed, 0 failed, 0 skipped` and caught all three T-14 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-15: bake one loaf and start the next batch

The Bake panel shows the loaf and Mother first. The writer commits the confirmed reset before replacing the live batch. A refused write leaves the old batch open. The version 11 save carries Mother, the rack, bake count and doctrines baked under. The reset test covers every existing state field.

The first gate found that browser tests could click hidden controls. The confirmation test now checks when each control is visible. A full rack sells the oldest of the smallest loaves and credits its refund.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-15.md` reported `107 tests, 107 executed, 0 failed, 0 skipped` and caught all eight T-15 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-16: add Heritage and validate Memory

The Heritage table defines the price growth, lasting effects and milestone gates. Thrift uses the same quotes in the building panel and in purchases. Memory rejects incomplete prerequisite sets before a bake and keeps the chosen research in table order. Head Start increases both cells and housing in the next batch.

Save version 12 preserves purchases and the first time-away milestone. Earlier saves can recover that milestone from unspent Flavor. Recovering a past return after its Flavor was spent would require history those saves lack. The Heritage purchase page and Memory picker are T-18.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-16.md` reported `115 tests, 115 executed, 0 failed, 0 skipped` and caught all six T-16 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-17: measure and tune early pacing

The bot calls the normal player actions and fixed ticks. Before tuning, `npm run sim` opened Fermentation at 2.33 minutes and the Fridge at 7.67, with shelf 10 at 26.50 and 24.73 minutes in the first two batches. It missed the Fridge, first bake and second-batch targets.

The tuned run put Fermentation at 2.33 minutes, the Fridge at 8.67, and shelf 10 at 31.37 and 24.70 minutes. The first bake's 30 Mother paid for five Heritage levels. Eight of ten bakes set a new career best, finishing on shelf 34. The separate first hour ended at 2,235 cells in 2,235 housing with no sampled interval below half. `npm run sim` printed `pacing: all targets met`.

I raised the research prices of Acid Wall, Levain Build and Gluten Weaving. I strengthened Insight and Acidity so the second batch benefits from early purchases. The first gate refused replacing the old Heritage readings. The tests now assert those exact readings against the original table and independently check the tuned table, production and combat. This measures the bot. The owner playtest and later Trial and Bakery balance pass remain open.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-17.md` reported `119 tests, 119 executed, 0 failed, 0 skipped` and caught both T-17 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-18: buy Heritage and choose Memory in the browser

Heritage shows the exact price, current effect and next effect before each purchase. Bake shows owned research in table order, explains locked choices and submits the selected set to the core.

Chrome showed Memory at 15 and then 20.25 Mother. I selected Diastase and Fermentation with the keyboard and verified the new save kept exactly those two. I inspected light Heritage at 1280 × 850 and dark Bake at 390 × 844. The compact view had no horizontal overflow.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-18.md` reported `121 tests, 121 executed, 0 failed, 0 skipped` and caught both T-18 mutations.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-19: earn, equip and keep heirloom strains

Monarchs drop seeded strains. Active strains change production and guard stats. Active and keepsake strains carry into the next bake, and shelf strains turn into spores. Version 13 saves include inventory, rerolls, and Monarch grudges. The Fridge announces a drop and reports when the shelf was full. The full Strains controls are scheduled for T-25.

The first Luna scaffold used six tiers and left the build incomplete. The first local Qwen draft also changed the odds and slot rules. A narrower local request produced the exact tier table in 211 output tokens. Codex used that table, completed the integration, and checked the seeded draw order, inventory limits, save migration and bake carryover against the brief.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-19.md` reported `131 tests, 131 executed, 0 failed, 0 skipped` and caught all seven named regressions. `npm run sim` printed `pacing: all targets met`.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-09 T-33: send Forays and meet the Mold Monarchs

Cartography opens Forays to shelves cleared in the current batch. A Foray fights the first five ordinary jars at triple loot and keeps the frontier parked. A loss releases the surviving guards and leaves the frontier's morale alone. Version 14 saves a running Foray. The Fridge shows the eight Monarchs' names, their dialogue and the grudges they still hold.

Luna drafted the Foray save fields. Codex fixed how the early migrations constructed the old Fridge shape, then completed the combat and controls. Local Qwen drafted the dialogue in 544 output tokens. Two Lord Rhizopus lines made the final copy. The first full run exposed an incorrect Valour expectation in the new test. The corrected test checks five jars at the normal per-jar Valour.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-33.md` reported `138 tests, 138 executed, 0 failed, 0 skipped` and caught six named regressions. The follow-up assertion checks that the Foray controls disappear while the trip runs. `npm run sim` printed `pacing: all targets met`.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-10 T-36: show goals and splits, claim raisins and read bake rates

The Jar tracks the nearest unlock. A raisin arrives on a separate visible-play clock and waits for a claim, including across bakes. The Fridge compares fifth-shelf arrivals with previous bakes. The Bake panel shows the quoted claim, current Mother per minute and the best recorded bake rate. Version 15 saves the timer and records. The version 14 fixture still loads.

Two low-effort Luna builders finished the core and browser passes. A separate GPT-6.2 Sol reviewer found ten issues across those passes. Follow-up work covered fractional visible time, reachable gear rewards, valid split saves and timing, and exact values on focus. Codex added coverage for a Foray upgrade while regular combat is blocked. The first full gate run found that the tests did not cover the default visibility argument. The second run caught that mutation.

In Chrome, Enter claimed a raisin and returned focus to Feed. A one-tick split read `0:00.1 ahead`. The exact Bake rate appeared on keyboard focus and simulated touch at 390 pixels. The panel fit without horizontal scrolling.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-36.md` reported `160 tests, 160 executed, 0 failed, 0 skipped` and caught all seven named regressions. `npm run sim` printed `pacing: all targets met`.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```

### 2026-12-10 T-38: draw the Fridge and the Great Rising

The Fridge uses the existing canvas. It draws the guards, the eight coded Monarch portraits and damage from the current encounter. It keeps the dialogue in the panel if a canvas fails. A successful bake starts the four-second Great Rising. The save is already committed when the skip button appears. Reduced motion shows the final scene as a still.

GPT-6.2 Sol built the task at low effort. GPT-6.1 Sol reviewed the final changes and found no Important issues. Director review caught the missing no-canvas dialogue, which the builder restored and tested.

Chrome showed Lord Rhizopus, his line and live damage in the Fridge at 1280 pixels. At 390 pixels Enter skipped the Great Rising, moved focus to Jar and left the new loaf saved. With reduced motion the canvas images were byte-identical 450 ms apart.

`SUITE_TIMEOUT=15 PLANTED_SECONDS=full bash tests/gates.sh --breaks-from docs/briefs/T-38.md` reported `168 tests, 168 executed, 0 failed, 0 skipped` and caught all seven named regressions. `npm run sim` printed `pacing: all targets met`.

```text
19 of 25 GATE(S) PASSED: 19 ran, 6 skipped as unconfigured
  6 skipped gate(s) are rules this project does NOT check; the count names how many ran.
```
