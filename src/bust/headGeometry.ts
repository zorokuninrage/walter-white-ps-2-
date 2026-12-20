import * as THREE from 'three';
import { clamp, lerp, mapEarToUV, mapHeadXThetaToU, mapHeadYToV, smoothstep } from './atlasMap';

function gauss(x: number, mu: number, sigma: number): number {
  const d = (x - mu) / sigma;
  return Math.exp(-0.5 * d * d);
}

function gauss2(
  x: number,
  y: number,
  mx: number,
  my: number,
  sx: number,
  sy: number,
): number {
  const dx = (x - mx) / sx;
  const dy = (y - my) / sy;
  return Math.exp(-0.5 * (dx * dx + dy * dy));
}

/**
 * 18 anatomical horizontal rings (including split upper/lower lip seam for real talking lip-sync!)
 * + apex cap + bottom cap, paired with 18 radial columns (19 seam-safe vertices per ring)
 * -> 648 triangles for head+neck + 112 triangles for both ears = 760 triangles total
 * (cleanly inside the 500–800 PS2 head triangle budget!).
 */
const Y_LEVELS = [
  -0.048, // 0: bust collarbone base
  -0.012, // 1: mid neck
  0.024,  // 2: throat / neck-jaw junction
  0.045,  // 3: chin bottom / jaw contour
  0.066,  // 4: square goatee chin
  0.088,  // 5: lower lip / mentolabial crease
  0.1020, // 6: lower lip inner edge (sealed 0.0mm at rest, splits cleanly on jawOpen!)
  0.1020, // 7: upper lip inner edge
  0.116,  // 8: mustache / upper lip shelf
  0.128,  // 9: subnasale / nose underside
  0.140,  // 10: nose tip & flared alae
  0.156,  // 11: mid nose bridge & cheekbones
  0.166,  // 12: lower orbital rim
  0.174,  // 13: eye centerline / nasion
  0.186,  // 14: overhanging brow ridge
  0.212,  // 15: forehead
  0.246,  // 16: upper skull dome
  0.274,  // 17: crown top ring
];

export const HEAD_MORPH_NAMES = [
  'jawOpen',
  'lipRound',
  'lipWide',
  'upperLipLift',
  'browRaise',
] as const;

export type HeadMorphName = (typeof HEAD_MORPH_NAMES)[number];

// 19 column angles from -180 to +180 (18 quads around circumference, zero UV seam smear)
const THETA_DEG = [
  -180, -148, -116, -86, -62, -42, -26, -15, -6,
  0,
  6, 15, 26, 42, 62, 86, 116, 148, 180,
];

function evalBaseRadii(y: number): [number, number, number, number] {
  // Returns [rx, rzFront, rzBack, zCenter]
  if (y >= 0.284) return [0, 0, 0, -0.015];

  // Upper cranium dome (eye line 0.174 to apex 0.284): organic egg-shaped masculine skull
  if (y >= 0.174) {
    const t = (y - 0.174) / (0.284 - 0.174);
    const domeCurve = Math.pow(Math.max(0, 1 - t * t), 0.42);
    const parietal = 1.0 + 0.055 * gauss(y, 0.228, 0.036);
    const rx = Math.max(0, 0.077 * domeCurve * parietal);
    const rzFront = Math.max(0, 0.0955 * Math.pow(Math.max(0, 1 - t * t), 0.43));
    // Smooth rounded occiput peaking near y=0.202 matching Bare-Head Wireframe SIDE
    const occiputBoost = 1.0 + 0.036 * gauss(y, 0.202, 0.034);
    const rzBack = Math.max(0, 0.101 * Math.pow(Math.max(0, 1 - t * t), 0.42) * occiputBoost);
    return [rx, rzFront, rzBack, -0.011 - 0.005 * t];
  }

  // Face / jaw volume (chin bottom 0.045 to eye line 0.174)
  if (y >= 0.045) {
    const t = (y - 0.045) / (0.174 - 0.045);
    // Graceful masculine taper from cheekbones -> subtle jaw angle -> rounded-square chin
    let rx = lerp(0.045, 0.077, Math.pow(t, 0.49));
    rx += 0.0020 * gauss(y, 0.080, 0.020);
    rx += 0.0036 * gauss(y, 0.154, 0.016); // zygomatic arch
    const rzFront = lerp(0.090, 0.0955, Math.pow(t, 0.65));
    // Natural anatomical occiput-to-nape curve matching Bare-Head Wireframe SIDE (no extreme notch)
    const napeStep = smoothstep(0.080, 0.168, y);
    const rzBack = lerp(0.055, 0.101, Math.pow(napeStep, 0.78));
    return [rx, rzFront, rzBack, -0.011];
  }

  // Neck & collarbone bust flare (y = -0.048 to 0.045): natural sturdy vertical neck flaring at base
  const t = clamp((y - -0.048) / (0.045 - -0.048), 0, 1);
  const trapeziusFlare = Math.pow(Math.max(0, 1 - t), 1.65);
  const rx = 0.054 + 0.036 * trapeziusFlare;
  const rzFront = 0.044 + 0.010 * trapeziusFlare;
  const rzBack = 0.053 + 0.024 * trapeziusFlare;
  return [rx, rzFront, rzBack, lerp(-0.016, -0.011, t)];
}

