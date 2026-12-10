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
REVISION:   T-38 done at f7b23c3, 2026-12-10
SUITE:      168 passed, 0 failed, 0 skipped (tracked floor 168)
GATES:      19 of 25 passed, 6 unconfigured, 7 T-38 breaks caught. SPEC §5 records the commands and simulation.
CREW:       Low-effort GPT builders, a separate reviewer and Codex directing and verifying each task.
NEXT:       T-39 (Wall of the Risen, cell thoughts and the Feast). Write its brief first.
NOT DONE:   T-39 and later rows. The Strains controls belong to T-25.
```

## 4. Next action

```
T-39 covers the Wall of the Risen, cell thoughts and the Feast from design §20.
Use the existing Fridge and scene owners. Cover lasting Wall records, keyboard access for thoughts and Feast parity through time away.
Give the brief to a low-effort GPT builder. A separate reviewer checks the diff before the full gates.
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
