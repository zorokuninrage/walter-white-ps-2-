import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './atlasMap';
import type { TextureFilterMode } from './types';

/** Exact floor contact plane Y in character rest space (soles of boots sit cleanly at y = -1.36) */
export const BODY_FLOOR_Y = -1.36;

/** Anatomical limb segment lengths (meters) matching 1.72m authentic PS2 Heisenberg proportions */
export const LIMB_METRICS = {
  shoulderY: -0.068,
  shoulderX: 0.172,
  shoulderZ: -0.016,
  upperArmLen: 0.275,
  forearmLen: 0.250,
  pelvisY: -0.455,
  hipY: -0.495,
  hipX: 0.088,
  hipZ: -0.015,
  thighLen: 0.405,
  shinLen: 0.385,
  footHeight: 0.075, // ankle y = -1.285 -> boot sole bottom y = -1.360
} as const;

export interface BodyMaterials {
  suedeMat: THREE.Material;
  cuffMat: THREE.Material;
  khakiMat: THREE.Material;
  beltMat: THREE.Material;
  buckleMat: THREE.Material;
  handSkinMat: THREE.Material;
  bootSuedeMat: THREE.Material;
  bootSoleMat: THREE.Material;
}

export interface FullBodyRig {
  root: THREE.Group;
  armsGroup: THREE.Group;
  pelvisGroup: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
}

export interface Ps2BodyTextures {
  khakiNearest: THREE.CanvasTexture;
  khakiBilinear: THREE.CanvasTexture;
  bootNearest: THREE.CanvasTexture;
  bootBilinear: THREE.CanvasTexture;
  handNearest: THREE.CanvasTexture;
  handBilinear: THREE.CanvasTexture;
  dispose: () => void;
}

/**
 * Generates authentic downsampled PS2 matte cloth, suede boot, and warm skin textures
 * that seamlessly respect the PS2 Nearest vs Bilinear filter toggle.
 */
export function createPs2BodyTextures(): Ps2BodyTextures {
  const buildKhakiCanvas = (size: number): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    // Warm classic Walter White tan-khaki chino twill (#a89678)
    ctx.fillStyle = '#a59376';
    ctx.fillRect(0, 0, size, size);

    let seed = 4421;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Subtle vertical twill weave & tonal wash
    for (let x = 0; x < size; x += 2) {
      const shade = Math.round((rand() - 0.5) * 14);
      ctx.fillStyle = `rgb(${165 + shade}, ${147 + Math.round(shade * 0.9)}, ${118 + Math.round(shade * 0.8)})`;
      ctx.fillRect(x, 0, 2, size);
    }
    // Fine diagonal twill texture noise
    for (let i = 0; i < size * 14; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const dark = rand() > 0.5;
      ctx.fillStyle = dark ? 'rgba(62, 50, 36, 0.10)' : 'rgba(220, 206, 178, 0.08)';
      ctx.fillRect(x, y, 2, 3);
    }
    // Subtle vertical trouser crease highlight & seam shadow
    const crease = ctx.createLinearGradient(0, 0, size, 0);
    crease.addColorStop(0.0, 'rgba(42, 34, 24, 0.18)');
    crease.addColorStop(0.24, 'rgba(255, 246, 224, 0.08)');
    crease.addColorStop(0.50, 'rgba(42, 34, 24, 0.14)');
    crease.addColorStop(0.76, 'rgba(255, 246, 224, 0.08)');
    crease.addColorStop(1.0, 'rgba(42, 34, 24, 0.18)');
    ctx.fillStyle = crease;
    ctx.fillRect(0, 0, size, size);
    return c;
  };

  const buildBootCanvas = (size: number): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    // Classic Heisenberg dusty brown-taupe Clarks Wallabee desert boot suede
    ctx.fillStyle = '#5c4b3c';
    ctx.fillRect(0, 0, size, size);
    let seed = 8219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < size * 20; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      const v = Math.floor((rand() - 0.5) * 28);
      ctx.fillStyle = `rgba(${92 + v}, ${75 + v}, ${60 + v}, 0.35)`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Dusty toe scuff band near bottom
    const dust = ctx.createLinearGradient(0, size * 0.65, 0, size);
    dust.addColorStop(0, 'rgba(130, 112, 90, 0)');
    dust.addColorStop(1, 'rgba(138, 118, 94, 0.32)');
    ctx.fillStyle = dust;
    ctx.fillRect(0, size * 0.65, size, size * 0.35);
    return c;
  };

  const buildHandCanvas = (size: number): HTMLCanvasElement => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    // Warm weathered skin matching Walter's face/neck atlas tone (#bd8e74)
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#b5846a');
    g.addColorStop(0.5, '#c29278');
    g.addColorStop(1, '#a9775e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    let seed = 3311;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < size * 10; i++) {
      const x = Math.floor(rand() * size);
      const y = Math.floor(rand() * size);
      ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 56, 40, 0.10)' : 'rgba(232, 194, 168, 0.08)';
      ctx.fillRect(x, y, 2, 2);
    }
    return c;
  };

  const makeTex = (canvas: HTMLCanvasElement, mode: TextureFilterMode, repeat = true) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (mode === 'nearest') {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
    } else {
      t.magFilter = THREE.LinearFilter;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.generateMipmaps = true;
    }
    t.needsUpdate = true;
    return t;
  };

  const khakiNearest = makeTex(buildKhakiCanvas(128), 'nearest', true);
  const khakiBilinear = makeTex(buildKhakiCanvas(256), 'bilinear', true);
  const bootNearest = makeTex(buildBootCanvas(128), 'nearest', true);
  const bootBilinear = makeTex(buildBootCanvas(256), 'bilinear', true);
  const handNearest = makeTex(buildHandCanvas(64), 'nearest', false);
  const handBilinear = makeTex(buildHandCanvas(128), 'bilinear', false);

  return {
    khakiNearest,
    khakiBilinear,
    bootNearest,
    bootBilinear,
    handNearest,
    handBilinear,
    dispose() {
      khakiNearest.dispose();
      khakiBilinear.dispose();
      bootNearest.dispose();
      bootBilinear.dispose();
      handNearest.dispose();
      handBilinear.dispose();
    },
  };
}

