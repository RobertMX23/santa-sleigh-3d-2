import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createProceduralTextures, type ProceduralTexturePack } from './textures';
import { getValidationMessage, validatePlacement } from './rules';
import type {
  FlightPhase,
  GameScreenState,
  GiftInstance,
  GridCoord,
  PlacedGiftRecord,
  PlacementValidation,
  SleighSpec,
} from './types';

const CELL_SIZE = 1.0;
const DECK_TOP_Y = 0.25;
const SNOW_COUNT = 200;
const TRAIL_COUNT = 180;
const STAR_COUNT = 110;

const _scratchVec = new THREE.Vector3();
const _scratchLocal = new THREE.Vector3();

export interface SleighSceneCallbacks {
  onHoverChange: (coord: GridCoord | null, validation: PlacementValidation | null) => void;
  onAttemptPlace: (coord: GridCoord) => void;
  onTakeoffComplete: () => void;
  onLandingComplete: () => void;
  onWebGLFallback?: () => void;
}

export interface SleighSceneSyncData {
  screenState: GameScreenState;
  spec: SleighSpec;
  levelIndex: number;
  selectedGift: GiftInstance | null;
  placedGifts: PlacedGiftRecord[];
  occupancy: Set<string>;
  currentWeight: number;
  skyTint: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SleighScene {
  private container: HTMLElement;
  private callbacks: SleighSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTexturePack;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  // Scene hierarchy
  private sleighGroup = new THREE.Group();
  private sleighStructureGroup = new THREE.Group();
  private cargoGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private floorRaycastPlane: THREE.Mesh | null = null;
  private contactShadowMesh: THREE.Mesh | null = null;

  // Shared materials & geometries
  private woodMat: THREE.MeshStandardMaterial;
  private darkWoodMat: THREE.MeshStandardMaterial;
  private goldMat: THREE.MeshStandardMaterial;
  private velvetMat: THREE.MeshStandardMaterial;
  private lanternMat: THREE.MeshStandardMaterial;
  private giftCubeGeo = new THREE.BoxGeometry(CELL_SIZE * 0.91, CELL_SIZE * 0.91, CELL_SIZE * 0.91);
  private ribbonXGeo = new THREE.BoxGeometry(CELL_SIZE * 0.93, CELL_SIZE * 0.93, 0.13);
  private ribbonZGeo = new THREE.BoxGeometry(0.13, CELL_SIZE * 0.93, CELL_SIZE * 0.93);
  private bowTorusGeo = new THREE.TorusGeometry(0.1, 0.032, 8, 12);
  private ghostBoxGeo = new THREE.BoxGeometry(CELL_SIZE * 0.93, CELL_SIZE * 0.93, CELL_SIZE * 0.93);
  private ghostEdgesGeo = new THREE.EdgesGeometry(this.ghostBoxGeo);

  // Particles (pooled typed arrays — zero GC)
  private snowGeo: THREE.BufferGeometry;
  private snowSpeeds: Float32Array;
  private trailGeo: THREE.BufferGeometry;
  private trailPos: Float32Array;
  private trailVel: Float32Array;
  private trailLife: Float32Array;
  private trailCursor = 0;

  // Camera state
  private cameraAngleIndex = 0;
  private aspectScale = 1;
  private camPresets = [
    { pos: new THREE.Vector3(6.2, 7.4, 8.6), look: new THREE.Vector3(0, -0.35, 0.2) },
    { pos: new THREE.Vector3(-6.2, 7.4, 8.6), look: new THREE.Vector3(0, -0.35, 0.2) },
    { pos: new THREE.Vector3(0.0, 9.2, 8.8), look: new THREE.Vector3(0, -0.35, 0.15) },
  ];
  private currentCamPos = new THREE.Vector3(6.2, 7.4, 8.6);
  private targetCamPos = new THREE.Vector3(6.2, 7.4, 8.6);
  private currentCamLook = new THREE.Vector3(0, -0.35, 0.2);
  private targetCamLook = new THREE.Vector3(0, -0.35, 0.2);

  // Raycasting & pointer tracking
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private pointerDownPos: { x: number; y: number } | null = null;
  private lastRaycastMs = 0;
  private hoverCell: GridCoord | null = null;

  // Synced state mirror
  private syncData: SleighSceneSyncData;
  private builtLevelIndex = -1;
  private placedMeshMap = new Map<string, THREE.Group>();

  // Flight & animation loop
  private flightPhase: FlightPhase = 'idle';
  private flightTime = 0;
  private elapsedTime = 0;
  private lastFrameMs = 0;
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialData: SleighSceneSyncData,
    callbacks: SleighSceneCallbacks
  ) {
    this.container = container;
    this.syncData = initialData;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0x0b132b, 1);

