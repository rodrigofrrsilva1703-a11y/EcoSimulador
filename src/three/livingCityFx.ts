import * as THREE from 'three';
import {
  CityEconomyState,
  CityTile,
  DemographicsState,
  MonthlySnapshot,
  UrbanSideEffectsState,
} from '../types/economy';
import {
  BUILDING_BY_TYPE,
  hasAdjacentRoad,
  isValidGridCoord,
  tileIndex,
  tileToWorld,
} from '../engine/cityGrid';

// ============================================================================
// 1. REAL ROAD TRAFFIC SYSTEM (Cars, Cargo Trucks & City Buses on Built Roads)
// ============================================================================

interface VehicleAgent {
  group: THREE.Group;
  kind: 'car' | 'truck' | 'bus';
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  t: number;
  baseSpeed: number;
  heading: number;
}

export class RoadTrafficSystem {
  public readonly group = new THREE.Group();
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private headlightMat: THREE.MeshStandardMaterial;
  private taillightMat: THREE.MeshStandardMaterial;
  private vehicles: VehicleAgent[] = [];
  private roadList: Array<{ x: number; z: number }> = [];
  private roadSet = new Set<number>();

  constructor(maxVehicles = 36) {
    const unitBox = this.regGeo(new THREE.BoxGeometry(1, 1, 1));
    const wheelGeo = this.regGeo(new THREE.CylinderGeometry(0.065, 0.065, 0.05, 8));
    wheelGeo.rotateZ(Math.PI / 2);

    const wheelMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 }));
    const glassMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.6 }));
    this.headlightMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef9c3,
        emissive: 0xfef08a,
        emissiveIntensity: 0.25,
        roughness: 0.2,
      })
    );
    this.taillightMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xfb7185,
        emissive: 0xe11d48,
        emissiveIntensity: 0.2,
        roughness: 0.25,
      })
    );

    const carColors = [0xef4444, 0x38bdf8, 0xf59e0b, 0x10b981, 0xf8fafc, 0x8b5cf6, 0xec4899];
    const carMats = carColors.map((c) =>
      this.regMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.28 }))
    );
    const truckCabMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.25 }));
    const cargoMats = [
      this.regMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 })),
      this.regMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 })),
      this.regMat(new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.55 })),
    ];
    const busMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42, metalness: 0.18 }));

    const addPart = (
      parent: THREE.Group,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      scale?: [number, number, number]
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (scale) m.scale.set(scale[0], scale[1], scale[2]);
      m.castShadow = true;
      parent.add(m);
    };

    for (let i = 0; i < maxVehicles; i++) {
      const kind: 'car' | 'truck' | 'bus' =
        i % 7 === 0 ? 'bus' : i % 4 === 0 ? 'truck' : 'car';
      const vg = new THREE.Group();

      if (kind === 'car') {
        const bodyMat = carMats[i % carMats.length];
        addPart(vg, unitBox, bodyMat, [0, 0.12, 0], [0.28, 0.12, 0.54]);
        addPart(vg, unitBox, glassMat, [0, 0.21, -0.02], [0.23, 0.1, 0.27]);
        // 4 wheels
        for (const [wx, wz] of [[-0.14, 0.15], [0.14, 0.15], [-0.14, -0.15], [0.14, -0.15]]) {
          addPart(vg, wheelGeo, wheelMat, [wx, 0.065, wz]);
        }
        // Headlights (+Z front) & taillights (-Z back)
        addPart(vg, unitBox, this.headlightMat, [-0.085, 0.12, 0.275], [0.06, 0.045, 0.02]);
        addPart(vg, unitBox, this.headlightMat, [0.085, 0.12, 0.275], [0.06, 0.045, 0.02]);
        addPart(vg, unitBox, this.taillightMat, [-0.085, 0.12, -0.275], [0.06, 0.04, 0.02]);
        addPart(vg, unitBox, this.taillightMat, [0.085, 0.12, -0.275], [0.06, 0.04, 0.02]);
      } else if (kind === 'truck') {
        const cargoMat = cargoMats[i % cargoMats.length];
        addPart(vg, unitBox, truckCabMat, [0, 0.17, 0.24], [0.3, 0.22, 0.22]);
        addPart(vg, unitBox, glassMat, [0, 0.21, 0.34], [0.24, 0.1, 0.04]);
        addPart(vg, unitBox, cargoMat, [0, 0.22, -0.14], [0.33, 0.3, 0.5]);
        for (const [wx, wz] of [[-0.16, 0.24], [0.16, 0.24], [-0.16, -0.24], [0.16, -0.24]]) {
          addPart(vg, wheelGeo, wheelMat, [wx, 0.065, wz]);
        }
        addPart(vg, unitBox, this.headlightMat, [-0.1, 0.11, 0.355], [0.065, 0.05, 0.02]);
        addPart(vg, unitBox, this.headlightMat, [0.1, 0.11, 0.355], [0.065, 0.05, 0.02]);
        addPart(vg, unitBox, this.taillightMat, [-0.11, 0.11, -0.395], [0.065, 0.045, 0.02]);
        addPart(vg, unitBox, this.taillightMat, [0.11, 0.11, -0.395], [0.065, 0.045, 0.02]);
      } else {
        // City Bus
        addPart(vg, unitBox, busMat, [0, 0.2, 0], [0.32, 0.26, 0.78]);
        addPart(vg, unitBox, glassMat, [0, 0.24, 0.02], [0.33, 0.11, 0.64]);
        for (const [wx, wz] of [[-0.16, 0.24], [0.16, 0.24], [-0.16, -0.24], [0.16, -0.24]]) {
          addPart(vg, wheelGeo, wheelMat, [wx, 0.065, wz]);
        }
        addPart(vg, unitBox, this.headlightMat, [-0.1, 0.12, 0.395], [0.065, 0.05, 0.02]);
        addPart(vg, unitBox, this.headlightMat, [0.1, 0.12, 0.395], [0.065, 0.05, 0.02]);
        addPart(vg, unitBox, this.taillightMat, [-0.1, 0.12, -0.395], [0.065, 0.045, 0.02]);
        addPart(vg, unitBox, this.taillightMat, [0.1, 0.12, -0.395], [0.065, 0.045, 0.02]);
      }

      vg.visible = false;
      this.group.add(vg);
      this.vehicles.push({
        group: vg,
        kind,
        fromX: 10,
        fromZ: 11,
        toX: 10,
        toZ: 12,
        t: (i * 0.23) % 1,
        baseSpeed: kind === 'car' ? 0.85 + (i % 4) * 0.12 : kind === 'bus' ? 0.58 : 0.64,
        heading: 0,
      });
    }
  }

  private regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private regMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public syncRoadNetwork(tiles: CityTile[]) {
    this.roadList = [];
    this.roadSet = new Set<number>();
    for (const tile of tiles) {
      if (tile.building === 'road') {
        this.roadList.push({ x: tile.x, z: tile.z });
        this.roadSet.add(tileIndex(tile.x, tile.z));
      }
    }
  }

  public setHeadlightIntensity(nightFactor: number) {
    const n = Math.max(0, Math.min(1, nightFactor));
    this.headlightMat.emissiveIntensity = 0.2 + n * 2.4;
    this.taillightMat.emissiveIntensity = 0.18 + n * 1.8;
  }

  private pickNextRoad(x: number, z: number, prevX: number, prevZ: number) {
    const dirs: Array<[number, number]> = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    const neighbors: Array<{ x: number; z: number }> = [];
    for (const [dx, dz] of dirs) {
      const nx = x + dx;
      const nz = z + dz;
      if (isValidGridCoord(nx, nz) && this.roadSet.has(tileIndex(nx, nz))) {
        neighbors.push({ x: nx, z: nz });
      }
    }
    if (neighbors.length === 0) return null;
    const forward = neighbors.filter((c) => !(c.x === prevX && c.z === prevZ));
    const pool = forward.length > 0 ? forward : neighbors;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  public update(dt: number, city: CityEconomyState, snapshot: MonthlySnapshot) {
    if (this.roadList.length < 2) {
      for (const v of this.vehicles) v.group.visible = false;
      return;
    }

    // Scale vehicle volume & speed with population & macroeconomic activity
    const popFactor = Math.min(1, 0.2 + city.metrics.populationUnits / 1600);
    const roadCap = Math.min(this.vehicles.length, Math.max(2, Math.floor(this.roadList.length * 0.85)));
    const crisisFactor =
      snapshot.socialStability < 24 || snapshot.supplyIndex < 38
        ? 0.12
        : snapshot.socialStability < 42 || snapshot.supplyIndex < 58
          ? 0.55
          : 1.0;
    const energyFactor =
      city.metrics.energyGenerated < city.metrics.energyConsumed ? 0.55 : 1.0;

    const activity = Math.max(0.08, Math.min(1.25, popFactor * crisisFactor * energyFactor));
    const targetCount = Math.min(
      roadCap,
      Math.max(crisisFactor < 0.2 ? 1 : 2, Math.round(roadCap * Math.min(1, activity * 1.15)))
    );
    const speedMult = crisisFactor < 0.2 ? 0.15 : 0.45 + activity * 0.72;

    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (i >= targetCount) {
        v.group.visible = false;
        continue;
      }

      const fromOk = this.roadSet.has(tileIndex(v.fromX, v.fromZ));
      const toOk = this.roadSet.has(tileIndex(v.toX, v.toZ));
      if (!fromOk || !toOk) {
        const seed = this.roadList[(i * 3) % this.roadList.length];
        const next = this.pickNextRoad(seed.x, seed.z, -1, -1);
        if (!next) {
          v.group.visible = false;
          continue;
        }
        v.fromX = seed.x;
        v.fromZ = seed.z;
        v.toX = next.x;
        v.toZ = next.z;
        v.t = (i * 0.17) % 0.9;
        const wA = tileToWorld(v.fromX, v.fromZ);
        const wB = tileToWorld(v.toX, v.toZ);
        v.heading = Math.atan2(wB.x - wA.x, wB.z - wA.z);
      }

      v.group.visible = true;
      v.t += dt * v.baseSpeed * speedMult;

      if (v.t >= 1) {
        const prevX = v.fromX;
        const prevZ = v.fromZ;
        v.fromX = v.toX;
        v.fromZ = v.toZ;
        const next = this.pickNextRoad(v.fromX, v.fromZ, prevX, prevZ);
        if (next) {
          v.toX = next.x;
          v.toZ = next.z;
        } else {
          v.toX = prevX;
          v.toZ = prevZ;
        }
        v.t -= 1;
      }

      const wA = tileToWorld(v.fromX, v.fromZ);
      const wB = tileToWorld(v.toX, v.toZ);
      const dx = wB.x - wA.x;
      const dz = wB.z - wA.z;
      const len = Math.hypot(dx, dz) || 1;

      // Right-hand lane offset
      const laneX = (-dz / len) * 0.28;
      const laneZ = (dx / len) * 0.28;
      v.group.position.set(wA.x + dx * v.t + laneX, 0.025, wA.z + dz * v.t + laneZ);

      // Smooth angular turning at intersections
      const targetHeading = Math.atan2(dx, dz);
      let diff = targetHeading - v.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      v.heading += diff * Math.min(1, dt * 11);
      v.group.rotation.y = v.heading;
    }
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries = [];
    this.materials = [];
  }
}

