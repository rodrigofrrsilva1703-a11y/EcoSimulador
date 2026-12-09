import * as THREE from 'three';
import { MegaprojectType } from '../../types/economy';

export interface ResourceRegistry {
  regGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  regMat: <T extends THREE.Material>(m: T) => T;
  solarTex: THREE.Texture;
}

export interface BuiltMegaprojectModel {
  group: THREE.Group;
  animatedPart?: THREE.Object3D;
  animationMode?: 'crane' | 'turbine' | 'ring';
}

/**
 * Low-poly construction site with concrete pad, scaffolding and rotating tower crane.
 * Bottom-center pivot sits flush on the lot platform (y = 0).
 */
export function createConstructionSiteModel(reg: ResourceRegistry): BuiltMegaprojectModel {
  const grp = new THREE.Group();

  const slabMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, metalness: 0.08 })
  );
  const scaffoldMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.5 })
  );
  const craneMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.42, metalness: 0.45 })
  );
  const weightMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.2 })
  );
  const coneMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.7, metalness: 0.05 })
  );

  // Foundation slab
  const slab = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.1, 0.16, 2.1)), slabMat);
  slab.position.y = 0.08;
  slab.receiveShadow = true;
  slab.castShadow = true;
  grp.add(slab);

  // Partial structure / scaffolding core
  const core = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(1.15, 0.75, 1.05)), scaffoldMat);
  core.position.set(-0.32, 0.52, 0.2);
  core.castShadow = true;
  grp.add(core);

  // Corner safety cones
  const coneGeo = reg.regGeo(new THREE.ConeGeometry(0.11, 0.26, 6));
  const coneCoords: Array<[number, number]> = [
    [-0.92, -0.92],
    [0.92, -0.92],
    [-0.92, 0.92],
    [0.92, 0.92],
  ];
  for (const [cx, cz] of coneCoords) {
    const c = new THREE.Mesh(coneGeo, coneMat);
    c.position.set(cx, 0.28, cz);
    grp.add(c);
  }

  // Tower crane mast
  const mast = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.22, 2.55, 0.22)), craneMat);
  mast.position.set(0.55, 1.38, -0.45);
  mast.castShadow = true;
  grp.add(mast);

  // Rotating jib assembly
  const jibPivot = new THREE.Group();
  jibPivot.position.set(0.55, 2.62, -0.45);

  const jibArm = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.15, 0.16, 0.16)), craneMat);
  jibArm.position.set(-0.48, 0, 0);
  jibArm.castShadow = true;

  const counterweight = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.42, 0.28, 0.28)), weightMat);
  counterweight.position.set(0.58, -0.02, 0);

  const cab = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.26, 0.26, 0.26)), scaffoldMat);
  cab.position.set(0, -0.2, 0.16);

  const cable = new THREE.Mesh(reg.regGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5)), weightMat);
  cable.position.set(-1.15, -0.52, 0);

  const hookLoad = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.32, 0.22, 0.22)), coneMat);
  hookLoad.position.set(-1.15, -1.02, 0);

  jibPivot.add(jibArm, counterweight, cab, cable, hookLoad);
  grp.add(jibPivot);

  return { group: grp, animatedPart: jibPivot, animationMode: 'crane' };
}

/**
 * Builds the unique 3D low-poly composite landmark for each of the 6 Megaprojects.
 */