    const dom = this.renderer.domElement;
    dom.style.display = 'block';
    dom.style.width = '100%';
    dom.style.height = '100%';
    dom.style.touchAction = 'none';
    dom.style.cursor = 'crosshair';
    dom.setAttribute('data-testid', 'sleigh-canvas');
    dom.setAttribute('aria-label', 'Escena 3D del trineo de Santa Claus');
    container.appendChild(dom);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b132b);
    this.scene.fog = new THREE.FogExp2(0x0b132b, 0.026);

    // Studio IBL environment so gold runners & satin ribbons gleam authentically
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(45, 9 / 16, 0.1, 90);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);

    // Procedural textures & PBR materials
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);

    this.woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.woodMap,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.035,
      roughness: 0.34,
      metalness: 0.06,
    });
    this.darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x4a1d0d,
      bumpMap: this.textures.woodBump,
      bumpScale: 0.025,
      roughness: 0.48,
      metalness: 0.06,
    });
    this.goldMat = new THREE.MeshStandardMaterial({
      color: 0xf4c44e,
      roughness: 0.2,
      metalness: 0.88,
    });
    this.velvetMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.82,
      metalness: 0.04,
    });
    this.lanternMat = new THREE.MeshStandardMaterial({
      color: 0xfff3b0,
      emissive: 0xffaa33,
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });

    // Assemble world
    this.setupLighting();
    this.buildWinterEnvironment();

    this.sleighGroup.add(this.sleighStructureGroup);
    this.sleighGroup.add(this.cargoGroup);
    this.sleighGroup.add(this.ghostGroup);
    this.scene.add(this.sleighGroup);

    const { snowGeo, snowSpeeds, trailGeo, trailPos, trailVel, trailLife } = this.buildParticles();
    this.snowGeo = snowGeo;
    this.snowSpeeds = snowSpeeds;
    this.trailGeo = trailGeo;
    this.trailPos = trailPos;
    this.trailVel = trailVel;
    this.trailLife = trailLife;

    this.buildSleighForSpec(initialData.spec, initialData.levelIndex);
    this.syncPlacedGifts(initialData.placedGifts);
    this.handleResize();

    // Snap initial camera cleanly to starting screen framing & render Frame 0 synchronously
    this.applyCameraTarget(0);
    this.currentCamPos.copy(this.targetCamPos);
    this.currentCamLook.copy(this.targetCamLook);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.renderer.render(this.scene, this.camera);

    // Bind events
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Start loop
    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  private setupLighting(): void {
    // Cool winter night sky vs warm snowy bounce
    const hemi = new THREE.HemisphereLight(0x6c8cff, 0x2a1f36, 0.9);
    this.scene.add(hemi);

    // Warm golden workshop directional key light
    const keyLight = new THREE.DirectionalLight(0xffe1b5, 1.45);
    keyLight.position.set(5.5, 11.5, 7.5);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      const d = 7.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    // Cool moonlight rim backlight to carve sleigh silhouette
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rimLight.position.set(-6.5, 7.0, -7.0);
    this.scene.add(rimLight);

    // Warm North Pole hearth fill from left-front
    const hearthFill = new THREE.PointLight(0xff9f43, 1.5, 18);
    hearthFill.position.set(-4.2, 3.6, 4.4);
    this.scene.add(hearthFill);
  }

  private buildWinterEnvironment(): void {
    // Expansive moonlit snowy North Pole launch clearing blending into #0b132b horizon fog
    const snowGroundGeo = new THREE.CircleGeometry(30, 48);
    const snowGroundMat = new THREE.MeshStandardMaterial({
      color: 0x132040,
      roughness: 0.9,
      metalness: 0.05,
    });
    const snowGround = new THREE.Mesh(snowGroundGeo, snowGroundMat);
    snowGround.rotation.x = -Math.PI / 2;
    snowGround.position.y = -0.8;
    snowGround.receiveShadow = true;
    this.scene.add(snowGround);

    // Timber-and-brass circular departure pad raised cleanly above snow (no Z-fighting)
    const padRingGeo = new THREE.RingGeometry(3.35, 3.58, 48);
    const padRingMat = new THREE.MeshBasicMaterial({
      color: 0xf6c453,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const padRing = new THREE.Mesh(padRingGeo, padRingMat);
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = -0.77;
    this.scene.add(padRing);

    // Soft radial contact shadow beneath sleigh
    const shadowGeo = new THREE.PlaneGeometry(6.8, 6.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    this.contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadowMesh.rotation.x = -Math.PI / 2;
    this.contactShadowMesh.position.y = -0.75;
    this.scene.add(this.contactShadowMesh);

    // Stylized snowy evergreen pine ring in the distant perimeter
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2316, roughness: 0.9 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x14383b, roughness: 0.85 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xbfd4f2, roughness: 0.78 });

    const treePositions: [number, number, number][] = [
      [-6.8, -0.8, -6.5],
      [-3.5, -0.8, -8.8],
      [0.4, -0.8, -9.6],
      [4.4, -0.8, -8.2],
      [7.4, -0.8, -5.8],
      [-8.6, -0.8, -2.0],
      [8.5, -0.8, -1.6],
      [-7.2, -0.8, 3.8],
      [7.6, -0.8, 4.2],
    ];

    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 0.9, 8);
    const cone1Geo = new THREE.ConeGeometry(1.15, 1.8, 7);
    const cone2Geo = new THREE.ConeGeometry(0.88, 1.5, 7);
    const capGeo = new THREE.ConeGeometry(0.55, 0.95, 7);

    treePositions.forEach(([tx, ty, tz], idx) => {
      const tree = new THREE.Group();
      const scale = 0.85 + (idx % 3) * 0.18;
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.45;
      tree.add(trunk);

      const tier1 = new THREE.Mesh(cone1Geo, foliageMat);
      tier1.position.y = 1.5;
      tree.add(tier1);

      const tier2 = new THREE.Mesh(cone2Geo, foliageMat);
      tier2.position.y = 2.45;
      tree.add(tier2);

      const cap = new THREE.Mesh(capGeo, snowCapMat);
      cap.position.y = 3.2;
      tree.add(cap);

      tree.position.set(tx, ty, tz);
      tree.scale.setScalar(scale);
      tree.rotation.y = idx * 1.1;
      this.scene.add(tree);
    });

    // Two North Pole brass lantern posts framing the back of the launch pad
    const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.8, 10);
    const capLampGeo = new THREE.ConeGeometry(0.24, 0.22, 6);
    const glassGeo = new THREE.CylinderGeometry(0.14, 0.12, 0.34, 8);
    [
      [-3.8, -4.4],
      [3.8, -4.4],
    ].forEach(([lx, lz]) => {
      const postGroup = new THREE.Group();
      const pole = new THREE.Mesh(postGeo, this.goldMat);
      pole.position.y = 1.4;
      postGroup.add(pole);

      const bulb = new THREE.Mesh(glassGeo, this.lanternMat);
      bulb.position.y = 2.95;
      postGroup.add(bulb);

      const roof = new THREE.Mesh(capLampGeo, this.darkWoodMat);
      roof.position.y = 3.22;
      postGroup.add(roof);

      postGroup.position.set(lx, -0.8, lz);
      this.scene.add(postGroup);
    });

    // Distant night stars
    const starPositions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = Math.random() * Math.PI * 2;
      const r = 18 + Math.random() * 14;
      starPositions[i * 3] = Math.cos(theta) * r;
      starPositions[i * 3 + 1] = 4 + Math.random() * 16;
      starPositions[i * 3 + 2] = Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.22,
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.scene.add(new THREE.Points(starGeo, starMat));
  }

  private buildParticles() {
    // Snow particles
    const snowPositions = new Float32Array(SNOW_COUNT * 3);
    const snowSpeeds = new Float32Array(SNOW_COUNT);
    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 18;
      snowPositions[i * 3 + 1] = Math.random() * 14 - 0.6;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 18;
      snowSpeeds[i] = 0.75 + Math.random() * 1.0;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    const snowMat = new THREE.PointsMaterial({
      size: 0.22,
      map: this.textures.snowParticle,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    snowPoints.frustumCulled = false;
    this.scene.add(snowPoints);

    // Golden trail ring buffer
    const trailPos = new Float32Array(TRAIL_COUNT * 3);
    const trailVel = new Float32Array(TRAIL_COUNT * 3);
    const trailLife = new Float32Array(TRAIL_COUNT);
    for (let i = 0; i < TRAIL_COUNT; i++) {
      trailPos[i * 3 + 1] = -999;
      trailLife[i] = 0;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    const trailMat = new THREE.PointsMaterial({
      size: 0.4,
      map: this.textures.sparkParticle,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const trailPoints = new THREE.Points(trailGeo, trailMat);
    trailPoints.frustumCulled = false;
    this.scene.add(trailPoints);

    return { snowGeo, snowSpeeds, trailGeo, trailPos, trailVel, trailLife };
  }

  private emitSpark(origin: THREE.Vector3, spread = 2.2, upward = -0.6): void {
    const idx = this.trailCursor % TRAIL_COUNT;
    this.trailCursor++;
    this.trailPos[idx * 3] = origin.x + (Math.random() - 0.5) * spread;
    this.trailPos[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.45;
    this.trailPos[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * spread;
    this.trailVel[idx * 3] = (Math.random() - 0.5) * 1.2;
    this.trailVel[idx * 3 + 1] = upward + (Math.random() - 0.5) * 0.8;
    this.trailVel[idx * 3 + 2] = -1.2 + (Math.random() - 0.5) * 1.1;
    this.trailLife[idx] = 1.0;
  }

  private gridToLocalCenter(gx: number, gy: number, gz: number, target: THREE.Vector3): THREE.Vector3 {
    const spec = this.syncData.spec;
    return target.set(
      (gx - (spec.w - 1) / 2) * CELL_SIZE,
      DECK_TOP_Y + gy * CELL_SIZE + CELL_SIZE / 2,
      (gz - (spec.l - 1) / 2) * CELL_SIZE
    );
  }

  private buildSleighForSpec(spec: SleighSpec, levelIndex: number): void {
    if (this.builtLevelIndex === levelIndex) return;
    this.builtLevelIndex = levelIndex;

    // Dispose prior sleigh geometry cleanly
    while (this.sleighStructureGroup.children.length > 0) {
      const child = this.sleighStructureGroup.children.pop()!;
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    }

    const bedW = spec.w * CELL_SIZE + 0.34;
    const bedL = spec.l * CELL_SIZE + 0.34;

    // 1. Primary varnished mahogany cargo deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.24, bedL), this.woodMat);
    deck.position.set(0, DECK_TOP_Y - 0.12, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.sleighStructureGroup.add(deck);

    // 2. Gold trim molding
    const trim = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.08, 0.075, bedL + 0.08), this.goldMat);
    trim.position.set(0, DECK_TOP_Y - 0.04, 0);
    trim.castShadow = true;
    this.sleighStructureGroup.add(trim);

    // 3. Sculpted side rails with gold top caps
    [-1, 1].forEach((side) => {
      const railX = side * (bedW / 2 - 0.06);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, bedL), this.darkWoodMat);
      rail.position.set(railX, DECK_TOP_Y + 0.13, 0);
      rail.castShadow = true;
      this.sleighStructureGroup.add(rail);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, bedL + 0.06), this.goldMat);
      cap.position.set(railX, DECK_TOP_Y + 0.28, 0);
      this.sleighStructureGroup.add(cap);
    });

    // 4. Curved backrest headboard (-Z)
    const back = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.44, 0.14), this.darkWoodMat);
    back.position.set(0, DECK_TOP_Y + 0.22, -bedL / 2 + 0.07);
    back.castShadow = true;
    this.sleighStructureGroup.add(back);

    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.06, 0.07, 0.17), this.goldMat);
    backTrim.position.set(0, DECK_TOP_Y + 0.46, -bedL / 2 + 0.07);
    this.sleighStructureGroup.add(backTrim);

    // 5. Front cockpit & curved nose cowl (+Z)
    const frontZ = bedL / 2 + 0.48;
    const nose = new THREE.Mesh(new THREE.BoxGeometry(bedW * 0.88, 0.48, 0.92), this.woodMat);
    nose.position.set(0, DECK_TOP_Y + 0.1, frontZ);
    nose.castShadow = true;
    nose.receiveShadow = true;
    this.sleighStructureGroup.add(nose);

    const cowlGeo = new THREE.CylinderGeometry(0.32, 0.36, bedW * 0.9, 16);
    cowlGeo.rotateZ(Math.PI / 2);
    const cowl = new THREE.Mesh(cowlGeo, this.darkWoodMat);
    cowl.position.set(0, DECK_TOP_Y + 0.35, frontZ + 0.28);
    cowl.castShadow = true;
    this.sleighStructureGroup.add(cowl);

    // 6. Crimson velvet seat bench
    const seat = new THREE.Mesh(new THREE.BoxGeometry(bedW * 0.56, 0.17, 0.44), this.velvetMat);
    seat.position.set(0, DECK_TOP_Y + 0.42, frontZ - 0.14);
    this.sleighStructureGroup.add(seat);

    // 7. Brass front headlamp lantern + warm point light
    const lanternHousing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.2, 12),
      this.goldMat
    );
    lanternHousing.rotation.x = Math.PI / 2;
    lanternHousing.position.set(0, DECK_TOP_Y + 0.37, frontZ + 0.57);
    this.sleighStructureGroup.add(lanternHousing);

    const lanternBulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), this.lanternMat);
    lanternBulb.position.set(0, DECK_TOP_Y + 0.37, frontZ + 0.65);
    this.sleighStructureGroup.add(lanternBulb);

    const headlight = new THREE.PointLight(0xffb84d, 1.5, 7.5);
    headlight.position.set(0, DECK_TOP_Y + 0.55, frontZ + 0.85);
    this.sleighStructureGroup.add(headlight);

    // 8. Sweeping curved golden runners grounded at snow level (-0.72)
    const runnerX = bedW * 0.44;
    [-runnerX, runnerX].forEach((rx) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(rx, -0.64, -bedL / 2 - 0.26),
        new THREE.Vector3(rx, -0.68, 0),
        new THREE.Vector3(rx, -0.64, frontZ + 0.36),
        new THREE.Vector3(rx, -0.26, frontZ + 0.94),
        new THREE.Vector3(rx, 0.14, frontZ + 0.72),
      ]);
      const runnerMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 26, 0.068, 10, false),
        this.goldMat
      );
      runnerMesh.castShadow = true;
      this.sleighStructureGroup.add(runnerMesh);

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), this.goldMat);
      finial.position.set(rx, 0.14, frontZ + 0.72);
      this.sleighStructureGroup.add(finial);

      [-bedL * 0.32, bedL * 0.28, frontZ].forEach((sz) => {
        const strut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.046, 0.046, 0.74, 8),
          this.goldMat
        );
        strut.position.set(rx, -0.28, sz);
        strut.castShadow = true;
        this.sleighStructureGroup.add(strut);
      });
    });

    // 9. Visible 3D Cargo Grid (W x L x H)
    const gridPoints: number[] = [];
    const minX = (-spec.w / 2) * CELL_SIZE;
    const maxX = (spec.w / 2) * CELL_SIZE;
    const minZ = (-spec.l / 2) * CELL_SIZE;
    const maxZ = (spec.l / 2) * CELL_SIZE;
    const minY = DECK_TOP_Y + 0.025;
    const maxY = DECK_TOP_Y + spec.h * CELL_SIZE;

    for (let x = 0; x <= spec.w; x++) {
      const px = minX + x * CELL_SIZE;
      gridPoints.push(px, minY, minZ, px, minY, maxZ);
    }
    for (let z = 0; z <= spec.l; z++) {
      const pz = minZ + z * CELL_SIZE;
      gridPoints.push(minX, minY, pz, maxX, minY, pz);
    }
    for (let y = 1; y <= spec.h; y++) {
      const py = DECK_TOP_Y + y * CELL_SIZE;
      gridPoints.push(minX, py, minZ, maxX, py, minZ);
      gridPoints.push(maxX, py, minZ, maxX, py, maxZ);
      gridPoints.push(maxX, py, maxZ, minX, py, maxZ);
      gridPoints.push(minX, py, maxZ, minX, py, minZ);
    }
    [
      [minX, minZ],
      [maxX, minZ],
      [maxX, maxZ],
      [minX, maxZ],
    ].forEach(([cx, cz]) => {
      gridPoints.push(cx, minY, cz, cx, maxY, cz);
    });

    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPoints, 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.68,
    });
    this.sleighStructureGroup.add(new THREE.LineSegments(gridGeo, gridMat));

    // Subtle glowing floor target pads (offset >= 0.02 above deck to avoid Z-fighting)
    const tileGeo = new THREE.PlaneGeometry(CELL_SIZE * 0.9, CELL_SIZE * 0.9);
    const tileMat = new THREE.MeshBasicMaterial({
      color: 0xf6c453,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (let gx = 0; gx < spec.w; gx++) {
      for (let gz = 0; gz < spec.l; gz++) {
        const tile = new THREE.Mesh(tileGeo, tileMat);
        tile.rotation.x = -Math.PI / 2;
        this.gridToLocalCenter(gx, 0, gz, _scratchVec);
        tile.position.set(_scratchVec.x, DECK_TOP_Y + 0.022, _scratchVec.z);
        this.sleighStructureGroup.add(tile);
      }
    }

    // Invisible floor raycast plane
    const rayGeo = new THREE.PlaneGeometry(spec.w * CELL_SIZE, spec.l * CELL_SIZE);
    const rayMat = new THREE.MeshBasicMaterial({ visible: false });
    this.floorRaycastPlane = new THREE.Mesh(rayGeo, rayMat);
    this.floorRaycastPlane.rotation.x = -Math.PI / 2;
    this.floorRaycastPlane.position.set(0, DECK_TOP_Y + 0.025, 0);
    this.floorRaycastPlane.userData.isFloor = true;
    this.sleighStructureGroup.add(this.floorRaycastPlane);

    // Update base camera presets smoothly for larger upgraded sleighs
    const zoomScale = 1 + levelIndex * 0.11;
    this.camPresets[0].pos.set(6.2 * zoomScale, 7.4 * zoomScale, 8.6 * zoomScale);
    this.camPresets[1].pos.set(-6.2 * zoomScale, 7.4 * zoomScale, 8.6 * zoomScale);
    this.camPresets[2].pos.set(0.0, 9.2 * zoomScale, 8.8 * zoomScale);
    this.applyCameraTarget(this.elapsedTime);
  }

  private createGiftMeshGroup(record: PlacedGiftRecord): THREE.Group {
    const group = new THREE.Group();
    const paperMat = new THREE.MeshStandardMaterial({
      color: record.color,
      roughness: 0.42,
      metalness: 0.08,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: record.ribbon,
      roughness: 0.22,
      metalness: 0.58,
    });

    record.cells.forEach(([gx, gy, gz], idx) => {
      const localPos = this.gridToLocalCenter(gx, gy, gz, new THREE.Vector3());

      const cube = new THREE.Mesh(this.giftCubeGeo, paperMat);
      cube.position.copy(localPos);
      cube.castShadow = true;
      cube.receiveShadow = true;
      cube.userData.cellCoords = { gx, gy, gz };
      group.add(cube);

      const bandX = new THREE.Mesh(this.ribbonXGeo, ribbonMat);
      bandX.position.copy(localPos);
      bandX.userData.cellCoords = { gx, gy, gz };
      group.add(bandX);

      const bandZ = new THREE.Mesh(this.ribbonZGeo, ribbonMat);
      bandZ.position.copy(localPos);
      bandZ.userData.cellCoords = { gx, gy, gz };
      group.add(bandZ);

      if (idx === 0) {
        const half = (CELL_SIZE * 0.91) / 2;
        const b1 = new THREE.Mesh(this.bowTorusGeo, ribbonMat);
        b1.position.set(localPos.x - 0.08, localPos.y + half + 0.05, localPos.z);
        b1.rotation.y = Math.PI / 4;
        group.add(b1);

        const b2 = new THREE.Mesh(this.bowTorusGeo, ribbonMat);
        b2.position.set(localPos.x + 0.08, localPos.y + half + 0.05, localPos.z);
        b2.rotation.y = -Math.PI / 4;
        group.add(b2);
      }
    });

    group.scale.setScalar(0.84);
    group.userData.popAnim = 0;
    return group;
  }

  private syncPlacedGifts(placedGifts: PlacedGiftRecord[]): void {
    const incomingIds = new Set(placedGifts.map((g) => g.instanceId));

    // Remove undone / cleared gifts
    for (const [id, meshGroup] of this.placedMeshMap.entries()) {
      if (!incomingIds.has(id)) {
        this.cargoGroup.remove(meshGroup);
        meshGroup.traverse((obj) => {
          const mat = (obj as THREE.Mesh).material;
          if (mat && !Array.isArray(mat)) mat.dispose();
        });
        this.placedMeshMap.delete(id);
      }
    }

    // Add newly placed gifts with sparkle feedback
    for (const record of placedGifts) {
      if (!this.placedMeshMap.has(record.instanceId)) {
        const group = this.createGiftMeshGroup(record);
        this.cargoGroup.add(group);
        this.placedMeshMap.set(record.instanceId, group);

        // Emit subtle festive gold sparks on placement
        const [ax, ay, az] = record.cells[0];
        this.gridToLocalCenter(ax, ay, az, _scratchVec);
        _scratchVec.add(this.sleighGroup.position);
        for (let k = 0; k < 8; k++) {
          this.emitSpark(_scratchVec, 0.75, 0.8);
        }
      }
    }
  }

  private clearGhost(): void {
    while (this.ghostGroup.children.length > 0) {
      const obj = this.ghostGroup.children.pop()!;
      const mat = (obj as THREE.Mesh).material;
      if (mat && !Array.isArray(mat)) mat.dispose();
    }
  }

  public updateGhostPreview(): void {
    this.clearGhost();

    if (
      this.syncData.screenState !== 'playing' ||
      this.flightPhase !== 'idle' ||
      !this.hoverCell ||
      !this.syncData.selectedGift
    ) {
      this.callbacks.onHoverChange(null, null);
      return;
    }

    const gift = this.syncData.selectedGift;
    const validation = validatePlacement(
      gift,
      this.hoverCell,
      this.syncData.spec,
      this.syncData.occupancy,
      this.syncData.currentWeight
    );

    const fillMat = new THREE.MeshBasicMaterial({
      color: validation.valid ? 0x22c55e : 0xef4444,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: validation.valid ? 0x86efac : 0xfca5a5,
      transparent: true,
      opacity: 0.95,
    });

    for (const [dx, dy, dz] of gift.cells) {
      const pos = this.gridToLocalCenter(
        this.hoverCell.gx + dx,
        this.hoverCell.gy + dy,
        this.hoverCell.gz + dz,
        new THREE.Vector3()
      );
      const fillMesh = new THREE.Mesh(this.ghostBoxGeo, fillMat);
      fillMesh.position.copy(pos);
      this.ghostGroup.add(fillMesh);

      const edgeLines = new THREE.LineSegments(this.ghostEdgesGeo, edgeMat);
      edgeLines.position.copy(pos);
      this.ghostGroup.add(edgeLines);
    }

    this.callbacks.onHoverChange(this.hoverCell, validation);
  }

  // ==========================================
  // PUBLIC CONTROLLER API FOR REACT
  // ==========================================
  public syncState(data: SleighSceneSyncData): void {
    const prevTint = this.syncData.skyTint;
    this.syncData = data;

    if (prevTint !== data.skyTint) {
      this.scene.background = new THREE.Color(data.skyTint);
      this.scene.fog = new THREE.FogExp2(data.skyTint, 0.026);
      this.renderer.setClearColor(data.skyTint, 1);
    }

    if (this.builtLevelIndex !== data.levelIndex) {
      this.buildSleighForSpec(data.spec, data.levelIndex);
    }

    this.syncPlacedGifts(data.placedGifts);
    this.updateGhostPreview();
  }

  public cycleCameraAngle(): number {
    this.cameraAngleIndex = (this.cameraAngleIndex + 1) % this.camPresets.length;
    this.targetCamPos.copy(this.camPresets[this.cameraAngleIndex].pos);
    this.targetCamLook.copy(this.camPresets[this.cameraAngleIndex].look);
    return this.cameraAngleIndex;
  }

  public startTakeoff(): void {
    this.flightPhase = 'takeoff';
    this.flightTime = 0;
    this.hoverCell = null;
    this.clearGhost();
  }

  public startLanding(): void {
    this.sleighGroup.position.set(0, 6.2, -4.8);
    this.sleighGroup.rotation.set(0.14, 0, 0);
    this.flightPhase = 'landing';
    this.flightTime = 0;
    this.hoverCell = null;
    this.clearGhost();
  }

  public resetToDocked(): void {
    this.flightPhase = 'idle';
    this.flightTime = 0;
    this.sleighGroup.position.set(0, 0, 0);
    this.sleighGroup.rotation.set(0, 0, 0);
    this.hoverCell = null;
    this.clearGhost();
  }

  public nudgeCursor(dx: number, dz: number): void {
    if (this.syncData.screenState !== 'playing' || this.flightPhase !== 'idle') return;
    const spec = this.syncData.spec;
    const current = this.hoverCell ?? { gx: 0, gy: 0, gz: 0 };
    const gx = Math.max(0, Math.min(spec.w - 1, current.gx + dx));
    const gz = Math.max(0, Math.min(spec.l - 1, current.gz + dz));
    // Find lowest open Y at (gx, gz)
    let gy = 0;
    while (gy < spec.h && this.syncData.occupancy.has(`${gx},${gy},${gz}`)) {
      gy++;
    }
    this.hoverCell = { gx, gy: Math.min(spec.h - 1, gy), gz };
    this.updateGhostPreview();
  }

  public placeAtCurrentCursor(): boolean {
    if (this.syncData.screenState !== 'playing' || this.flightPhase !== 'idle') return false;
    if (!this.hoverCell) {
      this.nudgeCursor(0, 0);
    }
    if (this.hoverCell) {
      this.callbacks.onAttemptPlace(this.hoverCell);
      return true;
    }
    return false;
  }

  // ==========================================
  // POINTER EVENTS & RAYCASTING
  // ==========================================
  private updateHoverFromClient(clientX: number, clientY: number, force = false): void {
    if (
      this.syncData.screenState !== 'playing' ||
      this.flightPhase !== 'idle' ||
      !this.floorRaycastPlane
    ) {
      return;
    }

    const now = performance.now();
    if (!force && now - this.lastRaycastMs < 24) return;
    this.lastRaycastMs = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const targets: THREE.Object3D[] = [this.floorRaycastPlane, ...this.cargoGroup.children];
    const hits = this.raycaster.intersectObjects(targets, true);

    if (hits.length === 0) {
      if (this.hoverCell !== null) {
        this.hoverCell = null;
        this.updateGhostPreview();
      }
      return;
    }

    const hit = hits[0];
    const spec = this.syncData.spec;
    let nextCell: GridCoord | null = null;

    if (hit.object.userData.isFloor) {
      _scratchLocal.copy(hit.point);
      this.sleighGroup.worldToLocal(_scratchLocal);
      const gx = Math.floor(_scratchLocal.x / CELL_SIZE + spec.w / 2);
      const gz = Math.floor(_scratchLocal.z / CELL_SIZE + spec.l / 2);
      nextCell = {
        gx: Math.max(0, Math.min(spec.w - 1, gx)),
        gy: 0,
        gz: Math.max(0, Math.min(spec.l - 1, gz)),
      };
    } else if (hit.object.userData.cellCoords && hit.face) {
      const base = hit.object.userData.cellCoords as GridCoord;
      const n = hit.face.normal;
      nextCell = {
        gx: base.gx + Math.round(n.x),
        gy: base.gy + Math.round(n.y),
        gz: base.gz + Math.round(n.z),
      };
    }

    const changed =
      !this.hoverCell ||
      !nextCell ||
      this.hoverCell.gx !== nextCell.gx ||
      this.hoverCell.gy !== nextCell.gy ||
      this.hoverCell.gz !== nextCell.gz;

    if (changed) {
      this.hoverCell = nextCell;
      this.updateGhostPreview();
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.updateHoverFromClient(e.clientX, e.clientY, true);
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.updateHoverFromClient(e.clientX, e.clientY, false);
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.updateHoverFromClient(e.clientX, e.clientY, true);
    if (this.pointerDownPos && this.hoverCell) {
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      if (dist < 20) {
        this.callbacks.onAttemptPlace(this.hoverCell);
      }
    }
    this.pointerDownPos = null;
  };

  private onPointerLeave = (): void => {
    if (!this.pointerDownPos) {
      this.hoverCell = null;
      this.updateGhostPreview();
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onWebGLFallback?.();
  };

  private onContextRestored = (): void => {
    this.handleResize();
  };

  private applyCameraTarget(elapsed: number): void {
    const s = this.aspectScale;
    if (this.syncData.screenState === 'title') {
      const angle = 0.62 + elapsed * 0.22;
      const radius = 9.4 * s;
      this.targetCamPos.set(Math.sin(angle) * radius, 5.4 * s, Math.cos(angle) * radius);
      this.targetCamLook.set(0, 0.2, 0.2);
    } else {
      const preset = this.camPresets[this.cameraAngleIndex];
      this.targetCamPos.copy(preset.pos).multiplyScalar(s);
      this.targetCamLook.copy(preset.look);
      if (this.flightPhase === 'takeoff') {
        this.targetCamLook.y = -0.35 + Math.min(3.8, this.sleighGroup.position.y * 0.38);
      }
    }
  }

  // ==========================================
  // RESIZE & FRAME LOOP (GPU + SOFTWARE WEBGL)
  // ==========================================
  private handleResize(): void {
    const w = this.container.clientWidth || 390;
    const h = this.container.clientHeight || 844;
    this.renderer.setSize(w, h, false);
    const aspect = Math.max(0.4, w / h);
    this.camera.aspect = aspect;
    // Scale camera distance gently on narrow 9:16 viewports so full sleigh + runners always fit
    this.aspectScale = aspect < 0.68 ? Math.min(1.48, (0.68 / aspect) * 0.92) : 1.0;
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.applyCameraTarget(this.elapsedTime);
    if (this.builtLevelIndex !== -1 && !this.disposed) {
      this.currentCamPos.copy(this.targetCamPos);
      this.currentCamLook.copy(this.targetCamLook);
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentCamLook);
      this.renderer.render(this.scene, this.camera);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 90);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    const paused = this.syncData.screenState === 'paused';
    if (!paused) {
      this.elapsedTime += dt;
      this.updateSimulation(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private updateSimulation(dt: number): void {
    const elapsed = this.elapsedTime;

    // 1. Camera damping (title gentle turntable vs playing ergonomic preset)
    this.applyCameraTarget(elapsed);

    const camAlpha = 1 - Math.exp(-5.5 * dt);
    this.currentCamPos.lerp(this.targetCamPos, camAlpha);
    this.currentCamLook.lerp(this.targetCamLook, camAlpha);
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentCamLook);

    // 2. Falling snow update
    const sPos = this.snowGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < SNOW_COUNT; i++) {
      sPos[i * 3 + 1] -= this.snowSpeeds[i] * dt;
      sPos[i * 3] += Math.sin(elapsed * 0.85 + i) * 0.18 * dt;
      if (sPos[i * 3 + 1] < -0.9) {
        sPos[i * 3 + 1] = 12.5;
        sPos[i * 3] = (Math.random() - 0.5) * 18;
        sPos[i * 3 + 2] = (Math.random() - 0.5) * 18;
      }
    }
    this.snowGeo.attributes.position.needsUpdate = true;

    // 3. Golden trail particles update
    let anyTrailActive = false;
    for (let i = 0; i < TRAIL_COUNT; i++) {
      if (this.trailLife[i] > 0) {
        anyTrailActive = true;
        this.trailLife[i] -= dt * 0.92;
        this.trailPos[i * 3] += this.trailVel[i * 3] * dt;
        this.trailPos[i * 3 + 1] += this.trailVel[i * 3 + 1] * dt;
        this.trailPos[i * 3 + 2] += this.trailVel[i * 3 + 2] * dt;
        if (this.trailLife[i] <= 0) {
          this.trailPos[i * 3 + 1] = -999;
        }
      }
    }
    if (anyTrailActive) {
      this.trailGeo.attributes.position.needsUpdate = true;
    }

    // 4. Pop-in spring on placed gifts
    for (const grp of this.placedMeshMap.values()) {
      const anim = (grp.userData.popAnim as number) ?? 1;
      if (anim < 1) {
        const next = Math.min(1, anim + dt * 6.5);
        grp.userData.popAnim = next;
        const s = 0.84 + 0.16 * Math.sin((next * Math.PI) / 2);
        grp.scale.setScalar(s);
      }
    }

    // 5. Sleigh flight kinematics & contact shadow fade
    if (this.flightPhase === 'idle') {
      this.sleighGroup.position.set(0, Math.sin(elapsed * 1.7) * 0.035, 0);
      this.sleighGroup.rotation.set(Math.sin(elapsed * 1.2) * 0.01, 0, 0);
      if (this.contactShadowMesh) {
        (this.contactShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.6;
      }
    } else if (this.flightPhase === 'takeoff') {
      this.flightTime += dt;
      const t = this.flightTime;
      this.sleighGroup.position.y = Math.pow(t, 1.8) * 3.8;
      this.sleighGroup.position.z = Math.pow(t, 1.7) * 4.4;
      this.sleighGroup.rotation.x = -Math.min(0.32, t * 0.25);

      if (this.contactShadowMesh) {
        (this.contactShadowMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0,
          0.6 - t * 0.65
        );
      }

      for (let k = 0; k < 4; k++) {
        _scratchVec.copy(this.sleighGroup.position);
        _scratchVec.y -= 0.35;
        _scratchVec.z -= 0.7;
        this.emitSpark(_scratchVec, 2.3, -0.7);
      }

      if (t >= 1.45) {
        this.flightPhase = 'modal';
        this.callbacks.onTakeoffComplete();
      }
    } else if (this.flightPhase === 'landing') {
      this.flightTime += dt;
      const p = Math.min(1, this.flightTime / 0.85);
      const ease = 1 - Math.pow(1 - p, 3);
      this.sleighGroup.position.set(0, 6.2 * (1 - ease), -4.8 * (1 - ease));
      this.sleighGroup.rotation.set(0.14 * (1 - ease), 0, 0);
      if (this.contactShadowMesh) {
        (this.contactShadowMesh.material as THREE.MeshBasicMaterial).opacity = ease * 0.6;
      }
      this.emitSpark(this.sleighGroup.position, 2.0, -0.4);
      if (p >= 1) {
        this.sleighGroup.position.set(0, 0, 0);
        this.sleighGroup.rotation.set(0, 0, 0);
        this.flightPhase = 'idle';
        this.callbacks.onLandingComplete();
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearGhost();
    this.textures.dispose();
    this.envRenderTarget?.dispose();
    this.giftCubeGeo.dispose();
    this.ribbonXGeo.dispose();
    this.ribbonZGeo.dispose();
    this.bowTorusGeo.dispose();
    this.ghostBoxGeo.dispose();
    this.ghostEdgesGeo.dispose();
    this.snowGeo.dispose();
    this.trailGeo.dispose();
    this.woodMat.dispose();
    this.darkWoodMat.dispose();
    this.goldMat.dispose();
    this.velvetMat.dispose();
    this.lanternMat.dispose();

    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

export { getValidationMessage };
