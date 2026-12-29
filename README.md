# Snowball Effect

[Play Snowball Effect on GitHub Pages](https://tbenitz.github.io/Snowball-Effect/)

Roll an 8 cm snowball from the summit into the resort below. Make a beeline down the packed snow for speed, or follow the drifts to get big enough to bowl over a chalet. The default Grand Prix starts on a 2.3 km Colorado course with five rivals.

## Getting started

Choose the mountain and event with the arrows, or click their names for the full lists. **Run settings** opens from the gear. Start with Medium graphics. For a slower Chromebook, try Low with two rivals. Browsers using a recognized software renderer start on Low and limit queued graphics work. Chrome needs WebGL 2 and hardware acceleration for the best experience.

| Keys | Action |
| --- | --- |
| W, A, S, D or arrows | Accelerate, steer and brake. In the arena, move in all four directions. |
| Space | Hop and boost. In golf, launch at the current power. |
| Shift | Compact the ball for tougher impacts. |
| Q | Activate a collected power. Use it to make space for the next pickup. |
| R | Recover at the last checkpoint or golf tee. |
| C | Cycle cameras. Replay adds a free camera with WASD movement. |
| Mouse drag and wheel | Look around and zoom. |
| Escape, F, H | Pause, toggle fullscreen and toggle the HUD. |

**Arcade** grows the snowball quickly. **Simulation** estimates the volume of snow swept up by the rolling ball. Try turning down the power-up frequency to zero for an uninterrupted descent. All competitors use the same underlying equations. Collision angle, speed, compactness and material determine when an object breaks. The indicated size milestones are a guide.

## Events

- **Downhill Grand Prix** awards championship points by position at the moment you finish.
- **Maximum Mass** scores final diameter. **Speed Demon** scores peak speed. **Destruction Derby** rewards harder and larger targets.
- **Avalanche Escape** ends if the slide buries you for three seconds. Ride the leading edge or get clear.
- **Snowball Golf** uses A and D to aim, Space to launch and S to stop. Reach the 12 m target with as few shots as possible. The diameter cap is 6 m.
- **King of the Mountain** gives one point per second in the ring and five for pushing a rival out. The round lasts 75 seconds and uses larger starting balls.
- **Endless Descent** and **Sandbox** stream new regions. Pause and select **Finish here** to save a run. Sandbox has independent, free upgrades and stays out of the competitive records.
- **Daily Mountain** selects a shared course and objective from the UTC date. **Random Mountain** draws a fresh location and seed on each new start. **Run again** repeats a saved course.

## Progress and replays

Progress is local to this site in this browser profile. IndexedDB keeps settings, XP, achievements, mountain and seed bests, the latest 20 runs and up to 18 best ghost paths. Each 150 XP earns a point in Customize. Clearing site data deletes progress. When storage is blocked the current tab can still play.

Open Records to review a run, inspect its path and speed or replay it. Replays store input at 90 ticks per second and resimulate from the seed. Seeking far into a long run can take a moment. Physics changes in a future release may affect older replays. Screenshot and optional WebM capture save the rendered view on demand. WebM requires browser support and captures the canvas without audio.

## Development

The app uses static ES modules with local Three.js and font assets. All terrain, scenery meshes, snow textures and sounds are generated in the browser. No data service or asset CDN is required.

Run a static HTTP server at the repository root, for example with `python3 -m http.server 8000`. Open [localhost](http://localhost:8000/). Run the test suite with `node --test` on Node 22 or newer. No package installation is needed.

- `src/world.js`, `src/terrain-worker.js`, `src/sky.js` and `src/snow.js` handle seeded terrain, background strip updates, lighting, surfaces and track deformation.
- `src/objects.js` generates the course object index. `src/models.js` builds instanced scenery and simulates a limited number of active impact fragments.
- `src/sim.js` advances the fixed-step physics, AI, hazards, power-ups and scoring. `src/profile.js` handles local persistence and input recording.
- `src/view.js`, `src/ball.js`, `src/fx.js` and `src/optics.js` render the game. High and Ultra add depth-based camera motion blur, bloom, light shafts and highlight compression.
- `src/main.js`, `src/ui.js` and `src/audio.js` manage controls, menus, replay and Web Audio.

The environments are original procedural interpretations of mountain regions. Avalanche fronts and structural failure use gameplay approximations. The sky supplies a generated floating-point lighting map. The game uses WebGL 2, with adaptive resolution and detail budgets. Performance depends on the GPU and browser.

## Publishing

The source of truth is `main`. GitHub Pages serves the root of `gh-pages`. After testing a release, fast-forward the publishing branch to the tested source commit with `git push origin main:gh-pages`. Both branches use the same files.

Three.js and the Anton, Manrope and Barlow Condensed fonts are included with their respective license files under `vendor/`.
