import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AudioAnalysis } from '../audio/carolAudio';
import {
  buildAllLyricTargets,
  LYRIC_WORLD_WIDTH,
  LyricTargetSet,
  PARTICLE_COUNT,
} from './lyricSampler';
import {
  buildNeedleLayerData,
  buildOrnamentLayerData,
  buildStarParticleData,
  OUTRO_HALO_COUNT,
  ParticleLayerData,
  SNOW_COUNT,
  STAR_BURST_DEBRIS_COUNT,
  STAR_POSITION_Y,
} from './particleData';
import { createWinterStory } from './winterStory';
import {
  LYRIC_CUES,
  PHASE_LYRICS_START,
  PHASE_OUTRO_START,
  PHASE_OUTRO_SWELL,
  PHASE_STARBURST_TIME,
  PHASE_STAR_LOCK_START,
  PHASE_WINTER_START,
  smoothstep,
  TOTAL_DURATION,
} from './timeline';

// Pre-allocated scratch vectors (zero GC inside render loop)
const _camPos = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _currentLook = new THREE.Vector3(0, 4.4, 0);

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createSubtleFlareTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,250,235,0.85)');
    grad.addColorStop(0.14, 'rgba(232,194,107,0.32)');
    grad.addColorStop(0.38, 'rgba(232,194,107,0.05)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.save();
    ctx.translate(size / 2, size / 2);
    for (let r = 0; r < 2; r++) {
      ctx.rotate((r * Math.PI) / 2);
      const ray = ctx.createLinearGradient(-size / 2, 0, size / 2, 0);
      ray.addColorStop(0, 'rgba(255,244,210,0)');
      ray.addColorStop(0.47, 'rgba(255,240,196,0.16)');
      ray.addColorStop(0.5, 'rgba(255,252,240,0.48)');
      ray.addColorStop(0.53, 'rgba(255,240,196,0.16)');
      ray.addColorStop(1, 'rgba(255,244,210,0)');
      ctx.fillStyle = ray;
      ctx.fillRect(-size / 2, -1.5, size, 3);
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ── MASTER-DP 70mm CLOCKWISE CRANE RAIL (CatmullRomCurve3) ──
// Strictly CLOCKWISE viewed from above (+Y looking down at origin):
// 6:00 (0,+Z) -> 7:30 (-X,+Z) -> 9:00 (-X,0) -> 10:30 (-X,-Z) -> 12:00 (0,-Z)
// -> 1:30 (+X,-Z) -> 3:00 (+X,0) -> 4:30 (+X,+Z) -> 5:30 -> 6:00 (0,+Z)
// Deliberate, poised pacing with generous breathing room around the silhouette.
const TREE_CAMERA_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0.0, 1.45, 24.4),     //  0.0s (6:00): Still monumental low wide hero shot for silent gathering prelude
    new THREE.Vector3(-12.2, 2.25, 14.8),   //  3.1s (7:30): Slow poised clockwise crane drift as choir whispers in
    new THREE.Vector3(-11.2, 4.05, 1.6),    //  6.3s (9:00): Anamorphic midsection close-up — lush boughs & ruby jewels breathe
    new THREE.Vector3(-10.8, 5.55, -10.2),  //  9.5s (10:30): Backlit golden-rim clockwise sweep
    new THREE.Vector3(0.0, 7.35, -14.8),    // 12.6s (12:00): Regal silhouette wide reveal showing twin stardust helices
    new THREE.Vector3(10.6, 7.85, -8.2),    // 15.8s (1:30): Poised ascending clockwise glide
    new THREE.Vector3(10.4, 8.65, 0.5),     // 18.9s (3:00): Upper side close-up framing gold garlands & sapphire ornaments
    new THREE.Vector3(7.2, 10.65, 5.9),     // 21.8s (4:30): Controlled tightening ascent on brass swell
    new THREE.Vector3(3.0, 11.75, 5.2),     // 23.6s (5:30): Poised tension lock before climax
    new THREE.Vector3(0.14, 12.08, 4.45),   // 25.0s (6:00): Dead-center Bethlehem Star lock-on!
  ],
  false,
  'catmullrom',
  0.5
);

const TREE_LOOK_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(0.0, 5.0, 0.0),
    new THREE.Vector3(0.0, 4.45, 0.0),
    new THREE.Vector3(-0.12, 4.15, 0.0),
    new THREE.Vector3(0.0, 5.15, 0.0),
    new THREE.Vector3(0.0, 5.5, 0.0),
    new THREE.Vector3(0.06, 6.45, 0.0),
    new THREE.Vector3(0.1, 7.85, 0.0),
    new THREE.Vector3(0.0, 10.2, 0.0),
    new THREE.Vector3(0.0, STAR_POSITION_Y - 0.1, 0.0),
    new THREE.Vector3(0.0, STAR_POSITION_Y, 0.0),
  ],
  false,
  'catmullrom',
  0.5
);

export interface SceneController {
  update: (songTime: number, dt: number, analysis: AudioAnalysis, elapsed: number) => void;
  resize: (width: number, height: number) => void;
  resetCameraChoreography: () => void;
  refreshLyrics: () => void;
  isUsingManualCamera: () => boolean;
  setManualCameraCallback: (cb: (manual: boolean) => void) => void;
  setFlashCallback: (cb: (intensity: number, colorHex: string, barFactor: number) => void) => void;
  scheduleNextFrame: (cb: () => void) => void;
  cancelScheduledFrame: () => void;
  dispose: () => void;
}

