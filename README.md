# 🧠 Mind Games

A small, offline-first family games app (PWA). Plain HTML, CSS and JavaScript, with no build step and no server.
Everything is stored on the device. There are no ads and no tracking.

First game: **🃏 Memory Cards** with two modes:

- **🧩 Pairs**: find matching pairs. Themes: Animals, Fruits, Faces, Colours, Numbers, Dots, Picture + sound, Family photos.
- **🔢 Sequence**: flip the numbers in order 1, 2, 3… Themes: Numbers, Dots.

Puzzle games (Easy / Medium / Hard, scores saved per player). Open them from the home screen or the ⋮ menu at the top left:

- **🌈 Color Path**: join same-coloured dots without crossing lines, dots or rocks.
- **✏️ One Stroke**: draw a shape in one line without going over a line twice.
- **🧩 Photo Puzzle**: drag picture pieces into place (4 to 36 pieces, built-in pictures or your own photos).
- **🔢 Slide Puzzle**: slide numbered or picture tiles back into order (3×3, 4×4, 5×5).
- **💡 Lights Out**: turn all the lights off; a tap flips a light and its neighbours. Has a hint button.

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
   Open copies of the app then show **✨ Update available → 🔄 Update**.

## Project layout

```
index.html, manifest.webmanifest, sw.js   app shell, PWA manifest, offline cache
css/app.css, css/games.css                base styles, puzzle-game styles
js/main.js                                start-up
js/core/        router.js (screens + Back button), store.js / db.js (IndexedDB + settings),
                sound.js (synthesised sounds), ui.js (buttons, dialogs, avatars), updates.js
js/screens/     home, players, scores
js/games/       registry.js (games list), index.js, memory/ (menu, settings, game, themes),
                common/shell.js (shared puzzle start/play/win screens), common/pictures.js,
                colorpath.js, onestroke.js, jigsaw.js, slide.js, lights.js (one file per puzzle game)
icons/          app icons (made by tools/make_icons.py)
```

### Add a new puzzle game

1. Create `js/games/<name>.js` exporting a game object. The comment at the top of `js/games/common/shell.js` shows the
   shape: id, name, icon, colours, level settings and a `start(ctx)` function that builds the board.
2. Add it to `PUZZLE_GAMES` in `js/games/registry.js`. It then appears on the home screen and in the ⋮ menu, with its own
   start screen, scores, quit confirm and win screen.
3. Add the file to the `ASSETS` list in `sw.js`.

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