// ============================================================================
// 2. COASTAL BOATS & DISCREET SHORELINE WAVES
// ============================================================================

interface SeaBoat {
  group: THREE.Group;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  dir: number;
}

export class CoastalMarineSystem {
  public readonly group = new THREE.Group();
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private boats: SeaBoat[] = [];
  private navLightMat: THREE.MeshStandardMaterial;

  constructor() {
    const hullGeo = this.regGeo(new THREE.BoxGeometry(0.72, 0.28, 1.85));
    const bowGeo = this.regGeo(new THREE.ConeGeometry(0.46, 0.65, 4));
    bowGeo.rotateX(Math.PI / 2);
    bowGeo.rotateZ(Math.PI / 4);
    const cabinGeo = this.regGeo(new THREE.BoxGeometry(0.5, 0.34, 0.62));
    const mastGeo = this.regGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 6));
    const sailGeo = this.regGeo(new THREE.ConeGeometry(0.48, 1.12, 3));
    const beaconGeo = this.regGeo(new THREE.SphereGeometry(0.09, 8, 6));

    const whiteMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
    const hullColors = [0x0284c7, 0xd97706, 0x059669, 0xdc2626];
    const sailColors = [0xfef3c7, 0xe0f2fe, 0xfce7f3, 0xfef08a];
    this.navLightMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.35,
        roughness: 0.2,
      })
    );

    const routes: Array<[number, number, number, number, number]> = [
      [39, 37, 0.068, 0.3, 1],
      [44, 41, 0.052, 2.2, -1],
      [41, 45, 0.058, 4.1, 1],
      [48, 43, 0.044, 5.4, -1],
    ];

    routes.forEach(([rx, rz, speed, phase, dir], idx) => {
      const bg = new THREE.Group();
      const hullMat = this.regMat(
        new THREE.MeshStandardMaterial({ color: hullColors[idx % hullColors.length], roughness: 0.55 })
      );
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = 0.08;
      hull.castShadow = true;
      bg.add(hull);

      const bow = new THREE.Mesh(bowGeo, hullMat);
      bow.position.set(0, 0.08, 1.15);
      bg.add(bow);

      const cabin = new THREE.Mesh(cabinGeo, whiteMat);
      cabin.position.set(0, 0.32, -0.28);
      cabin.castShadow = true;
      bg.add(cabin);

      if (idx % 2 === 0) {
        // Stylized sailboat
        const sailMat = this.regMat(
          new THREE.MeshStandardMaterial({
            color: sailColors[idx % sailColors.length],
            roughness: 0.7,
            side: THREE.DoubleSide,
          })
        );
        const mast = new THREE.Mesh(mastGeo, whiteMat);
        mast.position.set(0, 0.85, 0.16);
        bg.add(mast);
        const sail = new THREE.Mesh(sailGeo, sailMat);
        sail.position.set(0, 0.92, 0.2);
        sail.scale.set(0.25, 1, 1.1);
        bg.add(sail);
      } else {
        // Cargo skiff with colorful crate
        const crate = new THREE.Mesh(cabinGeo, hullMat);
        crate.position.set(0, 0.32, 0.38);
        crate.scale.set(0.85, 0.72, 0.9);
        bg.add(crate);
      }

      const navLight = new THREE.Mesh(beaconGeo, this.navLightMat);
      navLight.position.set(0, 0.55, -0.28);
      bg.add(navLight);

      this.group.add(bg);
      this.boats.push({ group: bg, rx, rz, speed, phase, dir });
    });
  }

  private regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private regMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public setNightFactor(nightFactor: number) {
    this.navLightMat.emissiveIntensity = 0.25 + Math.max(0, Math.min(1, nightFactor)) * 2.2;
  }

  public update(tSec: number) {
    for (const b of this.boats) {
      const angle = tSec * b.speed * b.dir + b.phase;
      const x = Math.cos(angle) * b.rx;
      const z = Math.sin(angle) * b.rz;
      const dx = -Math.sin(angle) * b.rx * b.dir;
      const dz = Math.cos(angle) * b.rz * b.dir;
      b.group.position.set(x, -1.26 + Math.sin(tSec * 2.2 + b.phase) * 0.055, z);
      b.group.rotation.y = Math.atan2(dx, dz);
      b.group.rotation.z = Math.sin(tSec * 1.9 + b.phase) * 0.045;
      b.group.rotation.x = Math.cos(tSec * 1.5 + b.phase) * 0.03;
    }
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries = [];
    this.materials = [];
  }
}

