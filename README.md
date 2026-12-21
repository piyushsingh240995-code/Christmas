# Carol of the Bells

An audio-reactive 3D particle film built with **React**, **TypeScript**, and **Three.js**. On a midnight black canvas, **214,000 pure living particles** drift inward to the opening bells, sculpt a 13-tier scalloped evergreen with twin champagne ribbons, fairy lights, and 88 glass baubles, detonate from the Bethlehem crown star on the loudest orchestral peak, and unfold into a moonlit winter valley where **16,000-particle `NormalBlending` serif lyrics** auto-fit every device screen with a champagne karaoke sweep, bell ripple rings, live audio waveform thread, and foreground bokeh snow before settling into a quiet **`Merry Christmas` / *`by Senpai Ronzai`*** finale.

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
    carol.mp3                  # Active synchronized soundtrack (85.37s, leading silence trimmed)

src/
  App.tsx                      # App shell, isolated WebGL mount, title, caption, Replay button
  components/
    ProgressLine.tsx           # Minimal hairline seek rail with act ticks & starburst diamond
  audio/
    carolAudio.ts              # HTMLAudioElement + Web Audio AnalyserNode, beat detector & soft tail shimmer
  scene/
    timeline.ts                # Single source of truth: audio URL, acts, predictive onset-locked lyrics
    particleData.ts            # 13-tier scalloped evergreen, ribbons, fairy lights, 88 glass baubles & crown star
    lyricSampler.ts            # Dynamic measureText canvas sampler -> responsive curved particle targets
    carolScene.ts              # Custom GLSL shaders, NormalBlending lyrics, frustum auto-fit, bokeh & 70mm crane rail
```

---

## Choreography & Timeline (`0:00` – `1:30`)

| Act | Time | Direction |
| --- | --- | --- |
| **Gather** | `0:00 – 0:03.8` | Music starts immediately on frame 1; stardust spirals swiftly into the 13-tier sculpted evergreen as *"Hark! how the bells"* sings. |
| **Ascend** | `0:03.8 – 0:21.78` | Strictly clockwise ascending crane glide with twin champagne spiral ribbons, tier-edge fairy lights, 88 glass baubles, poised close-ups (`9:00` & `3:00`), and focal compression into the crown star. |
| **Starburst** | `0:21.78 – 0:23.88` | Exact loudest peak triggers a crystalline crown-star explosion, shockwave ring, and smooth pull-back into the moonlit winter valley. |
| **Winter Lyrics** | `0:23.88 – 1:19.95` | Ultra-slow Technocrane drift while crisp zero-glow engraved `Cormorant Garamond` lyrics auto-fit any screen ratio above a soft radial scrim, accompanied by a karaoke spark sweep, golden bell ripples, and a live waveform thread. |
| **Finale** | `1:19.95 – 1:30.0` | Natural choir decay blends into an airy crystalline chime, golden-blue aurora, orbiting stardust wreath, **`Merry Christmas` / *`by Senpai Ronzai`***, and a top-right `Replay` button. |

---

## Particle & Visual Restraint Budget

| Layer | Count | Blending | Role |
| --- | --- | --- | --- |
| Scalloped Evergreen, Core, Trunk & Frost Rings | `166,000` | `NormalBlending` | 13-tier harmonic pine skirts, deep shadow core, walnut trunk, concentric mirror-frost pool |
| Ribbons, Fairy Lights, Baubles & Embers | `40,000` | `AdditiveBlending` | Twin sweeping champagne ribbons, tier-edge fairy lights, 88 sphere-shaded glass baubles, stardust |
| Bethlehem Crown Star | `8,000` | `AdditiveBlending` | Faceted crown star seated flush at the apex |
| Starburst Debris | `3,000` | `AdditiveBlending` | High-velocity radial sparks with drag and gravity |
| Winter Snowfall | `2,200` | `NormalBlending` | Gentle depth-drifting alpine flakes |
| Foreground Bokeh Snow | `54` | `NormalBlending` | Out-of-focus aperture discs providing 70mm foreground parallax |
| Finale Wreath Halo | `700` | `AdditiveBlending` | Subtle golden sparks framing the closing title card (responsively scaled) |
| Floating Serif Lyrics | `16,000` | `NormalBlending` | Razor-crisp engraved Cormorant Garamond particle typography (zero blowout glow) |

**Rendering Pipeline:**
- `ACESFilmicToneMapping` at `0.94` exposure with deep midnight background (`#010205`) and a subtle CSS radial edge vignette (zero `backdrop-filter`).
- Half-resolution `UnrealBloomPass` dialed to high restraint (`threshold: 0.92`, `strength: 0.08`, `radius: 0.20`) so only crown star highlights softly kiss the lens.
- Lyrics use `NormalBlending` with frustum-computed `fitScale` + `ctx.measureText` auto-sizing so lines never clip off-screen on mobile portrait, tablet, laptop, or ultrawide displays.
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
   - Renamed soundtrack to `public/audio/carol.mp3`, trimmed 3.22s leading silence (`85.37s`), and centralized it in `src/scene/timeline.ts`.
   - Verified vocal entries and energy peaks to align all tree captions, starburst peak (`21.78s`), predictive winter lyrics (`-0.20s` lead), and natural choral ending.
2. **Completed — Luxury Sculpted Tree, Zero-Glow Responsive Lyrics & Cinema Extras**
   - Rebuilt tree into `214,000` architecturally sculpted pure particles (13-tier scalloped harmonic evergreen, twin champagne ribbons, tier-edge fairy lights, 88 glossy glass baubles, mirror-frost base rings).
   - Switched `16,000` serif lyrics to `NormalBlending` with automatic frustum & canvas fitting so nothing clips on any device.
   - Added karaoke champagne spark sweep, expanding golden bell ripple rings, live champagne waveform horizon thread, and 70mm foreground bokeh snow parallax.
3. **Optional Future Enhancements (Next Tier)**
   - **Device Quality Tiers**: Expose an internal automatic FPS monitor that gently scales DPR (`1.0–1.5`) on lower-end mobile GPUs without altering scene composition.
   - **Chapter Jump Tooltips**: Show the act name (`Gather`, `Ascend`, `Starburst`, `Winter Lyrics`, `Finale`) and timestamp preview on hover along `ProgressLine`.
   - **High-Res Screenshot / Share Moment**: Add a discreet one-click frame capture shortcut (`S`) to save the `Merry Christmas` finale card as a clean PNG.
   - **Custom Dedication Mode**: Support an optional `?to=Name` query parameter that gracefully appends a personalized line beneath *`by Senpai Ronzai`* on the closing particle card.
   - **Cleanup of Unused Legacy Upload**: Remove the old unreferenced `.flac` file from `public/assets/aistudio/` once confirmed no longer needed.
