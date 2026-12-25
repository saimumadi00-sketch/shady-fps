# Crosscurrent

A browser FPS with an operator-select front end, offline 5v5 against bots, and private server-authoritative multiplayer. Everything is bundled locally: no account or remote asset download is required. Characters are procedural soldier models at human proportions, with kit that differs by class and team tape on the arms and headgear. Weapons are low-poly models built in code; gun and reload sounds are recordings credited in `THIRD_PARTY_NOTICES.md`.

## Demo

![Team Deathmatch on Old Dhaka: looking down the bazaar street, with a teammate on the right](docs/media/gameplay.webp)

| **Operator select** | **Team Deathmatch — Sadarghat** |
|---|---|
| ![Operator select: NOVA in Old Dhaka, weapon stats, finish and sight](docs/media/setup.webp) | ![Under the launch terminal's long shed, a painted truck on the right](docs/media/tdm.webp) |

![Conquest on FreeDM Outpost: contesting Central Yard with sector status along the top (earlier build)](docs/media/conquest.webp)

![Phone in landscape on Lalbagh Fort: joystick, Sprint, and the Fire, Aim, Reload, Jump, Crouch and Swap buttons](docs/media/mobile.webp)

*Captured from the production build in headless Chromium, with a test script at the controls (software rendering, so the fps counter reads lower than on real hardware). Play it yourself in under a minute: see below.*

## Play locally

- **PyCharm / Python:** run `main.py`. It serves the production build and opens the browser.
- **Node:** run `npm run preview`, then open **http://localhost:8080**. The checked-in `dist/` is ready to serve; no npm install is needed.
- If port 8080 is busy: `python main.py --port 8081` or `PORT=8081 npm run preview` (PowerShell: `$env:PORT=8081; npm run preview`).
- `file://` URLs are not supported; use any static HTTP server.

The root page opens the operator plate: pick an operator from the file tabs on the right (or press 1–4), change sight, finish and weapon on the call-outs beside them, choose mode, map and bot difficulty on the bottom strip, then **Deploy**. **Mission** (map, rules, private room) and **Settings** open in a drawer over the plate. Desktop play captures the mouse; Escape pauses. Touch controls are detected automatically (landscape required in matches).

## Modes

**Team Deathmatch — three maps**, picked under *Map* on the setup screen (or `?map=` in the URL): *Old Dhaka* (`dhaka`, a bazaar street, narrow galis and courtyard houses inspired by Shankhari Bazar), *Sadarghat* (`sadarghat`, a river launch terminal with an open shed, cargo stacks and an open river edge: jump the parapet and you have 5 seconds to get back in the fight) and *Lalbagh Fort* (`lalbagh`, a Mughal garden around a walk-through tomb). Private rooms use the host's map. 5v5, first to 30 eliminations (15/30/50 configurable), 7-minute timer (3/7/10). Higher score at timeout wins; equal scores draw.

**Conquest — FreeDM Outpost.** An adaptation of the BSD-licensed FreeDM MAP01 layout with three sectors: A / West Depot, B / Central Yard, C / East Relay.

- Stand within 3.2 m of a flag with line of sight to capture. Neutral flags take 8 s; enemy flags take 5 s to neutralize, then 8 s to capture. Both teams present = contested, progress stops. Unattended progress decays.
- Each team starts with 150 tickets. Every death costs one. Every 2 s the team holding fewer sectors loses tickets equal to the difference. Zero tickets ends the match; at the time limit, more tickets wins.
- **Forward spawns:** you deploy beside an owned, uncontested sector when no enemy is within 20 m of it, otherwise at base. Spawns prefer points closest to sectors your team still needs. The HUD shows `DEPLOYED AT <sector>`.

Bots pick capture targets (spreading across sectors), defend, fight while advancing, and retreat to cover when wounded. Easy/Normal/Hard change reaction time, aim error, speed and perception rate.

**Bangla.** The **বাংলা / English** button at the top right switches the whole game, numerals included; a browser set to Bangla starts in it. Shop signs, murals and trucks carry Bangla lettering in both languages, and the squads have Bangladeshi names. Text lives in `src/bangla.js` (anything missing there stays in English), sign lettering in `src/maps/bangla-signs.js`.

There are no simulated systems in the front end: no fake ranks, levels, party chat or matchmaking.

## Controls

| Action | Desktop | Touch |
|---|---|---|
| Move | WASD | Left joystick |
| Look | Mouse | Drag the right side, or drag while holding FIRE |
| Fire | Left mouse | FIRE |
| Aim down sights | Hold right mouse | AIM (toggle, lights up while on) |
| Reload | R | RELOAD |
| Jump | Space | JUMP |
| Sprint | Shift while moving forward | SPRINT (locks until you let go of the stick after a run), or push the joystick fully forward |
| Crouch / slide | C or Ctrl; press while sprinting to slide | CROUCH (toggle); tap while sprinting to slide |
| Slide cancel | Space during a slide | JUMP during a slide |
| Primary / sidearm | 1 / 2 | — |
| Swap weapon | Q or mouse wheel | SWAP |
| Pause | Escape | PAUSE (top right) |

Keyboard keys can be rebound under **Settings › Key bindings** (the Settings tab of the front end); a key that is already taken swaps with the action that had it. Settings also holds mouse, aim-down-sights and touch look sensitivity, invert Y, volume, field of view, graphics and reduced motion. If the browser denies mouse capture, hold right mouse and drag to aim. Slides last up to 0.8 s (9.4 → 3.4 m/s), keep their entry direction, and have a 0.65 s cooldown. **Sprint-out:** sprinting lowers the gun. Pulling the trigger ends the sprint, and the first round waits for the weapon's sprint-out time (SMG 0.10 s, AR 0.20 s, DMR 0.32 s, LMG 0.40 s, pistol 0.08 s); a semi-automatic press made mid-sprint is held until the gun is up. A slide still fires from the hip after the same delay, with a 1.7x wider cone. Aiming down sights also ends a sprint.

## Classes and weapons

Every class carries one primary (slot 1) and the shared pistol (slot 2). Class and primary are chosen before a match from that class's armoury; respawning keeps class and equipped weapon and refills only that weapon's ammunition. Bots draw from the same armouries, and the same squad slot on both teams gets the same gun so a match stays even.

| Class | Primary | Role |
|---|---|---|
| Assault | AR | Best all-round medium-range rifle |
| Engineer | SMG | Fastest handling, most accurate moving and hip fire; falls off early |
| Support | LMG | 100-round belt and fastest close TTK, but slow ADS, heavy, long reloads |
| Recon | DMR | Precise aimed fire, 2x headshots; poor hip fire and mobility |

### Armoury

Each class picks from modern and WW2 guns. Every gun inherits its archetype's handling (spread, recoil pattern, weight, ADS time) and changes damage, rate of fire and magazine:

| Class | Gun | Era | Damage near → far | RPM | Mag | Notes |
|---|---|---|---:|---:|---:|---|
| Assault | AR | Modern | 28 → 18 | 650 | 30 | Baseline rifle; takes optics |
| Assault | AK-74 | Modern | 31 → 20 | 600 | 30 | Harder hitting, slower; takes optics |
| Assault | StG 44 | WW2 | 30 → 19 | 540 | 30 | Iron sights |
| Assault | M1 Garand | WW2 | 50 → 38 | 300 | 8 | Semi-automatic, en-bloc clip pings when empty |
| Engineer | SMG | Modern | 24 → 10 | 850 | 28 | Baseline; takes optics |
| Engineer | UMP45 | Modern | 27 → 13 | 650 | 25 | Takes optics |
| Engineer | Thompson M1A1 | WW2 | 28 → 12 | 700 | 30 | Iron sights |
| Engineer | MP 40 | WW2 | 26 → 12 | 520 | 32 | Slow and controllable, iron sights |
| Recon | DMR | Modern | 45 → 34 | 260 | 16 | Baseline; takes optics |
| Recon | SVD | Modern | 52 → 40 | 200 | 10 | Fixed scope |
| Recon | Kar98k | WW2 | 88 → 70 | 46 | 5 | Bolt action, fixed scope; a head shot kills |
| Support | LMG | Modern | 26 → 17 | 700 | 100 | Baseline; takes optics |
| Support | M249 SAW | Modern | 24 → 16 | 800 | 100 | Takes optics |
| Support | MG 42 | WW2 | 23 → 16 | 1100 | 50 | Fastest fire in the game, short belt, iron sights |

All guns and optics are low-poly models built in code (`src/proc-guns.js`), and other soldiers carry simplified versions of the same guns. The ten guns beyond the baseline five and the pistol reuse the baseline recordings at a shifted pitch.

Archetype tuning follows [WEAPON_ROLE_DESIGN.md](WEAPON_ROLE_DESIGN.md):

| Weapon | Damage near → far | Falloff (m) | RPM | Mag | Reload partial / empty (s) | Head | Hip / ADS spread (°) | ADS (s) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| AR | 28 → 18 | 20 – 80 | 650 | 30 | 2.15 / 2.65 | 1.5x | 1.7 / 0.10 | 0.22 |
| SMG | 24 → 10 | 10 – 45 | 850 | 28 | 1.80 / 2.15 | 1.5x | 1.15 / 0.16 | 0.14 |
| Pistol | 30 → 18 | 12 – 40 | 330 | 12 | 1.30 / 1.60 | 1.5x | 1.0 / 0.15 | 0.12 |
| DMR | 45 → 34 | 45 – 160 | 260 | 16 | 2.50 / 3.10 | 2x | 4.0 / 0.025 | 0.34 |
| LMG | 26 → 17 | 30 – 110 | 700 | 100 | 4.80 / 5.80 | 1.5x | 3.2 / 0.20 | 0.38 |

- Damage falls off linearly between the two distances; the head multiplier applies after falloff. Actors have separate head and body hitboxes sized to the drawn soldier: the head volume is the top 0.3 m (head, helmet and neck, 0.30 m wide), the body volume is 0.60 m wide.
- Spread is a cone that blends from hip to ADS over the weapon's ADS time and is multiplied while moving (per weapon), sliding (1.7x) or in the air (2.2x), or reduced while crouched still (0.85x).
- **Shot bloom:** every round widens the cone a little, up to a cap, and it eases off after a 0.1 s pause, so controlled bursts stay tighter than a held trigger. Growth / cap in degrees, recovery per second: AR 0.025 / 0.40 / 1.0, SMG 0.035 / 0.55 / 1.4, pistol 0.05 / 0.40 / 1.4, DMR 0.12 / 0.28 / 0.7, LMG 0.04 / 0.50 / 0.6. Switching weapons does not clear it. The hip crosshair shows the live cone.
- **One in the chamber:** reloading with rounds left keeps the chambered round, so the AR, SMG, pistol and DMR come back with magazine + 1 (31, 29, 13, 17). An empty reload, and the open-bolt LMG, fill to the plain magazine size.
- **Suppression:** a round passing within 1.5 m of your head, without cover in the way, cracks past and closes in the edges of your view for up to 0.9 s (the LMG suppresses hardest). It is feedback only: it never moves your aim or changes hits.
- **Recoil patterns** (`RECOIL_PATTERNS` in `src/weapons.js`): each gun climbs in a learnable shape with a harder first kick and a fixed sideways drift plus a little random jitter. The AR pulls right, then swings left mid-magazine and steadies. The SMG zigzags tightly. The LMG kicks hard, drifts left, then settles once the belt is running. The pistol and DMR give one mostly vertical kick per shot. When you stop firing, part of the climb eases back on its own: 55% AR, 65% SMG, 75% pistol, 70% DMR, 45% LMG. Pulling the mouse down during or after a burst counts against that recovery, so the view never drops below where you put it. Offline play, the server and online client prediction all run the same rules.
- Shot feedback is presentation only and never changes hits: the muzzle flash lights nearby surfaces, taking a hit jolts the view and shows an arc toward the shooter, plus a camera punch that settles back, tracers, muzzle flashes on other players, sparks, dust and wall marks on impact, blood on body and head hits, ejected brass, and a hitmarker that is white for body hits, gold for headshots and red for kills (each with its own sound).
- Movement speed scales with the carried primary's weight (also while the pistol is drawn); ADS strafe speed is per weapon.
- 100 HP; regenerate 8 HP/s after 6 s without damage. 3 s respawn with a 1.5 s spawn shield that firing ends. In Team Deathmatch you return at a random spot 2.5–8 m from the teammate closest to where you fell, at least 18 m from any enemy and out of their sight; if there is none, at a random safe spot by your base. No friendly fire; teammates block shots.

Finishes and optics are cosmetic.

**Audio:** recorded reports are layered with a low thump and the action cycling, and run through a generated outdoor reverb, so distant gunfire is mostly echo. Your own gun rings out after the last round because each shot cuts off the one before it. Every round is heard where it lands, from both sides and online too: a crack and debris on walls, a thud on bodies. Positioned sounds arrive after the time sound takes to cross the distance, and incoming fire muffles what you hear. Hit, headshot and kill confirms, footsteps, the near-miss crack and falling brass are synthesized.

**Hit markers:** four diagonal ticks animated every frame: white for a hit, amber for a headshot, larger and red for a kill (a kill is not overwritten by later hits from the same burst).

**Viewmodel:** the gun and hands render with their own 58° field of view (42° when aiming, 46° for the pistol), held close on the right with the stock off screen. Aiming brings the rear sight 0.2 units from the eye, and the support hand, hidden under the rifle, is not drawn. The reflex sight's dot is a HUD element fixed on the point of aim, lit once the sight is nearly up. First-person gloves and sleeves use field colours; the bright class palette stays on third-person models.

The HUD carries a heading tape under the scoreboard (north is the map's -Z; Conquest sectors ride on it at their bearing). The minimap (`src/minimap.js`) shows teammates and sectors; an enemy appears only while on screen with a clear line of sight, or for one second at the spot of a gunshot within hearing range.

## Private multiplayer

**Play with Friends** opens shared Conquest or TDM rooms for up to 10 humans (five per team); bots fill empty slots.

1. Install **Node.js 20+** and run `npm run multiplayer` (PowerShell: `npm.cmd run multiplayer`). No npm install is needed for the checked-in build.
2. Open `http://localhost:8080`, click **Play with Friends**, choose mode and loadout, then **Create Room**.
3. Friends on the same network open the **Friends on your Wi-Fi** address the server prints (e.g. `http://192.168.1.20:8080`) and join with the room code. Allow Node through your firewall if needed.
4. The host clicks **Start Shared Match**, then everyone clicks **Enter Shared Match**.

`PORT` changes the port; `HOST=127.0.0.1` restricts to this computer; `IDLE_TIMEOUT_MS` changes the 5-minute inactivity kick. `main.py` and `npm run preview` are static servers and cannot host multiplayer. For friends outside your network, run the same server on a reachable machine with HTTPS via a reverse proxy, with response buffering disabled for `/api/events` (`proxy_buffering off` in nginx). Static hosts such as GitHub Pages cannot run matches.

**How it works.** The server runs the same simulation as offline play at 60 Hz and streams snapshots at 20 Hz. Clients send input 30 times per second (the server rejects more than 60 requests per second). The server owns movement, shooting, ammo, damage, respawns and scoring. The client owns its **view angles**: mouse movement turns the camera immediately and the client sends absolute yaw/pitch tagged with its current life, so a late packet can never override the facing assigned at respawn. Recoil and the shot sound are predicted locally. Remote players interpolate through a 100 ms buffer. Snapshots omit other players' ammo and internal movement state.

**Movement prediction.** The client runs the same movement code as the server on numbered 60 Hz commands, so your own movement responds immediately. The server applies one command per tick, which caps speed whatever a client sends, and echoes the last one it applied. On each snapshot the client resets to the server's position, replays the commands the server has not applied yet and smooths small differences; it snaps after 3 m, a respawn or a death.

**Hit rewind.** Each shot carries the time of the remote poses the shooter was looking at. The server keeps a short pose history and tests the shot against other players where they were then, never moving the live players. A claim must fall between the first and newest snapshot the server sent that client, and reaches back at most 350 ms (`MAX_HIT_REWIND_MS` in `server/hit-rewind.mjs`), which fully covers round trips up to about 225 ms. The trade-off: a player who just stepped behind cover can still take a hit from someone with a slow connection.

`MULTIPLAYER_LAG_MS=150 npm run multiplayer` adds a simulated round trip, split evenly between input and snapshots, to try play under latency.

**Hidden enemies.** A snapshot carries an enemy's position only while the client could perceive it: in line of sight, within earshot of its movement (sprinting 30 m, walking 20 m, crouching or aiming 8 m, standing still not at all; `STEP_RANGE` in `src/audio.js`), firing within 90 m, or having just shot at the client. Otherwise it sends only scoreboard fields, which limits what a modified client can reveal through walls. Footsteps stop at the same distances offline.

`MULTIPLAYER_JITTER_MS` adds random extra delay on top of `MULTIPLAYER_LAG_MS`.

Limits: Room codes are invitations, not passwords. Rooms vanish when empty or when the server restarts.

## Development

Requires Node 20+. On Windows PowerShell, use `npm.cmd` / `npx.cmd` if script policy blocks `npm.ps1`.

```sh
npm ci
npm run dev          # source server on http://localhost:5173
npm test             # simulation, weapons, conquest, multiplayer, settings, service worker
npm run build        # bundle + minify into dist/ with gzip/Brotli sidecars
npm run preview      # production build on http://localhost:8080
```

Browser suites run against the preview server (install once with `npx playwright install chromium`):

```sh
npm run test:browser            # desktop/mobile flows, tactical movement, mouse fallback, weapons, customization, reload
npm run test:conquest
npm run test:multiplayer        # starts its own server; two clients plus touch TDM
npm run test:lag                # two clients at 150 ms round trip: prediction and hit rewind
```

Screenshots and result JSON are written to `artifacts/`, which is not committed. After source changes, run `npm run build` and commit `dist/` so the no-install play path stays current.

To deploy statically, upload the contents of `dist/`. Serve `sw.js` and `index.html` with revalidation. Offline page reloads need a completed service-worker install on HTTPS or localhost.

## Architecture

| Module | Responsibility |
|---|---|
| `src/game.js` | `OfflineSimulation`: the single authority for rules, used offline and by the server |
| `src/match.js` | TDM rules, roster, spawn selection (incl. Conquest forward spawns), damage, snapshots |
| `src/conquest.js` | Sector capture, tickets, bleed, bot objective selection |
| `src/proc-guns.js`, `a2b-guns.js`, `loadouts.js` | Code-built gun models, model placement and third-person gun boxes, class armouries |
| `src/weapons.js` | Weapon tuning, falloff, hitboxes, spread, recoil patterns and recovery, reload lifecycle, effect pool |
| `src/player.js` | Turns input into aim, movement, slot switching, ADS progress and fire |
| `src/movement.js` | Sprint, slide/cancel, crouch clearance, gravity, weight-based speed |
| `src/bots.js` | Staggered perception, navigation, ADS, line-of-sight firing, cover retreat |
| `src/world.js` | Map geometry, collision, line of sight, navigation graph, sector spawn points |
| `src/maps/tdm-maps.js` | Team Deathmatch map registry: point-symmetric box layouts, spawns, setup-screen overview |
| `src/maps/dhaka*.js`, `build.js` | Old Dhaka split into layout, buildings, street props and skyline over fixed collision boxes; shared map helpers |
| `src/match-intro.js` | The match opening: a CNG and a truck pull over, drop each squad off and drive on, then the camera drops into first person |
| `src/maps/sadarghat.js`, `lalbagh.js` | The river terminal and the fort garden, built from Old Dhaka's props, facades and skyline |
| `src/shapes.js` | Unit low-poly shapes (bevel, cylinder, dome, gable and more) that the renderer instances in place of plain boxes |
| `src/network.js` | Multiplayer client: input stream, local view angles, recoil prediction |
| `server/` | HTTP room service and streaming transport |
| `src/hud.js`, `src/minimap.js`, `hud.css` | In-match HUD, minimap and touch controls |
| `src/main.js` | Arena bootstrap, menus, fixed 60 Hz loop |
| `src/operator-select.js`, `src/operator-render.js` | Front end: operator plate, kit call-outs, roster tabs, drawer |
| `src/renderer.js`, `characters.js`, `weapon-models.js`, `combat-fx.js` | Rendering only; never decides hits |

Map provenance and license: `assets/maps/freedm/`; regenerate the adaptation with `npm run import:conquest-map`. Third-party notices: `THIRD_PARTY_NOTICES.md`.
