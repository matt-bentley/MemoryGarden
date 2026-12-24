# Memory Garden 🐾

A cosy 3D browser game where your custom pup and companion Bambi explore a garden at golden hour, playing games, sniffing-out and digging up **family memories** — photos and stories hidden around the garden by you. Built for families: plant memories on one device, share the garden file, and let everyone hunt for them.

**Play online:** [Memory Garden on GitHub Pages](https://matt-bentley.github.io/MemoryGarden/)

**Stack:** TypeScript · three.js · Vite · Web Audio API · IndexedDB. **No external game assets** — the dog, garden, sounds and effects are all generated procedurally in code. The scrapbook fonts are loaded from Google Fonts when online.

## Running

```bash
npm install
npm run dev      # dev server on http://localhost:5173
npm run build    # type-check + production build to dist/
npm run preview  # preview the production build locally
```

Works on iPhone Safari (touch joystick appears automatically); it can be added to the home screen.

### Deploying

The repository deploys automatically to [GitHub Pages](https://matt-bentley.github.io/MemoryGarden/) through [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) whenever `main` is updated. To enable it in a fork, open **Settings → Pages**, choose **GitHub Actions** as the source, then push to `main`.

The Vite configuration uses relative asset paths so the build works from GitHub Pages' project URL. The generated `dist/` directory can also be deployed to any static host.

## How to play

| Action | Desktop | Mobile |
|---|---|---|
| Move | WASD / arrows | virtual joystick (bottom-left) |
| Sniff | E | 👃 button |
| Dig | F | 🐾 DIG button |
| Bark (scatters butterflies) | B | 🐶 button |
| Companion games | Bark near the other pup | 🐶 button near the other pup |
| Start agility course | Bark near the course gate | 🐶 button |
| Start woodland race | Bark near the TRAIL sign | 🐶 button |
| Roll over | R | 🌀 button |
| Journal | J | 📖 button |
| Customize or switch dogs | Walk to the doghouse door | Walk to the doghouse door |
| Editor mode | `` ` `` (backtick) | hold 🐾 (top-right) 1.5s |
| Close overlays | Esc | tap outside |

### Gameplay loop

1. **Sniff anywhere** → if no memory is underfoot, a **scent ping** fires: a large expanding golden ring + vertical light beam appears at the *nearest unfound memory*, with a chime and a toast hint. This is the core search mechanic.
2. **Walk toward the glow.** Within ~9m the passive proximity FX kick in: sparkles and a pulsing ground ring at the memory, a scent meter (🐽) in the HUD that fills with closeness, and escalating chimes. Sniff/dig buttons pulse when in range (< ~1.8m).
3. **Sniff on the spot** → reveal animation + the **memory card** (photo, title, story).
4. **Buried memories** show only a small dirt mound; sniffing says "try digging" — **dig** to unearth them (dirt particles, then reveal).
5. Found memories are recorded in the **Journal**; unfound ones show as ❓ (or 🕳️ if buried). Found memories keep a faint glow in the world and can be re-sniffed to re-open.
6. **Bark at the agility gate** to run the course. Take the jumps, ramp and seesaw in order; clipping a jump or stepping off the ramp/seesaw resets the attempt, and a clean finish earns a treat.
7. **Bark near your companion** to choose a game: **Play Tag**, **Fetch the Memory Ribbon**, **Hide-and-Sniff**, **Dig Dash**, or **Firefly Roundup**. In Firefly Roundup, move behind the glowing swarm and bark to guide it into the memory lantern. There is no timer, and completing a game earns a treat.
8. **Bark at the TRAIL sign** to run the long, winding woodland loop. Choose a solo record attempt or race your companion through eight automatic jumps. Race attempts accelerate quickly to a competitive pace. Missing a jump returns you to the last checkpoint while the clock keeps running. Solo finishes and companion-race wins earn a treat; separate best times stay saved in this browser.

### Planting & sharing memories

- **Editor mode** → tap the ground → form (title, story, optional photo, "bury it" toggle) → Save. Tap near an existing memory to edit/delete it.
- Photos are downscaled to ≤1024px JPEG before storage.
- Data persists in **IndexedDB per browser/device** (`memory-garden` db, `memories` store).
- Woodland solo/race records use local browser storage and are intentionally not included in garden export/import files.
- **Journal → Share garden 📤** exports everything (photos embedded as data URLs) into `memory-garden.json`. **Load garden 📥** imports it on another device. Imported memories arrive *unfound* so they can be hunted.
- First run seeds 3 demo memories (only when the DB is empty).

## Architecture

```
src/
  main.ts                 Entry: splash screen (audio-unlock gesture), starts Game
  core/
    Game.ts               Composition root + render loop. Wires ALL systems, owns
                          scene/camera/renderer/lighting, handleAction() dispatcher
    Input.ts              Keyboard + pointer-based virtual joystick → moveX/moveY
    AudioManager.ts       100% synthesized Web Audio: music pads, birdsong, chimes,
                          woofs, sniffs, digs, reveal arpeggio. start() needs a gesture
    SaveStore.ts          IndexedDB CRUD + JSON export/import + image downscaling.
                          MemoryData interface lives here
    utils.ts              Seeded RNG, terrainHeight(x,z), damp/dampAngle (frame-rate-
                          independent smoothing), GARDEN_RADIUS constant
  dog/
    Dog.ts                Breed-aware procedural dog model from three.js primitives.
                          Exposes named parts (head, ears, tail, legs[]) for animation
    DogConfig.ts          Five-breed catalog, coat/build customization and validation
    DogConfigStore.ts     Versioned local dog preference persistence and migration
    DogGalleryPreview.ts  Disposable animated dog used by the live creator preview
    DogAnimator.ts        Procedural animation: trot gait, ear/tail secondary motion,
                          timed actions (sniff/dig/bark/roll) with play()/busy
    CompanionDog.ts       Autonomous second dog that follows and plays in the garden
    TagGame.ts            Companion chase game with a countdown and treat reward
    DogController.ts      Movement, collision, terrain following, chase camera
  world/
    Garden.ts             Terrain mesh (vertex-colored, path baked into colors), pond,
                          hedge boundary ring and woodland gate openings
    WoodlandTrail.ts      Permanent curved trail, timber gates, hurdles and forest
    Flora.ts              Instanced trees/bushes/flowers/grass (with sway shader).
                          Exposes colliders[] consumed by DogController
    Critters.ts           Butterflies (scatter on bark) + circling birds
    Sky.ts                Gradient shader dome, sun disc, drifting clouds
    Particles.ts          One-shot particle bursts (dirt kicks, reveal sparkles)
  minigames/
    FetchMemoryRibbonGame.ts  Fetch game with the companion
    HideAndSniffGame.ts       Companion hide-and-sniff game
    DigDashGame.ts            Timed digging challenge
    FireflyRoundupGame.ts     Guide fireflies into the memory lantern
    AgilityCourseGame.ts      Jumps, ramp and seesaw course
    WoodlandRoute.ts      Sampled curved route used by visuals, movement and racing
    WoodlandRaceGame.ts   Countdown, jumps, checkpoints, companion race and timing
    WoodlandRaceRecords.ts Local best-time persistence
  memories/
    MemoryManager.ts      THE core system: memory visuals (sparkles, glow ring, dirt
                          mound), proximity calc, trySniff/tryDig/reveal, scent ping()
    MemoryCard.ts         DOM overlay showing a found memory
    Journal.ts            DOM overlay: found/unfound grid + export/import buttons
  editor/
    EditorMode.ts         Raycast ground taps → place/edit/delete form (DOM overlay)
  ui/
    HUD.ts                Joystick, action buttons, scent meter, toasts, top bar
    CompanionMenu.ts      Companion game selection overlay
    WoodlandRaceMenu.ts   Solo/race selection and best-time display
    styles.css            All styling. `body.touch` class gates mobile-only UI
```

### Key design decisions

- **Hybrid rendering:** the 3D world is three.js; all menus/overlays/HUD are plain DOM+CSS on top of the canvas. Don't build UI in WebGL.
- **No physics engine.** Collision = circle pushes (`Flora.colliders`, pond, hedge radius). Height = analytic `terrainHeight(x, z)` sampled anywhere — the terrain mesh and every object placement use the same function. If you change terrain, change that one function.
- **Frame-rate independence:** all smoothing uses `damp()`/`dampAngle()` (exponential), never raw lerp-per-frame.
- **Procedural everything** keeps the repo asset-free and offline-friendly. The dog is ~30 primitives; cuteness comes from proportions (big head, big low-set forward-facing eyes with catchlights, white muzzle) — see `Dog.ts` comments before restyling.
- **The dog model faces +X**; `DogController` sets `rotation.y = heading - PI/2`.
- **Movement is camera-relative** (stick up = away from camera); camera yaw lazily drifts behind the dog only while moving.
- **Playable boundary:** normal exploration uses the original garden circle plus the woodland corridor. Timed woodland runs use the route corridor only, preventing shortcuts across the garden.
- **UI-open state pauses the controller** (see `Game.tick`: `uiOpen`) but the world keeps animating.
- **Audio requires a user gesture** — `AudioManager.start()` is called from the splash Play button and defensively from every action.
- **Mobile:** pixel ratio capped at 2, `body.touch` class (set on `maxTouchPoints`/first touch) shows joystick and hides keyboard hints. Safe-area insets respected in CSS.
- **Static hosting:** there is no server-side account or shared database. Memories, dog preferences and race records stay in the current browser; use the Journal export/import flow to move a garden between devices.

### Data model

```ts
interface MemoryData {
  id: string;            // uid()
  title: string;
  text: string;
  x: number; z: number;  // world position (y derived from terrainHeight)
  buried: boolean;       // true → needs dig; shows dirt mound until found
  photo?: Blob;          // stored in IndexedDB
  photoDataUrl?: string; // runtime-only (stripped before save)
  found?: boolean;
}
```

Export format: `{ version: 1, memories: [{ ...fields, photo: dataUrl | null }] }`.

### Tuning constants worth knowing

| What | Where | Value |
|---|---|---|
| Sniff/dig interaction range | `MemoryManager.ts` `SNIFF_RANGE` | 1.8 |
| Passive scent FX radius | `MemoryManager.ts` `SCENT_RANGE` | 9 |
| Scent ping duration/size | `MemoryManager.ping()` + update loop | 2.4s, ring ×7 |
| Garden playable radius | `utils.ts` `GARDEN_RADIUS` | 34 |
| Dog speed | `DogController.maxSpeed` | 5.2 |
| Camera distance/height | `DogController.update` | 6.2 / 3.3 |
| Fog / lighting mood | `Game.ts` constructor | golden hour |

## Testing

No test framework. Verification is done live in the browser (Playwright browser tooling or manual). Useful hooks:

- `window.game` is exposed for debugging: `game['controller'].position.set(x, 0, z)` teleports the dog; `game['memories'].all` lists memories.
- `npx tsc --noEmit` must pass (strict, `verbatimModuleSyntax` — use `import type` for types).
- Check the browser console: the game must produce **no errors** (three.js deprecation warnings are known/benign).
