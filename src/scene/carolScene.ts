import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AudioAnalysis } from '../audio/carolAudio';
import {
  buildAllLyricTargets,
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

  // ── 1. SKY DOME WITH LUMINOUS FINALE AURORA ──
  const skyGeo = new THREE.SphereGeometry(100, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uWinterMix: { value: 0 },
      uOutroMix: { value: 0 },
      uTime: { value: 0 },
      uBurstFlash: { value: 0 },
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
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 openCol = vec3(0.004, 0.005, 0.01);
        vec3 zenith = vec3(0.01, 0.02, 0.046);
        vec3 horizon = vec3(0.046, 0.084, 0.148);
        vec3 winterSky = mix(horizon, zenith, smoothstep(0.45, 0.9, h));

        // Gentle sweeping winter aurora ribbon, blooming subtly warmer & gold-trimmed during the finale!
        float band = sin(vDir.x * 4.2 + uTime * 0.18 + sin(vDir.z * 2.6)) * 0.5 + 0.5;
        float ribbon = smoothstep(0.54, 0.72, h) * smoothstep(0.92, 0.7, h) * smoothstep(0.12, -0.35, vDir.z);
        vec3 auroraBase = mix(vec3(0.09, 0.24, 0.36), vec3(0.18, 0.34, 0.44), band);
        vec3 auroraGold = mix(vec3(0.18, 0.34, 0.46), vec3(0.48, 0.36, 0.18), band);
        winterSky += mix(auroraBase, auroraGold, uOutroMix * 0.58) * band * ribbon * (0.34 + uOutroMix * 0.28);

        // Warm golden horizon glow beneath "Merry Christmas"
        float warmHorizon = smoothstep(0.68, 0.46, h) * smoothstep(0.28, 0.5, h) * uOutroMix;
        winterSky += vec3(0.18, 0.12, 0.05) * warmHorizon * 0.42;

        vec3 col = mix(openCol, winterSky, uWinterMix);
        col += vec3(0.28, 0.21, 0.11) * uBurstFlash * smoothstep(0.2, 0.85, h);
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
      varying vec3 vWorldPos;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      void main() {
        float dist = length(vWorldPos.xz);
        float fade = smoothstep(54.0, 8.0, dist);
        vec3 base = mix(vec3(0.048, 0.078, 0.13), vec3(0.068, 0.095, 0.155), uOutroMix * 0.5);
        vec2 cell = floor(vWorldPos.xz * 2.4);
        float rnd = hash(cell);
        float glint = step(0.984, rnd) * (0.4 + 0.6 * sin(uTime * 3.0 + rnd * 85.0)) * (0.7 + uBeatPulse * 0.5 + uOutroMix * 0.45);
        vec3 glintCol = mix(vec3(0.75, 0.88, 1.0), vec3(1.0, 0.9, 0.66), uOutroMix * 0.55);
        vec3 col = base + glintCol * glint * 0.48;
        gl_FragColor = vec4(col, fade * uWinterMix * 0.72);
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
      transparent: true,
      depthWrite: false,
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
              vec3 origin = vec3(0.0, 12.25, 0.0);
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

          float shimmerWave = 1.0 + 0.2 * sin(hNorm * 10.0 - uTime * 2.8) * (1.0 - uWinterMix);
          float garlandChase = 1.0;
          if (uIsAdditive > 0.5 && aKind > 0.5 && aKind < 1.5) {
            float gPulse = max(0.0, sin(hNorm * 18.0 - uTime * 4.8 + aPhase * 0.5));
            float gp2 = gPulse * gPulse;
            garlandChase = 1.0 + 0.26 * (gp2 * gp2);
          }

          if (uBurstElapsed > 0.01 && uBurstElapsed < 1.5) {
            float dtB = (uBurstElapsed - 0.08) * 2.5;
            float flash = exp(-(dtB * dtB));
            col = mix(col, vec3(1.0, 0.9, 0.68), flash * (0.3 + 0.26 * uIsAdditive));
          }

          float twinkle = 0.87 + 0.13 * sin(uTime * (2.4 + fracP * 2.8) + aPhase * 3.0);
          float energyMod = uIsAdditive > 0.5
            ? (0.68 + uBeatPulse * 0.2 + uTreble * 0.16 + uMid * 0.1 + uClimax * 0.24 + uOutroMix * 0.14) * garlandChase
            : (0.86 + uBeatPulse * 0.08 + uClimax * 0.12) * shimmerWave;
          float winterFade = uIsAdditive > 0.5 ? mix(1.0, 0.48 + uOutroMix * 0.16, uWinterMix) : mix(1.0, 0.82, uWinterMix);

          vColor = col * energyMod * twinkle * winterFade;
          vAlpha = uBaseAlpha * (0.42 + 0.58 * ease) * twinkle;

          float sz = aSize * uSizeScale * (1.0 + uIsAdditive * uBeatPulse * 0.12);
          gl_PointSize = clamp(sz * uPixelRatio * (108.0 / max(3.0, -mv.z)), 1.0, uMaxPointPx);
        }
      `,
      fragmentShader: `
        uniform float uIsAdditive;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d2 = dot(c, c);
          if (d2 > 0.25) discard;
          if (uIsAdditive > 0.5) {
            float k = 1.0 - d2 * 4.0;
            float k2 = k * k;
            gl_FragColor = vec4(vColor, (k2 * k * 0.82 + k2 * 0.14) * vAlpha);
          } else {
            // Fast crisp spruce needle dot — zero exp/pow overhead on 178k points!
            float edge = (1.0 - d2 * 3.85);
            gl_FragColor = vec4(vColor, clamp(edge, 0.0, 1.0) * vAlpha);
          }
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return { geo, mat, pts };
  };

  // Layer 1: 178,000 razor-crisp velvety spruce needles + bark trunk + snow-frost halo
  const needleData = buildNeedleLayerData();
  const needleLayer = buildLayerPoints(needleData, false, 0.72, 0.88, 4.1);

  // Layer 2: 34,000 refined gold garlands + 148 jewel-particle baubles + helices + embers
  const ornamentData = buildOrnamentLayerData();
  const ornamentLayer = buildLayerPoints(ornamentData, true, 0.68, 0.52, 5.0);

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
        vec3 origin = vec3(0.0, 12.25, 0.0);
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
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uWinterMix;
      uniform float uOutroMix;
      uniform float uBass;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float speedMul = (0.85 + uWinterMix * 0.45) * (1.0 - uOutroMix * 0.35);
        p.y = mod(position.y - uTime * aSeed.y * speedMul + 3.0, 28.0) - 3.0;
        p.x += sin(uTime * 0.5 + aSeed.x + p.y * 0.14) * (0.75 + uBass * 0.55);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float edge = smoothstep(-3.0, -0.5, p.y) * smoothstep(25.0, 21.0, p.y);
        vAlpha = edge * (0.2 + uWinterMix * 0.45);
        gl_PointSize = clamp(aSeed.z * uPixelRatio * (92.0 / max(2.8, -mv.z)), 1.0, 4.8);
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

  // ── 8. RAZOR-CRISP EAR-VERIFIED & ONSET-SNAPPED FLOATING SERIF LYRICS ──
  let lyricTargets: LyricTargetSet[] = buildAllLyricTargets();
  const initialFromPos = new Float32Array(lyricTargets[0].positions);
  const initialFromCol = new Float32Array(lyricTargets[0].colors);
  const initialToPos = new Float32Array(lyricTargets[0].positions);
  const initialToCol = new Float32Array(lyricTargets[0].colors);
  const lyricPhase = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) lyricPhase[i] = Math.random() * Math.PI * 2;

  const lyricGeo = new THREE.BufferGeometry();
  const fromPosAttr = new THREE.BufferAttribute(initialFromPos, 3);
  const toPosAttr = new THREE.BufferAttribute(initialToPos, 3);
  const fromColAttr = new THREE.BufferAttribute(initialFromCol, 3);
  const toColAttr = new THREE.BufferAttribute(initialToCol, 3);

  lyricGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(initialToPos), 3));
  lyricGeo.setAttribute('aFromPos', fromPosAttr);
  lyricGeo.setAttribute('aToPos', toPosAttr);
  lyricGeo.setAttribute('aFromCol', fromColAttr);
  lyricGeo.setAttribute('aToCol', toColAttr);
  lyricGeo.setAttribute('aPhase', new THREE.BufferAttribute(lyricPhase, 1));

  const lyricMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uMorph: { value: 0 },
      uVisibility: { value: 0 },
      uOutroMix: { value: 0 },
      uTime: { value: 0 },
      uBeatPulse: { value: 0 },
      uTreble: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
    },
    vertexShader: `
      attribute vec3 aFromPos;
      attribute vec3 aToPos;
      attribute vec3 aFromCol;
      attribute vec3 aToCol;
      attribute float aPhase;

      uniform float uMorph;
      uniform float uVisibility;
      uniform float uOutroMix;
      uniform float uTime;
      uniform float uBeatPulse;
      uniform float uTreble;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float sweep = clamp(aToPos.x / 22.4 + 0.5, 0.0, 1.0);
        float m = smoothstep(sweep * 0.14, sweep * 0.14 + 0.62, uMorph);
        float ease = m * m * (3.0 - 2.0 * m);

        vec3 p = mix(aFromPos, aToPos, ease);
        float midArc = sin(ease * 3.14159);
        p.x += sin(aPhase * 3.0 + uTime * 1.6) * midArc * 0.65;
        p.y += cos(aPhase * 2.2 + uTime * 1.3) * midArc * 0.48;
        p.z += sin(aPhase * 1.6 + p.x * 0.35) * midArc * 0.95;

        p.y += sin(uTime * 1.15 + p.x * 0.2) * (0.055 - uOutroMix * 0.02);
        float beatScale = 1.0 + uBeatPulse * 0.022 * (1.0 - midArc);
        p.x *= beatScale;
        p.y = 4.9 + (p.y - 4.9) * beatScale;

        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;

        float twinkle = 0.9 + 0.1 * sin(uTime * 3.0 + aPhase * 3.0);
        vec3 col = mix(aFromCol, aToCol, ease);
        vColor = col * (0.62 + uBeatPulse * 0.14 + uTreble * 0.08 + uOutroMix * 0.09) * twinkle;

        gl_PointSize = clamp((1.22 + uBeatPulse * 0.16 + uOutroMix * 0.1) * uPixelRatio * (108.0 / max(3.2, -mv.z)), 1.1, 4.6);
        vAlpha = uVisibility * (0.56 - midArc * 0.1 + uOutroMix * 0.08) * twinkle;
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
        gl_FragColor = vec4(vColor, (k2 * k * 0.88 + k2 * 0.14) * vAlpha);
      }
    `,
  });
  const lyricPoints = new THREE.Points(lyricGeo, lyricMat);
  lyricPoints.frustumCulled = false;
  scene.add(lyricPoints);

  let activeLyricIdx = -1;
  const applyLyricCue = (idx: number, instant = false) => {
    if (idx < 0 || idx >= lyricTargets.length || idx === activeLyricIdx) return;
    if (activeLyricIdx >= 0 && !instant) {
      (fromPosAttr.array as Float32Array).set(lyricTargets[activeLyricIdx].positions);
      (fromColAttr.array as Float32Array).set(lyricTargets[activeLyricIdx].colors);
    } else if (instant) {
      (fromPosAttr.array as Float32Array).set(lyricTargets[idx].positions);
      (fromColAttr.array as Float32Array).set(lyricTargets[idx].colors);
    } else {
      const len = fromPosAttr.count;
      const fp = fromPosAttr.array as Float32Array;
      const fc = fromColAttr.array as Float32Array;
      for (let i = 0; i < len; i++) {
        const i3 = i * 3;
        fp[i3] = ornamentData.winterPos[(i % 18000) * 3];
        fp[i3 + 1] = ornamentData.winterPos[(i % 18000) * 3 + 1];
        fp[i3 + 2] = ornamentData.winterPos[(i % 18000) * 3 + 2];
        fc[i3] = ornamentData.winterColor[(i % 18000) * 3];
        fc[i3 + 1] = ornamentData.winterColor[(i % 18000) * 3 + 1];
        fc[i3 + 2] = ornamentData.winterColor[(i % 18000) * 3 + 2];
      }
    }
    (toPosAttr.array as Float32Array).set(lyricTargets[idx].positions);
    (toColAttr.array as Float32Array).set(lyricTargets[idx].colors);
    fromPosAttr.needsUpdate = true;
    toPosAttr.needsUpdate = true;
    fromColAttr.needsUpdate = true;
    toColAttr.needsUpdate = true;
    activeLyricIdx = idx;
  };

  const refreshLyrics = () => {
    lyricTargets = buildAllLyricTargets();
    if (activeLyricIdx >= 0) {
      const saved = activeLyricIdx;
      activeLyricIdx = -1;
      applyLyricCue(saved, true);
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

    const gatherProgress = smoothstep(0.15, 5.9, songTime);
    const burstElapsed = songTime >= PHASE_STARBURST_TIME ? songTime - PHASE_STARBURST_TIME : 0;
    const winterMix = smoothstep(PHASE_WINTER_START, PHASE_LYRICS_START + 0.9, songTime);
    const outroMix = smoothstep(PHASE_OUTRO_SWELL, PHASE_OUTRO_START + 2.6, songTime);
    const climaxLock =
      smoothstep(PHASE_STAR_LOCK_START, PHASE_STARBURST_TIME, songTime) *
      (1 - smoothstep(PHASE_STARBURST_TIME, PHASE_STARBURST_TIME + 0.4, songTime));
    const burstFlash =
      songTime >= PHASE_STARBURST_TIME
        ? Math.exp(-Math.pow((songTime - (PHASE_STARBURST_TIME + 0.05)) / 0.42, 2))
        : 0;

    if (scene.fog instanceof THREE.FogExp2 && scene.background instanceof THREE.Color) {
      scene.fog.color.setRGB(
        0.007 + winterMix * 0.02 + outroMix * 0.008,
        0.01 + winterMix * 0.036 + outroMix * 0.006,
        0.018 + winterMix * 0.064 + outroMix * 0.004
      );
      scene.background.copy(scene.fog.color);
    }

    skyMat.uniforms.uWinterMix.value = winterMix;
    skyMat.uniforms.uOutroMix.value = outroMix;
    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uBurstFlash.value = burstFlash;

    groundMat.uniforms.uWinterMix.value = winterMix;
    groundMat.uniforms.uOutroMix.value = outroMix;
    groundMat.uniforms.uTime.value = elapsed;
    groundMat.uniforms.uBeatPulse.value = analysis.beatPulse;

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

    const starAppear = smoothstep(4.2, 7.2, songTime);
    starMat.uniforms.uTime.value = elapsed;
    starMat.uniforms.uAppear.value = starAppear;
    starMat.uniforms.uBurstElapsed.value = songTime >= PHASE_STARBURST_TIME ? burstElapsed : 0;
    starMat.uniforms.uClimax.value = climaxLock;
    starMat.uniforms.uBeatPulse.value = analysis.beatPulse;

    const starAlive = 1 - smoothstep(PHASE_STARBURST_TIME, PHASE_STARBURST_TIME + 0.14, songTime);
    starFlare.visible = starAppear * starAlive > 0.01;
    if (starFlare.visible) {
      starFlare.scale.setScalar(1.85 + analysis.beatPulse * 0.4 + climaxLock * 1.4);
      flareMat.opacity = Math.min(0.32, starAppear * (0.12 + climaxLock * 0.16));
    }

    debrisMat.uniforms.uBurstElapsed.value = songTime >= PHASE_STARBURST_TIME ? burstElapsed : -1;
    debrisMat.uniforms.uTime.value = elapsed;

    snowMat.uniforms.uTime.value = elapsed;
    snowMat.uniforms.uWinterMix.value = winterMix;
    snowMat.uniforms.uOutroMix.value = outroMix;
    snowMat.uniforms.uBass.value = analysis.bass;

    outroHaloPoints.visible = outroMix > 0.01;
    if (outroHaloPoints.visible) {
      haloMat.uniforms.uTime.value = elapsed;
      haloMat.uniforms.uOutroMix.value = outroMix;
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

    const lyricVis = smoothstep(PHASE_LYRICS_START - 0.28, PHASE_LYRICS_START + 0.18, songTime);
    lyricPoints.visible = lyricVis > 0.01;
    lyricMat.uniforms.uVisibility.value = lyricVis;
    lyricMat.uniforms.uOutroMix.value = outroMix;
    lyricMat.uniforms.uTime.value = elapsed;
    lyricMat.uniforms.uBeatPulse.value = analysis.beatPulse;
    lyricMat.uniforms.uTreble.value = analysis.treble;

    if (songTime >= PHASE_LYRICS_START - 0.15) {
      let cueIdx = 0;
      for (let i = 0; i < LYRIC_CUES.length; i++) {
        if (songTime >= LYRIC_CUES[i].start) cueIdx = i;
      }
      const cue = LYRIC_CUES[cueIdx];
      if (cueIdx !== activeLyricIdx) applyLyricCue(cueIdx, false);
      const morphDur = cue.subtext
        ? 1.95
        : Math.min(0.4, Math.max(0.24, (cue.end - cue.start) * 0.3));
      lyricMat.uniforms.uMorph.value = Math.max(0, Math.min(1, (songTime - cue.start) / morphDur));
    } else {
      activeLyricIdx = -1;
      lyricMat.uniforms.uMorph.value = 0;
    }

    if (bloomPass) {
      bloomPass.strength = 0.085 + climaxLock * 0.09 + burstFlash * 0.16 + outroMix * 0.03;
    }

    // ── MASTER-DP 70mm CLOCKWISE CAMERA CHOREOGRAPHY ──
    if (!manualCamera) {
      let targetFov = 46;
      let roll = 0;

      if (songTime < PHASE_STARBURST_TIME) {
        const u = Math.max(0, Math.min(1, songTime / PHASE_STARBURST_TIME));
        TREE_CAMERA_CURVE.getPointAt(u, _camPos);
        TREE_LOOK_CURVE.getPointAt(u, _camLook);
        // Almost imperceptible motorized banking (<= 0.011 rad) — pure cinema steadiness!
        roll = Math.sin(u * Math.PI * 2.0) * 0.01 * (1 - climaxLock);
        // Classic anamorphic compression into the crown climax (46° -> 38°)
        const closePass1 = Math.exp(-Math.pow((u - 0.25) / 0.11, 2));
        const closePass2 = Math.exp(-Math.pow((u - 0.76) / 0.11, 2));
        targetFov = 46 - (closePass1 + closePass2) * 3.0 - smoothstep(0.82, 1.0, u) * 7.8;
      } else if (songTime < PHASE_LYRICS_START + 0.35) {
        const outP = smoothstep(PHASE_STARBURST_TIME, PHASE_LYRICS_START + 0.35, songTime);
        const shake = Math.exp(-burstElapsed * 6.5) * 0.18;
        _camPos.set(
          Math.sin(outP * 0.35) * 1.65 + Math.sin(elapsed * 42) * shake,
          THREE.MathUtils.lerp(12.05, 4.9, outP) + Math.cos(elapsed * 39) * shake,
          THREE.MathUtils.lerp(4.45, 23.4, outP)
        );
        _camLook.set(0, THREE.MathUtils.lerp(STAR_POSITION_Y, 4.88, outP), -0.4 * outP);
        targetFov = 46 + burstFlash * 5.8;
      } else if (songTime < PHASE_OUTRO_START) {
        // Aristocratic ultra-slow Technocrane pendulum honoring every engraved serif lyric
        const wt = songTime - PHASE_LYRICS_START;
        const swell2 =
          smoothstep(58.5, 62.5, songTime) * (1 - smoothstep(70.5, 76.0, songTime));
        _camPos.set(
          Math.sin(wt * 0.14) * 1.65,
          4.88 + Math.sin(wt * 0.24) * 0.22,
          23.2 - swell2 * 2.1 + Math.cos(wt * 0.1) * 0.65
        );
        _camLook.set(0, 4.88, -0.45);
        targetFov = 44.5 - swell2 * 1.8;
      } else {
        // Dead-center IMAX finale pull-back into serene stillness
        const ot = smoothstep(PHASE_OUTRO_START, TOTAL_DURATION, songTime);
        _camPos.set(
          Math.sin(ot * 0.6) * 0.42,
          THREE.MathUtils.lerp(4.88, 5.05, ot),
          THREE.MathUtils.lerp(22.0, 25.0, ot)
        );
        _camLook.set(0, 4.9, -0.4);
        targetFov = THREE.MathUtils.lerp(44.0, 46.0, ot);
      }

      const dampK = songTime < PHASE_STARBURST_TIME + 0.3 ? 3.4 : 2.4;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camPos.x, dampK, safeDt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camPos.y, dampK, safeDt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camPos.z, dampK, safeDt);
      _currentLook.x = THREE.MathUtils.damp(_currentLook.x, _camLook.x, dampK + 1.2, safeDt);
      _currentLook.y = THREE.MathUtils.damp(_currentLook.y, _camLook.y, dampK + 1.2, safeDt);
      _currentLook.z = THREE.MathUtils.damp(_currentLook.z, _camLook.z, dampK + 1.2, safeDt);

      controls.target.copy(_currentLook);
      camera.lookAt(_currentLook);
      if (Math.abs(roll) > 0.0005) {
        camera.rotateZ(roll);
      }

      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 4.2, safeDt);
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
    haloMat.uniforms.uPixelRatio.value = pr;
    lyricMat.uniforms.uPixelRatio.value = pr;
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
    haloGeo.dispose();
    haloMat.dispose();
    lyricGeo.dispose();
    lyricMat.dispose();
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
    scheduleNextFrame,
    cancelScheduledFrame,
    dispose,
  };
}
