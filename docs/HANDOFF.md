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
REVISION:   v0.1.0 release metadata and checkpoint landed at 8500aa8, 2026-12-14 (save format v22; DESIGN_OWN_THEME=1)
SUITE:      281 passed, 0 failed, 0 skipped (tracked floor 281)
GATES:      19 of 25 passed, 6 unconfigured, dist: 209 KB, pacing: all targets met; live browser verified 1280×800 Light/Dark 0px scrollbars & 390×844 mobile Feed above the fold. SPEC §5 records commands, review and verification.
CREW:       Hosted Gemini Flash builders, separate reviewer and live browser verifier directed by Antigravity.
NEXT:       Owner playtest and next-step roadmap. Optional GitHub push upon owner approval (public origin/main currently at 6b46db1).
NOT DONE:   Owner playtest follow-ups and next-step roadmap. GitHub Actions workflow intentionally omitted per owner instruction and INVARIANTS §J10. Local commit 8500aa8 awaits owner approval before pushing to GitHub.
```

## 4. Next action

```
Owner reviews the v0.1.0 release checkpoint and plans the next roadmap phase. Once approved, push to origin/main.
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