export function createCarolScene(container: HTMLElement): SceneController {
  const isSoftwareGl = detectSoftwareGl();
  const width = Math.max(1, container.clientWidth || window.innerWidth);
  const height = Math.max(1, container.clientHeight || window.innerHeight);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  // Cap pixelRatio gently at 1.5 for blazing-fast 60 FPS with 220k crisp particles on high-DPI displays!
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(width, height);
  renderer.setClearColor(0x010205, 1);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010205);
  scene.fog = new THREE.FogExp2(0x010205, 0.0085);

  const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
  camera.position.set(0, 1.45, 24.4);
  camera.lookAt(_currentLook);

  // Ultra-restrained luxury cinema optical bloom (high threshold so only bright star accents kiss the lens!)
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
      0.085,
      0.2,
      0.92
    );
    composer.addPass(bloomPass);
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 3.5;
  controls.maxDistance = 42;
  controls.target.copy(_currentLook);

  let manualCamera = false;
  let manualCb: ((m: boolean) => void) | null = null;
  const onControlsStart = () => {
    if (!manualCamera) {
      manualCamera = true;
      manualCb?.(true);
    }
  };
  controls.addEventListener('start', onControlsStart);

  // ── 1. SKY DOME WITH DYNAMIC INSTA-EDIT SCENE COLOR GRADING ──
  const skyGeo = new THREE.SphereGeometry(100, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uWinterMix: { value: 0 },
      uOutroMix: { value: 0 },
      uTime: { value: 0 },
      uBurstFlash: { value: 0 },
      uZenithCol: { value: new THREE.Color(0.01, 0.02, 0.046) },
      uHorizonCol: { value: new THREE.Color(0.046, 0.084, 0.148) },
      uAuroraCol: { value: new THREE.Color(0.12, 0.24, 0.34) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uWinterMix;
      uniform float uOutroMix;
      uniform float uTime;
      uniform float uBurstFlash;
      uniform vec3 uZenithCol;
      uniform vec3 uHorizonCol;
      uniform vec3 uAuroraCol;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 openCol = vec3(0.004, 0.005, 0.01);
        vec3 winterSky = mix(uHorizonCol, uZenithCol, smoothstep(0.42, 0.9, h));

        // High drifting northern-lights aurora tinted vividly to each scene's mood!
        float band = sin(vDir.x * 4.2 + uTime * 0.34 + sin(vDir.z * 2.6 + uTime * 0.16)) * 0.5 + 0.5;
        float band2 = sin(vDir.x * 7.8 - uTime * 0.25 + vDir.y * 3.0) * 0.5 + 0.5;
        float ribbon = smoothstep(0.50, 0.72, h) * smoothstep(0.96, 0.74, h) * smoothstep(0.25, -0.35, vDir.z);
        winterSky += uAuroraCol * (band * 0.7 + band2 * 0.3) * ribbon * (0.62 + uOutroMix * 0.28);

        // Warm golden horizon kiss beneath "Merry Christmas"
        float warmHorizon = smoothstep(0.64, 0.42, h) * smoothstep(0.26, 0.46, h) * (0.28 + uOutroMix * 0.72);
        winterSky += uHorizonCol * warmHorizon * 0.45;

        // Pure obsidian-midnight sanctuary during the tree act (ZERO weather/sky flips before starburst!)
        vec3 treeSanctuary = openCol + vec3(0.085, 0.058, 0.022) * smoothstep(0.68, 0.34, h) * uBurstFlash * 0.6;
        vec3 col = mix(treeSanctuary, winterSky, uWinterMix);
        col += vec3(0.32, 0.24, 0.14) * uBurstFlash * smoothstep(0.18, 0.88, h);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);

  // ── 2. WINTER MOONLIT SNOW PLAIN (appears smoothly after Starburst) ──
  const groundGeo = new THREE.PlaneGeometry(115, 115, 44, 44);
  groundGeo.rotateX(-Math.PI / 2);
  const gPos = groundGeo.attributes.position;
  for (let i = 0; i < gPos.count; i++) {
    const x = gPos.getX(i);
    const z = gPos.getZ(i);
    gPos.setY(
      i,
      Math.sin(x * 0.12) * Math.cos(z * 0.1) * 0.85 + Math.sin((x - z) * 0.06) * 0.45
    );
  }
  groundGeo.computeVertexNormals();
  const groundMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uWinterMix: { value: 0 },
      uOutroMix: { value: 0 },
      uTime: { value: 0 },
      uBeatPulse: { value: 0 },
      uTintCol: { value: new THREE.Color(0.06, 0.095, 0.16) },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uWinterMix;
      uniform float uOutroMix;
      uniform float uTime;
      uniform float uBeatPulse;
      uniform vec3 uTintCol;
      varying vec3 vWorldPos;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        float dist = length(vWorldPos.xz);
        float fade = smoothstep(54.0, 8.0, dist);
        vec3 base = mix(vec3(0.042, 0.068, 0.115), uTintCol, 0.68);
        vec2 cell = floor(vWorldPos.xz * 2.4);
        float rnd = hash(cell);
        float glint = step(0.982, rnd) * (0.4 + 0.6 * sin(uTime * 3.4 + rnd * 85.0)) * (0.75 + uBeatPulse * 0.7 + uOutroMix * 0.45);
        vec3 glintCol = mix(vec3(0.78, 0.9, 1.0), vec3(1.0, 0.9, 0.66), uOutroMix * 0.55);
        vec3 col = base + glintCol * glint * 0.54;
        gl_FragColor = vec4(col, fade * uWinterMix * 0.78);
      }
    `,
  });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.y = -2.3;
  scene.add(groundMesh);

  // ── 3. ULTRA-OPTIMIZED 262,000-PARTICLE PURE CHRISTMAS TREE LAYERS (NO TEXTURE FETCHES!) ──
  const buildLayerPoints = (
    data: ParticleLayerData,
    additive: boolean,
    sizeScale: number,
    baseAlpha: number,
    maxPointPx: number
  ) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(data.targetPos, 3));
    geo.setAttribute('aScatterPos', new THREE.BufferAttribute(data.scatterPos, 3));
    geo.setAttribute('aWinterPos', new THREE.BufferAttribute(data.winterPos, 3));
    geo.setAttribute('aBurstDir', new THREE.BufferAttribute(data.burstDir, 3));
    geo.setAttribute('aBurstSpeed', new THREE.BufferAttribute(data.burstSpeed, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(data.color, 3));
    geo.setAttribute('aWinterColor', new THREE.BufferAttribute(data.winterColor, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(data.size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(data.phase, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(data.kind, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: additive,
      depthWrite: !additive,
      depthTest: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
        uGather: { value: 0 },
        uBurstElapsed: { value: 0 },
        uWinterMix: { value: 0 },
        uOutroMix: { value: 0 },
        uBass: { value: 0 },
        uMid: { value: 0 },
        uTreble: { value: 0 },
        uBeatPulse: { value: 0 },
        uPeak: { value: 0 },
        uClimax: { value: 0 },
        uSizeScale: { value: sizeScale },
        uBaseAlpha: { value: baseAlpha },
        uIsAdditive: { value: additive ? 1.0 : 0.0 },
        uMaxPointPx: { value: maxPointPx },
      },
      vertexShader: `
        attribute vec3 aScatterPos;
        attribute vec3 aWinterPos;
        attribute vec3 aBurstDir;
        attribute float aBurstSpeed;
        attribute vec3 aColor;
        attribute vec3 aWinterColor;
        attribute float aSize;
        attribute float aPhase;
        attribute float aKind;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uGather;
        uniform float uBurstElapsed;
        uniform float uWinterMix;
        uniform float uOutroMix;
        uniform float uBass;
        uniform float uMid;
        uniform float uTreble;
        uniform float uBeatPulse;
        uniform float uPeak;
        uniform float uClimax;
        uniform float uSizeScale;
        uniform float uBaseAlpha;
        uniform float uIsAdditive;
        uniform float uMaxPointPx;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float hNorm = clamp((position.y + 1.85) * 0.07299, 0.0, 1.0);
          float fracP = fract(aPhase * 0.159155);
          float stagger = hNorm * 0.34 + fracP * 0.09;
          float g = smoothstep(stagger, stagger + 0.34, uGather * 1.15);
          float ease = g * g * (3.0 - 2.0 * g);

          vec3 pos;
          if (uWinterMix >= 0.999) {
            // Fast path during winter & finale scenes — zero tree math!
            pos = aWinterPos;
            pos.y += sin(uTime * 0.72 + pos.x * 0.22 + aPhase) * 0.04;
          } else {
            vec3 tPos = position;
            if (uIsAdditive > 0.5) {
              // Live orbiting twin champagne/frost stardust helices
              if (aKind > 3.5 && aKind < 4.5) {
                float ha = uTime * 0.32;
                float hc = cos(ha);
                float hs = sin(ha);
                tPos.xz = mat2(hc, -hs, hs, hc) * tPos.xz;
                tPos.y += sin(uTime * 1.35 + aPhase) * 0.16;
              } else if (aKind > 4.5) {
                // Rising living golden embers
                tPos.y = mod(tPos.y + uTime * (0.52 + fracP * 0.6) + 1.85, 16.2) - 1.85;
                tPos.x += sin(uTime * 1.05 + aPhase * 2.0) * 0.3;
                tPos.z += cos(uTime * 0.88 + aPhase * 1.7) * 0.3;
              }
            }

            // Analytical audio-driven wave physics (zero per-vertex texture fetch stalls!)
            float audioWave = sin(hNorm * 13.0 - uTime * 3.8 + aPhase * 0.15) * (uBass * 0.065 + uPeak * 0.075);
            float radialLen2 = dot(tPos.xz, tPos.xz);
            float invLen = radialLen2 > 0.0001 ? inversesqrt(radialLen2) : 0.0;
            float breathe = (audioWave + uBass * 0.08 * uBeatPulse) * (0.22 + 0.78 * uIsAdditive);
            tPos.xz += tPos.xz * (invLen * breathe * ease);

            // Gentle organic winter breeze swaying upper pine boughs
            tPos.x += sin(uTime * 1.12 + tPos.y * 0.42) * 0.05 * hNorm;
            tPos.z += cos(uTime * 0.92 + tPos.y * 0.35) * 0.04 * hNorm;

            if (ease < 0.999) {
              // Only run scatter swirl trig during the 0-6s gathering prelude!
              float swirlAngle = (1.0 - ease) * (2.4 + fracP * 1.4) + uTime * 0.06 * (1.0 - ease);
              float ca = cos(swirlAngle);
              float sa = sin(swirlAngle);
              vec3 sPos = aScatterPos;
              sPos.xz = mat2(ca, -sa, sa, ca) * sPos.xz;
              sPos.y += sin(uTime * 0.65 + aPhase) * 0.5 * (1.0 - ease);
              pos = mix(sPos, tPos, ease);
            } else {
              pos = tPos;
            }

            if (uBurstElapsed > 0.0) {
              float bMask = smoothstep(0.0, 0.05, uBurstElapsed);
              vec3 origin = vec3(0.0, 11.75, 0.0);
              vec3 rel = pos - origin;
              float drag = 1.0 - exp(-uBurstElapsed * 1.5);
              vec3 burstPos = origin + rel * (1.0 - smoothstep(0.0, 0.8, uBurstElapsed) * 0.42)
                              + aBurstDir * (aBurstSpeed * drag * 0.9);
              burstPos.y -= min(uBurstElapsed * uBurstElapsed * 0.55, 6.2);
              pos = mix(pos, burstPos, bMask);
            }

            if (uWinterMix > 0.0) {
              vec3 wPos = aWinterPos;
              wPos.y += sin(uTime * 0.72 + wPos.x * 0.22 + aPhase) * 0.04;
              pos = mix(pos, wPos, uWinterMix);
            }
          }

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mv;

          vec3 col = mix(aColor, aWinterColor, uWinterMix);
          if (ease < 0.6) {
            vec3 gatherTint = mix(vec3(0.66, 0.78, 0.94), vec3(0.95, 0.84, 0.58), fracP);
            col = mix(gatherTint, col, smoothstep(0.06, 0.58, ease));
          }

          float shimmerWave = 1.0 + 0.16 * sin(hNorm * 10.0 - uTime * 2.6) * (1.0 - uWinterMix);
          float garlandChase = 1.0;
          if (uIsAdditive > 0.5 && aKind > 0.5 && aKind < 1.5) {
            float gPulse = max(0.0, sin(hNorm * 16.0 - uTime * 4.4 + aPhase * 0.4));
            float gp2 = gPulse * gPulse;
            garlandChase = 1.0 + 0.3 * (gp2 * gp2);
          }
          // Warm-white fairy lights shimmer softly & independently like real incandescent bulbs
          float fairyBoost = (aKind > 2.5 && aKind < 3.5)
            ? (1.15 + 0.22 * sin(uTime * 2.1 + aPhase * 6.0))
            : 1.0;

          if (uBurstElapsed > 0.01 && uBurstElapsed < 1.5) {
            float dtB = (uBurstElapsed - 0.08) * 2.5;
            float flash = exp(-(dtB * dtB));
            col = mix(col, vec3(1.0, 0.9, 0.68), flash * (0.3 + 0.26 * uIsAdditive));
          }

          float twinkle = 0.86 + 0.14 * sin(uTime * (2.4 + fracP * 2.8) + aPhase * 3.0);
          float energyMod = uIsAdditive > 0.5
            ? (0.9 + uBeatPulse * 0.24 + uTreble * 0.16 + uMid * 0.1 + uClimax * 0.22) * garlandChase * fairyBoost
            : (0.96 + uBeatPulse * 0.08 + uClimax * 0.12) * shimmerWave;
          // Quiet background winter layers significantly while floating lyrics play so text owns 100% clarity!
          float winterFade = uIsAdditive > 0.5 ? mix(1.0, 0.26 + uOutroMix * 0.14, uWinterMix) : mix(1.0, 0.38, uWinterMix);

          vColor = col * energyMod * twinkle * winterFade;
          vAlpha = uBaseAlpha * (0.44 + 0.56 * ease) * twinkle;

          float sz = aSize * uSizeScale * (1.0 + uIsAdditive * uBeatPulse * 0.12);
          gl_PointSize = clamp(sz * uPixelRatio * (112.0 / max(3.0, -mv.z)), 1.0, uMaxPointPx);
        }
      `,
      fragmentShader: `
        uniform float uIsAdditive;
        uniform float uWinterMix;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d2 = dot(c, c);
          if (d2 > 0.25) discard;
          if (uIsAdditive > 0.5) {
            float k = 1.0 - d2 * 4.0;
            float k2 = k * k;
            gl_FragColor = vec4(vColor, (k2 * k * 0.82 + k2 * 0.14) * vAlpha * (1.0 - uWinterMix));
          } else {
            // Opaque circular evergreen cutout — paired with depthWrite=true, ZERO 360° sorting glitch!
            if (d2 > 0.22) discard;
            float outFade = uWinterMix > 0.04 ? (1.0 - smoothstep(0.04, 0.96, uWinterMix)) : 1.0;
            gl_FragColor = vec4(vColor, outFade);
          }
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return { geo, mat, pts };
  };

  // Layer 1: 166,000 depth-sorted 360° symmetric 13-tier sculpted evergreen (ZERO angle glitch!)
  const needleData = buildNeedleLayerData();
  const needleLayer = buildLayerPoints(needleData, false, 0.92, 1.0, 5.2);

  // Layer 2: 40,000 hero champagne ribbons + rhythmic warm fairy lights + 88 glossy glass baubles
  const ornamentData = buildOrnamentLayerData();
  const ornamentLayer = buildLayerPoints(ornamentData, true, 0.78, 0.82, 5.6);

  // ── 4. PURE-PARTICLE BETHLEHEM CROWN STAR (8,000 glowing particles!) ──
  const starData = buildStarParticleData();
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starData.targetPos, 3));
  starGeo.setAttribute('aBurstDir', new THREE.BufferAttribute(starData.burstDir, 3));
  starGeo.setAttribute('aBurstSpeed', new THREE.BufferAttribute(starData.burstSpeed, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starData.color, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starData.size, 1));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starData.phase, 1));

  const starMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uAppear: { value: 0 },
      uBurstElapsed: { value: 0 },
      uClimax: { value: 0 },
      uBeatPulse: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aBurstDir;
      attribute float aBurstSpeed;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;

      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uAppear;
      uniform float uBurstElapsed;
      uniform float uClimax;
      uniform float uBeatPulse;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec3 origin = vec3(0.0, 11.75, 0.0);
        vec3 rel = position - origin;

        float rot = uTime * 0.55 + uClimax * 2.1;
        float c = cos(rot);
        float s = sin(rot);
        rel.xz = mat2(c, -s, s, c) * rel.xz;

        float scale = (0.35 + 0.65 * uAppear) * (1.0 + uBeatPulse * 0.08 + uClimax * 0.24);
        vec3 p = origin + rel * scale;

        if (uBurstElapsed > 0.0) {
          float drag = 1.0 - exp(-uBurstElapsed * 1.15);
          p = origin + aBurstDir * aBurstSpeed * drag;
          p.y -= uBurstElapsed * uBurstElapsed * 0.72;
        }

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float life = uAppear * (uBurstElapsed > 0.0 ? smoothstep(4.6, 0.3, uBurstElapsed) : 1.0);
        float tw = 0.84 + 0.16 * sin(uTime * 4.8 + aPhase * 4.0);
        vColor = aColor * (0.72 + uClimax * 0.42 + uBeatPulse * 0.16) * tw;
        vAlpha = life * 0.56;
        gl_PointSize = clamp(aSize * uPixelRatio * (104.0 / max(2.6, -mv.z)), 1.0, 5.2);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float k = 1.0 - d2 * 4.0;
        float k2 = k * k;
        gl_FragColor = vec4(vColor, (k2 * k * 0.88 + k2 * 0.16) * vAlpha);
      }
    `,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  const flareTex = createSubtleFlareTexture();
  const flareMat = new THREE.SpriteMaterial({
    map: flareTex,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.14,
  });
  const starFlare = new THREE.Sprite(flareMat);
  starFlare.position.set(0, STAR_POSITION_Y, 0);
  starFlare.scale.set(2.4, 2.4, 1);
  scene.add(starFlare);

  // Expanding Starburst Shockwave Ring
  const shockGeo = new THREE.RingGeometry(0.72, 1.0, 96);
  const shockMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uOpacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec3 col = mix(vec3(1.0, 0.85, 0.5), vec3(0.84, 0.92, 1.0), vUv.y);
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
  const shockRing = new THREE.Mesh(shockGeo, shockMat);
  shockRing.position.set(0, STAR_POSITION_Y, 0);
  shockRing.visible = false;
  scene.add(shockRing);

  // ── 5. STARBURST DEBRIS SPARKS ──
  const debrisPos = new Float32Array(STAR_BURST_DEBRIS_COUNT * 3);
  const debrisDir = new Float32Array(STAR_BURST_DEBRIS_COUNT * 3);
  const debrisSpeed = new Float32Array(STAR_BURST_DEBRIS_COUNT);
  const debrisSeed = new Float32Array(STAR_BURST_DEBRIS_COUNT);
  for (let i = 0; i < STAR_BURST_DEBRIS_COUNT; i++) {
    const i3 = i * 3;
    debrisPos[i3] = 0;
    debrisPos[i3 + 1] = STAR_POSITION_Y;
    debrisPos[i3 + 2] = 0;
    const th = Math.random() * Math.PI * 2;
    const isHalo = Math.random() < 0.35;
    const ph = isHalo ? Math.PI * 0.5 + (Math.random() - 0.5) * 0.22 : Math.acos(2 * Math.random() - 1);
    debrisDir[i3] = Math.sin(ph) * Math.cos(th);
    debrisDir[i3 + 1] = Math.cos(ph);
    debrisDir[i3 + 2] = Math.sin(ph) * Math.sin(th);
    debrisSpeed[i] = isHalo ? 14 + Math.random() * 20 : 6 + Math.pow(Math.random(), 0.65) * 22;
    debrisSeed[i] = Math.random();
  }
  const debrisGeo = new THREE.BufferGeometry();
  debrisGeo.setAttribute('position', new THREE.BufferAttribute(debrisPos, 3));
  debrisGeo.setAttribute('aDir', new THREE.BufferAttribute(debrisDir, 3));
  debrisGeo.setAttribute('aSpeed', new THREE.BufferAttribute(debrisSpeed, 1));
  debrisGeo.setAttribute('aSeed', new THREE.BufferAttribute(debrisSeed, 1));

  const debrisMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uBurstElapsed: { value: -1 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uTime: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aDir;
      attribute float aSpeed;
      attribute float aSeed;
      uniform float uBurstElapsed;
      uniform float uPixelRatio;
      uniform float uTime;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float t = max(0.0, uBurstElapsed);
        float drag = 1.0 - exp(-t * 1.15);
        vec3 p = position + aDir * aSpeed * drag;
        p.y -= t * t * 0.85 * (0.45 + 0.55 * aSeed);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float life = smoothstep(0.0, 0.04, uBurstElapsed) * smoothstep(5.4, 0.4, uBurstElapsed);
        vAlpha = life * (0.55 + 0.45 * sin(uTime * 8.0 + aSeed * 50.0));
        vColor = mix(vec3(1.0, 0.86, 0.48), vec3(0.84, 0.94, 1.0), smoothstep(0.4, 2.4, t) * aSeed);
        gl_PointSize = clamp((1.2 + aSeed * 1.6) * uPixelRatio * (112.0 / max(2.4, -mv.z)), 1.0, 9.0);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float k = 1.0 - d2 * 4.0;
        gl_FragColor = vec4(vColor, k * k * vAlpha);
      }
    `,
  });
  const debrisPoints = new THREE.Points(debrisGeo, debrisMat);
  debrisPoints.frustumCulled = false;
  scene.add(debrisPoints);

  // ── 6. AMBIENT SNOWFALL ──
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSeed = new Float32Array(SNOW_COUNT * 3);
  for (let i = 0; i < SNOW_COUNT; i++) {
    const i3 = i * 3;
    snowPos[i3] = (Math.random() - 0.5) * 62;
    snowPos[i3 + 1] = -3 + Math.random() * 28;
    snowPos[i3 + 2] = (Math.random() - 0.5) * 54 - 4;
    snowSeed[i3] = Math.random() * Math.PI * 2;
    snowSeed[i3 + 1] = 0.65 + Math.random() * 1.3;
    snowSeed[i3 + 2] = 0.7 + Math.random() * 1.1;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(snowSeed, 3));

  const snowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uWinterMix: { value: 0 },
      uOutroMix: { value: 0 },
      uBass: { value: 0 },
      uWind: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uWinterMix;
      uniform float uOutroMix;
      uniform float uBass;
      uniform float uWind;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float speedMul = (0.9 + uWinterMix * 0.5 + abs(uWind) * 0.35) * (1.0 - uOutroMix * 0.35);
        p.y = mod(position.y - uTime * aSeed.y * speedMul + 3.0, 28.0) - 3.0;
        p.x = mod(position.x + sin(uTime * 0.55 + aSeed.x + p.y * 0.14) * (0.85 + uBass * 0.75) + uWind * (2.6 + aSeed.z * 2.2) + 31.0, 62.0) - 31.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float edge = smoothstep(-3.0, -0.5, p.y) * smoothstep(25.0, 21.0, p.y);
        vAlpha = edge * (0.22 + uWinterMix * 0.46 + min(0.18, abs(uWind) * 0.08));
        gl_PointSize = clamp(aSeed.z * uPixelRatio * (92.0 / max(2.8, -mv.z)), 1.0, 5.0);
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        gl_FragColor = vec4(vec3(0.88, 0.93, 0.99), (1.0 - d2 * 4.0) * vAlpha);
      }
    `,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  scene.add(snowPoints);

  // ── 6B. ANIMATED PURE-PARTICLE STORYBOOK WINTER WORLD (bells, carolers, snowman, village, moon & Santa sleigh) ──
  const winterStory = createWinterStory(renderer.getPixelRatio());
  scene.add(winterStory.root);

  // ── 7. FINALE ORBITING GOLDEN STARDUST HALO (makes the outro truly "nailed it"!) ──
  const haloPos = new Float32Array(OUTRO_HALO_COUNT * 3);
  const haloSeed = new Float32Array(OUTRO_HALO_COUNT * 3);
  for (let i = 0; i < OUTRO_HALO_COUNT; i++) {
    const i3 = i * 3;
    const isCrownArc = i < OUTRO_HALO_COUNT * 0.65;
    if (isCrownArc) {
      const a = (i / (OUTRO_HALO_COUNT * 0.65)) * Math.PI * 2;
      const rx = 11.2 + (Math.random() - 0.5) * 2.2;
      const ry = 4.1 + (Math.random() - 0.5) * 1.4;
      haloPos[i3] = Math.cos(a) * rx;
      haloPos[i3 + 1] = 4.9 + Math.sin(a) * ry;
      haloPos[i3 + 2] = -1.6 + Math.sin(a * 2.0) * 1.1 + (Math.random() - 0.5) * 1.2;
    } else {
      // Gentle rising gold sparks behind "Merry Christmas / by Senpai Ronzai"
      haloPos[i3] = (Math.random() - 0.5) * 24.0;
      haloPos[i3 + 1] = -1.0 + Math.random() * 12.0;
      haloPos[i3 + 2] = -3.8 - Math.random() * 5.0;
    }
    haloSeed[i3] = Math.random() * Math.PI * 2;
    haloSeed[i3 + 1] = isCrownArc ? 1.0 : 0.0;
    haloSeed[i3 + 2] = 0.8 + Math.random() * 1.25;
  }
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(haloPos, 3));
  haloGeo.setAttribute('aSeed', new THREE.BufferAttribute(haloSeed, 3));
  const haloMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOutroMix: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uOutroMix;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        if (aSeed.y > 0.5) {
          float ang = uTime * 0.12 + aSeed.x * 0.08;
          p.x += sin(ang + aSeed.x) * 0.38;
          p.y += cos(uTime * 0.42 + aSeed.x * 1.4) * 0.24;
          p.z += sin(uTime * 0.28 + aSeed.x) * 0.32;
        } else {
          p.y = mod(p.y + uTime * 0.35 + 1.0, 12.0) - 1.0;
          p.x += sin(uTime * 0.55 + aSeed.x) * 0.4;
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = 0.55 + 0.45 * sin(uTime * 2.8 + aSeed.x * 5.0);
        vColor = mix(vec3(1.0, 0.86, 0.46), vec3(0.95, 0.96, 1.0), fract(aSeed.x));
        vAlpha = uOutroMix * tw * (aSeed.y > 0.5 ? 0.36 : 0.26);
        gl_PointSize = clamp(aSeed.z * uPixelRatio * (94.0 / max(3.2, -mv.z)), 1.0, 4.4);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float k = 1.0 - d2 * 4.0;
        gl_FragColor = vec4(vColor, k * k * vAlpha);
      }
    `,
  });
  const outroHaloPoints = new THREE.Points(haloGeo, haloMat);
  outroHaloPoints.frustumCulled = false;
  outroHaloPoints.visible = false;
  scene.add(outroHaloPoints);

  // ── 8. PREMIUM DUAL-LAYER 3D LYRICS (True Apple-Keynote/Insta-Edit depth cross-dissolve — zero tangled streaks!) ──
  const lyricGroup = new THREE.Group();
  lyricGroup.position.set(0, 5.1, 0);
  const computeStaticLyricScale = (aspect: number) => {
    const canonDist = 23.2;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(44.5 * 0.5)) * canonDist;
    const visW = visH * aspect;
    return Math.min(1.0, Math.max(0.32, (visW * 0.86) / LYRIC_WORLD_WIDTH));
  };
  lyricGroup.scale.setScalar(computeStaticLyricScale(width / height));
  scene.add(lyricGroup);

  let lyricTargets: LyricTargetSet[] = buildAllLyricTargets();
  const lyricPhase = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) lyricPhase[i] = Math.random() * Math.PI * 2;

  const createLyricSlot = () => {
    const geo = new THREE.BufferGeometry();
    const posArr = new Float32Array(lyricTargets[0].positions);
    const colArr = new Float32Array(lyricTargets[0].colors);
    const posAttr = new THREE.BufferAttribute(posArr, 3);
    const colAttr = new THREE.BufferAttribute(colArr, 3);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aPhase', new THREE.BufferAttribute(lyricPhase, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      uniforms: {
        uAlpha: { value: 0 },
        uReveal: { value: 1 },
        uShiftY: { value: 0 },
        uShiftZ: { value: 0 },
        uOutroMix: { value: 0 },
        uTime: { value: 0 },
        uBeatPulse: { value: 0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aPhase;

        uniform float uAlpha;
        uniform float uReveal;
        uniform float uShiftY;
        uniform float uShiftZ;
        uniform float uOutroMix;
        uniform float uTime;
        uniform float uBeatPulse;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          p.y += uShiftY + sin(uTime * 1.05 + p.x * 0.16) * (0.028 - uOutroMix * 0.012);
          p.z += uShiftZ;

          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;

          // Feathered left-to-right silk-ink calligraphic wipe — ZERO overlapping word clutter!
          float xNorm = clamp((position.x + 10.0) / 20.0, 0.0, 1.0);
          float wipe = smoothstep(xNorm - 0.24, xNorm + 0.06, uReveal);

          float twinkle = 0.95 + 0.05 * sin(uTime * 2.0 + aPhase * 2.2);
          vColor = aColor * (0.94 + uBeatPulse * 0.08 + uOutroMix * 0.05) * twinkle;
          gl_PointSize = clamp((1.65 + uOutroMix * 0.12) * uPixelRatio * (112.0 / max(3.5, -mv.z)), 1.35, 4.8);
          vAlpha = uAlpha * wipe * twinkle;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 c = gl_PointCoord - vec2(0.5);
          float d2 = dot(c, c);
          if (d2 > 0.25) discard;
          float edge = smoothstep(0.25, 0.04, d2);
          gl_FragColor = vec4(vColor, edge * vAlpha);
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    lyricGroup.add(pts);
    return { geo, mat, pts, posAttr, colAttr };
  };

  // Helper: map every lyric cue to one of 5 cinematic Insta-edit scenes!
  const getSceneIdForCue = (text: string, isFinale: boolean): number => {
    if (isFinale) return 4; // Golden Finale Hearth (full winter wonderland!)
    if (/bell|ding|ring|pound|raising|sound|tone/i.test(text)) return 0; // Bell Tower Courtyard
    if (/sing|carol|song|young|bold/i.test(text)) return 1; // Moonlit Choir Meadow
    if (/christmas|care|merry, merry/i.test(text)) return 2; // Santa's Sky Flight
    if (/home|everywhere|air|tale|hill|send|cheer/i.test(text)) return 3; // Cozy Snow Valley Village
    return 1;
  };

  // Distinct, vivid cinema color grades + snow ground tint + flash hex for each scene
  const SCENE_PALETTES = [
    // 0: Bell Tower Ember — rich bronze-amber horizon & molten gold aurora
    {
      z: new THREE.Color(0.038, 0.018, 0.012),
      h: new THREE.Color(0.22, 0.11, 0.032),
      a: new THREE.Color(0.75, 0.44, 0.12),
      g: new THREE.Color(0.11, 0.068, 0.038),
      flash: '#ffd485',
    },
    // 1: Royal Choir Sapphire — crisp cobalt midnight & bright ice-blue aurora
    {
      z: new THREE.Color(0.008, 0.024, 0.095),
      h: new THREE.Color(0.045, 0.125, 0.27),
      a: new THREE.Color(0.22, 0.52, 0.88),
      g: new THREE.Color(0.045, 0.088, 0.165),
      flash: '#a9d8ff',
    },
    // 2: Northern Lights Emerald — deep velvet pine-indigo with vivid teal-emerald aurora
    {
      z: new THREE.Color(0.008, 0.028, 0.056),
      h: new THREE.Color(0.038, 0.155, 0.155),
      a: new THREE.Color(0.16, 0.72, 0.52),
      g: new THREE.Color(0.038, 0.105, 0.11),
      flash: '#8df5d2',
    },
    // 3: Alpine Twilight Rose — moody plum-indigo with warm rose-champagne glow
    {
      z: new THREE.Color(0.032, 0.014, 0.058),
      h: new THREE.Color(0.18, 0.075, 0.145),
      a: new THREE.Color(0.68, 0.28, 0.44),
      g: new THREE.Color(0.095, 0.055, 0.095),
      flash: '#f5b8cf',
    },
    // 4: Golden Finale Hearth — luminous champagne-navy dusk & radiant gold aurora
    {
      z: new THREE.Color(0.018, 0.022, 0.058),
      h: new THREE.Color(0.16, 0.115, 0.068),
      a: new THREE.Color(0.66, 0.5, 0.22),
      g: new THREE.Color(0.095, 0.082, 0.058),
      flash: '#ffe6a3',
    },
  ];

  // 8 tight, lyric-first cinema setups (z: 15.6-20.4, fov: 35.5-43.5, |x| <= 6.2)
  // so 3D world-space lyrics ALWAYS stay huge, sharp, and effortlessly readable!
  const EDIT_SHOTS = [
    { x: -5.6, y: 2.35, z: 17.6, lx: 0.25, ly: 5.25, lz: -0.4, fov: 38.0, roll: -0.044 }, // 0: Low Hero Tilt Left
    { x: 5.8, y: 6.1, z: 18.8, lx: -0.25, ly: 4.8, lz: -0.4, fov: 40.0, roll: 0.032 },     // 1: Right Parallax Crane
    { x: 1.1, y: 4.75, z: 15.6, lx: 0.0, ly: 5.05, lz: 0.0, fov: 36.0, roll: -0.016 },    // 2: Tight Intimate Dolly-In
    { x: -3.8, y: 6.8, z: 20.4, lx: 0.15, ly: 4.65, lz: -0.9, fov: 43.0, roll: 0.02 },    // 3: Balanced Wide Frame Left
    { x: 6.0, y: 2.6, z: 17.4, lx: -0.28, ly: 5.18, lz: -0.3, fov: 38.5, roll: 0.046 },   // 4: Reverse Low Sweep Right
    { x: -2.2, y: 7.4, z: 19.6, lx: 0.0, ly: 4.72, lz: -0.5, fov: 41.5, roll: -0.024 },   // 5: High Editorial Drift
    { x: -1.4, y: 4.95, z: 17.2, lx: 0.0, ly: 5.0, lz: 0.0, fov: 37.5, roll: 0.008 },     // 6: Serene Eye-Level Left
    { x: 2.4, y: 5.25, z: 19.8, lx: -0.1, ly: 4.9, lz: -0.4, fov: 42.0, roll: -0.01 },    // 7: Calm Symmetrical Pullback
  ];

  type EnergyTier = 'low' | 'mid' | 'refrain' | 'climax' | 'tender';
  interface CueChoreo {
    energy: EnergyTier;
    shot: number;
  }

  // Bespoke song-arc choreography per lyric cue (0..44) — NO mechanical % loop!
  // Low/tender verses breathe quietly & smoothly; climax peaks hit hard with tight whip-cuts.
  const CUE_CHOREO: CueChoreo[] = [
    // First Winter Verse — gentle waking motion after the starburst (23.88 - 28.68)
    { energy: 'low', shot: 6 },     // 0: Gaily they ring
    { energy: 'low', shot: 7 },     // 1: While people sing
    { energy: 'mid', shot: 1 },     // 2: Songs of good cheer
    { energy: 'mid', shot: 0 },     // 3: Christmas is here
    // First Twin Chorus — joyful sweeping swells (28.68 - 33.43)
    { energy: 'climax', shot: 2 },  // 4: Merry, merry, merry, merry Christmas
    { energy: 'climax', shot: 4 },  // 5: Merry, merry, merry, merry Christmas
    // Quiet Interlude — calm tender descent (33.43 - 38.06)
    { energy: 'low', shot: 7 },     // 6: On, on they send
    { energy: 'low', shot: 6 },     // 7: On without end
    { energy: 'mid', shot: 5 },     // 8: Their joyful tone
    { energy: 'low', shot: 3 },     // 9: To every home
    // Second Verse — gradual storytelling climb (38.06 - 47.26)
    { energy: 'mid', shot: 0 },     // 10: Hark! how the bells
    { energy: 'mid', shot: 1 },     // 11: Sweet silver bells
    { energy: 'low', shot: 6 },     // 12: All seem to say
    { energy: 'low', shot: 7 },     // 13: Throw cares away
    { energy: 'mid', shot: 2 },     // 14: Christmas is here
    { energy: 'mid', shot: 3 },     // 15: Bringing good cheer
    { energy: 'mid', shot: 5 },     // 16: To young and old
    { energy: 'mid', shot: 4 },     // 17: Meek and the bold
    // Bell Refrain — rhythmic left-right pendulum! (47.26 - 49.54)
    { energy: 'refrain', shot: 0 }, // 18: Ding, dong, ding, dong
    { energy: 'refrain', shot: 4 }, // 19: That is their song
    // Pre-Climax Rising Tension (49.54 - 56.44)
    { energy: 'mid', shot: 1 },     // 20: With joyful ring
    { energy: 'mid', shot: 6 },     // 21: All caroling
    { energy: 'low', shot: 7 },     // 22: One seems to hear
    { energy: 'mid', shot: 3 },     // 23: Words of good cheer
    { energy: 'mid', shot: 5 },     // 24: From everywhere
    { energy: 'mid', shot: 2 },     // 25: Filling the air
    // GRAND CLIMAX — full brass & choir peak! (56.44 - 61.03)
    { energy: 'climax', shot: 0 },  // 26: Oh, how they pound
    { energy: 'climax', shot: 4 },  // 27: Raising the sound
    { energy: 'climax', shot: 1 },  // 28: O'er hill and dale
    { energy: 'climax', shot: 2 },  // 29: Telling their tale
    // Catch-breath Bridge (61.03 - 65.63)
    { energy: 'mid', shot: 7 },     // 30: Gaily they ring
    { energy: 'mid', shot: 6 },     // 31: While people sing
    { energy: 'mid', shot: 3 },     // 32: Songs of good cheer
    { energy: 'climax', shot: 5 },  // 33: Christmas is here
    // Final Twin Chorus Peak (65.63 - 70.33)
    { energy: 'climax', shot: 4 },  // 34: Merry, merry, merry, merry Christmas
    { energy: 'climax', shot: 0 },  // 35: Merry, merry, merry, merry Christmas
    // Double Choral Resolution — slowing gracefully to peace (70.33 - 79.95)
    { energy: 'mid', shot: 1 },     // 36: On, on they send
    { energy: 'low', shot: 6 },     // 37: On without end
    { energy: 'low', shot: 5 },     // 38: Their joyful tone
    { energy: 'low', shot: 7 },     // 39: To every home
    { energy: 'tender', shot: 3 },  // 40: On, on they send
    { energy: 'tender', shot: 6 },  // 41: On without end
    { energy: 'tender', shot: 7 },  // 42: Their joyful tone
    { energy: 'tender', shot: 2 },  // 43: To every home...
    // Finale Card (79.95 - 90.0)
    { energy: 'tender', shot: 7 },  // 44: Merry Christmas / by Senpai Ronzai
  ];

  const lyricSlots = [createLyricSlot(), createLyricSlot()];
  let activeSlot = 0;
  let prevSlot = 1;
  let activeLyricIdx = -1;
  let activeSceneId = 0;
  let activeShotIdx = 6;
  let activeEnergy: EnergyTier = 'low';
  let cueChangedAt = -10;
  let sceneChangedAt = -10;
  let flashCb: ((intensity: number, colorHex: string, barFactor: number) => void) | null = null;
  let editFlash = 0;
  let editFlashColor = '#ffd485';
  let snowWind = 0;
  let snowWindTarget = 0;

  const setSlotData = (slotIdx: number, cueIdx: number) => {
    const slot = lyricSlots[slotIdx];
    (slot.posAttr.array as Float32Array).set(lyricTargets[cueIdx].positions);
    (slot.colAttr.array as Float32Array).set(lyricTargets[cueIdx].colors);
    slot.posAttr.needsUpdate = true;
    slot.colAttr.needsUpdate = true;
  };

  const triggerLyricCue = (idx: number, songTime: number, instant = false) => {
    if (idx < 0 || idx >= lyricTargets.length || idx === activeLyricIdx) return;
    const cue = LYRIC_CUES[idx];
    const nextScene = getSceneIdForCue(cue.text, Boolean(cue.subtext));
    const choreo = CUE_CHOREO[Math.min(idx, CUE_CHOREO.length - 1)];

    if (instant) {
      activeSlot = 0;
      prevSlot = 1;
      setSlotData(activeSlot, idx);
      lyricSlots[prevSlot].pts.visible = false;
      lyricSlots[prevSlot].mat.uniforms.uAlpha.value = 0;
      cueChangedAt = songTime - 10;
      activeSceneId = nextScene;
      activeShotIdx = choreo.shot;
      activeEnergy = choreo.energy;
      sceneChangedAt = songTime - 10;
    } else {
      prevSlot = activeSlot;
      activeSlot = 1 - activeSlot;
      setSlotData(activeSlot, idx);
      cueChangedAt = songTime;
      sceneChangedAt = songTime;

      activeShotIdx = choreo.shot;
      activeEnergy = choreo.energy;

      // Energy-scaled snow wind whip (gentle hush in low/tender, strong gust on climax!)
      const nextShot = EDIT_SHOTS[activeShotIdx];
      const windMag =
        choreo.energy === 'climax'
          ? 2.25
          : choreo.energy === 'refrain'
            ? 1.55
            : choreo.energy === 'mid'
              ? 0.72
              : choreo.energy === 'low'
                ? 0.22
                : 0.05;
      snowWindTarget = Math.sign(nextShot.x || 1) * windMag;

      const paletteChanged = nextScene !== activeSceneId;
      activeSceneId = nextScene;

      // Energy-tiered flash — low/tender passages breathe quietly while climax peaks slam!
      const pal = SCENE_PALETTES[activeSceneId];
      editFlashColor =
        cue.palette === 'ice'
          ? '#a9d8ff'
          : cue.palette === 'roseGold'
            ? '#f5b8cf'
            : pal.flash;
      const flashAmt = cue.subtext
        ? 0.28
        : choreo.energy === 'climax'
          ? 0.3
          : choreo.energy === 'refrain'
            ? 0.22
            : choreo.energy === 'mid'
              ? paletteChanged
                ? 0.15
                : 0.11
              : choreo.energy === 'low'
                ? 0.055
                : 0.0;
      editFlash = Math.max(editFlash, flashAmt);
    }
    activeLyricIdx = idx;
  };

  const refreshLyrics = () => {
    lyricTargets = buildAllLyricTargets();
    if (activeLyricIdx >= 0) {
      const saved = activeLyricIdx;
      activeLyricIdx = -1;
      triggerLyricCue(saved, 0, true);
    }
  };

  const onContextLost = (e: Event) => e.preventDefault();
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

  let frameId = 0;
  let isTimeout = false;
  let disposed = false;

  const scheduleNextFrame = (cb: () => void) => {
    if (disposed) return;
    if (!isSoftwareGl) {
      isTimeout = false;
      frameId = requestAnimationFrame(cb);
      return;
    }
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = typeof gl.fenceSync === 'function' ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      isTimeout = true;
      frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (disposed) {
        gl.deleteSync(sync);
        return;
      }
      if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
        isTimeout = true;
        frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        isTimeout = true;
        frameId = window.setTimeout(cb, 80);
      }
    };
    isTimeout = true;
    frameId = window.setTimeout(poll, 5);
  };

  const cancelScheduledFrame = () => {
    if (isTimeout) window.clearTimeout(frameId);
    else cancelAnimationFrame(frameId);
  };

  const update = (songTime: number, dt: number, analysis: AudioAnalysis, elapsed: number) => {
    if (disposed) return;
    const safeDt = Math.min(0.08, Math.max(0.001, dt));

    const gatherProgress = smoothstep(0.0, 3.5, songTime);
    const burstElapsed = songTime >= PHASE_STARBURST_TIME ? songTime - PHASE_STARBURST_TIME : 0;
    const winterMix = smoothstep(PHASE_WINTER_START, PHASE_LYRICS_START + 0.75, songTime);
    const outroMix = smoothstep(PHASE_OUTRO_SWELL, PHASE_OUTRO_START + 2.4, songTime);
    const climaxLock =
      smoothstep(PHASE_STAR_LOCK_START, PHASE_STARBURST_TIME, songTime) *
      (1 - smoothstep(PHASE_STARBURST_TIME, PHASE_STARBURST_TIME + 0.4, songTime));
    const burstFlash =
      songTime >= PHASE_STARBURST_TIME
        ? Math.exp(-Math.pow((songTime - (PHASE_STARBURST_TIME + 0.05)) / 0.42, 2))
        : 0;

    if (scene.fog instanceof THREE.FogExp2 && scene.background instanceof THREE.Color) {
      scene.fog.color.setRGB(
        0.006 + winterMix * 0.012 + outroMix * 0.006,
        0.009 + winterMix * 0.02 + outroMix * 0.005,
        0.016 + winterMix * 0.038 + outroMix * 0.004
      );
      scene.background.copy(scene.fog.color);
    }

    skyMat.uniforms.uWinterMix.value = winterMix;
    skyMat.uniforms.uOutroMix.value = outroMix;
    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uBurstFlash.value = burstFlash;

    groundMat.uniforms.uWinterMix.value = winterMix * 0.65;
    groundMat.uniforms.uOutroMix.value = outroMix;
    groundMat.uniforms.uTime.value = elapsed;
    groundMat.uniforms.uBeatPulse.value = analysis.beatPulse;

    // Keep tree solid opaque depthWrite during tree act (ZERO 360° sorting glitch!), hide completely behind lyrics!
    const showTreeLayers = winterMix < 0.99;
    needleLayer.pts.visible = showTreeLayers;
    ornamentLayer.pts.visible = showTreeLayers;
    const wantDepthWrite = winterMix < 0.04;
    if (needleLayer.mat.depthWrite !== wantDepthWrite) {
      needleLayer.mat.depthWrite = wantDepthWrite;
      needleLayer.mat.transparent = !wantDepthWrite;
      needleLayer.mat.needsUpdate = true;
    }

    if (showTreeLayers) {
      [needleLayer, ornamentLayer].forEach((layer) => {
        const u = layer.mat.uniforms;
        u.uTime.value = elapsed;
        u.uGather.value = gatherProgress;
        u.uBurstElapsed.value = burstElapsed;
        u.uWinterMix.value = winterMix;
        u.uOutroMix.value = outroMix;
        u.uBass.value = analysis.bass;
        u.uMid.value = analysis.mid;
        u.uTreble.value = analysis.treble;
        u.uBeatPulse.value = analysis.beatPulse;
        u.uPeak.value = analysis.waveformPeak;
        u.uClimax.value = climaxLock;
      });
    }

    const starAppear = smoothstep(2.4, 4.4, songTime);
    starMat.uniforms.uTime.value = elapsed;
    starMat.uniforms.uAppear.value = starAppear;
    starMat.uniforms.uBurstElapsed.value = songTime >= PHASE_STARBURST_TIME ? burstElapsed : 0;
    starMat.uniforms.uClimax.value = climaxLock;
    starMat.uniforms.uBeatPulse.value = analysis.beatPulse;

    const starAlive = 1 - smoothstep(PHASE_STARBURST_TIME, PHASE_STARBURST_TIME + 0.14, songTime);
    starFlare.visible = starAppear * starAlive > 0.01;
    if (starFlare.visible) {
      starFlare.scale.setScalar(1.95 + analysis.beatPulse * 0.4 + climaxLock * 1.45);
      flareMat.opacity = Math.min(0.36, starAppear * (0.14 + climaxLock * 0.18));
    }

    debrisMat.uniforms.uBurstElapsed.value = songTime >= PHASE_STARBURST_TIME ? burstElapsed : -1;
    debrisMat.uniforms.uTime.value = elapsed;

    snowMat.uniforms.uTime.value = elapsed;
    snowMat.uniforms.uWinterMix.value = winterMix * 0.65;
    snowMat.uniforms.uOutroMix.value = outroMix;
    snowMat.uniforms.uBass.value = analysis.bass;

    outroHaloPoints.visible = outroMix > 0.01;
    if (outroHaloPoints.visible) {
      haloMat.uniforms.uTime.value = elapsed;
      haloMat.uniforms.uOutroMix.value = outroMix;
      outroHaloPoints.scale.setScalar(0.55 + 0.45 * computeStaticLyricScale(camera.aspect));
    }

    if (songTime >= PHASE_STARBURST_TIME && burstElapsed < 2.0) {
      shockRing.visible = true;
      const p = burstElapsed / 2.0;
      shockRing.scale.setScalar(0.5 + Math.pow(p, 0.55) * 28.0);
      shockRing.lookAt(camera.position);
      shockMat.uniforms.uOpacity.value = (1 - p) * (1 - p) * 0.44;
    } else {
      shockRing.visible = false;
    }

    const lyricVis = smoothstep(PHASE_LYRICS_START - 0.22, PHASE_LYRICS_START + 0.18, songTime);
    lyricGroup.visible = lyricVis > 0.01;

    // Pure cohesive sanctuary during tree act (ZERO weather/sky/wind changes before the starburst!)
    const targetPal = SCENE_PALETTES[activeSceneId];
    const recentCutAge =
      songTime < PHASE_LYRICS_START ? 99 : Math.max(0, songTime - sceneChangedAt);
    if (songTime >= PHASE_WINTER_START - 0.1) {
      const palSpeed =
        activeEnergy === 'climax'
          ? recentCutAge < 0.45
            ? 7.2
            : 3.4
          : activeEnergy === 'mid' || activeEnergy === 'refrain'
            ? 3.8
            : 1.5;
      const palLerp = Math.min(1, safeDt * palSpeed);
      skyMat.uniforms.uZenithCol.value.lerp(targetPal.z, palLerp);
      skyMat.uniforms.uHorizonCol.value.lerp(targetPal.h, palLerp);
      skyMat.uniforms.uAuroraCol.value.lerp(targetPal.a, palLerp);
      groundMat.uniforms.uTintCol.value.lerp(targetPal.g, palLerp);
    } else {
      // Gently reset to midnight sapphire base when seeking back into tree act
      skyMat.uniforms.uZenithCol.value.lerp(SCENE_PALETTES[1].z, Math.min(1, safeDt * 3.0));
      skyMat.uniforms.uHorizonCol.value.lerp(SCENE_PALETTES[1].h, Math.min(1, safeDt * 3.0));
      skyMat.uniforms.uAuroraCol.value.lerp(SCENE_PALETTES[1].a, Math.min(1, safeDt * 3.0));
      snowWindTarget = 0;
    }

    // Directional snow wind whip decaying smoothly after each cut
    snowWind = THREE.MathUtils.damp(snowWind, snowWindTarget, 5.2, safeDt);
    snowWindTarget = THREE.MathUtils.damp(snowWindTarget, 0, 2.2, safeDt);
    snowMat.uniforms.uWind.value = snowWind;

    let currentLyricText = '';
    if (songTime >= PHASE_LYRICS_START - 0.12) {
      let cueIdx = 0;
      for (let i = 0; i < LYRIC_CUES.length; i++) {
        if (songTime >= LYRIC_CUES[i].start) cueIdx = i;
      }
      const cue = LYRIC_CUES[cueIdx];
      currentLyricText = cue.text;
      if (cueIdx !== activeLyricIdx) {
        triggerLyricCue(cueIdx, songTime, activeLyricIdx < 0 && Math.abs(songTime - cue.start) > 1.0);
      }

      const transAge = Math.max(0, songTime - cueChangedAt);
      const isFinaleCue = Boolean(cue.subtext);

      // Outgoing line dissolves crisply first with cosine falloff (ZERO muddy pile-up!)
      const outDur = isFinaleCue ? 0.52 : activeEnergy === 'tender' ? 0.34 : 0.2;
      const pOut = Math.min(1, transAge / outDur);
      const outAlpha = lyricVis * Math.pow(Math.cos(pOut * Math.PI * 0.5), 2);
      const sOut = lyricSlots[prevSlot];
      sOut.pts.visible = outAlpha > 0.008;
      if (sOut.pts.visible) {
        sOut.mat.uniforms.uAlpha.value = outAlpha;
        sOut.mat.uniforms.uReveal.value = 1.25;
        sOut.mat.uniforms.uShiftY.value = pOut * 0.2;
        sOut.mat.uniforms.uShiftZ.value = -pOut * 0.4;
        sOut.mat.uniforms.uOutroMix.value = outroMix;
        sOut.mat.uniforms.uTime.value = elapsed;
        sOut.mat.uniforms.uBeatPulse.value = analysis.beatPulse;
      }

      // Incoming line glides in smoothly with feathered silk wipe + gentle 3D depth arrival!
      const inDelay = isFinaleCue ? 0.16 : 0.055;
      const inDur = isFinaleCue ? 1.25 : activeEnergy === 'tender' ? 0.55 : 0.36;
      const pIn = Math.max(0, Math.min(1, (transAge - inDelay) / inDur));
      const easeIn = pIn * pIn * (3 - 2 * pIn);
      const sIn = lyricSlots[activeSlot];
      sIn.pts.visible = pIn > 0.001;
      if (sIn.pts.visible) {
        sIn.mat.uniforms.uAlpha.value = lyricVis * easeIn;
        sIn.mat.uniforms.uReveal.value = -0.18 + easeIn * 1.48;
        sIn.mat.uniforms.uShiftY.value = (1 - easeIn) * -0.14;
        sIn.mat.uniforms.uShiftZ.value = (1 - easeIn) * (activeEnergy === 'climax' ? 0.85 : 0.42);
        sIn.mat.uniforms.uOutroMix.value = outroMix;
        sIn.mat.uniforms.uTime.value = elapsed;
        sIn.mat.uniforms.uBeatPulse.value = analysis.beatPulse;
      }
    } else {
      activeLyricIdx = -1;
      lyricSlots.forEach((s) => {
        s.pts.visible = false;
        s.mat.uniforms.uAlpha.value = 0;
      });
    }

    // Energy-aware flash decay + dynamic cinema letterbox bar breathing
    editFlash = Math.max(0, editFlash - safeDt * 1.55);
    const energyBar =
      songTime < PHASE_STARBURST_TIME
        ? 0.42 + climaxLock * 0.42
        : songTime >= PHASE_OUTRO_START
          ? 0.36
          : activeEnergy === 'climax'
            ? 0.96
            : activeEnergy === 'refrain'
              ? 0.78
              : activeEnergy === 'mid'
                ? 0.58
                : activeEnergy === 'low'
                  ? 0.38
                  : 0.28;
    const barBase = songTime < 0.25 ? 0 : energyBar;
    const barPunch =
      (activeEnergy === 'climax' ? Math.exp(-recentCutAge * 6.0) * 0.14 : 0) + burstFlash * 0.28;
    flashCb?.(
      Math.min(0.38, editFlash + burstFlash * 0.34),
      burstFlash > 0.2 ? '#fff0c4' : editFlashColor,
      Math.min(1, barBase + barPunch)
    );

    // Drive animated storybook winter characters & activities across all 5 lyric scenes!
    winterStory.update(
      songTime,
      elapsed,
      winterMix,
      outroMix,
      analysis.beatPulse,
      currentLyricText,
      activeSceneId
    );

    if (bloomPass) {
      bloomPass.strength = 0.08 + climaxLock * 0.11 + burstFlash * 0.16 + editFlash * 0.08 + outroMix * 0.02;
    }

    // ── ENERGY-TIERED 70mm CAMERA CHOREOGRAPHY (never loops, never pushes lyrics far!) ──
    if (!manualCamera) {
      let targetFov = 46;
      let roll = 0;
      let dampK = 2.6;
      let fovDampK = 4.6;

      if (songTime < PHASE_STARBURST_TIME) {
        // Pure, uninterrupted regal clockwise crane orbit — builds suspense for the starburst!
        const u = Math.max(0, Math.min(1, songTime / PHASE_STARBURST_TIME));
        TREE_CAMERA_CURVE.getPointAt(u, _camPos);
        TREE_LOOK_CURVE.getPointAt(u, _camLook);
        if (camera.aspect < 0.95) {
          const portraitMul = Math.min(1.55, 0.95 / Math.max(0.45, camera.aspect));
          _camPos.x *= portraitMul;
          _camPos.z *= portraitMul;
        }
        // Subtle poise, breathing smoothly on the bass heartbeat without weather changes
        roll = Math.sin(u * Math.PI * 2.0) * 0.015 * (1 - climaxLock);
        const closePass1 = Math.exp(-Math.pow((u - 0.25) / 0.11, 2));
        const closePass2 = Math.exp(-Math.pow((u - 0.76) / 0.11, 2));
        targetFov =
          46 -
          (closePass1 + closePass2) * 3.4 -
          smoothstep(0.8, 1.0, u) * 8.6 -
          analysis.beatPulse * (0.6 + climaxLock * 1.1);
        dampK = 3.2;
        fovDampK = 5.4;
      } else if (songTime < PHASE_LYRICS_START + 0.35) {
        const outP = smoothstep(PHASE_STARBURST_TIME, PHASE_LYRICS_START + 0.35, songTime);
        const shake = Math.exp(-burstElapsed * 5.8) * 0.32;
        _camPos.set(
          Math.sin(outP * 0.45) * 1.8 + Math.sin(elapsed * 44) * shake,
          THREE.MathUtils.lerp(12.05, 4.95, outP) + Math.cos(elapsed * 41) * shake,
          THREE.MathUtils.lerp(4.45, 19.6, outP)
        );
        _camLook.set(0, THREE.MathUtils.lerp(STAR_POSITION_Y, 4.92, outP), -0.3 * outP);
        targetFov = 42 + burstFlash * 10.0;
        roll = Math.sin(elapsed * 32) * shake * 0.07;
        dampK = 4.2;
        fovDampK = 9.0;
      } else if (songTime < PHASE_OUTRO_START) {
        const wt = songTime - PHASE_LYRICS_START;
        const cutAge = Math.max(0, songTime - sceneChangedAt);
        const shot = EDIT_SHOTS[activeShotIdx];

        const aspectScale = camera.aspect < 0.95 ? Math.min(1.48, 0.95 / Math.max(0.45, camera.aspect)) : 1.0;
        const xSpread = camera.aspect < 0.95 ? 0.5 : 1.0;
        const driftSign = activeShotIdx % 2 === 0 ? 1 : -1;

        // Distinct motion weight per musical energy tier!
        if (activeEnergy === 'climax') {
          const cutImpulse = Math.exp(-cutAge * 5.6);
          const recoil = Math.exp(-cutAge * 8.2) * 0.28;
          _camPos.set(
            shot.x * xSpread + Math.sin(wt * 0.5) * 0.7 + driftSign * cutImpulse * -2.0,
            shot.y + Math.sin(wt * 0.45) * 0.22 + Math.sin(elapsed * 42) * recoil,
            Math.max(14.6, shot.z * aspectScale - cutImpulse * 2.2)
          );
          _camLook.set(shot.lx, shot.ly + Math.cos(elapsed * 38) * recoil * 0.28, shot.lz);
          targetFov = shot.fov + cutImpulse * 9.8 - analysis.beatPulse * 2.0;
          roll = shot.roll + driftSign * cutImpulse * 0.036;
          dampK = cutAge < 0.26 ? 10.5 : 3.2;
          fovDampK = cutAge < 0.24 ? 11.5 : 4.5;
        } else if (activeEnergy === 'refrain') {
          // Crisp bell-pendulum swing left <-> right on "Ding, dong, ding, dong"
          const cutImpulse = Math.exp(-cutAge * 6.0);
          _camPos.set(
            shot.x * xSpread + driftSign * cutImpulse * -1.4,
            shot.y + Math.sin(wt * 0.6) * 0.16,
            shot.z * aspectScale - cutImpulse * 1.15
          );
          _camLook.set(shot.lx, shot.ly, shot.lz);
          targetFov = shot.fov + cutImpulse * 6.2 - analysis.beatPulse * 1.5;
          roll = shot.roll * 0.85;
          dampK = cutAge < 0.28 ? 8.2 : 3.4;
          fovDampK = 8.0;
        } else if (activeEnergy === 'mid') {
          const cutImpulse = Math.exp(-cutAge * 4.5);
          _camPos.set(
            shot.x * xSpread * 0.88 + Math.sin(wt * 0.34) * 0.55,
            shot.y + Math.sin(wt * 0.28) * 0.18,
            shot.z * aspectScale - cutImpulse * 0.85
          );
          _camLook.set(shot.lx, shot.ly, shot.lz);
          targetFov = shot.fov + cutImpulse * 4.2 - analysis.beatPulse * 0.9;
          roll = shot.roll * 0.55;
          dampK = cutAge < 0.35 ? 4.8 : 2.3;
          fovDampK = 5.2;
        } else if (activeEnergy === 'low') {
          // Serene, slow, intimate breathing glide — ZERO jitter or harsh punch!
          _camPos.set(
            shot.x * xSpread * 0.68 + Math.sin(wt * 0.22) * 0.38,
            shot.y + Math.cos(wt * 0.2) * 0.14,
            shot.z * aspectScale
          );
          _camLook.set(shot.lx * 0.6, shot.ly, shot.lz);
          targetFov = shot.fov + Math.sin(wt * 0.4) * 0.6;
          roll = shot.roll * 0.25;
          dampK = 1.9;
          fovDampK = 2.6;
        } else {
          // 'tender' — slowing, peaceful resolution leading smoothly into Merry Christmas
          _camPos.set(
            shot.x * xSpread * 0.35 + Math.sin(wt * 0.16) * 0.22,
            THREE.MathUtils.lerp(shot.y, 5.0, 0.5),
            shot.z * aspectScale
          );
          _camLook.set(0, 4.95, -0.3);
          targetFov = 40.5;
          roll = 0;
          dampK = 1.45;
          fovDampK = 2.0;
        }
      } else {
        // Scene 4: Golden Finale Hearth — warm, close, monumental centered hold
        const ot = smoothstep(PHASE_OUTRO_START, TOTAL_DURATION, songTime);
        const aspectScale = camera.aspect < 0.95 ? Math.min(1.42, 0.95 / Math.max(0.45, camera.aspect)) : 1.0;
        _camPos.set(
          Math.sin(ot * 0.4) * 0.3,
          THREE.MathUtils.lerp(4.85, 5.1, ot),
          THREE.MathUtils.lerp(19.8, 21.8, ot) * aspectScale
        );
        _camLook.set(0, 4.92, -0.4);
        targetFov = THREE.MathUtils.lerp(40.5, 42.5, ot);
        dampK = 1.8;
        fovDampK = 2.5;
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPos.x, dampK, safeDt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPos.y, dampK, safeDt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPos.z, dampK, safeDt);
      _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camLook.x, dampK + 1.5, safeDt);
      _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camLook.y, dampK + 1.5, safeDt);
      _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camLook.z, dampK + 1.5, safeDt);

      controls.target.copy(_currentLook);
      camera.lookAt(_currentLook);
      if (Math.abs(roll) > 0.0005) {
        camera.rotateZ(roll);
      }

      if (Math.abs(camera.fov - targetFov) > 0.04) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, fovDampK, safeDt);
        camera.updateProjectionMatrix();
      }
    } else {
      controls.update();
    }

    if (composer && !isSoftwareGl) composer.render();
    else renderer.render(scene, camera);
  };

  const resize = (w: number, h: number) => {
    const rw = Math.max(1, w);
    const rh = Math.max(1, h);
    camera.aspect = rw / rh;
    camera.updateProjectionMatrix();
    renderer.setSize(rw, rh);
    const pr = renderer.getPixelRatio();
    needleLayer.mat.uniforms.uPixelRatio.value = pr;
    ornamentLayer.mat.uniforms.uPixelRatio.value = pr;
    starMat.uniforms.uPixelRatio.value = pr;
    debrisMat.uniforms.uPixelRatio.value = pr;
    snowMat.uniforms.uPixelRatio.value = pr;
    winterStory.setPixelRatio(pr);
    haloMat.uniforms.uPixelRatio.value = pr;
    lyricSlots.forEach((s) => {
      s.mat.uniforms.uPixelRatio.value = pr;
    });
    lyricGroup.scale.setScalar(computeStaticLyricScale(camera.aspect));
    if (composer) composer.setSize(rw, rh);
    if (bloomPass) bloomPass.resolution.set(Math.floor(rw * 0.5), Math.floor(rh * 0.5));
  };

  const resetCameraChoreography = () => {
    manualCamera = false;
    manualCb?.(false);
  };

  const dispose = () => {
    disposed = true;
    cancelScheduledFrame();
    controls.removeEventListener('start', onControlsStart);
    controls.dispose();
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
    flareTex.dispose();
    skyGeo.dispose();
    skyMat.dispose();
    groundGeo.dispose();
    groundMat.dispose();
    needleLayer.geo.dispose();
    needleLayer.mat.dispose();
    ornamentLayer.geo.dispose();
    ornamentLayer.mat.dispose();
    starGeo.dispose();
    starMat.dispose();
    flareMat.dispose();
    shockGeo.dispose();
    shockMat.dispose();
    debrisGeo.dispose();
    debrisMat.dispose();
    snowGeo.dispose();
    snowMat.dispose();
    winterStory.dispose();
    haloGeo.dispose();
    haloMat.dispose();
    lyricSlots.forEach((s) => {
      s.geo.dispose();
      s.mat.dispose();
    });
    if (composer) composer.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    update,
    resize,
    resetCameraChoreography,
    refreshLyrics,
    isUsingManualCamera: () => manualCamera,
    setManualCameraCallback: (cb) => {
      manualCb = cb;
    },
    setFlashCallback: (cb) => {
      flashCb = cb;
    },
    scheduleNextFrame,
    cancelScheduledFrame,
    dispose,
  };
}
