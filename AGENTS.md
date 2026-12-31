# AGENTS.md

This repository is a one-page portfolio. A paper boat sails past islands, and each island presents one skill area. The page has two modes. In the tour, scrolling moves the boat along a fixed course. After the visitor clicks **Take the helm**, they steer the boat, collect seven crates, pass three gates, and dock at the lighthouse.

The stack is three.js, TypeScript, and Vite, with no UI framework. The site is static and runs on GitHub Pages.

## Commands

```sh
pnpm install
pnpm dev        # local server
pnpm test       # vitest, all tests
pnpm vitest run tests/tour.test.ts   # one test file
pnpm typecheck  # tsc only
pnpm build      # type check, then production build in dist/
```

Run `pnpm test` and `pnpm build` before you call a change done. There is no linter or formatter.

## Code layout

| Path | Contents |
| --- | --- |
| `src/content/profile.ts` | All profile copy, the crates, and the contact links |
| `src/core/` | Waves, the day and night palette, and the `Prop` interface |
| `src/game/` | Game rules and boat handling, without rendering or DOM access |
| `src/world/` | Paper models, and `layout.ts` with every position in the world |
| `src/app/` | Camera, HUD, input, sound, scroll tour, and the game loop |
| `src/main.ts` | Creates everything and runs the frame callback |
| `src/assets/sound/` | Sea loop and gull calls |
| `index.html` | The page text and all HUD markup |
| `tests/` | Vitest tests for content, tour, sailing, voyage, and sound |

Imports go one way. `core` and `content` import nothing from the other folders. `world` and `game` must not import from `app`.

## Rules for each area

### Content

- `my-profile.md` is the source for every fact about the owner. Do not invent skills, employers, dates, or numbers.
- The chapter text is in both `src/content/profile.ts` and `index.html`, so the page reads without JavaScript. Change both. `tests/page.test.ts` fails if they differ.

### World and game

- Units are world units on the XZ plane. The waterline is `y = 0`, and the boat is about 4 units long. At heading `h` the bow points along `(cos h, -sin h)`.
- Positions belong in `src/world/layout.ts`. If you move an island, a gate, or the name, check the course in `src/app/tour.ts` too. The tour tests check that the boat clears every obstacle.
- `src/core/waves.ts` defines the waves once, for the GPU and the CPU. Use `waveHeight` for anything that floats.
- Change voyage state only through `reduce` in `src/game/voyage.ts`.
- A model implements `Prop` and animates itself in `update(frame)`. Build it with `PaperKit` and the helpers in `src/world/paper.ts` and the colours in `src/core/palette.ts`.
- The frame callback runs on every display refresh. Reuse vectors and objects there instead of creating new ones.

### Sound

- `src/app/sound.ts` owns all audio. The page tries to play at load, but most browsers block audio until the visitor clicks, taps, or presses a key. Keep the gesture handlers that resume the `AudioContext`.
- The sound button shows whether sound is audible, not only what the visitor chose.
- `sea.mp3` repeats without a seam between 0.25 s and 40.25 s. If you replace the file, update the loop points.
- Add only audio with a licence that allows public use, and credit it in `README.md`.

### Page

- The page must stay readable without WebGL and without JavaScript. The `gl` class on `<html>` is present only while WebGL runs.
- Respect `prefers-reduced-motion`.
- A phone's address bar changes the viewport height while the visitor scrolls. Size the canvas with `lvh` and place the mobile cards with `svh`. With `vh`, `bottom`, or `window.innerHeight` they jump.
- Check layout changes on a wide screen and on a phone in portrait, in the tour and in the game.

## Check a change in the browser

Open the page with `?debug` to get `window.__voyage`. It exposes the voyage state, the boat, the current target, and the frame rate. `__voyage.advance(seconds)` runs the simulation forward without waiting. For scripted checks, use the `playwright` package. Install its browser once with `pnpm exec playwright install chromium`, or launch with `channel: 'chrome'` to use your own Chrome.

## Style

- No semicolons, single quotes, and two-space indentation.
- Export a `createThing()` factory that returns an interface. `CameraRig` and `PaperKit` are the only classes.
- `strict` and `noUncheckedIndexedAccess` are on. Handle the `undefined` case instead of using `!` or `any`.
- Write a comment only when the code cannot show the reason.
- Test behaviour in the pure modules. Do not mock WebGL or Web Audio.

## Deployment

A push to `main` tests, builds, and deploys the live site through `.github/workflows/deploy.yml`. Do not commit or push unless the owner asks for it. Commit messages follow Conventional Commits, for example `feat: add sea sounds`, and carry no AI attribution.
