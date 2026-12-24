import * as THREE from 'three';
import { AntCaste, EnemyType, ResourceType } from './types';

export interface ArticulatedLegs {
  leftLegs: THREE.Object3D[];
  rightLegs: THREE.Object3D[];
  mandibles: THREE.Object3D[];
  wings?: THREE.Object3D[];
  bodyGroup: THREE.Group;
  carryAnchor?: THREE.Group;
  flashMaterials: THREE.MeshStandardMaterial[];
}

export interface AntModel extends ArticulatedLegs {
  root: THREE.Group;
  carryLeaf: THREE.Mesh;
  carryWood: THREE.Mesh;
  carryAmber: THREE.Mesh;
}

export interface EnemyModel extends ArticulatedLegs {
  root: THREE.Group;
}

const _shared = {
  shadowDiscGeo: new THREE.CircleGeometry(0.46, 16),
  antSegGeo: new THREE.SphereGeometry(0.16, 12, 10),
  eyeGeo: new THREE.SphereGeometry(0.038, 8, 6),
  legGeo: new THREE.CylinderGeometry(0.016, 0.011, 0.34, 6),
  antennaGeo: new THREE.CylinderGeometry(0.008, 0.012, 0.24, 5),
  mandibleGeo: new THREE.ConeGeometry(0.042, 0.2, 6),
  carryLeafGeo: new THREE.SphereGeometry(0.13, 8, 6),
  carryWoodGeo: new THREE.CylinderGeometry(0.04, 0.048, 0.3, 6),
  carryAmberGeo: new THREE.OctahedronGeometry(0.1, 0),
};

_shared.carryLeafGeo.scale(1.4, 0.3, 0.9);
_shared.carryWoodGeo.rotateZ(Math.PI / 2);

