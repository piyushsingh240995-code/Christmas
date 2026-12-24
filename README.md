# A Midnight Christmas

**Crafted by Senpai Ronzai**

An interactive 3D audio-reactive Christmas short film built with **React**, **TypeScript**, **Three.js**, **Custom GLSL Shaders**, and the **Web Audio API**.

The film opens inside a quiet obsidian-midnight sanctuary where **218,000 pure particles** sweep together to form a sculpted gold-and-emerald Nordmann evergreen crowned by a faceted Bethlehem star over a glowing golden floor pool. At the loudest orchestral peak, the star detonates into a **4-chapter real-time PBR 3D Christmas world** — weaving a starlit Alpine valley with a rim-lit traveler, a cozy midnight chalet village with Victorian streetlamps and fairy-light garlands, a Gothic stone belfry with swinging brushed-bronze cathedral bells, and a 3D parallax storm-cloud corridor with Santa's ornate sleigh & four leaping reindeer — paired with a **45-cue bespoke camera storyboard**, **cross-screen adaptive framing**, and **subtle beat-synced 3D kinetic typography** resolving into a serene **`Merry Christmas` / *`by Senpai Ronzai`*** closing card.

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
    KineticTypographyLayer.tsx   # Zero-re-render ref-driven 3D word-by-word kinetic typography overlay
  audio/
    carolAudio.ts                # HTMLAudioElement + Web Audio AnalyserNode, beat detection & soft outro chime
  scene/
    timeline.ts                  # Single source of truth: audio URL, act timestamps, lyric cues & helpers
    particleData.ts              # Procedural 3D evergreen geometry, ornaments, garlands, icicles & crown star
    kineticLyrics.ts             # 45-cue hand-authored storyboard, chapter routing, layouts & shared ribbon wave math
    winterAssets.ts              # Procedural PBR canvas textures & multi-part 3D asset builders (chalet, bells, sleigh, lamps)
    winter3DWorld.ts             # 4-chapter real-time PBR 3D Christmas world (valley, village, bells & skyflight)
    carolScene.ts                # WebGL renderer, RoomEnvironment PBR lighting, adaptive cross-screen FOV & camera rig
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

### Layer 4 — Kinetic Typography & Storyboard (`src/scene/kineticLyrics.ts` & `src/components/KineticTypographyLayer.tsx`)
- Maps every lyric cue (`0–44`) in `timeline.ts` to a **hand-authored 45-cue cinema storyboard** (no repeating loops) assigning each moment its 3D chapter (`valley`, `village`, `bells`, `skyflight`), camera framing (`pos`, `look`, `fov`, `roll`, drift vector, hard-cut flag, and palette flash), and one of **five native-DOM typography layouts** driven at 60fps via an imperative ref (zero React re-renders):
  - **`duo-serif`** — Serene uppercase `Cormorant Garamond` floating above the scene.
  - **`wave-ride`** — Individual words gliding along the exact wave curve (`getRibbonYNorm()` / `getRibbonSlopeDeg()`) of the gold horizon ribbon.
  - **`split-flank`** — Symmetrical statement phrases framing the center focal subject on left and right.
  - **`cloud-stack`** — Bold italic uppercase `Barlow Condensed` stacked in true CSS **`perspective(900px)` 3D tilt** across dramatic climax beats.
  - **`finale-card`** — **`Great Vibes`** **`Merry Christmas`** paired with **`Cormorant Garamond`** italic *`by Senpai Ronzai`*.
- All typography renders inside a **centered aspect-safe stage** (`min(92vw, 1340px) × min(86vh, 860px)`) with `vmin`/`clamp()` sizing so framing matches across mobile portrait, tablet, laptop, desktop, and ultrawide screens.
- A **subtle beat-synced luminance glow** pulses each word softly with live FFT energy — warm champagne-gold on festive words (`Merry`, `Christmas`, `cheer`, `bell`, `ring`, `ding`, `dong`, `joyful`, `song`) and crisp frost-white on winter lines.