export function evalHeadVertex(y: number, theta: number): [number, number, number] {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const [rx, rzFront, rzBack, zC] = evalBaseRadii(y);
  const rz = lerp(rzBack, rzFront, smoothstep(-0.32, 0.32, cosT));

  let x = rx * sinT;
  let z = zC + rz * cosT;

  // Front facial planes calibrated to Bare-Head Wireframe FRONT & SIDE sheets
  if (y >= 0.040 && cosT > -0.25) {
    const fm = smoothstep(-0.25, 0.25, cosT);
    const ax = Math.abs(x);

    // 1. Overhanging brow ridge + furrowed glabella
    const browY = 0.186 + 0.002 * gauss(ax, 0.028, 0.015) - 0.0012 * gauss(ax, 0, 0.010);
    z +=
      fm *
      (0.0122 * gauss(y, browY, 0.009) * gauss(ax, 0.026, 0.026) +
        0.0086 * gauss(y, 0.185, 0.008) * gauss(ax, 0, 0.016) -
        0.0024 * gauss2(ax, y, 0.005, 0.186, 0.004, 0.007));

    // 2. Clean eye sockets + eyelid fullness
    const eyeL = gauss2(x, y, -0.0315, 0.174, 0.015, 0.0095);
    const eyeR = gauss2(x, y, 0.0315, 0.174, 0.015, 0.0095);
    z += fm * (-0.0108 * (eyeL + eyeR));
    z +=
      fm *
      (0.0042 *
        (gauss2(x, y, -0.0315, 0.174, 0.009, 0.0055) +
          gauss2(x, y, 0.0315, 0.174, 0.009, 0.0055)));
    z +=
      fm *
      0.0038 *
      gauss(y, 0.164, 0.005) *
      (gauss(x, -0.032, 0.014) + gauss(x, 0.032, 0.014));

    // 3. Strong straight Roman nose bridge, deeper nasion, solid blunt tip (matches Turnaround SIDE)
    z += fm * (-0.0046 * gauss2(ax, y, 0, 0.174, 0.009, 0.0055));
    if (y >= 0.125 && y <= 0.176) {
      const bn = clamp((0.174 - y) / (0.174 - 0.140), 0, 1.12);
      // Fuller upper/mid bridge + slightly blunter realistic tip (less spiky in SIDE view)
      let bridge = 0.0102 + 0.0182 * Math.pow(Math.min(bn, 1.0), 0.62);
      if (y < 0.140) {
        bridge *= Math.pow(clamp((y - 0.126) / (0.140 - 0.126), 0, 1), 0.36);
      }
      const ridgeW = lerp(0.0092, 0.0138, smoothstep(0.170, 0.138, y));
      z += fm * bridge * Math.exp(-0.5 * Math.pow(ax / ridgeW, 2.2));
    }
    const alaL = gauss2(x, y, -0.015, 0.137, 0.0080, 0.0068);
    const alaR = gauss2(x, y, 0.015, 0.137, 0.0080, 0.0068);
    z += fm * 0.0122 * (alaL + alaR);
    x += fm * 0.0025 * (alaR - alaL);
    z +=
      fm *
      (-0.0034 *
        (gauss2(x, y, -0.010, 0.129, 0.0055, 0.0035) +
          gauss2(x, y, 0.010, 0.129, 0.0055, 0.0035)));

    // 4. Cheekbones & subtle lean cheeks
    const zygL = gauss2(x, y, -0.044, 0.155, 0.018, 0.013);
    const zygR = gauss2(x, y, 0.044, 0.155, 0.018, 0.013);
    z += fm * 0.0105 * (zygL + zygR);
    x += fm * 0.0035 * (zygR - zygL);

    z +=
      fm *
      (-0.0050 *
        (gauss2(x, y, -0.046, 0.114, 0.018, 0.020) +
          gauss2(x, y, 0.046, 0.114, 0.018, 0.020)));

    // 5. Firm vertical stoic profile: full mustache shelf, clean closed mouth line, bold goatee chin
    z +=
      fm *
      (0.0134 * gauss(y, 0.116, 0.011) * gauss(ax, 0, 0.027) +
        0.0064 * gauss(y, 0.102, 0.006) * gauss(ax, 0, 0.025) -
        0.0018 * gauss(y, 0.102, 0.0025) * gauss(ax, 0, 0.022) +
        0.0114 * gauss(y, 0.090, 0.008) * gauss(ax, 0, 0.025) -
        0.0016 * gauss(y, 0.080, 0.004) * gauss(ax, 0, 0.022) +
        0.0168 * gauss(y, 0.064, 0.014) * gauss(ax, 0, 0.028));

    // Crisp horizontal under-chin shelf stepping sharply back into front throat (matches Bare-Head SIDE)
    if (y < 0.056) {
      z -= fm * 0.024 * smoothstep(0.056, 0.045, y);
    }

    // Subtle mandibular corner (refined so jaw isn't overly boxy)
    const jawL = gauss2(x, y, -0.053, 0.078, 0.014, 0.015);
    const jawR = gauss2(x, y, 0.053, 0.078, 0.014, 0.015);
    x += 0.0012 * (jawR - jawL);
  }

  // 6. Neck anatomy: throat tuck + sternocleidomastoid taper
  if (y >= -0.048 && y <= 0.050) {
    const tN = clamp((y + 0.048) / 0.098, 0, 1);
    if (cosT > 0.15) {
      z += 0.0042 * gauss2(Math.abs(x), y, 0, 0.015, 0.011, 0.010) * smoothstep(0.15, 0.75, cosT);
    }
    const scmX = lerp(0.014, 0.046, tN);
    z += 0.0032 * gauss(Math.abs(x), scmX, 0.009) * smoothstep(-0.25, 0.5, cosT);
  }

  return [x, y, z];
}

