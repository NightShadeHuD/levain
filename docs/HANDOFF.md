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
REVISION:   T-19 done at f57269f, 2026-12-09
SUITE:      131 passed, 0 failed, 0 skipped (tracked floor 131)
GATES:      19 of 25 passed, 6 unconfigured, 7 T-19 breaks caught. SPEC §5 records the commands and simulation.
CREW:       Low-effort GPT-6 Luna and local Qwen supplied drafts. Codex checked and integrated the accepted code.
NEXT:       T-33 (Forays and Monarch dialogue). Write its brief before coding.
NOT DONE:   T-33 and later rows. The Strains controls belong to T-25.
```

## 4. Next action

```
T-33: add Forays and the eight Monarchs' dialogue and grudge display.
Reuse the Fridge combat owner and T-19's seeded strain drops. Cover resuming a saved Foray, defeat, and baking.
Ollama has qwen2.5-coder:14b. Give local Qwen and low-effort Luna bounded work. Codex verifies the result.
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