function addShadowDisc(parent: THREE.Group, shadowTex: THREE.Texture, scale = 1): void {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(_shared.shadowDiscGeo, mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.025;
  disc.scale.setScalar(scale);
  parent.add(disc);
}

export function buildAntModel(
  caste: AntCaste | 'queen',
  shadowTex: THREE.Texture,
): AntModel {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isQueen = caste === 'queen';
  const isSoldier = caste === 'soldier';
  const isSpitter = caste === 'spitter';

  const baseScale = isQueen ? 1.85 : isSoldier ? 1.28 : isSpitter ? 1.05 : 1.0;
  bodyGroup.scale.setScalar(baseScale);
  bodyGroup.position.y = 0.24 * baseScale;

  addShadowDisc(root, shadowTex, baseScale * 1.15);

  const chitinColor = isQueen
    ? 0x4b1d12
    : isSoldier
      ? 0x6b2016
      : isSpitter
        ? 0x2f3b1e
        : 0x522916;
  const abdomenColor = isQueen
    ? 0x7c3614
    : isSoldier
      ? 0x3b120e
      : isSpitter
        ? 0x72c43a
        : 0x3a1c0f;

  // Glossy chitin vs matte legs/eyes (>= 0.25 roughness contrast)
  const chitinMat = new THREE.MeshStandardMaterial({
    color: chitinColor,
    roughness: 0.24,
    metalness: 0.22,
  });
  const abdomenMat = new THREE.MeshStandardMaterial({
    color: abdomenColor,
    roughness: isSpitter ? 0.16 : 0.22,
    metalness: isSpitter ? 0.1 : 0.28,
    emissive: isSpitter ? 0x2a5a10 : isQueen ? 0x281004 : 0x000000,
    emissiveIntensity: isSpitter ? 0.55 : isQueen ? 0.2 : 0,
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x2d180e,
    roughness: 0.62,
    metalness: 0.08,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0b0b0c,
    roughness: 0.08,
    metalness: 0.65,
  });
  const mandibleMat = new THREE.MeshStandardMaterial({
    color: isSoldier ? 0xd9a86c : 0x8d5b34,
    roughness: 0.34,
    metalness: 0.32,
  });

  // 1. Thorax (primary)
  const thorax = new THREE.Mesh(_shared.antSegGeo, chitinMat);
  thorax.scale.set(0.85, 0.72, 1.35);
  thorax.castShadow = true;
  bodyGroup.add(thorax);

  // 2. Petiole waist node
  const petiole = new THREE.Mesh(_shared.antSegGeo, legMat);
  petiole.scale.set(0.38, 0.42, 0.48);
  petiole.position.set(0, 0.02, -0.22);
  bodyGroup.add(petiole);

  // 3. Gaster / Abdomen (glossy accent)
  const abdomen = new THREE.Mesh(_shared.antSegGeo, abdomenMat);
  abdomen.scale.set(isQueen ? 1.55 : isSpitter ? 1.35 : 1.15, isQueen ? 1.3 : 1.0, isQueen ? 2.1 : 1.65);
  abdomen.position.set(0, 0.06, isQueen ? -0.56 : -0.48);
  abdomen.castShadow = true;
  bodyGroup.add(abdomen);

  // Royal golden band accent for Queen
  if (isQueen) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.024, 6, 16),
      new THREE.MeshStandardMaterial({ color: 0xe8b64c, roughness: 0.28, metalness: 0.75 }),
    );
    band.position.set(0, 0.06, -0.54);
    bodyGroup.add(band);
  }

  // 4. Head
  const head = new THREE.Mesh(_shared.antSegGeo, chitinMat);
  head.scale.set(isSoldier ? 1.28 : 0.92, isSoldier ? 0.96 : 0.82, isSoldier ? 1.08 : 0.95);
  head.position.set(0, 0.04, 0.28);
  head.castShadow = true;
  bodyGroup.add(head);

  // 5. Eyes
  const eyeL = new THREE.Mesh(_shared.eyeGeo, eyeMat);
  eyeL.position.set(-0.11 * (isSoldier ? 1.25 : 1), 0.08, 0.34);
  const eyeR = eyeL.clone();
  eyeR.position.x = -eyeL.position.x;
  bodyGroup.add(eyeL, eyeR);

  // 6. Antennae
  const antL = new THREE.Mesh(_shared.antennaGeo, legMat);
  antL.position.set(-0.07, 0.14, 0.44);
  antL.rotation.set(0.95, 0, 0.38);
  const antR = antL.clone();
  antR.position.x = 0.07;
  antR.rotation.z = -0.38;
  bodyGroup.add(antL, antR);

  // 7. Mandibles
  const mandibles: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (isSoldier ? 0.09 : 0.055), 0.01, 0.39);
    const blade = new THREE.Mesh(_shared.mandibleGeo, mandibleMat);
    blade.rotation.x = Math.PI / 2;
    blade.rotation.z = side * 0.28;
    blade.position.set(side * 0.02, 0, 0.09);
    blade.scale.set(isSoldier ? 1.5 : 0.9, isSoldier ? 1.75 : 1.0, isSoldier ? 1.25 : 0.9);
    pivot.add(blade);
    bodyGroup.add(pivot);
    mandibles.push(pivot);
  }

  // 8. 6 articulated legs (tripod gait)
  const leftLegs: THREE.Object3D[] = [];
  const rightLegs: THREE.Object3D[] = [];
  const zOffsets = [0.14, 0.0, -0.14];
  const splayAngles = [0.42, 0.0, -0.45];

  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, -0.02, zOffsets[i]);
      hip.rotation.y = side * splayAngles[i];

      const femur = new THREE.Mesh(_shared.legGeo, legMat);
      femur.position.set(side * 0.13, -0.05, 0);
      femur.rotation.z = side * 1.15;
      hip.add(femur);

      const tibia = new THREE.Mesh(_shared.legGeo, legMat);
      tibia.position.set(side * 0.25, -0.17, 0);
      tibia.rotation.z = side * 0.25;
      tibia.scale.set(0.85, 0.9, 0.85);
      hip.add(tibia);

      bodyGroup.add(hip);
      if (side === -1) leftLegs.push(hip);
      else rightLegs.push(hip);
    }
  }

  // 9. Carry resource visuals held in front of mandibles
  const carryAnchor = new THREE.Group();
  carryAnchor.position.set(0, 0.05, 0.56);
  bodyGroup.add(carryAnchor);

  const carryLeaf = new THREE.Mesh(
    _shared.carryLeafGeo,
    new THREE.MeshStandardMaterial({ color: 0x52b848, roughness: 0.65, metalness: 0 }),
  );
  carryLeaf.visible = false;
  carryAnchor.add(carryLeaf);

  const carryWood = new THREE.Mesh(
    _shared.carryWoodGeo,
    new THREE.MeshStandardMaterial({ color: 0x8a5e34, roughness: 0.86, metalness: 0 }),
  );
  carryWood.visible = false;
  carryAnchor.add(carryWood);

  const carryAmber = new THREE.Mesh(
    _shared.carryAmberGeo,
    new THREE.MeshStandardMaterial({
      color: 0xffb328,
      emissive: 0xd9730d,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.2,
    }),
  );
  carryAmber.visible = false;
  carryAnchor.add(carryAmber);

  return {
    root,
    bodyGroup,
    leftLegs,
    rightLegs,
    mandibles,
    carryAnchor,
    carryLeaf,
    carryWood,
    carryAmber,
    flashMaterials: [chitinMat, abdomenMat],
  };
}

