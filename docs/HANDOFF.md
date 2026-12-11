# Handoff

> **Rewritten at the end of every session.** The next session should be able to act without re-deriving
> anything: what is verified, what is next, and what is deliberately not done.

## 1. How to use this file

Read §3 and §4. Everything else is reference. If §3 and reality disagree, **reality wins and this file is a
finding**: say so, do not reconcile it silently.

## 2. Commands

| Command | What it proves |
|---|---|
| `npm ci` | installs exactly the locked development tools |
| `npm test` | every game test |
| `npm run typecheck` | strict types |
| `npm run build` | the game builds into `dist/` |
| `npm run sim` | the pacing simulation |
| `npm run dev` | play it locally while building |

These npm commands are the checks available in a public clone. Maintainers run the additional project gates before release.

## 3. Current state

```
REVISION:   T-24 done at 6bca0ec, 2026-12-11
SUITE:      233 passed, 0 failed, 0 skipped
BUILD:      40 modules transformed, 137.28 kB
SIMULATION: `npm run sim` ended with `pacing: all targets met`
SAVE:       version 21
NEXT:       T-25 (inspect its SPEC row and write its task brief)
NOT DONE:   T-25 and later rows.
```

## 4. Next action

```
T-25 covers the page for Trials, Strains, Bakery, Chronicle, Crumb Shots and Settings. It has not been
completed. Inspect the existing controls before adding anything, because some of these panels already
exist. Keep the existing owners in `src/ui/view.ts`, `src/ui/text.ts`, `src/core/trials.ts`,
`src/core/strains.ts`, `src/core/bakery.ts`, `src/core/save.ts`, `src/core/format.ts` and
`src/core/automation.ts`. The brief must cover export and import as text or a downloaded JSON file, number
style, and a confirmed hard reset, along with the six page surfaces named in the SPEC row. Write the task
brief before implementation. Start from a green baseline and record the commands and results in the next
handoff.
```

Work rules for every task:

- Read `INVARIANTS.md`, then only your task's row in `SPEC.md` section 4 and the criteria and design
  sections it names. Do not read the whole of `docs/GAME-DESIGN.md` for a small task.
- Name each test exactly as its criterion's command says, so `npx vitest run -t "<name>"` finds it.
- Put every constant in `src/core/data.ts` (D-7).
- Run `npm test`, `npm run typecheck`, `npm run build` and `npm run sim` before you say a task is done, and
  quote their results.
- When the task is done: set its State in the Plan table to `done at <sha>`, rewrite §3 and §4 here, and
  append the measured commands and results to SPEC.md §5.

## 5. The plan and the measurements

The task order, the decisions and each task's State live in `SPEC.md` §4. Measurements are appended to
`SPEC.md` §5.

## 6. Session discipline

- **One writer at a time.** Never commit another session's work; never rewrite pushed history.
- **Verify the baseline before changing anything, and STOP if it is red.** A red baseline you did not create
  is information, and guessing at it destroys that information.
- **A capability named in a commit message is not a capability that exists.**