/**
 * Evaluates a deformed vertex position for each facial lip-sync / expression morph target.
 * Uses anatomical TMJ jaw hinge rotation for `jawOpen` with a smooth cosine lip-arch so the
 * mouth opens into a realistic tapered oval (not a square box) revealing the recessed cavity & upper teeth.
 */
function evalHeadMorphTarget(
  name: HeadMorphName,
  x: number,
  y: number,
  z: number,
  rowIdx: number,
  theta: number,
): [number, number, number] {
  const absT = Math.abs(theta);
  const frontFactor = smoothstep(Math.PI * 0.52, Math.PI * 0.18, absT);

  if (name === 'jawOpen') {
    // Smooth cosine arch across mouth width (|theta| <= 26 deg = 0.454 rad) for natural oval aperture
    const mouthArc =
      absT < 0.454 ? Math.pow(Math.cos((absT / 0.454) * Math.PI * 0.5), 1.35) : 0;

    // Subtle upper-lip arch lift on wide open vowels so upper teeth glint naturally under mustache
    if (rowIdx === 7 && mouthArc > 1e-4) {
      return [x, y + 0.0024 * mouthArc, z + 0.0012 * mouthArc];
    }

    // Lower lip, chin, and goatee rotate down around anatomical TMJ hinge (0, 0.132, -0.016)
    if (rowIdx <= 6 && y >= 0.018) {
      const throatFade = smoothstep(0.016, 0.042, y);
      const cheekFade = smoothstep(Math.PI * 0.60, Math.PI * 0.22, absT);
      let w = throatFade * cheekFade;
      if (rowIdx === 6) {
        // Taper smoothly to 0 at mouth corners (|theta| = 26°) so aperture forms a real oval
        w = mouthArc * 0.96;
      } else if (rowIdx === 5) {
        w *= 0.45 + 0.55 * mouthArc;
      }

      if (w > 1e-4) {
        const pivotY = 0.132;
        const pivotZ = -0.016;
        const angle = 0.185 * w; // ~10.6 degrees max realistic speech jaw drop
        const dy = y - pivotY;
        const dz = z - pivotZ;
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        const ny = pivotY + dy * cosA - dz * sinA;
        const nz = pivotZ + dy * sinA + dz * cosA;
        const lipCurlZ = rowIdx === 6 ? -0.0036 * mouthArc : 0;
        const narrowX = 1.0 - 0.06 * w * smoothstep(0.098, 0.058, y);
        return [x * narrowX, ny, nz + lipCurlZ];
      }
    }
    return [x, y, z];
  }

  if (name === 'lipRound') {
    // O / OO / W viseme: pull upper & lower lips forward and narrower into a pucker
    if (rowIdx >= 5 && rowIdx <= 8 && absT < 0.65) {
      const m = smoothstep(0.65, 0.06, absT) * (rowIdx === 6 || rowIdx === 7 ? 1.0 : 0.62);
      const nx = x * (1.0 - 0.26 * m);
      const ny = y + (rowIdx === 7 ? 0.0014 : rowIdx === 6 ? -0.0018 : 0) * m;
      const nz = z + 0.0064 * m;
      return [nx, ny, nz];
    }
    return [x, y, z];
  }

  if (name === 'lipWide') {
    // EE / I / S viseme: stretch mouth corners slightly outward & taut
    if (rowIdx >= 5 && rowIdx <= 8 && absT < 0.85) {
      const cornerBand = smoothstep(0.05, 0.35, absT) * smoothstep(0.85, 0.42, absT);
      const lipBand = rowIdx === 6 || rowIdx === 7 ? 1.0 : 0.55;
      const m = cornerBand * lipBand;
      const nx = x + Math.sign(x) * 0.0048 * m;
      const ny = y + 0.0012 * m;
      const nz = z - 0.0022 * m;
      return [nx, ny, nz];
    }
    return [x, y, z];
  }

  if (name === 'upperLipLift') {
    // F / V / AA articulation: subtle lift of mustache & upper lip center
    if ((rowIdx === 7 || rowIdx === 8) && absT < 0.58) {
      const m = smoothstep(0.58, 0.04, absT) * (rowIdx === 7 ? 1.0 : 0.58);
      return [x, y + 0.0032 * m, z + 0.0016 * m];
    }
    return [x, y, z];
  }

  if (name === 'browRaise') {
    // Expressive eyebrow emphasis during dramatic dialogue beats
    if (rowIdx === 14 && frontFactor > 0.2) {
      const browBand = smoothstep(0.06, 0.015, Math.abs(x)) * 0.85 + 0.15;
      return [x, y + 0.0032 * frontFactor * browBand, z + 0.0012 * frontFactor];
    }
    return [x, y, z];
  }

  return [x, y, z];
}