export function createMegaprojectModel(
  type: MegaprojectType,
  reg: ResourceRegistry
): BuiltMegaprojectModel {
  const grp = new THREE.Group();

  const concreteMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88, metalness: 0.08 })
  );
  const whiteMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55, metalness: 0.12 })
  );
  const steelMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.72 })
  );

  if (type === 'solar_wind') {
    // 1. Usina Solar & Eólica
    const base = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.3, 0.14, 2.3)), concreteMat);
    base.position.y = 0.07;
    base.receiveShadow = true;
    grp.add(base);

    const panelMat = reg.regMat(
      new THREE.MeshStandardMaterial({
        map: reg.solarTex,
        roughness: 0.22,
        metalness: 0.75,
        emissive: 0x0369a1,
        emissiveIntensity: 0.25,
      })
    );
    const panelGeo = reg.regGeo(new THREE.BoxGeometry(0.76, 0.05, 0.56));
    const standGeo = reg.regGeo(new THREE.CylinderGeometry(0.04, 0.05, 0.28, 6));

    const panelCoords: Array<[number, number]> = [
      [-0.58, -0.45],
      [-0.58, 0.42],
      [0.35, 0.52],
      [-0.1, 0.95],
    ];
    for (const [px, pz] of panelCoords) {
      const st = new THREE.Mesh(standGeo, steelMat);
      st.position.set(px, 0.24, pz);
      const pn = new THREE.Mesh(panelGeo, panelMat);
      pn.position.set(px, 0.42, pz);
      pn.rotation.x = 0.42;
      pn.castShadow = true;
      grp.add(st, pn);
    }

    // Wind turbine tower
    const tower = new THREE.Mesh(reg.regGeo(new THREE.CylinderGeometry(0.09, 0.17, 2.7, 10)), whiteMat);
    tower.position.set(0.56, 1.45, -0.48);
    tower.castShadow = true;
    grp.add(tower);

    const nacelle = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.24, 0.22, 0.44)), whiteMat);
    nacelle.position.set(0.56, 2.8, -0.42);
    grp.add(nacelle);

    const rotor = new THREE.Group();
    rotor.position.set(0.56, 2.8, -0.18);
    const hub = new THREE.Mesh(reg.regGeo(new THREE.SphereGeometry(0.11, 8, 8)), steelMat);
    rotor.add(hub);
    const bladeGeo = reg.regGeo(new THREE.BoxGeometry(0.09, 1.05, 0.03));
    for (let b = 0; b < 3; b++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(bladeGeo, whiteMat);
      blade.position.y = 0.54;
      blade.castShadow = true;
      bladeWrap.add(blade);
      rotor.add(bladeWrap);
    }
    grp.add(rotor);

    return { group: grp, animatedPart: rotor, animationMode: 'turbine' };
  }

  if (type === 'tech_park') {
    // 2. Parque Tecnológico
    const glassMat = reg.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.42,
        roughness: 0.16,
        metalness: 0.82,
      })
    );
    const violetGlow = reg.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.72,
        roughness: 0.25,
        metalness: 0.65,
      })
    );

    const podium = new THREE.Mesh(reg.regGeo(new THREE.CylinderGeometry(1.15, 1.25, 0.26, 8)), concreteMat);
    podium.position.y = 0.13;
    podium.receiveShadow = true;
    grp.add(podium);

    const hubCore = new THREE.Mesh(reg.regGeo(new THREE.CylinderGeometry(0.68, 0.78, 2.25, 8)), glassMat);
    hubCore.position.y = 1.38;
    hubCore.castShadow = true;
    grp.add(hubCore);

    const wingGeo = reg.regGeo(new THREE.BoxGeometry(0.62, 1.15, 0.85));
    const wingL = new THREE.Mesh(wingGeo, whiteMat);
    wingL.position.set(-0.78, 0.82, 0.15);
    wingL.castShadow = true;
    const wingR = new THREE.Mesh(wingGeo, whiteMat);
    wingR.position.set(0.78, 0.82, -0.15);
    wingR.castShadow = true;
    grp.add(wingL, wingR);

    const spire = new THREE.Mesh(reg.regGeo(new THREE.CylinderGeometry(0.03, 0.08, 1.1, 6)), steelMat);
    spire.position.y = 3.0;
    grp.add(spire);

    const halo = new THREE.Mesh(reg.regGeo(new THREE.TorusGeometry(0.88, 0.06, 8, 24)), violetGlow);
    halo.position.y = 2.48;
    halo.rotation.x = Math.PI / 2.6;
    grp.add(halo);

    return { group: grp, animatedPart: halo, animationMode: 'ring' };
  }

  if (type === 'intl_port') {
    // 3. Porto Internacional
    const quay = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.35, 0.22, 2.35)), concreteMat);
    quay.position.y = 0.11;
    quay.receiveShadow = true;
    grp.add(quay);

    const craneBlue = reg.regMat(
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.42, metalness: 0.55 })
    );
    const hullMat = reg.regMat(
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 })
    );

    // Stacked containers
    const contGeo = reg.regGeo(new THREE.BoxGeometry(0.74, 0.28, 0.34));
    const palette = [0xef4444, 0x0ea5e9, 0xf59e0b, 0x10b981];
    const contPlacements: Array<[number, number, number, number]> = [
      [-0.62, 0.36, -0.62, 0],
      [-0.62, 0.36, -0.22, 1],
      [-0.62, 0.65, -0.42, 2],
      [-0.62, 0.36, 0.48, 3],
      [-0.62, 0.65, 0.48, 0],
    ];
    for (const [cx, cy, cz, ci] of contPlacements) {
      const m = reg.regMat(
        new THREE.MeshStandardMaterial({ color: palette[ci], roughness: 0.58, metalness: 0.25 })
      );
      const c = new THREE.Mesh(contGeo, m);
      c.position.set(cx, cy, cz);
      c.castShadow = true;
      grp.add(c);
    }

    // Port gantry crane
    const legGeo = reg.regGeo(new THREE.BoxGeometry(0.11, 1.75, 0.11));
    const legs: Array<[number, number]> = [
      [0.05, -0.58],
      [0.05, 0.58],
      [0.82, -0.58],
      [0.82, 0.58],
    ];
    for (const [lx, lz] of legs) {
      const leg = new THREE.Mesh(legGeo, craneBlue);
      leg.position.set(lx, 1.08, lz);
      leg.castShadow = true;
      grp.add(leg);
    }
    const bridge = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(1.75, 0.16, 1.32)), craneBlue);
    bridge.position.set(0.32, 1.98, 0);
    bridge.castShadow = true;
    grp.add(bridge);

    // Docked cargo vessel
    const hull = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.58, 0.34, 1.65)), hullMat);
    hull.position.set(0.68, 0.38, 0.05);
    hull.castShadow = true;
    const cabin = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.42, 0.38, 0.34)), whiteMat);
    cabin.position.set(0.68, 0.72, -0.5);
    grp.add(hull, cabin);

    return { group: grp };
  }

  if (type === 'hospital_complex') {
    // 4. Complexo Hospitalar
    const glassAtriumMat = reg.regMat(
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc,
        emissive: 0x0284c7,
        emissiveIntensity: 0.25,
        roughness: 0.2,
        metalness: 0.7,
      })
    );
    const crossMat = reg.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xe11d48,
        emissiveIntensity: 0.65,
        roughness: 0.32,
      })
    );

    const podium = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.25, 0.45, 2.0)), whiteMat);
    podium.position.y = 0.225;
    podium.castShadow = true;
    podium.receiveShadow = true;
    grp.add(podium);

    const towerMain = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(1.15, 1.85, 1.15)), whiteMat);
    towerMain.position.set(-0.35, 1.35, -0.15);
    towerMain.castShadow = true;
    grp.add(towerMain);

    const wing = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.82, 1.2, 1.45)), whiteMat);
    wing.position.set(0.62, 1.02, 0.1);
    wing.castShadow = true;
    grp.add(wing);

    const atrium = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.42, 1.15, 0.75)), glassAtriumMat);
    atrium.position.set(0.16, 0.98, 0.45);
    grp.add(atrium);

    // Rooftop helipad & illuminated cross
    const heliPad = new THREE.Mesh(reg.regGeo(new THREE.CylinderGeometry(0.36, 0.38, 0.08, 12)), concreteMat);
    heliPad.position.set(0.62, 1.66, 0.1);
    grp.add(heliPad);

    const crossH = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.68, 0.12, 0.22)), crossMat);
    crossH.position.set(-0.35, 2.34, -0.15);
    const crossV = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.22, 0.12, 0.68)), crossMat);
    crossV.position.set(-0.35, 2.34, -0.15);
    grp.add(crossH, crossV);

    return { group: grp };
  }

  if (type === 'public_university') {
    // 5. Universidade Pública / Centro Técnico
    const sandstoneMat = reg.regMat(
      new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.78, metalness: 0.06 })
    );
    const domeMat = reg.regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.6,
      })
    );
    const lawnMat = reg.regMat(
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9, metalness: 0.02 })
    );

    const courtyard = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.3, 0.16, 2.3)), concreteMat);
    courtyard.position.y = 0.08;
    courtyard.receiveShadow = true;
    grp.add(courtyard);

    const lawn = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(1.1, 0.05, 0.95)), lawnMat);
    lawn.position.set(0, 0.18, 0.48);
    grp.add(lawn);

    // U-shaped campus halls
    const backHall = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.05, 0.98, 0.72)), sandstoneMat);
    backHall.position.set(0, 0.65, -0.62);
    backHall.castShadow = true;
    grp.add(backHall);

    const wingGeo = reg.regGeo(new THREE.BoxGeometry(0.55, 0.85, 1.15));
    const leftWing = new THREE.Mesh(wingGeo, sandstoneMat);
    leftWing.position.set(-0.75, 0.58, 0.25);
    leftWing.castShadow = true;
    const rightWing = new THREE.Mesh(wingGeo, sandstoneMat);
    rightWing.position.set(0.75, 0.58, 0.25);
    rightWing.castShadow = true;
    grp.add(leftWing, rightWing);

    // Central library dome
    const drum = new THREE.Mesh(reg.regGeo(new THREE.CylinderGeometry(0.48, 0.52, 0.58, 12)), whiteMat);
    drum.position.set(0, 1.42, -0.62);
    drum.castShadow = true;
    const dome = new THREE.Mesh(
      reg.regGeo(new THREE.SphereGeometry(0.49, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
      domeMat
    );
    dome.position.set(0, 1.7, -0.62);
    dome.castShadow = true;
    grp.add(drum, dome);

    return { group: grp };
  }

  // 6. Polo Logístico Ferroviário (`rail_logistics`)
  const ballast = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(2.35, 0.14, 2.35)), concreteMat);
  ballast.position.y = 0.07;
  ballast.receiveShadow = true;
  grp.add(ballast);

  const terminalMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.48, metalness: 0.35 })
  );
  const locoMat = reg.regMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.38, metalness: 0.5 })
  );

  // Twin steel rail tracks
  const railGeo = reg.regGeo(new THREE.BoxGeometry(2.25, 0.05, 0.06));
  for (const rz of [-0.62, -0.34, 0.42, 0.7]) {
    const rail = new THREE.Mesh(railGeo, steelMat);
    rail.position.set(0, 0.16, rz);
    grp.add(rail);
  }

  // Freight terminal hall
  const shed = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(1.75, 0.92, 0.92)), whiteMat);
  shed.position.set(0, 0.6, -0.48);
  shed.castShadow = true;
  const shedRoof = new THREE.Mesh(
    reg.regGeo(new THREE.CylinderGeometry(0.48, 0.48, 1.8, 10, 1, false, 0, Math.PI)),
    terminalMat
  );
  shedRoof.rotation.z = Math.PI / 2;
  shedRoof.rotation.x = Math.PI / 2;
  shedRoof.position.set(0, 1.04, -0.48);
  shedRoof.castShadow = true;
  grp.add(shed, shedRoof);

  // Low-poly freight train on southern track
  const loco = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.62, 0.38, 0.32)), locoMat);
  loco.position.set(0.62, 0.38, 0.56);
  loco.castShadow = true;
  const wagon1 = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.55, 0.32, 0.3)), terminalMat);
  wagon1.position.set(-0.04, 0.35, 0.56);
  wagon1.castShadow = true;
  const wagon2 = new THREE.Mesh(reg.regGeo(new THREE.BoxGeometry(0.55, 0.32, 0.3)), steelMat);
  wagon2.position.set(-0.68, 0.35, 0.56);
  wagon2.castShadow = true;
  grp.add(loco, wagon1, wagon2);

  return { group: grp };
}