// ============================================================================
// 3. INDUSTRIAL SMOKE PARTICLE POOL (Stops if Blackout or Severe Crisis)
// ============================================================================

interface SmokeParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  active: boolean;
  age: number;
  life: number;
  vx: number;
  vy: number;
  vz: number;
}

export class IndustrialSmokeSystem {
  public readonly group = new THREE.Group();
  private geo: THREE.IcosahedronGeometry;
  private particles: SmokeParticle[] = [];
  private emitters: Array<{ x: number; y: number; z: number }> = [];
  private spawnTimer = 0;
  private cursor = 0;

  constructor(maxParticles = 44) {
    this.geo = new THREE.IcosahedronGeometry(0.16, 0);
    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.95,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        mat,
        active: false,
        age: 0,
        life: 2.2,
        vx: 0,
        vy: 0.6,
        vz: 0,
      });
    }
  }

  public setEmitters(worldPoints: Array<{ x: number; y: number; z: number }>) {
    this.emitters = worldPoints;
  }

  public update(dt: number, isActiveEconomy: boolean, nightFactor: number) {
    // Emit new smoke puffs only when factories have power and economy isn't stalled
    if (isActiveEconomy && this.emitters.length > 0) {
      this.spawnTimer += dt;
      const interval = Math.max(0.08, 0.32 / Math.max(1, Math.min(this.emitters.length, 6)));
      if (this.spawnTimer >= interval) {
        this.spawnTimer = 0;
        const em = this.emitters[this.cursor % this.emitters.length];
        this.cursor = (this.cursor + 1) % this.emitters.length;

        const slot = this.particles.find((p) => !p.active);
        if (slot) {
          slot.active = true;
          slot.age = 0;
          slot.life = 1.9 + Math.random() * 0.9;
          slot.vx = 0.22 + (Math.random() - 0.3) * 0.14;
          slot.vy = 0.55 + Math.random() * 0.25;
          slot.vz = 0.12 + (Math.random() - 0.5) * 0.14;
          slot.mesh.position.set(em.x, em.y, em.z);
          slot.mesh.scale.setScalar(0.55);
          slot.mesh.visible = true;
          slot.mat.color.setHex(nightFactor > 0.55 ? 0x94a3b8 : 0xe2e8f0);
        }
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        p.active = false;
        p.mesh.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const sc = 0.55 + t * 1.9;
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = Math.sin(t * Math.PI) * 0.42;
    }
  }

  public dispose() {
    this.geo.dispose();
    for (const p of this.particles) {
      p.mat.dispose();
    }
    this.particles = [];
  }
}

// ============================================================================
// 4. HIGH-RES FLOATING 3D STATUS ICON SPRITES (⚡ 🛣️ 📦 📢)
// ============================================================================

export type StatusIconKind =
  | 'no_power'
  | 'no_water'
  | 'no_road'
  | 'shortage'
  | 'protest'
  | 'skilled'
  | 'pollution'
  | 'security';

