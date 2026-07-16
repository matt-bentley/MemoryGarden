# Copilot instructions — Memory Garden

Cosy 3D family game: a procedural golden cavapoo sniffs/digs up "memories" (photos + stories) in a garden. TypeScript + three.js + Vite, no framework, no external assets. Read `README.md` for full architecture; the essentials for making changes safely are below.

## Build & verify

- `npm run dev` → http://localhost:5173 (Vite HMR).
- `npx tsc --noEmit` must stay clean. tsconfig uses **strict + `verbatimModuleSyntax`**: type-only imports MUST use `import type { X }` / `import { type X, Y }`.
- No unit tests. Verify changes live in the browser. `window.game` is exposed:
  - teleport: `game['controller'].position.set(x, 0, z)`
  - list memories: `game['memories'].all`
  - un-find for retesting: `game['memories'].memories.forEach(v => v.data.found = false)`
- Production check: `npm run build`.

## Architecture in one paragraph

`src/core/Game.ts` is the composition root: it creates renderer/scene/camera/lighting, instantiates every subsystem, and dispatches user actions via `handleAction(action: string)` (single switch fed by both keyboard `Input` and DOM `HUD`). The world (`src/world/`) and dog (`src/dog/`) are three.js; **all UI is plain DOM/CSS overlays** (`src/ui/`, `src/memories/MemoryCard|Journal`, `src/editor/`) — never build UI in WebGL. `MemoryManager` (`src/memories/`) owns the core mechanic: proximity FX, `trySniff`/`tryDig`/`reveal`, and `ping()` (expanding ring + light beam at nearest unfound memory when a sniff misses).

## Invariants — do not break

- **Terrain height is analytic**: `terrainHeight(x, z)` in `src/core/utils.ts` is the single source of truth used by the terrain mesh, all object placement, dog movement, and camera. Any terrain change goes through that one function.
- **No physics engine.** Collision is circle push-out: `Flora.colliders`, pond circle, `GARDEN_RADIUS` hedge — all in `DogController.update`.
- **Dog model faces +X.** `DogController` applies `rotation.y = heading - Math.PI / 2`. If the dog moonwalks, that sign is wrong.
- **Frame-rate independence:** use `damp()` / `dampAngle()` from utils for smoothing, never `value += (target-value)*0.1` per frame.
- **Audio needs a user gesture**: `AudioManager.start()` is idempotent and called from the splash button and every action. All sound is synthesized in `AudioManager` — no audio files.
- **Persistence:** `SaveStore` (IndexedDB, db `memory-garden`). `photoDataUrl` is runtime-only and must be stripped before `put` (already handled in `save()`). Export/import embeds photos as data URLs; imports arrive with `found` reset.
- **UI-open pauses gameplay:** `Game.tick` checks `card.isOpen || journal.isOpen || editor.isFormOpen` and skips `controller.update`. New overlays must participate in this check.
- **Mobile:** pixel ratio capped at `min(devicePixelRatio, 2)`; touch-only UI is gated by the `body.touch` class (set in `main.ts`); CSS uses safe-area insets. Keep new HUD elements finger-sized (≥44px) and inside `#hud`.

## Conventions

- One class per file, named after the file. Subsystems expose a `group: THREE.Group` added to the scene by `Game`, and an `update(dt, time?)` called from `Game.tick`.
- Actions are strings routed through `Game.handleAction`; add new actions to the switch there, plus a key binding in `Input` and/or a button in `HUD`.
- Timed dog animations go through `DogAnimator.play(action, duration)` — it returns `false` when busy; respect that to avoid animation conflicts.
- One-shot VFX use `Particles.burst(pos, opts)`; persistent per-memory FX live in `MemoryManager.addVisual`.
- Instanced meshes (`THREE.InstancedMesh`) for anything repeated (grass/flowers/hedge) — placement uses the seeded RNG `makeRng(seed)` from utils so layouts are deterministic.
- 3D visual style: stylized low-poly, golden-hour palette (warm fog `#ffe6c2`, sun `#ffdfae`) — kept warm to match the cream-paper UI. Cuteness rules for the dog are documented in `Dog.ts` — big head, big low forward-facing eyes with catchlights, white muzzle. Keep shapes smooth and single-toned; avoid bolting extra blobs onto the body (it reads "lumpy").

## UI design — "Family Scrapbook" (follow this for all DOM/CSS overlays)

The UI is a warm, hand-crafted family photo album. Every overlay should feel like aged paper someone lovingly arranged by hand. **All design tokens live as CSS variables at the top of `src/ui/styles.css` — reuse them, never hard-code new colours/fonts.**

- **Fonts** (loaded in `index.html`): `--font-display` = **Fraunces** (characterful serif, headings/buttons, weight 900), `--font-hand` = **Caveat** (handwritten — captions, hints, labels, toasts, scent), `--font-body` = **Nunito** (story text & UI). Do NOT reintroduce Fredoka One / Quicksand / Inter / system fonts.
- **Palette**: aged cream paper (`--paper`, `--paper-hi`, `--paper-lo`), sepia ink (`--ink`, `--ink-soft`, `--ink-faint`), and three accents — amber (`--amber*`, primary/CTA), terracotta (`--terracotta*`, splash CTA & danger), sage green (`--sage*`, secondary, ties to the garden). Warm shadows only (`--sh-soft`, `--sh-lift`).
- **Signature motifs** — lean on these, don't invent unrelated ones: paper grain (`--grain` SVG noise as a `::after` `mix-blend-mode: multiply` overlay at ~0.08 opacity on every paper surface), **washi tape** strips (`.taped` helper, or `::before/::after` gradient strips at card tops), **polaroid frames** (white `#fffdf7` padded frame, bottom-heavy, slight rotation, tape at corners, handwritten `.cap`), **dashed "stitch" borders** for controls & inputs, and slight hand-placed rotations (`nth-child` rotations on repeated items).
- **Component vocabulary**: modals = paper pages (radial cream gradient + grain + inset white border, floppy scale-in). Action buttons = circular wax-seal/rubber-stamp discs with a dashed inner ring (sniff = amber seal). Top-bar buttons = little rotated paper tabs. `.pill-btn` / `.close-btn` = stamped paper buttons with a dashed inset outline and a 3D bottom-shadow press (amber default, sage `.secondary`, terracotta `.danger`). Toast/scent/kbd-hints = handwritten paper slips (Caveat) with tape or a 📌 pin. Journal = an open album of taped mini-polaroids; unfound entries are empty dashed "album slots".
- **Motion**: one orchestrated splash load-in (stamp pops, title/subtitle/button rise with staggered `animation-delay`, scraps drift in); overlays flop in with a slight rotation via `cubic-bezier(0.34, 1.56, 0.64, 1)`. Keep it warm and gentle, not bouncy-arcade.
- **When adding UI**: build it from the paper + tape + stamp vocabulary above using the CSS variables, keep touch targets ≥44px inside `#hud`, and add tape/grain via pseudo-elements so markup stays clean. If markup must change (e.g. polaroid wrappers), mirror the pattern already in `MemoryCard`/`main.ts`.

## Gotchas

- HMR reloads restart the game at the splash screen — browser-automation tests must click `#play-btn` again after any reload.
- `Remove-Item`/PowerShell is the shell here (Windows); `rg` is not installed.
- The seeded demo memories (`Game.seedDemoMemories`) only insert when IndexedDB is empty — wiping the DB in devtools re-triggers them.
- Buttons use `pointerdown` (not `click`) for touch responsiveness — keep that pattern for new UI.
