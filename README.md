# A Midnight Christmas

**Crafted by Senpai Ronzai**

An interactive 3D audio-reactive Christmas short film built with **React**, **TypeScript**, **Three.js**, **Custom GLSL Shaders**, and the **Web Audio API**.

The film opens inside a quiet obsidian-midnight sanctuary where **218,000 pure particles** sweep together to form a sculpted gold-and-emerald Nordmann evergreen crowned by a faceted Bethlehem star. At the loudest orchestral peak, the star detonates into a full moonlit winter valley filled with animated pure-particle characters, shifting aurora skies, **energy-tiered camera choreography**, and **true 3D world-space calligraphic lyrics**, resolving into a serene **`Merry Christmas` / *`by Senpai Ronzai`*** closing card.

---

## Project Structure

```text
public/
  audio/
    carol.mp3                    # Active synchronized soundtrack (85.37s, leading silence trimmed)
  assets/
    archive/
      carol-original.flac        # Archived source audio file (unreferenced at runtime)

src/
  main.tsx                       # React entry point
  index.css                      # Tailwind CSS import + custom festive typography classes
  App.tsx                        # App shell, landing hero, creator credits, WebGL mount, flash & letterbox mattes
  components/
    ProgressLine.tsx             # Minimal interactive bottom seek rail with act markers & starburst indicator
  audio/
    carolAudio.ts                # HTMLAudioElement + Web Audio AnalyserNode, beat detection & soft outro chime
  scene/
    timeline.ts                  # Single source of truth: audio URL, act timestamps, lyric cues & helpers
    particleData.ts              # Procedural 3D evergreen geometry, ornaments, garlands, icicles & crown star
    lyricSampler.ts              # Offscreen canvas typography rasterizer -> curved 3D letterform point clouds
    winterStory.ts               # Animated winter world: moon, village, bells, choir, snowman, sleigh & frost
    carolScene.ts                # WebGL renderer, custom GLSL shaders, sky grading, dual-layer lyrics & camera rig
```

---

## Layer-by-Layer Architecture

### Layer 1 — Audio Engine (`src/audio/carolAudio.ts` & `public/audio/carol.mp3`)
- Loads `/audio/carol.mp3` (`85.37s` duration with leading `3.22s` of silence removed so music begins immediately on frame 1).
- Connects the `<audio>` element to a Web Audio graph (`MediaElementAudioSourceNode` -> `GainNode` -> `AnalyserNode` -> master output).
- Computes smoothed frequency bands (`bass`, `mid`, `treble`, overall `energy`, and `waveformPeak`) plus an adaptive onset-based `beatPulse` detector every frame using pre-allocated typed arrays (zero per-frame garbage collection).
- Smoothly attenuates the end of the track during the natural choral decay and plays a soft crystalline outro chime so the experience glides to rest instead of ending abruptly.

### Layer 2 — Timeline & Choreography Map (`src/scene/timeline.ts`)
- Centralizes every timing constant, act marker, and lyric cue in one file:
  - **`Gather` (`0:00 – 0:03.8`)** — Particles swirl rapidly inward into the evergreen silhouette.
  - **`Ascend` (`0:03.8 – 0:21.78`)** — Pure clockwise crane ascent around the gold-and-emerald tree inside an uninterrupted obsidian-midnight sanctuary.
  - **`Starburst` (`0:21.78 – 0:23.88`)** — Exact musical peak detonates the crown star, triggering shockwave ring and camera pull-back into the winter valley.
  - **`Winter Lyrics` (`0:23.88 – 1:19.95`)** — 3D world-space calligraphic lyrics unfold over animated winter scenes, dynamic sky moods, and energy-tiered camera choreography.
  - **`Finale` (`1:19.95 – 1:30.0`)** — Calm, centered resolution crystallizing into **`Merry Christmas` / *`by Senpai Ronzai`***.
- Predictive `-0.20s` vocal lead ensures each phrase arrives tightly on the sung downbeat.

### Layer 3 — Pure-Particle Evergreen Geometry (`src/scene/particleData.ts`)
Generated deterministically with a seeded PRNG (`mulberry32`) into flat typed arrays for fast GPU upload:

