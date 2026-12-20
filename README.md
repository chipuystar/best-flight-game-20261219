# DUSKLINE COURIER — Neon Archipelago Run

Entry for the make.fun bounty **Make the best flight game**
(best-flight-game-20261219-1200): https://make.fun/bounty/best-flight-game-20261219-1200

You are the last mail pilot of the archipelago. Thread the glowing courier
rings over a sunset sea, drop the parcel on the harbour zone, and land on
runway 36 before the light goes — across three sorties of rising wind,
thinning fuel and longer courses.

## Play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and
visit the local address it prints). No build step, no network requests:
every script and font ships under `game/`.

- **Mouse** steers, **A/D** bank, **↑/↓** climb and dive
- **W/S** throttle, **Shift** boost, **Space** air brake
- **F** drop cargo, **C** chase/cockpit camera, **1–3** choose sortie
- **P** pause, **R** restart, **M** sound

Throttle discipline matters: boost burns fuel, slow flight stalls, gusts
push you off line, and the landing is graded — silk, firm, or hard arrival.
Score comes from ring centres, combo chains, the parcel drop, landing
quality and beating par time. Sound is synthesised in the browser; there
are no audio files.

## Layout

- `game/src/world.js` — seeded islands, harbour towns, ring course, runway
- `game/src/flight.js` — flight model, scoring, cargo and landing rules
- `game/src/render.js` — perspective scene: terrain, city, rings, aircraft
- `game/src/hud.js` — compass, tapes, radar, delivery plan, debrief
- `game/src/input.js`, `game/src/audio.js`, `game/src/config.js`
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

Fonts: Bungee and Chakra Petch (SIL Open Font License), shipped as woff2.
Everything else — code, art, names, sound — is original to this entry.
Licensed under MIT; see `LICENSE`.