/**
 * Applies authentic PS2 blended faceted-Gouraud normals + baked vertex AO to any indexed limb geometry.
 */
function finalizeBodyGeo(
  indexed: THREE.BufferGeometry,
  facetBlend: number,
  aoFn: (x: number, y: number, z: number) => number,
): THREE.BufferGeometry {
  indexed.computeVertexNormals();
  const nonIdx = indexed.toNonIndexed();
  const pos = nonIdx.getAttribute('position') as THREE.BufferAttribute;
  const smoothN = nonIdx.getAttribute('normal') as THREE.BufferAttribute;

  const outN = new Float32Array(pos.count * 3);
  const cols = new Float32Array(pos.count * 3);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const fN = new THREE.Vector3();
  const sN = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    fN.crossVectors(e1, e2);
    if (fN.lengthSq() > 1e-12) fN.normalize();
    else fN.set(0, 1, 0);

    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      sN.fromBufferAttribute(smoothN, idx).lerp(fN, facetBlend).normalize();
      outN[idx * 3] = sN.x;
      outN[idx * 3 + 1] = sN.y;
      outN[idx * 3 + 2] = sN.z;

      const ao = clamp(aoFn(pos.getX(idx), pos.getY(idx), pos.getZ(idx)), 0.62, 1.0);
      cols[idx * 3] = ao;
      cols[idx * 3 + 1] = ao;
      cols[idx * 3 + 2] = ao;
    }
  }

  nonIdx.setAttribute('normal', new THREE.BufferAttribute(outN, 3));
  nonIdx.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  nonIdx.computeBoundingBox();
  nonIdx.computeBoundingSphere();
  indexed.dispose();
  return nonIdx;
}

/**
 * Builds a closed lofted tube along Y from a list of anatomical cross-section rings
 * (each ring: [y, rx, rz, offsetX, offsetZ]) with clean low-poly top/bottom caps.
 */
