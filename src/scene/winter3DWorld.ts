import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildAlpineChalet,
  buildAlpineMountainRange,
  buildAuroraBridgeSet,
  buildCastleCourtyardSet,
  buildCathedralBell,
  buildIceCathedralSet,
  buildLanternHarborSet,
  buildObservatoryOrrerySet,
  buildOrnateSleighTeam,
  buildPolarExpressSet,
  buildSculptedEvergreenWhorl,
  buildSnowFence,
  buildStreetLamp,
  buildVictorianPlazaSet,
  buildVillageCarolersGroup,
  buildVillageCenterTree,
  buildWorkshopHearthSet,
  createCloudPuffTexture,
  createCobblePbrSet,
  createCottageWindowTexture,
  createGlowSpriteTexture,
  createGodRayTexture,
  createRimSilhouetteMaterial,
  createRoseWindowTexture,
  createSmokePuffTexture,
  createSnowPbrSet,
  createStonePbrSet,
  createTimberPbrSet,
  groundHeightAt,
  mulberry32,
} from './winterAssets';

export type WorldChapter =
  | 'tree'
  | 'valley'
  | 'village'
  | 'bells'
  | 'skyflight'
  | 'cathedral'
  | 'train'
  | 'workshop'
  | 'bridge'
  | 'plaza'
  | 'lanterns'
  | 'observatory'
  | 'overlook';

export interface Winter3DWorldController {
  root: THREE.Group;
  update: (
    elapsed: number,
    dt: number,
    winterMix: number,
    outroMix: number,
    activeChapter: WorldChapter,
    beatPulse: number,
    kickPulse: number,
    vocalCrescendo: number,
    bass: number,
    mid: number,
    treble: number
  ) => void;
  setPixelRatio: (pr: number) => void;
  prewarm: (scene: THREE.Scene, camera: THREE.Camera) => void;
  dispose: () => void;
}