export function buildEnemyModel(
  type: EnemyType,
  shadowTex: THREE.Texture,
): EnemyModel {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const leftLegs: THREE.Object3D[] = [];
  const rightLegs: THREE.Object3D[] = [];
  const mandibles: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  if (type === 'beetle' || type === 'boss_stag') {
    const isBoss = type === 'boss_stag';
    const scale = isBoss ? 2.1 : 1.15;
    bodyGroup.scale.setScalar(scale);
    bodyGroup.position.y = 0.28 * scale;
    addShadowDisc(root, shadowTex, scale * 1.45);

    const shellMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x2b1320 : 0x1e2c32,
      roughness: 0.18,
      metalness: 0.58,
      emissive: isBoss ? 0x3b0b12 : 0x000000,
      emissiveIntensity: isBoss ? 0.35 : 0,
    });
    const limbMat = new THREE.MeshStandardMaterial({
      color: 0x1e1613,
      roughness: 0.65,
      metalness: 0.15,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: isBoss ? 0xd99b42 : 0x5c4738,
      roughness: 0.32,
      metalness: 0.4,
    });
    flashMaterials.push(shellMat);

    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 10), shellMat);
    carapace.scale.set(0.95, 0.72, 1.42);
    carapace.castShadow = true;
    bodyGroup.add(carapace);

    const pronotum = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), shellMat);
    pronotum.scale.set(1.05, 0.7, 0.95);
    pronotum.position.set(0, -0.02, 0.38);
    pronotum.castShadow = true;
    bodyGroup.add(pronotum);

    // Center horn or stag antlers
    for (const side of [-1, 1]) {
      const p = new THREE.Group();
      p.position.set(side * 0.14, 0.02, 0.52);
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(isBoss ? 0.06 : 0.04, isBoss ? 0.55 : 0.28, 6),
        hornMat,
      );
      horn.rotation.x = Math.PI / 2 - 0.18;
      horn.rotation.z = side * 0.25;
      horn.position.set(side * 0.04, 0.02, isBoss ? 0.22 : 0.12);
      p.add(horn);
      bodyGroup.add(p);
      mandibles.push(p);
    }

    // Glowing eyes
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xff3b24,
      emissive: 0xff2200,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), eyeMat);
    eyeL.position.set(-0.14, 0.08, 0.52);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.14;
    bodyGroup.add(eyeL, eyeR);

    for (let i = 0; i < 3; i++) {
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.25, -0.08, 0.24 - i * 0.24);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.018, 0.42, 6), limbMat);
        leg.position.set(side * 0.15, -0.1, 0);
        leg.rotation.z = side * 0.9;
        hip.add(leg);
        bodyGroup.add(hip);
        if (side === -1) leftLegs.push(hip);
        else rightLegs.push(hip);
      }
    }
  } else if (type === 'spider') {
    bodyGroup.position.y = 0.36;
    addShadowDisc(root, shadowTex, 1.3);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x261a2e,
      roughness: 0.58,
      metalness: 0.12,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xe64833,
      roughness: 0.35,
      metalness: 0.1,
      emissive: 0x551208,
      emissiveIntensity: 0.35,
    });
    const legMat = new THREE.MeshStandardMaterial({
      color: 0x16111a,
      roughness: 0.72,
      metalness: 0.08,
    });
    flashMaterials.push(bodyMat, stripeMat);

    const abd = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), bodyMat);
    abd.scale.set(1.0, 0.92, 1.25);
    abd.position.set(0, 0.05, -0.28);
    abd.castShadow = true;
    bodyGroup.add(abd);

    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.32), stripeMat);
    mark.position.set(0, 0.26, -0.28);
    bodyGroup.add(mark);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), bodyMat);
    head.position.set(0, 0.02, 0.16);
    head.castShadow = true;
    bodyGroup.add(head);

    // 4 pairs of long angled spider legs
    for (let i = 0; i < 4; i++) {
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.16, 0.04, 0.16 - i * 0.13);
        hip.rotation.y = side * (0.55 - i * 0.36);

        const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, 0.36, 5), legMat);
        seg1.position.set(side * 0.16, 0.08, 0);
        seg1.rotation.z = side * -1.05;
        hip.add(seg1);

        const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.01, 0.44, 5), legMat);
        seg2.position.set(side * 0.32, -0.14, 0);
        seg2.rotation.z = side * 0.28;
        hip.add(seg2);

        bodyGroup.add(hip);
        if (side === -1) leftLegs.push(hip);
        else rightLegs.push(hip);
      }
    }
  } else {
    // Wasp / Bombardier (hovering ranged enemy)
    bodyGroup.position.y = 1.15;
    addShadowDisc(root, shadowTex, 0.95);

    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xe3a81e,
      roughness: 0.28,
      metalness: 0.22,
    });
    const blackMat = new THREE.MeshStandardMaterial({
      color: 0x1a1510,
      roughness: 0.24,
      metalness: 0.3,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xe8f4ff,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    flashMaterials.push(yellowMat, blackMat);

    const abd = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), yellowMat);
    abd.scale.set(0.85, 0.85, 1.55);
    abd.position.set(0, 0, -0.32);
    abd.castShadow = true;
    bodyGroup.add(abd);

    for (let s = 0; s < 3; s++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.16 - s * 0.02, 0.032, 6, 12), blackMat);
      band.position.set(0, 0, -0.18 - s * 0.15);
      bodyGroup.add(band);
    }

    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), blackMat);
    thorax.position.set(0, 0.04, 0.08);
    bodyGroup.add(thorax);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), yellowMat);
    head.position.set(0, 0.06, 0.32);
    bodyGroup.add(head);

    const wingGeo = new THREE.PlaneGeometry(0.55, 0.19);
    wingGeo.translate(0.26, 0, 0);
    for (const side of [-1, 1]) {
      const wPivot = new THREE.Group();
      wPivot.position.set(side * 0.1, 0.18, 0.08);
      const w = new THREE.Mesh(wingGeo, wingMat);
      if (side === -1) w.rotation.y = Math.PI;
      wPivot.add(w);
      bodyGroup.add(wPivot);
      wings.push(wPivot);
    }
  }

  return {
    root,
    bodyGroup,
    leftLegs,
    rightLegs,
    mandibles,
    wings,
    flashMaterials,
  };
}

