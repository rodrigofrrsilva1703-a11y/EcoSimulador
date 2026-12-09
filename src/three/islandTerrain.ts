import * as THREE from 'three';
import { GRID_HALF_EXTENT, GRID_SIZE } from '../engine/cityGrid';
import { AnimatedPartRef } from './buildingFactory';

export interface BuiltIslandTerrain {
  group: THREE.Group;
  oceanMat: THREE.MeshStandardMaterial;
  shallowMat: THREE.MeshStandardMaterial;
  animatedParts: AnimatedPartRef[];
  update: (tSec: number, nightFactor: number) => void;
  dispose: () => void;
}

/** Deterministic PRNG for organic variation (zero randomness drift across reloads). */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Exact distance from origin to the edge of the 20x20 square grid ([-22, 22]) at angle theta.
 */
function squareBoundaryRadius(theta: number, halfExtent: number): number {
  const c = Math.abs(Math.cos(theta));
  const s = Math.abs(Math.sin(theta));
  return halfExtent / Math.max(c, s, 0.0001);
}

/**
 * Computes an organic, asymmetric indie-game coastline radius at angle `theta`
 * that ALWAYS safely encloses the flat 20×20 buildable grid (`[-22, 22]`)
 * while sculpting natural green peninsulas, curved sandy coves, and a clean harbor bay
 * around the southern starter pier (theta ≈ +PI/2).
 */
export function getOrganicGrassRadius(theta: number): number {
  const baseSq = squareBoundaryRadius(theta, GRID_HALF_EXTENT + 0.55);

  // Softly pull in the sharp diagonal corners slightly less than flats while adding organic peninsulas
  const diagFactor = Math.abs(Math.sin(2 * theta)); // 0 on cardinal axes, 1 on 45° corners

  // Asymmetric multi-harmonic organic waves (peninsulas & coves)
  const wave =
    1.85 * Math.sin(theta * 2 + 0.55) +
    1.65 * Math.cos(theta * 3 - 0.8) +
    1.15 * Math.sin(theta * 5 + 1.2) +
    0.65 * Math.cos(theta * 7 - 0.45);

  // 4 scenic green peninsulas around the flanks (NW, NE, WSW, ESE)
  const pen1 = 3.8 * Math.exp(-Math.pow(angleDiff(theta, -2.38) / 0.44, 2)); // NW headland
  const pen2 = 3.3 * Math.exp(-Math.pow(angleDiff(theta, -0.62) / 0.38, 2)); // NE cape
  const pen3 = 3.5 * Math.exp(-Math.pow(angleDiff(theta, 2.52) / 0.42, 2)); // WSW peninsula
  const pen4 = 3.2 * Math.exp(-Math.pow(angleDiff(theta, 0.52) / 0.36, 2)); // ESE point

  // Gentle harbor cove directly around the Starter Pier (south edge: theta ≈ +PI/2, x≈1.1, z≈20.9)
  const pierCove = -1.65 * Math.exp(-Math.pow(angleDiff(theta, 1.52) / 0.28, 2));

  const extra = Math.max(0.45, 2.1 - diagFactor * 1.15 + wave * 0.62 + pen1 + pen2 + pen3 + pen4 + pierCove);
  return baseSq + extra;
}

/** Extra beach width at angle theta: wider in inviting sandy coves, tighter along rocky capes. */
export function getOrganicBeachRadius(theta: number): number {
  const grassR = getOrganicGrassRadius(theta);
  const coveBonus =
    2.45 * Math.exp(-Math.pow(angleDiff(theta, 1.95) / 0.42, 2)) + // SW crescent beach
    2.2 * Math.exp(-Math.pow(angleDiff(theta, -1.55) / 0.5, 2)) + // North golden beach
    1.95 * Math.exp(-Math.pow(angleDiff(theta, 0.05) / 0.36, 2)) + // East sandy cove
    1.4 * Math.exp(-Math.pow(angleDiff(theta, 1.52) / 0.28, 2)); // South pier beach

  const wave = 0.65 * Math.sin(theta * 4 - 0.7) + 0.45 * Math.cos(theta * 6 + 0.9);
  return grassR + 2.35 + coveBonus + wave;
}

