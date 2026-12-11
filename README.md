# Gravewheels

Online 6–8 player zombie car-combat game on an island. / Adada geçen 6–8 kişilik online zombi ve araç çarpışma oyunu.

## Run locally / Yerelde çalıştırma

Any static server works: `npx serve .` or `python3 -m http.server`, then open `index.html`.

## Structure

- `index.html` – UI and screens
- `game.js` – game loop, cars, zombies, bots, HUD
- `world.js` – island terrain, sea, props, physics colliders
- `data.js` – cars, items, balance, local save
- `assets/` – optimized GLB models (see CREDITS.md)
- `tools/build_assets.sh` – asset optimization script