/**
 * Computes blended faceted-to-Gouraud normals on a non-indexed BufferGeometry,
 * preserves any morphAttributes, and bakes subtle PS2 vertex AO + dark mouth-interior shading.
 */
function applyPs2FacetedGouraudNormalsAndAO(
  indexedGeo: THREE.BufferGeometry,
  facetWeightFn: (x: number, y: number, z: number) => number,
  aoFn: (x: number, y: number, z: number, triCenterY: number, triMinY: number, triMaxY: number) => [number, number, number],
): THREE.BufferGeometry {
  indexedGeo.computeVertexNormals();
  const nonIndexed = indexedGeo.toNonIndexed();

  const posAttr = nonIndexed.getAttribute('position') as THREE.BufferAttribute;
  const smoothNormAttr = nonIndexed.getAttribute('normal') as THREE.BufferAttribute;
  const count = posAttr.count;

  const blendedNormals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const flatN = new THREE.Vector3();
  const smoothN = new THREE.Vector3();
  const finalN = new THREE.Vector3();

  for (let i = 0; i < count; i += 3) {
    vA.fromBufferAttribute(posAttr, i);
    vB.fromBufferAttribute(posAttr, i + 1);
    vC.fromBufferAttribute(posAttr, i + 2);

    const triMinY = Math.min(vA.y, vB.y, vC.y);
    const triMaxY = Math.max(vA.y, vB.y, vC.y);
    const triCenterY = (vA.y + vB.y + vC.y) / 3;

    e1.subVectors(vB, vA);
    e2.subVectors(vC, vA);
    flatN.crossVectors(e1, e2);
    if (flatN.lengthSq() > 1e-12) flatN.normalize();
    else flatN.set(0, 1, 0);

    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      const vx = posAttr.getX(idx);
      const vy = posAttr.getY(idx);
      const vz = posAttr.getZ(idx);

      smoothN.fromBufferAttribute(smoothNormAttr, idx);
      const w = clamp(facetWeightFn(vx, vy, vz), 0, 1);
      finalN.copy(smoothN).lerp(flatN, w).normalize();

      blendedNormals[idx * 3] = finalN.x;
      blendedNormals[idx * 3 + 1] = finalN.y;
      blendedNormals[idx * 3 + 2] = finalN.z;

      const [rCol, gCol, bCol] = aoFn(vx, vy, vz, triCenterY, triMinY, triMaxY);
      colors[idx * 3] = clamp(rCol, 0.08, 1.0);
      colors[idx * 3 + 1] = clamp(gCol, 0.05, 1.0);
      colors[idx * 3 + 2] = clamp(bCol, 0.05, 1.0);
    }
  }

  nonIndexed.setAttribute('normal', new THREE.BufferAttribute(blendedNormals, 3));
  nonIndexed.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIndexed.computeBoundingBox();
  nonIndexed.computeBoundingSphere();

  indexedGeo.dispose();
  return nonIndexed;
}

