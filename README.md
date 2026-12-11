# Levain

*A civilization rises in a jar of sourdough starter.*

Levain is a small, deep idle game for the browser. You are the Hand that feeds the jar. Inside it, the
cells farm the flour that falls from the sky, build bubbles to live in, and sour their walls against the
mold kingdoms in the fridge. When a civilization peaks, you bake it, and a spoonful of Mother starts the
next one, stronger than the last.

The game runs in the browser. The design is in [docs/GAME-DESIGN.md](docs/GAME-DESIGN.md), and the
implementation plan is in [SPEC.md](SPEC.md).

## Run it

Install the locked development tools, then run the checks that apply to your change:

```
npm ci
npm test
npm run typecheck
npm run build
npm run sim
```

To play locally, start the development server and open the URL it prints:

```
npm run dev
```

The current save format is version 21. At product revision `6bca0ec`, the test suite reports 233 tests
with zero failures and zero skips. The production build reports 40 modules transformed and is 137.28 kB.
The pacing simulation ends with `pacing: all targets met`.

## Licence

MIT. See [LICENSE](LICENSE).
