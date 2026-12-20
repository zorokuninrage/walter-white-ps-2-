import * as THREE from 'three';

export interface HatMaterials {
  feltMat: THREE.Material;
  ribbonMat: THREE.Material;
  brimUnderMat: THREE.Material;
}

interface LoftRing {
  rx: number;
  rz: number;
  y: number;
  curl?: number;
}

function buildFacetedLoft(
  rings: LoftRing[],
  segs: number,
  uRepeat: number,
  customPos?: (ring: LoftRing, theta: number) => [number, number, number],
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / (rings.length - 1);
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const theta = u * Math.PI * 2;
      const [x, y, z] = customPos
        ? customPos(ring, theta)
        : [Math.cos(theta) * ring.rx, ring.y, Math.sin(theta) * ring.rz];
      positions.push(x, y, z);
      uvs.push(u * uRepeat, v);
    }
  }

  const stride = segs + 1;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const faceted = geo.toNonIndexed();
  faceted.computeVertexNormals();
  geo.dispose();
  return faceted;
}

/**
 * Builds Child Mesh Group #1: Modular Pork Pie Hat matching Turnaround & Modular Parts sheets.
 * - Faceted 14-sided telescoped crown (Swatch 0: Black Hat Felt)
 * - Upturned stingy brim curving cleanly around crown (Swatch 0)
 * - Grosgrain ribbon band + folded left-side bow knot (Swatch 1: Black Ribbon)
 */
export function buildPorkPieHat(materials: HatMaterials): THREE.Group {
  const segs = 14;
  const group = new THREE.Group();
  group.name = 'porkPieHat';

  // 1. Telescoped Pork-Pie Crown (classic compact flat-top proportion matching Turnaround FRONT & SIDE)
  const crownGeo = buildFacetedLoft(
    [
      { rx: 0.081, rz: 0.104, y: -0.005 },
      { rx: 0.082, rz: 0.105, y: 0.002 },
      { rx: 0.0795, rz: 0.101, y: 0.024 },
      { rx: 0.075, rz: 0.094, y: 0.056 },
      { rx: 0.0705, rz: 0.088, y: 0.070 },
      { rx: 0.0645, rz: 0.081, y: 0.074 }, // crisp outer pork-pie lip
      { rx: 0.055, rz: 0.068, y: 0.066 },  // recessed telescope trench
      { rx: 0.044, rz: 0.054, y: 0.067 },  // inner rise
      { rx: 0.035, rz: 0.044, y: 0.072 },  // flat center plateau
      { rx: 0.001, rz: 0.001, y: 0.073 },
    ],
    segs,
    3,
  );
  const crownMesh = new THREE.Mesh(crownGeo, materials.feltMat);
  crownMesh.name = 'hatCrown';
  group.add(crownMesh);

  // 2. Grosgrain Ribbon Band wrapping the base of the crown (Swatch 1)
  const bandGeo = buildFacetedLoft(
    [
      { rx: 0.0832, rz: 0.1062, y: 0.002 },
      { rx: 0.0808, rz: 0.1028, y: 0.025 },
    ],
    segs,
    4,
  );
  const bandMesh = new THREE.Mesh(bandGeo, materials.ribbonMat);
  bandMesh.name = 'hatRibbonBand';
  group.add(bandMesh);

  // Folded ribbon bow on character's left side (+X, visible in 3/4, Back, and Modular Parts side view)
  const bowGroup = new THREE.Group();
  bowGroup.name = 'hatRibbonBow';
  const bowCenter = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.023, 0.014), materials.ribbonMat);
  const bowLoopFront = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.020, 0.025), materials.ribbonMat);
  bowLoopFront.position.set(-0.001, 0, 0.016);
  bowLoopFront.rotation.y = 0.14;
  const bowLoopBack = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.020, 0.025), materials.ribbonMat);
  bowLoopBack.position.set(-0.001, 0, -0.016);
  bowLoopBack.rotation.y = -0.14;
  bowGroup.add(bowCenter, bowLoopFront, bowLoopBack);
  bowGroup.position.set(0.0825, 0.0135, 0.004);
  group.add(bowGroup);

  // 3. Upturned Stingy Brim (sleek compact stingy brim curving cleanly at rear & sides)
  const brimGeo = buildFacetedLoft(
    [
      { rx: 0.074, rz: 0.095, y: 0.001, curl: 0.0 },
      { rx: 0.082, rz: 0.105, y: 0.002, curl: 0.0 },
      { rx: 0.114, rz: 0.132, y: -0.002, curl: 0.35 },
      { rx: 0.132, rz: 0.148, y: 0.0075, curl: 1.0 },
      { rx: 0.133, rz: 0.149, y: 0.0035, curl: 1.0 },
      { rx: 0.114, rz: 0.132, y: -0.0055, curl: 0.35 },
      { rx: 0.074, rz: 0.095, y: -0.0045, curl: 0.0 },
    ],
    segs,
    3,
    (ring, theta) => {
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const curl = ring.curl ?? 0;
      const sideCurl = 0.0085 * cosT * cosT;
      const backLift = 0.0095 * Math.max(0, -sinT);
      const frontDip = -0.0055 * Math.max(0, sinT);
      return [
        cosT * ring.rx,
        ring.y + curl * (sideCurl + backLift + frontDip),
        sinT * ring.rz,
      ];
    },
  );
  const brimMesh = new THREE.Mesh(brimGeo, materials.feltMat);
  brimMesh.name = 'hatBrim';
  group.add(brimMesh);

  // 4. Dark Underside Interior Cap tucked cleanly inside crown base
  const underCapGeo = new THREE.CircleGeometry(0.079, segs);
  underCapGeo.scale(1.0, 0.101 / 0.079, 1.0);
  underCapGeo.rotateX(Math.PI / 2);
  const underCap = new THREE.Mesh(underCapGeo, materials.brimUnderMat);
  underCap.position.y = -0.001;
  underCap.name = 'hatUnderCap';
  group.add(underCap);

  // Seat snugly on upper forehead matching Turnaround sheet (zero under-brim gap!)
  group.position.set(0, 0.210, -0.012);
  group.rotation.x = 0.028;
  group.scale.setScalar(1.012);

  return group;
}