/**
 * Builds a clean, organic low-poly PS2 ear (50 triangles per ear) matching
 * the Turnaround & Bare-Head Wireframe ear silhouette:
 * - Smooth 10-point anatomical C-curve with rounded upper helix & soft earlobe (zero bottom notch)
 * - Front tragus & root sit flush inside the temple/cheek (zero detached flap in 3/4 or Front views)
 * - Rear shell curves smoothly back into the skull with warm skin UVs (zero dark crease in Back/Side views)
 * - Smooth Gouraud vertex normals (facetWeight 0.10) so polygons shade smoothly like PS2 character art.
 */
function buildLowPolyEarGeometry(side: 1 | -1): THREE.BufferGeometry {
  // 10-point anatomical contour in local [z, y] plane (+z = forward toward cheek, +y = up)
  // Naturally tilted ~10 deg back at top helix, gently tapered into a soft rounded earlobe
  const contour: ReadonlyArray<readonly [number, number]> = [
    [0.0115, 0.0155],  // 0: upper front helix root (blends into temple)
    [0.0055, 0.0255],  // 1: upper-front arch
    [-0.0040, 0.0275], // 2: rounded top helix crest
    [-0.0135, 0.0215], // 3: upper rear helix
    [-0.0170, 0.0085], // 4: mid rear helix
    [-0.0155, -0.0055], // 5: lower rear curve
    [-0.0105, -0.0185], // 6: rear earlobe curve
    [-0.0020, -0.0255], // 7: smooth rounded earlobe bottom
    [0.0068, -0.0205], // 8: front earlobe attachment to jaw
    [0.0115, -0.0030], // 9: tragus (blends flush into cheek)
  ];

  // 3 clean radial rings: inner concha bowl -> rounded outer helix -> rear skull-buried attachment
  const ringDefs: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [0.44, 0.0048, 0.0005, false],  // r=0: softly recessed inner concha bowl
    [1.00, 0.0112, -0.0012, false], // r=1: smooth rounded outer helix & earlobe rim
    [0.78, -0.0055, -0.0022, true], // r=2: rear cup tucked cleanly inside skull surface
  ];

  const segs = contour.length; // 10
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < ringDefs.length; r++) {
    const [scale, baseOx, oz, isBackRim] = ringDefs[r];
    for (let k = 0; k < segs; k++) {
      const [cz, cy] = contour[k];
      // Front edge (cz > 0) tapers smoothly down toward skull so ear attaches seamlessly without sticking out
      const rearWeight = smoothstep(0.012, -0.012, cz);
      // Upper helix flares subtly more than the soft lower earlobe (matches Turnaround FRONT & 3/4!)
      const heightWeight = lerp(0.58, 1.0, smoothstep(-0.025, 0.022, cy));

      let ox = baseOx;
      if (r === 1) {
        // Sleek anatomical outer rim: flush at tragus/cheek, gentle natural cup along rear helix
        ox = lerp(0.0028, baseOx, rearWeight) * heightWeight;
      } else if (r === 0) {
        // Gentle shallow inner concha depression
        ox = lerp(0.0022, baseOx, rearWeight * 0.75) * lerp(0.75, 1.0, heightWeight);
      } else {
        // Rear attachment sits firmly inside the side of the skull
        ox = baseOx;
      }

      const xLocal = side * ox;
      const yLocal = cy * scale;
      const zLocal = cz * scale + oz;

      positions.push(xLocal, yLocal, zLocal);
      const normZ = clamp(zLocal / 0.0175, -1, 1);
      const normY = clamp(yLocal / 0.0275, -1, 1);
      const [u, v] = mapEarToUV(side, normZ, normY, isBackRim);
      uvs.push(u, v);
    }
  }

  // Softly recessed concha center point
  const centerIdx = ringDefs.length * segs;
  positions.push(side * 0.0018, -0.0015, 0.0015);
  const [cu, cv] = mapEarToUV(side, 0.08, -0.04, false);
  uvs.push(cu, cv);

  // Connect rings with consistent outward triangle winding
  for (let r = 0; r < ringDefs.length - 1; r++) {
    for (let k = 0; k < segs; k++) {
      const kn = (k + 1) % segs;
      const a = r * segs + k;
      const b = r * segs + kn;
      const c = (r + 1) * segs + kn;
      const d = (r + 1) * segs + k;
      if (side > 0) {
        indices.push(a, b, c, a, c, d);
      } else {
        indices.push(a, d, c, a, c, b);
      }
    }
  }

  // Concha center fan
  for (let k = 0; k < segs; k++) {
    const kn = (k + 1) % segs;
    if (side > 0) indices.push(centerIdx, kn, k);
    else indices.push(centerIdx, k, kn);
  }

  const indexed = new THREE.BufferGeometry();
  indexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  indexed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  indexed.setIndex(indices);

  // Seat ear root snugly into the skull side wall (skull rx at y=0.148 is ~0.073) with subtle anatomical outward sweep
  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.04, side * -0.14, side * -0.04));
  mat4.compose(
    new THREE.Vector3(side * 0.0705, 0.148, -0.022),
    quat,
    new THREE.Vector3(1.0, 1.0, 1.0),
  );
  indexed.applyMatrix4(mat4);

  return applyPs2FacetedGouraudNormalsAndAO(
    indexed,
    () => 0.10, // Smooth Gouraud normals across ear curves so zero harsh polygonal creases appear
    (x, y) => {
      const baseAo = 0.94 + 0.06 * smoothstep(0.069, 0.080, Math.abs(x));
      const topWarm = 0.97 + 0.03 * smoothstep(0.125, 0.172, y);
      const ao = baseAo * topWarm;
      return [ao, ao, ao];
    },
  );
}

