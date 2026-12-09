import * as THREE from 'three';
import { CityBuildingType, NaturalPropKind } from '../types/economy';

export interface AnimatedPartRef {
  object: THREE.Object3D;
  kind: 'turbine' | 'ring' | 'crane' | 'boat' | 'foliage';
  phase: number;
}

export interface BuiltTileObject {
  group: THREE.Group;
  animatedParts: AnimatedPartRef[];
  smokeOrigins?: Array<[number, number, number]>;
}

type RoadKind = 'straight' | 'corner' | 't_junction' | 'cross' | 'end';

function createCanvasTex(
  w: number,
  h: number,
  maxAniso: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRoadTexture(kind: RoadKind, maxAniso: number): THREE.CanvasTexture {
  return createCanvasTex(256, 256, maxAniso, (ctx, w, h) => {
    // Sidewalk border
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, w, h);

    const pad = 28;
    const roadW = w - pad * 2;
    ctx.fillStyle = '#141c2b';

    // Always draw center intersection square
    ctx.fillRect(pad, pad, roadW, roadW);

    // Draw arms based on canonical orientation:
    // straight: N & S
    // corner: N & E
    // t_junction: N, E & S
    // cross: N, E, S & W
    // end: N only
    const hasN = true;
    const hasE = kind === 'corner' || kind === 't_junction' || kind === 'cross';
    const hasS = kind === 'straight' || kind === 't_junction' || kind === 'cross';
    const hasW = kind === 'cross';

    if (hasN) ctx.fillRect(pad, 0, roadW, pad + 4);
    if (hasS) ctx.fillRect(pad, h - pad - 4, roadW, pad + 4);
    if (hasE) ctx.fillRect(w - pad - 4, pad, pad + 4, roadW);
    if (hasW) ctx.fillRect(0, pad, pad + 4, roadW);

    // Crisp subtle white curb markings
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 4;
    if (!hasN) {
      ctx.beginPath();
      ctx.moveTo(pad, pad);
      ctx.lineTo(w - pad, pad);
      ctx.stroke();
    }
    if (!hasS) {
      ctx.beginPath();
      ctx.moveTo(pad, h - pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.stroke();
    }
    if (!hasE) {
      ctx.beginPath();
      ctx.moveTo(w - pad, pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.stroke();
    }
    if (!hasW) {
      ctx.beginPath();
      ctx.moveTo(pad, pad);
      ctx.lineTo(pad, h - pad);
      ctx.stroke();
    }

    // Yellow dashed centerlines
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 6;
    ctx.setLineDash([18, 16]);
    if (kind === 'straight') {
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
    } else if (kind === 'end') {
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h * 0.52);
      ctx.stroke();
    } else if (kind === 'corner') {
      ctx.beginPath();
      ctx.arc(w, 0, w / 2, Math.PI * 0.5, Math.PI);
      ctx.stroke();
    } else if (kind === 't_junction') {
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Crosswalk bars on T & Cross intersections
    if (kind === 't_junction' || kind === 'cross') {
      ctx.fillStyle = '#cbd5e1';
      for (let i = 0; i < 5; i++) {
        const offset = pad + 18 + i * 36;
        ctx.fillRect(offset, 12, 18, 12);
        ctx.fillRect(offset, h - 24, 18, 12);
      }
    }
  });
}

export function resolveRoadShape(bitmask: number): { kind: RoadKind; rotY: number } {
  // Bitmask: N=1 (z-1), E=2 (x+1), S=4 (z+1), W=8 (x-1)
  // PlaneGeometry rotated -PI/2 around X has canvas top (y=0) at -Z (North), right (x=w) at +X (East).
  // Rotating +PI/2 around Y rotates N -> W, E -> N, S -> E, W -> S (CCW from top).
  const count =
    ((bitmask & 1) ? 1 : 0) +
    ((bitmask & 2) ? 1 : 0) +
    ((bitmask & 4) ? 1 : 0) +
    ((bitmask & 8) ? 1 : 0);

  if (count === 4) return { kind: 'cross', rotY: 0 };

  if (count === 3) {
    // Canonical t_junction has N, E, S (missing W = 7)
    if ((bitmask & 8) === 0) return { kind: 't_junction', rotY: 0 };
    if ((bitmask & 4) === 0) return { kind: 't_junction', rotY: Math.PI / 2 }; // W, N, E
    if ((bitmask & 2) === 0) return { kind: 't_junction', rotY: Math.PI }; // S, W, N
    return { kind: 't_junction', rotY: -Math.PI / 2 }; // E, S, W
  }

  if (count === 2) {
    if (bitmask === 5) return { kind: 'straight', rotY: 0 }; // N + S
    if (bitmask === 10) return { kind: 'straight', rotY: Math.PI / 2 }; // E + W
    // Canonical corner has N + E (3)
    if (bitmask === 3) return { kind: 'corner', rotY: 0 };
    if (bitmask === 9) return { kind: 'corner', rotY: Math.PI / 2 }; // W + N
    if (bitmask === 12) return { kind: 'corner', rotY: Math.PI }; // S + W
    return { kind: 'corner', rotY: -Math.PI / 2 }; // E + S (6)
  }

  if (count === 1) {
    // Canonical end connects N (1)
    if (bitmask === 1) return { kind: 'end', rotY: 0 };
    if (bitmask === 8) return { kind: 'end', rotY: Math.PI / 2 };
    if (bitmask === 4) return { kind: 'end', rotY: Math.PI };
    return { kind: 'end', rotY: -Math.PI / 2 };
  }

  return { kind: 'straight', rotY: 0 };
}

export class BuildingFactory {
  private geometries: THREE.BufferGeometry[] = [];
  private materials: THREE.Material[] = [];
  private textures: THREE.Texture[] = [];

  // Shared geometries
  public readonly unitBox: THREE.BoxGeometry;
  public readonly unitCyl: THREE.CylinderGeometry;
  public readonly unitCone: THREE.ConeGeometry;
  public readonly unitCone4: THREE.ConeGeometry;
  public readonly unitSphere: THREE.SphereGeometry;
  public readonly unitTorus: THREE.TorusGeometry;
  public readonly unitDodeca: THREE.DodecahedronGeometry;
  public readonly roadPlaneGeo: THREE.PlaneGeometry;

  // Shared materials
  public readonly roadMaterials: Record<RoadKind, THREE.MeshStandardMaterial>;
  public readonly mats: Record<string, THREE.MeshStandardMaterial>;
  public readonly ghostValidMat: THREE.MeshBasicMaterial;
  public readonly ghostInvalidMat: THREE.MeshBasicMaterial;
  private emissiveWindowMats: THREE.MeshStandardMaterial[] = [];
  private nightAccentMats: THREE.MeshStandardMaterial[] = [];

  constructor(maxAniso: number) {
    this.unitBox = this.regGeo(new THREE.BoxGeometry(1, 1, 1));
    this.unitCyl = this.regGeo(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
    this.unitCone = this.regGeo(new THREE.ConeGeometry(0.5, 1, 8));
    this.unitCone4 = this.regGeo(new THREE.ConeGeometry(0.71, 1, 4));
    this.unitSphere = this.regGeo(new THREE.SphereGeometry(0.5, 12, 8));
    this.unitTorus = this.regGeo(new THREE.TorusGeometry(0.5, 0.08, 8, 22));
    this.unitDodeca = this.regGeo(new THREE.DodecahedronGeometry(0.5, 0));

    this.roadPlaneGeo = this.regGeo(new THREE.PlaneGeometry(2.22, 2.22));
    this.roadPlaneGeo.rotateX(-Math.PI / 2);

    // Procedural CanvasTextures
    const windowCoolTex = this.regTex(
      createCanvasTex(256, 512, maxAniso, (ctx, w, h) => {
        ctx.fillStyle = '#0f2942';
        ctx.fillRect(0, 0, w, h);
        const cols = 6;
        const rows = 14;
        const px = 8;
        const py = 8;
        const cw = (w - px * (cols + 1)) / cols;
        const ch = (h - py * (rows + 1)) / rows;
        let s = 101;
        const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const v = rnd();
            ctx.fillStyle = v > 0.72 ? '#fef08a' : v > 0.35 ? '#7dd3fc' : '#1e3a5f';
            ctx.fillRect(px + c * (cw + px), py + r * (ch + py), cw, ch);
          }
        }
      })
    );

    const windowGoldTex = this.regTex(
      createCanvasTex(256, 512, maxAniso, (ctx, w, h) => {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, w, h);
        const cols = 6;
        const rows = 16;
        const px = 7;
        const py = 7;
        const cw = (w - px * (cols + 1)) / cols;
        const ch = (h - py * (rows + 1)) / rows;
        let s = 307;
        const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const v = rnd();
            ctx.fillStyle = v > 0.65 ? '#fde68a' : v > 0.3 ? '#38bdf8' : '#0f172a';
            ctx.fillRect(px + c * (cw + px), py + r * (ch + py), cw, ch);
          }
        }
      })
    );

    const windowWarmTex = this.regTex(
      createCanvasTex(256, 256, maxAniso, (ctx, w, h) => {
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(0, 0, w, h);
        const cols = 4;
        const rows = 5;
        const px = 14;
        const py = 12;
        const cw = (w - px * (cols + 1)) / cols;
        const ch = (h - py * (rows + 1)) / rows;
        let s = 55;
        const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const lit = rnd() > 0.35;
            ctx.fillStyle = lit ? '#fde047' : '#334155';
            ctx.fillRect(px + c * (cw + px), py + r * (ch + py), cw, ch);
          }
        }
      })
    );

    const solarTex = this.regTex(
      createCanvasTex(128, 128, maxAniso, (ctx, w, h) => {
        ctx.fillStyle = '#0c3b66';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        for (let i = 0; i <= w; i += 32) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(w, i);
          ctx.stroke();
        }
      })
    );

    const farmTex = this.regTex(
      createCanvasTex(128, 128, maxAniso, (ctx, w, h) => {
        ctx.fillStyle = '#3f6212';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < h; i += 16) {
          ctx.fillStyle = i % 32 === 0 ? '#65a30d' : '#4d7c0f';
          ctx.fillRect(0, i, w, 10);
        }
      })
    );

    const stripeChimneyTex = this.regTex(
      createCanvasTex(64, 128, maxAniso, (ctx, w, h) => {
        for (let i = 0; i < h; i += 24) {
          ctx.fillStyle = i % 48 === 0 ? '#dc2626' : '#f1f5f9';
          ctx.fillRect(0, i, w, 24);
        }
      })
    );

    // Road materials for all 5 tile types
    this.roadMaterials = {
      straight: this.regMat(
        new THREE.MeshStandardMaterial({
          map: this.regTex(createRoadTexture('straight', maxAniso)),
          roughness: 0.85,
          metalness: 0.08,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      ),
      corner: this.regMat(
        new THREE.MeshStandardMaterial({
          map: this.regTex(createRoadTexture('corner', maxAniso)),
          roughness: 0.85,
          metalness: 0.08,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      ),
      t_junction: this.regMat(
        new THREE.MeshStandardMaterial({
          map: this.regTex(createRoadTexture('t_junction', maxAniso)),
          roughness: 0.85,
          metalness: 0.08,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      ),
      cross: this.regMat(
        new THREE.MeshStandardMaterial({
          map: this.regTex(createRoadTexture('cross', maxAniso)),
          roughness: 0.85,
          metalness: 0.08,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      ),
      end: this.regMat(
        new THREE.MeshStandardMaterial({
          map: this.regTex(createRoadTexture('end', maxAniso)),
          roughness: 0.85,
          metalness: 0.08,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      ),
    };

    const makeWinMat = (tex: THREE.CanvasTexture, emissiveHex: number, metalness: number, roughness: number) => {
      const m = this.regMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color(emissiveHex),
          emissiveIntensity: 0.32,
          metalness,
          roughness,
        })
      );
      this.emissiveWindowMats.push(m);
      return m;
    };

    this.mats = {
      concrete: this.regMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.08 })),
      stoneLight: this.regMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78, metalness: 0.06 })),
      marble: this.regMat(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.12 })),
      sandstone: this.regMat(new THREE.MeshStandardMaterial({ color: 0xe7d8c3, roughness: 0.82, metalness: 0.05 })),
      steel: this.regMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.78 })),
      darkSteel: this.regMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.65 })),
      wood: this.regMat(new THREE.MeshStandardMaterial({ color: 0xa16227, roughness: 0.88, metalness: 0.04 })),
      woodDark: this.regMat(new THREE.MeshStandardMaterial({ color: 0x6b3e19, roughness: 0.92, metalness: 0.03 })),
      bark: this.regMat(new THREE.MeshStandardMaterial({ color: 0x6d4222, roughness: 0.94, metalness: 0.02 })),
      pineLeaf: this.regMat(new THREE.MeshStandardMaterial({ color: 0x196c3d, roughness: 0.86, metalness: 0.02, flatShading: true })),
      pineMidLeaf: this.regMat(new THREE.MeshStandardMaterial({ color: 0x268249, roughness: 0.84, metalness: 0.02, flatShading: true })),
      oakLeaf: this.regMat(new THREE.MeshStandardMaterial({ color: 0x3ba84f, roughness: 0.82, metalness: 0.02, flatShading: true })),
      warmLeaf: this.regMat(new THREE.MeshStandardMaterial({ color: 0x67b346, roughness: 0.82, metalness: 0.02, flatShading: true })),
      bushLeaf: this.regMat(new THREE.MeshStandardMaterial({ color: 0x2f8f47, roughness: 0.88, metalness: 0.02, flatShading: true })),
      lawn: this.regMat(new THREE.MeshStandardMaterial({ color: 0x2f9148, roughness: 0.92, metalness: 0.02 })),
      rock: this.regMat(new THREE.MeshStandardMaterial({ color: 0x767c82, roughness: 0.95, metalness: 0.04, flatShading: true })),
      rockDark: this.regMat(new THREE.MeshStandardMaterial({ color: 0x5c6268, roughness: 0.96, metalness: 0.04, flatShading: true })),
      pondWater: this.regMat(new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.16, metalness: 0.45 })),
      roofRed: this.regMat(new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.75, metalness: 0.08 })),
      roofTeal: this.regMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72, metalness: 0.1 })),
      roofBlue: this.regMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.68, metalness: 0.15 })),
      roofAmber: this.regMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72, metalness: 0.12 })),
      barnRed: this.regMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.82, metalness: 0.05 })),
      gold: this.regMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.75 })),
      craneYellow: this.regMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42, metalness: 0.45 })),
      redCross: this.regMat(
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.65, roughness: 0.3 })
      ),
      cyanGlow: this.regMat(
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.6 })
      ),
      violetGlow: this.regMat(
        new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x7c3aed, emissiveIntensity: 0.8, roughness: 0.22, metalness: 0.65 })
      ),
      indigoCivic: this.regMat(new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.45, metalness: 0.4 })),
      containerRed: this.regMat(new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.55, metalness: 0.25 })),
      containerBlue: this.regMat(new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55, metalness: 0.25 })),
      containerAmber: this.regMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.25 })),
      containerGreen: this.regMat(new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.55, metalness: 0.25 })),
      shantyWall: this.regMat(new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.95, metalness: 0.02 })),
      shantyRoof: this.regMat(new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.88, metalness: 0.25 })),
      solar: this.regMat(
        new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.22, metalness: 0.78, emissive: 0x0369a1, emissiveIntensity: 0.2 })
      ),
      farmCrop: this.regMat(new THREE.MeshStandardMaterial({ map: farmTex, roughness: 0.94, metalness: 0.02 })),
      chimneyStripe: this.regMat(new THREE.MeshStandardMaterial({ map: stripeChimneyTex, roughness: 0.65, metalness: 0.2 })),
      windowCool: makeWinMat(windowCoolTex, 0x7dd3fc, 0.65, 0.22),
      windowGold: makeWinMat(windowGoldTex, 0xfde68a, 0.7, 0.2),
      windowWarm: makeWinMat(windowWarmTex, 0xfef08a, 0.25, 0.62),
      zoneResPad: this.regMat(new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.4, roughness: 0.5, transparent: true, opacity: 0.72 })),
      zoneComPad: this.regMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, roughness: 0.5, transparent: true, opacity: 0.72 })),
      zoneIndPad: this.regMat(new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4, roughness: 0.5, transparent: true, opacity: 0.72 })),
      zoneTechPad: this.regMat(new THREE.MeshStandardMaterial({ color: 0xa78bfa, emissive: 0x7c3aed, emissiveIntensity: 0.45, roughness: 0.5, transparent: true, opacity: 0.75 })),
      streetLampGlow: this.regMat(new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.15, roughness: 0.25 })),
      neonCyan: this.regMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.2, roughness: 0.2 })),
      neonAmber: this.regMat(new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.2, roughness: 0.2 })),
      neonPink: this.regMat(new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.2, roughness: 0.2 })),
    };

    this.nightAccentMats.push(
      this.mats.streetLampGlow,
      this.mats.neonCyan,
      this.mats.neonAmber,
      this.mats.neonPink
    );

    this.ghostValidMat = this.regMat(
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    this.ghostInvalidMat = this.regMat(
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
  }

  private regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geometries.push(g);
    return g;
  }

  private regMat<T extends THREE.Material>(m: T): T {
    this.materials.push(m);
    return m;
  }

  private regTex<T extends THREE.Texture>(t: T): T {
    this.textures.push(t);
    return t;
  }

  public setWindowGlowIntensity(intensity: number, exodusDimFactor = 0) {
    const dim = Math.max(0.18, 1 - Math.max(0, Math.min(0.82, exodusDimFactor)));
    for (const m of this.emissiveWindowMats) {
      // Dim warm residential windows noticeably during strong population exodus
      m.emissiveIntensity = m === this.mats.windowWarm ? intensity * dim : intensity;
    }
  }

  public setNightLightsIntensity(nightFactor: number) {
    // 0 at midday -> up to 2.1 at deep night for streetlamps & neon signs
    const glow = 0.1 + Math.max(0, Math.min(1, nightFactor)) * 2.05;
    for (const m of this.nightAccentMats) {
      m.emissiveIntensity = glow;
    }
  }

  private addMesh(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    scale: [number, number, number],
    rot?: [number, number, number],
    castShadow = true
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private addMiniTree(
    parent: THREE.Object3D,
    x: number,
    z: number,
    kind: 'pine' | 'oak' | 'cypress',
    scale = 1,
    animatedParts?: AnimatedPartRef[],
    yOffset = 0,
    rotY = 0
  ) {
    const trunkH = (kind === 'cypress' ? 0.24 : 0.34) * scale;
    this.addMesh(
      parent,
      this.unitCyl,
      this.mats.bark,
      [x, yOffset + trunkH * 0.5, z],
      [0.1 * scale, trunkH, 0.1 * scale]
    );
    const crownPivot = new THREE.Group();
    crownPivot.position.set(x, yOffset + trunkH * 0.88, z);
    crownPivot.rotation.y = rotY;
    if (kind === 'pine') {
      // Layered 3-tier alpine pine
      this.addMesh(crownPivot, this.unitCone, this.mats.pineLeaf, [0, 0.18 * scale, 0], [0.5 * scale, 0.56 * scale, 0.5 * scale]);
      this.addMesh(crownPivot, this.unitCone, this.mats.pineMidLeaf, [0, 0.44 * scale, 0], [0.39 * scale, 0.48 * scale, 0.39 * scale]);
      this.addMesh(crownPivot, this.unitCone, this.mats.pineLeaf, [0, 0.67 * scale, 0], [0.24 * scale, 0.36 * scale, 0.24 * scale]);
    } else if (kind === 'cypress') {
      // Tall sunlit olive/cypress silhouette
      this.addMesh(crownPivot, this.unitDodeca, this.mats.warmLeaf, [0, 0.26 * scale, 0], [0.34 * scale, 0.58 * scale, 0.34 * scale]);
      this.addMesh(crownPivot, this.unitDodeca, this.mats.oakLeaf, [0.06 * scale, 0.52 * scale, -0.04 * scale], [0.24 * scale, 0.36 * scale, 0.24 * scale]);
    } else {
      // Multi-cluster rounded oak canopy (3 offset low-poly lobes)
      this.addMesh(crownPivot, this.unitDodeca, this.mats.oakLeaf, [0, 0.24 * scale, 0], [0.5 * scale, 0.44 * scale, 0.48 * scale]);
      this.addMesh(crownPivot, this.unitDodeca, this.mats.warmLeaf, [0.18 * scale, 0.18 * scale, 0.12 * scale], [0.34 * scale, 0.32 * scale, 0.34 * scale]);
      this.addMesh(crownPivot, this.unitDodeca, this.mats.bushLeaf, [-0.17 * scale, 0.16 * scale, -0.1 * scale], [0.32 * scale, 0.3 * scale, 0.32 * scale]);
    }
    parent.add(crownPivot);
    if (animatedParts) {
      animatedParts.push({ object: crownPivot, kind: 'foliage', phase: x * 3.1 + z * 2.7 + rotY });
    }
  }

  private addLowBush(parent: THREE.Object3D, x: number, z: number, scale = 1, rotY = 0) {
    this.addMesh(
      parent,
      this.unitDodeca,
      this.mats.bushLeaf,
      [x, 0.14 * scale, z],
      [0.36 * scale, 0.24 * scale, 0.32 * scale],
      [0, rotY, 0]
    );
    this.addMesh(
      parent,
      this.unitDodeca,
      this.mats.warmLeaf,
      [x + 0.12 * scale, 0.11 * scale, z - 0.08 * scale],
      [0.24 * scale, 0.18 * scale, 0.22 * scale],
      [0, rotY + 1.1, 0],
      false
    );
  }

  public buildNaturalProp(kind: NaturalPropKind, variant: number): BuiltTileObject {
    const g = new THREE.Group();
    const animatedParts: AnimatedPartRef[] = [];
    const baseRot = (variant * 1.37) % (Math.PI * 2);

    if (kind === 'pine') {
      // Dense mixed pine grove (2-3 pines + rounded accent tree + bush + small pebble)
      const s = 0.86 + (variant % 3) * 0.15;
      this.addMiniTree(g, -0.34, -0.26, 'pine', s * 1.08, animatedParts, 0, baseRot);
      this.addMiniTree(g, 0.36, 0.22, 'pine', s * 0.84, animatedParts, 0, baseRot + 1.4);
      if (variant % 2 === 0) {
        this.addMiniTree(g, 0.26, -0.44, 'cypress', s * 0.78, animatedParts, 0, baseRot + 2.3);
      } else {
        this.addMiniTree(g, -0.42, 0.36, 'oak', s * 0.68, animatedParts, 0, baseRot + 0.8);
      }
      this.addLowBush(g, -0.02, 0.44, 0.85, baseRot);
      this.addMesh(g, this.unitDodeca, this.mats.rock, [0.46, 0.09, -0.14], [0.24, 0.16, 0.2], [0.2, baseRot, 0], false);
    } else if (kind === 'oak') {
      // Sunlit mixed woodland cluster (rounded oaks + pine/cypress + shrubs + accent stone)
      const s = 0.88 + (variant % 3) * 0.14;
      this.addMiniTree(g, -0.12, -0.16, 'oak', s * 1.05, animatedParts, 0, baseRot);
      this.addMiniTree(g, 0.44, 0.3, 'cypress', s * 0.78, animatedParts, 0, baseRot + 1.9);
      if (variant % 3 !== 2) {
        this.addMiniTree(g, -0.48, 0.38, 'pine', s * 0.72, animatedParts, 0, baseRot + 0.7);
      }
      this.addLowBush(g, 0.38, -0.36, 0.9, baseRot + 0.5);
      this.addLowBush(g, -0.52, -0.22, 0.7, baseRot + 2.1);
      this.addMesh(g, this.unitDodeca, this.mats.rockDark, [-0.15, 0.08, 0.48], [0.22, 0.14, 0.18], [0, baseRot, 0.2], false);
    } else if (kind === 'rock') {
      // Natural mossy boulder outcrop with shrubs tucked around the base
      const s = 0.78 + (variant % 3) * 0.17;
      this.addMesh(g, this.unitDodeca, this.mats.rock, [-0.08, 0.25 * s, -0.06], [0.82 * s, 0.54 * s, 0.68 * s], [0.18, baseRot, 0.08]);
      this.addMesh(g, this.unitDodeca, this.mats.rockDark, [0.42, 0.17 * s, 0.24], [0.5 * s, 0.34 * s, 0.44 * s], [0.1, baseRot + 1.4, 0.25]);
      this.addMesh(g, this.unitDodeca, this.mats.rock, [-0.46, 0.13 * s, 0.28], [0.36 * s, 0.24 * s, 0.34 * s], [0, baseRot + 2.5, -0.15], false);
      this.addLowBush(g, 0.34, -0.36, 0.82, baseRot + 0.9);
      this.addLowBush(g, -0.34, -0.38, 0.65, baseRot + 2.4);
    }
    return { group: g, animatedParts };
  }

  public createConstructionOverlay(): BuiltTileObject {
    const g = new THREE.Group();
    const animatedParts: AnimatedPartRef[] = [];

    this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.06, 0], [1.9, 0.12, 1.9], undefined, false);
    this.addMesh(g, this.unitBox, this.mats.steel, [-0.28, 0.42, 0.18], [0.9, 0.68, 0.82]);
    // Tower crane mast
    this.addMesh(g, this.unitBox, this.mats.craneYellow, [0.55, 1.05, -0.45], [0.16, 2.0, 0.16]);

    const jibPivot = new THREE.Group();
    jibPivot.position.set(0.55, 2.05, -0.45);
    this.addMesh(jibPivot, this.unitBox, this.mats.craneYellow, [-0.42, 0, 0], [1.75, 0.13, 0.13]);
    this.addMesh(jibPivot, this.unitBox, this.mats.darkSteel, [0.45, -0.02, 0], [0.34, 0.22, 0.22]);
    this.addMesh(jibPivot, this.unitCyl, this.mats.darkSteel, [-0.95, -0.45, 0], [0.03, 0.85, 0.03], undefined, false);
    this.addMesh(jibPivot, this.unitBox, this.mats.containerAmber, [-0.95, -0.9, 0], [0.28, 0.2, 0.2]);
    g.add(jibPivot);

    animatedParts.push({ object: jibPivot, kind: 'crane', phase: Math.random() * 6 });
    return { group: g, animatedParts };
  }

  public buildTile(
    type: CityBuildingType,
    level: number,
    variant: number,
    roadBitmask = 0
  ): BuiltTileObject {
    const g = new THREE.Group();
    const animatedParts: AnimatedPartRef[] = [];

    // 1. ROAD (auto-connects N/S/E/W)
    if (type === 'road') {
      const { kind, rotY } = resolveRoadShape(roadBitmask);
      const plane = new THREE.Mesh(this.roadPlaneGeo, this.roadMaterials[kind]);
      plane.position.y = 0.025;
      plane.rotation.y = rotY;
      plane.receiveShadow = true;
      g.add(plane);
      // Sleek glowing avenue streetlamps on intersections and alternating straight segments
      if (kind === 'cross' || kind === 't_junction' || (kind === 'straight' && variant % 2 === 0)) {
        const lx = kind === 'straight' ? 0.9 : 0.88;
        const lz = kind === 'straight' ? 0.0 : 0.88;
        this.addMesh(g, this.unitCyl, this.mats.darkSteel, [lx, 0.34, lz], [0.045, 0.68, 0.045], undefined, false);
        this.addMesh(g, this.unitBox, this.mats.darkSteel, [lx - 0.1, 0.68, lz], [0.22, 0.04, 0.04], undefined, false);
        this.addMesh(g, this.unitSphere, this.mats.streetLampGlow, [lx - 0.18, 0.64, lz], [0.13, 0.09, 0.13], undefined, false);
      }
      return { group: g, animatedParts };
    }

    // 2. EMPTY DEMARCATED PRIVATE ZONES (level === 0)
    if (
      level === 0 &&
      (type === 'zone_residential' ||
        type === 'zone_commercial' ||
        type === 'zone_industrial' ||
        type === 'zone_tech')
    ) {
      const padMat =
        type === 'zone_residential'
          ? this.mats.zoneResPad
          : type === 'zone_commercial'
            ? this.mats.zoneComPad
            : type === 'zone_industrial'
              ? this.mats.zoneIndPad
              : this.mats.zoneTechPad;
      this.addMesh(g, this.unitBox, padMat, [0, 0.03, 0], [2.04, 0.06, 2.04], undefined, false);
      for (const [cx, cz] of [
        [-0.92, -0.92],
        [0.92, -0.92],
        [-0.92, 0.92],
        [0.92, 0.92],
      ]) {
        this.addMesh(g, this.unitCyl, this.mats.stoneLight, [cx, 0.16, cz], [0.08, 0.32, 0.08], undefined, false);
      }
      return { group: g, animatedParts };
    }

    // 3. CITY HALL (Prefeitura / Centro Cívico)
    if (type === 'city_hall') {
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.07, 0], [2.1, 0.14, 2.1], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.marble, [0, 0.24, 0], [1.85, 0.2, 1.75]);
      this.addMesh(g, this.unitBox, this.mats.marble, [0, 0.72, -0.08], [1.62, 0.78, 1.18]);
      // Entrance portico columns
      for (const cx of [-0.52, -0.18, 0.18, 0.52]) {
        this.addMesh(g, this.unitCyl, this.mats.stoneLight, [cx, 0.68, 0.62], [0.1, 0.72, 0.1]);
      }
      this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 1.12, 0.62], [1.38, 0.12, 0.34]);
      // Central dome
      this.addMesh(g, this.unitCyl, this.mats.marble, [0, 1.32, -0.08], [0.85, 0.42, 0.85]);
      this.addMesh(g, this.unitSphere, this.mats.cyanGlow, [0, 1.56, -0.08], [0.86, 0.65, 0.86]);
      this.addMesh(g, this.unitCyl, this.mats.gold, [0, 2.08, -0.08], [0.04, 0.55, 0.04]);
      this.addMiniTree(g, -0.82, 0.72, 'oak', 0.55);
      this.addMiniTree(g, 0.82, 0.72, 'oak', 0.55);
      return { group: g, animatedParts };
    }

    // 4. STARTER PIER (Píer Inicial detalhado com pilastras, postes de luz, caixotes e barco atracado)
    if (type === 'starter_pier') {
      // Stone quay approach connecting tile road to wooden pier
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.08, -0.68], [1.92, 0.16, 0.82], undefined, false);

      // Main wooden pier boardwalk + darker timber side rails & cross planks
      this.addMesh(g, this.unitBox, this.mats.wood, [0, 0.16, 1.35], [1.56, 0.12, 3.65]);
      this.addMesh(g, this.unitBox, this.mats.woodDark, [-0.75, 0.24, 1.35], [0.09, 0.08, 3.66], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.woodDark, [0.75, 0.24, 1.35], [0.09, 0.08, 3.66], undefined, false);
      // T-head loading platform extending over turquoise shallows
      this.addMesh(g, this.unitBox, this.mats.wood, [0, 0.16, 3.35], [2.45, 0.14, 1.05]);
      this.addMesh(g, this.unitBox, this.mats.woodDark, [0, 0.24, 3.85], [2.46, 0.08, 0.09], undefined, false);

      // Sturdy wooden pilings reaching deep into the coastal water + iron mooring bollards
      const pilings: Array<[number, number, boolean]> = [
        [-0.66, -0.15, false],
        [0.66, -0.15, false],
        [-0.66, 0.95, true],
        [0.66, 0.95, true],
        [-0.66, 2.05, true],
        [0.66, 2.05, true],
        [-1.08, 3.35, true],
        [1.08, 3.35, true],
        [-1.08, 3.78, false],
        [1.08, 3.78, false],
      ];
      for (const [px, pz, bollard] of pilings) {
        this.addMesh(g, this.unitCyl, this.mats.woodDark, [px, -0.58, pz], [0.16, 1.65, 0.16]);
        if (bollard) {
          this.addMesh(g, this.unitCyl, this.mats.darkSteel, [px, 0.3, pz], [0.12, 0.18, 0.12], undefined, false);
        }
      }

      // 2 Warm glowing wooden pier lampposts (illuminate automatically at sunset/night)
      for (const [lx, lz] of [
        [-0.64, 0.45],
        [-0.95, 3.25],
      ]) {
        this.addMesh(g, this.unitCyl, this.mats.darkSteel, [lx, 0.68, lz], [0.06, 0.96, 0.06]);
        this.addMesh(g, this.unitBox, this.mats.darkSteel, [lx + 0.12, 1.15, lz], [0.26, 0.05, 0.05], undefined, false);
        this.addMesh(g, this.unitSphere, this.mats.streetLampGlow, [lx + 0.22, 1.08, lz], [0.16, 0.16, 0.16], undefined, false);
      }

      // Colorful harbor cargo crates & wooden barrels stacked on the dock
      this.addMesh(g, this.unitBox, this.mats.containerAmber, [0.44, 0.36, 1.42], [0.38, 0.28, 0.42], [0, 0.15, 0]);
      this.addMesh(g, this.unitBox, this.mats.containerBlue, [0.42, 0.35, 1.92], [0.36, 0.26, 0.34], [0, -0.22, 0]);
      this.addMesh(g, this.unitBox, this.mats.containerRed, [0.44, 0.61, 1.56], [0.3, 0.22, 0.32], [0, 0.4, 0]);
      this.addMesh(g, this.unitCyl, this.mats.woodDark, [-0.46, 0.34, 2.28], [0.22, 0.28, 0.22]);
      this.addMesh(g, this.unitCyl, this.mats.containerGreen, [-0.52, 0.32, 3.45], [0.24, 0.24, 0.24]);
      this.addMesh(g, this.unitBox, this.mats.containerAmber, [0.58, 0.35, 3.42], [0.42, 0.26, 0.34], [0, 0.12, 0]);

      // Detailed moored fishing/sail boat bobbing gently beside the pier in shallow water
      const boat = new THREE.Group();
      boat.position.set(1.68, -0.78, 2.55);
      boat.rotation.y = -0.18;
      // Hull + pointed bow + white gunwale trim
      this.addMesh(boat, this.unitBox, this.mats.containerBlue, [0, 0.06, 0], [0.58, 0.24, 1.32]);
      this.addMesh(boat, this.unitCone4, this.mats.containerBlue, [0, 0.06, 0.84], [0.42, 0.5, 0.24], [Math.PI / 2, Math.PI / 4, 0]);
      this.addMesh(boat, this.unitBox, this.mats.marble, [0, 0.19, 0], [0.62, 0.05, 1.34], undefined, false);
      // White wheelhouse cabin + warm lantern
      this.addMesh(boat, this.unitBox, this.mats.marble, [0, 0.34, -0.24], [0.4, 0.28, 0.44]);
      this.addMesh(boat, this.unitBox, this.mats.roofRed, [0, 0.49, -0.24], [0.44, 0.05, 0.48], undefined, false);
      // Mast + bright triangular sail + cargo crate on bow
      this.addMesh(boat, this.unitCyl, this.mats.woodDark, [0, 0.72, 0.24], [0.045, 1.15, 0.045], undefined, false);
      this.addMesh(boat, this.unitCone, this.mats.marble, [0.04, 0.8, 0.36], [0.12, 0.85, 0.56], [0.12, 0, 0], false);
      this.addMesh(boat, this.unitBox, this.mats.containerAmber, [0, 0.26, 0.35], [0.24, 0.16, 0.24], undefined, false);
      this.addMesh(boat, this.unitSphere, this.mats.streetLampGlow, [0, 0.56, -0.24], [0.1, 0.1, 0.1], undefined, false);
      g.add(boat);
      animatedParts.push({ object: boat, kind: 'boat', phase: 0 });
      return { group: g, animatedParts };
    }

    // 5. RESIDENTIAL (3 Levels) — also used for state_housing & coop_village
    if (type === 'zone_residential' || type === 'state_housing' || type === 'coop_village') {
      const roofPool = [this.mats.roofRed, this.mats.roofTeal, this.mats.roofAmber, this.mats.roofBlue];
      const roofMat =
        type === 'coop_village'
          ? this.mats.roofTeal
          : type === 'state_housing'
            ? this.mats.containerGreen
            : roofPool[variant % roofPool.length];

      if (level === 1 && type !== 'state_housing') {
        // Level 1: Cozy house with pitched colored roof, chimney, green yard & backyard tree
        this.addMesh(g, this.unitBox, this.mats.lawn, [0, 0.03, 0], [2.04, 0.06, 2.04], undefined, false);
        this.addMesh(g, this.unitBox, this.mats.stoneLight, [-0.15, 0.38, -0.12], [1.18, 0.66, 0.96]);
        this.addMesh(g, this.unitCone4, roofMat, [-0.15, 0.94, -0.12], [1.28, 0.52, 1.12], [0, Math.PI / 4, 0]);
        this.addMesh(g, this.unitBox, this.mats.barnRed, [0.22, 0.98, -0.35], [0.18, 0.42, 0.18]); // chimney
        this.addMesh(g, this.unitBox, this.mats.wood, [-0.15, 0.24, 0.38], [0.24, 0.36, 0.06], undefined, false); // door
        if (type === 'coop_village') {
          this.addMesh(g, this.unitBox, this.mats.solar, [-0.2, 0.98, 0.12], [0.58, 0.05, 0.42], [0.46, 0, 0]);
        }
        this.addMiniTree(g, 0.68, 0.52, 'oak', 0.72);
        return { group: g, animatedParts };
      }

      if (level <= 2) {
        // Level 2: Mid-rise apartment building with balconies, awning/marquise & rooftop utility box
        this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.04, 0.08, 2.04], undefined, false);
        this.addMesh(g, this.unitBox, this.mats.windowWarm, [0, 0.88, 0], [1.46, 1.62, 1.24]);
        // Balcony slabs
        this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 0.62, 0.65], [1.52, 0.08, 0.24]);
        this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 1.16, 0.65], [1.52, 0.08, 0.24]);
        // Entrance awning/marquise
        this.addMesh(g, this.unitBox, roofMat, [0, 0.34, 0.72], [0.68, 0.08, 0.32]);
        // Roof trim & penthouse
        this.addMesh(g, this.unitBox, roofMat, [0, 1.72, 0], [1.54, 0.1, 1.32]);
        this.addMesh(g, this.unitBox, this.mats.stoneLight, [-0.3, 1.9, -0.2], [0.55, 0.28, 0.48]);
        this.addMiniTree(g, 0.78, -0.68, 'oak', 0.58);
        return { group: g, animatedParts };
      }

      // Level 3: Modern sleek residential tower with cantilevered terraces & rooftop garden
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.05, 0], [2.04, 0.1, 2.04], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 0.35, 0], [1.65, 0.5, 1.65]); // podium
      this.addMesh(g, this.unitBox, this.mats.windowWarm, [0, 1.72, 0], [1.34, 2.35, 1.34]);
      // Sleek balcony bands
      for (const by of [1.05, 1.65, 2.25]) {
        this.addMesh(g, this.unitBox, this.mats.marble, [0, by, 0], [1.46, 0.08, 1.46]);
      }
      // Rooftop garden terrace
      this.addMesh(g, this.unitBox, this.mats.lawn, [0, 2.94, 0], [1.26, 0.08, 1.26], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.windowCool, [-0.25, 3.16, -0.25], [0.6, 0.42, 0.6]);
      this.addMiniTree(g, 0.34, 0.32, 'oak', 0.42, animatedParts, 2.94);
      return { group: g, animatedParts };
    }

    // 6. COMMERCIAL / FINANCIAL (3 Levels) — with night-glowing neon commercial signs
    if (type === 'zone_commercial') {
      const awningPool = [this.mats.containerRed, this.mats.containerBlue, this.mats.containerAmber, this.mats.containerGreen];
      const awningMat = awningPool[variant % awningPool.length];
      const neonPool = [this.mats.neonCyan, this.mats.neonAmber, this.mats.neonPink];
      const neonMat = neonPool[variant % neonPool.length];

      if (level === 1) {
        // Level 1: Street shop with colorful awning, storefront & glowing shop sign
        this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.04, 0.08, 2.04], undefined, false);
        this.addMesh(g, this.unitBox, this.mats.sandstone, [0, 0.5, 0], [1.56, 0.86, 1.32]);
        this.addMesh(g, this.unitBox, this.mats.windowCool, [0, 0.34, 0.67], [1.2, 0.44, 0.05], undefined, false);
        this.addMesh(g, this.unitBox, awningMat, [0, 0.62, 0.78], [1.46, 0.14, 0.34], [0.22, 0, 0]);
        this.addMesh(g, this.unitBox, neonMat, [0, 0.82, 0.68], [0.96, 0.14, 0.06], undefined, false);
        this.addMesh(g, this.unitBox, this.mats.steel, [0.38, 1.02, -0.25], [0.36, 0.2, 0.32]);
        return { group: g, animatedParts };
      }

      if (level === 2) {
        // Level 2: Mid-rise glass office building with stone podium & luminous corporate marquee
        this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.04, 0.08, 2.04], undefined, false);
        this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 0.34, 0], [1.66, 0.52, 1.56]);
        this.addMesh(g, this.unitBox, this.mats.windowCool, [0, 1.44, 0], [1.42, 1.72, 1.36]);
        this.addMesh(g, this.unitBox, this.mats.darkSteel, [0, 2.34, 0], [1.5, 0.12, 1.44]);
        this.addMesh(g, this.unitBox, neonMat, [0, 2.34, 0.74], [1.18, 0.12, 0.06], undefined, false);
        this.addMesh(g, this.unitBox, this.mats.steel, [-0.32, 2.52, 0], [0.48, 0.26, 0.48]);
        return { group: g, animatedParts };
      }

      // Level 3: Stepped Financial Skyscraper with blue/gold glass, neon crown, helipad & beacon spire
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.05, 0], [2.06, 0.1, 2.06], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.darkSteel, [0, 0.4, 0], [1.74, 0.6, 1.74]);
      const facadeMat = variant % 2 === 0 ? this.mats.windowGold : this.mats.windowCool;
      this.addMesh(g, this.unitBox, facadeMat, [0, 1.85, 0], [1.44, 2.35, 1.44]);
      this.addMesh(g, this.unitBox, facadeMat, [0, 3.45, 0], [1.06, 1.1, 1.06]);
      this.addMesh(g, this.unitBox, neonMat, [0, 3.04, 0], [1.5, 0.09, 1.5], undefined, false);
      // Rooftop helipad ring & beacon spire
      this.addMesh(g, this.unitCyl, this.mats.darkSteel, [0, 4.04, 0], [0.76, 0.08, 0.76]);
      this.addMesh(g, this.unitTorus, this.mats.gold, [0, 4.09, 0], [0.58, 0.58, 0.4], [Math.PI / 2, 0, 0], false);
      this.addMesh(g, this.unitCyl, this.mats.steel, [0.34, 4.55, -0.34], [0.06, 1.05, 0.06]);
      this.addMesh(g, this.unitSphere, this.mats.cyanGlow, [0.34, 5.12, -0.34], [0.16, 0.16, 0.16], undefined, false);
      return { group: g, animatedParts };
    }

    // 7. INDUSTRIAL (Sawtooth roof, metallic tanks, striped smokestacks with smoke emitters, colorful containers)
    if (type === 'zone_industrial' || type === 'state_factory' || type === 'comm_workshop') {
      const hScale = 0.85 + level * 0.25;
      const smokeOrigins: Array<[number, number, number]> = [];
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.06, 0.08, 2.06], undefined, false);
      // Main factory hall
      this.addMesh(g, this.unitBox, this.mats.darkSteel, [-0.22, 0.48 * hScale, -0.15], [1.38, 0.86 * hScale, 1.24]);
      // Sawtooth roof ridges (3 angled roofs)
      for (const rx of [-0.66, -0.22, 0.22]) {
        this.addMesh(g, this.unitBox, this.mats.steel, [rx, 0.94 * hScale, -0.15], [0.42, 0.26, 1.22], [0, 0, 0.42]);
      }
      // Metallic cylindrical storage tanks
      this.addMesh(g, this.unitCyl, this.mats.steel, [0.72, 0.46, -0.46], [0.44, 0.82, 0.44]);
      this.addMesh(g, this.unitCyl, this.mats.steel, [0.72, 0.38, 0.04], [0.38, 0.66, 0.38]);
      // Striped smokestack(s)
      this.addMesh(g, this.unitCyl, this.mats.chimneyStripe, [-0.72, 0.95 * hScale, -0.72], [0.2, 1.75 * hScale, 0.2]);
      smokeOrigins.push([-0.72, 1.88 * hScale, -0.72]);
      if (level >= 2) {
        this.addMesh(g, this.unitCyl, this.mats.chimneyStripe, [-0.42, 0.8 * hScale, -0.72], [0.17, 1.45 * hScale, 0.17]);
        smokeOrigins.push([-0.42, 1.56 * hScale, -0.72]);
      }
      // Colorful shipping containers in yard
      this.addMesh(g, this.unitBox, this.mats.containerAmber, [-0.35, 0.22, 0.72], [0.68, 0.28, 0.32]);
      this.addMesh(g, this.unitBox, this.mats.containerBlue, [0.42, 0.22, 0.72], [0.68, 0.28, 0.32]);
      if (level >= 3) {
        this.addMesh(g, this.unitBox, this.mats.containerRed, [-0.35, 0.5, 0.72], [0.68, 0.28, 0.32]);
      }
      return { group: g, animatedParts, smokeOrigins };
    }

    // 8. TECH DISTRICT & TECH PARK (Glass innovation hub + orbiting violet/cyan ring)
    if (type === 'zone_tech' || type === 'tech_park') {
      const tall = type === 'tech_park' ? 1.25 : 0.85 + level * 0.22;
      this.addMesh(g, this.unitCyl, this.mats.concrete, [0, 0.08, 0], [1.98, 0.16, 1.98], undefined, false);
      this.addMesh(g, this.unitCyl, this.mats.windowCool, [0, 0.82 * tall, 0], [1.18, 1.45 * tall, 1.18]);
      this.addMesh(g, this.unitBox, this.mats.marble, [-0.66, 0.48 * tall, 0.12], [0.54, 0.82 * tall, 0.78]);
      this.addMesh(g, this.unitBox, this.mats.marble, [0.66, 0.48 * tall, -0.12], [0.54, 0.82 * tall, 0.78]);
      this.addMesh(g, this.unitCyl, this.mats.steel, [0, 1.78 * tall, 0], [0.06, 0.72, 0.06]);
      const halo = this.addMesh(
        g,
        this.unitTorus,
        type === 'tech_park' ? this.mats.violetGlow : this.mats.cyanGlow,
        [0, 1.56 * tall, 0],
        [1.45, 1.45, 1.0],
        [Math.PI / 2.5, 0, 0],
        false
      );
      animatedParts.push({ object: halo, kind: 'ring', phase: variant });
      return { group: g, animatedParts };
    }

    // 9. SOLAR PLANT (Usina Solar — tilted deep-blue PV arrays + steel frame + inverter house)
    if (type === 'solar_plant') {
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.04, 0.08, 2.04], undefined, false);
      const rows = level >= 2 ? [-0.62, 0, 0.62] : [-0.48, 0.18];
      for (const rz of rows) {
        for (const rx of [-0.46, 0.46]) {
          this.addMesh(g, this.unitCyl, this.mats.steel, [rx, 0.2, rz], [0.07, 0.28, 0.07], undefined, false);
          this.addMesh(g, this.unitBox, this.mats.solar, [rx, 0.36, rz], [0.78, 0.05, 0.48], [0.42, 0, 0]);
        }
      }
      this.addMesh(g, this.unitBox, this.mats.marble, [0.65, 0.26, 0.74], [0.48, 0.36, 0.34]);
      return { group: g, animatedParts };
    }

    // 10. WIND PARK (Parque Eólico — tall spinning 3-blade turbines)
    if (type === 'wind_park') {
      this.addMesh(g, this.unitBox, this.mats.lawn, [0, 0.03, 0], [2.04, 0.06, 2.04], undefined, false);
      const positions: Array<[number, number, number]> =
        level >= 2
          ? [
              [-0.48, -0.45, 2.45],
              [0.52, 0.42, 2.15],
            ]
          : [[0, 0, 2.55]];

      positions.forEach(([tx, tz, height], idx) => {
        this.addMesh(g, this.unitCyl, this.mats.concrete, [tx, 0.08, tz], [0.36, 0.16, 0.36], undefined, false);
        this.addMesh(g, this.unitCyl, this.mats.marble, [tx, height / 2 + 0.08, tz], [0.14, height, 0.14]);
        this.addMesh(g, this.unitBox, this.mats.marble, [tx, height + 0.08, tz + 0.06], [0.22, 0.2, 0.42]);

        const rotor = new THREE.Group();
        rotor.position.set(tx, height + 0.08, tz + 0.28);
        this.addMesh(rotor, this.unitSphere, this.mats.steel, [0, 0, 0], [0.18, 0.18, 0.18], undefined, false);
        for (let b = 0; b < 3; b++) {
          const arm = new THREE.Group();
          arm.rotation.z = (b * Math.PI * 2) / 3;
          this.addMesh(arm, this.unitBox, this.mats.marble, [0, 0.48, 0], [0.09, 0.92, 0.03]);
          rotor.add(arm);
        }
        g.add(rotor);
        animatedParts.push({ object: rotor, kind: 'turbine', phase: idx * 1.3 + variant });
      });
      return { group: g, animatedParts };
    }

    // 11. FARMS (Fazenda Moderna / Coop Agro / Fazenda Coletiva)
    if (type === 'modern_farm' || type === 'agro_coop' || type === 'collective_farm') {
      this.addMesh(g, this.unitBox, this.mats.farmCrop, [0, 0.05, 0], [2.04, 0.1, 2.04], undefined, false);
      // Raised crop rows
      for (const rz of [-0.62, -0.22, 0.18, 0.58]) {
        this.addMesh(g, this.unitBox, this.mats.lawn, [0.38, 0.12, rz], [1.05, 0.08, 0.22], undefined, false);
      }
      // Red barn + pitched roof
      this.addMesh(g, this.unitBox, this.mats.barnRed, [-0.52, 0.38, -0.35], [0.76, 0.58, 0.92]);
      this.addMesh(g, this.unitCone4, this.mats.darkSteel, [-0.52, 0.85, -0.35], [0.88, 0.38, 0.98], [0, Math.PI / 4, 0]);
      // Gleaming silver cylindrical silo
      this.addMesh(g, this.unitCyl, this.mats.steel, [-0.56, 0.62, 0.52], [0.46, 1.15, 0.46]);
      this.addMesh(g, this.unitSphere, this.mats.steel, [-0.56, 1.18, 0.52], [0.46, 0.35, 0.46]);
      return { group: g, animatedParts };
    }

    // 12. WATER STATION (Estação de Água & Saneamento)
    if (type === 'water_station') {
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.04, 0.08, 2.04], undefined, false);
      // Twin filtration basins
      this.addMesh(g, this.unitCyl, this.mats.stoneLight, [-0.46, 0.18, 0.38], [0.78, 0.26, 0.78]);
      this.addMesh(g, this.unitCyl, this.mats.pondWater, [-0.46, 0.28, 0.38], [0.66, 0.12, 0.66], undefined, false);
      this.addMesh(g, this.unitCyl, this.mats.stoneLight, [0.46, 0.18, 0.38], [0.78, 0.26, 0.78]);
      this.addMesh(g, this.unitCyl, this.mats.pondWater, [0.46, 0.28, 0.38], [0.66, 0.12, 0.66], undefined, false);
      // Pump house & elevated water tower
      this.addMesh(g, this.unitBox, this.mats.marble, [-0.45, 0.35, -0.52], [0.85, 0.56, 0.64]);
      this.addMesh(g, this.unitCyl, this.mats.steel, [0.48, 0.68, -0.48], [0.22, 1.25, 0.22]);
      this.addMesh(g, this.unitCyl, this.mats.containerBlue, [0.48, 1.42, -0.48], [0.72, 0.58, 0.72]);
      return { group: g, animatedParts };
    }

    // 13. HOSPITAL (White modern facade + embossed 3D red cross + helipad)
    if (type === 'hospital') {
      const h = level >= 2 ? 1.25 : 1.0;
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.06, 0.08, 2.06], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.marble, [0, 0.24, 0], [1.85, 0.34, 1.68]);
      this.addMesh(g, this.unitBox, this.mats.marble, [-0.32, 0.96 * h, -0.1], [0.96, 1.45 * h, 1.02]);
      this.addMesh(g, this.unitBox, this.mats.windowCool, [0.16, 0.72 * h, 0.28], [0.44, 0.96 * h, 0.64]);
      this.addMesh(g, this.unitBox, this.mats.marble, [0.58, 0.74 * h, 0.04], [0.68, 1.0 * h, 1.24]);
      // Embossed 3D red cross on roof + front facade
      this.addMesh(g, this.unitBox, this.mats.redCross, [-0.32, 1.72 * h, -0.1], [0.56, 0.1, 0.18]);
      this.addMesh(g, this.unitBox, this.mats.redCross, [-0.32, 1.72 * h, -0.1], [0.18, 0.1, 0.56]);
      this.addMesh(g, this.unitBox, this.mats.redCross, [-0.32, 1.15 * h, 0.43], [0.36, 0.1, 0.06], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.redCross, [-0.32, 1.15 * h, 0.43], [0.1, 0.36, 0.06], undefined, false);
      // Helipad
      this.addMesh(g, this.unitCyl, this.mats.darkSteel, [0.58, 1.28 * h, 0.04], [0.52, 0.07, 0.52]);
      return { group: g, animatedParts };
    }

    // 13b. SCHOOL (Escola Pública Básica — L-shaped schoolhouse, sky-blue roof, bell tower & schoolyard)
    if (type === 'school') {
      const h = level >= 2 ? 1.2 : 1.0;
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.06, 0.08, 2.06], undefined, false);
      // Courtyard lawn + paved play area
      this.addMesh(g, this.unitBox, this.mats.lawn, [0.42, 0.085, 0.42], [0.95, 0.03, 0.92], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.sandstone, [-0.15, 0.42 * h, -0.45], [1.62, 0.72 * h, 0.72]);
      this.addMesh(g, this.unitBox, this.mats.sandstone, [-0.56, 0.36 * h, 0.34], [0.76, 0.6 * h, 0.88]);
      // Sky-blue pitched roofs
      this.addMesh(g, this.unitBox, this.mats.roofBlue, [-0.15, 0.82 * h, -0.45], [1.7, 0.14, 0.8]);
      this.addMesh(g, this.unitBox, this.mats.roofBlue, [-0.56, 0.7 * h, 0.34], [0.84, 0.12, 0.94]);
      // Central clock/bell turret
      this.addMesh(g, this.unitBox, this.mats.marble, [-0.15, 1.08 * h, -0.45], [0.44, 0.44, 0.44]);
      this.addMesh(g, this.unitCone4, this.mats.roofRed, [-0.15, 1.44 * h, -0.45], [0.54, 0.34, 0.54], [0, Math.PI / 4, 0]);
      this.addMesh(g, this.unitSphere, this.mats.gold, [-0.15, 1.1 * h, -0.21], [0.14, 0.14, 0.08], undefined, false);
      this.addMiniTree(g, 0.68, 0.66, 'oak', 0.62, animatedParts);
      return { group: g, animatedParts };
    }

    // 14. UNIVERSITY (Domed hall + U-shaped campus quad + courtyard trees)
    if (type === 'university') {
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.04, 0], [2.06, 0.08, 2.06], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.lawn, [0, 0.09, 0.38], [0.92, 0.04, 0.85], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.sandstone, [0, 0.46, -0.52], [1.78, 0.78, 0.62]);
      this.addMesh(g, this.unitBox, this.mats.sandstone, [-0.64, 0.4, 0.24], [0.46, 0.66, 0.96]);
      this.addMesh(g, this.unitBox, this.mats.sandstone, [0.64, 0.4, 0.24], [0.46, 0.66, 0.96]);
      this.addMesh(g, this.unitCyl, this.mats.marble, [0, 1.06, -0.52], [0.76, 0.48, 0.76]);
      this.addMesh(g, this.unitSphere, this.mats.gold, [0, 1.32, -0.52], [0.76, 0.58, 0.76]);
      this.addMiniTree(g, -0.22, 0.55, 'oak', 0.48);
      this.addMiniTree(g, 0.22, 0.55, 'oak', 0.48);
      return { group: g, animatedParts };
    }

    // 14b. PUBLIC TRANSIT TERMINAL (Canopy station + boarding bays + parked city buses)
    if (type === 'public_transit') {
      const h = level >= 2 ? 1.25 : 1.0;
      this.addMesh(g, this.unitBox, this.mats.asphalt, [0, 0.04, 0], [2.08, 0.08, 2.08], undefined, false);
      // Boarding island platforms
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.12, -0.42], [1.84, 0.1, 0.48], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.12, 0.42], [1.84, 0.1, 0.48], undefined, false);
      // Steel canopy pillars + curved teal/glass roof
      for (const px of [-0.72, 0, 0.72]) {
        this.addMesh(g, this.unitCyl, this.mats.steel, [px, 0.55 * h, -0.42], [0.08, 0.85 * h, 0.08]);
        this.addMesh(g, this.unitCyl, this.mats.steel, [px, 0.55 * h, 0.42], [0.08, 0.85 * h, 0.08]);
      }
      this.addMesh(g, this.unitBox, this.mats.roofTeal, [0, 0.98 * h, 0], [1.88, 0.12, 1.38]);
      this.addMesh(g, this.unitBox, this.mats.windowCool, [0, 1.06 * h, 0], [1.56, 0.08, 0.54], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.neonCyan, [0, 0.98 * h, 0.71], [1.28, 0.1, 0.05], undefined, false);
      // Two parked transit buses in central lane
      this.addMesh(g, this.unitBox, this.mats.craneYellow, [-0.42, 0.28, 0], [0.68, 0.28, 0.28]);
      this.addMesh(g, this.unitBox, this.mats.containerBlue, [0.44, 0.28, 0], [0.68, 0.28, 0.28]);
      return { group: g, animatedParts };
    }

    // 14c. SENIOR HEALTH & COMMUNITY CENTER (Warm pavilion + veranda + peaceful pond garden)
    if (type === 'senior_center') {
      this.addMesh(g, this.unitBox, this.mats.lawn, [0, 0.04, 0], [2.06, 0.08, 2.06], undefined, false);
      // Stone patio + main warm pavilion
      this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 0.1, -0.18], [1.74, 0.1, 1.32], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.marble, [0, 0.48, -0.35], [1.46, 0.68, 0.86]);
      this.addMesh(g, this.unitBox, this.mats.neonPink, [0, 0.86, -0.35], [1.56, 0.1, 0.96], undefined, false);
      this.addMesh(g, this.unitCone4, this.mats.roofAmber, [0, 1.14, -0.35], [1.48, 0.48, 0.98], [0, Math.PI / 4, 0]);
      // Welcoming veranda columns
      for (const cx of [-0.55, -0.18, 0.18, 0.55]) {
        this.addMesh(g, this.unitCyl, this.mats.wood, [cx, 0.42, 0.26], [0.06, 0.6, 0.06], undefined, false);
      }
      this.addMesh(g, this.unitBox, this.mats.roofAmber, [0, 0.74, 0.2], [1.42, 0.08, 0.34]);
      // Garden pond + benches + trees
      this.addMesh(g, this.unitCyl, this.mats.pondWater, [0, 0.09, 0.64], [0.64, 0.04, 0.48], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.wood, [-0.56, 0.16, 0.62], [0.3, 0.1, 0.12], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.wood, [0.56, 0.16, 0.62], [0.3, 0.1, 0.12], undefined, false);
      this.addMiniTree(g, -0.74, 0.74, 'oak', 0.62, animatedParts);
      this.addMiniTree(g, 0.74, 0.74, 'oak', 0.62, animatedParts);
      return { group: g, animatedParts };
    }

    // 15. POLICE / COURT (Delegacia & Tribunal)
    if (type === 'police_court') {
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.05, 0], [2.04, 0.1, 2.04], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 0.22, 0], [1.75, 0.24, 1.55]);
      this.addMesh(g, this.unitBox, this.mats.marble, [0, 0.72, -0.14], [1.52, 0.84, 1.05]);
      for (const cx of [-0.46, -0.16, 0.16, 0.46]) {
        this.addMesh(g, this.unitCyl, this.mats.stoneLight, [cx, 0.68, 0.5], [0.1, 0.74, 0.1]);
      }
      this.addMesh(g, this.unitBox, this.mats.indigoCivic, [0, 1.18, -0.02], [1.62, 0.14, 1.3]);
      this.addMesh(g, this.unitSphere, this.mats.gold, [0, 1.38, 0.42], [0.22, 0.22, 0.22]);
      return { group: g, animatedParts };
    }

    // 16. PORT / DISTRIBUTION CENTER (Gantry crane + containers)
    if (type === 'port_bridge' || type === 'dist_center') {
      this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.06, 0], [2.08, 0.12, 2.08], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.containerRed, [-0.52, 0.26, -0.45], [0.68, 0.28, 0.34]);
      this.addMesh(g, this.unitBox, this.mats.containerBlue, [-0.52, 0.26, 0.0], [0.68, 0.28, 0.34]);
      this.addMesh(g, this.unitBox, this.mats.containerAmber, [-0.52, 0.54, -0.22], [0.68, 0.28, 0.34]);
      this.addMesh(g, this.unitBox, this.mats.containerGreen, [-0.52, 0.26, 0.52], [0.68, 0.28, 0.34]);
      // Gantry crane frame
      for (const [lx, lz] of [
        [0.08, -0.56],
        [0.08, 0.56],
        [0.78, -0.56],
        [0.78, 0.56],
      ]) {
        this.addMesh(g, this.unitBox, this.mats.containerBlue, [lx, 0.85, lz], [0.1, 1.48, 0.1]);
      }
      this.addMesh(g, this.unitBox, this.mats.containerBlue, [0.32, 1.62, 0], [1.46, 0.16, 1.24]);
      if (type === 'dist_center') {
        this.addMesh(g, this.unitBox, this.mats.marble, [0.42, 0.45, 0], [0.62, 0.72, 1.05]);
      }
      return { group: g, animatedParts };
    }

    // 17. PARK (Lake, benches, stone paths, pine & rounded oak trees)
    if (type === 'park') {
      this.addMesh(g, this.unitBox, this.mats.lawn, [0, 0.03, 0], [2.08, 0.06, 2.08], undefined, false);
      // Stone cross paths
      this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 0.065, 0], [2.06, 0.02, 0.32], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.stoneLight, [0, 0.065, 0], [0.32, 0.02, 2.06], undefined, false);
      // Central pond
      this.addMesh(g, this.unitCyl, this.mats.pondWater, [0, 0.075, 0], [0.85, 0.03, 0.85], undefined, false);
      // Park benches
      this.addMesh(g, this.unitBox, this.mats.wood, [0.56, 0.14, 0.32], [0.32, 0.1, 0.12], undefined, false);
      this.addMesh(g, this.unitBox, this.mats.wood, [-0.56, 0.14, -0.32], [0.32, 0.1, 0.12], undefined, false);
      // Multi-shape trees with subtle wind sway
      this.addMiniTree(g, -0.64, -0.64, 'pine', 0.82, animatedParts);
      this.addMiniTree(g, 0.65, -0.62, 'oak', 0.76, animatedParts);
      this.addMiniTree(g, -0.62, 0.66, 'oak', 0.72, animatedParts);
      this.addMiniTree(g, 0.64, 0.64, 'pine', 0.78, animatedParts);
      return { group: g, animatedParts };
    }

    // 18. DYNAMIC SHANTY (Periferia Dinâmica)
    this.addMesh(g, this.unitBox, this.mats.concrete, [0, 0.02, 0], [1.96, 0.04, 1.96], undefined, false);
    const shanties: Array<[number, number, number, number, number]> = [
      [-0.48, -0.45, 0.68, 0.44, 0.15],
      [0.42, -0.42, 0.72, 0.52, -0.12],
      [-0.42, 0.46, 0.66, 0.48, -0.18],
      [0.44, 0.44, 0.74, 0.42, 0.2],
    ];
    for (const [sx, sz, sw, sh, srot] of shanties) {
      this.addMesh(g, this.unitBox, this.mats.shantyWall, [sx, sh / 2 + 0.04, sz], [sw, sh, sw * 0.88], [0, srot, 0]);
      this.addMesh(g, this.unitBox, this.mats.shantyRoof, [sx, sh + 0.07, sz], [sw * 1.08, 0.07, sw * 0.94], [0.1, srot, 0]);
    }
    return { group: g, animatedParts };
  }

  public createGhostMesh(type: CityBuildingType, isValid: boolean): THREE.Group {
    const built = this.buildTile(type, type.startsWith('zone_') ? 0 : 1, 0, 5);
    const mat = isValid ? this.ghostValidMat : this.ghostInvalidMat;
    built.group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = mat;
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
    return built.group;
  }

  public dispose() {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries = [];
    this.materials = [];
    this.textures = [];
    this.emissiveWindowMats = [];
    this.nightAccentMats = [];
  }
}