### Layer 5 — Procedural PBR Asset Library & 4-Chapter 3D World (`src/scene/winterAssets.ts` & `src/scene/winter3DWorld.ts`)
Built 100% in real-time WebGL with zero external image fetches, studio reflections via **`RoomEnvironment` + `PMREMGenerator`**, and a 3-point lighting rig (`HemisphereLight`, moon `DirectionalLight`, and chapter-gated warm `PointLight`s):
- **Procedural PBR Canvas Textures (`winterAssets.ts`)**: Tiling snow bump/sparkle map, rounded horizontal log timber, mullioned glowing cottage windows, masonry stonework, multi-octave backlit cloud puffs, and radial glow sprites.
- **World A — `valley` (Starlit Alpine Valley)**: Full-sphere Milky Way + flowing emerald-gold aurora + crescent moon sky dome, bump-mapped PBR snow terrain (`groundHeightAt(x, z)`), **68 instanced sculpted drooping evergreens** (`InstancedMesh`), distant glowing Alpine chalet, rolling volumetric valley mist sheets, twin extruded 3D audio-reactive ribbons (gold `#ffbc54` and frost `#9acbff`), and a **sculpted rim-lit 3D winter traveler** (`LatheGeometry` belted coat, knit beanie, boots, fluttering crimson scarf, flickering caged brass lantern).
- **World B — `village` (Midnight Alpine Courtyard)**: Three architectural chalets (stone plinths, log walls, beveled snow-covered gable roofs, chimneys, porch posts, wreaths, eaves fairy-light garlands), **four wrought-iron Victorian streetlamps** linked by sagging golden catenary festoon lights, and flanking snow pines.
- **World C — `bells` (Starlit Gothic Stone Belfry)**: Twin masonry pillars, stone arch, heavy oak crossbeam, **twin swinging brushed-bronze `LatheGeometry` cathedral bells** countering on the beat, and expanding golden 3D acoustic shock rings.
- **World D — `skyflight` (Parallax Storm Clouds & Ornate Sleigh)**: **36 billowing 3D cloud-puff layers** rushing past with true Z parallax beneath a deep starry zenith, crowned by **Santa's ornate scrolled `TubeGeometry` sleigh & four articulated leaping reindeer** trailing golden stardust.

### Layer 6 — Rendering Pipeline, Bloom & Hard-Cut Transitions (`src/scene/carolScene.ts`)
- **Renderer**: WebGL with `ACESFilmicToneMapping` (`exposure: 1.04`), DPR capped at `1.5` (`1.0` on software WebGL fallback), and a half-resolution `UnrealBloomPass` tuned cleanly for the tree sanctuary and post-starburst 3D chapters.
- **Two-Stage Atmosphere**:
  1. **Tree Act (`0:00 – 21.78s`)**: Held in a pure **obsidian-midnight sanctuary** grounded by a glowing golden floor reflection pool — zero weather flips before the starburst peak.
  2. **Post-Starburst 4-Chapter Stage (`22.18s – 90.0s`)**: Storyboard-driven hard-cut camera snaps and palette-matched flashes weaving `valley`, `village`, `bells`, and `skyflight` with gentle atmospheric fog depth.

### Layer 7 — Camera Choreography & Cross-Screen Framing (`src/scene/carolScene.ts`)
- **Tree Act**: Smooth clockwise `CatmullRomCurve3` crane rail climbing gracefully from a monumental low wide hero angle through two poised close-ups and into a crown-star lock.
- **Post-Starburst Storyboard Rig**: Reads each cue's bespoke `ShotSpec` (position, target, FOV, Dutch roll, drift vector, damping, and hard-cut flag) with subtle beat-synced FOV kicks — zero repetitive looping shots.
- **Universal Cross-Screen Framing**: Preserves horizontal field of view across aspect ratios (`computeAdaptiveFov()`, anchored to `16:9` and clamped cleanly up to `72°` on narrow portrait screens) so characters, chalets, bells, and sleigh frame consistently on phones, laptops, and ultrawides.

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
5. After the starburst, `getWorldChapterForTime()` and `getKineticCueForTime()` route the active 3D chapter (`valley`, `village`, `bells`, or `skyflight`) and bespoke camera shot while `KineticTypographyLayer` drives beat-glowing word-by-word 3D DOM typography inside the aspect-safe stage.
6. The camera rig applies hard cuts or smooth glides with adaptive cross-screen FOV (or hands control seamlessly to `OrbitControls` if the user drags).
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