export function buildResourceNodeModel(
  type: ResourceType,
  shadowTex: THREE.Texture,
): THREE.Group {
  const group = new THREE.Group();
  addShadowDisc(group, shadowTex, 2.3);

  if (type === 'food') {
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x4ca63c,
      roughness: 0.62,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const berryMat = new THREE.MeshStandardMaterial({
      color: 0xd93848,
      roughness: 0.18,
      metalness: 0.08,
    });
    const leafGeo = new THREE.SphereGeometry(0.5, 10, 6);
    leafGeo.scale(1.4, 0.14, 0.85);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.42, 0.14 + (i % 2) * 0.12, Math.sin(a) * 0.42);
      leaf.rotation.set((i % 2 ? 0.25 : -0.18), -a, 0.1);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      group.add(leaf);
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), berryMat);
      berry.position.set(Math.cos(a) * 0.24, 0.22 + (i === 0 ? 0.14 : 0), Math.sin(a) * 0.24);
      berry.castShadow = true;
      group.add(berry);
    }
  } else if (type === 'wood') {
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x6e4a2b,
      roughness: 0.88,
      metalness: 0.02,
    });
    const endMat = new THREE.MeshStandardMaterial({
      color: 0xb68a58,
      roughness: 0.72,
      metalness: 0.0,
    });
    const twigPositions = [
      { x: 0, y: 0.16, z: 0, rx: 0, ry: 0.2, rz: Math.PI / 2, r: 0.16, h: 1.5 },
      { x: 0.1, y: 0.16, z: 0.28, rx: 0, ry: -0.45, rz: Math.PI / 2, r: 0.12, h: 1.25 },
      { x: -0.05, y: 0.38, z: 0.08, rx: 0.1, ry: 0.9, rz: Math.PI / 2, r: 0.13, h: 1.2 },
      { x: 0.16, y: 0.14, z: -0.26, rx: 0, ry: 1.2, rz: Math.PI / 2, r: 0.1, h: 1.1 },
    ];
    for (const t of twigPositions) {
      const log = new THREE.Mesh(
        new THREE.CylinderGeometry(t.r, t.r * 1.1, t.h, 8),
        [barkMat, endMat, endMat],
      );
      log.position.set(t.x, t.y, t.z);
      log.rotation.set(t.rx, t.ry, t.rz);
      log.castShadow = true;
      log.receiveShadow = true;
      group.add(log);
    }
    // Small moss patch on log
    const moss = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x567a32, roughness: 0.92 }),
    );
    moss.scale.set(1.4, 0.45, 0.85);
    moss.position.set(-0.22, 0.3, 0.04);
    group.add(moss);
  } else {
    // Glowing Amber Resin Crystals
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x4b3f36,
      roughness: 0.88,
      metalness: 0.06,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xffa824,
      emissive: 0xc96200,
      emissiveIntensity: 0.65,
      roughness: 0.14,
      metalness: 0.18,
    });
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), rockMat);
    base.scale.set(1.25, 0.42, 1.15);
    base.position.y = 0.16;
    base.receiveShadow = true;
    group.add(base);

    const crystalSpecs = [
      { x: 0, y: 0.56, z: 0, h: 0.92, r: 0.24, rx: 0.1, rz: -0.08 },
      { x: 0.32, y: 0.38, z: 0.18, h: 0.62, r: 0.17, rx: 0.35, rz: -0.35 },
      { x: -0.28, y: 0.4, z: -0.14, h: 0.68, r: 0.19, rx: -0.28, rz: 0.32 },
      { x: 0.08, y: 0.32, z: -0.32, h: 0.5, r: 0.14, rx: -0.42, rz: 0.1 },
    ];
    for (const c of crystalSpecs) {
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(c.r, 0), amberMat);
      mesh.scale.set(1, c.h / c.r, 1);
      mesh.position.set(c.x, c.y, c.z);
      mesh.rotation.set(c.rx, 0.4, c.rz);
      mesh.castShadow = true;
      group.add(mesh);
    }
  }

  return group;
}