/**
 * Builds the complete Bare Bald Head & Neck mesh (760 triangles total, head + integrated ears)
 * with 5 baked PS2 facial lip-sync morph targets (`jawOpen`, `lipRound`, `lipWide`, `upperLipLift`, `browRaise`).
 */
export function buildBareHeadGeometry(): THREE.BufferGeometry {
  const nRows = Y_LEVELS.length;
  const nCols = THETA_DEG.length;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const morphBuffers: Record<HeadMorphName, number[]> = {
    jawOpen: [],
    lipRound: [],
    lipWide: [],
    upperLipLift: [],
    browRaise: [],
  };

  for (let r = 0; r < nRows; r++) {
    const y = Y_LEVELS[r];
    const v = mapHeadYToV(y);
    for (let c = 0; c < nCols; c++) {
      const theta = (THETA_DEG[c] * Math.PI) / 180;
      const [x, yy, z] = evalHeadVertex(y, theta);
      positions.push(x, yy, z);
      uvs.push(mapHeadXThetaToU(x, yy, theta), v);

      for (const mName of HEAD_MORPH_NAMES) {
        const [mx, my, mz] = evalHeadMorphTarget(mName, x, yy, z, r, theta);
        morphBuffers[mName].push(mx, my, mz);
      }
    }
  }

  const apexIdx = nRows * nCols;
  positions.push(0, 0.284, -0.015);
  uvs.push(0.496, mapHeadYToV(0.286));
  for (const mName of HEAD_MORPH_NAMES) {
    morphBuffers[mName].push(0, 0.284, -0.015);
  }

  const baseIdx = apexIdx + 1;
  positions.push(0, -0.048, -0.016);
  uvs.push(0.496, mapHeadYToV(-0.048));
  for (const mName of HEAD_MORPH_NAMES) {
    morphBuffers[mName].push(0, -0.048, -0.016);
  }

  for (let r = 0; r < nRows - 1; r++) {
    for (let c = 0; c < nCols - 1; c++) {
      // Leave the central anatomical lip slit (-26°..+26°) open between lower lip (r=6) and upper lip (r=7)
      // so jawOpen reveals the recessed dark oral cavity & upper teeth cleanly instead of a flat stretched quad!
      if (r === 6 && c >= 6 && c <= 11) continue;
      const a = r * nCols + c;
      const b = a + 1;
      const cc = (r + 1) * nCols + (c + 1);
      const d = (r + 1) * nCols + c;
      indices.push(a, b, cc, a, cc, d);
    }
  }

  const topStart = (nRows - 1) * nCols;
  for (let c = 0; c < nCols - 1; c++) {
    indices.push(topStart + c, topStart + c + 1, apexIdx);
  }

  for (let c = 0; c < nCols - 1; c++) {
    indices.push(c + 1, c, baseIdx);
  }

  const headIndexed = new THREE.BufferGeometry();
  headIndexed.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  headIndexed.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  headIndexed.setIndex(indices);

  // Attach indexed morph targets so `.toNonIndexed()` preserves exact morph vertex correspondence!
  headIndexed.morphAttributes.position = HEAD_MORPH_NAMES.map((mName) => {
    const attr = new THREE.Float32BufferAttribute(morphBuffers[mName], 3);
    attr.name = mName;
    return attr;
  });

  // Subtle Gouraud shading across the front face mixed with crisp faceted planes on skull & back,
  // plus shaded dark interior mouth cavity between split upper/lower lip rows (0.1016..0.1024)!
  const headNonIndexed = applyPs2FacetedGouraudNormalsAndAO(
    headIndexed,
    (_x, y, z) => {
      if (y > 0.205) return 0.58;
      if (z < -0.01) return 0.56;
      if (y > 0.05 && y <= 0.205 && z >= 0.01) return 0.22;
      return 0.42;
    },
    (x, y, z, _triCenterY, triMinY, triMaxY) => {
      // Faces spanning strictly between lower lip (0.1016) and upper lip (0.1024) on the front mouth
      // become the shaded dark interior oral cavity when the jaw opens!
      if (triMinY >= 0.101 && triMaxY <= 0.103 && z > 0.06 && Math.abs(x) < 0.026) {
        return [0.16, 0.09, 0.09];
      }

      let ao = 1.0;
      ao -= 0.09 * (gauss2(x, y, -0.0315, 0.174, 0.015, 0.010) + gauss2(x, y, 0.0315, 0.174, 0.015, 0.010));
      ao -= 0.09 * gauss2(Math.abs(x), y, 0, 0.128, 0.018, 0.008);
      if (y < 0.048 && z > -0.01) {
        ao -= 0.13 * smoothstep(0.052, 0.018, y) * smoothstep(-0.02, 0.04, z);
      }
      return [ao, ao, ao];
    },
  );

  const leftEar = buildLowPolyEarGeometry(-1);
  const rightEar = buildLowPolyEarGeometry(1);

  const merged = mergeNonIndexedGeometries([headNonIndexed, leftEar, rightEar]);
  headNonIndexed.dispose();
  leftEar.dispose();
  rightEar.dispose();
  return merged;
}

