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
| `npx tsc --noEmit` | strict types |
| `npm run build` | the game builds into `dist/` |
| `npm run dev` | play it locally while building |
| `bash tests/gates.sh` | every gate, run on this machine |
| `bash tests/hooks/install.sh` | wires the gates into `git commit` and `git push`; run it after a clone |

## 3. Current state

```
REVISION:   T-30 overhaul landed at e5cc2b9, 2026-12-14 (save format v22; DESIGN_OWN_THEME=1)
SUITE:      254 passed, 0 failed, 0 skipped (tracked floor 254)
GATES:      19 of 25 passed, 6 unconfigured, 3 T-30 mutations caught; dist: 178 KB; live browser verified Light & Dark modes at 390px and 1280px. SPEC §5 records the commands, review and live verification.
CREW:       Hosted Gemini Flash builders, separate reviewer and live browser verifier directed by Antigravity.
NEXT:       T-30 (Owner's hour of play — AC-54) on the redesigned build, then record owner note and mark T-30 done.
NOT DONE:   T-30 awaits the owner's full hour-long playtest note (AC-54). The GitHub Actions workflow listed in T-29 remains intentionally omitted per owner instruction and INVARIANTS §J10. Changes are committed locally only; not pushed to GitHub.
```

## 4. Next action

```
Owner runs `npm run dev`, plays the redesigned Levain build for an hour (AC-54), and reports any further polish or balance adjustments. Once the owner approves, record their note in SPEC.md §5 and mark T-30 done.
```

Work rules for every task:

- Read `INVARIANTS.md`, then only your task's row in `SPEC.md` section 4 and the criteria and design
  sections it names. Do not read the whole of `docs/GAME-DESIGN.md` for a small task.
- Name each test exactly as its criterion's command says, so `npx vitest run -t "<name>"` finds it.
- Put every constant in `src/core/data.ts` (D-7).
- Run `bash tests/gates.sh` before you say a task is done, and quote its last lines.
- When the task is done: set its State in the Plan table to `done at <sha>`, rewrite §3 and §4 here, and
  add what happened (gate runs, mistakes, lessons) to `docs/kilo-notes.md`.

## 5. The plan and the measurements

The task order, the decisions and each task's State live in `SPEC.md` §4. Measurements are appended to
`SPEC.md` §5.

## 6. Session discipline

- **One writer at a time.** Never commit another session's work; never rewrite pushed history.
- **Verify the baseline before changing anything, and STOP if it is red.** A red baseline you did not create
  is information, and guessing at it destroys that information.
- **A capability named in a commit message is not a capability that exists.**