export function createWinter3DWorld(
  renderer: THREE.WebGLRenderer,
  pixelRatio: number
): Winter3DWorldController {
  const root = new THREE.Group();
  root.visible = false;

  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Studio-grade PBR environment reflections (restrained via scene.environmentIntensity so midnight shadows stay RICH!)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  disposables.push(envTex);

  const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());

  // 256×256 procedural PBR albedo + Sobel tangent-space normalMap + roughnessMap sets!
  const snowPbr = createSnowPbrSet(maxAniso, track, 14, 12);
  const timberPbr = createTimberPbrSet(maxAniso, track);
  const stonePbr = createStonePbrSet(maxAniso, track, 1, 2);
  const cobblePbr = createCobblePbrSet(maxAniso, track, 12, 10);
  const winTex = createCottageWindowTexture(maxAniso, track);
  const roseTex = createRoseWindowTexture(maxAniso, track);
  const warmGlowTex = createGlowSpriteTexture('rgba(255,240,190,0.9)', 'rgba(255,168,58,0.34)', track);
  const coolGlowTex = createGlowSpriteTexture('rgba(200,224,255,0.68)', 'rgba(84,126,196,0.18)', track);
  const smokeTex = createSmokePuffTexture(track);
  const warmRayTex = createGodRayTexture(true, track);
  const moonRayTex = createGodRayTexture(false, track);
  const cloudPuffA = createCloudPuffTexture(1, track);
  const cloudPuffB = createCloudPuffTexture(2, track);

  // ── 0. FAST CHIAROSCURO LIGHTING RIG (zero expensive real-time shadow-map passes -> silky 60+ FPS!) ──
  const hemiLight = new THREE.HemisphereLight(0x5278b8, 0x0a1020, 0.56);
  const moonLight = new THREE.DirectionalLight(0xaecbff, 1.82);
  moonLight.position.set(-20, 32, -24);
  moonLight.castShadow = false;

  // Warm firelight accents (intentionally restrained so bright highlights NEVER wash out white lyrics!)
  const villageWarmLight = new THREE.PointLight(0xffa442, 18, 28, 1.6);
  villageWarmLight.position.set(0, 4.6, -5.5);
  const villageTreeLight = new THREE.PointLight(0xffc062, 11, 18, 1.6);
  villageTreeLight.position.set(0, 3.2, -11.5);
  const belfryWarmLight = new THREE.PointLight(0xffb454, 22, 24, 1.5);
  belfryWarmLight.position.set(0, 5.2, -3.2);
  const travelerLanternLight = new THREE.PointLight(0xffb44c, 10, 10, 1.8);
  travelerLanternLight.position.set(0.75, 2.0, -2.3);
  const cathedralWarmLight = new THREE.PointLight(0xffbe68, 22, 34, 1.4);
  cathedralWarmLight.position.set(0, 5.4, -10.0);
  const cathedralAltarLight = new THREE.PointLight(0xffd284, 16, 22, 1.4);
  cathedralAltarLight.position.set(0, 3.8, -19.5);
  const trainWarmLight = new THREE.PointLight(0xffc670, 18, 30, 1.5);
  trainWarmLight.position.set(0, 7.0, -8.0);
  const workshopFireLight = new THREE.PointLight(0xff8e3c, 26, 26, 1.35);
  workshopFireLight.position.set(0, 1.8, -5.2);
  const workshopCeilingLight = new THREE.PointLight(0xffd28a, 14, 24, 1.5);
  workshopCeilingLight.position.set(0, 5.4, -3.2);
  const bridgeWarmLight = new THREE.PointLight(0xffcf7a, 16, 28, 1.4);
  bridgeWarmLight.position.set(0, 4.4, -9.8);
  const bridgeCoolLight = new THREE.PointLight(0x52e0d4, 14, 34, 1.3);
  bridgeCoolLight.position.set(0, 9.0, -18.0);
  const plazaWarmLight = new THREE.PointLight(0xffcb74, 22, 34, 1.35);
  plazaWarmLight.position.set(0, 5.2, -9.5);
  const plazaClockLight = new THREE.PointLight(0xffe19c, 16, 22, 1.45);
  plazaClockLight.position.set(0, 7.8, -14.8);
  const lanternHarborLight = new THREE.PointLight(0xffba5c, 22, 36, 1.3);
  lanternHarborLight.position.set(0, 5.6, -12.0);
  const lighthouseLight = new THREE.PointLight(0xffe49e, 18, 28, 1.4);
  lighthouseLight.position.set(9.2, 11.2, -16.5);
  const observatoryWarmLight = new THREE.PointLight(0xffd27a, 24, 30, 1.35);
  observatoryWarmLight.position.set(0, 6.4, -8.5);
  const observatoryCoolLight = new THREE.PointLight(0x7caeff, 12, 26, 1.4);
  observatoryCoolLight.position.set(-4.5, 4.2, -6.5);
  const overlookWarmLight = new THREE.PointLight(0xffae4a, 24, 32, 1.35);
  overlookWarmLight.position.set(0, 3.8, -9.5);
  const overlookKeepLight = new THREE.PointLight(0xffd98a, 18, 30, 1.4);
  overlookKeepLight.position.set(0, 6.5, -18.5);
  root.add(
    hemiLight,
    moonLight,
    villageWarmLight,
    villageTreeLight,
    belfryWarmLight,
    travelerLanternLight,
    cathedralWarmLight,
    cathedralAltarLight,
    trainWarmLight,
    workshopFireLight,
    workshopCeilingLight,
    bridgeWarmLight,
    bridgeCoolLight,
    plazaWarmLight,
    plazaClockLight,
    lanternHarborLight,
    lighthouseLight,
    observatoryWarmLight,
    observatoryCoolLight,
    overlookWarmLight,
    overlookKeepLight
  );

  const valleyGroup = new THREE.Group();
  const villageGroup = new THREE.Group();
  const bellsGroup = new THREE.Group();
  const skyGroup = new THREE.Group();
  const cathedralGroup = new THREE.Group();
  const trainSceneGroup = new THREE.Group();
  const workshopGroup = new THREE.Group();
  const bridgeGroup = new THREE.Group();
  const plazaGroup = new THREE.Group();
  const lanternsGroup = new THREE.Group();
  const observatoryGroup = new THREE.Group();
  const overlookGroup = new THREE.Group();
  root.add(
    valleyGroup,
    villageGroup,
    bellsGroup,
    skyGroup,
    cathedralGroup,
    trainSceneGroup,
    workshopGroup,
    bridgeGroup,
    plazaGroup,
    lanternsGroup,
    observatoryGroup,
    overlookGroup
  );

  // ── 1. SHARED DEEP-MIDNIGHT MILKY WAY + AURORA + CRESCENT MOON SKY DOME (dark upper canvas for crisp lyrics!) ──
  const skyGeo = track(new THREE.SphereGeometry(128, 44, 32));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uOutroMix: { value: 0 },
        uMode: { value: 0 },
        uPulse: { value: 0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uOutroMix;
        uniform float uMode;
        uniform float uPulse;
        varying vec3 vDir;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        void main() {
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          float isVillage = smoothstep(0.5, 1.0, uMode) * (1.0 - smoothstep(1.0, 1.5, uMode));
          float isBells = smoothstep(1.5, 2.0, uMode) * (1.0 - smoothstep(2.0, 2.5, uMode));
          float isSky = smoothstep(2.5, 3.0, uMode);

          // Deep cinematic dark obsidian-indigo sky so white/gold lyrics ALWAYS read with razor contrast!
          vec3 zCol = vec3(0.008, 0.013, 0.038);
          vec3 hCol = mix(vec3(0.048, 0.062, 0.125), vec3(0.16, 0.10, 0.068), uOutroMix * 0.72);
          zCol = mix(zCol, vec3(0.007, 0.012, 0.032), isVillage);
          hCol = mix(hCol, vec3(0.12, 0.074, 0.048), isVillage);
          zCol = mix(zCol, vec3(0.012, 0.010, 0.036), isBells);
          hCol = mix(hCol, vec3(0.14, 0.078, 0.052), isBells);
          zCol = mix(zCol, vec3(0.005, 0.010, 0.026), isSky);
          hCol = mix(hCol, vec3(0.032, 0.056, 0.102), isSky);

          vec3 col = mix(hCol, zCol, smoothstep(0.45, 0.86, h));

          // Fast silky analytic Milky Way nebula band (zero heavy 3D hash noise stalls on mobile GPUs!)
          float bandDist = abs(dot(vDir, normalize(vec3(-0.76, 0.60, -0.22))));
          float bandMask = exp(-bandDist * bandDist * 16.0) * smoothstep(0.46, 0.68, h) * (1.0 - isSky * 0.65);
          float mwN = 0.5
            + 0.28 * sin(vDir.x * 6.4 + vDir.z * 4.2 + uTime * 0.04) * cos(vDir.y * 5.6 - vDir.x * 2.8)
            + 0.14 * sin(vDir.z * 13.0 - vDir.y * 8.4 + vDir.x * 6.0)
            + 0.08 * cos(vDir.x * 19.0 + vDir.z * 15.0);
          vec3 mwCol = mix(vec3(0.18, 0.16, 0.38), vec3(0.56, 0.62, 0.84), smoothstep(0.42, 0.82, mwN));
          col += mwCol * bandMask * smoothstep(0.32, 0.78, mwN) * 0.36;

          // Volumetric swaying emerald-teal & gold aurora curtains
          float aurWave = sin(vDir.x * 4.6 + uTime * 0.24 + sin(vDir.z * 3.0 + uTime * 0.14) * 1.4);
          float aurBand = exp(-pow((vDir.y - 0.32 - aurWave * 0.07) / 0.11, 2.0)) * smoothstep(0.20, -0.35, vDir.z);
          float aurRays = 0.45 + 0.55 * sin(vDir.x * 24.0 + uTime * 0.52 + vDir.y * 4.0);
          vec3 aurCol = mix(vec3(0.04, 0.42, 0.36), vec3(0.62, 0.50, 0.26), smoothstep(0.22, 0.48, vDir.y) + uOutroMix * 0.35);
          aurCol = mix(aurCol, vec3(0.75, 0.44, 0.20), isBells * 0.5);
          col += aurCol * aurBand * aurRays * (0.28 + uPulse * 0.06) * (1.0 - isSky * 0.7);

          // Crisp crescent moon framed with tight lunar halo
          vec3 moonDir = normalize(mix(vec3(-0.34, 0.30, -0.89), vec3(0.0, 0.27, -0.96), isBells));
          float md = dot(vDir, moonDir);
          float moonDisc = smoothstep(0.9982, 0.9989, md);
          float shadowCut = smoothstep(0.9981, 0.9988, dot(vDir, normalize(moonDir + vec3(0.022, 0.015, 0.0))));
          float moonHalo = pow(max(0.0, md), 56.0) * 0.28;
          col += vec3(0.96, 0.92, 0.84) * max(0.0, moonDisc - shadowCut * 0.82) * 0.92 * (1.0 - isSky);
          col += vec3(0.48, 0.62, 0.88) * moonHalo * (1.0 - isSky * 0.5);

          // Sharp pinpoint stars
          float s1 = step(0.9935, hash(floor(vDir * 185.0)));
          float s2 = step(0.995, hash(floor(vDir * 320.0)));
          float tw = 0.55 + 0.45 * sin(uTime * 2.4 + dot(floor(vDir * 185.0), vec3(0.7, 1.3, 2.1)));
          float starMask = mix(smoothstep(0.46, 0.56, h), 1.0, isSky);
          col += vec3(0.84, 0.90, 1.0) * (s1 * (0.5 + 0.5 * tw) + s2 * 0.42) * starMask * 0.85;

          gl_FragColor = vec4(col, uOpacity);
        }
      `,
    })
  );
  root.add(new THREE.Mesh(skyGeo, skyMat));

  // Shared distant mountain amphitheater framing valley & village horizon!
  const farMountains = buildAlpineMountainRange(66, 16, 26, 2512, track);
  valleyGroup.add(farMountains);
  const villageMountains = buildAlpineMountainRange(58, 14, 22, 9918, track);
  villageGroup.add(villageMountains);

  // Helper: rising curling chimney smoke pool
  interface SmokePuff {
    sprite: THREE.Sprite;
    origin: THREE.Vector3;
    phase: number;
    speed: number;
    drift: number;
  }
  const makeSmokeColumn = (parent: THREE.Group, origin: THREE.Vector3, count: number): SmokePuff[] => {
    const arr: SmokePuff[] = [];
    for (let i = 0; i < count; i++) {
      const sp = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: smokeTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.25,
          })
        )
      );
      sp.position.copy(origin);
      parent.add(sp);
      arr.push({
        sprite: sp,
        origin: origin.clone(),
        phase: i / count,
        speed: 0.16 + (i % 3) * 0.03,
        drift: 0.4 + (i % 2) * 0.25,
      });
    }
    return arr;
  };
  const allSmoke: SmokePuff[] = [];

  // Audio-reactive GOLDEN bokeh embers & crystalline sparks (1,100 lightweight GPU points pulsing on kick & vocal crescendo!)
  const dustCount = 1100;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeed = new Float32Array(dustCount);
  const randDust = mulberry32(88321);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (randDust() - 0.5) * 34;
    dustPos[i * 3 + 1] = 0.1 + randDust() * 11.5;
    dustPos[i * 3 + 2] = -24 + randDust() * 32;
    dustSeed[i] = randDust();
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dustSeed, 1));
  const dustMat = track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.45 },
        uPixelRatio: { value: pixelRatio },
        uKick: { value: 0 },
        uVocal: { value: 0 },
      },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uKick;
        uniform float uVocal;
        varying float vA;
        varying float vGold;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * (0.18 + aSeed * 0.24 + uVocal * 0.22), 11.5) + 0.1;
          p.x += sin(uTime * 0.48 + aSeed * 18.0) * (0.45 + uKick * 0.22);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.42 + 0.58 * sin(uTime * 3.4 + aSeed * 42.0);
          vGold = clamp(uKick * 0.85 + uVocal * 0.9 + step(0.45, aSeed) * 0.35, 0.0, 1.0);
          vA = tw * (0.55 + uKick * 0.45 + uVocal * 0.35);
          float pulseSz = 1.0 + uKick * 0.65 + uVocal * 0.4;
          gl_PointSize = clamp((1.3 + aSeed * 1.9) * pulseSz * uPixelRatio * (14.5 / max(3.5, -mv.z)), 1.0, 5.2);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vA;
        varying float vGold;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d2 = dot(c, c);
          if (d2 > 0.25) discard;
          float k = 1.0 - d2 * 4.0;
          vec3 cool = vec3(0.76, 0.88, 1.0);
          vec3 gold = vec3(1.0, 0.82, 0.42);
          vec3 col = mix(cool, gold, vGold);
          gl_FragColor = vec4(col, k * k * vA * uOpacity * 0.62);
        }
      `,
    })
  );
  root.add(new THREE.Points(dustGeo, dustMat));

  // ── 2. WORLD A — STARLIT ALPINE VALLEY (Normal-Mapped Snow + Glacial Pond + 68 Sculpted Pines + Hooded Traveler!) ──
  const terrainGeo = track(new THREE.PlaneGeometry(142, 118, 88, 72));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i) - 18;
    tPos.setZ(i, z);
    tPos.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const snowTerrainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7b98c4,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: snowPbr.roughnessMap,
      roughness: 0.78,
      metalness: 0.08,
      transparent: true,
      opacity: 1,
    })
  );
  const valleyTerrain = new THREE.Mesh(terrainGeo, snowTerrainMat);
  valleyTerrain.receiveShadow = true;
  valleyGroup.add(valleyTerrain);

  // Reflective frozen glacial pond catching moon & aurora glints!
  const pondGeo = track(new THREE.CircleGeometry(6.8, 36));
  pondGeo.rotateX(-Math.PI / 2);
  const pondMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x162b4a,
      roughness: 0.14,
      metalness: 0.56,
      transparent: true,
      opacity: 0.92,
    })
  );
  const frozenPond = new THREE.Mesh(pondGeo, pondMat);
  frozenPond.position.set(-8.5, -0.52, -17.5);
  frozenPond.receiveShadow = true;
  valleyGroup.add(frozenPond);

  // 68 Instanced multi-tier sculpted drooping snow-dusted evergreens
  const randForest = mulberry32(25122026);
  const treeMatrices: THREE.Matrix4[] = [];
  const treeColors: THREE.Color[] = [];
  const dummy = new THREE.Object3D();
  let placed = 0;
  let attempts = 0;
  while (placed < 68 && attempts < 520) {
    attempts++;
    const side = placed % 2 === 0 ? -1 : 1;
    const x = side * (4.8 + Math.pow(randForest(), 0.72) * 32.0) + (randForest() - 0.5) * 2.5;
    const z = -6.0 - randForest() * 38.0;
    if (Math.hypot(x, z + 2.5) < 5.8) continue;
    if (Math.hypot(x - 9.0, z + 19.0) < 5.8) continue;
    if (Math.hypot(x + 8.5, z + 17.5) < 7.4) continue; // Keep frozen pond open!
    if (Math.abs(x) < 3.6 && z > -20) continue;

    const gy = groundHeightAt(x, z);
    const sc = 0.8 + randForest() * 0.98;
    dummy.position.set(x, gy - 0.14, z);
    dummy.rotation.set((randForest() - 0.5) * 0.05, randForest() * Math.PI * 2, (randForest() - 0.5) * 0.05);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    treeMatrices.push(dummy.matrix.clone());
    treeColors.push(new THREE.Color().setHSL(0.41 + (randForest() - 0.5) * 0.05, 0.38, 0.12 + randForest() * 0.06));
    placed++;
  }

  const pinePbrMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.04,
      transparent: true,
      opacity: 1,
    })
  );
  const pineSnowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x90acd2,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      roughness: 0.72,
      transparent: true,
      opacity: 0.94,
    })
  );
  const trunkPbrMat = track(
    new THREE.MeshStandardMaterial({ color: 0x221610, roughness: 0.94, transparent: true, opacity: 1 })
  );

  const trunkGeo = track(new THREE.CylinderGeometry(0.11, 0.22, 1.5, 7));
  trunkGeo.translate(0, 0.7, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkPbrMat, treeMatrices.length);
  trunkInst.castShadow = true;
  for (let i = 0; i < treeMatrices.length; i++) trunkInst.setMatrixAt(i, treeMatrices[i]);
  trunkInst.instanceMatrix.needsUpdate = true;
  valleyGroup.add(trunkInst);

  [
    { r: 1.72, h: 2.3, y: 1.7, l: 7, s: 0.2 },
    { r: 1.32, h: 2.0, y: 2.9, l: 6, s: 1.4 },
    { r: 0.9, h: 1.75, y: 3.98, l: 5, s: 2.6 },
  ].forEach((tier) => {
    const pGeo = buildSculptedEvergreenWhorl(tier.r, tier.h, tier.y, tier.l, tier.s, track);
    const sGeo = buildSculptedEvergreenWhorl(tier.r * 0.78, tier.h * 0.36, tier.y + tier.h * 0.35, tier.l, tier.s, track);
    const pInst = new THREE.InstancedMesh(pGeo, pinePbrMat, treeMatrices.length);
    const sInst = new THREE.InstancedMesh(sGeo, pineSnowMat, treeMatrices.length);
    pInst.castShadow = true;
    pInst.receiveShadow = true;
    for (let i = 0; i < treeMatrices.length; i++) {
      pInst.setMatrixAt(i, treeMatrices[i]);
      pInst.setColorAt(i, treeColors[i]);
      sInst.setMatrixAt(i, treeMatrices[i]);
    }
    pInst.instanceMatrix.needsUpdate = true;
    if (pInst.instanceColor) pInst.instanceColor.needsUpdate = true;
    sInst.instanceMatrix.needsUpdate = true;
    valleyGroup.add(pInst, sInst);
  });

  // Distant glowing valley Alpine chalet + wooden snow fence + rising chimney smoke
  const valleyChaletObj = buildAlpineChalet(0.95, timberPbr, stonePbr, winTex, snowPbr, warmGlowTex, track);
  valleyChaletObj.group.position.set(9.2, groundHeightAt(9.2, -19.0) - 0.16, -19.0);
  valleyChaletObj.group.rotation.y = -0.58;
  valleyGroup.add(valleyChaletObj.group);
  allSmoke.push(
    ...makeSmokeColumn(
      valleyGroup,
      valleyChaletObj.group.position.clone().add(valleyChaletObj.chimneyWorldOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.58)),
      5
    )
  );

  // Foreground rustic wooden snow fence curving along the snowy ridge
  const fenceWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2619, map: timberPbr.map, roughness: 0.9 }));
  const fenceL = buildSnowFence(4, 1.5, fenceWoodMat, pineSnowMat, track);
  fenceL.position.set(-7.6, groundHeightAt(-7.6, -4.4) - 0.1, -4.4);
  fenceL.rotation.y = 0.25;
  const fenceR = buildSnowFence(4, 1.5, fenceWoodMat, pineSnowMat, track);
  fenceR.position.set(3.2, groundHeightAt(3.2, -5.0) - 0.1, -5.0);
  fenceR.rotation.y = -0.32;
  valleyGroup.add(fenceL, fenceR);

  // Volumetric diagonal moonlight shafts slanting through the valley evergreens
  const moonShaftGeo = track(new THREE.PlaneGeometry(6.5, 22));
  const moonShaftMat = track(
    new THREE.MeshBasicMaterial({
      map: moonRayTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      opacity: 0.22,
    })
  );
  [
    [-8, 9.5, -16, -0.34],
    [4, 10.0, -14, -0.34],
  ].forEach(([sx, sy, sz, rz]) => {
    const shaft = new THREE.Mesh(moonShaftGeo, moonShaftMat);
    shaft.position.set(sx, sy, sz);
    shaft.rotation.z = rz;
    valleyGroup.add(shaft);
  });

  // Ground-hugging rolling winter mist sheets
  const mistSprites: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseX: number; speed: number }[] = [];
  const mistGeo = track(new THREE.PlaneGeometry(36, 5.4));
  for (let i = 0; i < 5; i++) {
    const mMat = track(
      new THREE.MeshBasicMaterial({
        map: i % 2 === 0 ? cloudPuffA : cloudPuffB,
        transparent: true,
        depthWrite: false,
        opacity: 0.18,
        color: 0x5674a2,
      })
    );
    const m = new THREE.Mesh(mistGeo, mMat);
    const bx = (i - 2) * 10.5;
    m.position.set(bx, 1.0 + (i % 2) * 0.7, -14 - i * 4.8);
    valleyGroup.add(m);
    mistSprites.push({ mesh: m, mat: mMat, baseX: bx, speed: 0.4 + (i % 3) * 0.16 });
  }

  // Sculpted hooded 3D Winter Traveler (layered shoulder cape, belt, boots, contact shadow, lantern & fluttering scarf!)
  const heroGroup = new THREE.Group();
  const heroZ = -2.5;
  heroGroup.position.set(0, groundHeightAt(0, heroZ) - 0.04, heroZ);

  const contactShadow = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.92, 24)).rotateX(-Math.PI / 2),
    track(
      new THREE.MeshBasicMaterial({
        color: 0x02040a,
        transparent: true,
        depthWrite: false,
        opacity: 0.56,
      })
    )
  );
  contactShadow.position.y = 0.03;
  heroGroup.add(contactShadow);

  const coatMat = track(createRimSilhouetteMaterial(0x10182a, 0xacc6f2, 2.4, 0.54, 0xffbe56, 0.44));
  const capeMat = track(createRimSilhouetteMaterial(0x1a2238, 0xc8dcf8, 2.2, 0.58, 0xffc666, 0.36));
  const furTrimMat = track(createRimSilhouetteMaterial(0xc6ccd8, 0xffffff, 2.6, 0.48, 0xffe4b6, 0.24));
  const beltMat = track(createRimSilhouetteMaterial(0x281812, 0xf6cf7e, 2.4, 0.48));
  const brassMat = track(createRimSilhouetteMaterial(0x9a7026, 0xffe69c, 2.0, 0.85));
  const scarfMat = track(createRimSilhouetteMaterial(0x7c1c28, 0xf6a298, 2.4, 0.48, 0xffc46a, 0.34));
  const bootMat = track(createRimSilhouetteMaterial(0x12141b, 0x8ea4c8, 2.8, 0.38));

  // Tailored flared wool overcoat + shearling hem trim + brass button placket
  const coatProfile = [
    new THREE.Vector2(0.5, 0.32),
    new THREE.Vector2(0.45, 0.68),
    new THREE.Vector2(0.35, 1.08),
    new THREE.Vector2(0.29, 1.32),
    new THREE.Vector2(0.31, 1.48),
    new THREE.Vector2(0.43, 1.72),
    new THREE.Vector2(0.36, 1.88),
    new THREE.Vector2(0.15, 1.98),
  ];
  heroGroup.add(new THREE.Mesh(track(new THREE.LatheGeometry(coatProfile, 30)), coatMat));
  const hemFur = new THREE.Mesh(track(new THREE.TorusGeometry(0.49, 0.048, 8, 26)).rotateX(Math.PI / 2), furTrimMat);
  hemFur.position.y = 0.34;
  heroGroup.add(hemFur);

  // Layered shearling-trimmed winter shoulder mantle / double capelet!
  const capeProfile = [
    new THREE.Vector2(0.58, 1.36),
    new THREE.Vector2(0.5, 1.62),
    new THREE.Vector2(0.41, 1.82),
    new THREE.Vector2(0.17, 1.96),
  ];
  heroGroup.add(new THREE.Mesh(track(new THREE.LatheGeometry(capeProfile, 26)), capeMat));
  const capeFur = new THREE.Mesh(track(new THREE.TorusGeometry(0.57, 0.042, 7, 26)).rotateX(Math.PI / 2), furTrimMat);
  capeFur.position.y = 1.37;
  heroGroup.add(capeFur);

  // Wide stitched leather belt, ornate brass buckle & hanging travel satchel
  const belt = new THREE.Mesh(track(new THREE.TorusGeometry(0.31, 0.042, 8, 24)).rotateX(Math.PI / 2), beltMat);
  belt.position.y = 1.24;
  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.11, 0.05)), brassMat);
  buckle.position.set(0, 1.24, -0.32);
  const satchel = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.24, 0.14)), beltMat);
  satchel.position.set(-0.34, 1.02, 0.08);
  satchel.rotation.z = 0.14;
  const satchelClasp = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.06, 0.04)), brassMat);
  satchelClasp.position.set(-0.34, 1.04, 0.0);
  heroGroup.add(belt, buckle, satchel, satchelClasp);

  // Detailed knee-high laced winter boots with soles & fur cuffs
  const legGeo = track(new THREE.CylinderGeometry(0.108, 0.092, 0.56, 12));
  const bootGeo = track(new THREE.BoxGeometry(0.18, 0.13, 0.34));
  const soleGeo = track(new THREE.BoxGeometry(0.2, 0.045, 0.36));
  const bootCuffGeo = track(new THREE.TorusGeometry(0.105, 0.032, 6, 12)).rotateX(Math.PI / 2);
  [-0.155, 0.155].forEach((lx) => {
    const leg = new THREE.Mesh(legGeo, bootMat);
    leg.position.set(lx, 0.28, 0);
    const cuff = new THREE.Mesh(bootCuffGeo, furTrimMat);
    cuff.position.set(lx, 0.38, 0);
    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(lx, 0.08, -0.05);
    const sole = new THREE.Mesh(soleGeo, beltMat);
    sole.position.set(lx, 0.02, -0.05);
    heroGroup.add(leg, cuff, boot, sole);
  });

  // Sculpted peaked winter hood with shearling face-trim rim
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.195, 22, 16)), coatMat);
  head.position.set(0, 2.16, 0);
  const hood = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.255, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.72)),
    capeMat
  );
  hood.position.set(0, 2.18, 0.04);
  hood.rotation.x = -0.25;
  const hoodFur = new THREE.Mesh(track(new THREE.TorusGeometry(0.21, 0.036, 7, 18)), furTrimMat);
  hoodFur.position.set(0, 2.14, -0.14);
  hoodFur.rotation.x = 0.25;
  heroGroup.add(head, hood, hoodFur);

  // Articulated arms with shearling cuffs & warm leather gloves
  const armGeo = track(new THREE.CylinderGeometry(0.095, 0.078, 0.72, 12));
  armGeo.translate(0, -0.32, 0);
  const armCuffGeo = track(new THREE.TorusGeometry(0.085, 0.028, 6, 12)).rotateX(Math.PI / 2);
  const gloveGeo = track(new THREE.SphereGeometry(0.082, 10, 8));

  const armL = new THREE.Mesh(armGeo, coatMat);
  armL.position.set(-0.42, 1.72, 0);
  armL.rotation.z = -0.22;
  const cuffL = new THREE.Mesh(armCuffGeo, furTrimMat);
  cuffL.position.set(-0.56, 1.12, 0);
  const gloveL = new THREE.Mesh(gloveGeo, bootMat);
  gloveL.position.set(-0.58, 1.05, 0);

  // Carved wooden walking staff tipped in brass in left hand!
  const staff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.026, 2.38, 8)), beltMat);
  staff.position.set(-0.62, 1.19, -0.02);
  staff.rotation.z = 0.08;
  const staffTip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.032, 0.14, 8)), brassMat);
  staffTip.position.set(-0.71, 2.34, -0.02);
  const staffOrb = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 8, 6)), brassMat);
  staffOrb.position.set(-0.72, 2.44, -0.02);

  const armR = new THREE.Mesh(armGeo, coatMat);
  armR.position.set(0.42, 1.72, 0.04);
  armR.rotation.z = 0.62;
  armR.rotation.x = -0.2;
  const gloveR = new THREE.Mesh(gloveGeo, bootMat);
  gloveR.position.set(0.76, 1.38, 0.15);
  heroGroup.add(armL, cuffL, gloveL, staff, staffTip, staffOrb, armR, gloveR);

  // Detailed 4-bar wrought-iron caged oil lantern with bail handle, finial & glowing wick
  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0.78, 1.24, 0.16);
  const lCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.12, 0.1, 6)), bootMat);
  lCap.position.y = 0.13;
  const lFinial = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 6, 6)), brassMat);
  lFinial.position.y = 0.2;
  const lHandle = new THREE.Mesh(track(new THREE.TorusGeometry(0.095, 0.012, 5, 12, Math.PI)), brassMat);
  lHandle.position.y = 0.16;
  const lBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.115, 0.045, 6)), bootMat);
  lBase.position.y = -0.1;
  const lGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.072, 0.068, 0.19, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xffd682 }))
  );
  const barGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.21, 5));
  for (let b = 0; b < 4; b++) {
    const ba = (b / 4) * Math.PI * 2 + Math.PI / 4;
    const bar = new THREE.Mesh(barGeo, bootMat);
    bar.position.set(Math.cos(ba) * 0.088, 0.01, Math.sin(ba) * 0.088);
    lanternGroup.add(bar);
  }
  const lSprite = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.48,
      })
    )
  );
  lSprite.scale.set(1.12, 1.12, 1);
  lanternGroup.add(lCap, lFinial, lHandle, lBase, lGlass, lSprite);
  heroGroup.add(lanternGroup);

  const scarfCol = new THREE.Mesh(track(new THREE.TorusGeometry(0.195, 0.06, 8, 22)).rotateX(Math.PI / 2), scarfMat);
  scarfCol.position.set(0, 1.92, 0);
  const scarfTailGeo = track(new THREE.PlaneGeometry(0.2, 0.98, 1, 10));
  scarfTailGeo.translate(0, -0.49, 0);
  const scarfTail = new THREE.Mesh(
    scarfTailGeo,
    track(new THREE.MeshBasicMaterial({ color: 0x7a1a28, side: THREE.DoubleSide }))
  );
  scarfTail.position.set(-0.08, 1.89, 0.16);
  heroGroup.add(scarfCol, scarfTail);
  valleyGroup.add(heroGroup);

  // Twin extruded 3D audio-reactive ribbons (restrained opacity so typography pops clearly!)
  const build3DRibbon = (colHex: number, zPos: number, phaseOffset: number, yBase: number) => {
    const segs = 128;
    const width = 44.0;
    const height = 0.24;
    const geo = track(new THREE.PlaneGeometry(width, height, segs, 1));
    const mat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(colHex) },
          uOpacity: { value: 0 },
          uPulse: { value: 0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uOpacity;
          uniform float uPulse;
          varying vec2 vUv;
          void main() {
            float dy = abs(vUv.y - 0.5) * 2.0;
            float core = exp(-dy * dy * 16.0);
            float halo = exp(-dy * dy * 3.0) * 0.28;
            float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
            vec3 c = mix(uColor, vec3(1.0, 0.98, 0.92), core * 0.55);
            float a = (core * 0.78 + halo * (0.7 + uPulse * 0.2)) * edge * uOpacity;
            if (a <= 0.004) discard;
            gl_FragColor = vec4(c, a);
          }
        `,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, yBase, zPos);
    valleyGroup.add(mesh);
    return { geo, mat, mesh, segs, width, height, phaseOffset };
  };
  const goldRibbon = build3DRibbon(0xffbc54, -5.2, 0.0, 1.95);
  const frostRibbon = build3DRibbon(0x88bfff, -5.7, 2.35, 1.82);

  // ── 3. WORLD B — MIDNIGHT ALPINE VILLAGE SQUARE (Fast Normal-Mapped Cobblestone + Carolers + Lamps!) ──
  const cobbleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7e94b8,
      map: cobblePbr.map,
      normalMap: cobblePbr.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: cobblePbr.roughnessMap,
      roughness: 0.48,
      metalness: 0.22,
      transparent: true,
      opacity: 1,
    })
  );
  const villageFloorGeo = track(new THREE.PlaneGeometry(86, 72, 20, 20));
  villageFloorGeo.rotateX(-Math.PI / 2);
  const villageFloor = new THREE.Mesh(villageFloorGeo, cobbleMat);
  villageFloor.position.set(0, -0.1, -10);
  villageFloor.receiveShadow = true;
  villageGroup.add(villageFloor);

  // Decorated Village Square Centerpiece Christmas Tree + 5 coordinated swaying village carolers!
  const centerTree = buildVillageCenterTree(snowPbr, warmGlowTex, track);
  centerTree.position.set(0, -0.12, -11.5);
  villageGroup.add(centerTree);

  const carolersObj = buildVillageCarolersGroup(warmGlowTex, track);
  villageGroup.add(carolersObj.group);

  // 3 detailed architectural Alpine chalets with chimney smoke curls
  const chSpecs: [number, number, number, number][] = [
    [-6.2, -9.4, 0.44, 1.24],
    [6.6, -10.8, -0.46, 1.1],
    [0.5, -22.5, 0.04, 0.96],
  ];
  chSpecs.forEach(([cx, cz, ry, sc]) => {
    const ch = buildAlpineChalet(sc, timberPbr, stonePbr, winTex, snowPbr, warmGlowTex, track);
    ch.group.position.set(cx, -0.14, cz);
    ch.group.rotation.y = ry;
    villageGroup.add(ch.group);
    allSmoke.push(
      ...makeSmokeColumn(
        villageGroup,
        ch.group.position.clone().add(ch.chimneyWorldOffset.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ry)),
        4
      )
    );
  });

  // 4 Victorian wrought-iron streetlamps with volumetric amber pools & sagging golden festoon strings
  const lampPositions: [number, number][] = [
    [-3.8, -2.5],
    [4.0, -2.5],
    [-2.6, -7.8],
    [2.8, -7.8],
  ];
  lampPositions.forEach(([lx, lz]) => {
    const lamp = buildStreetLamp(warmGlowTex, warmRayTex, track);
    lamp.position.set(lx, -0.12, lz);
    villageGroup.add(lamp);
  });

  const festoonPairs: [THREE.Vector3, THREE.Vector3][] = [
    [new THREE.Vector3(-3.8, 4.05, -2.5), new THREE.Vector3(4.0, 4.05, -2.5)],
    [new THREE.Vector3(-2.6, 4.05, -7.8), new THREE.Vector3(2.8, 4.05, -7.8)],
    [new THREE.Vector3(-3.8, 4.05, -2.5), new THREE.Vector3(-2.6, 4.05, -7.8)],
    [new THREE.Vector3(4.0, 4.05, -2.5), new THREE.Vector3(2.8, 4.05, -7.8)],
  ];
  const festoonBulbGeo = track(new THREE.SphereGeometry(0.072, 6, 6));
  const festoonBulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffcf72 }));
  festoonPairs.forEach(([a, b]) => {
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.78;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    villageGroup.add(
      new THREE.Line(
        track(new THREE.BufferGeometry().setFromPoints(curve.getPoints(22))),
        track(new THREE.LineBasicMaterial({ color: 0x3b2f24 }))
      )
    );
    for (let k = 1; k < 10; k++) {
      const pt = curve.getPoint(k / 10);
      const bulb = new THREE.Mesh(festoonBulbGeo, festoonBulbMat);
      bulb.position.copy(pt);
      villageGroup.add(bulb);
    }
  });

  // Flanking village snow pines
  [
    [-11.8, -6.5, 1.18],
    [12.0, -7.5, 1.28],
    [-10.2, -16.0, 1.38],
    [10.8, -17.2, 1.22],
  ].forEach(([px, pz, sc], idx) => {
    const pine = new THREE.Group();
    pine.position.set(px, -0.14, pz);
    pine.scale.setScalar(sc);
    const tr = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.24, 1.4, 7)), trunkPbrMat);
    tr.position.y = 0.65;
    pine.add(tr);
    [
      { r: 1.55, h: 2.1, y: 1.65 },
      { r: 1.15, h: 1.85, y: 2.85 },
      { r: 0.78, h: 1.55, y: 3.85 },
    ].forEach((w, wi) => {
      const pg = buildSculptedEvergreenWhorl(w.r, w.h, w.y, 6, idx + wi, track);
      const sg = buildSculptedEvergreenWhorl(w.r * 0.76, w.h * 0.36, w.y + w.h * 0.34, 6, idx + wi, track);
      pine.add(new THREE.Mesh(pg, track(new THREE.MeshStandardMaterial({ color: 0x102e1d, roughness: 0.88 }))));
      pine.add(new THREE.Mesh(sg, pineSnowMat));
    });
    villageGroup.add(pine);
  });

  // ── 4. WORLD C — GOTHIC STONE BELFRY (Normal-Mapped Masonry, Buttresses, Chains, Cathedral God Rays & Twin Bronze Bells!) ──
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x62708a,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      normalScale: new THREE.Vector2(1.2, 1.2),
      roughnessMap: stonePbr.roughnessMap,
      roughness: 0.88,
      metalness: 0.1,
    })
  );
  const belfryOakMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x452c1b,
      map: timberPbr.map,
      normalMap: timberPbr.normalMap,
      roughness: 0.88,
    })
  );

  // Twin Gothic buttressed masonry pillars + snow cornices framing the moonlit starry sky!
  [-4.4, 4.4].forEach((px) => {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 11.8, 1.6)), stoneMat);
    pillar.position.set(px, 3.8, -4.6);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    const buttress = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 7.2, 2.2)), stoneMat);
    buttress.position.set(px + (px < 0 ? -0.85 : 0.85), 2.2, -4.6);
    const cap = new THREE.Mesh(track(new THREE.BoxGeometry(1.98, 0.48, 2.08)), stoneMat);
    cap.position.set(px, 9.6, -4.6);
    const snowCap = new THREE.Mesh(track(new THREE.BoxGeometry(2.04, 0.18, 2.14)), pineSnowMat);
    snowCap.position.set(px, 9.9, -4.6);
    bellsGroup.add(pillar, buttress, cap, snowCap);
  });
  const archBeam = new THREE.Mesh(track(new THREE.BoxGeometry(11.2, 0.96, 1.76)), stoneMat);
  archBeam.position.set(0, 10.05, -4.6);
  const archSnow = new THREE.Mesh(track(new THREE.BoxGeometry(11.3, 0.2, 1.84)), pineSnowMat);
  archSnow.position.set(0, 10.58, -4.6);
  const oakBeam = new THREE.Mesh(track(new THREE.BoxGeometry(8.5, 0.56, 0.66)), belfryOakMat);
  oakBeam.position.set(0, 7.65, -4.6);
  oakBeam.castShadow = true;
  const floorLedge = new THREE.Mesh(track(new THREE.BoxGeometry(12.2, 0.64, 3.4)), stoneMat);
  floorLedge.position.set(0, 1.15, -4.6);
  floorLedge.receiveShadow = true;
  const archCurve = new THREE.TorusGeometry(4.4, 0.5, 12, 32, Math.PI);
  const archMesh = new THREE.Mesh(track(archCurve), stoneMat);
  archMesh.position.set(0, 5.2, -4.6);
  bellsGroup.add(archBeam, archSnow, oakBeam, floorLedge, archMesh);

  // Subtle slanting golden cathedral volumetric shafts through the stone arch
  const bellShaftMat = track(
    new THREE.MeshBasicMaterial({
      map: warmRayTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      opacity: 0.22,
    })
  );
  [-1.95, 1.95].forEach((bx, idx) => {
    const sh = new THREE.Mesh(track(new THREE.PlaneGeometry(3.8, 12.5)), bellShaftMat);
    sh.position.set(bx * 0.6, 5.8, -5.8);
    sh.rotation.z = idx === 0 ? -0.18 : 0.18;
    bellsGroup.add(sh);
  });

  // Twin gleaming brushed-bronze cathedral bells suspended flush from oak beam
  const bellL = buildCathedralBell(track);
  bellL.position.set(-1.95, 7.45, -4.6);
  const bellR = buildCathedralBell(track);
  bellR.position.set(1.95, 7.45, -4.6);
  bellsGroup.add(bellL, bellR);

  // Restrained golden acoustic shock rings radiating on bell strikes
  const bellRings: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; phase: number }[] = [];
  const ringGeo = track(new THREE.RingGeometry(0.9, 1.0, 64));
  [0, 0.5].forEach((ph) => {
    const rMat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uOpacity: { value: 0 } },
        vertexShader: `void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          uniform float uOpacity;
          void main() { gl_FragColor = vec4(vec3(1.0, 0.80, 0.42), uOpacity); }
        `,
      })
    );
    const rMesh = new THREE.Mesh(ringGeo, rMat);
    rMesh.position.set(0, 5.1, -4.5);
    bellsGroup.add(rMesh);
    bellRings.push({ mesh: rMesh, mat: rMat, phase: ph });
  });

  // Subtle rim glow behind bells (significantly toned down so lyrics stay crisp!)
  const bellGlow = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.2,
      })
    )
  );
  bellGlow.position.set(0, 5.2, -5.8);
  bellGlow.scale.set(7.8, 6.2, 1);
  bellsGroup.add(bellGlow);

  // ── 5. WORLD D — MOODY INDIGO 3D STORM CLOUDS & ORNATE SANTA'S SLEIGH ──
  const randCloud = mulberry32(42077);
  const puffGeo = track(new THREE.PlaneGeometry(18, 12));
  const cloudPuffs: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    speed: number;
    spin: number;
  }[] = [];
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2 + (randCloud() - 0.5) * 0.28;
    const rad = 9.4 + randCloud() * 10.5;
    const mat = track(
      new THREE.MeshBasicMaterial({
        map: i % 2 === 0 ? cloudPuffA : cloudPuffB,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
        // Darker deep storm-blue/slate tones so white & champagne-gold climax typography POP!
        color: i % 3 === 0 ? 0x6280ad : 0x3b5278,
      })
    );
    const m = new THREE.Mesh(puffGeo, mat);
    m.position.set(Math.cos(ang) * rad * 1.28, 5.4 + Math.sin(ang) * rad * 0.82, -26 + (i / 18) * 38);
    m.scale.setScalar(1.0 + randCloud() * 1.45);
    m.rotation.z = randCloud() * Math.PI * 2;
    skyGroup.add(m);
    cloudPuffs.push({ mesh: m, mat, speed: 3.1 + randCloud() * 2.4, spin: (randCloud() - 0.5) * 0.08 });
  }

  const sleighObj = buildOrnateSleighTeam(warmGlowTex, track);
  sleighObj.group.position.set(0, 8.2, -9.0);
  sleighObj.group.scale.setScalar(0.98);
  skyGroup.add(sleighObj.group);

  // Subtle moonlight halo behind soaring sleigh (restrained so cloud-stack lyrics pop cleanly!)
  const sleighHalo = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: coolGlowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.24,
      })
    )
  );
  sleighHalo.position.set(0, 8.4, -10.2);
  sleighHalo.scale.set(9.5, 5.5, 1);
  skyGroup.add(sleighHalo);

  // Golden stardust comet trail behind sleigh
  const trailCount = 96;
  const trailPos = new Float32Array(trailCount * 3);
  const trailSeed = new Float32Array(trailCount);
  for (let i = 0; i < trailCount; i++) {
    const f = i / trailCount;
    trailPos[i * 3] = -2.4 - f * 11.2;
    trailPos[i * 3 + 1] = Math.sin(f * 14.0) * 0.3 + (Math.random() - 0.5) * 0.4;
    trailPos[i * 3 + 2] = (Math.random() - 0.5) * 0.65;
    trailSeed[i] = f;
  }
  const trailGeo = track(new THREE.BufferGeometry());
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('aSeed', new THREE.BufferAttribute(trailSeed, 1));
  const trailMat = track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1 },
        uPixelRatio: { value: pixelRatio },
      },
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vA;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 4.0 + aSeed * 18.0) * 0.16;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = (1.0 - aSeed) * (0.45 + 0.55 * sin(uTime * 7.2 + aSeed * 24.0));
          gl_PointSize = clamp((3.4 - aSeed * 2.2) * uPixelRatio * (15.0 / max(4.0, -mv.z)), 1.0, 5.2);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vA;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d2 = dot(c, c);
          if (d2 > 0.25) discard;
          float k = 1.0 - d2 * 4.0;
          gl_FragColor = vec4(vec3(1.0, 0.84, 0.44), k * k * vA * uOpacity * 0.68);
        }
      `,
    })
  );
  sleighObj.group.add(new THREE.Points(trailGeo, trailMat));

  // Distant mountain range peeking far beneath the racing storm clouds for monumental aerial speed!
  const skyPeaks = buildAlpineMountainRange(74, 14, 18, 5511, track);
  skyPeaks.position.y = -11.0;
  skyGroup.add(skyPeaks);

  // ── 6. WORLD E — MONUMENTAL GOTHIC CANDLELIT CATHEDRAL ──
  const cathedralObj = buildIceCathedralSet(stonePbr, roseTex, warmGlowTex, warmRayTex, track);
  cathedralGroup.add(cathedralObj.group);

  // ── 7. WORLD F — MIDNIGHT POLAR EXPRESS VIADUCT ──
  const trainObj = buildPolarExpressSet(stonePbr, snowPbr, warmGlowTex, smokeTex, warmRayTex, track);
  trainSceneGroup.add(trainObj.group);
  const trainPeaks = buildAlpineMountainRange(68, 16, 26, 7742, track);
  trainPeaks.position.y = -3.5;
  trainSceneGroup.add(trainPeaks);

  // ── 8. WORLD G — NORTH POLE CANDLELIT TOY WORKSHOP & HEARTH (NEW!) ──
  const workshopObj = buildWorkshopHearthSet(timberPbr, stonePbr, warmGlowTex, track);
  workshopGroup.add(workshopObj.group);

  // ── 9. WORLD H — FROZEN STARLIT MIRROR LAKE & AURORA ICE BRIDGE ──
  const bridgeObj = buildAuroraBridgeSet(stonePbr, snowPbr, warmGlowTex, track);
  bridgeGroup.add(bridgeObj.group);
  const bridgePeaks = buildAlpineMountainRange(70, 14, 24, 9204, track);
  bridgePeaks.position.y = -2.2;
  bridgeGroup.add(bridgePeaks);

  // ── 10. WORLD I — VICTORIAN ICE-SKATING PLAZA & ILLUMINATED CLOCKTOWER ──
  const plazaObj = buildVictorianPlazaSet(stonePbr, cobblePbr, timberPbr, warmGlowTex, track);
  plazaGroup.add(plazaObj.group);
  const plazaPeaks = buildAlpineMountainRange(68, 13, 22, 6108, track);
  plazaPeaks.position.y = -1.8;
  plazaGroup.add(plazaPeaks);

  // ── 11. WORLD J — FLOATING SKY-LANTERN HARBOR & COASTAL LIGHTHOUSE ──
  const lanternsObj = buildLanternHarborSet(stonePbr, snowPbr, warmGlowTex, warmRayTex, track);
  lanternsGroup.add(lanternsObj.group);
  const harborPeaks = buildAlpineMountainRange(74, 15, 22, 3319, track);
  harborPeaks.position.y = -2.5;
  lanternsGroup.add(harborPeaks);

  // ── 12. WORLD K — BRASS STARLIGHT OBSERVATORY & ROTATING CELESTIAL ORRERY ──
  const observatoryObj = buildObservatoryOrrerySet(stonePbr, timberPbr, warmGlowTex, track);
  observatoryGroup.add(observatoryObj.group);

  // ── 13. WORLD L — ROYAL ALPINE CASTLE COURTYARD & FLAMING BRAZIERS ──
  const overlookObj = buildCastleCourtyardSet(stonePbr, snowPbr, warmGlowTex, track);
  overlookGroup.add(overlookObj.group);
  const castlePeaks = buildAlpineMountainRange(72, 17, 28, 4490, track);
  castlePeaks.position.y = -2.4;
  overlookGroup.add(castlePeaks);

  const updateRibbon = (
    rib: ReturnType<typeof build3DRibbon>,
    elapsed: number,
    amp: number,
    opacity: number,
    pulse: number
  ) => {
    const pos = rib.geo.attributes.position as THREE.BufferAttribute;
    const cols = rib.segs + 1;
    for (let i = 0; i < cols; i++) {
      const u = i / rib.segs;
      const x = (u - 0.5) * rib.width;
      const waveY =
        Math.sin(x * 0.24 + elapsed * 1.12 + rib.phaseOffset) * (0.58 + amp * 0.48) +
        Math.cos(x * 0.13 - elapsed * 0.64 + rib.phaseOffset * 0.6) * 0.28;
      const curveZ = Math.cos((u - 0.5) * Math.PI) * -1.8;
      pos.setXYZ(i, x, waveY + rib.height * 0.5, curveZ);
      pos.setXYZ(i + cols, x, waveY - rib.height * 0.5, curveZ);
    }
    pos.needsUpdate = true;
    rib.mat.uniforms.uOpacity.value = opacity;
    rib.mat.uniforms.uPulse.value = pulse;
  };

  let sceneEnvAttached: THREE.Scene | null = null;

  const update = (
    elapsed: number,
    dt: number,
    winterMix: number,
    outroMix: number,
    activeChapter: WorldChapter,
    beatPulse: number,
    kickPulse: number,
    vocalCrescendo: number,
    bass: number,
    mid: number,
    treble: number
  ) => {
    root.visible = winterMix > 0.01 && activeChapter !== 'tree';
    if (!root.visible) return;

    // Bind RoomEnvironment onto parent scene at controlled intensity (metallic sheen WITHOUT killing shadows!)
    if (root.parent && root.parent instanceof THREE.Scene && sceneEnvAttached !== root.parent) {
      root.parent.environment = envTex;
      if ('environmentIntensity' in root.parent) {
        (root.parent as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.34;
      }
      sceneEnvAttached = root.parent;
    }

    const safeDt = Math.min(0.08, Math.max(0.001, dt));
    const goldPulse = Math.min(1.0, kickPulse * 0.9 + vocalCrescendo * 0.72);
    const ribbonAmp = Math.min(1.8, bass * 0.85 + mid * 0.55 + treble * 0.25 + kickPulse * 0.45);
    const modeIdx =
      activeChapter === 'valley'
        ? 0
        : activeChapter === 'village' || activeChapter === 'plaza'
          ? 1
          : activeChapter === 'bells' || activeChapter === 'cathedral' || activeChapter === 'overlook'
            ? 2
            : 3;

    // Golden warm firelight pools swell dynamically on EVERY kick drum & vocal crescendo!
    villageWarmLight.intensity = activeChapter === 'village' ? 16 + goldPulse * 10 : 0;
    villageTreeLight.intensity = activeChapter === 'village' ? 10 + goldPulse * 8 : 0;
    belfryWarmLight.intensity = activeChapter === 'bells' ? (19 + goldPulse * 12) * winterMix : 0;
    travelerLanternLight.intensity = activeChapter === 'valley' ? 9 + goldPulse * 7 : 0;
    cathedralWarmLight.intensity = activeChapter === 'cathedral' ? 19 + goldPulse * 12 : 0;
    cathedralAltarLight.intensity = activeChapter === 'cathedral' ? 15 + goldPulse * 9 : 0;
    trainWarmLight.intensity = activeChapter === 'train' ? 16 + goldPulse * 10 : 0;
    workshopFireLight.intensity =
      activeChapter === 'workshop' ? 24 + Math.sin(elapsed * 9.5) * 3.5 + goldPulse * 10 : 0;
    workshopCeilingLight.intensity = activeChapter === 'workshop' ? 13 + goldPulse * 6 : 0;
    bridgeWarmLight.intensity = activeChapter === 'bridge' ? 15 + goldPulse * 8 : 0;
    bridgeCoolLight.intensity = activeChapter === 'bridge' ? 13 + goldPulse * 6 : 0;
    plazaWarmLight.intensity = activeChapter === 'plaza' ? 20 + goldPulse * 10 : 0;
    plazaClockLight.intensity = activeChapter === 'plaza' ? 14 + goldPulse * 8 : 0;
    lanternHarborLight.intensity = activeChapter === 'lanterns' ? 20 + goldPulse * 9 : 0;
    lighthouseLight.intensity = activeChapter === 'lanterns' ? 16 + goldPulse * 8 : 0;
    observatoryWarmLight.intensity = activeChapter === 'observatory' ? 22 + goldPulse * 10 : 0;
    observatoryCoolLight.intensity = activeChapter === 'observatory' ? 11 + goldPulse * 6 : 0;
    overlookWarmLight.intensity =
      activeChapter === 'overlook' ? 22 + Math.sin(elapsed * 8.2) * 3.2 + goldPulse * 10 : 0;
    overlookKeepLight.intensity = activeChapter === 'overlook' ? 16 + goldPulse * 8 : 0;

    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uOpacity.value = winterMix;
    skyMat.uniforms.uOutroMix.value = outroMix;
    skyMat.uniforms.uMode.value = modeIdx;
    skyMat.uniforms.uPulse.value = goldPulse;

    dustMat.uniforms.uTime.value = elapsed;
    dustMat.uniforms.uOpacity.value = winterMix * (0.44 + goldPulse * 0.34);
    dustMat.uniforms.uKick.value = kickPulse;
    dustMat.uniforms.uVocal.value = vocalCrescendo;

    valleyGroup.visible = activeChapter === 'valley';
    villageGroup.visible = activeChapter === 'village';
    bellsGroup.visible = activeChapter === 'bells';
    skyGroup.visible = activeChapter === 'skyflight';
    cathedralGroup.visible = activeChapter === 'cathedral';
    trainSceneGroup.visible = activeChapter === 'train';
    workshopGroup.visible = activeChapter === 'workshop';
    bridgeGroup.visible = activeChapter === 'bridge';
    plazaGroup.visible = activeChapter === 'plaza';
    lanternsGroup.visible = activeChapter === 'lanterns';
    observatoryGroup.visible = activeChapter === 'observatory';
    overlookGroup.visible = activeChapter === 'overlook';

    // Animate rising curling chimney smoke puffs
    for (let i = 0; i < allSmoke.length; i++) {
      const s = allSmoke[i];
      const life = (elapsed * s.speed + s.phase) % 1.0;
      s.sprite.position.set(
        s.origin.x + Math.sin(elapsed * 0.8 + i) * 0.35 + life * s.drift * 1.4,
        s.origin.y + life * 4.8,
        s.origin.z + life * 0.45
      );
      const sc = 0.5 + life * 2.1;
      s.sprite.scale.set(sc, sc, 1);
      (s.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * 0.24 * winterMix;
    }

    if (valleyGroup.visible) {
      snowTerrainMat.opacity = winterMix;
      pinePbrMat.opacity = winterMix;
      pineSnowMat.opacity = winterMix * 0.94;
      trunkPbrMat.opacity = winterMix;

      mistSprites.forEach((m, idx) => {
        m.mesh.position.x = m.baseX + Math.sin(elapsed * 0.14 * m.speed + idx) * 4.5;
        m.mat.opacity = 0.16 * winterMix;
      });

      coatMat.uniforms.uOpacity.value = winterMix;
      coatMat.uniforms.uPulse.value = beatPulse;
      capeMat.uniforms.uOpacity.value = winterMix;
      capeMat.uniforms.uPulse.value = beatPulse;
      furTrimMat.uniforms.uOpacity.value = winterMix;
      beltMat.uniforms.uOpacity.value = winterMix;
      brassMat.uniforms.uOpacity.value = winterMix;
      scarfMat.uniforms.uOpacity.value = winterMix;
      bootMat.uniforms.uOpacity.value = winterMix;

      heroGroup.rotation.y = Math.sin(elapsed * 0.38) * 0.04;
      lanternGroup.rotation.z = Math.sin(elapsed * 1.45) * 0.08;
      const sPos = scarfTailGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sPos.count; i++) {
        const row = Math.floor(i / 2) / 10;
        const side = i % 2 === 0 ? -0.095 : 0.095;
        const waveX = side - row * 0.32 + Math.sin(elapsed * 3.1 - row * 4.5) * 0.14 * row;
        const waveZ = 0.04 + row * 0.38 + Math.cos(elapsed * 2.4 - row * 3.8) * 0.09 * row;
        sPos.setXYZ(i, waveX, -row * 0.88, waveZ);
      }
      sPos.needsUpdate = true;

      updateRibbon(goldRibbon, elapsed, ribbonAmp * (1 - outroMix * 0.5), winterMix * 0.78, beatPulse);
      updateRibbon(frostRibbon, elapsed, ribbonAmp * 0.92 * (1 - outroMix * 0.5), winterMix * 0.72, beatPulse);
    }

    if (villageGroup.visible) {
      cobbleMat.opacity = winterMix;
      pineSnowMat.opacity = winterMix * 0.94;
      trunkPbrMat.opacity = winterMix;
      // Coordinated semicircle carolers swaying gracefully in rhythmic harmony!
      carolersObj.figures.forEach((f, idx) => {
        const ph = elapsed * 2.7 + idx * 0.55;
        f.rotation.z = Math.sin(ph) * (0.045 + beatPulse * 0.025);
        f.position.y = -0.1 + Math.abs(Math.sin(ph)) * 0.04;
      });
    }

    if (cathedralGroup.visible) {
      cathedralObj.roseMesh.rotation.z = elapsed * 0.05;
      cathedralObj.chandeliers.forEach((ch, idx) => {
        ch.rotation.z = Math.sin(elapsed * 0.65 + idx * 1.8) * 0.028;
        ch.rotation.x = Math.cos(elapsed * 0.5 + idx) * 0.015;
      });
      cathedralObj.altarFlames.forEach((fl, idx) => {
        const flick = 0.9 + Math.sin(elapsed * 11.0 + idx * 2.1) * 0.14 + goldPulse * 0.18;
        fl.scale.set(0.38 * flick, 0.48 * flick, 1);
      });
      cathedralObj.candles.forEach((c) => {
        const bob = Math.sin(elapsed * c.speed + c.phase) * 0.35;
        const rise = ((elapsed * 0.22 + c.phase) % 1.0) * 1.4;
        c.mesh.position.set(c.basePos.x, c.basePos.y + bob + rise * 0.6, c.basePos.z);
        c.mesh.rotation.y = elapsed * 0.4 + c.phase;
      });
    }

    if (workshopGroup.visible) {
      workshopObj.flames.forEach((f, i) => {
        const flick = 0.88 + Math.sin(elapsed * (9.5 + i * 2.3) + f.phase) * 0.16 + goldPulse * 0.24;
        f.sprite.position.y = f.baseY + Math.sin(elapsed * 7.2 + f.phase) * 0.08;
        f.sprite.scale.set((i === 1 ? 1.15 : 0.85) * flick, (i === 1 ? 1.5 : 1.12) * flick, 1);
      });
      workshopObj.sparks.forEach((s) => {
        const life = (elapsed * s.speed + s.phase) % 1.0;
        s.sprite.position.set(
          s.originX + Math.sin(elapsed * 3.8 + s.phase * 12) * 0.18,
          0.65 + life * 1.65,
          -6.18
        );
        (s.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * 0.72 * winterMix;
      });
      workshopObj.lantern.rotation.z = Math.sin(elapsed * 0.9) * 0.045;
    }

    if (bridgeGroup.visible) {
      bridgeObj.waterMat.uniforms.uTime.value = elapsed;
      bridgeObj.auroraMeshes.forEach((a) => {
        a.mat.uniforms.uTime.value = elapsed + a.phase;
        a.mat.uniforms.uOpacity.value = (0.48 + goldPulse * 0.16) * winterMix;
      });
      bridgeObj.shootingStars.forEach((st) => {
        const cycle = (elapsed * st.speed + st.phase) % 1.0;
        const active = cycle < 0.28;
        st.mesh.visible = active;
        if (active) {
          const p = cycle / 0.28;
          st.mesh.position.set(-18 + p * 36, st.startY - p * 4.5, -24);
          (st.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.78 * winterMix;
        }
      });
    }

    if (plazaGroup.visible) {
      // Animated clock hands sweeping softly toward midnight
      plazaObj.minuteHand.rotation.z = -elapsed * 0.08;
      plazaObj.hourHand.rotation.z = -0.35 - elapsed * 0.008;
      // 4 skaters gliding smoothly along oval loops tangent to velocity
      plazaObj.skaters.forEach((s) => {
        const a = elapsed * s.speed + s.phase;
        const x = Math.cos(a) * s.rx;
        const z = -7.8 + Math.sin(a) * s.rz;
        const vx = -Math.sin(a) * s.rx * s.speed;
        const vz = Math.cos(a) * s.rz * s.speed;
        s.root.position.set(x, 0, z);
        s.root.rotation.y = Math.atan2(vx, vz);
        s.root.rotation.z = Math.sin(a * 2.0) * 0.08;
      });
    }

    if (lanternsGroup.visible) {
      lanternsObj.waterMat.uniforms.uTime.value = elapsed;
      // Sweeping dual lighthouse beacon beam & gently bobbing harbor rowboat
      lanternsObj.beaconGroup.rotation.y = elapsed * 0.42;
      lanternsObj.rowboat.position.y = 0.08 + Math.sin(elapsed * 1.45) * 0.07;
      lanternsObj.rowboat.rotation.z = Math.sin(elapsed * 1.15) * 0.055;
      lanternsObj.rowboat.rotation.x = Math.cos(elapsed * 0.9) * 0.03;
      // 48 paper sky lanterns rising gracefully into the starry fjord sky
      lanternsObj.skyLanterns.forEach((l) => {
        const life = (elapsed * l.speed + l.phase) % 1.0;
        l.mesh.position.set(
          l.baseX + Math.sin(elapsed * 0.55 + l.phase * 14.0) * 1.1 + life * l.drift,
          0.9 + life * 13.5,
          l.baseZ + Math.cos(elapsed * 0.4 + l.phase * 10.0) * 0.6
        );
      });
    }

    if (observatoryGroup.visible) {
      observatoryObj.orreryGroup.rotation.y = elapsed * 0.14;
      observatoryObj.rings.forEach((r, idx) => {
        r.rotation.x += safeDt * (0.14 + idx * 0.06) * (idx % 2 === 0 ? 1 : -1);
        r.rotation.y += safeDt * (0.1 + idx * 0.05);
      });
      observatoryObj.planets.forEach((pl) => {
        pl.pivot.rotation.y = elapsed * pl.speed;
      });
    }

    if (overlookGroup.visible) {
      overlookObj.brazierFlames.forEach((fl, i) => {
        const flick = 0.88 + Math.sin(elapsed * (9.0 + i * 1.9) + fl.phase) * 0.16 + goldPulse * 0.24;
        fl.sprite.position.y = fl.baseY + Math.sin(elapsed * 6.5 + fl.phase) * 0.06;
        fl.sprite.scale.set(1.35 * flick, 1.85 * flick, 1);
      });
    }

    if (trainSceneGroup.visible) {
      // Train glides smoothly left-to-right across the moonlit viaduct with spinning spoked wheels & live coupling rods!
      const cycle = ((elapsed * 4.4) % 48.0) - 24.0;
      trainObj.trainGroup.position.x = cycle;
      const wheelSpin = -elapsed * 7.8;
      for (let w = 0; w < trainObj.wheels.length; w++) {
        trainObj.wheels[w].rotation.z = wheelSpin;
      }
      for (let r = 0; r < trainObj.couplingRods.length; r++) {
        const rod = trainObj.couplingRods[r];
        rod.position.x = 1.78 + Math.cos(wheelSpin) * 0.14;
        rod.position.y = 0.48 + Math.sin(wheelSpin) * 0.1;
      }
      trainObj.steamPuffs.forEach((p, idx) => {
        const life = (elapsed * 1.2 + p.phase) % 1.0;
        p.sprite.position.set(3.55 - life * 11.8 - idx * 0.15, 2.95 + life * 4.2, (idx % 2 === 0 ? 1 : -1) * life * 0.35);
        const sc = 0.8 + life * 3.5;
        p.sprite.scale.set(sc, sc * 0.82, 1);
        (p.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(life * Math.PI) * 0.36 * winterMix;
      });
    }

    if (bellsGroup.visible) {
      const swing = Math.sin(elapsed * 3.65) * (0.42 + beatPulse * 0.15);
      bellL.rotation.z = swing;
      bellR.rotation.z = -swing * 0.94;
      bellShaftMat.opacity = 0.22 * winterMix;
      (bellGlow.material as THREE.SpriteMaterial).opacity = 0.2 * winterMix;
      bellRings.forEach((r) => {
        const life = (elapsed * 0.72 + r.phase) % 1.0;
        r.mesh.scale.setScalar(1.2 + life * 9.5);
        r.mat.uniforms.uOpacity.value = (1 - life) * (1 - life) * (0.18 + beatPulse * 0.14) * winterMix;
      });
    }

    if (skyGroup.visible) {
      for (let i = 0; i < cloudPuffs.length; i++) {
        const c = cloudPuffs[i];
        c.mesh.position.z += c.speed * safeDt * (1 + beatPulse * 0.2);
        if (c.mesh.position.z > 13.5) c.mesh.position.z -= 38;
        c.mesh.rotation.z += c.spin * safeDt;
        const fade =
          THREE.MathUtils.smoothstep(c.mesh.position.z, -26, -15) *
          (1 - THREE.MathUtils.smoothstep(c.mesh.position.z, 7.5, 13.5));
        c.mat.opacity = winterMix * 0.68 * fade;
      }

      sleighObj.mats.forEach((m) => {
        m.uniforms.uOpacity.value = winterMix;
        m.uniforms.uPulse.value = beatPulse;
      });
      trailMat.uniforms.uTime.value = elapsed;
      trailMat.uniforms.uOpacity.value = winterMix;

      const sx = Math.sin(elapsed * 0.48) * 3.4;
      const sy = 8.45 + Math.cos(elapsed * 1.05) * 0.48;
      sleighObj.group.position.x = sx;
      sleighObj.group.position.y = sy;
      sleighObj.group.rotation.z = Math.cos(elapsed * 0.48) * 0.08;
      sleighObj.group.rotation.y = Math.sin(elapsed * 0.48) * 0.14;
      sleighHalo.position.x = sx;
      sleighHalo.position.y = sy;
      sleighObj.santaUpper.rotation.z = Math.sin(elapsed * 2.1) * 0.045;
      sleighObj.reindeer.forEach((rd, idx) => {
        const phase = elapsed * 5.6 + idx * 0.85;
        const stride = Math.sin(phase);
        rd.root.rotation.z = stride * 0.15;
        rd.root.position.y = 0.62 + stride * 0.14;
        rd.headGroup.rotation.z = -stride * 0.12;
        rd.tail.rotation.z = 1.15 + Math.cos(phase) * 0.18;
        rd.frontLegs[0].rotation.z = 0.65 * Math.sin(phase + 0.25) - 0.18;
        rd.frontLegs[1].rotation.z = 0.65 * Math.sin(phase + 0.85) - 0.18;
        rd.backLegs[0].rotation.z = -0.68 * Math.sin(phase + 0.3) + 0.2;
        rd.backLegs[1].rotation.z = -0.68 * Math.sin(phase + 0.9) + 0.2;
      });
    }
  };

  const setPixelRatio = (pr: number) => {
    trailMat.uniforms.uPixelRatio.value = pr;
    dustMat.uniforms.uPixelRatio.value = pr;
  };

  const prewarm = (parentScene: THREE.Scene, cam: THREE.Camera) => {
    // Bind environment map BEFORE compiling so MeshStandardMaterials never recompile mid-playback at starburst!
    if (sceneEnvAttached !== parentScene) {
      parentScene.environment = envTex;
      if ('environmentIntensity' in parentScene) {
        (parentScene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.34;
      }
      sceneEnvAttached = parentScene;
    }

    const chapterGroups = [
      valleyGroup,
      villageGroup,
      bellsGroup,
      skyGroup,
      cathedralGroup,
      trainSceneGroup,
      workshopGroup,
      bridgeGroup,
      plazaGroup,
      lanternsGroup,
      observatoryGroup,
      overlookGroup,
    ];
    const prevRoot = root.visible;
    const prevStates = chapterGroups.map((g) => g.visible);
    const prevTarget = renderer.getRenderTarget();
    root.visible = true;
    chapterGroups.forEach((g) => {
      g.visible = true;
    });

    // Compile GLSL shaders AND execute one tiny offscreen 64x64 render pass so mobile GPUs
    // eagerly upload ALL VBOs, instanced matrices, CanvasTextures, and mipmaps at boot!
    const warmupRt = new THREE.WebGLRenderTarget(64, 64, {
      depthBuffer: true,
      stencilBuffer: false,
    });
    const prevFrustum: boolean[] = [];
    const meshes: THREE.Object3D[] = [];
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        prevFrustum.push(obj.frustumCulled);
        meshes.push(obj);
        obj.frustumCulled = false;
      }
    });

    renderer.compile(parentScene, cam);
    renderer.setRenderTarget(warmupRt);
    renderer.render(parentScene, cam);
    renderer.setRenderTarget(prevTarget);
    warmupRt.dispose();

    meshes.forEach((obj, idx) => {
      obj.frustumCulled = prevFrustum[idx];
    });
    chapterGroups.forEach((g, idx) => {
      g.visible = prevStates[idx];
    });
    root.visible = prevRoot;
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return { root, update, setPixelRatio, prewarm, dispose };
}