/** Turquoise translucent shallow water shelf outer radius. */
function getShallowOuterRadius(theta: number): number {
  const beachR = getOrganicBeachRadius(theta);
  const shelfWave = 1.6 * Math.sin(theta * 3 + 0.4) + 1.1 * Math.cos(theta * 5 - 1.1);
  return beachR + 6.4 + shelfWave;
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Generates a high-resolution procedural grass texture for the flat 20×20 buildable plateau.
 * Gives each tile subtle natural tonal variation + painterly meadow mottling so the ground
 * feels lush and organic without showing harsh grid lines when no tool is selected.
 */
function createProceduralMeadowTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich sunlit meadow base
    ctx.fillStyle = '#579c4e';
    ctx.fillRect(0, 0, size, size);

    const tilePx = size / GRID_SIZE;
    const palette = [
      [88, 158, 79],
      [80, 148, 73],
      [96, 166, 84],
      [75, 142, 69],
      [92, 161, 80],
      [84, 152, 76],
    ];

    // Subtle per-tile organic tone variation (softened by neighboring checkerboard warmth)
    for (let gz = 0; gz < GRID_SIZE; gz++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const h = hash2(gx * 1.7 + 3.1, gz * 2.3 + 7.4);
        const checker = (gx + gz) % 2 === 0 ? 4 : -4;
        const base = palette[Math.floor(h * palette.length) % palette.length];
        const r = Math.min(255, Math.max(0, base[0] + checker + Math.round((h - 0.5) * 10)));
        const g = Math.min(255, Math.max(0, base[1] + checker + Math.round((h - 0.5) * 12)));
        const b = Math.min(255, Math.max(0, base[2] + Math.round((h - 0.5) * 8)));

        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(gx * tilePx, gz * tilePx, tilePx + 0.6, tilePx + 0.6);

        // Very soft sunlit inner glow on each tile to keep a subtle handcrafted diorama feel
        const grad = ctx.createRadialGradient(
          (gx + 0.45) * tilePx,
          (gz + 0.45) * tilePx,
          tilePx * 0.08,
          (gx + 0.5) * tilePx,
          (gz + 0.5) * tilePx,
          tilePx * 0.78
        );
        grad.addColorStop(0, 'rgba(218, 245, 165, 0.08)');
        grad.addColorStop(1, 'rgba(22, 66, 36, 0.07)');
        ctx.fillStyle = grad;
        ctx.fillRect(gx * tilePx, gz * tilePx, tilePx, tilePx);
      }
    }

    // Large soft organic meadow blotches (sunlit warm patches + cool shaded hollows)
    for (let i = 0; i < 42; i++) {
      const cx = hash2(i * 3.1, 1.7) * size;
      const cy = hash2(4.2, i * 2.9) * size;
      const rad = 55 + hash2(i, i * 1.3) * 110;
      const warm = i % 2 === 0;
      const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, rad);
      g.addColorStop(0, warm ? 'rgba(190, 228, 118, 0.13)' : 'rgba(34, 96, 54, 0.12)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine grass stipple & tiny wildflower flecks
    for (let i = 0; i < 2400; i++) {
      const px = hash2(i * 0.73, 19.1) * size;
      const py = hash2(11.3, i * 0.91) * size;
      const kind = i % 11;
      if (kind === 0) {
        ctx.fillStyle = 'rgba(254, 249, 195, 0.24)';
        ctx.fillRect(px, py, 2.2, 2.2);
      } else if (kind < 6) {
        ctx.fillStyle = 'rgba(150, 212, 108, 0.18)';
        ctx.fillRect(px, py, 2.5, 1.4);
      } else {
        ctx.fillStyle = 'rgba(28, 82, 46, 0.16)';
        ctx.fillRect(px, py, 2.2, 1.4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAniso, 8);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Builds a faceted non-indexed radial ribbon/ring BufferGeometry with per-vertex colors.
 * Inner ring -> outer ring around 0..2PI with optional intermediate ring for sculpted low-poly cliffs/beaches.
 */
function buildSculptedRingGeometry(
  segments: number,
  rings: Array<{
    radiusFn: (theta: number, idx: number) => number;
    yFn: (theta: number, idx: number) => number;
    colorFn: (theta: number, idx: number) => THREE.Color;
  }>
): THREE.BufferGeometry {
  const ringCount = rings.length;
  const positions: number[] = [];
  const colors: number[] = [];

  // Pre-sample ring points so adjacent segments share exact seams
  const sampled: Array<Array<{ x: number; y: number; z: number; c: THREE.Color }>> = [];
  for (let r = 0; r < ringCount; r++) {
    const pts: Array<{ x: number; y: number; z: number; c: THREE.Color }> = [];
    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const rad = rings[r].radiusFn(theta, i);
      const y = rings[r].yFn(theta, i);
      const c = rings[r].colorFn(theta, i);
      pts.push({
        x: Math.cos(theta) * rad,
        y,
        z: Math.sin(theta) * rad,
        c,
      });
    }
    sampled.push(pts);
  }

  const pushTri = (
    a: { x: number; y: number; z: number; c: THREE.Color },
    b: { x: number; y: number; z: number; c: THREE.Color },
    d: { x: number; y: number; z: number; c: THREE.Color }
  ) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
    colors.push(a.c.r, a.c.g, a.c.b, b.c.r, b.c.g, b.c.b, d.c.r, d.c.g, d.c.b);
  };

  for (let r = 0; r < ringCount - 1; r++) {
    const inner = sampled[r];
    const outer = sampled[r + 1];
    for (let i = 0; i < segments; i++) {
      const next = (i + 1) % segments;
      const p00 = inner[i];
      const p01 = inner[next];
      const p10 = outer[i];
      const p11 = outer[next];

      // Alternate diagonal split per segment for natural low-poly triangulated facets
      // Winding order ensures upward-facing (+Y) outward normals!
      if ((i + r) % 2 === 0) {
        pushTri(p00, p01, p11);
        pushTri(p00, p11, p10);
      } else {
        pushTri(p00, p01, p10);
        pushTri(p01, p11, p10);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic closed foam ribbon hugging the beach contour.
 */
function buildOrganicFoamRibbon(segments: number, innerOffset: number, outerOffset: number): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < segments; i++) {
    const t0 = (i / segments) * Math.PI * 2;
    const t1 = ((i + 1) / segments) * Math.PI * 2;
    const r0In = getOrganicBeachRadius(t0) + innerOffset;
    const r0Out = getOrganicBeachRadius(t0) + outerOffset;
    const r1In = getOrganicBeachRadius(t1) + innerOffset;
    const r1Out = getOrganicBeachRadius(t1) + outerOffset;

    const a = [Math.cos(t0) * r0In, 0, Math.sin(t0) * r0In];
    const b = [Math.cos(t1) * r1In, 0, Math.sin(t1) * r1In];
    const c = [Math.cos(t1) * r1Out, 0, Math.sin(t1) * r1Out];
    const d = [Math.cos(t0) * r0Out, 0, Math.sin(t0) * r0Out];

    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    positions.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the entire organic low-poly island, sculpted multi-tier cliffs, curved beaches,
 * turquoise shallow waters, animated shoreline foam, perimeter coastal nature, and horizon islets.
 */
export function buildOrganicIslandTerrain(maxAniso: number): BuiltIslandTerrain {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const animatedParts: AnimatedPartRef[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // -------------------------------------------------------------------------
  // 1. DEEP OCEAN PLANE (seamlessly fades into FogExp2 horizon)
  // -------------------------------------------------------------------------
  const oceanGeo = regGeo(new THREE.PlaneGeometry(420, 420));
  const oceanMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#176da8',
      roughness: 0.22,
      metalness: 0.16,
    })
  );
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -1.38;
  ocean.receiveShadow = true;
  group.add(ocean);

  // -------------------------------------------------------------------------
  // 2. TRANSLUCENT TURQUOISE SHALLOW WATER APRON (hugging organic shoreline)
  // -------------------------------------------------------------------------
  const SEGMENTS = 76;
  const colShallowInner = new THREE.Color('#38dfd0');
  const colShallowMid = new THREE.Color('#1fb8cc');
  const colShallowOuter = new THREE.Color('#167db3');

  const shallowGeo = regGeo(
    buildSculptedRingGeometry(SEGMENTS, [
      {
        radiusFn: (th) => getOrganicBeachRadius(th) - 1.6,
        yFn: () => -1.27,
        colorFn: () => colShallowInner,
      },
      {
        radiusFn: (th) => getOrganicBeachRadius(th) + 2.8,
        yFn: () => -1.285,
        colorFn: () => colShallowMid,
      },
      {
        radiusFn: (th) => getShallowOuterRadius(th),
        yFn: () => -1.355,
        colorFn: () => colShallowOuter,
      },
    ])
  );
  const shallowMat = regMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    })
  );
  const shallowMesh = new THREE.Mesh(shallowGeo, shallowMat);
  shallowMesh.renderOrder = 1;
  group.add(shallowMesh);

  // -------------------------------------------------------------------------
  // 3. ANIMATED ORGANIC SHORELINE FOAM RIBBONS (3 pulsing wave layers)
  // -------------------------------------------------------------------------
  const foamRibbons: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  const foamGeo = regGeo(buildOrganicFoamRibbon(SEGMENTS, -0.55, 0.35));
  for (let i = 0; i < 3; i++) {
    const fMat = regMat(
      new THREE.MeshBasicMaterial({
        color: '#ecfeff',
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const fMesh = new THREE.Mesh(foamGeo, fMat);
    fMesh.position.y = -1.245 + i * 0.004;
    fMesh.renderOrder = 2;
    group.add(fMesh);
    foamRibbons.push({ mesh: fMesh, mat: fMat, phase: i / 3 });
  }

  // -------------------------------------------------------------------------
  // 4. FLAT 20×20 BUILDABLE GRASS DECK (procedural tile-varied meadow)
  // -------------------------------------------------------------------------
  const meadowTex = createProceduralMeadowTexture(maxAniso);
  textures.push(meadowTex);

  const deckGeo = regGeo(new THREE.PlaneGeometry(GRID_HALF_EXTENT * 2, GRID_HALF_EXTENT * 2));
  const deckMat = regMat(
    new THREE.MeshStandardMaterial({
      map: meadowTex,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.rotation.x = -Math.PI / 2;
  deckMesh.position.y = 0.0;
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // -------------------------------------------------------------------------
  // 5. ORGANIC GRASS SKIRT, PENINSULAS, MULTI-TIER LOW-POLY CLIFFS & BEACHES
  // -------------------------------------------------------------------------
  const cGrassInner = new THREE.Color('#569b4e');
  const cGrassSun = new THREE.Color('#69ac56');
  const cGrassRim = new THREE.Color('#478747');
  const cCliffTop = new THREE.Color('#8e7f6d');
  const cCliffMid = new THREE.Color('#776c61');
  const cCliffBase = new THREE.Color('#645e58');
  const cSandDry = new THREE.Color('#efe0b4');
  const cSandWet = new THREE.Color('#d2b983');
  const cSandSub = new THREE.Color('#a89b72');

  const islandCoastGeo = regGeo(
    buildSculptedRingGeometry(SEGMENTS, [
      // Ring 0: Seamlessly overlaps outer edge of flat 20x20 square deck
      {
        radiusFn: (th) => squareBoundaryRadius(th, GRID_HALF_EXTENT - 0.15),
        yFn: () => -0.008,
        colorFn: () => cGrassInner,
      },
      // Ring 1: Rolling green meadow collar & gentle peninsula rises
      {
        radiusFn: (th) => {
          const sq = squareBoundaryRadius(th, GRID_HALF_EXTENT + 0.25);
          const rim = getOrganicGrassRadius(th);
          return sq + (rim - sq) * 0.56;
        },
        yFn: (th, idx) => {
          const penLift = Math.max(0, getOrganicGrassRadius(th) - squareBoundaryRadius(th, GRID_HALF_EXTENT) - 3.0) * 0.08;
          return -0.04 + penLift + (hash2(idx, 2.1) - 0.5) * 0.08;
        },
        colorFn: (th, idx) => (hash2(idx, 3.3) > 0.45 ? cGrassSun : cGrassInner),
      },
      // Ring 2: Organic grass cliff lip
      {
        radiusFn: (th) => getOrganicGrassRadius(th),
        yFn: (_th, idx) => -0.18 + (hash2(idx, 5.7) - 0.5) * 0.12,
        colorFn: () => cGrassRim,
      },
      // Ring 3: Upper low-poly cliff face (jagged faceted drop)
      {
        radiusFn: (th, idx) => getOrganicGrassRadius(th) + 0.55 + hash2(idx, 9.2) * 0.55,
        yFn: (_th, idx) => -0.58 + (hash2(idx, 11.4) - 0.5) * 0.16,
        colorFn: (_th, idx) => (idx % 3 === 0 ? cCliffMid : cCliffTop),
      },
      // Ring 4: Lower stepped rocky ledge meeting the sand
      {
        radiusFn: (th, idx) => getOrganicGrassRadius(th) + 1.2 + hash2(idx, 13.7) * 0.75,
        yFn: (_th, idx) => -0.94 + (hash2(idx, 17.3) - 0.5) * 0.1,
        colorFn: () => cCliffBase,
      },
      // Ring 5: Upper warm dry sandy beach
      {
        radiusFn: (th) => {
          const gR = getOrganicGrassRadius(th) + 1.5;
          const bR = getOrganicBeachRadius(th);
          return gR + (bR - gR) * 0.45;
        },
        yFn: () => -1.04,
        colorFn: () => cSandDry,
      },
      // Ring 6: Wet shoreline sand right at water surface
      {
        radiusFn: (th) => getOrganicBeachRadius(th),
        yFn: () => -1.27,
        colorFn: () => cSandWet,
      },
      // Ring 7: Gently submerged sandy seabed
      {
        radiusFn: (th) => getOrganicBeachRadius(th) + 2.8,
        yFn: () => -1.62,
        colorFn: () => cSandSub,
      },
    ])
  );

  const islandCoastMat = regMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.93,
      metalness: 0.02,
      flatShading: true,
    })
  );
  const islandCoastMesh = new THREE.Mesh(islandCoastGeo, islandCoastMat);
  islandCoastMesh.receiveShadow = true;
  islandCoastMesh.castShadow = true;
  group.add(islandCoastMesh);

  // -------------------------------------------------------------------------
  // 6. NATURAL COASTAL ROCK CLUSTERS & PERIMETER GROVES ON PENINSULAS
  // -------------------------------------------------------------------------
  const rockGeo = regGeo(new THREE.DodecahedronGeometry(1.0, 0));
  const rockLightMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#7d7870', roughness: 0.94, flatShading: true })
  );
  const rockDarkMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#615e58', roughness: 0.96, flatShading: true })
  );
  const barkMat = regMat(new THREE.MeshStandardMaterial({ color: '#6e472b', roughness: 0.95 }));
  const pineDarkMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#1b6b3e', roughness: 0.88, flatShading: true })
  );
  const pineMidMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#2b8248', roughness: 0.86, flatShading: true })
  );
  const oakSunMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#45a852', roughness: 0.84, flatShading: true })
  );

  const trunkGeo = regGeo(new THREE.CylinderGeometry(0.11, 0.16, 0.65, 6));
  const pineConeGeo = regGeo(new THREE.ConeGeometry(0.55, 1.15, 7));
  const bushGeo = regGeo(new THREE.DodecahedronGeometry(0.45, 0));

  // Cluster rocks organically around headlands & coves (skipping south harbor pier opening)
  const rockClusterAngles = [
    -2.65, -2.28, -1.88, -1.15, -0.68, -0.25, 0.36, 0.82, 1.18, 2.08, 2.58, 2.95,
  ];
  rockClusterAngles.forEach((ang, idx) => {
    const baseR = getOrganicGrassRadius(ang) + 0.95 + hash2(idx, 21.3) * 1.1;
    const cx = Math.cos(ang) * baseR;
    const cz = Math.sin(ang) * baseR;
    const count = 2 + (idx % 3);

    for (let k = 0; k < count; k++) {
      const h1 = hash2(idx * 5 + k, 31.7);
      const h2 = hash2(k * 7 + idx, 41.9);
      const ox = (h1 - 0.5) * 2.4;
      const oz = (h2 - 0.5) * 2.4;
      const sc = (0.75 + h1 * 1.15) * (k === 0 ? 1.15 : 0.72);
      const m = new THREE.Mesh(rockGeo, k % 2 === 0 ? rockLightMat : rockDarkMat);
      m.position.set(cx + ox, -0.92 + sc * 0.22, cz + oz);
      m.scale.set(sc * 1.35, sc * 0.62, sc * 1.1);
      m.rotation.set(h2 * 0.4, h1 * Math.PI * 2, (h1 - 0.5) * 0.35);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }
  });

  // Add charming low-poly coastal trees & shrubs on the 4 outer green peninsulas (outside buildable grid)
  const peninsulaSpots: Array<{ angle: number; count: number }> = [
    { angle: -2.38, count: 5 }, // NW headland
    { angle: -0.62, count: 4 }, // NE cape
    { angle: 2.52, count: 5 }, // WSW peninsula
    { angle: 0.52, count: 4 }, // ESE point
  ];
  peninsulaSpots.forEach(({ angle, count }, pIdx) => {
    for (let k = 0; k < count; k++) {
      const a = angle + (k - (count - 1) / 2) * 0.075 + (hash2(pIdx, k) - 0.5) * 0.04;
      const sqR = squareBoundaryRadius(a, GRID_HALF_EXTENT + 0.85);
      const maxR = getOrganicGrassRadius(a) - 0.9;
      if (maxR <= sqR + 0.3) continue;
      const r = sqR + (maxR - sqR) * (0.28 + hash2(k * 3, pIdx * 5) * 0.62);
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      const sc = 0.72 + hash2(pIdx * 11 + k, 7.2) * 0.55;

      const tg = new THREE.Group();
      tg.position.set(tx, -0.05, tz);
      tg.rotation.y = hash2(k, pIdx) * Math.PI * 2;

      const trunk = new THREE.Mesh(trunkGeo, barkMat);
      trunk.position.y = 0.28 * sc;
      trunk.scale.setScalar(sc);
      trunk.castShadow = true;
      tg.add(trunk);

      const crownPivot = new THREE.Group();
      crownPivot.position.y = 0.48 * sc;
      if ((pIdx + k) % 3 === 0) {
        // Rounded low-poly tree
        const c1 = new THREE.Mesh(bushGeo, oakSunMat);
        c1.position.set(0, 0.34 * sc, 0);
        c1.scale.set(1.25 * sc, 1.05 * sc, 1.2 * sc);
        c1.castShadow = true;
        crownPivot.add(c1);
        const c2 = new THREE.Mesh(bushGeo, pineMidMat);
        c2.position.set(0.24 * sc, 0.22 * sc, -0.14 * sc);
        c2.scale.set(0.85 * sc, 0.8 * sc, 0.85 * sc);
        c2.castShadow = true;
        crownPivot.add(c2);
      } else {
        // Layered coastal pine
        const l1 = new THREE.Mesh(pineConeGeo, pineDarkMat);
        l1.position.y = 0.35 * sc;
        l1.scale.set(sc * 1.05, sc * 0.95, sc * 1.05);
        l1.castShadow = true;
        crownPivot.add(l1);
        const l2 = new THREE.Mesh(pineConeGeo, pineMidMat);
        l2.position.y = 0.78 * sc;
        l2.scale.set(sc * 0.74, sc * 0.78, sc * 0.74);
        l2.castShadow = true;
        crownPivot.add(l2);
      }
      tg.add(crownPivot);
      animatedParts.push({ object: crownPivot, kind: 'foliage', phase: tx * 0.6 + tz * 0.5 });
      group.add(tg);
    }
  });

  // -------------------------------------------------------------------------
  // 7. 5 SCULPTED ORGANIC HORIZON ISLETS (with turquoise shallow water rings!)
  // -------------------------------------------------------------------------
  const isletSandMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#ead8a8', roughness: 0.92, flatShading: true })
  );
  const isletGrassMat = regMat(
    new THREE.MeshStandardMaterial({ color: '#4d924d', roughness: 0.9, flatShading: true })
  );
  const isletShallowGeo = regGeo(new THREE.RingGeometry(4.5, 11.2, 18));
  isletShallowGeo.rotateX(-Math.PI / 2);
  const isletShallowMat = regMat(
    new THREE.MeshStandardMaterial({
      color: '#28cbd0',
      roughness: 0.2,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  const isletBaseGeo = regGeo(new THREE.CylinderGeometry(5.6, 8.6, 1.05, 11));
  const isletHillGeo = regGeo(new THREE.ConeGeometry(4.9, 3.4, 8));

  const islets: Array<[number, number, number, number]> = [
    [-60, -48, 1.38, 0.3],
    [64, -42, 1.18, 1.4],
    [-66, 36, 1.05, 2.6],
    [60, 50, 1.28, 3.9],
    [8, -70, 1.48, 5.1],
  ];

  for (const [ix, iz, sc, rot] of islets) {
    const ig = new THREE.Group();
    ig.position.set(ix, -1.08, iz);
    ig.rotation.y = rot;
    ig.scale.set(sc * 1.12, sc, sc * 0.92);

    // Turquoise shallow water ring around each islet
    const halo = new THREE.Mesh(isletShallowGeo, isletShallowMat);
    halo.position.y = -0.22;
    ig.add(halo);

    // Organic sandy base + off-center secondary sandbar
    const base = new THREE.Mesh(isletBaseGeo, isletSandMat);
    base.position.y = 0.08;
    base.receiveShadow = true;
    ig.add(base);

    const sandbar = new THREE.Mesh(isletBaseGeo, isletSandMat);
    sandbar.position.set(3.4, -0.08, 1.6);
    sandbar.scale.set(0.55, 0.72, 0.62);
    ig.add(sandbar);

    // Main faceted hill + secondary green knoll
    const hill = new THREE.Mesh(isletHillGeo, isletGrassMat);
    hill.position.set(-0.6, 1.65, -0.2);
    hill.castShadow = true;
    hill.receiveShadow = true;
    ig.add(hill);

    const knoll = new THREE.Mesh(isletHillGeo, oakSunMat);
    knoll.position.set(2.4, 1.15, 1.1);
    knoll.scale.set(0.62, 0.62, 0.62);
    ig.add(knoll);

    // Coastal boulders on islet shore
    const rk = new THREE.Mesh(rockGeo, rockDarkMat);
    rk.position.set(-4.6, 0.15, 2.2);
    rk.scale.set(1.5, 0.85, 1.2);
    ig.add(rk);

    // Mixed trees on islet
    for (let t = 0; t < 5; t++) {
      const ang = t * 1.28 + ix * 0.1;
      const tr = new THREE.Mesh(t % 2 === 0 ? pineConeGeo : bushGeo, t % 2 === 0 ? pineDarkMat : oakSunMat);
      const rad = 1.6 + (t % 2) * 1.05;
      tr.position.set(Math.cos(ang) * rad, 1.5 + (t % 2) * 0.35, Math.sin(ang) * rad);
      tr.scale.setScalar(t % 2 === 0 ? 1.35 : 1.1);
      ig.add(tr);
    }
    group.add(ig);
  }

  const shallowDay = new THREE.Color('#ffffff');
  const shallowNight = new THREE.Color('#2d5a7b');

  const update = (tSec: number, nightFactor: number) => {
    // Gentle shoreline foam pulsing outward along the exact organic contour
    for (const r of foamRibbons) {
      const p = (tSec * 0.24 + r.phase) % 1;
      const scale = 0.992 + p * 0.048;
      r.mesh.scale.set(scale, 1, scale);
      const alpha = Math.sin(p * Math.PI);
      r.mat.opacity = alpha * (0.34 - nightFactor * 0.16);
    }

    // Subtle turquoise tide shimmer & night tinting
    shallowMat.opacity = 0.64 + Math.sin(tSec * 1.1) * 0.04 - nightFactor * 0.16;
    shallowMat.color.copy(shallowDay).lerp(shallowNight, nightFactor * 0.72);
    isletShallowMat.opacity = 0.42 + Math.sin(tSec * 1.1 + 1.2) * 0.04 - nightFactor * 0.14;
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return {
    group,
    oceanMat,
    shallowMat,
    animatedParts,
    update,
    dispose,
  };
}