function createStatusBadgeTexture(kind: StatusIconKind): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const palette: Record<StatusIconKind, { ring: string; glow: string; fill: string }> = {
      no_power: { ring: '#fbbf24', glow: 'rgba(251,191,36,0.45)', fill: 'rgba(15,23,42,0.88)' },
      no_water: { ring: '#38bdf8', glow: 'rgba(56,189,248,0.5)', fill: 'rgba(15,23,42,0.9)' },
      no_road: { ring: '#fb923c', glow: 'rgba(251,146,60,0.45)', fill: 'rgba(15,23,42,0.88)' },
      shortage: { ring: '#f59e0b', glow: 'rgba(245,158,11,0.45)', fill: 'rgba(15,23,42,0.88)' },
      protest: { ring: '#fb7185', glow: 'rgba(251,113,133,0.52)', fill: 'rgba(30,10,20,0.9)' },
      skilled: { ring: '#a78bfa', glow: 'rgba(167,139,250,0.52)', fill: 'rgba(20,14,42,0.92)' },
      pollution: { ring: '#94a3b8', glow: 'rgba(148,163,184,0.48)', fill: 'rgba(30,36,46,0.92)' },
      security: { ring: '#f43f5e', glow: 'rgba(244,63,94,0.5)', fill: 'rgba(28,12,24,0.92)' },
    };
    const p = palette[kind];

    // Outer soft halo
    ctx.beginPath();
    ctx.arc(64, 64, 56, 0, Math.PI * 2);
    ctx.fillStyle = p.glow;
    ctx.fill();

    // Translucent dark circle + luminous rim
    ctx.beginPath();
    ctx.arc(64, 64, 46, 0, Math.PI * 2);
    ctx.fillStyle = p.fill;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = p.ring;
    ctx.stroke();

    // Crisp vector icon inside badge
    ctx.save();
    ctx.translate(64, 64);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (kind === 'no_power') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(4, -26);
      ctx.lineTo(-16, 4);
      ctx.lineTo(-2, 4);
      ctx.lineTo(-8, 26);
      ctx.lineTo(18, -4);
      ctx.lineTo(3, -4);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'no_water') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.bezierCurveTo(18, -2, 20, 12, 14, 19);
      ctx.arc(0, 12, 16, 0.3, Math.PI - 0.3);
      ctx.bezierCurveTo(-20, 12, -18, -2, 0, -25);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-21, -21);
      ctx.lineTo(21, 21);
      ctx.stroke();
    } else if (kind === 'no_road') {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(-10, -22);
      ctx.lineTo(10, -22);
      ctx.lineTo(22, 22);
      ctx.lineTo(-22, 22);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(0, 18);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-22, -22);
      ctx.lineTo(22, 22);
      ctx.stroke();
    } else if (kind === 'shortage') {
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-20, -16, 40, 34);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3.5;
      ctx.strokeRect(-20, -16, 40, 34);
      ctx.beginPath();
      ctx.moveTo(-20, -3);
      ctx.lineTo(20, -3);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 7);
    } else if (kind === 'skilled') {
      // Graduation cap (missing skilled professionals)
      ctx.fillStyle = '#c4b5fd';
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(26, -6);
      ctx.lineTo(0, 8);
      ctx.lineTo(-26, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#8b5cf6';
      ctx.beginPath();
      ctx.moveTo(-15, 2);
      ctx.lineTo(-15, 16);
      ctx.quadraticCurveTo(0, 24, 15, 16);
      ctx.lineTo(15, 2);
      ctx.lineTo(0, 10);
      ctx.closePath();
      ctx.fill();
      // Gold tassel
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(22, -4);
      ctx.lineTo(22, 16);
      ctx.stroke();
    } else if (kind === 'pollution') {
      // Gray smoke / pollution cloud
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(-13, 6, 13, 0, Math.PI * 2);
      ctx.arc(0, -3, 16, 0, Math.PI * 2);
      ctx.arc(14, 6, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(-15, 6, 30, 12);
    } else if (kind === 'security') {
      // Alert shield with !
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.lineTo(21, -15);
      ctx.lineTo(18, 8);
      ctx.quadraticCurveTo(0, 26, 0, 26);
      ctx.quadraticCurveTo(0, 26, -18, 8);
      ctx.lineTo(-21, -15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 2);
    } else {
      // Protest megaphone
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.moveTo(-20, -4);
      ctx.lineTo(12, -20);
      ctx.lineTo(12, 16);
      ctx.lineTo(-20, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(-16, 4, 8, 16);
      ctx.strokeStyle = '#fecdd3';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(14, -2, 10, -0.7, 0.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(14, -2, 18, -0.75, 0.75);
      ctx.stroke();
    }

    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ActiveStatusSprite {
  sprite: THREE.Sprite;
  baseY: number;
  phase: number;
}

export class FloatingStatusSystem {
  public readonly group = new THREE.Group();
  private textures: Record<StatusIconKind, THREE.CanvasTexture>;
  private materials: Record<StatusIconKind, THREE.SpriteMaterial>;
  private pool: ActiveStatusSprite[] = [];

  constructor(maxIcons = 32) {
    this.textures = {
      no_power: createStatusBadgeTexture('no_power'),
      no_water: createStatusBadgeTexture('no_water'),
      no_road: createStatusBadgeTexture('no_road'),
      shortage: createStatusBadgeTexture('shortage'),
      protest: createStatusBadgeTexture('protest'),
      skilled: createStatusBadgeTexture('skilled'),
      pollution: createStatusBadgeTexture('pollution'),
      security: createStatusBadgeTexture('security'),
    };
    this.materials = {
      no_power: new THREE.SpriteMaterial({ map: this.textures.no_power, transparent: true, depthTest: false }),
      no_water: new THREE.SpriteMaterial({ map: this.textures.no_water, transparent: true, depthTest: false }),
      no_road: new THREE.SpriteMaterial({ map: this.textures.no_road, transparent: true, depthTest: false }),
      shortage: new THREE.SpriteMaterial({ map: this.textures.shortage, transparent: true, depthTest: false }),
      protest: new THREE.SpriteMaterial({ map: this.textures.protest, transparent: true, depthTest: false }),
      skilled: new THREE.SpriteMaterial({ map: this.textures.skilled, transparent: true, depthTest: false }),
      pollution: new THREE.SpriteMaterial({ map: this.textures.pollution, transparent: true, depthTest: false }),
      security: new THREE.SpriteMaterial({ map: this.textures.security, transparent: true, depthTest: false }),
    };

    for (let i = 0; i < maxIcons; i++) {
      const sprite = new THREE.Sprite(this.materials.no_power);
      sprite.scale.set(0.95, 0.95, 1);
      sprite.visible = false;
      sprite.renderOrder = 20;
      this.group.add(sprite);
      this.pool.push({ sprite, baseY: 2.4, phase: i * 0.7 });
    }
  }

  public sync(
    city: CityEconomyState,
    snapshot: MonthlySnapshot,
    demographics?: DemographicsState,
    urbanEffects?: UrbanSideEffectsState
  ) {
    const alerts: Array<{ x: number; z: number; y: number; kind: StatusIconKind }> = [];
    const usedTiles = new Set<number>();

    const hasPowerDeficit = city.metrics.energyGenerated < city.metrics.energyConsumed;
    const hasWaterDeficit = city.metrics.waterGenerated < city.metrics.waterConsumed;
    const hasShortage =
      city.metrics.foodGenerated < city.metrics.foodConsumed || snapshot.supplyIndex < 55;
    const hasProtest = snapshot.socialStability < 35;

    const skilledSet = new Set<number>(
      (demographics?.skilledShortageTiles ?? []).map((c) => tileIndex(c.x, c.z))
    );
    const pollutedSet = new Set<number>(
      (urbanEffects?.pollutedResidentialTiles ?? []).map((c) => tileIndex(c.x, c.z))
    );
    const lowSecSet = new Set<number>(
      (urbanEffects?.lowSecurityTiles ?? []).map((c) => tileIndex(c.x, c.z))
    );

    const pushAlert = (x: number, z: number, y: number, kind: StatusIconKind, idx: number) => {
      if (usedTiles.has(idx) || alerts.length >= this.pool.length) return;
      usedTiles.add(idx);
      alerts.push({ x, z, y, kind });
    };

    for (const tile of city.tiles) {
      if (!tile.building || tile.building === 'road' || tile.building === 'starter_pier') continue;
      const def = BUILDING_BY_TYPE[tile.building];
      if (!def) continue;

      const idx = tileIndex(tile.x, tile.z);
      const world = tileToWorld(tile.x, tile.z);
      const topY =
        tile.building === 'city_hall'
          ? 2.8
          : tile.level >= 3
            ? 4.4
            : tile.level === 2
              ? 2.8
              : 1.95;

      // Priority 1: Missing adjacent road
      if (def.requiresRoad && !hasAdjacentRoad(city.tiles, tile.x, tile.z)) {
        pushAlert(world.x, world.z, topY, 'no_road', idx);
        continue;
      }

      // Priority 2: Protest on City Hall or Civic / Residential centers
      if (
        hasProtest &&
        (tile.building === 'city_hall' ||
          (tile.building === 'zone_residential' && tile.level >= 1) ||
          tile.building === 'state_housing')
      ) {
        if (tile.building === 'city_hall' || (tile.x + tile.z) % 3 === 0) {
          pushAlert(world.x, world.z, topY, 'protest', idx);
          continue;
        }
      }

      // Priority 3: Water thirst alert on residential & civic tiles
      if (
        hasWaterDeficit &&
        tile.level >= 1 &&
        (tile.building === 'zone_residential' ||
          tile.building === 'state_housing' ||
          tile.building === 'coop_village' ||
          tile.building === 'city_hall')
      ) {
        if (alerts.length < 18 && (tile.building === 'city_hall' || (tile.x + tile.z) % 2 === 0)) {
          pushAlert(world.x, world.z, topY, 'no_water', idx);
          continue;
        }
      }

      // Priority 4: Power blackout on power-consuming buildings
      if (hasPowerDeficit && def.energyUse > 0 && tile.level >= 1) {
        if (alerts.length < 20 && (tile.x + tile.z) % 2 === 0) {
          pushAlert(world.x, world.z, topY, 'no_power', idx);
          continue;
        }
      }

      // Priority 5: Missing skilled workers (graduation cap on advanced buildings)
      if (skilledSet.has(idx)) {
        pushAlert(world.x, world.z, topY, 'skilled', idx);
        continue;
      }

      // Priority 6: Factory proximity pollution cloud on nearby residential tiles
      if (pollutedSet.has(idx)) {
        pushAlert(world.x, world.z, topY, 'pollution', idx);
        continue;
      }

      // Priority 7: Low public security alert shield
      if (lowSecSet.has(idx)) {
        pushAlert(world.x, world.z, topY, 'security', idx);
        continue;
      }

      // Priority 8: Supply / food shortage
      if (
        hasShortage &&
        tile.level >= 1 &&
        (tile.building === 'zone_commercial' ||
          tile.building === 'dist_center' ||
          tile.building === 'zone_residential' ||
          tile.building === 'coop_village')
      ) {
        if (alerts.length < 28 && (tile.x * 3 + tile.z) % 2 === 0) {
          pushAlert(world.x, world.z, topY, 'shortage', idx);
        }
      }
    }

    for (let i = 0; i < this.pool.length; i++) {
      const slot = this.pool[i];
      if (i < alerts.length) {
        const a = alerts[i];
        slot.sprite.material = this.materials[a.kind];
        slot.sprite.position.set(a.x, a.y, a.z);
        slot.baseY = a.y;
        slot.sprite.visible = true;
      } else {
        slot.sprite.visible = false;
      }
    }
  }

  public update(tSec: number) {
    for (const slot of this.pool) {
      if (!slot.sprite.visible) continue;
      slot.sprite.position.y = slot.baseY + Math.sin(tSec * 3.1 + slot.phase) * 0.16;
      const pulse = 0.92 + Math.sin(tSec * 4.2 + slot.phase) * 0.08;
      slot.sprite.scale.set(pulse, pulse, 1);
    }
  }

  public dispose() {
    (Object.values(this.materials) as THREE.SpriteMaterial[]).forEach((m) => m.dispose());
    (Object.values(this.textures) as THREE.CanvasTexture[]).forEach((t) => t.dispose());
  }
}

// ============================================================================
// 5. RISING FLOATING TEXT CALLOUTS (+R$ 120M, Nível 2!, +58 ⚡)
// ============================================================================

interface RisingFloater {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  tex: THREE.CanvasTexture;
  age: number;
  life: number;
  startY: number;
}

export class FloatingTextSystem {
  public readonly group = new THREE.Group();
  private floaters: RisingFloater[] = [];
  private maxFloaters = 14;

  public spawn(worldX: number, worldZ: number, startY: number, text: string, accentHex = '#34d399') {
    if (this.floaters.length >= this.maxFloaters) {
      const oldest = this.floaters.shift();
      if (oldest) {
        this.group.remove(oldest.sprite);
        oldest.mat.dispose();
        oldest.tex.dispose();
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Soft dark rounded badge behind crisp text
      ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 4;
      const rx = 14;
      const ry = 14;
      const rw = 228;
      const rh = 52;
      const r = 14;
      ctx.beginPath();
      ctx.moveTo(rx + r, ry);
      ctx.lineTo(rx + rw - r, ry);
      ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
      ctx.lineTo(rx + rw, ry + rh - r);
      ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
      ctx.lineTo(rx + r, ry + rh);
      ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
      ctx.lineTo(rx, ry + r);
      ctx.quadraticCurveTo(rx, ry, rx + r, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accentHex;
      ctx.font = 'bold 28px ui-monospace, SFMono-Regular, Menlo, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 42);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(worldX, startY, worldZ);
    sprite.scale.set(2.3, 0.72, 1);
    sprite.renderOrder = 30;
    this.group.add(sprite);

    this.floaters.push({
      sprite,
      mat,
      tex,
      age: 0,
      life: 1.9,
      startY,
    });
  }

  public update(dt: number) {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.age += dt;
      const p = f.age / f.life;
      if (p >= 1) {
        this.group.remove(f.sprite);
        f.mat.dispose();
        f.tex.dispose();
        this.floaters.splice(i, 1);
        continue;
      }
      f.sprite.position.y = f.startY + p * 2.1;
      f.mat.opacity = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
    }
  }

  public dispose() {
    for (const f of this.floaters) {
      this.group.remove(f.sprite);
      f.mat.dispose();
      f.tex.dispose();
    }
    this.floaters = [];
  }
}

// ============================================================================
// 6. DIPLOMATIC CARGO SHIPS DOCKING AT PORTS (DISAPPEAR ON SEVERE EMBARGO)
// ============================================================================

interface CargoShipAgent {
  group: THREE.Group;
  phase: 'hidden' | 'approaching' | 'docked' | 'departing';
  t: number;
  dockTimer: number;
  waitTimer: number;
  berthX: number;
  berthZ: number;
  horizonX: number;
  horizonZ: number;
  deliveredThisVisit: boolean;
}

export class CargoShipSystem {
  public readonly group = new THREE.Group();
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private ships: CargoShipAgent[] = [];
  private portBerths: Array<{ berthX: number; berthZ: number; horizonX: number; horizonZ: number }> = [];
  private bridgeLightMat: THREE.MeshStandardMaterial;

  constructor(shipCount = 2) {
    const unitBox = this.regGeo(new THREE.BoxGeometry(1, 1, 1));
    const bowGeo = this.regGeo(new THREE.ConeGeometry(0.75, 1.35, 4));
    bowGeo.rotateX(Math.PI / 2);
    bowGeo.rotateZ(Math.PI / 4);
    const mastGeo = this.regGeo(new THREE.CylinderGeometry(0.05, 0.06, 1.6, 6));

    const hullColors = [0x1e3a5f, 0x7c2d12];
    const deckMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 }));
    const whiteMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
    const funnelMat = this.regMat(new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5 }));
    this.bridgeLightMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfacc15,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    );
    const containerMats = [
      this.regMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 })),
      this.regMat(new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 })),
      this.regMat(new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 })),
      this.regMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 })),
    ];

    for (let i = 0; i < shipCount; i++) {
      const sg = new THREE.Group();
      const hullMat = this.regMat(
        new THREE.MeshStandardMaterial({
          color: hullColors[i % hullColors.length],
          roughness: 0.52,
          metalness: 0.2,
        })
      );

      // Multi-part low-poly cargo ship (hull, bow, deck, bridge tower, funnel, 6 stacked containers, mast)
      const hull = new THREE.Mesh(unitBox, hullMat);
      hull.scale.set(1.22, 0.52, 3.6);
      hull.position.set(0, 0.14, 0);
      hull.castShadow = true;
      sg.add(hull);

      const bow = new THREE.Mesh(bowGeo, hullMat);
      bow.scale.set(1.12, 0.7, 1.0);
      bow.position.set(0, 0.16, 2.38);
      sg.add(bow);

      const deck = new THREE.Mesh(unitBox, deckMat);
      deck.scale.set(1.12, 0.12, 3.35);
      deck.position.set(0, 0.44, -0.05);
      sg.add(deck);

      const bridge = new THREE.Mesh(unitBox, whiteMat);
      bridge.scale.set(0.95, 0.92, 0.72);
      bridge.position.set(0, 0.94, -1.25);
      bridge.castShadow = true;
      sg.add(bridge);

      const bridgeWin = new THREE.Mesh(unitBox, this.bridgeLightMat);
      bridgeWin.scale.set(0.84, 0.2, 0.76);
      bridgeWin.position.set(0, 1.18, -1.25);
      sg.add(bridgeWin);

      const funnel = new THREE.Mesh(unitBox, funnelMat);
      funnel.scale.set(0.28, 0.55, 0.3);
      funnel.position.set(0, 1.52, -1.35);
      sg.add(funnel);

      const mast = new THREE.Mesh(mastGeo, whiteMat);
      mast.position.set(0, 1.4, 1.25);
      sg.add(mast);

      // 6 colorful shipping containers on foredeck
      const slots: Array<[number, number, number]> = [
        [-0.28, 0.68, 0.85],
        [0.28, 0.68, 0.85],
        [-0.28, 0.68, -0.08],
        [0.28, 0.68, -0.08],
        [-0.28, 1.06, 0.4],
        [0.28, 1.06, 0.4],
      ];
      slots.forEach(([cx, cy, cz], idx) => {
        const cont = new THREE.Mesh(unitBox, containerMats[(i + idx) % containerMats.length]);
        cont.scale.set(0.46, 0.34, 0.82);
        cont.position.set(cx, cy, cz);
        cont.castShadow = true;
        sg.add(cont);
      });

      sg.visible = false;
      this.group.add(sg);
      this.ships.push({
        group: sg,
        phase: 'hidden',
        t: 0,
        dockTimer: 0,
        waitTimer: i * 5.5 + 1.5,
        berthX: 1,
        berthZ: 24.5,
        horizonX: 1,
        horizonZ: 54,
        deliveredThisVisit: false,
      });
    }
  }

  private regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private regMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public syncPorts(tiles: CityTile[]) {
    this.portBerths = [];
    for (const tile of tiles) {
      if (tile.building !== 'starter_pier' && tile.building !== 'port_bridge') continue;
      const w = tileToWorld(tile.x, tile.z);
      let dirX = 0;
      let dirZ = 1;
      if (tile.z === 0) {
        dirX = 0;
        dirZ = -1;
      } else if (tile.z === 19) {
        dirX = 0;
        dirZ = 1;
      } else if (tile.x === 0) {
        dirX = -1;
        dirZ = 0;
      } else if (tile.x === 19) {
        dirX = 1;
        dirZ = 0;
      }
      this.portBerths.push({
        berthX: w.x + dirX * 4.4,
        berthZ: w.z + dirZ * 4.4,
        horizonX: w.x + dirX * 34,
        horizonZ: w.z + dirZ * 34,
      });
    }
  }

  public setNightFactor(nightFactor: number) {
    this.bridgeLightMat.emissiveIntensity = 0.25 + Math.max(0, Math.min(1, nightFactor)) * 2.4;
  }

  public update(
    dt: number,
    tSec: number,
    hasActiveTrade: boolean,
    severeEmbargo: boolean,
    cargoLabel: string,
    onCargoDelivered?: (worldX: number, worldZ: number, label: string, color: string) => void,
    immigrationCount = 0
  ) {
    const hasImmigrants = immigrationCount > 0;
    const canSailTrade = hasActiveTrade && !severeEmbargo && this.portBerths.length > 0;
    const canSailFerry = hasImmigrants && this.portBerths.length > 0;

    this.ships.forEach((ship, idx) => {
      // Ship 1 doubles as a passenger ferry arriving at the pier whenever new immigrants arrive!
      const isFerryMode = idx === 1 && canSailFerry && (!canSailTrade || immigrationCount >= 20);
      const canSail = isFerryMode ? true : canSailTrade;

      if (!canSail) {
        if (ship.phase === 'approaching' || ship.phase === 'docked') {
          ship.phase = 'departing';
          ship.t = ship.phase === 'departing' ? ship.t : 0;
        }
        if (ship.phase === 'hidden') {
          ship.group.visible = false;
          return;
        }
      }

      if (ship.phase === 'hidden') {
        ship.waitTimer -= dt;
        if (ship.waitTimer <= 0 && canSail) {
          const berth = this.portBerths[idx % this.portBerths.length];
          const sideOffset = idx === 1 ? 2.6 : 0;
          ship.berthX = berth.berthX + sideOffset;
          ship.berthZ = berth.berthZ;
          ship.horizonX = berth.horizonX + sideOffset * 2;
          ship.horizonZ = berth.horizonZ;
          ship.phase = 'approaching';
          ship.t = 0;
          ship.deliveredThisVisit = false;
          ship.group.visible = true;
        }
        return;
      }

      const waterY = -1.25 + Math.sin(tSec * 2.0 + idx * 1.9) * 0.05;

      if (ship.phase === 'approaching') {
        ship.t = Math.min(1, ship.t + dt * 0.14);
        const ease = 1 - Math.pow(1 - ship.t, 2);
        const x = ship.horizonX + (ship.berthX - ship.horizonX) * ease;
        const z = ship.horizonZ + (ship.berthZ - ship.horizonZ) * ease;
        ship.group.position.set(x, waterY, z);
        ship.group.rotation.y = Math.atan2(ship.berthX - ship.horizonX, ship.berthZ - ship.horizonZ);
        ship.group.rotation.z = Math.sin(tSec * 1.6 + idx) * 0.035;

        if (ship.t >= 1) {
          ship.phase = 'docked';
          ship.dockTimer = 3.2;
          if (!ship.deliveredThisVisit && onCargoDelivered) {
            ship.deliveredThisVisit = true;
            if (isFerryMode) {
              onCargoDelivered(
                ship.berthX,
                ship.berthZ,
                `+${immigrationCount} novos moradores`,
                '#34d399'
              );
            } else {
              const color = cargoLabel.includes('Alimentos')
                ? '#a3e635'
                : cargoLabel.includes('Invest')
                  ? '#38bdf8'
                  : '#34d399';
              onCargoDelivered(ship.berthX, ship.berthZ, cargoLabel, color);
            }
          }
        }
      } else if (ship.phase === 'docked') {
        ship.dockTimer -= dt;
        ship.group.position.set(ship.berthX, waterY, ship.berthZ);
        ship.group.rotation.z = Math.sin(tSec * 1.4 + idx) * 0.025;
        if (ship.dockTimer <= 0) {
          ship.phase = 'departing';
          ship.t = 0;
        }
      } else if (ship.phase === 'departing') {
        ship.t = Math.min(1, ship.t + dt * 0.15);
        const ease = ship.t * ship.t;
        const x = ship.berthX + (ship.horizonX - ship.berthX) * ease;
        const z = ship.berthZ + (ship.horizonZ - ship.berthZ) * ease;
        ship.group.position.set(x, waterY, z);
        ship.group.rotation.y = Math.atan2(ship.horizonX - ship.berthX, ship.horizonZ - ship.berthZ);
        ship.group.rotation.z = Math.sin(tSec * 1.7 + idx) * 0.035;

        if (ship.t >= 1) {
          ship.phase = 'hidden';
          ship.group.visible = false;
          ship.waitTimer = 5.5 + idx * 4.0;
        }
      }
    });
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries = [];
    this.materials = [];
  }
}