| Layer | Count | Blending | Description |
| --- | --- | --- | --- |
| Pine Foliage & Trunk | `166,000` | `NormalBlending` (`depthWrite: true`) | 15-whorl organic Nordmann pine layers with asymmetric branch sag, 360° symmetric gold-and-emerald shading, shadow undercuts, walnut trunk, and frost base pool |
| Ornaments, Garlands & Lights | `44,000` | `AdditiveBlending` | Catenary-draped gold bead garlands, 96 varied-size jewel baubles, 24 hanging golden teardrop icicles, inner & outer warm fairy lights, and floating embers |
| Bethlehem Crown Star | `8,000` | `AdditiveBlending` | Faceted 8-point crown star seated flush on the spire (`y = 11.75`) |
| Starburst Debris | `3,000` | `AdditiveBlending` | Radial high-velocity sparks with drag and gravity |
| Ambient Snowfall | `1,600` | `NormalBlending` | Depth-drifting winter snow reacting to bass energy and directional cut winds |
| Finale Stardust Halo | `700` | `AdditiveBlending` | Orbiting golden wreath framing the closing card |

- During the tree act, the needle layer renders with **`depthWrite: true`** and a solid circular cutout shader, preventing depth-sorting flicker across all 360° camera angles. As the winter valley takes over, the tree smoothly switches to fade out cleanly and hides completely behind the lyrics.

### Layer 4 — 3D Typography & Lyric Rasterizer (`src/scene/lyricSampler.ts`)
- Renders every lyric cue onto an offscreen 2D canvas using real festive fonts loaded in `index.html`:
  - **`Berkshire Swash`** for sung winter lyric phrases.
  - **`Great Vibes`** for the closing **`Merry Christmas`** centerpiece.
  - **`Cormorant Garamond`** italic for *`by Senpai Ronzai`*.
- Dynamically shrinks font size using `ctx.measureText` (`fitFontSize()`) so long phrases fit comfortably within safe margins.
- Samples pixel alpha directly into **`16,000` pure letterform particles** (zero noisy background specks) laid onto a gentle concave 3D arc facing `+Z` in world space at `(0, 5.1, 0)`.

### Layer 5 — Animated Storybook Winter World (`src/scene/winterStory.ts`)
All winter scenery is constructed procedurally out of particles and animated dynamically every frame:
- **Twin Golden Bells** — Swinging left/right on the beat with radiating spark bursts on bell lyrics and bell-scene cuts.
- **Moonlit Choir** — Three swaying particle carolers bouncing to the rhythm with rising musical light motes.
- **Santa's Sleigh & Reindeer** — Sweeping across the upper moonlit sky arch with a golden stardust comet trail.
- **Snow Valley Village & Snowman** — Four glowing snow-roofed cottages, a miniature lit pine, a vintage streetlamp, and a gently bobbing snowman.
- **Moon & Silver Frost** — Crisp winter moon and flanking frost shimmer reacting to `"silver / sweet / snow"` cues and sky flight scenes.
- Per-scene spotlighting smoothly raises the active hero group while dimming background props so each chapter reads as a distinct theatrical set.

### Layer 6 — Rendering Pipeline, Sky Moods & Shaders (`src/scene/carolScene.ts`)
- **Renderer**: WebGL with `ACESFilmicToneMapping` (`exposure: 0.94`), DPR capped at `1.5` (`1.0` on software WebGL fallback), and a half-resolution `UnrealBloomPass` tuned with high restraint (`threshold: 0.92`, base `strength: 0.08`).
- **Two-Stage Atmosphere**:
  1. **Tree Act (`0:00 – 21.78s`)**: Held in a cohesive, pure **obsidian-midnight sanctuary** with zero weather or aurora flips, preserving total suspense and contrast until the starburst peak.
  2. **Winter Valley (`22.18s – 90.0s`)**: Dynamically grades the sky dome, drifting northern-lights aurora ribbon, and snow ground tint across five distinct moods:
     - **Bell Tower Ember** (warm bronze-amber & molten gold)
     - **Royal Choir Sapphire** (cobalt midnight & ice-blue frost)
     - **Northern Lights Emerald** (deep pine-indigo & teal-emerald aurora)
     - **Alpine Twilight Rose** (plum-slate & rose-champagne glow)
     - **Golden Finale Hearth** (champagne-navy dusk & radiant gold)
