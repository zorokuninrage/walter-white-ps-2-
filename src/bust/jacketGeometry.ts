import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './atlasMap';

export interface JacketMaterials {
  suedeMat: THREE.Material;
  oliveShirtMat: THREE.Material;
  whiteTeeMat: THREE.Material;
  zipperMat: THREE.Material;
}

/**
 * Helper to create faceted-Gouraud non-indexed geometry from an indexed surface
 * with subtle PS2 vertex ambient occlusion.
 */
function finalizeGarmentGeo(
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

      const ao = clamp(aoFn(pos.getX(idx), pos.getY(idx), pos.getZ(idx)), 0.65, 1.0);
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
 * Builds an open or closed lofted shell across angular range [thetaMin, thetaMax]
 * (0 = +Z front center, ±PI = -Z back center).
 */
function buildShellLoft(
  yLevels: number[],
  thetas: number[],
  evalPos: (y: number, theta: number, rIdx: number) => [number, number, number],
  evalUv: (y: number, theta: number, rIdx: number, cIdx: number) => [number, number],
): THREE.BufferGeometry {
  const nR = yLevels.length;
  const nC = thetas.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < nR; r++) {
    const y = yLevels[r];
    for (let c = 0; c < nC; c++) {
      const th = thetas[c];
      const [x, yy, z] = evalPos(y, th, r);
      positions.push(x, yy, z);
      const [u, v] = evalUv(y, th, r, c);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < nR - 1; r++) {
    for (let c = 0; c < nC - 1; c++) {
      const a = r * nC + c;
      const b = a + 1;
      const cc = (r + 1) * nC + c + 1;
      const d = (r + 1) * nC + c;
      indices.push(a, b, cc, a, cc, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds Child Mesh Group #4: Modular Brown Suede Jacket + Striped Olive Shirt + White Tee Bust
 * matching Turnaround (FRONT, SIDE, BACK, 3/4) and Modular Parts (JACKET) sheets.
 */
export function buildJacketBust(materials: JacketMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'jacketBust';

  // ---------------------------------------------------------------------------
  // 1. WHITE COTTON CREW-NECK TEE (Swatch 3) — clean inverted triangle peeking ONLY inside olive shirt V
  // ---------------------------------------------------------------------------
  const teeYs = [-0.048, -0.034, -0.020, -0.008];
  const teeThetas = [-0.52, -0.32, -0.15, 0, 0.15, 0.32, 0.52];
  const teeRaw = buildShellLoft(
    teeYs,
    teeThetas,
    (y, th, rIdx) => {
      const t = rIdx / (teeYs.length - 1);
      const rx = lerp(0.062, 0.053, t);
      const rz = lerp(0.064, 0.056, t);
      const scoop = rIdx === teeYs.length - 1 ? -0.006 * Math.cos(th * 1.6) : 0;
      return [rx * Math.sin(th), y + scoop, -0.011 + rz * Math.cos(th)];
    },
    (y, th) => [0.5 + th * 0.45, (y + 0.055) / 0.05],
  );
  const teeMesh = new THREE.Mesh(
    finalizeGarmentGeo(teeRaw, 0.42, (_x, y) => 0.92 + 0.08 * smoothstep(-0.048, -0.014, y)),
    materials.whiteTeeMat,
  );
  teeMesh.name = 'whiteTee';
  group.add(teeMesh);

  // ---------------------------------------------------------------------------
  // 2. STRIPED OLIVE GREEN SHIRT (Swatch 2) — full button-down torso tucked into waist + crisp V-opening
  // ---------------------------------------------------------------------------
  const shirtLowerYs = [-0.455, -0.34, -0.22, -0.118, -0.072, -0.039];
  const shirtThetas: number[] = [];
  for (let i = 0; i <= 14; i++) {
    shirtThetas.push(-Math.PI + (i / 14) * Math.PI * 2);
  }
  const shirtLowerRaw = buildShellLoft(
    shirtLowerYs,
    shirtThetas,
    (y, th, rIdx) => {
      const cosT = Math.cos(th);
      const sinT = Math.sin(th);
      // Chest peaks around y=-0.12..-0.20, tapers naturally to waist at y=-0.455
      let rx: number;
      let rzF: number;
      let rzB: number;
      if (y >= -0.118) {
        const t = clamp((y + 0.118) / (0.118 - 0.039), 0, 1);
        rx = lerp(0.148, 0.085, t);
        rzF = lerp(0.100, 0.073, t);
        rzB = lerp(0.098, 0.075, t);
      } else {
        const t = clamp((y + 0.455) / (0.455 - 0.118), 0, 1);
        rx = lerp(0.132, 0.148, Math.pow(t, 0.65));
        rzF = lerp(0.096, 0.100, t) + 0.005 * Math.sin(t * Math.PI);
        rzB = lerp(0.086, 0.098, t);
      }
      const rz = lerp(rzB, rzF, smoothstep(-0.3, 0.3, cosT));
      return [rx * sinT, y, -0.011 + rz * cosT];
    },
    (y, th) => [(th / (Math.PI * 2) + 0.5) * 4.6, (y + 0.46) * 4.2],
  );
  const shirtLowerMesh = new THREE.Mesh(
    finalizeGarmentGeo(shirtLowerRaw, 0.48, (x, y) => {
      let ao = 0.96;
      if (Math.abs(x) < 0.016 && y > -0.055) ao -= 0.05;
      if (y < -0.36) ao -= 0.08 * smoothstep(-0.36, -0.455, y);
      return ao;
    }),
    materials.oliveShirtMat,
  );
  shirtLowerMesh.name = 'oliveShirtTorso';
  group.add(shirtLowerMesh);

  // Subtle front shirt button placket + 4 small olive-grey matte shirt buttons down the chest
  const placketGeo = new THREE.BoxGeometry(0.018, 0.38, 0.008);
  const placketMesh = new THREE.Mesh(placketGeo, materials.oliveShirtMat);
  placketMesh.position.set(0, -0.245, 0.089);
  placketMesh.name = 'oliveShirtPlacket';
  group.add(placketMesh);

  const btnGeo = new THREE.CylinderGeometry(0.0042, 0.0042, 0.004, 6);
  btnGeo.rotateX(Math.PI / 2);
  [-0.105, -0.195, -0.285, -0.375].forEach((by, bIdx) => {
    const btn = new THREE.Mesh(btnGeo, materials.zipperMat);
    btn.position.set(0, by, 0.094);
    btn.name = `shirtButton_${bIdx}`;
    group.add(btn);
  });

  // Upper tapered V-opening olive shirt yoke & collar band (starts at y=-0.044 overlapping shirtLower with zero gap!)
  const yokeYs = [-0.044, -0.022, 0.004, 0.025];
  const yokeCols = 12;
  const yokeIndexRange: number[] = [];
  for (let i = 0; i <= yokeCols; i++) yokeIndexRange.push(i / yokeCols);
  const shirtYokeRaw = buildShellLoft(
    yokeYs,
    yokeIndexRange,
    (y, frac, rIdx) => {
      const t = rIdx / (yokeYs.length - 1);
      const openHalf = lerp(0.02, 0.36, Math.pow(t, 0.78));
      const th = lerp(openHalf, Math.PI * 2 - openHalf, frac);
      const sinT = Math.sin(th);
      const cosT = Math.cos(th);
      const rx = lerp(0.086, 0.059, Math.pow(t, 0.85));
      const rzF = lerp(0.074, 0.059, Math.pow(t, 0.85));
      const rzB = lerp(0.077, 0.063, Math.pow(t, 0.85));
      const rz = lerp(rzB, rzF, smoothstep(-0.3, 0.3, cosT));
      let yy = y;
      if (rIdx >= 2 && cosT < 0.25) {
        yy += smoothstep(0.25, -1.0, cosT) * lerp(0.004, 0.012, rIdx - 2);
      }
      return [rx * sinT, yy, -0.011 + rz * cosT];
    },
    (y, frac) => [frac * 4.6, (y + 0.12) * 5.2],
  );
  const shirtYokeMesh = new THREE.Mesh(
    finalizeGarmentGeo(shirtYokeRaw, 0.52, () => 0.94),
    materials.oliveShirtMat,
  );
  shirtYokeMesh.name = 'oliveShirtCollarBand';
  group.add(shirtYokeMesh);

  // Crisp folded olive shirt collar wings framing the narrow white tee V-triangle (matches Turnaround FRONT)
  ([-1, 1] as const).forEach((side) => {
    const pts = [
      new THREE.Vector3(side * 0.020, -0.006, 0.054),
      new THREE.Vector3(side * 0.047, 0.016, 0.032),
      new THREE.Vector3(side * 0.060, 0.025, -0.006),
      new THREE.Vector3(side * 0.028, -0.058, 0.080),
      new THREE.Vector3(side * 0.054, -0.028, 0.053),
      new THREE.Vector3(side * 0.065, -0.002, -0.005),
    ];
    const collarGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(pts.flatMap((p) => [p.x, p.y, p.z]));
    const uv = new Float32Array([
      0.15, 0.9, 0.55, 0.9, 0.95, 0.9,
      0.15, 0.1, 0.55, 0.1, 0.95, 0.1,
    ]);
    const idx =
      side > 0
        ? [0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2]
        : [0, 4, 3, 0, 1, 4, 1, 5, 4, 1, 2, 5];
    collarGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    collarGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    collarGeo.setIndex(idx);

    const wing = new THREE.Mesh(
      finalizeGarmentGeo(collarGeo, 0.62, () => 1.0),
      materials.oliveShirtMat,
    );
    wing.name = side > 0 ? 'oliveCollarRight' : 'oliveCollarLeft';
    group.add(wing);
  });

  // ---------------------------------------------------------------------------
  // 3. BROWN SUEDE ZIP-UP JACKET (Swatch 4) — full torso blouson down to waist hem y=-0.465
  // ---------------------------------------------------------------------------
  const jacketAngles: number[] = [];
  const openHalfRad = 0.37; // clean vertical opening framing striped olive shirt
  const jCols = 16;
  for (let i = 0; i <= jCols; i++) {
    jacketAngles.push(lerp(openHalfRad, Math.PI * 2 - openHalfRad, i / jCols));
  }

  const jacketYs = [-0.465, -0.430, -0.340, -0.230, -0.125, -0.072, -0.036, -0.006, 0.016];

  const jacketRaw = buildShellLoft(
    jacketYs,
    jacketAngles,
    (y, th, rIdx) => {
      const sinT = Math.sin(th);
      const cosT = Math.cos(th);
      const absSin = Math.abs(sinT);

      let rx: number;
      let rzFront: number;
      let rzBack: number;

      if (y >= -0.125) {
        // Upper shoulder & chest bust matching Turnaround & Modular Parts JACKET exactly
        const t = clamp((y + 0.125) / (0.125 + 0.016), 0, 1);
        rx = lerp(0.172, 0.070, Math.pow(t, 1.38));
        rx += 0.028 * Math.sin(t * Math.PI) * smoothstep(0.32, 0.92, absSin);
        rzFront = lerp(0.112, 0.065, Math.pow(t, 0.95));
        rzBack = lerp(0.120, 0.074, Math.pow(t, 0.95));
      } else {
        // Mid-chest down to classic Walter White hip-length blouson hem (subtle rib-band tuck at bottom)
        const t = clamp((y + 0.465) / (0.465 - 0.125), 0, 1);
        const hemTuck = rIdx === 0 ? 0.95 : 1.0;
        rx = lerp(0.156, 0.172, Math.pow(t, 0.7)) * hemTuck;
        rzFront = (lerp(0.110, 0.112, t) + 0.006 * Math.sin(t * Math.PI)) * hemTuck;
        rzBack = lerp(0.106, 0.120, Math.pow(t, 0.8)) * hemTuck;
      }

      let rz = lerp(rzBack, rzFront, smoothstep(-0.35, 0.35, cosT));

      let yy = y;
      if (rIdx >= 7 && cosT < 0.25) {
        yy += smoothstep(0.25, -1.0, cosT) * lerp(0.004, 0.013, rIdx - 7);
      }

      if (cosT > 0.65) {
        rz += 0.004 * smoothstep(0.65, 0.95, cosT);
      }

      return [rx * sinT, yy, -0.014 + rz * cosT];
    },
    (y, th) => [(th / (Math.PI * 2)) * 2.6, (y + 0.47) * 3.1],
  );

  const jacketShell = new THREE.Mesh(
    finalizeGarmentGeo(jacketRaw, 0.56, (_x, y, z) => {
      let ao = 0.98;
      if (y < -0.40) ao -= 0.12 * smoothstep(-0.40, -0.465, y);
      if (z < -0.07) ao -= 0.05;
      return ao;
    }),
    materials.suedeMat,
  );
  jacketShell.name = 'suedeJacketShell';
  group.add(jacketShell);

  // Subtle slanted jacket side welt pockets on left & right lower front
  ([-1, 1] as const).forEach((side) => {
    const pocketGeo = new THREE.BoxGeometry(0.012, 0.095, 0.018);
    const pocket = new THREE.Mesh(pocketGeo, materials.zipperMat);
    pocket.position.set(side * 0.118, -0.355, 0.068);
    pocket.rotation.set(0.08, side * 0.58, side * 0.22);
    pocket.name = side > 0 ? 'jacketPocketRight' : 'jacketPocketLeft';
    group.add(pocket);
  });

  // ---------------------------------------------------------------------------
  // 4. CRISP FOLDED SUEDE JACKET COLLAR & ANGLED LAPEL FLAPS (matches Turnaround & Modular Parts)
  // ---------------------------------------------------------------------------
  const lapelAngles: number[] = [];
  for (let i = 0; i <= 14; i++) {
    lapelAngles.push(lerp(0.40, Math.PI * 2 - 0.40, i / 14));
  }
  const lapelRaw = buildShellLoft(
    [0, 1, 2],
    lapelAngles,
    (_y, th, rIdx) => {
      const sinT = Math.sin(th);
      const cosT = Math.cos(th);
      const isFrontLapel = smoothstep(-0.15, 0.85, cosT);

      if (rIdx === 0) {
        const rx = 0.067;
        const rz = lerp(0.074, 0.066, smoothstep(-0.4, 0.4, cosT));
        const y = lerp(0.025, 0.010, isFrontLapel);
        return [rx * sinT, y, -0.013 + rz * cosT];
      }
      if (rIdx === 1) {
        const rx = lerp(0.083, 0.096, isFrontLapel);
        const rz = lerp(0.087, 0.084, smoothstep(-0.4, 0.4, cosT));
        const y = lerp(0.031, 0.013, isFrontLapel);
        return [rx * sinT, y, -0.013 + rz * cosT];
      }
      const lapelPoint = smoothstep(0.35, 0.90, cosT);
      const rx = lerp(0.108, 0.146, isFrontLapel);
      const rz = lerp(0.102, 0.101, smoothstep(-0.4, 0.4, cosT));
      const y = lerp(-0.008, -0.056, isFrontLapel) - 0.014 * lapelPoint;
      return [rx * sinT, y, -0.012 + rz * cosT];
    },
    (_y, th, rIdx) => [(th / (Math.PI * 2)) * 2.5, rIdx * 0.45],
  );
  const collarMesh = new THREE.Mesh(
    finalizeGarmentGeo(lapelRaw, 0.68, (_x, y, z) => {
      let ao = z > 0.02 ? 1.0 : 0.93;
      if (y < -0.03) ao -= 0.08;
      return ao;
    }),
    materials.suedeMat,
  );
  collarMesh.name = 'suedeJacketCollar';
  group.add(collarMesh);

  // ---------------------------------------------------------------------------
  // 5. FULL-LENGTH FRONT METALLIC-GREY ZIPPER TRACKS down left & right jacket edges
  // ---------------------------------------------------------------------------
  ([-1, 1] as const).forEach((side) => {
    const zipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.054, -0.460, 0.092),
      new THREE.Vector3(side * 0.058, -0.285, 0.098),
      new THREE.Vector3(side * 0.056, -0.125, 0.093),
      new THREE.Vector3(side * 0.044, -0.036, 0.075),
      new THREE.Vector3(side * 0.034, 0.000, 0.059),
    ]);
    const zipGeo = new THREE.TubeGeometry(zipCurve, 10, 0.0034, 4, false);
    const zipMesh = new THREE.Mesh(zipGeo, materials.zipperMat);
    zipMesh.name = side > 0 ? 'jacketZipperRight' : 'jacketZipperLeft';
    group.add(zipMesh);
  });

  return group;
}
