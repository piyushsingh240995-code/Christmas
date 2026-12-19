# Carol of the Bells

An audio-reactive 3D particle film built with **React**, **TypeScript**, and **Three.js**. On a midnight black canvas, **220,000 pure living particles** drift inward to the opening bells, sculpt a 20-tier Nordmann spruce with zero solid primitives, detonate from the Bethlehem crown star on the loudest orchestral peak, and unfold into a moonlit winter valley where **15,500-particle serif lyrics** morph seamlessly in sync with the choir before settling into a quiet **`Merry Christmas` / *`by Senpai Ronzai`*** finale.

---

## Audio Asset Location

| Purpose | Workspace Path | Runtime URL |
| --- | --- | --- |
| Active soundtrack (renamed for clarity) | `public/audio/carol.mp3` | `/audio/carol.mp3` |

Configured in a single line inside [`src/scene/timeline.ts`](src/scene/timeline.ts):

```ts
export const AUDIO_TRACK_URL = '/audio/carol.mp3';
```

To swap tracks in the future, drop a new file at `public/audio/carol.mp3` (or update `AUDIO_TRACK_URL`) and adjust the onset timestamps in `src/scene/timeline.ts`.

---

## Architecture

```text
public/
  audio/
    carol.mp3                  # Active synchronized soundtrack (88.61s)

src/
  App.tsx                      # App shell, isolated WebGL mount, title, caption, Replay button
  components/
    ProgressLine.tsx           # Minimal hairline seek rail with act ticks & starburst diamond
  audio/
    carolAudio.ts              # HTMLAudioElement + Web Audio AnalyserNode, beat detector & soft tail shimmer
  scene/
    timeline.ts                # Single source of truth: audio URL, acts, onset-locked tree & winter lyrics
    particleData.ts            # Deterministic procedural builders (220,000 tree + 8,000 star + debris + snow)
    lyricSampler.ts            # Offscreen canvas glyph sampler -> 3D curved particle target buffers
    carolScene.ts              # Custom GLSL shaders, ACES color pipeline, subtle bloom, 70mm camera rail
```

---

## Choreography & Timeline (`0:00` – `1:33`)

| Act | Time | Direction |
| --- | --- | --- |
| **Gather** | `0:00 – 0:06.2` | Silent prelude (`0:00 – 0:03.42`) holds a low wide shot while stardust swirls inward. First lyric enters right on `3.42s`. |
| **Ascend** | `0:06.2 – 0:25.0` | Strictly clockwise ascending crane glide with two poised, breathing close-up passes (`9:00` and `3:00`), silhouette reveal (`12:00`), and focal compression into the crown star (`46° → 38°`). |
| **Starburst** | `0:25.0 – 0:27.3` | Exact loudest peak (`25.00s`) triggers a crystalline crown-star explosion, shockwave ring, and pull-back into the moonlit winter forest. |
| **Winter Lyrics** | `0:27.3 – 1:23.2` | Aristocratic ultra-slow Technocrane drift while onset-locked `Cormorant Garamond` particle lyrics morph left-to-right across both verses and the double choral reprise. |
| **Finale** | `1:23.2 – 1:33.2` | Soft natural choir decay blends into an airy crystalline chime, golden-blue aurora, orbiting stardust wreath, **`Merry Christmas` / *`by Senpai Ronzai`***, and a top-right `Replay` button. |

---

## Particle & Visual Restraint Budget

| Layer | Count | Blending | Role |
| --- | --- | --- | --- |
| Spruce Foliage, Core, Trunk & Frost Rings | `178,000` | `NormalBlending` | Dense 20-tier feathered boughs, deep shadow core, cedar bark, concentric mirror-frost pool |
| Garlands, Jewels, Helices & Embers | `34,000` | `AdditiveBlending` | Triple champagne ribbons, 148 spherical jewel baubles, orbiting stardust helices, embers |
| Bethlehem Crown Star | `8,000` | `AdditiveBlending` | Faceted 8-point crown star with twin tilted armillary rings |
| Starburst Debris | `3,200` | `AdditiveBlending` | High-velocity radial sparks with drag and gravity |
| Winter Snowfall | `2,800` | `NormalBlending` | Gentle depth-drifting alpine flakes |
| Finale Wreath Halo | `800` | `AdditiveBlending` | Subtle golden sparks framing the closing title card |
| Floating Serif Lyrics | `15,500` | `AdditiveBlending` | Engraved Cormorant Garamond particle typography |

**Rendering Pipeline:**
- `ACESFilmicToneMapping` at `0.94` exposure with deep midnight background (`#010205`) and a subtle CSS radial edge vignette (zero `backdrop-filter`).
- Half-resolution `UnrealBloomPass` dialed to high restraint (`threshold: 0.92`, `strength: 0.085`, `radius: 0.20`) so only crown star highlights softly kiss the lens.
- Zero per-vertex texture fetches on the tree layers — smooth analytical audio uniforms (`uBass`, `uMid`, `uTreble`, `uBeatPulse`, `uPeak`) drive motion.
- Scatter trigonometry is bypassed automatically once assembly completes (`ease >= 0.999`), and DPR is capped at `1.5` (`1.0` on software WebGL).

---

## Controls & Shortcuts

- **Click / Drag** the bottom hairline rail to seek smoothly to any timestamp or act.
- **Drag** anywhere on the canvas to orbit freely (`Return to camera path` appears above the rail).
- **`Space`** — Play / Pause
- **`M`** — Mute / Unmute
- **`R`** — Replay from the opening frame

---

## Local Development

```bash
npm install
npm run dev      # Starts Vite dev server on port 3000
npm run lint     # Type-checks with tsc --noEmit
npm run build    # Produces production bundle in dist/
```

---

## Master Plan & Polish Roadmap

1. **Completed — Core Architecture & Audio Sync**
   - Renamed soundtrack to `public/audio/carol.mp3` and centralized it in `src/scene/timeline.ts`.
   - Verified vocal entries and energy peaks to align all tree captions, starburst peak (`25.00s`), winter lyrics, and natural choral ending.
2. **Completed — Luxury Visual Restraint & Cinematography**
   - Balanced tree to `220,000` crisp pure particles (zero solid cones/boxes/spheres).
   - Tuned additive alphas, bloom threshold (`0.92`), exposure (`0.94`), and optical vignette for sharp non-blown-out frames.
   - Refined clockwise crane camera rail with wider breathing close-ups, poised Technocrane winter drift, and symmetrical IMAX outro pull-back.
3. **Optional Future Enhancements (Next Tier)**
   - **Device Quality Tiers**: Expose an internal automatic FPS monitor that gently scales DPR (`1.0–1.5`) on lower-end mobile GPUs without altering scene composition.
   - **Chapter Jump Tooltips**: Show the act name (`Gather`, `Ascend`, `Starburst`, `Winter Lyrics`, `Finale`) and timestamp preview on hover along `ProgressLine`.
   - **High-Res Screenshot / Share Moment**: Add a discreet one-click frame capture shortcut (`S`) to save the `Merry Christmas` finale card as a clean PNG.
   - **Custom Dedication Mode**: Support an optional `?to=Name` query parameter that gracefully appends a personalized line beneath *`by Senpai Ronzai`* on the closing particle card.
   - **Cleanup of Unused Legacy Upload**: Remove the old unreferenced `.flac` file from `public/assets/aistudio/` once confirmed no longer needed.
