# Memory Garden rendering report

## Results

Baseline: `a4c37cb`, starter dogs, free play. Tested on Intel UHD Graphics via
ANGLE/D3D11, not a physical phone. The benchmark uses a portrait 390 x 844
viewport at 2x resolution on the desktop renderer. It freezes gameplay, uses
the starting camera and a shore view, warms up for 10 frames, then measures 40
frames per view including shadow and reflection passes. It does not simulate
mobile GPU bandwidth, touch-specific vegetation density or thermal throttling.

| Measurement | Before | After |
| --- | ---: | ---: |
| Spawn: mean draws/frame | 556 | 154 |
| Spawn: mean triangles/frame | 1,302,351 | 721,804 |
| Spawn: median GPU time | 8.59 ms | 5.70 ms |
| Pond: mean draws/frame | 667 | 121 |
| Pond: mean triangles/frame | 1,700,941 | 451,146 |
| Pond: median GPU time | 9.93 ms | 4.86 ms |
| Starter roster: GLB bytes before entry | 28,267,992 | 11,740,664 |

GPU times vary. In the final run the mean GPU times, including frames that
refreshed cached effects, were 6.43 ms and 6.09 ms respectively. Another run
averaged 7.78 ms and 7.47 ms. Baseline means were not recorded. Medians favour
cached frames and do not predict FPS during movement. A separate desktop walk
averaged 170 draws/frame over 100 frames. Rapid movement refreshes more often.

## Changes and tradeoffs

- Batched static plants in 16-unit patches, preserving placement, colours and
  shadows. Padded whole-rig bounds allow offscreen dogs to be culled per pass.
- A short-lived Meshoptimizer worker builds a reduced coat index per breed
  (16,000 triangle target, 0.004 relative error limit). The original rig and
  attributes stay intact. Shadows, reflections and coats beyond 9 world units
  use it; small facial and tag details no longer cast separate shadows. Full
  geometry remains the fallback if simplification is unavailable.
- Reuse the sun shadow map for up to 48 ms between refresh checks (30 ms while
  moving, refreshed early after 0.1 units of displacement). Water uses similar
  caching with early updates for camera movement. Ripples still animate each
  frame. Reflections and shadows can lag slightly between updates. A separate
  static depth buffer was not added: skipping static casters after batching
  saved only about 0.08 ms at spawn, before any copying cost.
- Touch gameplay steps resolution down 2.5% per axis after two consecutive
  one-second samples below 46 FPS. Six consecutive samples above 57 FPS restore
  one step. The floor is 95% of normal linear resolution, not a guarantee of
  perceived quality. HUD resolution is unchanged. Non-gallery menus draw the
  background at roughly 30 FPS on a 60 Hz display. Camera vectors are reused.
- Load only distinct saved breeds at startup. The album fetches other models
  as needed for its portraits. A failed breed retries on reopening the album.
  No gameplay features or vegetation were removed.

## Repeat the checks

1. Run `node --test tests/resolution.test.js` with Node 22.18+ and `npm run build`.
2. Run `npm run dev`, enter the garden, stay at spawn and let the camera settle.
   In the browser console run:

   ```js
   console.table(await (await import('/tests/render-budget.js')).measure(window.game));
   ```

   GPU times are null without valid WebGL timer queries. Use the same roster,
   camera and hardware for comparisons. The benchmark restores normal play.
3. Check movement, jumping, water, the journal and the dog album. The desktop
   and simulated touch layouts were checked visually and by canvas readback;
   joystick movement, jumping, resolution changes, five portraits, preview and
   download retry were exercised. For device acceptance, also play on a phone
   for several minutes around water and on the woodland course.