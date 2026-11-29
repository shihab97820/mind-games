# 🧠 Mind Games

A small, offline-first family games app (PWA). Plain HTML, CSS and JavaScript, with no build step and no server.
Everything is stored on the device. There are no ads and no tracking.

Games (open them from the home screen or the ⋮ menu at the top left):

- **Memory Cards** (1+ players, Sequence): flip the shuffled cards in order 1, 2, 3… A wrong card closes them all
  and passes the turn. Numbers or Dots, any number of cards (3–60), optional start preview (1–60 s), timer challenge.
- **Puzzle** (timed, one player), switched at the top right:
  - **Jigsaw**: drag picture pieces into place. 4–100 pieces; rows × columns fit the picture's shape.
  - **Slide**: slide picture tiles back into order (3×3, 4×4, 5×5).
- **Color Path** (timed): join same-coloured dots; lines can't cross; star cells must be crossed by their own colour.
  Medium (7×7) and Hard (9×9 / 10×10) with endless levels. Boards are generated and checked to be solvable and not
  solvable by a simple shortest-route strategy. Undo, Restart, Hint (+15 s).
- **One Stroke** (timed): draw each shape in one line. 40 s per shape, 3 lives. Solo or Versus (2–4 players).

Each game has its own **History** (trophy icon): recent games, best records and "New Best!" marks.
Players are managed from the people icon at the top right of the home screen (or "Manage" on any start screen).

## Run locally

```powershell
python tools/serve.py
```

Then open http://localhost:8765. The local server turns off caching. While `BUILD` in `sw.js` is `'dev'`, the service worker
loads from the network first, so your edits show up when you reload.

## Deploy to GitHub Pages

1. Push this folder to a GitHub repository on the `main` branch.
2. In the repo, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`. It stamps a new build id into `sw.js` and publishes the site.
   Open copies of the app then show **Update available → Update**.

## Project layout

```
index.html, manifest.webmanifest, sw.js   app shell, PWA manifest, offline cache
css/app.css, css/games.css                base styles, puzzle-game styles
js/main.js                                start-up
js/core/        router.js (screens + Back button), store.js / db.js (IndexedDB, settings, data migration),
                sound.js (synthesised sounds), icons.js (SVG icon set), ui.js (buttons, dialogs, avatars), updates.js
js/screens/     home, players (Manage Players), history (per-game History)
js/games/       registry.js (games list), index.js, memory/ (menu, settings, game, themes),
                common/shell.js (shared start/play/result screens + timer for timed games), common/pictures.js,
                puzzle/ (index.js + jigsaw.js + slide.js modes), colorpath.js, onestroke.js
icons/          app icons (made by tools/make_icons.py)
```

### Add a new timed game

1. Create `js/games/<name>.js` exporting a game object. The comment at the top of `js/games/common/shell.js` shows the
   shape: id, name, icon, colours, level settings and a `start(ctx)` function that builds the board. A game can also have
   `modes` (like Puzzle) to get the top-right mode toggle.
2. Add it to `TIMED_GAMES` in `js/games/registry.js`. It then appears on the home screen and in the ⋮ menu, with its own
   start screen, timer, History, quit confirm and result screen.
3. If it needs a new icon, add an SVG to `js/core/icons.js`.
4. Add the file to the `ASSETS` list in `sw.js`.

### Add a different kind of game

1. Create `js/games/<name>/index.js` that exports `register(router)` and registers its screens.
2. Import it in `js/games/index.js` and add an entry to `js/games/registry.js` (name, icon, colours, first screen).
3. Add the new files to the `ASSETS` list in `sw.js` so they work offline.

### Add a new card theme

Add an object to `PAIR_THEMES` or `SEQ_THEMES` in `js/games/memory/themes.js`. The comment at the top of that file
shows the shape.

### Regenerate icons

```powershell
python tools/make_icons.py
```
