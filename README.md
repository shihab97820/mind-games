# 🧠 Mind Games

A small, offline-first family games app (PWA). Plain HTML, CSS and JavaScript, with no build step and no server.
Everything is stored on the device. There are no ads and no tracking.

First game: **🃏 Memory Cards** with two modes:

- **🧩 Pairs**: find matching pairs. Themes: Animals, Fruits, Faces, Colours, Numbers, Dots, Picture + sound, Family photos.
- **🔢 Sequence**: flip the numbers in order 1, 2, 3… Themes: Numbers, Dots.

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
css/app.css                               all styles
js/main.js                                start-up
js/core/        router.js (screens + Back button), store.js / db.js (IndexedDB + settings),
                sound.js (synthesised sounds), ui.js (buttons, dialogs, avatars), updates.js
js/screens/     home, players, scores
js/games/       registry.js (games on the home screen), index.js, memory/ (menu, settings, game, themes)
icons/          app icons (made by tools/make_icons.py)
```

### Add a new game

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
