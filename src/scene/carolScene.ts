import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AudioAnalysis } from '../audio/carolAudio';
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
import { createWinter3DWorld, WorldChapter } from './winter3DWorld';
import { getKineticCueForTime, getWorldChapterForTime } from './kineticLyrics';
import {
  PHASE_LYRICS_START,
  PHASE_OUTRO_START,
  PHASE_OUTRO_SWELL,
  PHASE_STARBURST_TIME,
  PHASE_STAR_LOCK_START,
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
  getCanvas: () => HTMLCanvasElement;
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
  renderer.toneMappingExposure = 1.02;
  // Cap pixelRatio at 1.25 and disable expensive shadow maps for silky 60+ FPS with 218k particles
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.25));
  renderer.shadowMap.enabled = false;
  renderer.setSize(width, height);
  renderer.setClearColor(0x010205, 1);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010205);
  scene.fog = new THREE.FogExp2(0x010205, 0.0085);

  const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 220);
  camera.position.set(0, 1.45, 24.4);
  camera.lookAt(_currentLook);

  // Fast 0.35x-resolution golden optical bloom (no extra full-screen ShaderPass overhead!)
  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;
  if (!isSoftwareGl) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.35)), Math.max(1, Math.floor(height * 0.35))),
      0.16,
      0.28,
      0.86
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

  // Subtle warm-gold sanctuary pool directly beneath the Christmas tree (grounds the tree in obsidian dark!)
  const poolGeo = new THREE.CircleGeometry(15.5, 48);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uPulse: { value: 0 },
      uKick: { value: 0 },
      uVocal: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uPulse;
      uniform float uKick;
      uniform float uVocal;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float goldEnergy = min(1.0, uKick * 0.95 + uVocal * 0.72);
        float core = exp(-r * r * 5.6);
        float ring = exp(-pow((r - (0.36 + uKick * 0.035)) / 0.055, 2.0)) * 0.26;
        vec3 col = mix(vec3(0.16, 0.28, 0.22), vec3(1.0, 0.80, 0.38), smoothstep(0.72, 0.0, r) * (0.76 + goldEnergy * 0.18));
        gl_FragColor = vec4(col * (core * (0.24 + goldEnergy * 0.18) + ring * (0.40 + uPulse * 0.2 + goldEnergy * 0.28)), uOpacity);
      }
    `,
  });
  const treeFloorPool = new THREE.Mesh(poolGeo, poolMat);
  treeFloorPool.position.y = -1.94;
  scene.add(treeFloorPool);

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
        uKick: { value: 0 },
        uVocal: { value: 0 },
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
        uniform float uKick;
        uniform float uVocal;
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

          if (uIsAdditive < 0.5 && uWinterMix > 0.01) {
            // Cull dissolved evergreen points right in the vertex shader (ZERO fragment discard / Early-Z stall on mobile!)
            float dissolveSeed = fract(sin(aPhase * 91.345 + dot(position.xy, vec2(12.9898, 78.233))) * 47453.5453);
            if (dissolveSeed < smoothstep(0.04, 0.90, uWinterMix)) {
              gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
              gl_PointSize = 0.0;
              vAlpha = 0.0;
              vColor = vec3(0.0);
              return;
            }
          }

          vec4 mv = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mv;

          vec3 col = mix(aColor, aWinterColor, uWinterMix);
          if (ease < 0.6) {
            vec3 gatherTint = mix(vec3(0.66, 0.78, 0.94), vec3(0.95, 0.84, 0.58), fracP);
            col = mix(gatherTint, col, smoothstep(0.06, 0.58, ease));
          }

          float shimmerWave = 1.0 + 0.22 * sin(hNorm * 11.0 - uTime * 3.1) * (1.0 - uWinterMix);
          float garlandChase = 1.0;
          if (uIsAdditive > 0.5 && aKind > 0.5 && aKind < 1.5) {
            float gPulse = max(0.0, sin(hNorm * 15.0 - uTime * 4.8 + aPhase * 0.35));
            float gp2 = gPulse * gPulse;
            garlandChase = 1.0 + 0.42 * (gp2 * gp2);
          }
          // Warm incandescent fairy lights balanced calmly inside emerald pockets
          float fairyBoost = (aKind > 2.5 && aKind < 3.5)
            ? (1.15 + 0.22 * sin(uTime * 2.5 + aPhase * 6.0))
            : 1.0;

          if (uBurstElapsed > 0.01 && uBurstElapsed < 1.5) {
            float dtB = (uBurstElapsed - 0.08) * 2.5;
            float flash = exp(-(dtB * dtB));
            col = mix(col, vec3(1.0, 0.9, 0.68), flash * (0.32 + 0.24 * uIsAdditive));
          }

          float goldPulse = min(1.0, uKick * 0.92 + uVocal * 0.72);
          float twinkle = 0.86 + 0.14 * sin(uTime * (2.6 + fracP * 3.0) + aPhase * 3.0);
          float energyMod = uIsAdditive > 0.5
            ? (0.82 + uBeatPulse * 0.12 + goldPulse * 0.24 + uTreble * 0.1 + uMid * 0.06 + uClimax * 0.18) * garlandChase * fairyBoost
            : (0.94 + uBeatPulse * 0.06 + goldPulse * 0.12 + uClimax * 0.1) * shimmerWave;
          // Subtle warm champagne-gold radiance onto ornaments, garlands, fairy lights & needles on kick & vocal swell
          vec3 goldTint = vec3(1.0, 0.82, 0.42);
          float goldShift = uIsAdditive > 0.5 ? goldPulse * 0.18 : goldPulse * 0.08;
          vec3 pulsedCol = mix(col, goldTint, goldShift * (1.0 - uWinterMix * 0.7));
          // Quiet background winter layers significantly while floating lyrics play so text owns 100% clarity!
          float winterFade = uIsAdditive > 0.5 ? mix(1.0, 0.24 + uOutroMix * 0.14, uWinterMix) : mix(1.0, 0.34, uWinterMix);

          vColor = pulsedCol * energyMod * twinkle * winterFade;
          vAlpha = uBaseAlpha * (0.48 + 0.52 * ease) * twinkle;

          float shrinkOut = uIsAdditive > 0.5 ? 1.0 : (1.0 - smoothstep(0.32, 0.98, uWinterMix) * 0.65);
          float sz = aSize * uSizeScale * shrinkOut * (1.0 + uIsAdditive * (uKick * 0.24 + uVocal * 0.14));
          gl_PointSize = clamp(sz * uPixelRatio * (114.0 / max(3.0, -mv.z)), 1.0, uMaxPointPx);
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
            gl_FragColor = vec4(vColor, (k2 * k * 0.92 + k2 * 0.24) * vAlpha * (1.0 - uWinterMix));
          } else {
            // Pure opaque circular cutout — dissolved particles are already vertex-culled above!
            // Full Early-Z speed, zero shader recompile & zero 360° sorting glitches!
            if (d2 > 0.22) discard;
            gl_FragColor = vec4(vColor, 1.0);
          }
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    return { geo, mat, pts };
  };

  // Layer 1: 166,000 depth-sorted 360° symmetric 15-whorl sculpted evergreen (ZERO angle glitch!)
  const needleData = buildNeedleLayerData();
  const needleLayer = buildLayerPoints(needleData, false, 0.95, 1.0, 5.4);

  // Layer 2: 44,000 radiant champagne garlands + incandescent fairy lights + 96 glossy jewel baubles + icicles
  const ornamentData = buildOrnamentLayerData();
  const ornamentLayer = buildLayerPoints(ornamentData, true, 0.96, 1.0, 6.8);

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
      uKick: { value: 0 },
      uVocal: { value: 0 },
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
      uniform float uKick;
      uniform float uVocal;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec3 origin = vec3(0.0, 11.75, 0.0);
        vec3 rel = position - origin;

        float rot = uTime * 0.55 + uClimax * 2.1;
        float c = cos(rot);
        float s = sin(rot);
        rel.xz = mat2(c, -s, s, c) * rel.xz;

        float goldPulse = min(1.0, uKick * 0.95 + uVocal * 0.72);
        float scale = (0.35 + 0.65 * uAppear) * (1.0 + uKick * 0.12 + uVocal * 0.08 + uClimax * 0.24);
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
        vec3 pulsedStar = mix(aColor, vec3(1.0, 0.84, 0.44), goldPulse * 0.28);
        vColor = pulsedStar * (0.62 + uClimax * 0.26 + uBeatPulse * 0.1 + goldPulse * 0.25) * tw;
        vAlpha = life * (0.48 + goldPulse * 0.14);
        gl_PointSize = clamp(aSize * (1.0 + goldPulse * 0.16) * uPixelRatio * (104.0 / max(2.6, -mv.z)), 1.0, 5.4);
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
    opacity: 0.1,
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

  // ── 6B. 4-CHAPTER PBR REAL-TIME 3D CHRISTMAS WORLD (Valley, Village, Bells, Skyflight — 60+ FPS!) ──
  const cosmicWorld = createWinter3DWorld(renderer, renderer.getPixelRatio());
  scene.add(cosmicWorld.root);
  let lastChapter: WorldChapter = 'tree';
  let lastCueId = -999;
  let worldCutFlash = 0;
  let worldCutColor = '#ffe19e';

  // Universal cross-screen horizontal-FOV preservation (matches framing across phones, tablets, laptops & ultrawide!)
  const REF_ASPECT = 16 / 9;
  const computeAdaptiveFov = (baseFovDeg: number, aspect: number): number => {
    const safeAspect = Math.max(0.45, aspect);
    if (safeAspect >= REF_ASPECT * 0.92) return baseFovDeg;
    const baseRad = THREE.MathUtils.degToRad(baseFovDeg);
    const refHoriz = 2 * Math.atan(Math.tan(baseRad * 0.5) * REF_ASPECT);
    const targetVert = 2 * Math.atan(Math.tan(refHoriz * 0.5) / Math.max(0.72, safeAspect));
    return Math.min(72, Math.max(baseFovDeg, THREE.MathUtils.radToDeg(targetVert)));
  };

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
  outroHaloPoints.renderOrder = 5;
  scene.add(outroHaloPoints);

  // Pre-compile ALL 12 winter chapters, envmap, shockwave & finale shaders once at boot
  // so Starburst at 21.78s transitions smoothly with ZERO GPU compile stutter!
  if (!isSoftwareGl) {
    shockRing.visible = true;
    outroHaloPoints.visible = true;
    cosmicWorld.prewarm(scene, camera);
    shockRing.visible = false;
    outroHaloPoints.visible = false;
  }

  // ── 8. COSMIC KINETIC TYPOGRAPHY CALLBACKS (3D DOM layer replaces retired particle lyrics) ──
  const computeStaticLyricScale = (aspect: number) => {
    const canonDist = 23.2;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(44.5 * 0.5)) * canonDist;
    const visW = visH * aspect;
    return Math.min(1.0, Math.max(0.32, (visW * 0.86) / 20.0));
  };

  let flashCb: ((intensity: number, colorHex: string, barFactor: number) => void) | null = null;
  let lastFlashState = { intensity: 0, colorHex: '#ffe19e', barFactor: 0 };
  const refreshLyrics = () => {
    // Native DOM typography updates directly when fonts finish loading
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
    // Start smoothly cross-fading into the Gothic Belfry right as starburst blooms (ends cleanly near lyrics start!)
    const winterMix = smoothstep(PHASE_STARBURST_TIME + 0.12, PHASE_LYRICS_START + 0.15, songTime);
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
    // Hide legacy flat sky/ground smoothly as the rich Milky Way galaxy & cloud stage takes over
    skyMesh.visible = winterMix < 0.99;
    groundMesh.visible = false;
    skyMat.uniforms.uOutroMix.value = outroMix;
    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uBurstFlash.value = burstFlash;

    // Ground the Christmas tree with a glowing sanctuary floor pool during the tree act!
    treeFloorPool.visible = winterMix < 0.96;
    if (treeFloorPool.visible) {
      poolMat.uniforms.uOpacity.value = gatherProgress * (1 - winterMix) * (0.68 + climaxLock * 0.25);
      poolMat.uniforms.uPulse.value = analysis.beatPulse;
      poolMat.uniforms.uKick.value = analysis.kickPulse;
      poolMat.uniforms.uVocal.value = analysis.vocalCrescendo;
    }

    // Keep tree solid opaque depthWrite permanently (smooth shader dissolve, ZERO mid-song shader recompile!)
    const showTreeLayers = winterMix < 0.99;
    needleLayer.pts.visible = showTreeLayers;
    ornamentLayer.pts.visible = showTreeLayers;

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
        u.uKick.value = analysis.kickPulse;
        u.uVocal.value = analysis.vocalCrescendo;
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
    starMat.uniforms.uKick.value = analysis.kickPulse;
    starMat.uniforms.uVocal.value = analysis.vocalCrescendo;

    const starAlive = 1 - smoothstep(PHASE_STARBURST_TIME, PHASE_STARBURST_TIME + 0.14, songTime);
    starFlare.visible = starAppear * starAlive > 0.01;
    if (starFlare.visible) {
      starFlare.scale.setScalar(1.45 + analysis.beatPulse * 0.22 + climaxLock * 0.85);
      flareMat.opacity = Math.min(0.18, starAppear * (0.065 + climaxLock * 0.095));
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

    // Track 4-chapter transitions & bespoke 45-cue camera storyboard (ZERO repetitive loop!)
    const activeChapter = getWorldChapterForTime(songTime);
    const activeKinetic = getKineticCueForTime(songTime);
    const activeShot = activeKinetic?.cue.shot;

    // Chapter-tailored snow density (still, cozy, serene inside Cathedral, Workshop & Observatory!)
    snowMat.uniforms.uWinterMix.value =
      activeChapter === 'skyflight' ||
      activeChapter === 'cathedral' ||
      activeChapter === 'workshop' ||
      activeChapter === 'observatory'
        ? 0
        : activeChapter === 'bells'
          ? winterMix * 0.28
          : activeChapter === 'train'
            ? winterMix * 0.55
            : activeChapter === 'bridge' || activeChapter === 'plaza'
              ? winterMix * 0.42
              : activeChapter === 'lanterns' || activeChapter === 'overlook'
                ? winterMix * 0.38
                : winterMix * 0.48;

    if (activeKinetic && activeKinetic.cue.id !== lastCueId && songTime >= PHASE_LYRICS_START - 0.1) {
      const chChanged = activeChapter !== lastChapter;
      if (activeShot && (chChanged || activeShot.cutHard)) {
        worldCutFlash = Math.max(worldCutFlash, activeShot.flash);
        worldCutColor = activeShot.flashColor;
        if (!manualCamera) {
          camera.position.set(activeShot.pos[0], activeShot.pos[1], activeShot.pos[2]);
          _currentLook.set(activeShot.look[0], activeShot.look[1], activeShot.look[2]);
          camera.fov = computeAdaptiveFov(activeShot.fov, camera.aspect);
          camera.updateProjectionMatrix();
        }
      }
      lastCueId = activeKinetic.cue.id;
    } else if (songTime < PHASE_LYRICS_START - 0.15) {
      lastCueId = -999;
    }
    lastChapter = activeChapter;

    // Drive real-time PBR 3D Christmas world (6 chapters + kick/vocal golden pulses)
    cosmicWorld.update(
      elapsed,
      safeDt,
      winterMix,
      outroMix,
      activeChapter,
      analysis.beatPulse,
      analysis.kickPulse,
      analysis.vocalCrescendo,
      analysis.bass,
      analysis.mid,
      analysis.treble
    );

    // Subtle crisp hard-cut flash & cinema letterbox mattes
    worldCutFlash = Math.max(0, worldCutFlash - safeDt * 2.2);
    const barVal =
      songTime < 0.25
        ? 0
        : songTime < PHASE_STARBURST_TIME
          ? 0.42 + climaxLock * 0.42
          : activeChapter === 'skyflight'
            ? 0.9
            : activeChapter === 'bells'
              ? 0.78
              : songTime >= PHASE_OUTRO_START
                ? 0.34
                : 0.52;
    lastFlashState = {
      intensity: Math.min(0.28, worldCutFlash * 0.45 + burstFlash * 0.28),
      colorHex: burstFlash > 0.2 ? '#fff0c4' : worldCutColor,
      barFactor: Math.min(1, barVal + burstFlash * 0.24),
    };
    flashCb?.(lastFlashState.intensity, lastFlashState.colorHex, lastFlashState.barFactor);

    if (bloomPass) {
      // Calm, refined golden halation (~35% softer on Christmas tree so emerald needles & jewel baubles stay razor-crisp!)
      const goldPulse = Math.min(1.0, analysis.kickPulse * 0.9 + analysis.vocalCrescendo * 0.72);
      const treeBloom = (0.05 + climaxLock * 0.045 + goldPulse * 0.03) * (1 - winterMix);
      const chapBoost =
        activeChapter === 'bells'
          ? 0.02
          : activeChapter === 'cathedral'
            ? 0.026
            : activeChapter === 'workshop'
              ? 0.018
              : activeChapter === 'bridge'
                ? 0.022
                : activeChapter === 'train'
                  ? 0.02
                  : activeChapter === 'plaza'
                    ? 0.018
                    : activeChapter === 'lanterns'
                      ? 0.028
                      : activeChapter === 'observatory'
                        ? 0.02
                        : activeChapter === 'overlook'
                          ? 0.022
                          : activeChapter === 'skyflight'
                            ? 0.014
                            : 0.008;
      const cosmicBloom = (0.052 + chapBoost + goldPulse * 0.034) * winterMix;
      bloomPass.strength = treeBloom + cosmicBloom + burstFlash * 0.075;
    }

    // ── DRAMATIC ENERGY-TIERED 70mm CINEMA CHOREOGRAPHY (Tree Act untouched + bespoke 45-cue lyric storyboard!) ──
    if (!manualCamera) {
      let targetFov = 46;
      let roll = 0;
      let dampK = 2.6;
      let fovDampK = 4.6;

      if (songTime < PHASE_STARBURST_TIME) {
        // Dramatic, soaring clockwise crane ascent inside the obsidian sanctuary — ZERO weather change!
        const u = Math.max(0, Math.min(1, songTime / PHASE_STARBURST_TIME));
        TREE_CAMERA_CURVE.getPointAt(u, _camPos);
        TREE_LOOK_CURVE.getPointAt(u, _camLook);
        _camPos.multiplyScalar(0.95 - climaxLock * 0.08 - analysis.beatPulse * 0.018);
        if (camera.aspect < 0.95) {
          const portraitMul = Math.min(1.55, 0.95 / Math.max(0.45, camera.aspect));
          _camPos.x *= portraitMul;
          _camPos.z *= portraitMul;
        }
        roll = Math.sin(u * Math.PI * 2.0) * 0.034 * (1 - climaxLock);
        const closePass1 = Math.exp(-Math.pow((u - 0.25) / 0.11, 2));
        const closePass2 = Math.exp(-Math.pow((u - 0.76) / 0.11, 2));
        targetFov =
          45 -
          (closePass1 + closePass2) * 4.8 -
          smoothstep(0.78, 1.0, u) * 10.2 -
          analysis.beatPulse * (1.2 + climaxLock * 1.6);
        dampK = 3.8;
        fovDampK = 6.2;
      } else if (songTime < PHASE_LYRICS_START + 0.25) {
        // Silky unbroken crane glide from Bethlehem Starburst straight into opening Gothic Belfry frame!
        const outP = smoothstep(PHASE_STARBURST_TIME, PHASE_LYRICS_START + 0.2, songTime);
        const shake = Math.exp(-burstElapsed * 5.8) * 0.28;
        _camPos.set(
          THREE.MathUtils.lerp(0.14, -1.4, outP) + Math.sin(elapsed * 38) * shake,
          THREE.MathUtils.lerp(12.08, 2.2, outP) + Math.cos(elapsed * 35) * shake,
          THREE.MathUtils.lerp(4.45, 6.2, outP)
        );
        _camLook.set(
          0,
          THREE.MathUtils.lerp(STAR_POSITION_Y, 5.4, outP),
          THREE.MathUtils.lerp(0, -4.6, outP)
        );
        targetFov = computeAdaptiveFov(THREE.MathUtils.lerp(46 + burstFlash * 8.0, 44, outP), camera.aspect);
        roll = Math.sin(elapsed * 28) * shake * 0.06 - 0.015 * outP;
        dampK = 3.2;
        fovDampK = 6.0;
      } else if (activeKinetic && activeShot) {
        const cueDur = Math.max(0.4, activeKinetic.cue.end - activeKinetic.cue.start);
        const p = Math.max(0, Math.min(1, (songTime - activeKinetic.cue.start) / cueDur));
        const easeDrift = p * p * (3 - 2 * p);
        const dollyFovShift = (activeShot.dollyZoom ?? 0) * easeDrift;
        _camPos.set(
          activeShot.pos[0] + activeShot.driftX * easeDrift,
          activeShot.pos[1] + activeShot.driftY * easeDrift + Math.sin(elapsed * 1.1) * 0.06,
          activeShot.pos[2] + activeShot.driftZ * easeDrift - analysis.beatPulse * 0.26
        );
        _camLook.set(
          activeShot.look[0] + activeShot.driftX * 0.14 * easeDrift,
          activeShot.look[1] + activeShot.driftY * 0.12 * easeDrift,
          activeShot.look[2]
        );
        targetFov = computeAdaptiveFov(
          activeShot.fov +
            dollyFovShift -
            analysis.beatPulse * (activeChapter === 'bells' || activeChapter === 'skyflight' || activeChapter === 'train' ? 1.45 : 0.65),
          camera.aspect
        );
        roll = activeShot.roll + Math.sin(elapsed * 0.9) * 0.008;
        dampK = activeShot.damp;
        fovDampK = activeShot.damp + 1.4;
      } else {
        const ot = smoothstep(PHASE_OUTRO_START, TOTAL_DURATION, songTime);
        _camPos.set(
          Math.sin(ot * 0.45) * 0.85,
          THREE.MathUtils.lerp(3.1, 3.65, ot),
          THREE.MathUtils.lerp(13.0, 15.6, ot)
        );
        _camLook.set(0, 2.85, -6.2);
        targetFov = computeAdaptiveFov(THREE.MathUtils.lerp(46.0, 48.0, ot), camera.aspect);
        roll = 0;
        dampK = 1.4;
        fovDampK = 2.2;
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
    cosmicWorld.setPixelRatio(pr);
    haloMat.uniforms.uPixelRatio.value = pr;
    if (composer) composer.setSize(rw, rh);
    if (bloomPass) {
      bloomPass.resolution.set(Math.max(1, Math.floor(rw * 0.35)), Math.max(1, Math.floor(rh * 0.35)));
    }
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
    poolGeo.dispose();
    poolMat.dispose();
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
    cosmicWorld.dispose();
    haloGeo.dispose();
    haloMat.dispose();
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
    getCanvas: () => renderer.domElement,
    dispose,
  };
}
