# Levain

Levain is a browser idle game where you feed a jar of sourdough starter. Yeast cells farm flour, build bubbles, guard the jar against mold kingdoms in the fridge, and bake when a batch peaks so a spoonful of Mother strengthens the next one.

## Play locally

Install dependencies with Node.js and npm, then start the development server.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite in your browser.

## Build and verify

| Command | What it does |
|---|---|
| `npm run build` | Type-checks with TypeScript and builds `dist/` |
| `npm run size` | Checks that `dist/index.html` exists and `dist/` stays under 500 KB |
| `npm test` | Runs the Vitest test suite |
| `npm run sim` | Runs the 10-bake and 20-bake pacing simulation |

## How the game works

Tabs appear one at a time as your jar grows.

| Stage | What opens |
|---|---|
| Early jar | Feed the starter, assign cells to jobs, construct buildings, and unlock research under Jar, Work, Build, and Murmurs. You can also adjust hydration, discard starter, and choose a doctrine. |
| The fridge | Send guards shelf by shelf against mold kingdoms to earn Mother and heirloom strains. |
| Baking | Bake a rising jar to bank permanent Mother and buy Heritage upgrades before starting the next batch. |
| Deeper runs | Unlock Grain Trials, the Bakery window, earned automation helpers, Crumb Shots, and the Chronicle. |

## Your time and saves

Levain runs locally in your browser with no runtime dependencies. It has no ads or telemetry, makes no network calls, and uses no streaks. Time away counts at half speed up to your cap. Daily flour waits until you claim it.

Progress autosaves in browser `localStorage` with single-tab write protection. Under Settings you can export or import save text (JSON or base64) and download a `levain-save.json` file.

The full game design is in [docs/GAME-DESIGN.md](docs/GAME-DESIGN.md).

## Desktop and mobile packaging

Levain ships as a static web bundle in `dist/` and includes wrapper configurations for Tauri v2 (macOS, Windows, and Linux) and Capacitor (iOS and Android). Neither adds runtime dependencies to `package.json`.

### Desktop (Tauri v2)

Desktop builds require Rust (`cargo`), the Tauri CLI (`cargo install tauri-cli` or `npx @tauri-apps/cli`), and the platform WebView libraries for your OS.

```sh
cargo tauri dev
cargo tauri build
```

Tauri serves `dist/` in a desktop window and writes saves in the OS app data directory as `levain-save.json`, with `levain-save.bak.json` as a fallback. Run the Rust save tests with:

```sh
cargo test --manifest-path src-tauri/Cargo.toml
```

### Mobile (Capacitor)

`capacitor.config.json` points Capacitor at `dist/` under app ID `dev.levain.game`. Install `@capacitor/core`, `@capacitor/cli`, and `@capacitor/filesystem` locally when packaging, then build the web bundle and generate the native projects:

```sh
npm run build
npx cap add ios
npx cap add android
npx cap sync
```

Generated `ios/` and `android/` directories are ignored by Git and opened locally in Xcode or Android Studio.

## Licence

MIT. See [LICENSE](LICENSE).
