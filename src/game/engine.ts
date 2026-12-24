import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import {
  AntModel,
  buildAntModel,
  buildEnemyModel,
  buildFernCluster,
  buildMushroomCluster,
  buildResourceNodeModel,
  buildTreeTrunk,
  buildTurretModel,
  EnemyModel,
  TurretModel,
} from './models';
import {
  addResourcesClamped,
  canAfford,
  canUnlockSkill,
  computeModifiers,
  computeScore,
  createInitialChamberLevels,
  evaluateOutcome,
  getChamberUpgradeCost,
  getDayPhase,
  getHatchCost,
  getSunElevation,
  getTurretCost,
  groundHeightAt,
  pickNextWeather,
  planWaveEnemies,
  spendResources,
} from './rules';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  AntCaste,
  CameraView,
  CHAMBER_CONFIGS,
  ChamberId,
  DAY_CYCLE_SECONDS,
  EnemyType,
  FOCUS_LABELS,
  GameMode,
  HudSnapshot,
  PHASE_LABELS,
  PheromoneFocus,
  Resources,
  ResourceType,
  SKILL_NODES,
  TURRET_MAX_SLOTS,
  VICTORY_DAY,
  WEATHER_LABELS,
  WeatherType,
} from './types';

// Scratch objects reused every frame (zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _skyTarget = new THREE.Color();
const _fogTarget = new THREE.Color();
const _sunColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();

const CHAMBERS_ORIGIN = new THREE.Vector3(0, -28, 0);
const BEST_SCORE_KEY = 'ant_world_empery_best_score_v1';
const PARTICLE_POOL_SIZE = 220;
const RAIN_COUNT = 320;
const FIREFLY_COUNT = 48;

interface AntEntity {
  id: number;
  caste: AntCaste;
  model: AntModel;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  gaitPhase: number;
  state: 'idle' | 'to_resource' | 'harvesting' | 'returning' | 'combat' | 'patrol';
  targetNodeId: number | null;
  targetEnemyId: number | null;
  carrying: ResourceType | null;
  carryAmount: number;
  harvestTimer: number;
  attackCooldown: number;
  hitFlash: number;
  patrolAngle: number;
  alive: boolean;
  koTimer: number;
}

interface EnemyEntity {
  id: number;
  type: EnemyType;
  model: EnemyModel;
  x: number;
  yOffset: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  windupTimer: number;
  isWindingUp: boolean;
  flankAngle: number;
  gaitPhase: number;
  hitFlash: number;
  alive: boolean;
  koTimer: number;
  telegraphRing: THREE.Mesh;
}

interface ResourceNode {
  id: number;
  type: ResourceType;
  x: number;
  z: number;
  amount: number;
  maxAmount: number;
  regenTimer: number;
  mesh: THREE.Group;
  baseScale: number;
}

interface TurretEntity {
  id: number;
  slotIndex: number;
  x: number;
  z: number;
  level: number;
  cooldown: number;
  model: TurretModel;
}

interface Projectile {
  active: boolean;
  fromEnemy: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  mesh: THREE.Mesh;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
  gravity: number;
  color: THREE.Color;
}

interface ChamberVisual {
  id: ChamberId;
  group: THREE.Group;
  dynamicProps: THREE.Object3D[];
  light: THREE.PointLight;
  center: THREE.Vector3;
}

const TURRET_SLOTS = [
  { x: 4.5, z: 3.6 },
  { x: -4.5, z: 3.6 },
  { x: 4.8, z: -3.2 },
  { x: -4.8, z: -3.2 },
];