// ============================================================================
// 7. INSTANCED CITIZENS, PROTESTS AT CITY HALL & RADIANT CELEBRATION CONFETTI
// ============================================================================

interface CitizenAgent {
  anchorX: number;
  anchorZ: number;
  offsetX: number;
  offsetZ: number;
  angle: number;
  speed: number;
  phase: number;
  isProtester: boolean;
}

interface ConfettiParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  spin: number;
}

export class CitizenCrowdSystem {
  public readonly group = new THREE.Group();
  private bodyGeo: THREE.CylinderGeometry;
  private headGeo: THREE.SphereGeometry;
  private bodyMat: THREE.MeshStandardMaterial;
  private headMat: THREE.MeshStandardMaterial;
  private bodyMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;

  private confettiGeo: THREE.BoxGeometry;
  private confettiMat: THREE.MeshStandardMaterial;
  private confettiMesh: THREE.InstancedMesh;
  private confetti: ConfettiParticle[] = [];

  private agents: CitizenAgent[] = [];
  private walkableSpots: Array<{ x: number; z: number }> = [];
  private cityHallPos = tileToWorld(10, 10);
  private dummy = new THREE.Object3D();
  private radiantCooldown = 0;

  constructor(maxCitizens = 104, maxConfetti = 44) {
    this.bodyGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.22, 6);
    this.headGeo = new THREE.SphereGeometry(0.058, 6, 6);
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });

    this.bodyMesh = new THREE.InstancedMesh(this.bodyGeo, this.bodyMat, maxCitizens);
    this.headMesh = new THREE.InstancedMesh(this.headGeo, this.headMat, maxCitizens);
    this.bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.headMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bodyMesh.frustumCulled = false;
    this.headMesh.frustumCulled = false;

    const shirtPalette = [
      0x38bdf8, 0xf59e0b, 0x10b981, 0xf43f5e, 0xa78bfa, 0xfb923c, 0xe2e8f0, 0x14b8a6,
    ];
    const skinPalette = [0xfde68a, 0xf5c89a, 0xd69e72, 0xa86b43, 0xf7d7b8];
    const tmpColor = new THREE.Color();

    for (let i = 0; i < maxCitizens; i++) {
      tmpColor.setHex(shirtPalette[i % shirtPalette.length]);
      this.bodyMesh.setColorAt(i, tmpColor);
      tmpColor.setHex(skinPalette[i % skinPalette.length]);
      this.headMesh.setColorAt(i, tmpColor);

      this.agents.push({
        anchorX: this.cityHallPos.x,
        anchorZ: this.cityHallPos.z + 1.8,
        offsetX: ((i % 7) - 3) * 0.25,
        offsetZ: ((Math.floor(i / 7) % 5) - 2) * 0.25,
        angle: (i * 1.17) % (Math.PI * 2),
        speed: 0.55 + (i % 5) * 0.12,
        phase: i * 0.63,
        isProtester: i < 26,
      });

      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.bodyMesh.setMatrixAt(i, this.dummy.matrix);
      this.headMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;

    this.group.add(this.bodyMesh);
    this.group.add(this.headMesh);

    // Celebration confetti InstancedMesh over City Hall
    this.confettiGeo = new THREE.BoxGeometry(0.11, 0.04, 0.11);
    this.confettiMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    this.confettiMesh = new THREE.InstancedMesh(this.confettiGeo, this.confettiMat, maxConfetti);
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.confettiMesh.frustumCulled = false;

    const confettiColors = [0xfacc15, 0x34d399, 0x38bdf8, 0xf472b6, 0xfb923c];
    for (let i = 0; i < maxConfetti; i++) {
      tmpColor.setHex(confettiColors[i % confettiColors.length]);
      this.confettiMesh.setColorAt(i, tmpColor);
      this.confetti.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 1.8,
        spin: (i % 5) + 2,
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
    this.group.add(this.confettiMesh);
  }

  public syncWalkableNetwork(tiles: CityTile[]) {
    this.walkableSpots = [];
    for (const tile of tiles) {
      if (!tile.building) continue;
      if (tile.building === 'city_hall') {
        this.cityHallPos = tileToWorld(tile.x, tile.z);
        this.walkableSpots.push({ x: this.cityHallPos.x, z: this.cityHallPos.z + 1.05 });
        continue;
      }
      if (
        tile.building === 'road' ||
        tile.building === 'park' ||
        tile.building === 'zone_commercial' ||
        tile.building === 'zone_residential' ||
        tile.building === 'state_housing' ||
        tile.building === 'coop_village' ||
        tile.building === 'hospital' ||
        tile.building === 'university'
      ) {
        const w = tileToWorld(tile.x, tile.z);
        this.walkableSpots.push(w);
      }
    }
    if (this.walkableSpots.length === 0) {
      this.walkableSpots.push({ x: this.cityHallPos.x, z: this.cityHallPos.z + 1.4 });
    }
    // Re-anchor agents smoothly onto active spots
    this.agents.forEach((a, idx) => {
      const spot = this.walkableSpots[idx % this.walkableSpots.length];
      a.anchorX = spot.x;
      a.anchorZ = spot.z;
    });
  }

  public triggerCelebration(worldX?: number, worldZ?: number, isBigStageFireworks = false) {
    const cx = worldX ?? this.cityHallPos.x;
    const cz = worldZ ?? this.cityHallPos.z;
    for (let i = 0; i < this.confetti.length; i++) {
      const p = this.confetti[i];
      const ang = (i / this.confetti.length) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (isBigStageFireworks ? 2.1 : 1.1) + Math.random() * (isBigStageFireworks ? 3.4 : 2.1);
      p.active = true;
      p.x = cx + (Math.random() - 0.5) * 0.8;
      p.y = (isBigStageFireworks ? 3.6 : 2.6) + Math.random() * 0.8;
      p.z = cz + (Math.random() - 0.5) * 0.8;
      p.vx = Math.cos(ang) * spd;
      p.vy = (isBigStageFireworks ? 4.4 : 2.6) + Math.random() * (isBigStageFireworks ? 3.4 : 2.4);
      p.vz = Math.sin(ang) * spd;
      p.age = 0;
      p.life = (isBigStageFireworks ? 2.4 : 1.6) + Math.random() * 0.9;
    }
  }

  public update(dt: number, tSec: number, city: CityEconomyState, snapshot: MonthlySnapshot) {
    const m = city.metrics;
    const activeCount = Math.min(
      this.agents.length,
      Math.max(12, Math.round(12 + m.populationUnits * 0.32 + m.totalBuildings * 1.4))
    );

    const waterDeficit = m.waterGenerated < m.waterConsumed * 0.78;
    const foodDeficit = m.foodGenerated < m.foodConsumed * 0.78;
    const housingDeficit = m.housingCapacity < m.populationUnits * 0.78;
    const isProtesting =
      snapshot.socialStability < 34 || waterDeficit || foodDeficit || housingDeficit;
    const isRadiant = snapshot.socialStability >= 80 && !waterDeficit && !foodDeficit;

    if (isRadiant) {
      this.radiantCooldown -= dt;
      if (this.radiantCooldown <= 0) {
        this.radiantCooldown = 9.5;
        this.triggerCelebration(this.cityHallPos.x, this.cityHallPos.z);
      }
    }

    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      if (i >= activeCount) {
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.bodyMesh.setMatrixAt(i, this.dummy.matrix);
        this.headMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      let wx: number;
      let wz: number;
      let bob: number;

      if (isProtesting && a.isProtester) {
        // Gather protest crowd in front of City Hall plaza
        const ring = 0.72 + (i % 4) * 0.28;
        const theta = (i / 26) * Math.PI * 1.45 - Math.PI * 0.22;
        wx = this.cityHallPos.x + Math.cos(theta) * ring + Math.sin(tSec * 2.2 + a.phase) * 0.06;
        wz = this.cityHallPos.z + 1.35 + Math.sin(theta) * ring * 0.55;
        bob = Math.abs(Math.sin(tSec * 7.5 + a.phase)) * 0.14;
      } else {
        // Stroll gently along sidewalks / parks near anchor tile
        a.angle += dt * a.speed * 0.45;
        const r = 0.62 + (i % 3) * 0.16;
        wx = a.anchorX + Math.cos(a.angle + a.phase) * r;
        wz = a.anchorZ + Math.sin(a.angle * 0.85 + a.phase) * r;
        bob = Math.abs(Math.sin(tSec * 5.2 + a.phase)) * 0.045;
      }

      // Torso
      this.dummy.position.set(wx, 0.13 + bob, wz);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.rotation.set(0, a.angle, 0);
      this.dummy.updateMatrix();
      this.bodyMesh.setMatrixAt(i, this.dummy.matrix);

      // Head
      this.dummy.position.set(wx, 0.29 + bob, wz);
      this.dummy.updateMatrix();
      this.headMesh.setMatrixAt(i, this.dummy.matrix);
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;

    // Update celebration confetti particles
    let confettiDirty = false;
    for (let i = 0; i < this.confetti.length; i++) {
      const p = this.confetti[i];
      if (!p.active) continue;
      confettiDirty = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.vy -= 4.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const sc = Math.max(0.15, 1 - p.age / p.life);
      this.dummy.position.set(p.x, Math.max(0.2, p.y), p.z);
      this.dummy.rotation.set(p.age * p.spin, p.age * p.spin * 0.8, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.confettiMesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (confettiDirty) {
      this.confettiMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose() {
    this.bodyGeo.dispose();
    this.headGeo.dispose();
    this.bodyMat.dispose();
    this.headMat.dispose();
    this.confettiGeo.dispose();
    this.confettiMat.dispose();
  }
}

// ============================================================================
// 8. DYNAMIC WEATHER & SKY SYSTEM (CLOUDS, CIRCLING SEABIRDS, RAIN STREAKS)
// ============================================================================

interface SkyCloud {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
}

interface SkyBird {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  radius: number;
  height: number;
  speed: number;
  phase: number;
  centerX: number;
  centerZ: number;
}

export class WeatherAndSkySystem {
  public readonly group = new THREE.Group();
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private clouds: SkyCloud[] = [];
  private cloudMat: THREE.MeshStandardMaterial;
  private birds: SkyBird[] = [];
  private rainLines: THREE.LineSegments;
  private rainPosAttr: THREE.BufferAttribute;
  private rainCount: number;
  private rainSpeeds: Float32Array;

  constructor() {
    // 1. Low-poly fluffy drifting clouds
    const puffGeo = this.regGeo(new THREE.IcosahedronGeometry(1.15, 1));
    this.cloudMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.92,
        transparent: true,
        opacity: 0.86,
      })
    );

    const cloudConfigs: Array<[number, number, number, number, number]> = [
      [-26, 16.5, -18, 0.85, 1.15],
      [-8, 17.8, -26, 0.65, 1.3],
      [14, 15.8, -10, 0.92, 1.05],
      [-22, 16.2, 12, 0.72, 1.2],
      [4, 18.2, 18, 0.6, 1.35],
      [26, 16.0, 4, 0.8, 1.1],
      [-2, 17.0, 2, 0.74, 1.0],
    ];

    cloudConfigs.forEach(([x, y, z, speed, scale], idx) => {
      const cg = new THREE.Group();
      const puffs: Array<[number, number, number, number]> = [
        [0, 0, 0, 1.15],
        [-1.15, -0.15, 0.25, 0.88],
        [1.18, -0.1, -0.15, 0.92],
        [0.3, 0.35, 0.45, 0.78],
      ];
      for (const [px, py, pz, ps] of puffs) {
        const m = new THREE.Mesh(puffGeo, this.cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(ps * 1.25, ps * 0.62, ps * 0.95);
        cg.add(m);
      }
      cg.position.set(x, y, z);
      cg.scale.setScalar(scale);
      this.group.add(cg);
      this.clouds.push({ group: cg, speed, baseY: y, phase: idx * 1.3 });
    });

    // 2. White circling seabirds
    const wingGeo = this.regGeo(new THREE.BoxGeometry(0.42, 0.035, 0.14));
    const birdMat = this.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.6,
      })
    );
    for (let i = 0; i < 8; i++) {
      const bg = new THREE.Group();
      const leftWing = new THREE.Mesh(wingGeo, birdMat);
      leftWing.position.set(-0.2, 0, 0);
      const rightWing = new THREE.Mesh(wingGeo, birdMat);
      rightWing.position.set(0.2, 0, 0);
      bg.add(leftWing, rightWing);
      this.group.add(bg);
      this.birds.push({
        group: bg,
        leftWing,
        rightWing,
        radius: 10 + (i % 4) * 5.2,
        height: 9.2 + (i % 3) * 2.1,
        speed: 0.28 + (i % 3) * 0.06,
        phase: (i / 8) * Math.PI * 2,
        centerX: ((i % 3) - 1) * 6,
        centerZ: (Math.floor(i / 3) - 1) * 5,
      });
    }

    // 3. Lightweight rain streak lines (visible only during 'rainy')
    this.rainCount = 240;
    const rainPositions = new Float32Array(this.rainCount * 6);
    this.rainSpeeds = new Float32Array(this.rainCount);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 44;
      const ry = Math.random() * 20;
      const rz = (Math.random() - 0.5) * 44;
      rainPositions[i * 6] = rx;
      rainPositions[i * 6 + 1] = ry;
      rainPositions[i * 6 + 2] = rz;
      rainPositions[i * 6 + 3] = rx - 0.14;
      rainPositions[i * 6 + 4] = ry - 0.85;
      rainPositions[i * 6 + 5] = rz;
      this.rainSpeeds[i] = 14 + Math.random() * 6;
    }
    const rainGeo = this.regGeo(new THREE.BufferGeometry());
    this.rainPosAttr = new THREE.BufferAttribute(rainPositions, 3);
    rainGeo.setAttribute('position', this.rainPosAttr);

    const rainMat = this.regMat(
      new THREE.LineBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.42,
      })
    );
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    this.group.add(this.rainLines);
  }

  private regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private regMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  public update(dt: number, tSec: number, weatherKind: 'sunny' | 'rainy' | 'drought', nightFactor: number) {
    // Cloud tint & drift
    if (weatherKind === 'rainy') {
      this.cloudMat.color.setHex(nightFactor > 0.5 ? 0x334155 : 0x64748b);
      this.cloudMat.opacity = 0.92;
    } else if (weatherKind === 'drought') {
      this.cloudMat.color.setHex(nightFactor > 0.5 ? 0x475569 : 0xfef3c7);
      this.cloudMat.opacity = 0.48;
    } else {
      this.cloudMat.color.setHex(nightFactor > 0.5 ? 0x475569 : 0xf8fafc);
      this.cloudMat.opacity = 0.84;
    }

    const windMult = weatherKind === 'rainy' ? 1.55 : 1.0;
    for (const c of this.clouds) {
      c.group.position.x += c.speed * windMult * dt;
      if (c.group.position.x > 42) {
        c.group.position.x = -42;
      }
      c.group.position.y = c.baseY + Math.sin(tSec * 0.4 + c.phase) * 0.35;
    }

    // Birds circle smoothly (fewer / lower during heavy rain)
    for (let i = 0; i < this.birds.length; i++) {
      const b = this.birds[i];
      b.group.visible = weatherKind !== 'rainy' || i % 3 === 0;
      if (!b.group.visible) continue;
      const ang = tSec * b.speed + b.phase;
      const x = b.centerX + Math.cos(ang) * b.radius;
      const z = b.centerZ + Math.sin(ang) * b.radius;
      const y = b.height + Math.sin(tSec * 1.4 + b.phase) * 0.55;
      b.group.position.set(x, y, z);
      b.group.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
      const flap = Math.sin(tSec * 8.5 + b.phase) * 0.45;
      b.leftWing.rotation.z = flap;
      b.rightWing.rotation.z = -flap;
    }

    // Dynamic rain streaks
    this.rainLines.visible = weatherKind === 'rainy';
    if (weatherKind === 'rainy') {
      const arr = this.rainPosAttr.array as Float32Array;
      for (let i = 0; i < this.rainCount; i++) {
        const drop = this.rainSpeeds[i] * dt;
        arr[i * 6 + 1] -= drop;
        arr[i * 6 + 4] -= drop;
        arr[i * 6] -= drop * 0.14;
        arr[i * 6 + 3] -= drop * 0.14;
        if (arr[i * 6 + 1] < 0) {
          const nx = (Math.random() - 0.5) * 44;
          const ny = 18 + Math.random() * 6;
          const nz = (Math.random() - 0.5) * 44;
          arr[i * 6] = nx;
          arr[i * 6 + 1] = ny;
          arr[i * 6 + 2] = nz;
          arr[i * 6 + 3] = nx - 0.14;
          arr[i * 6 + 4] = ny - 0.85;
          arr[i * 6 + 5] = nz;
        }
      }
      this.rainPosAttr.needsUpdate = true;
    }
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.geometries = [];
    this.materials = [];
  }
}