- **Dual-Layer Silk-Ink Lyric Transitions**: Two reusable `THREE.Points` slots prevent overlapping clutter or tangled morph streaks. Outgoing lines dissolve swiftly with cosine-squared falloff while drifting gently up; incoming lines appear with a feathered left-to-right calligraphic wipe (`uReveal`) and subtle 3D Z-depth arrival.

### Layer 7 — Energy-Tiered Camera Choreography (`src/scene/carolScene.ts`)
- **Tree Act**: Smooth clockwise `CatmullRomCurve3` crane rail climbing gracefully from a monumental wide hero angle through two poised close-ups and into a crown-star lock.
- **Lyric Act**: Uses a **hand-authored per-cue choreography table (`CUE_CHOREO`)** paired with **8 tight, lyric-first camera setups** (`z: 15.6 – 20.4`, `fov: 36° – 43°`, `|x| <= 6.0`) so lyrics stay large, sharp, and never drift far away:
  - **`low`** — Slow, serene, intimate glides with minimal flash and gentle drift for quiet verses.
  - **`mid`** — Buoyant parallax arcs with subtle cut punches for narrative storytelling lines.
  - **`refrain`** — Crisp left-right bell-pendulum swings locked to *"Ding, dong, ding, dong"*.
  - **`climax`** — Tight aggressive push-ins, whip-cut speed-ramp deceleration, dolly-zoom FOV kicks, Dutch roll, directional snow wind surges, and deeper letterbox compression on brass/chorus peaks.
  - **`tender`** — Deliberately slowing, symmetrical pullbacks unwinding flashes to zero as the song resolves.
- **Responsive Framing**: Automatically scales static lyric width on resize and adjusts portrait camera distance so nothing clips on mobile screens.

### Layer 8 — Minimal UI Shell & Controls (`src/App.tsx` & `src/components/ProgressLine.tsx`)
- Full-viewport WebGL canvas mount with an optical CSS radial edge vignette (zero `backdrop-filter`).
- Ref-driven 60fps overlays (zero React re-renders per frame) for palette-matched edit flashes and subtle breathing anamorphic letterbox mattes.
- Clean landing screen introducing **`A Midnight Christmas`** with creator attribution (**`Crafted by Senpai Ronzai`**).
- Ultra-minimal top header (`A Midnight Christmas` / `by Senpai Ronzai`), post-finale `Replay` button, and interactive bottom hairline seek rail (`ProgressLine`).

---

## Frame Execution Flow (Step by Step)

1. User clicks **Enter Experience**, unlocking Web Audio playback and resetting the camera rig.
2. On every animation frame, `App.tsx` computes frame `dt`, reads current playback time from `CarolAudioEngine`, and samples live FFT bands and `beatPulse`.
3. `carolScene.update()` advances global phase envelopes (`gatherProgress`, `climaxLock`, `burstFlash`, `winterMix`, `outroMix`).
4. Tree layers, crown star, debris, snow, and outro halo update via analytical GLSL uniforms.
5. During the winter act, `LYRIC_CUES` drives dual-slot calligraphic lyric transitions, per-cue scene mood grading, directional snow wind whips, edit flash intensity, letterbox matte height, and `winterStory.update()`.
6. The camera rig damps smoothly toward the active cue's shot coordinates, FOV, and Dutch roll (or hands control seamlessly to `OrbitControls` if the user drags).
7. `EffectComposer` renders the scene + subtle bloom pass directly to the canvas.

---

## Controls & Shortcuts

- **Click / Drag** the bottom hairline rail to seek to any moment or act.
- **Drag** anywhere on the canvas to orbit freely (`Return to camera path` appears above the rail).
- **`Space`** — Play / Pause
- **`M`** — Mute / Unmute
- **`R`** — Replay from the beginning

---

## Running Locally

```bash
npm install
npm run dev      # Starts the local Vite development server on port 3000
npm run lint     # Type-checks TypeScript (tsc --noEmit)
npm run build    # Creates an optimized production bundle in dist/
```

---

## Changing the Soundtrack

To use a different audio file, replace `public/audio/carol.mp3` (or update `AUDIO_TRACK_URL` in `src/scene/timeline.ts`), adjust `AUDIO_DURATION` / `TOTAL_DURATION`, and align `PHASE_*` timestamps and `LYRIC_CUES` to match the new track.

---

## Credits

Concept, direction, visual design, and experience crafted by **Senpai Ronzai**.