export class AntWorldEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private sound = new SoundEngine();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private pmremGenerator!: THREE.PMREMGenerator;
  private isSoftwareGl = false;

  // Lights
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private entranceLight!: THREE.PointLight;
  private soilMat!: THREE.MeshStandardMaterial;

  // Dynamic worlds
  private terrainMesh!: THREE.Mesh;
  private grassMesh!: THREE.InstancedMesh;
  private beaconGroup!: THREE.Group;
  private rainMesh!: THREE.InstancedMesh;
  private rainPositions!: Float32Array;
  private fireflyMesh!: THREE.InstancedMesh;
  private fireflySeeds!: Float32Array;
  private particleMesh!: THREE.InstancedMesh;
  private particles: PooledParticle[] = [];
  private particleCursor = 0;

  private queenModel!: AntModel;
  private chambers: ChamberVisual[] = [];
  private turretSlotRings: THREE.Mesh[] = [];

  // Entities
  private ants: AntEntity[] = [];
  private enemies: EnemyEntity[] = [];
  private resourceNodes: ResourceNode[] = [];
  private turrets: TurretEntity[] = [];
  private projectiles: Projectile[] = [];
  private nextEntityId = 1;

  // Shared projectile geometry & mats
  private acidGeo = new THREE.SphereGeometry(0.14, 8, 6);
  private acidMatAlly = new THREE.MeshBasicMaterial({ color: 0x92ff47 });
  private acidMatEnemy = new THREE.MeshBasicMaterial({ color: 0xff6b2b });
  private telegraphGeo = new THREE.RingGeometry(0.55, 0.78, 20);
  private telegraphMat = new THREE.MeshBasicMaterial({
    color: 0xff3b24,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Simulation state
  private mode: GameMode = 'title';
  private view: CameraView = 'surface';
  private resources: Resources = { food: 75, wood: 45, amber: 18 };
  private queenHp = 220;
  private queenMaxHp = 220;
  private chamberLevels: Record<ChamberId, number> = createInitialChamberLevels();
  private unlockedSkills: string[] = [];
  private skillPoints = 1;
  private pheromoneFocus: PheromoneFocus = 'all';
  private activeBeacon: { x: number; z: number } | null = null;

  private day = 1;
  private timeOfDay = 0.28; // Start in crisp morning-daylight!
  private weather: WeatherType = 'clear';
  private weatherTimer = 42;
  private waveNumber = 0;
  private waveActive = false;
  private nextWaveIn = 22;
  private pendingSpawns: EnemyType[] = [];
  private spawnCooldown = 0;
  private bossDefeated = false;
  private endlessMode = false;

  private enemiesDefeated = 0;
  private resourcesGathered = 0;
  private bestScore = 0;
  private elapsedPlayTime = 0;
  private statusBanner: string | null = null;
  private bannerTimer = 0;

  // Juice
  private hitstopTimer = 0;
  private cameraShake = 0;
  private foodTrickleAcc = 0;

  // Camera rig
  private camTarget = new THREE.Vector3(0, 0.9, 0);
  private camGoal = new THREE.Vector3(0, 0.9, 0);
  private camYaw = 0.42;
  private camYawGoal = 0.42;
  private camPitch = 0.62;
  private camDist = 20.5;
  private camDistGoal = 20.5;
  private titleAngle = 0.42;

  // Input
  private keys = new Set<string>();
  private pointers = new Map<number, { x: number; y: number }>();
  private dragStart: { x: number; y: number; moved: boolean } | null = null;
  private lastPinchDist = 0;
  private raycaster = new THREE.Raycaster();
  private ndc = new THREE.Vector2();

  // Loop management
  private frameId = 0;
  private lastFrameTime = 0;
  private lastHudPush = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver | null = null;
  private clockElapsed = 0;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      if (saved) this.bestScore = Number(saved) || 0;
    } catch {
      // ignore storage errors
    }

    this.initRenderer();
    this.initWorld();
    this.initChambersWorld();
    this.initParticlesAndWeather();
    this.resetSimulationState(true);
    this.bindEvents();

    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    if (autostart) {
      this.setMode('playing');
    } else {
      this.setMode('title');
      // Snap title camera immediately so frame 0 shows full sunlit anthill clearing
      this.camera.position.set(
        Math.sin(this.titleAngle) * 18.5,
        10.5,
        Math.cos(this.titleAngle) * 18.5,
      );
      this.camera.lookAt(0, 1.1, 0);
    }

    this.pushHudSnapshot(true);
    this.lastFrameTime = performance.now();
    this.tick();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRenderer(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x88bfd6);
    this.scene.fog = new THREE.FogExp2(0x88bfd6, 0.011);

    // Mandatory studio environment reflection for realistic chitin sheen
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;

    this.camera = new THREE.PerspectiveCamera(48, w / h, 0.3, 160);
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // 3-Point + Hemisphere Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xaad4f5, 0x45301a, 0.68);
    this.hemiLight.position.set(0, 40, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffecc2, 2.35);
    this.sunLight.position.set(18, 28, 16);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 75;
    const d = 24;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x8ec0ff, 0.44);
    this.rimLight.position.set(-16, 12, -18);
    this.scene.add(this.rimLight);

    // Warm amber glow at anthill entrance (shines vividly at dusk/night)
    this.entranceLight = new THREE.PointLight(0xffaa38, 2.2, 12, 1.4);
    this.entranceLight.position.set(0, 1.65, 3.35);
    this.scene.add(this.entranceLight);

    this.telegraphGeo.rotateX(-Math.PI / 2);
  }

  private initWorld(): void {
    // 1. Sculpted forest floor terrain with raised anthill mound center
    const size = 96;
    const segs = 64;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);
    const pos = terrainGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, groundHeightAt(x, z));
    }
    terrainGeo.computeVertexNormals();

    this.soilMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.soilAlbedo,
      bumpMap: this.textures.soilBump,
      bumpScale: 0.14,
      roughness: 0.88,
      metalness: 0.02,
    });
    this.terrainMesh = new THREE.Mesh(terrainGeo, this.soilMat);
    this.terrainMesh.receiveShadow = true;
    this.scene.add(this.terrainMesh);

    // 2. Central Anthill Dome Details (entrance arch, dirt rim, glowing amber beacons)
    const moundGroup = new THREE.Group();
    const clayMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.clayAlbedo,
      bumpMap: this.textures.clayBump,
      bumpScale: 0.16,
      roughness: 0.82,
      metalness: 0.04,
    });

    // Organic sculpted earthen anthill dome (LatheGeometry ordered bottom-to-top for outward normals)
    const domePts = [
      new THREE.Vector2(4.4, -0.2),
      new THREE.Vector2(3.75, 0.35),
      new THREE.Vector2(2.95, 1.05),
      new THREE.Vector2(2.05, 1.82),
      new THREE.Vector2(1.25, 2.38),
      new THREE.Vector2(0.55, 2.75),
      new THREE.Vector2(0.0, 2.85),
    ];
    const domeGeo = new THREE.LatheGeometry(domePts, 28);
    const dome = new THREE.Mesh(domeGeo, clayMat);
    dome.castShadow = true;
    dome.receiveShadow = true;
    moundGroup.add(dome);

    // Recessed dark tunnel vestibule projecting cleanly out of the south slope
    const vestibuleMat = new THREE.MeshStandardMaterial({
      color: 0x3b2313,
      roughness: 0.94,
    });
    const vestibule = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 1.28, 1.8, 16), vestibuleMat);
    vestibule.rotation.x = Math.PI / 2;
    vestibule.position.set(0, 0.65, 2.35);
    moundGroup.add(vestibule);

    // Dark doorway cavity facing south (+Z)
    const tunnelMat = new THREE.MeshBasicMaterial({ color: 0x0f0804 });
    const tunnelOpening = new THREE.Mesh(new THREE.CircleGeometry(0.86, 18), tunnelMat);
    tunnelOpening.position.set(0, 0.68, 3.26);
    moundGroup.add(tunnelOpening);

    // Framed stone/clay entrance arch
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(0.94, 0.24, 10, 18, Math.PI),
      clayMat,
    );
    arch.position.set(0, 0.62, 3.18);
    arch.castShadow = true;
    moundGroup.add(arch);

    // Flanking amber lanterns at entrance for iconic day & night readability
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffc857,
      emissive: 0xff9214,
      emissiveIntensity: 1.55,
      roughness: 0.18,
    });
    for (const side of [-1, 1]) {
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), lanternMat);
      crystal.position.set(side * 1.24, 1.05, 3.15);
      crystal.scale.set(0.85, 1.45, 0.85);
      moundGroup.add(crystal);
    }

    // Crown moss stones around anthill base & shoulders
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x3b6326, roughness: 0.92 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.55;
      if (Math.sin(a) > 0.72 && Math.abs(Math.cos(a)) < 0.45) continue; // Keep doorway clear
      const r = 3.55 + (i % 2) * 0.45;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38 + (i % 3) * 0.08, 0), mossMat);
      rock.position.set(Math.cos(a) * r, groundHeightAt(Math.cos(a) * r, Math.sin(a) * r) + 0.06, Math.sin(a) * r);
      rock.scale.set(1.3, 0.52, 1.0);
      moundGroup.add(rock);
    }
    this.scene.add(moundGroup);

    // 3. Subtle defense turret slot rings around mound
    const slotGeo = new THREE.RingGeometry(0.62, 0.84, 24);
    slotGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < TURRET_SLOTS.length; i++) {
      const slot = TURRET_SLOTS[i];
      const mat = new THREE.MeshBasicMaterial({
        color: 0xd9a84c,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(slotGeo, mat);
      ring.position.set(slot.x, groundHeightAt(slot.x, slot.z) + 0.04, slot.z);
      this.scene.add(ring);
      this.turretSlotRings.push(ring);
    }

    // 4. Natural Outdoor Forest Perimeter (giant tree trunks, boulders, ferns, mushrooms)
    const treeCount = 16;
    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2 + (i % 2) * 0.09;
      const dist = 23 + (i % 3) * 4.5;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const radius = 1.1 + (i % 3) * 0.35;
      const height = 10 + (i % 4) * 2.2;
      const trunk = buildTreeTrunk(this.textures.barkAlbedo, this.textures.barkBump, radius, height);
      trunk.position.set(x, groundHeightAt(x, z), z);
      trunk.rotation.y = a + 1.2;
      this.scene.add(trunk);
    }

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.2;
      const dist = 14.5 + (i % 4) * 2.4;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const fern = buildFernCluster();
      fern.position.set(x, groundHeightAt(x, z), z);
      fern.scale.setScalar(0.85 + (i % 3) * 0.22);
      fern.rotation.y = i * 1.1;
      this.scene.add(fern);
    }

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.5;
      const dist = 9.5 + (i % 3) * 2.6;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist;
      const mush = buildMushroomCluster();
      mush.position.set(x, groundHeightAt(x, z), z);
      mush.rotation.y = i * 0.8;
      this.scene.add(mush);
    }

    // 5. Naturally scattered deep-green meadow grass tufts (fixed PRNG distribution & rich foliage tint)
    const bladeCount = 520;
    const bladeGeo = new THREE.ConeGeometry(0.095, 0.78, 4);
    bladeGeo.translate(0, 0.39, 0);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x3f7a26,
      roughness: 0.82,
      metalness: 0.0,
    });
    this.grassMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
    const pseudo = (seed: number) => {
      const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };
    for (let i = 0; i < bladeCount; i++) {
      // Cluster grass slightly into natural tufts using modulo grouping
      const cluster = Math.floor(i / 4);
      const baseAng = pseudo(cluster * 1.37) * Math.PI * 2;
      const baseRad = 5.8 + Math.sqrt(pseudo(cluster * 2.91)) * 16.5;
      const x = Math.cos(baseAng) * baseRad + (pseudo(i * 3.17) - 0.5) * 0.65;
      const z = Math.sin(baseAng) * baseRad + (pseudo(i * 5.43) - 0.5) * 0.65;
      const y = groundHeightAt(x, z);
      _v1.set(x, y - 0.06, z);
      _euler.set((pseudo(i * 7.1) - 0.5) * 0.38, pseudo(i * 9.3) * Math.PI * 2, (pseudo(i * 11.7) - 0.5) * 0.38);
      _quat.setFromEuler(_euler);
      const s = 0.72 + pseudo(i * 13.1) * 0.68;
      _scale.set(s, s * (0.75 + pseudo(i * 15.9) * 0.75), s);
      _mat4.compose(_v1, _quat, _scale);
      this.grassMesh.setMatrixAt(i, _mat4);
      // Rich dark-emerald to warm-olive instance tint
      const r = 0.68 + pseudo(i * 17.3) * 0.32;
      const g = 0.8 + pseudo(i * 19.1) * 0.2;
      const b = 0.52 + pseudo(i * 21.7) * 0.25;
      _color.setRGB(r, g, b);
      this.grassMesh.setColorAt(i, _color);
    }
    this.grassMesh.count = bladeCount;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    if (this.grassMesh.instanceColor) this.grassMesh.instanceColor.needsUpdate = true;
    this.grassMesh.computeBoundingSphere();
    this.scene.add(this.grassMesh);

    // 6. Pheromone rally beacon visual
    this.beaconGroup = new THREE.Group();
    this.beaconGroup.visible = false;
    const beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 0.92, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd058,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beaconRing.rotation.x = -Math.PI / 2;
    beaconRing.position.y = 0.08;
    const beaconOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffe078,
        emissive: 0xffa61a,
        emissiveIntensity: 1.4,
        roughness: 0.15,
      }),
    );
    beaconOrb.position.y = 1.05;
    this.beaconGroup.add(beaconRing, beaconOrb);
    this.scene.add(this.beaconGroup);
  }

  private initChambersWorld(): void {
    // Rich 3D cutaway underground anthill slice placed below the forest at CHAMBERS_ORIGIN
    const root = new THREE.Group();
    root.position.copy(CHAMBERS_ORIGIN);
    this.scene.add(root);

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.textures.clayAlbedo,
      bumpMap: this.textures.clayBump,
      bumpScale: 0.22,
      roughness: 0.9,
      metalness: 0.02,
    });
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x5c3a21,
      roughness: 0.86,
      metalness: 0.04,
    });

    // Full surrounding dark-earth cavern backdrop so no blue sky ever leaks behind chambers
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(58, 34, 1.5), wallMat);
    backWall.position.set(0, 1.8, -2.9);
    backWall.receiveShadow = true;
    root.add(backWall);

    const roomLayout: { id: ChamberId; x: number; y: number; w: number; h: number }[] = [
      { id: 'royal', x: 0, y: 1.5, w: 6.2, h: 3.3 },
      { id: 'storage', x: -7.5, y: 3.6, w: 4.9, h: 2.7 },
      { id: 'nursery', x: 7.5, y: 3.6, w: 4.9, h: 2.7 },
      { id: 'barracks', x: -7.5, y: -0.7, w: 4.9, h: 2.7 },
      { id: 'fungal', x: 7.5, y: -0.7, w: 4.9, h: 2.7 },
    ];

    // Carved clay tunnels tucked cleanly behind chamber ledges (never crossing in front of Queen!)
    const tunnelMat = new THREE.MeshStandardMaterial({ color: 0x2b170b, roughness: 0.96 });
    const links: [THREE.Vector3, THREE.Vector3][] = [
      [new THREE.Vector3(0, 1.5, -2.05), new THREE.Vector3(-7.5, 3.6, -2.05)],
      [new THREE.Vector3(0, 1.5, -2.05), new THREE.Vector3(7.5, 3.6, -2.05)],
      [new THREE.Vector3(0, 1.5, -2.05), new THREE.Vector3(-7.5, -0.7, -2.05)],
      [new THREE.Vector3(0, 1.5, -2.05), new THREE.Vector3(7.5, -0.7, -2.05)],
    ];
    for (const [a, b] of links) {
      const curve = new THREE.LineCurve3(a, b);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.48, 8, false), tunnelMat);
      root.add(tube);
    }

    for (const spec of roomLayout) {
      const cfg = CHAMBER_CONFIGS.find((c) => c.id === spec.id)!;
      const g = new THREE.Group();
      g.position.set(spec.x, spec.y, 0);
      root.add(g);

      // Floor ledge
      const floor = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.42, 3.4), floorMat);
      floor.position.set(0, -spec.h / 2 + 0.15, -0.35);
      floor.receiveShadow = true;
      g.add(floor);

      // Rounded vaulted dark chamber cave backing matched cleanly to arch radius
      const vault = new THREE.Mesh(
        new THREE.CircleGeometry(spec.w * 0.45, 22, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x211209, roughness: 0.96 }),
      );
      vault.position.set(0, -spec.h / 2 + 0.35, -1.62);
      vault.scale.set(1.0, (spec.h * 0.96) / (spec.w * 0.45), 1.0);
      g.add(vault);

      // Framing clay arch matched flush to ledge
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(spec.w * 0.45, 0.25, 10, 24, Math.PI),
        wallMat,
      );
      rim.position.set(0, -spec.h / 2 + 0.35, 0.15);
      rim.scale.set(1.0, (spec.h * 0.96) / (spec.w * 0.45), 1.0);
      g.add(rim);

      // Warm bioluminescent chamber glow
      const light = new THREE.PointLight(new THREE.Color(cfg.color).getHex(), 3.6, 12, 1.35);
      light.position.set(0, 0.55, 1.25);
      g.add(light);

      // Live Queen in Royal Chamber
      if (spec.id === 'royal') {
        this.queenModel = buildAntModel('queen', this.textures.contactShadow);
        this.queenModel.root.position.set(0, -spec.h / 2 + 0.38, -0.2);
        this.queenModel.root.rotation.y = 0.3;
        g.add(this.queenModel.root);
      }

      const visual: ChamberVisual = {
        id: spec.id,
        group: g,
        dynamicProps: [],
        light,
        center: new THREE.Vector3(
          CHAMBERS_ORIGIN.x + spec.x,
          CHAMBERS_ORIGIN.y + spec.y,
          CHAMBERS_ORIGIN.z,
        ),
      };
      this.chambers.push(visual);
      this.rebuildChamberProps(visual, 1);
    }
  }

  private rebuildChamberProps(cv: ChamberVisual, level: number): void {
    for (const p of cv.dynamicProps) {
      cv.group.remove(p);
    }
    cv.dynamicProps = [];

    const count = Math.min(6, level + 1);
    const floorY = cv.id === 'royal' ? -1.3 : -1.05;

    if (cv.id === 'royal') {
      const amberMat = new THREE.MeshStandardMaterial({
        color: 0xffc44d,
        emissive: 0xd97d10,
        emissiveIntensity: 0.9,
        roughness: 0.16,
      });
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const idx = Math.floor(i / 2);
        const pillar = new THREE.Mesh(new THREE.OctahedronGeometry(0.28 + level * 0.03, 0), amberMat);
        pillar.scale.set(0.85, 1.8 + idx * 0.2, 0.85);
        pillar.position.set(side * (1.85 + idx * 0.55), floorY + 0.45, -0.45 + idx * 0.25);
        cv.group.add(pillar);
        cv.dynamicProps.push(pillar);
      }
    } else if (cv.id === 'storage') {
      const foodMat = new THREE.MeshStandardMaterial({ color: 0x52ad42, roughness: 0.65 });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x8f6234, roughness: 0.88 });
      const amberMat = new THREE.MeshStandardMaterial({
        color: 0xffa824,
        emissive: 0xb85c00,
        emissiveIntensity: 0.6,
        roughness: 0.18,
      });
      for (let i = 0; i < count * 2; i++) {
        const mat = i % 3 === 0 ? amberMat : i % 3 === 1 ? foodMat : woodMat;
        const crate = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), mat);
        crate.position.set(
          -1.5 + (i % 5) * 0.72,
          floorY + 0.24 + Math.floor(i / 5) * 0.36,
          -0.6 + (i % 2) * 0.5,
        );
        cv.group.add(crate);
        cv.dynamicProps.push(crate);
      }
    } else if (cv.id === 'nursery') {
      const eggMat = new THREE.MeshStandardMaterial({
        color: 0xfff2d2,
        emissive: 0x6b5224,
        emissiveIntensity: 0.28,
        roughness: 0.25,
      });
      for (let i = 0; i < count * 2; i++) {
        const egg = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), eggMat);
        egg.scale.set(0.85, 0.75, 1.35);
        egg.position.set(
          -1.35 + (i % 4) * 0.82,
          floorY + 0.18 + Math.floor(i / 4) * 0.22,
          -0.35 + (i % 2) * 0.42,
        );
        cv.group.add(egg);
        cv.dynamicProps.push(egg);
      }
    } else if (cv.id === 'barracks') {
      const spikeMat = new THREE.MeshStandardMaterial({
        color: 0xd9663c,
        emissive: 0x451206,
        emissiveIntensity: 0.35,
        roughness: 0.32,
        metalness: 0.48,
      });
      for (let i = 0; i < count; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.95 + level * 0.12, 6), spikeMat);
        spike.position.set(-1.5 + i * 0.62, floorY + 0.48, -0.45 + (i % 2) * 0.35);
        cv.group.add(spike);
        cv.dynamicProps.push(spike);
      }
    } else if (cv.id === 'fungal') {
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xdfd8b8, roughness: 0.8 });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x5ee080,
        emissive: 0x1d8a3f,
        emissiveIntensity: 0.9,
        roughness: 0.35,
      });
      for (let i = 0; i < count; i++) {
        const g = new THREE.Group();
        const s = 0.75 + (i % 3) * 0.22 + level * 0.08;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.11 * s, 0.65 * s, 7), stemMat);
        stem.position.y = 0.32 * s;
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.32 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.6),
          capMat,
        );
        cap.position.y = 0.62 * s;
        g.add(stem, cap);
        g.position.set(-1.5 + i * 0.62, floorY, -0.4 + (i % 2) * 0.48);
        cv.group.add(g);
        cv.dynamicProps.push(g);
      }
    }
    cv.light.intensity = 2.8 + level * 0.65;
  }

  private initParticlesAndWeather(): void {
    // 1. Pooled particle burst system (zero GC)
    const pGeo = new THREE.IcosahedronGeometry(0.11, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_POOL_SIZE);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.5,
        scale: 0,
        gravity: 9.8,
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.set(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // 2. Instanced Rain Streaks
    const rGeo = new THREE.BoxGeometry(0.035, 1.35, 0.035);
    const rMat = new THREE.MeshBasicMaterial({
      color: 0xc2e2ff,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rGeo, rMat, RAIN_COUNT);
    this.rainMesh.visible = false;
    this.rainMesh.frustumCulled = false;
    this.rainPositions = new Float32Array(RAIN_COUNT * 3);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 44;
      this.rainPositions[i * 3 + 1] = Math.random() * 22;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    this.scene.add(this.rainMesh);

    // 3. Instanced Night Fireflies
    const fGeo = new THREE.SphereGeometry(0.09, 6, 5);
    const fMat = new THREE.MeshBasicMaterial({ color: 0xe6ff70 });
    this.fireflyMesh = new THREE.InstancedMesh(fGeo, fMat, FIREFLY_COUNT);
    this.fireflyMesh.visible = false;
    this.fireflyMesh.frustumCulled = false;
    this.fireflySeeds = new Float32Array(FIREFLY_COUNT * 4);
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      this.fireflySeeds[i * 4] = (Math.random() - 0.5) * 32;
      this.fireflySeeds[i * 4 + 1] = 1.2 + Math.random() * 4.0;
      this.fireflySeeds[i * 4 + 2] = (Math.random() - 0.5) * 32;
      this.fireflySeeds[i * 4 + 3] = Math.random() * Math.PI * 2;
    }
    this.scene.add(this.fireflyMesh);
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 3.2,
    gravity = 9.0,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * sp;
      p.vy = 1.6 + Math.random() * speed * 0.9;
      p.vz = Math.sin(a) * sp;
      p.age = 0;
      p.life = 0.35 + Math.random() * 0.35;
      p.scale = 0.7 + Math.random() * 0.8;
      p.gravity = gravity;
      p.color.setHex(colorHex);
    }
  }

  private clearDynamicEntities(): void {
    for (const a of this.ants) this.scene.remove(a.model.root);
    this.ants = [];
    for (const e of this.enemies) {
      this.scene.remove(e.model.root);
      this.scene.remove(e.telegraphRing);
    }
    this.enemies = [];
    for (const n of this.resourceNodes) this.scene.remove(n.mesh);
    this.resourceNodes = [];
    for (const t of this.turrets) this.scene.remove(t.model.root);
    this.turrets = [];
    for (const pr of this.projectiles) this.scene.remove(pr.mesh);
    this.projectiles = [];
    for (const ring of this.turretSlotRings) ring.visible = true;
  }

  private resetSimulationState(keepTitle = false): void {
    this.clearDynamicEntities();
    this.resources = { food: 75, wood: 48, amber: 20 };
    this.queenHp = 220;
    this.queenMaxHp = 220;
    this.chamberLevels = createInitialChamberLevels();
    this.unlockedSkills = [];
    this.skillPoints = 1;
    this.pheromoneFocus = 'all';
    this.activeBeacon = null;
    this.beaconGroup.visible = false;

    this.day = 1;
    this.timeOfDay = 0.28;
    this.weather = 'clear';
    this.weatherTimer = 42;
    this.waveNumber = 0;
    this.waveActive = false;
    this.nextWaveIn = 22;
    this.pendingSpawns = [];
    this.spawnCooldown = 0;
    this.bossDefeated = false;
    this.endlessMode = false;
    this.enemiesDefeated = 0;
    this.resourcesGathered = 0;
    this.elapsedPlayTime = 0;
    this.statusBanner = null;
    this.bannerTimer = 0;
    this.hitstopTimer = 0;
    this.cameraShake = 0;
    this.view = 'surface';
    this.camGoal.set(0, 0.9, 0);
    this.camDistGoal = 20.5;
    this.camYawGoal = 0.42;

    for (const cv of this.chambers) {
      this.rebuildChamberProps(cv, 1);
    }

    // Seed natural resource clusters around the forest clearing
    const nodeSpecs: { type: ResourceType; x: number; z: number }[] = [
      { type: 'food', x: -7.8, z: 5.2 },
      { type: 'food', x: 8.6, z: 4.5 },
      { type: 'food', x: -2.0, z: -10.5 },
      { type: 'wood', x: -10.8, z: -3.2 },
      { type: 'wood', x: 11.0, z: -4.4 },
      { type: 'wood', x: 2.5, z: 10.6 },
      { type: 'amber', x: 9.2, z: -9.6 },
      { type: 'amber', x: -9.4, z: -9.8 },
    ];
    for (const sp of nodeSpecs) {
      const mesh = buildResourceNodeModel(sp.type, this.textures.contactShadow);
      mesh.position.set(sp.x, groundHeightAt(sp.x, sp.z), sp.z);
      mesh.rotation.y = Math.random() * Math.PI * 2;
      this.scene.add(mesh);
      const maxAmount = sp.type === 'amber' ? 95 : 140;
      this.resourceNodes.push({
        id: this.nextEntityId++,
        type: sp.type,
        x: sp.x,
        z: sp.z,
        amount: maxAmount,
        maxAmount,
        regenTimer: 0,
        mesh,
        baseScale: 1,
      });
    }

    // Spawn starting colony: 5 automated workers, 2 patrolling soldiers, 1 acid spitter
    for (let i = 0; i < 5; i++) this.spawnAnt('worker', false);
    for (let i = 0; i < 2; i++) this.spawnAnt('soldier', false);
    this.spawnAnt('spitter', false);

    if (!keepTitle) {
      this.setMode('playing');
    }
    this.pushHudSnapshot(true);
  }

  private getModifiers() {
    return computeModifiers(this.chamberLevels, this.unlockedSkills, this.weather);
  }

  private spawnAnt(caste: AntCaste, playFx = true): void {
    const mods = this.getModifiers();
    const model = buildAntModel(caste, this.textures.contactShadow);
    const angle = (Math.random() - 0.5) * 1.4;
    const x = Math.sin(angle) * 2.1;
    const z = 3.85 + Math.cos(angle) * 0.9;
    model.root.position.set(x, groundHeightAt(x, z), z);
    this.scene.add(model.root);

    const baseHp = caste === 'soldier' ? 95 : caste === 'spitter' ? 62 : 48;
    const maxHp = Math.round(
      caste === 'worker' ? baseHp * (1 + (this.chamberLevels.nursery - 1) * 0.08) : baseHp * mods.soldierHpMult,
    );

    this.ants.push({
      id: this.nextEntityId++,
      caste,
      model,
      x,
      z,
      vx: 0,
      vz: 0,
      yaw: angle,
      hp: maxHp,
      maxHp,
      gaitPhase: Math.random() * Math.PI * 2,
      state: caste === 'worker' ? 'idle' : 'patrol',
      targetNodeId: null,
      targetEnemyId: null,
      carrying: null,
      carryAmount: 0,
      harvestTimer: 0,
      attackCooldown: 0,
      hitFlash: 0,
      patrolAngle: Math.random() * Math.PI * 2,
      alive: true,
      koTimer: 0,
    });

    if (playFx) {
      this.spawnBurst(x, groundHeightAt(x, z) + 0.5, z, 0xffd268, 10, 2.8);
      this.sound.playHatch();
    }
  }

  private spawnEnemy(type: EnemyType): void {
    const model = buildEnemyModel(type, this.textures.contactShadow);
    const a = Math.random() * Math.PI * 2;
    const dist = 20.5 + Math.random() * 2.5;
    const x = Math.cos(a) * dist;
    const z = Math.sin(a) * dist;
    model.root.position.set(x, groundHeightAt(x, z), z);
    this.scene.add(model.root);

    const ring = new THREE.Mesh(this.telegraphGeo, this.telegraphMat.clone());
    ring.visible = false;
    this.scene.add(ring);

    const hpScale = 1 + Math.max(0, this.day - 1) * 0.22;
    const baseStats: Record<EnemyType, { hp: number; speed: number; dmg: number; range: number }> = {
      beetle: { hp: 82, speed: 2.35, dmg: 14, range: 1.55 },
      spider: { hp: 58, speed: 3.35, dmg: 18, range: 1.8 },
      wasp: { hp: 52, speed: 2.6, dmg: 13, range: 5.8 },
      boss_stag: { hp: 540, speed: 1.65, dmg: 32, range: 2.5 },
    };
    const st = baseStats[type];

    this.enemies.push({
      id: this.nextEntityId++,
      type,
      model,
      x,
      yOffset: 0,
      z,
      yaw: Math.atan2(-x, -z),
      hp: Math.round(st.hp * hpScale),
      maxHp: Math.round(st.hp * hpScale),
      speed: st.speed,
      damage: Math.round(st.dmg * (1 + (this.day - 1) * 0.1)),
      attackRange: st.range,
      attackCooldown: 0.4 + Math.random() * 0.6,
      windupTimer: 0,
      isWindingUp: false,
      flankAngle: (Math.random() > 0.5 ? 1 : -1) * 0.9,
      gaitPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      alive: true,
      koTimer: 0,
      telegraphRing: ring,
    });
  }

  private setMode(next: GameMode): void {
    this.mode = next;
    document.body.dataset.state =
      next === 'victory' ? 'gameover' : next;
    if (next !== 'playing') {
      this.keys.clear();
    }
    this.pushHudSnapshot(true);
  }

  private showBanner(text: string, duration = 2.8): void {
    this.statusBanner = text;
    this.bannerTimer = duration;
    this.pushHudSnapshot(true);
  }

  // Public API for React UI
  public startGame(): void {
    this.sound.unlock();
    this.sound.playClick();
    (document.activeElement as HTMLElement | null)?.blur();
    if (this.mode === 'gameover' || this.mode === 'victory') {
      this.resetSimulationState(false);
    } else {
      this.setMode('playing');
    }
  }

  public restartGame(): void {
    this.sound.unlock();
    this.sound.playClick();
    this.resetSimulationState(false);
  }

  public continueEndless(): void {
    this.endlessMode = true;
    this.sound.playClick();
    this.setMode('playing');
    this.showBanner('Бесконечный режим колонии', 3.0);
  }

  public togglePause(): void {
    if (this.mode === 'playing') {
      this.sound.setRainAmbience(false);
      this.setMode('paused');
    } else if (this.mode === 'paused') {
      this.sound.unlock();
      this.sound.setRainAmbience(this.weather === 'rain');
      this.setMode('playing');
    }
  }

  public returnToTitle(): void {
    this.sound.setRainAmbience(false);
    this.resetSimulationState(true);
    this.setMode('title');
  }

  public toggleView(): void {
    this.sound.unlock();
    this.sound.playClick();
    this.view = this.view === 'surface' ? 'chambers' : 'surface';
    this.pushHudSnapshot(true);
  }

  public setView(view: CameraView): void {
    if (this.view === view) return;
    this.sound.unlock();
    this.sound.playClick();
    this.view = view;
    this.pushHudSnapshot(true);
  }

  public toggleMute(): void {
    this.sound.toggleMute();
    this.pushHudSnapshot(true);
  }

  public cyclePheromoneFocus(): void {
    this.sound.unlock();
    this.sound.playClick();
    const order: PheromoneFocus[] = ['all', 'food', 'wood', 'amber'];
    const idx = (order.indexOf(this.pheromoneFocus) + 1) % order.length;
    this.pheromoneFocus = order[idx];
    this.showBanner(`Приоритет рабочих: ${FOCUS_LABELS[this.pheromoneFocus]}`, 1.8);
  }

  public cycleWeatherAndTime(): void {
    this.sound.unlock();
    this.sound.playClick();
    this.weather = pickNextWeather(this.weather, this.day, Math.random());
    this.sound.setRainAmbience(this.weather === 'rain' && this.mode === 'playing');
    this.showBanner(`Погода: ${WEATHER_LABELS[this.weather]}`, 2.0);
  }

  public hatchAnt(caste: AntCaste): boolean {
    if (this.mode !== 'playing') return false;
    this.sound.unlock();
    const mods = this.getModifiers();
    const aliveCount = this.ants.filter((a) => a.alive).length;
    if (aliveCount >= mods.maxPop) {
      this.showBanner('Улучшите Зал Королевы для новых мест', 2.2);
      return false;
    }
    const cost = getHatchCost(caste, mods.hatchCostMult);
    if (!canAfford(this.resources, cost)) {
      this.showBanner('Недостаточно ресурсов', 1.8);
      return false;
    }
    this.resources = spendResources(this.resources, cost);
    this.spawnAnt(caste, true);
    this.pushHudSnapshot(true);
    return true;
  }

  public buildOrUpgradeTurret(): boolean {
    if (this.mode !== 'playing') return false;
    this.sound.unlock();
    if (this.turrets.length < TURRET_MAX_SLOTS) {
      const cost = getTurretCost(1);
      if (!canAfford(this.resources, cost)) {
        this.showBanner(`Нужно: ${cost.wood} дерева и ${cost.amber} янтаря`, 2.2);
        return false;
      }
      this.resources = spendResources(this.resources, cost);
      const slotIndex = this.turrets.length;
      const slot = TURRET_SLOTS[slotIndex];
      const model = buildTurretModel(1, this.textures.contactShadow);
      const y = groundHeightAt(slot.x, slot.z);
      model.root.position.set(slot.x, y, slot.z);
      this.scene.add(model.root);
      this.turretSlotRings[slotIndex].visible = false;
      this.turrets.push({
        id: this.nextEntityId++,
        slotIndex,
        x: slot.x,
        z: slot.z,
        level: 1,
        cooldown: 0.4,
        model,
      });
      this.spawnBurst(slot.x, y + 0.8, slot.z, 0x82ff44, 16, 3.8);
      this.sound.playUpgrade();
      this.showBanner('Кислотная турель построена!', 2.2);
      this.pushHudSnapshot(true);
      return true;
    } else {
      // Upgrade lowest-level turret
      const lowest = [...this.turrets].sort((a, b) => a.level - b.level)[0];
      if (!lowest || lowest.level >= 3) {
        this.showBanner('Все турели максимального уровня', 2.0);
        return false;
      }
      const cost = getTurretCost(lowest.level + 1);
      if (!canAfford(this.resources, cost)) {
        this.showBanner(`Нужно: ${cost.wood} дерева и ${cost.amber} янтаря`, 2.2);
        return false;
      }
      this.resources = spendResources(this.resources, cost);
      lowest.level += 1;
      this.scene.remove(lowest.model.root);
      lowest.model = buildTurretModel(lowest.level, this.textures.contactShadow);
      const y = groundHeightAt(lowest.x, lowest.z);
      lowest.model.root.position.set(lowest.x, y, lowest.z);
      this.scene.add(lowest.model.root);
      this.spawnBurst(lowest.x, y + 1.0, lowest.z, 0xffd24d, 16, 4.0);
      this.sound.playUpgrade();
      this.showBanner(`Турель улучшена до ур. ${lowest.level}!`, 2.2);
      this.pushHudSnapshot(true);
      return true;
    }
  }

  public upgradeChamber(id: ChamberId): boolean {
    if (this.mode !== 'playing') return false;
    this.sound.unlock();
    const cur = this.chamberLevels[id];
    const cost = getChamberUpgradeCost(id, cur);
    if (!cost) return false;
    if (!canAfford(this.resources, cost)) {
      this.showBanner('Недостаточно ресурсов для улучшения', 2.0);
      return false;
    }
    this.resources = spendResources(this.resources, cost);
    this.chamberLevels[id] = cur + 1;
    const cv = this.chambers.find((c) => c.id === id);
    if (cv) {
      this.rebuildChamberProps(cv, cur + 1);
      this.spawnBurst(cv.center.x, cv.center.y, cv.center.z + 0.5, 0xffd268, 18, 3.6);
    }
    this.skillPoints += 1;
    const cfg = CHAMBER_CONFIGS.find((c) => c.id === id)!;
    this.sound.playUpgrade();
    this.showBanner(`${cfg.name} → ур. ${cur + 1} (+1 Очко навыка)`, 2.5);
    this.pushHudSnapshot(true);
    return true;
  }

  public unlockSkill(skillId: string): boolean {
    if (this.mode !== 'playing') return false;
    this.sound.unlock();
    if (!canUnlockSkill(skillId, this.unlockedSkills, this.skillPoints)) return false;
    const node = SKILL_NODES.find((s) => s.id === skillId)!;
    this.skillPoints -= node.costSp;
    this.unlockedSkills.push(skillId);
    this.sound.playUpgrade();
    this.showBanner(`Изучено: ${node.name}`, 2.4);
    this.pushHudSnapshot(true);
    return true;
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;

    const onKeyDown = (e: KeyboardEvent) => {
      if (this.mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        this.startGame();
        return;
      }
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.mode === 'playing' || this.mode === 'paused') {
          e.preventDefault();
          this.togglePause();
        }
        return;
      }
      if (e.code === 'KeyM') {
        this.toggleMute();
        return;
      }
      if (e.code === 'KeyV' && this.mode === 'playing') {
        this.toggleView();
        return;
      }
      this.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
    const onBlur = () => this.keys.clear();

    const onPointerDown = (e: PointerEvent) => {
      if (this.mode !== 'playing') return;
      this.sound.unlock();
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 1) {
        this.dragStart = { x: e.clientX, y: e.clientY, moved: false };
      } else if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 1 && this.mode === 'playing') {
        if (this.dragStart && Math.hypot(e.clientX - this.dragStart.x, e.clientY - this.dragStart.y) > 8) {
          this.dragStart.moved = true;
        }
        if (this.view === 'surface') {
          const panScale = this.camDist * 0.0022;
          const sinY = Math.sin(this.camYaw);
          const cosY = Math.cos(this.camYaw);
          this.camGoal.x -= (dx * cosY + dy * sinY) * panScale;
          this.camGoal.z -= (-dx * sinY + dy * cosY) * panScale;
          this.camGoal.x = THREE.MathUtils.clamp(this.camGoal.x, -16, 16);
          this.camGoal.z = THREE.MathUtils.clamp(this.camGoal.z, -16, 16);
        }
      } else if (this.pointers.size === 2 && this.mode === 'playing') {
        const pts = Array.from(this.pointers.values());
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist > 0) {
          const delta = (this.lastPinchDist - d) * 0.045;
          this.camDistGoal = THREE.MathUtils.clamp(this.camDistGoal + delta, 11, 30);
        }
        this.lastPinchDist = d;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (
        this.mode === 'playing' &&
        this.view === 'surface' &&
        this.dragStart &&
        !this.dragStart.moved &&
        this.pointers.size === 1
      ) {
        this.placeBeaconFromScreen(e.clientX, e.clientY);
      }
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.lastPinchDist = 0;
      if (this.pointers.size === 0) this.dragStart = null;
    };

    const onWheel = (e: WheelEvent) => {
      if (this.mode !== 'playing') return;
      e.preventDefault();
      this.camDistGoal = THREE.MathUtils.clamp(this.camDistGoal + e.deltaY * 0.014, 11, 30);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onBlur);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.cleanupListeners = () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onBlur);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      this.resizeObserver?.disconnect();
    };
  }

  private cleanupListeners: () => void = () => {};

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private placeBeaconFromScreen(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.terrainMesh, false);
    if (hits.length > 0) {
      const pt = hits[0].point;
      const dist = Math.hypot(pt.x, pt.z);
      if (dist > 19.5) return;
      this.activeBeacon = { x: pt.x, z: pt.z };
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(pt.x, groundHeightAt(pt.x, pt.z), pt.z);
      this.spawnBurst(pt.x, groundHeightAt(pt.x, pt.z) + 0.5, pt.z, 0xffd25c, 10, 2.5);
      this.sound.playBeacon();

      // Check if player tapped close to a resource node to focus workers
      const tappedNode = this.resourceNodes.find(
        (n) => Math.hypot(n.x - pt.x, n.z - pt.z) < 2.2,
      );
      if (tappedNode) {
        this.pheromoneFocus = tappedNode.type;
        this.showBanner(`Маяк у ресурса: ${FOCUS_LABELS[tappedNode.type]}`, 1.8);
      }
      this.pushHudSnapshot(true);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.clockElapsed += dt;

    // Keyboard pan in playing surface mode
    if (this.mode === 'playing' && this.view === 'surface') {
      const moveSpd = 12 * dt;
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      let mx = 0;
      let mz = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
      if (mx !== 0 || mz !== 0) {
        this.camGoal.x += (mx * cosY + mz * sinY) * moveSpd;
        this.camGoal.z += (-mx * sinY + mz * cosY) * moveSpd;
        this.camGoal.x = THREE.MathUtils.clamp(this.camGoal.x, -16, 16);
        this.camGoal.z = THREE.MathUtils.clamp(this.camGoal.z, -16, 16);
      }
      if (this.keys.has('KeyQ')) this.camYawGoal += 1.4 * dt;
      if (this.keys.has('KeyE')) this.camYawGoal -= 1.4 * dt;
    }

    // Real-time visuals (hitstop pauses simulation physics only)
    if (this.mode === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.stepSimulation(dt);
      }
    } else if (this.mode === 'title') {
      // Gentle living world motion during title screen flyover
      this.stepAmbientAnts(dt);
      this.titleAngle += dt * 0.14;
    }

    this.updateAtmosphere(dt);
    this.updateParticlesAndWeather(dt);
    this.updateCamera(dt);
    this.animateQueenAndBeacon(dt);

    this.renderer.render(this.scene, this.camera);

    if (now - this.lastHudPush > 140) {
      this.pushHudSnapshot(false);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private stepAmbientAnts(dt: number): void {
    const mods = this.getModifiers();
    for (const a of this.ants) {
      if (a.caste === 'worker') {
        this.updateWorkerAI(a, dt, mods, true);
      } else {
        a.patrolAngle += dt * 0.35;
        const tx = Math.cos(a.patrolAngle) * 5.2;
        const tz = Math.sin(a.patrolAngle) * 5.2;
        this.moveActorToward(a, tx, tz, 1.8, dt);
      }
    }
  }

  private stepSimulation(dt: number): void {
    this.elapsedPlayTime += dt;
    const mods = this.getModifiers();

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.statusBanner = null;
    }

    // Day/night cycle
    this.timeOfDay += dt / DAY_CYCLE_SECONDS;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.day += 1;
      this.skillPoints += 1;
      this.showBanner(`День ${this.day}! (+1 Очко навыка)`, 3.2);
    }

    // Dynamic weather cycle
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weather = pickNextWeather(this.weather, this.day, Math.random());
      this.weatherTimer = 34 + Math.random() * 22;
      this.sound.setRainAmbience(this.weather === 'rain');
      this.showBanner(`Погода изменилась: ${WEATHER_LABELS[this.weather]}`, 2.8);
    }

    // Passive fungal farm food & Queen regen
    this.foodTrickleAcc += mods.passiveFoodPerSec * dt;
    if (this.foodTrickleAcc >= 1) {
      const whole = Math.floor(this.foodTrickleAcc);
      this.foodTrickleAcc -= whole;
      const added = addResourcesClamped(this.resources, { food: whole }, mods.maxStorage);
      this.resources = added.next;
    }
    this.queenHp = Math.min(this.queenMaxHp, this.queenHp + mods.queenRegenPerSec * dt);

    // Regenerate resource nodes slowly (faster in Rain)
    const regenRate = this.weather === 'rain' ? 3.2 : 1.7;
    for (const node of this.resourceNodes) {
      if (node.amount < node.maxAmount) {
        node.amount = Math.min(node.maxAmount, node.amount + regenRate * dt);
      }
      const scale = 0.65 + 0.35 * (node.amount / node.maxAmount);
      node.mesh.scale.setScalar(scale);
    }

    // Wave spawning
    this.stepWaves(dt);

    // Update ants
    for (let i = this.ants.length - 1; i >= 0; i--) {
      const a = this.ants[i];
      if (!a.alive) {
        a.koTimer -= dt;
        a.model.bodyGroup.rotation.z = Math.min(Math.PI, a.model.bodyGroup.rotation.z + dt * 5);
        a.model.root.scale.setScalar(Math.max(0.01, a.koTimer / 0.4));
        if (a.koTimer <= 0) {
          this.scene.remove(a.model.root);
          this.ants.splice(i, 1);
        }
        continue;
      }
      this.decayFlash(a.model.flashMaterials, a.hitFlash, dt);
      a.hitFlash = Math.max(0, a.hitFlash - dt);
      a.attackCooldown = Math.max(0, a.attackCooldown - dt);

      if (a.caste === 'worker') {
        this.updateWorkerAI(a, dt, mods, false);
      } else if (a.caste === 'soldier') {
        this.updateSoldierAI(a, dt, mods);
      } else {
        this.updateSpitterAI(a, dt, mods);
      }
    }

    // Update enemies
    let activeAttackers = 0;
    for (const e of this.enemies) {
      if (e.alive && e.isWindingUp) activeAttackers++;
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        e.koTimer -= dt;
        e.model.bodyGroup.rotation.z = Math.min(Math.PI * 0.9, e.model.bodyGroup.rotation.z + dt * 5.2);
        e.model.root.scale.setScalar(Math.max(0.01, e.koTimer / 0.42));
        e.telegraphRing.visible = false;
        if (e.koTimer <= 0) {
          this.scene.remove(e.model.root);
          this.scene.remove(e.telegraphRing);
          this.enemies.splice(i, 1);
        }
        continue;
      }
      this.decayFlash(e.model.flashMaterials, e.hitFlash, dt);
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      this.updateEnemyAI(e, dt, activeAttackers < 4, mods.soldierReflectPct);
    }

    // Defense turrets
    this.updateTurrets(dt, mods);

    // Projectiles
    this.updateProjectiles(dt);

    // Check victory / defeat
    const outcome = evaluateOutcome({
      queenHp: this.queenHp,
      bossDefeated: this.bossDefeated,
      day: this.day,
      endlessMode: this.endlessMode,
    });
    if (outcome === 'gameover') {
      this.saveBestScore();
      this.sound.playDefeat();
      this.setMode('gameover');
    } else if (outcome === 'victory') {
      this.saveBestScore();
      this.sound.playVictory();
      this.setMode('victory');
    }
  }

  private saveBestScore(): void {
    const score = computeScore(this.resourcesGathered, this.enemiesDefeated, this.chamberLevels, this.day);
    if (score > this.bestScore) {
      this.bestScore = score;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // ignore
      }
    }
  }

  private stepWaves(dt: number): void {
    if (this.pendingSpawns.length > 0) {
      this.spawnCooldown -= dt;
      if (this.spawnCooldown <= 0) {
        const nextType = this.pendingSpawns.shift()!;
        this.spawnEnemy(nextType);
        this.spawnCooldown = 1.4;
      }
    }

    const aliveEnemies = this.enemies.filter((e) => e.alive).length;
    if (this.waveActive && this.pendingSpawns.length === 0 && aliveEnemies === 0) {
      this.waveActive = false;
      this.nextWaveIn = 24;
      this.skillPoints += 1;
      const bonus = addResourcesClamped(
        this.resources,
        { amber: 10 + this.waveNumber * 4, food: 16 },
        this.getModifiers().maxStorage,
      );
      this.resources = bonus.next;
      this.showBanner(`Волна ${this.waveNumber} отражена! (+1 Очко навыка)`, 3.2);
    }

    if (!this.waveActive) {
      const phase = getDayPhase(this.timeOfDay);
      this.nextWaveIn -= dt * (phase === 'night' ? 1.45 : 1.0);
      if (this.nextWaveIn <= 0) {
        this.waveNumber += 1;
        this.waveActive = true;
        const plan = planWaveEnemies(this.waveNumber, phase === 'night');
        this.pendingSpawns = [...plan.enemies];
        this.spawnCooldown = 0.2;
        this.sound.playWaveHorn();
        this.showBanner(
          plan.isBossWave
            ? `БОСС! Жук-Олень атакует муравейник!`
            : `Волна врагов №${this.waveNumber} (${PHASE_LABELS[phase]})`,
          3.4,
        );
      }
    }
  }

  private pickBestResourceNode(): ResourceNode | null {
    const candidates = this.resourceNodes.filter((n) => n.amount >= 8);
    if (candidates.length === 0) return this.resourceNodes[0] || null;
    const preferred =
      this.pheromoneFocus === 'all'
        ? candidates
        : candidates.filter((n) => n.type === this.pheromoneFocus);
    const pool = preferred.length > 0 ? preferred : candidates;
    if (this.activeBeacon) {
      return [...pool].sort(
        (a, b) =>
          Math.hypot(a.x - this.activeBeacon!.x, a.z - this.activeBeacon!.z) -
          Math.hypot(b.x - this.activeBeacon!.x, b.z - this.activeBeacon!.z),
      )[0];
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private updateWorkerAI(
    a: AntEntity,
    dt: number,
    mods: ReturnType<AntWorldEngine['getModifiers']>,
    ambientOnly: boolean,
  ): void {
    const speed = 3.1 * mods.workerSpeedMult;

    // Update visible carried resource mesh
    a.model.carryLeaf.visible = a.carrying === 'food';
    a.model.carryWood.visible = a.carrying === 'wood';
    a.model.carryAmber.visible = a.carrying === 'amber';

    if (a.state === 'idle') {
      const node = this.pickBestResourceNode();
      if (node) {
        a.targetNodeId = node.id;
        a.state = 'to_resource';
      }
    } else if (a.state === 'to_resource') {
      const node = this.resourceNodes.find((n) => n.id === a.targetNodeId);
      if (!node || node.amount < 4) {
        a.state = 'idle';
        return;
      }
      const dist = this.moveActorToward(a, node.x, node.z, speed, dt);
      if (dist < 1.25) {
        a.state = 'harvesting';
        a.harvestTimer = 1.4 / mods.workerHarvestMult;
      }
    } else if (a.state === 'harvesting') {
      const node = this.resourceNodes.find((n) => n.id === a.targetNodeId);
      if (!node) {
        a.state = 'idle';
        return;
      }
      // Mandible bite motion
      a.harvestTimer -= dt;
      const chomp = Math.sin(this.clockElapsed * 16 + a.id) * 0.25;
      a.model.mandibles[0].rotation.y = chomp;
      a.model.mandibles[1].rotation.y = -chomp;
      if (a.harvestTimer <= 0) {
        const baseAmt = node.type === 'amber' ? 5 : 8;
        const amt = Math.min(Math.round(node.amount), baseAmt + mods.workerCarryBonus);
        if (!ambientOnly) node.amount = Math.max(0, node.amount - amt);
        a.carrying = node.type;
        a.carryAmount = amt;
        a.state = 'returning';
      }
    } else if (a.state === 'returning') {
      const dist = this.moveActorToward(a, 0, 3.45, speed * 0.94, dt);
      if (dist < 0.95) {
        if (!ambientOnly && a.carrying) {
          const bonus = a.carryAmount + mods.depositYieldBonus;
          const delta: Partial<Resources> = { [a.carrying]: bonus };
          if (Math.random() < mods.amberBonusChance) {
            delta.amber = (delta.amber ?? 0) + 3;
          }
          const added = addResourcesClamped(this.resources, delta, mods.maxStorage);
          this.resources = added.next;
          this.resourcesGathered += added.gained;
          this.spawnBurst(0, 1.15, 3.45, a.carrying === 'amber' ? 0xffb328 : 0x76d658, 5, 2.0);
          this.sound.playDeposit();
        }
        a.carrying = null;
        a.carryAmount = 0;
        a.state = 'idle';
      }
    }
  }

  private updateSoldierAI(
    a: AntEntity,
    dt: number,
    mods: ReturnType<AntWorldEngine['getModifiers']>,
  ): void {
    const target = this.findNearestEnemy(a.x, a.z, 13.5);
    if (target) {
      const dist = this.moveActorToward(a, target.x, target.z, 3.6, dt);
      if (dist < 1.25 && a.attackCooldown <= 0) {
        const nearBeacon =
          this.activeBeacon &&
          Math.hypot(a.x - this.activeBeacon.x, a.z - this.activeBeacon.z) < 5.5;
        const dmg = Math.round(
          22 * mods.soldierDmgMult * (nearBeacon ? mods.beaconAuraMult : 1.0),
        );
        this.damageEnemy(target, dmg, false);
        a.attackCooldown = 0.72;
        this.sound.playHit(false);
        a.model.mandibles[0].rotation.y = 0.55;
        a.model.mandibles[1].rotation.y = -0.55;
      }
    } else {
      a.patrolAngle += dt * 0.48;
      const anchorX = this.activeBeacon ? this.activeBeacon.x : 0;
      const anchorZ = this.activeBeacon ? this.activeBeacon.z : 1.2;
      const rad = this.activeBeacon ? 2.2 : 5.1;
      const tx = anchorX + Math.cos(a.patrolAngle + a.id) * rad;
      const tz = anchorZ + Math.sin(a.patrolAngle + a.id) * rad;
      this.moveActorToward(a, tx, tz, 2.2, dt);
    }
  }

  private updateSpitterAI(
    a: AntEntity,
    dt: number,
    mods: ReturnType<AntWorldEngine['getModifiers']>,
  ): void {
    const range = 7.4 * mods.spitterRangeMult;
    const target = this.findNearestEnemy(a.x, a.z, range + 3.5);
    if (target) {
      const dist = Math.hypot(target.x - a.x, target.z - a.z);
      if (dist > range * 0.85) {
        this.moveActorToward(a, target.x, target.z, 2.75, dt);
      } else {
        a.yaw = Math.atan2(target.x - a.x, target.z - a.z);
        a.model.root.rotation.y = a.yaw;
      }
      if (dist <= range && a.attackCooldown <= 0) {
        this.fireProjectile(
          a.x,
          groundHeightAt(a.x, a.z) + 0.5,
          a.z,
          target.x,
          groundHeightAt(target.x, target.z) + 0.5 + target.yOffset,
          target.z,
          Math.round(18 * mods.spitterDmgMult),
          false,
        );
        a.attackCooldown = 1.15;
        this.sound.playAcid();
      }
    } else {
      a.patrolAngle += dt * 0.35;
      const tx = Math.cos(a.patrolAngle + a.id * 1.4) * 3.8;
      const tz = 1.0 + Math.sin(a.patrolAngle + a.id * 1.4) * 3.8;
      this.moveActorToward(a, tx, tz, 1.9, dt);
    }
  }

  private updateEnemyAI(
    e: EnemyEntity,
    dt: number,
    canStartWindup: boolean,
    reflectPct: number,
  ): void {
    // Pick nearest ant defender or worker, else mound entrance
    let targetAnt: AntEntity | null = null;
    let bestDist = e.type === 'spider' ? 9.5 : 6.2;
    for (const a of this.ants) {
      if (!a.alive) continue;
      if (e.type === 'spider' && a.caste === 'worker') {
        const d = Math.hypot(a.x - e.x, a.z - e.z) * 0.85;
        if (d < bestDist) {
          bestDist = d;
          targetAnt = a;
        }
      } else {
        const d = Math.hypot(a.x - e.x, a.z - e.z);
        if (d < bestDist) {
          bestDist = d;
          targetAnt = a;
        }
      }
    }

    const goalX = targetAnt ? targetAnt.x : 0;
    const goalZ = targetAnt ? targetAnt.z : 3.45;
    const dist = Math.hypot(goalX - e.x, goalZ - e.z);

    // Distinct archetype movement & telegraph policies
    if (e.isWindingUp) {
      e.windupTimer -= dt;
      e.telegraphRing.visible = true;
      e.telegraphRing.position.set(e.x, groundHeightAt(e.x, e.z) + 0.08, e.z);
      const pulse = 1 + (1 - e.windupTimer / 0.5) * 0.55;
      e.telegraphRing.scale.setScalar(pulse);
      if (e.windupTimer <= 0) {
        e.isWindingUp = false;
        e.telegraphRing.visible = false;
        e.attackCooldown = e.type === 'wasp' ? 2.1 : 1.35;
        if (e.type === 'wasp') {
          this.fireProjectile(
            e.x,
            groundHeightAt(e.x, e.z) + 1.15,
            e.z,
            goalX,
            groundHeightAt(goalX, goalZ) + 0.45,
            goalZ,
            e.damage,
            true,
          );
          this.sound.playAcid();
        } else if (targetAnt && dist < e.attackRange + 1.3) {
          this.damageAnt(targetAnt, e.damage, e, reflectPct);
        } else if (!targetAnt && Math.hypot(e.x, e.z - 3.45) < 3.2) {
          this.queenHp = Math.max(0, this.queenHp - e.damage);
          this.cameraShake = Math.min(1, this.cameraShake + 0.35);
          this.spawnBurst(0, 1.3, 2.3, 0xff4c36, 10, 3.2);
          this.sound.playHit(true);
        }
      }
      return;
    }

    e.telegraphRing.visible = false;

    if (e.type === 'wasp') {
      // Hovering ranged kiter
      if (dist > e.attackRange * 0.85) {
        this.moveEnemyToward(e, goalX, goalZ, e.speed, dt);
      } else {
        const perpX = -(goalZ - e.z) / Math.max(0.1, dist);
        const perpZ = (goalX - e.x) / Math.max(0.1, dist);
        this.moveEnemyToward(e, e.x + perpX * e.flankAngle * 2, e.z + perpZ * e.flankAngle * 2, e.speed * 0.65, dt);
      }
      e.yOffset = Math.sin(this.clockElapsed * 6 + e.id) * 0.16;
      if (e.model.wings) {
        const flap = Math.sin(this.clockElapsed * 42) * 0.65;
        e.model.wings[0].rotation.z = flap;
        e.model.wings[1].rotation.z = -flap;
      }
    } else if (e.type === 'spider' && dist > 3.2 && dist < 8.5) {
      // Flanker strafe arc toward target
      const ang = Math.atan2(goalZ - e.z, goalX - e.x) + e.flankAngle * 0.48;
      this.moveEnemyToward(e, e.x + Math.cos(ang) * 3, e.z + Math.sin(ang) * 3, e.speed, dt);
    } else {
      // Beetle / Boss direct armored charge
      this.moveEnemyToward(e, goalX, goalZ, e.speed, dt);
    }

    if (dist <= e.attackRange && e.attackCooldown <= 0 && canStartWindup) {
      e.isWindingUp = true;
      e.windupTimer = 0.48;
    }
  }

  private damageAnt(ant: AntEntity, dmg: number, attacker: EnemyEntity, reflectPct: number): void {
    ant.hp -= dmg;
    ant.hitFlash = 0.12;
    this.spawnBurst(ant.x, groundHeightAt(ant.x, ant.z) + 0.45, ant.z, 0xff5a36, 4, 2.2);
    if (reflectPct > 0 && ant.caste === 'soldier') {
      this.damageEnemy(attacker, Math.max(3, Math.round(dmg * reflectPct)), false);
    }
    if (ant.hp <= 0) {
      ant.alive = false;
      ant.koTimer = 0.4;
      this.spawnBurst(ant.x, groundHeightAt(ant.x, ant.z) + 0.4, ant.z, 0x702818, 8, 3.0);
    }
  }

  private damageEnemy(enemy: EnemyEntity, dmg: number, heavy: boolean): void {
    if (!enemy.alive) return;
    enemy.hp -= dmg;
    enemy.hitFlash = 0.14;
    for (const m of enemy.model.flashMaterials) {
      m.emissive.setHex(0xffffff);
      m.emissiveIntensity = 0.75;
    }
    this.spawnBurst(
      enemy.x,
      groundHeightAt(enemy.x, enemy.z) + 0.5 + enemy.yOffset,
      enemy.z,
      0xffe066,
      heavy ? 10 : 5,
      heavy ? 3.8 : 2.4,
    );

    if (enemy.hp <= 0) {
      enemy.alive = false;
      enemy.koTimer = 0.42;
      this.enemiesDefeated += 1;
      if (enemy.type === 'boss_stag') {
        this.bossDefeated = true;
        this.hitstopTimer = 0.075;
        this.cameraShake = 0.85;
      } else {
        this.hitstopTimer = 0.032;
        this.cameraShake = Math.min(0.6, this.cameraShake + 0.18);
      }
      const rewardAmber = enemy.type === 'boss_stag' ? 50 : enemy.type === 'wasp' ? 8 : 5;
      const added = addResourcesClamped(
        this.resources,
        { amber: rewardAmber, food: enemy.type === 'boss_stag' ? 60 : 4 },
        this.getModifiers().maxStorage,
      );
      this.resources = added.next;
      this.resourcesGathered += added.gained;
      this.spawnBurst(
        enemy.x,
        groundHeightAt(enemy.x, enemy.z) + 0.55,
        enemy.z,
        0xffa824,
        enemy.type === 'boss_stag' ? 28 : 14,
        4.6,
      );
      this.sound.playEnemyKill();
    }
  }

  private decayFlash(mats: THREE.MeshStandardMaterial[], timer: number, _dt: number): void {
    if (timer <= 0.02) {
      for (const m of mats) {
        if (m.emissive.getHex() === 0xffffff) {
          m.emissive.setHex(0x000000);
          m.emissiveIntensity = 0;
        }
      }
    }
  }

  private updateTurrets(dt: number, mods: ReturnType<AntWorldEngine['getModifiers']>): void {
    const range = 9.5 * mods.spitterRangeMult;
    for (const t of this.turrets) {
      t.cooldown = Math.max(0, t.cooldown - dt);
      for (const ring of t.model.rings) ring.rotation.z += dt * 1.4;
      const target = this.findNearestEnemy(t.x, t.z, range);
      if (target) {
        const yaw = Math.atan2(target.x - t.x, target.z - t.z);
        t.model.head.rotation.y = yaw;
        if (t.cooldown <= 0) {
          this.fireProjectile(
            t.x,
            groundHeightAt(t.x, t.z) + 0.95,
            t.z,
            target.x,
            groundHeightAt(target.x, target.z) + 0.5 + target.yOffset,
            target.z,
            Math.round((20 + (t.level - 1) * 14) * mods.turretDmgMult),
            false,
          );
          t.cooldown = Math.max(0.45, 0.95 - (t.level - 1) * 0.16);
          this.sound.playAcid();
        }
      }
    }
  }

  private fireProjectile(
    sx: number,
    sy: number,
    sz: number,
    tx: number,
    ty: number,
    tz: number,
    damage: number,
    fromEnemy: boolean,
  ): void {
    const mesh = new THREE.Mesh(this.acidGeo, fromEnemy ? this.acidMatEnemy : this.acidMatAlly);
    mesh.position.set(sx, sy, sz);
    this.scene.add(mesh);

    const dx = tx - sx;
    const dy = ty - sy;
    const dz = tz - sz;
    const len = Math.max(0.1, Math.hypot(dx, dy, dz));
    const speed = fromEnemy ? 9.5 : 13.5;
    this.projectiles.push({
      active: true,
      fromEnemy,
      x: sx,
      y: sy,
      z: sz,
      vx: (dx / len) * speed,
      vy: (dy / len) * speed,
      vz: (dz / len) * speed,
      damage,
      life: 1.8,
      mesh,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.mesh.position.set(p.x, p.y, p.z);

      let hit = false;
      if (p.fromEnemy) {
        for (const a of this.ants) {
          if (a.alive && Math.hypot(a.x - p.x, a.z - p.z) < 0.75) {
            a.hp -= p.damage;
            a.hitFlash = 0.12;
            if (a.hp <= 0) {
              a.alive = false;
              a.koTimer = 0.4;
            }
            hit = true;
            break;
          }
        }
        if (!hit && Math.hypot(p.x, p.z - 3.45) < 1.55) {
          this.queenHp = Math.max(0, this.queenHp - p.damage);
          this.cameraShake = Math.min(1, this.cameraShake + 0.18);
          hit = true;
        }
      } else {
        for (const e of this.enemies) {
          if (e.alive && Math.hypot(e.x - p.x, e.z - p.z) < 1.05) {
            this.damageEnemy(e, p.damage, false);
            this.spawnBurst(p.x, p.y, p.z, 0x82ff44, 5, 2.2);
            hit = true;
            break;
          }
        }
      }

      if (hit || p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private findNearestEnemy(x: number, z: number, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRange;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private moveActorToward(
    a: AntEntity,
    tx: number,
    tz: number,
    speed: number,
    dt: number,
  ): number {
    const dx = tx - a.x;
    const dz = tz - a.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.08) {
      const step = Math.min(dist, speed * dt);
      a.x += (dx / dist) * step;
      a.z += (dz / dist) * step;
      a.yaw = Math.atan2(dx, dz);
      a.gaitPhase += step * 9.5;
    }
    const y = groundHeightAt(a.x, a.z);
    a.model.root.position.set(a.x, y, a.z);
    a.model.root.rotation.y = a.yaw;
    this.animateTripodLegs(a.model, a.gaitPhase);
    return dist;
  }

  private moveEnemyToward(
    e: EnemyEntity,
    tx: number,
    tz: number,
    speed: number,
    dt: number,
  ): void {
    const dx = tx - e.x;
    const dz = tz - e.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.08) {
      const step = Math.min(dist, speed * dt);
      e.x += (dx / dist) * step;
      e.z += (dz / dist) * step;
      e.yaw = Math.atan2(dx, dz);
      e.gaitPhase += step * 7.2;
    }
    const y = groundHeightAt(e.x, e.z) + e.yOffset;
    e.model.root.position.set(e.x, y, e.z);
    e.model.root.rotation.y = e.yaw;
    this.animateTripodLegs(e.model, e.gaitPhase);
  }

  private animateTripodLegs(
    model: { leftLegs: THREE.Object3D[]; rightLegs: THREE.Object3D[] },
    phase: number,
  ): void {
    for (let i = 0; i < model.leftLegs.length; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const swing = Math.sin(phase) * 0.32 * dir;
      model.leftLegs[i].rotation.x = swing;
      if (model.rightLegs[i]) {
        model.rightLegs[i].rotation.x = -swing;
      }
    }
  }

  private updateAtmosphere(dt: number): void {
    const elev = getSunElevation(this.timeOfDay);
    const dayFactor = THREE.MathUtils.clamp((elev + 0.2) / 0.85, 0, 1);
    const duskFactor = Math.max(0, 1 - Math.abs(elev - 0.05) * 4.2);

    const angle = this.timeOfDay * Math.PI * 2 - Math.PI * 0.3;
    this.sunLight.position.set(
      Math.cos(angle) * 26,
      Math.max(4, Math.sin(angle) * 32 + 10),
      Math.sin(angle * 0.7) * 18 + 8,
    );

    if (this.weather === 'rain') {
      _skyTarget.setHex(0x4b5c69).lerp(_color.setHex(0x131d28), 1 - dayFactor);
      _fogTarget.copy(_skyTarget);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.65, 1.15, dayFactor);
      this.soilMat.roughness = THREE.MathUtils.damp(this.soilMat.roughness, 0.48, 2, dt);
    } else if (this.weather === 'fog') {
      _skyTarget.setHex(0xb4c0be).lerp(_color.setHex(0x283238), 1 - dayFactor);
      _fogTarget.copy(_skyTarget);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.55, 1.45, dayFactor);
      this.soilMat.roughness = THREE.MathUtils.damp(this.soilMat.roughness, 0.85, 2, dt);
    } else if (this.weather === 'heat') {
      _skyTarget.setHex(0xd4b678).lerp(_color.setHex(0x2a1c14), 1 - dayFactor);
      _fogTarget.copy(_skyTarget);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.9, 2.55, dayFactor);
      this.soilMat.roughness = THREE.MathUtils.damp(this.soilMat.roughness, 0.94, 2, dt);
    } else {
      // Clear sky gradient across Dawn / Day / Dusk / Night
      _skyTarget.setHex(0x151e34).lerp(_color.setHex(0x88bfd6), dayFactor);
      _skyTarget.lerp(_color.setHex(0xe08f56), duskFactor * 0.58);
      _fogTarget.copy(_skyTarget);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.45, 2.25, dayFactor);
      this.soilMat.roughness = THREE.MathUtils.damp(this.soilMat.roughness, 0.86, 2, dt);
    }

    _sunColor.setHex(0x9fb8ff).lerp(_color.setHex(0xfff0cc), dayFactor);
    _sunColor.lerp(_color.setHex(0xff9f59), duskFactor * 0.65);
    this.sunLight.color.copy(_sunColor);

    _hemiSky.setHex(0x3a4d78).lerp(_color.setHex(0xc4e2ff), dayFactor);
    _hemiGround.setHex(0x241910).lerp(_color.setHex(0x6b4c2d), dayFactor);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.42, 0.72, dayFactor);

    if (this.view === 'chambers') {
      _skyTarget.setHex(0x1f130b);
    }
    (this.scene.background as THREE.Color).lerp(_skyTarget, 1 - Math.exp(-5 * dt));
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(this.scene.background as THREE.Color);
    const targetDensity =
      this.view === 'chambers'
        ? 0.004
        : this.weather === 'fog'
          ? 0.032
          : this.weather === 'rain'
            ? 0.02
            : 0.011;
    fog.density = THREE.MathUtils.damp(fog.density, targetDensity, 2.5, dt);

    // Stronger entrance amber glow at dusk/night
    this.entranceLight.intensity = THREE.MathUtils.lerp(4.2, 1.4, dayFactor);

    // Subtle rain / fireflies toggle
    this.rainMesh.visible = this.weather === 'rain' && this.view === 'surface';
    this.fireflyMesh.visible = dayFactor < 0.35 && this.view === 'surface';
  }

  private updateParticlesAndWeather(dt: number): void {
    // Update particle burst pool
    let pDirty = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        pDirty = true;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = 1 - p.age / p.life;
      _v1.set(p.x, p.y, p.z);
      _scale.setScalar(p.scale * t);
      _quat.identity();
      _mat4.compose(_v1, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
      pDirty = true;
    }
    if (pDirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Update rain streaks
    if (this.rainMesh.visible) {
      _quat.setFromEuler(_euler.set(0.08, 0, 0.14));
      _scale.set(1, 1, 1);
      for (let i = 0; i < RAIN_COUNT; i++) {
        let rx = this.rainPositions[i * 3] - 2.6 * dt;
        let ry = this.rainPositions[i * 3 + 1] - 22 * dt;
        const rz = this.rainPositions[i * 3 + 2];
        if (ry < 0) {
          ry = 20 + Math.random() * 4;
          rx = (Math.random() - 0.5) * 44;
        }
        this.rainPositions[i * 3] = rx;
        this.rainPositions[i * 3 + 1] = ry;
        _v1.set(rx, ry, rz);
        _mat4.compose(_v1, _quat, _scale);
        this.rainMesh.setMatrixAt(i, _mat4);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Update night fireflies
    if (this.fireflyMesh.visible) {
      _quat.identity();
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        const bx = this.fireflySeeds[i * 4];
        const by = this.fireflySeeds[i * 4 + 1];
        const bz = this.fireflySeeds[i * 4 + 2];
        const ph = this.fireflySeeds[i * 4 + 3];
        const t = this.clockElapsed * 0.9 + ph;
        _v1.set(bx + Math.sin(t) * 1.4, by + Math.cos(t * 1.3) * 0.45, bz + Math.cos(t * 0.8) * 1.4);
        const s = 0.65 + Math.sin(t * 3.1) * 0.45;
        _scale.setScalar(s);
        _mat4.compose(_v1, _quat, _scale);
        this.fireflyMesh.setMatrixAt(i, _mat4);
      }
      this.fireflyMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private animateQueenAndBeacon(_dt: number): void {
    if (this.queenModel) {
      const breathe = Math.sin(this.clockElapsed * 2.2) * 0.04;
      this.queenModel.bodyGroup.scale.set(1.85 + breathe, 1.85 - breathe * 0.5, 1.85 + breathe);
      this.queenModel.mandibles[0].rotation.y = Math.sin(this.clockElapsed * 1.7) * 0.14;
      this.queenModel.mandibles[1].rotation.y = -Math.sin(this.clockElapsed * 1.7) * 0.14;
    }
    if (this.beaconGroup.visible) {
      this.beaconGroup.children[1].position.y = 1.05 + Math.sin(this.clockElapsed * 3.2) * 0.18;
      this.beaconGroup.children[1].rotation.y = this.clockElapsed * 1.8;
    }
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'title') {
      const dist = 18.5;
      _v2.set(Math.sin(this.titleAngle) * dist, 10.5, Math.cos(this.titleAngle) * dist);
      this.camera.position.lerp(_v2, 1 - Math.exp(-4.0 * dt));
      this.camera.lookAt(0, 1.1, 0);
      return;
    }

    if (this.view === 'chambers') {
      // Shift look target down slightly so all 5 chambers sit cleanly above the bottom ChambersModal
      _v2.set(CHAMBERS_ORIGIN.x, CHAMBERS_ORIGIN.y + 0.6, CHAMBERS_ORIGIN.z + 18.8);
      this.camera.position.lerp(_v2, 1 - Math.exp(-5.5 * dt));
      this.camera.lookAt(CHAMBERS_ORIGIN.x, CHAMBERS_ORIGIN.y + 0.1, CHAMBERS_ORIGIN.z - 0.5);
      return;
    }

    this.camTarget.lerp(this.camGoal, 1 - Math.exp(-7 * dt));
    this.camYaw = THREE.MathUtils.damp(this.camYaw, this.camYawGoal, 7, dt);
    this.camDist = THREE.MathUtils.damp(this.camDist, this.camDistGoal, 7, dt);

    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;
    this.cameraShake = Math.max(0, this.cameraShake - dt * 2.2);
    const shake = this.cameraShake * this.cameraShake * 0.55;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * horiz + sx,
      this.camTarget.y + vert + sy,
      this.camTarget.z + Math.cos(this.camYaw) * horiz,
    );
    this.camera.lookAt(this.camTarget.x, this.camTarget.y + 0.5, this.camTarget.z);
  }

  private pushHudSnapshot(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 130) return;
    this.lastHudPush = now;

    const mods = this.getModifiers();
    let workers = 0;
    let soldiers = 0;
    let spitters = 0;
    for (const a of this.ants) {
      if (!a.alive) continue;
      if (a.caste === 'worker') workers++;
      else if (a.caste === 'soldier') soldiers++;
      else spitters++;
    }

    const boss = this.enemies.find((e) => e.alive && e.type === 'boss_stag');
    const score = computeScore(
      this.resourcesGathered,
      this.enemiesDefeated,
      this.chamberLevels,
      this.day,
    );

    const turretMinLevel =
      this.turrets.length > 0 ? Math.min(...this.turrets.map((t) => t.level)) : 0;

    this.onHudUpdate({
      mode: this.mode,
      view: this.view,
      resources: {
        food: Math.round(this.resources.food),
        wood: Math.round(this.resources.wood),
        amber: Math.round(this.resources.amber),
      },
      storageCap: mods.maxStorage,
      queenHp: Math.round(this.queenHp),
      queenMaxHp: this.queenMaxHp,
      antCounts: {
        worker: workers,
        soldier: soldiers,
        spitter: spitters,
        total: workers + soldiers + spitters,
      },
      popCap: mods.maxPop,
      day: this.day,
      timeOfDay: this.timeOfDay,
      dayPhase: getDayPhase(this.timeOfDay),
      weather: this.weather,
      pheromoneFocus: this.pheromoneFocus,
      skillPoints: this.skillPoints,
      unlockedSkills: [...this.unlockedSkills],
      chamberLevels: { ...this.chamberLevels },
      turretsBuilt: this.turrets.length,
      turretMaxSlots: TURRET_MAX_SLOTS,
      turretMinLevel,
      enemyCount: this.enemies.filter((e) => e.alive).length,
      waveActive: this.waveActive,
      waveNumber: this.waveNumber,
      nextWaveIn: Math.max(0, Math.round(this.nextWaveIn)),
      bossHpPct: boss ? Math.max(0, Math.round((boss.hp / boss.maxHp) * 100)) : null,
      enemiesDefeated: this.enemiesDefeated,
      resourcesGathered: Math.round(this.resourcesGathered),
      score,
      bestScore: Math.max(this.bestScore, score),
      clearTimeSec: Math.round(this.elapsedPlayTime),
      endlessMode: this.endlessMode,
      muted: this.sound.isMuted(),
      statusBanner: this.statusBanner,
      activeBeacon: this.activeBeacon,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.cleanupListeners();
    this.sound.setRainAmbience(false);
    this.textures.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { VICTORY_DAY };