export function mergeNonIndexedGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let morphCount = 0;
  for (const g of geos) {
    totalVerts += g.getAttribute('position').count;
    if (g.morphAttributes.position && g.morphAttributes.position.length > morphCount) {
      morphCount = g.morphAttributes.position.length;
    }
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = new Float32Array(totalVerts * 3);
  const morphPosArrays: Float32Array[] = [];
  const morphNames: string[] = [];

  for (let m = 0; m < morphCount; m++) {
    morphPosArrays.push(new Float32Array(totalVerts * 3));
    const srcAttr = geos[0].morphAttributes.position?.[m];
    morphNames.push(srcAttr?.name || HEAD_MORPH_NAMES[m] || `morph_${m}`);
  }

  let offset = 0;
  for (const g of geos) {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    const u = g.getAttribute('uv') as THREE.BufferAttribute;
    const c = g.getAttribute('color') as THREE.BufferAttribute | undefined;

    pos.set(p.array as Float32Array, offset * 3);
    norm.set(n.array as Float32Array, offset * 3);
    uv.set(u.array as Float32Array, offset * 2);
    if (c) {
      col.set(c.array as Float32Array, offset * 3);
    } else {
      col.fill(1.0, offset * 3, (offset + p.count) * 3);
    }

    for (let m = 0; m < morphCount; m++) {
      const mAttr = g.morphAttributes.position?.[m] as THREE.BufferAttribute | undefined;
      if (mAttr) {
        morphPosArrays[m].set(mAttr.array as Float32Array, offset * 3);
      } else {
        // Static attachments (ears) stay locked to their rest positions during facial morphs
        morphPosArrays[m].set(p.array as Float32Array, offset * 3);
      }
    }

    offset += p.count;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));

  if (morphCount > 0) {
    out.morphAttributes.position = morphPosArrays.map((arr, idx) => {
      const attr = new THREE.BufferAttribute(arr, 3);
      attr.name = morphNames[idx];
      return attr;
    });
    out.morphTargetsRelative = false;
  }

  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return Math.round(geo.index.count / 3);
  const pos = geo.getAttribute('position');
  return pos ? Math.round(pos.count / 3) : 0;
}