function buildAnatomicalTube(
  rings: ReadonlyArray<readonly [number, number, number, number, number]>,
  radialSegs: number,
  uvRepeatY = 1.6,
  capTop = true,
  capBottom = true,
): THREE.BufferGeometry {
  const nR = rings.length;
  const nC = radialSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const yMin = rings[0][0];
  const yMax = rings[nR - 1][0];
  const ySpan = Math.max(1e-4, Math.abs(yMax - yMin));

  for (let r = 0; r < nR; r++) {
    const [y, rx, rz, ox, oz] = rings[r];
    const v = ((y - yMin) / ySpan) * uvRepeatY;
    for (let c = 0; c < nC; c++) {
      const u = c / radialSegs;
      const th = u * Math.PI * 2;
      const x = ox + rx * Math.sin(th);
      const z = oz + rz * Math.cos(th);
      positions.push(x, y, z);
      uvs.push(u * 1.4, v);
    }
  }

  // Side quads (assume rings ordered bottom-to-top in Y so outward normals point radially out)
  for (let r = 0; r < nR - 1; r++) {
    for (let c = 0; c < radialSegs; c++) {
      const a = r * nC + c;
      const b = a + 1;
      const cc = (r + 1) * nC + (c + 1);
      const d = (r + 1) * nC + c;
      indices.push(a, b, cc, a, cc, d);
    }
  }

  if (capBottom) {
    const [y0, , , ox0, oz0] = rings[0];
    const botCenter = positions.length / 3;
    positions.push(ox0, y0, oz0);
    uvs.push(0.5, 0);
    for (let c = 0; c < radialSegs; c++) {
      indices.push(c + 1, c, botCenter);
    }
  }

  if (capTop) {
    const [yT, , , oxT, ozT] = rings[nR - 1];
    const topCenter = positions.length / 3;
    const topStart = (nR - 1) * nC;
    positions.push(oxT, yT, ozT);
    uvs.push(0.5, uvRepeatY);
    for (let c = 0; c < radialSegs; c++) {
      indices.push(topStart + c, topStart + c + 1, topCenter);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds a sculpted low-poly PS2 hand (wrist, palm, splayed thumb, curled fingers block)
 * hanging cleanly down from local origin (0, 0, 0).
 */
function buildLowPolyHand(side: 1 | -1, handMat: THREE.Material): THREE.Group {
  const hand = new THREE.Group();
  hand.name = side > 0 ? 'rightHand' : 'leftHand';

  // Palm & knuckles loft (y = -0.082 to +0.008)
  const palmRaw = buildAnatomicalTube(
    [
      [-0.082, 0.014, 0.033, 0, 0.002],
      [-0.048, 0.017, 0.038, 0, 0.001],
      [-0.012, 0.020, 0.032, 0, 0.0],
      [0.010, 0.022, 0.026, 0, 0.0],
    ],
    8,
    1.0,
    true,
    true,
  );
  const palmMesh = new THREE.Mesh(
    finalizeBodyGeo(palmRaw, 0.45, (_x, y) => 0.90 + 0.10 * smoothstep(-0.085, 0.0, y)),
    handMat,
  );
  palmMesh.name = 'palm';
  hand.add(palmMesh);

  // Relaxed slightly curled low-poly fingers wedge (anatomically curves slightly inward toward thigh)
  const fingersRaw = buildAnatomicalTube(
    [
      [-0.145, 0.009, 0.024, -side * 0.012, 0.008],
      [-0.114, 0.012, 0.030, -side * 0.005, 0.006],
      [-0.078, 0.014, 0.033, 0.0, 0.002],
    ],
    8,
    0.8,
    false,
    true,
  );
  const fingersMesh = new THREE.Mesh(
    finalizeBodyGeo(fingersRaw, 0.48, (_x, y) => 0.86 + 0.12 * smoothstep(-0.145, -0.078, y)),
    handMat,
  );
  fingersMesh.name = 'fingers';
  hand.add(fingersMesh);

  // Opposable thumb on the front (+Z) inner edge of the palm
  const thumbRaw = buildAnatomicalTube(
    [
      [-0.095, 0.008, 0.009, -side * 0.011, 0.044],
      [-0.068, 0.010, 0.011, -side * 0.008, 0.041],
      [-0.032, 0.013, 0.015, -side * 0.003, 0.028],
    ],
    6,
    0.6,
    true,
    true,
  );
  const thumbMesh = new THREE.Mesh(
    finalizeBodyGeo(thumbRaw, 0.45, () => 0.94),
    handMat,
  );
  thumbMesh.name = 'thumb';
  hand.add(thumbMesh);

  return hand;
}

/**
 * Builds a classic Walter White low-poly Clarks Wallabee desert boot
 * pivoted at ankle (0, 0, 0) with its flat crepe sole resting precisely at y = -0.075 (global y = -1.360).
 */
function buildDesertBoot(
  side: 1 | -1,
  suedeMat: THREE.Material,
  soleMat: THREE.Material,
): THREE.Group {
  const boot = new THREE.Group();
  boot.name = side > 0 ? 'rightBoot' : 'leftBoot';

  // 1. Flat crepe rubber sole (y = -0.075 bottom to y = -0.052 top)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.042, -0.068);
  soleShape.quadraticCurveTo(0, -0.080, 0.042, -0.068);
  soleShape.lineTo(0.048, 0.085);
  soleShape.quadraticCurveTo(0.048, 0.165, 0.006, 0.175);
  soleShape.quadraticCurveTo(-0.046, 0.165, -0.046, 0.085);
  soleShape.closePath();

  const soleRaw = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.023,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.003,
    bevelSegments: 1,
    curveSegments: 5,
  });
  // ExtrudeGeometry builds in XY plane along +Z; rotate so shape lies in XZ with toe pointing +Z
  soleRaw.rotateX(Math.PI / 2);
  // After rotateX(+PI/2): original +Y becomes +Z (toe forward!), original +Z becomes -Y (thickness downward)
  soleRaw.translate(0, -0.052, 0);
  const soleMesh = new THREE.Mesh(
    finalizeBodyGeo(soleRaw, 0.65, (_x, y) => 0.84 + 0.14 * smoothstep(-0.075, -0.052, y)),
    soleMat,
  );
  soleMesh.name = 'crepeSole';
  boot.add(soleMesh);

  // 2. Suede moc-toe upper body (sculpted multi-ring Wallabee silhouette from sole y=-0.053 up to collar y=+0.026)
  const upperRaw = buildAnatomicalTube(
    [
      [-0.053, 0.047, 0.118, 0, 0.044],
      [-0.026, 0.045, 0.112, 0, 0.040],
      [-0.004, 0.042, 0.076, 0, 0.015],
      [0.028, 0.044, 0.052, 0, 0.000],
    ],
    10,
    1.1,
    true,
    true,
  );
  const upperMesh = new THREE.Mesh(
    finalizeBodyGeo(upperRaw, 0.52, (_x, y, z) => {
      let ao = 0.96;
      if (y < -0.03) ao -= 0.10 * smoothstep(-0.03, -0.055, y);
      if (z < -0.02) ao -= 0.05;
      return ao;
    }),
    suedeMat,
  );
  upperMesh.name = 'suedeUpper';
  boot.add(upperMesh);

  // 3. Signature Wallabee raised moccasin vamp ridge & lace tongue accent
  const vampGeo = new THREE.BoxGeometry(0.056, 0.016, 0.088);
  const vampMesh = new THREE.Mesh(
    finalizeBodyGeo(vampGeo, 0.58, () => 0.92),
    suedeMat,
  );
  vampMesh.position.set(0, -0.014, 0.078);
  vampMesh.rotation.x = 0.22;
  vampMesh.name = 'mocToeVamp';
  boot.add(vampMesh);

  return boot;
}

/**
 * Builds the complete articulated low-poly PS2 full-body rig (arms, hands, pelvis, belt,
 * khaki trousers, and Wallabee desert boots) anchored seamlessly to `jacketBust` and standing
 * squarely on `BODY_FLOOR_Y = -1.36`.
 */
export function buildFullBodyRig(materials: BodyMaterials): FullBodyRig {
  const root = new THREE.Group();
  root.name = 'fullBody';

  // ---------------------------------------------------------------------------
  // 1. ARTICULATED ARMS (Brown Suede Jacket Sleeves + Cuffs + Low-Poly Hands)
  // ---------------------------------------------------------------------------
  const armsGroup = new THREE.Group();
  armsGroup.name = 'armsGroup';
  root.add(armsGroup);

  const makeArm = (side: 1 | -1) => {
    const shoulder = new THREE.Group();
    shoulder.name = side > 0 ? 'rightShoulder' : 'leftShoulder';
    shoulder.position.set(side * LIMB_METRICS.shoulderX, LIMB_METRICS.shoulderY, LIMB_METRICS.shoulderZ);
    armsGroup.add(shoulder);

    // Sculpted shoulder deltoid cap & tapered brown suede upper sleeve (local y = +0.058 down to -0.275)
    const upperSleeveRaw = buildAnatomicalTube(
      [
        [-LIMB_METRICS.upperArmLen - 0.015, 0.049, 0.052, 0, -0.002],
        [-LIMB_METRICS.upperArmLen * 0.52, 0.058, 0.060, side * 0.002, 0.002],
        [-0.032, 0.068, 0.068, -side * 0.004, 0.002],
        [0.026, 0.060, 0.060, -side * 0.018, 0.001],
        [0.054, 0.036, 0.038, -side * 0.032, 0.000],
      ],
      10,
      1.6,
      true,
      true,
    );
    const upperSleeveMesh = new THREE.Mesh(
      finalizeBodyGeo(upperSleeveRaw, 0.54, (x, y) => {
        let ao = 0.98;
        if (side * x < 0 && y > -0.10) ao -= 0.14; // underarm crease AO
        return ao;
      }),
      materials.suedeMat,
    );
    upperSleeveMesh.name = side > 0 ? 'rightUpperSleeve' : 'leftUpperSleeve';
    shoulder.add(upperSleeveMesh);

    // Elbow pivot at bottom of upper arm
    const elbow = new THREE.Group();
    elbow.name = side > 0 ? 'rightElbow' : 'leftElbow';
    elbow.position.set(0, -LIMB_METRICS.upperArmLen, 0);
    shoulder.add(elbow);

    // Tapered brown suede forearm sleeve (local y = +0.025 down to -0.232)
    const forearmRaw = buildAnatomicalTube(
      [
        [-LIMB_METRICS.forearmLen + 0.018, 0.039, 0.042, 0, 0.002],
        [-LIMB_METRICS.forearmLen * 0.50, 0.046, 0.048, 0, 0.002],
        [-0.020, 0.051, 0.053, 0, 0.0],
        [0.024, 0.046, 0.048, 0, -0.002],
      ],
      10,
      1.4,
      true,
      true,
    );
    const forearmMesh = new THREE.Mesh(
      finalizeBodyGeo(forearmRaw, 0.54, (_x, y) => 0.94 + 0.06 * smoothstep(-0.24, 0.0, y)),
      materials.suedeMat,
    );
    forearmMesh.name = side > 0 ? 'rightForearmSleeve' : 'leftForearmSleeve';
    elbow.add(forearmMesh);

    // Dark suede ribbed jacket wrist cuff
    const cuffRaw = buildAnatomicalTube(
      [
        [-LIMB_METRICS.forearmLen - 0.006, 0.035, 0.038, 0, 0.002],
        [-LIMB_METRICS.forearmLen + 0.024, 0.041, 0.044, 0, 0.002],
      ],
      10,
      0.5,
      true,
      true,
    );
    const cuffMesh = new THREE.Mesh(
      finalizeBodyGeo(cuffRaw, 0.60, () => 0.88),
      materials.cuffMat,
    );
    cuffMesh.name = side > 0 ? 'rightJacketCuff' : 'leftJacketCuff';
    elbow.add(cuffMesh);

    // Sculpted low-poly warm PS2 skin hand at wrist
    const hand = buildLowPolyHand(side, materials.handSkinMat);
    hand.position.set(0, -LIMB_METRICS.forearmLen - 0.004, 0.002);
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // ---------------------------------------------------------------------------
  // 2. PELVIS, LEATHER BELT & BRASS BUCKLE (y = -0.425 down to -0.585)
  // ---------------------------------------------------------------------------
  const pelvisGroup = new THREE.Group();
  pelvisGroup.name = 'pelvisGroup';
  root.add(pelvisGroup);

  // Classic dark brown leather belt band sitting neatly right at waist under the open jacket front
  const beltRaw = buildAnatomicalTube(
    [
      [-0.472, 0.144, 0.104, 0, -0.013],
      [-0.432, 0.142, 0.102, 0, -0.013],
    ],
    14,
    0.4,
    true,
    true,
  );
  const beltMesh = new THREE.Mesh(
    finalizeBodyGeo(beltRaw, 0.62, () => 0.92),
    materials.beltMat,
  );
  beltMesh.name = 'leatherBelt';
  pelvisGroup.add(beltMesh);

  // Matte antique brass belt buckle centered at waist front
  const buckleGeo = new THREE.BoxGeometry(0.042, 0.036, 0.014);
  const buckleMesh = new THREE.Mesh(
    finalizeBodyGeo(buckleGeo, 0.72, () => 0.98),
    materials.buckleMat,
  );
  buckleMesh.position.set(0, -0.452, 0.091);
  buckleMesh.name = 'beltBuckle';
  pelvisGroup.add(buckleMesh);

  // Pleated khaki trouser hip/pelvis block bridging cleanly into left & right thigh pivots
  const pelvisRaw = buildAnatomicalTube(
    [
      [-0.588, 0.132, 0.092, 0, -0.015],
      [-0.530, 0.156, 0.108, 0, -0.015],
      [-0.468, 0.145, 0.103, 0, -0.014],
    ],
    14,
    0.85,
    true,
    true,
  );
  const pelvisMesh = new THREE.Mesh(
    finalizeBodyGeo(pelvisRaw, 0.50, (_x, y) => {
      let ao = 0.97;
      if (y > -0.485) ao -= 0.08;
      if (y < -0.555) ao -= 0.10 * smoothstep(-0.555, -0.588, y);
      return ao;
    }),
    materials.khakiMat,
  );
  pelvisMesh.name = 'khakiPelvis';
  pelvisGroup.add(pelvisMesh);

  // ---------------------------------------------------------------------------
  // 3. ARTICULATED LEGS (Pleated Khaki Trousers + Clarks Wallabee Desert Boots)
  // ---------------------------------------------------------------------------
  const makeLeg = (side: 1 | -1) => {
    const hip = new THREE.Group();
    hip.name = side > 0 ? 'rightHip' : 'leftHip';
    hip.position.set(side * LIMB_METRICS.hipX, LIMB_METRICS.hipY, LIMB_METRICS.hipZ);
    pelvisGroup.add(hip);

    // Khaki trouser thigh (local y = +0.035 top overlap down to -0.405 knee)
    const thighRaw = buildAnatomicalTube(
      [
        [-LIMB_METRICS.thighLen - 0.020, 0.064, 0.068, 0, 0.002],
        [-LIMB_METRICS.thighLen * 0.50, 0.076, 0.082, side * 0.002, 0.004],
        [-0.035, 0.086, 0.092, -side * 0.004, 0.002],
        [0.038, 0.080, 0.088, -side * 0.010, 0.0],
      ],
      10,
      1.8,
      true,
      true,
    );
    const thighMesh = new THREE.Mesh(
      finalizeBodyGeo(thighRaw, 0.50, (x, y) => {
        let ao = 0.98;
        if (side * x < -0.02 && y > -0.14) ao -= 0.14; // inner thigh crease AO
        return ao;
      }),
      materials.khakiMat,
    );
    thighMesh.name = side > 0 ? 'rightThigh' : 'leftThigh';
    hip.add(thighMesh);

    // Knee pivot
    const knee = new THREE.Group();
    knee.name = side > 0 ? 'rightKnee' : 'leftKnee';
    knee.position.set(0, -LIMB_METRICS.thighLen, 0);
    hip.add(knee);

    // Straight-leg khaki trouser shin with subtle lower trouser cuff break (local y = +0.026 down to -0.382)
    const shinRaw = buildAnatomicalTube(
      [
        [-LIMB_METRICS.shinLen + 0.004, 0.057, 0.064, 0, 0.004], // relaxed trouser hem cuff over boot collar
        [-LIMB_METRICS.shinLen * 0.65, 0.056, 0.062, 0, -0.003],
        [-LIMB_METRICS.shinLen * 0.25, 0.062, 0.067, 0, -0.002],
        [0.026, 0.062, 0.066, 0, 0.002],
      ],
      10,
      1.8,
      true,
      true,
    );
    const shinMesh = new THREE.Mesh(
      finalizeBodyGeo(shinRaw, 0.52, (_x, y) => {
        let ao = 0.97;
        if (y < -0.34) ao -= 0.10 * smoothstep(-0.34, -0.385, y);
        return ao;
      }),
      materials.khakiMat,
    );
    shinMesh.name = side > 0 ? 'rightShin' : 'leftShin';
    knee.add(shinMesh);

    // Ankle pivot at y = -0.495 - 0.405 - 0.385 = -1.285
    const ankle = new THREE.Group();
    ankle.name = side > 0 ? 'rightAnkle' : 'leftAnkle';
    ankle.position.set(0, -LIMB_METRICS.shinLen, 0);
    // Natural subtle relaxed outward foot angle (~5 degrees)
    ankle.rotation.y = side * 0.085;
    knee.add(ankle);

    // Clarks Wallabee desert boot (sole bottom at local y = -0.075 -> global y = -1.360!)
    const boot = buildDesertBoot(side, materials.bootSuedeMat, materials.bootSoleMat);
    ankle.add(boot);

    return { hip, knee, ankle };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  return {
    root,
    armsGroup,
    pelvisGroup,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    leftAnkle: leftLeg.ankle,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    rightAnkle: rightLeg.ankle,
  };
}