export interface TurretModel {
  root: THREE.Group;
  head: THREE.Group;
  rings: THREE.Mesh[];
}

export function buildTurretModel(level: number, shadowTex: THREE.Texture): TurretModel {
  const root = new THREE.Group();
  addShadowDisc(root, shadowTex, 1.9);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x5c3c24,
    roughness: 0.85,
    metalness: 0.05,
  });
  const sacMat = new THREE.MeshStandardMaterial({
    color: 0x76e038,
    emissive: 0x358c10,
    emissiveIntensity: 0.72,
    roughness: 0.18,
    metalness: 0.1,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    roughness: 0.3,
    metalness: 0.65,
  });

  // Base mound
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 0.55, 10), barkMat);
  base.position.y = 0.27;
  base.castShadow = true;
  base.receiveShadow = true;
  root.add(base);

  const rings: THREE.Mesh[] = [];
  for (let i = 0; i < Math.min(3, level); i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44 - i * 0.06, 0.05, 6, 16), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.38 + i * 0.22;
    root.add(ring);
    rings.push(ring);
  }

  const head = new THREE.Group();
  head.position.y = 0.78 + level * 0.08;
  root.add(head);

  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.32 + level * 0.03, 12, 10), sacMat);
  pod.scale.set(1, 0.9, 1.15);
  pod.castShadow = true;
  head.add(pod);

  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 0.52, 8), barkMat);
  nozzle.rotation.x = Math.PI / 2;
  nozzle.position.set(0, 0.05, 0.38);
  nozzle.castShadow = true;
  head.add(nozzle);

  return { root, head, rings };
}

