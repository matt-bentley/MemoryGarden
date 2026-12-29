# Memory Garden 🐾

A cosy 3D browser game where Ziggy, Bambi and the dogs you add explore a garden at golden hour, playing games, sniffing out and digging up **family memories** — photos and stories hidden around the garden by you. Built for families: plant memories on one device, share the garden file, and let everyone hunt for them.

**Play online:** [Memory Garden on GitHub Pages](https://matt-bentley.github.io/MemoryGarden/)

![Home](images/home.png)

![Dogs](images/dogs.png)

**Stack:** TypeScript · three.js · Vite · Web Audio API · IndexedDB. Five rigged dog models from 3DDemo are bundled locally. The garden, sounds and effects are generated procedurally. The scrapbook fonts are loaded from Google Fonts when online.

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
| Bark (calls companions and scatters butterflies in free play) | B | 🐶 button |
| Companion games | Bark near the other pup | 🐶 button near the other pup |
| Start agility course | Bark near the course gate | 🐶 button |
| Start woodland race | Bark near the TRAIL sign | 🐶 button |
| Roll over | R | 🌀 button |
| Play bow (calls companions in free play) | V | BOW button |
| Jump (free play) | Space | JUMP button |
| Midnight Garden / golden hour | N | Moon / sun tab |
| Great Adventures | M | Compass tab |
| Return from an adventure | Walk through the house arch, Esc or M | Walk through the house arch or tap Home |
| Journal | J | 📖 button |
| Dog album | J → Dog album, or walk to the doghouse door | Journal → Dog album, or walk to the door |
| Editor mode | `` ` `` (backtick) | hold 🐾 (top-right) 1.5s |
| Close overlays | Esc | tap outside |

### Free play

Use **Space** or **JUMP** while moving. A running start carries you farther. You can land on raised surfaces, stop, and jump again.

- Near the photo arch, clear the flower-lined fences, bounce off the trampoline, nudge the beach ball, or jump through the tyre. Bump the tyre to set it swinging.
- By the woodland side, jump the fallen trunks, dive into the autumn leaves, or run through the hollow log. The two stumps beside it lead up to the roof.
- Look for the wooden launch deck on the grassy hill, the flower beds by the wheelbarrow, and the spinning sprinkler near the pond. Jump a puddle to stay dry or run through it to leave muddy pawprints.

The play equipment clears away during minigames and returns when you finish.

### Midnight Garden

The garden starts at golden hour. Toggle midnight yourself, independently of the device clock. Watch for shooting stars, fireflies and flowers that brighten as you approach. Look for the golden crescent above the blue moon pup near the photo arch. Follow its trail of starlight for a gift once per session.

When planting or editing a memory, **Only discover at midnight** hides its scent and marker during the day until it is found. This can be combined with burial. The journal marks these slots, and garden files keep the setting. Older memories still work at either time of day.

### Great Adventures

In free play, walk through a lit entrance to go straight inside, or use the compass for fast travel. Each visit starts a new untimed challenge. Sniff for a free direction hint. Find all five targets for one treat.

- **Hollow Tree** by the quiet stretch of hedge beyond the hill: chase wandering seeds beneath the lantern garlands and giant mushrooms.
- **Behind the Waterfall** on the far bank of the pond: walk through the curtain of water and bark near each group of coloured crystals to hear the rising chimes.
- **Underground Tunnel** in the hillside below the viewing platform: follow the mine tracks and dig at the marked mounds beside the rails.

Walk through the arch marked with a house to leave at any time, even before finishing. You'll return just outside the entrance, or to your starting spot if you used the compass. The garden keeps its lighting.

### Gameplay loop

1. **Sniff anywhere** → if no memory is underfoot, a **scent ping** fires: a large expanding golden ring + vertical light beam appears at the *nearest unfound memory*, with a chime and a toast hint. This is the core search mechanic.
2. **Walk toward the glow.** Within ~9m the passive proximity FX kick in: sparkles and a pulsing ground ring at the memory, a scent meter (🐽) in the HUD that fills with closeness, and escalating chimes. Sniff/dig buttons pulse when in range (< ~1.8m).
3. **Sniff at the sealed envelope** → reveal animation + the **memory card** (photo, title, story).
4. **Buried memories** show only a small dirt mound; sniffing says "try digging" — **dig** to unearth them (dirt particles, then reveal).
5. Found memories are recorded in the **Journal**; unfound ones show as ❓ (or 🕳️ if buried). Found memories keep a faint glow in the world and can be re-sniffed to re-open.
6. **Bark at the agility gate** to run the course. Take the jumps, ramp and seesaw in order; clipping a jump or stepping off the ramp/seesaw resets the attempt, and a clean finish earns a treat.
7. **Bark near your companion** to choose a game: **Play Tag**, **Fetch the Memory Ribbon**, **Hide-and-Sniff**, **Dig Dash**, or **Firefly Roundup**. In Firefly Roundup, move behind the glowing swarm and bark to guide it into the memory lantern. There is no timer, and completing a game earns a treat.
8. **Bark at the TRAIL sign** to run the long, winding woodland loop. Choose a solo record attempt or race your companion through eight automatic jumps. Race attempts accelerate quickly to a competitive pace. Missing a jump returns you to the last checkpoint while the clock keeps running. Solo finishes and companion-race wins earn a treat; separate best times stay saved in this browser.

### Dogs and the pond

- **Dog album → Add dog** creates an editable pup. Choose Cavapoo, Cockerpoo, Dachshund, Dalmatian or Border Collie. Edit the name, collar, coat, ears, markings, nose and paws. Build, leg length, ear length and tail thickness have breed-specific limits. Drag the preview or use its arrows to rotate. **Save album** keeps your changes; closing without saving discards the draft.
- **Size** scales a custom dog from 60% to 130% of its breed's usual size. Ziggy is a Cavapoo with a teal collar. Bambi is a Cockerpoo with a pink collar, at 85% of Ziggy's size. Both are permanent, read-only dogs.
- **Every saved dog joins the garden.** **Play as** chooses the dog you control and **Set companion** chooses your mini-game partner. Both buttons save the album. Bow or bark in free play to call all the other dogs over. If your partner is already nearby, bark opens the games menu, so use a bow to call the others.
- Walk straight into the pond. Both dogs slow as the water deepens and leave wakes. Roll or dig for bigger splashes.

![Kennel](images/kennel.png)

### Planting & sharing memories

- **Editor mode** → tap the ground → form (title, story, optional photo, "bury it" toggle) → Save. Tap near an existing memory to edit/delete it.
- Photos are downscaled to ≤1024px JPEG before storage.
- Data persists in **IndexedDB per browser/device** (`memory-garden` db, `memories` store).
- Woodland solo/race records use local browser storage and are intentionally not included in garden export/import files.
- **Journal → Share garden 📤** exports memories (photos embedded as data URLs) into `memory-garden.json`. **Load garden 📥** imports it on another device. Imported memories arrive *unfound* so they can be hunted. The dog album, treats and race records stay on this device.
- **Journal → Reset everything** offers a memory export and a separate confirmation. Confirming permanently removes the memories, photos, added dogs, treats and race records in this browser, then restores the original pair and three demo memories.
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
    Dog.ts                Local GLB cache and independent rig for each dog
    DogCoat.ts            Per-dog materials and vertex paint for custom colours
    DogConfig.ts          Five selectable breeds, palettes and build limits
    DogConfigStore.ts     Protected originals, saved custom roster and migration
    DogGalleryPreview.ts  Disposable animated dog used by the live creator preview
    DogAnimator.ts        Blends Idle, Trot, Bound, Jump and Bow clips with build
                adjustments and timed garden actions (sniff/dig/bark/roll)
    CompanionDog.ts       Wandering garden dogs and the selected mini-game partner
    TagGame.ts            Companion chase game with a countdown and treat reward
    DogController.ts      Movement, collision, terrain following, chase camera
  world/
    Garden.ts             Textured terrain, interactive pond, landscape prints,
                hedge boundary ring and woodland gate openings
    Doghouse.ts           Tiled roof, timber siding, porch and album preview position
    Surfaces.ts           Procedural materials, stone, soil, rails, ribbon and particles
    WoodlandTrail.ts      Worn tracks, gravel, timber gates, hurdles and forest
    Canopy.ts             Shared leaf texture and instanced sprays for trees and hedges
    Flora.ts              Wildflowers, path details, trees and wind-swept grass patches.
                          Exposes colliders[] consumed by DogController
    Critters.ts           Butterflies (scatter on bark) + circling birds
    Sky.ts                Procedural cloud and ridge dome, shared sun direction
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
- **Live cover:** the selected dog poses in the garden before play starts. The camera, idle pose, sky and wind animate, but gameplay and audio wait for **Enter garden**.
- **Rendering budget:** grass is grouped into 10-unit patches for camera culling, with fewer tufts on coarse-pointer devices. The pond uses a cached 384px planar reflection near the shore, fading to sky-tinted water by 25 units from the pond centre. Devices without floating-point render targets use the cheaper water shader path throughout. See [performance measurements and checks](PERFORMANCE.md) for the shadow, dog detail and adaptive resolution policies.
- **No physics engine.** Collision = circle pushes (`Flora.colliders`, hedge radius). Height = analytic `terrainHeight(x, z)` sampled anywhere. The terrain mesh, object placement and `pondDepth` use the same function. Land minigames still avoid the pond.
- **Frame-rate independence:** all smoothing uses `damp()`/`dampAngle()` (exponential), never raw lerp-per-frame.
- **Dog assets:** `public/*-game.glb` are the five rigged exports from 3DDemo. Preserve clip, bone and material names when replacing them. Each dog has its own skeleton; unedited coat geometry is shared. Course jumps use the existing obstacle progress to drive the Jump clip.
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
  midnightOnly?: boolean; // restrict first discovery to manual night mode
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
