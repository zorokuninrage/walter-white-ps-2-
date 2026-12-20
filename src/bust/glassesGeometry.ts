import * as THREE from 'three';

export interface GlassesMaterials {
  wireMat: THREE.Material;
  tipMat: THREE.Material;
  lensMat: THREE.Material;
  padMat: THREE.Material;
}

/**
 * Builds Child Mesh Group #2: Modular Thin Wire-Rim Glasses matching Turnaround & Modular Parts sheets.
 * - Sleek rounded-trapezoid metallic wire rims sitting cleanly forward of the eyes
 * - Single thin arched nose bridge + nose pad arms/pads (matches Modular Parts GLASSES)
 * - Thin temple arms extending over the ears with dark brown curved ear hooks
 * - Separate low-poly translucent lenses
 */
export function buildWireGlasses(materials: GlassesMaterials): THREE.Group {
  const group = new THREE.Group();
  group.name = 'wireGlasses';

  function getLensContour(side: 1 | -1): THREE.Vector3[] {
    // Rounded rectangular-trapezoid contour matching Walter White's iconic frames in Modular Parts
    const raw: ReadonlyArray<readonly [number, number]> = [
      [0.0095, 0.0135], // upper inner corner
      [0.0260, 0.0152], // top bar inner-mid
      [0.0442, 0.0148], // top bar outer
      [0.0544, 0.0108], // upper outer corner
      [0.0558, -0.0008], // outer edge mid
      [0.0518, -0.0130], // lower outer curve
      [0.0415, -0.0186], // bottom outer
      [0.0260, -0.0188], // bottom center
      [0.0142, -0.0142], // bottom inner curve
      [0.0085, -0.0045], // inner edge lower
      [0.0078, 0.0066],  // inner edge upper
    ];
    return raw.map(([x, y]) => {
      const dx = x - 0.0295;
      const wrapZ = -0.0068 * Math.pow(dx / 0.029, 2);
      return new THREE.Vector3(side * x, y, wrapZ);
    });
  }

  function makeSegmentBar(
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    radius: number,
    mat: THREE.Material,
  ): THREE.Mesh {
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(radius, radius, len, 5, 1);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p1).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return mesh;
  }

  ([-1, 1] as const).forEach((side) => {
    // 1. Low-poly wire rim
    const rimCurve = new THREE.CatmullRomCurve3(getLensContour(side), true, 'centripetal', 0.35);
    const rimGeo = new THREE.TubeGeometry(rimCurve, 20, 0.00115, 5, true);
    const rimMesh = new THREE.Mesh(rimGeo, materials.wireMat);
    rimMesh.name = side > 0 ? 'glassesRimRight' : 'glassesRimLeft';
    group.add(rimMesh);

    // 2. Translucent flat/slightly-wrapped lens plane
    const pts2D = rimCurve.getPoints(16).map((v) => new THREE.Vector2(v.x, v.y));
    const lensGeo = new THREE.ShapeGeometry(new THREE.Shape(pts2D), 1);
    const pos = lensGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const dx = Math.abs(pos.getX(i)) - 0.0295;
      pos.setZ(i, -0.0068 * Math.pow(dx / 0.029, 2) - 0.0002);
    }
    lensGeo.computeVertexNormals();
    const lensMesh = new THREE.Mesh(lensGeo, materials.lensMat);
    lensMesh.name = side > 0 ? 'glassesLensRight' : 'glassesLensLeft';
    lensMesh.renderOrder = 3;
    group.add(lensMesh);

    // 3. Nose pad arm & tiny translucent pad resting near nose bridge
    const padAnchor = new THREE.Vector3(side * 0.0092, 0.0035, -0.0022);
    const padTip = new THREE.Vector3(side * 0.0072, -0.0015, -0.0095);
    group.add(makeSegmentBar(padAnchor, padTip, 0.00055, materials.wireMat));

    const padGeo = new THREE.OctahedronGeometry(0.0026, 0);
    padGeo.scale(0.5, 1.35, 0.85);
    const padMesh = new THREE.Mesh(padGeo, materials.padMat);
    padMesh.position.copy(padTip);
    group.add(padMesh);

    // 4. Outer endpiece hinge lug
    const lugStart = new THREE.Vector3(side * 0.0546, 0.0092, -0.0062);
    const lugEnd = new THREE.Vector3(side * 0.0626, 0.0092, -0.0095);
    group.add(makeSegmentBar(lugStart, lugEnd, 0.00125, materials.wireMat));

    // 5. Thin wire temple arm running cleanly straight back over the top of the ear attachment
    const wireTempleCurve = new THREE.CatmullRomCurve3([
      lugEnd.clone(),
      new THREE.Vector3(side * 0.0725, 0.0095, -0.040),
      new THREE.Vector3(side * 0.0778, 0.0098, -0.084),
      new THREE.Vector3(side * 0.0772, 0.0092, -0.122),
    ]);
    const wireTemple = new THREE.Mesh(
      new THREE.TubeGeometry(wireTempleCurve, 8, 0.00105, 5, false),
      materials.wireMat,
    );
    group.add(wireTemple);

    // 6. Dark brown acetate temple tip hooking cleanly behind the ear (matching Turnaround SIDE)
    const tipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.0772, 0.0092, -0.122),
      new THREE.Vector3(side * 0.0755, 0.0068, -0.136),
      new THREE.Vector3(side * 0.0732, -0.0038, -0.147),
      new THREE.Vector3(side * 0.0705, -0.0155, -0.153),
    ]);
    const tipMesh = new THREE.Mesh(
      new THREE.TubeGeometry(tipCurve, 6, 0.00165, 5, false),
      materials.tipMat,
    );
    group.add(tipMesh);
  });

  // 7. Single sleek arched nose bridge (matches Turnaround & Modular Parts GLASSES)
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.0092, 0.0098, -0.0022),
    new THREE.Vector3(-0.0042, 0.0120, 0.0005),
    new THREE.Vector3(0.0, 0.0126, 0.0014),
    new THREE.Vector3(0.0042, 0.0120, 0.0005),
    new THREE.Vector3(0.0092, 0.0098, -0.0022),
  ]);
  const bridgeMesh = new THREE.Mesh(
    new THREE.TubeGeometry(bridgeCurve, 8, 0.0011, 5, false),
    materials.wireMat,
  );
  bridgeMesh.name = 'glassesBridge';
  group.add(bridgeMesh);

  // Positioned cleanly forward of eyes & below eyebrows matching Turnaround FRONT & SIDE
  group.position.set(0, 0.1655, 0.1032);

  return group;
}