export function buildTreeTrunk(
  barkAlbedo: THREE.Texture,
  barkBump: THREE.Texture,
  radius: number,
  height: number,
): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: barkAlbedo,
    bumpMap: barkBump,
    bumpScale: 0.12,
    roughness: 0.9,
    metalness: 0.02,
  });
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.78, radius * 1.15, height, 10),
    mat,
  );
  trunk.position.y = height * 0.5 - 0.3;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Flared roots sloping naturally downward into the forest floor
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const rootPivot = new THREE.Group();
    rootPivot.position.set(Math.cos(a) * radius * 0.65, 0.95, Math.sin(a) * radius * 0.65);
    rootPivot.rotation.y = -a;
    const rootMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.34, radius * 0.14, radius * 2.4, 7),
      mat,
    );
    rootMesh.rotation.z = 0.78;
    rootMesh.position.set(radius * 0.72, -0.55, 0);
    rootMesh.castShadow = true;
    rootMesh.receiveShadow = true;
    rootPivot.add(rootMesh);
    g.add(rootPivot);
  }

  // Mossy base boulders anchoring trunk to ground
  const mossStoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b5928,
    roughness: 0.92,
  });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.9;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.55, 0), mossStoneMat);
    stone.scale.set(1.2, 0.55, 1.0);
    stone.position.set(Math.cos(a) * radius * 1.15, 0.12, Math.sin(a) * radius * 1.15);
    g.add(stone);
  }

  // Canopy clusters high overhead so camera stays unobstructed
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x355928,
    roughness: 0.78,
    metalness: 0,
  });
  const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 3.4, 1), leafMat);
  canopy.position.y = height - 0.5;
  canopy.scale.set(1.2, 0.65, 1.2);
  g.add(canopy);

  return g;
}

export function buildFernCluster(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3c732d,
    roughness: 0.66,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const frondGeo = new THREE.ConeGeometry(0.28, 1.25, 4);
  frondGeo.scale(1, 1, 0.16);
  frondGeo.translate(0, 0.62, 0);

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const f = new THREE.Mesh(frondGeo, mat);
    f.rotation.y = a;
    f.rotation.x = 0.72 + (i % 2) * 0.18;
    f.castShadow = true;
    g.add(f);
  }
  return g;
}

export function buildMushroomCluster(): THREE.Group {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xe6dac2, roughness: 0.78 });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xc96238,
    roughness: 0.42,
    emissive: 0x2b1206,
    emissiveIntensity: 0.25,
  });
  const specs = [
    { x: 0, z: 0, s: 1.0 },
    { x: 0.34, z: 0.18, s: 0.68 },
    { x: -0.24, z: 0.24, s: 0.55 },
  ];
  for (const sp of specs) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * sp.s, 0.11 * sp.s, 0.42 * sp.s, 7), stemMat);
    stem.position.set(sp.x, 0.2 * sp.s, sp.z);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.28 * sp.s, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.58),
      capMat,
    );
    cap.position.set(sp.x, 0.36 * sp.s, sp.z);
    cap.castShadow = true;
    g.add(stem, cap);
  }
  return g;
}
