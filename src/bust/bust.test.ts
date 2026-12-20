import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  HEAD_CROP_HEIGHT,
  MATERIAL_SWATCHES,
  mapEarToUV,
  mapHeadXThetaToU,
  mapHeadYToV,
} from './atlasMap';
import { buildBareHeadGeometry, countGeometryTriangles, evalHeadVertex, HEAD_MORPH_NAMES } from './headGeometry';
import { buildPorkPieHat } from './hatGeometry';
import { buildWireGlasses } from './glassesGeometry';
import { buildJacketBust } from './jacketGeometry';
import { BODY_FLOOR_Y, buildFullBodyRig } from './bodyGeometry';
import { evaluateWalkAndTalkPose, sampleVisemeWeights, textToVisemeTrack } from './lipSync';

test('bare head geometry stays cleanly inside the 500-800 PS2 triangle budget', () => {
  const geo = buildBareHeadGeometry();
  const tris = countGeometryTriangles(geo);
  assert.ok(
    tris >= 500 && tris <= 800,
    `Expected bare head triangles in [500, 800], got ${tris}`,
  );
  geo.dispose();
});

test('bare head vertices, normals, and UVs contain zero NaNs and stay in valid UV bounds', () => {
  const geo = buildBareHeadGeometry();
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;

  assert.equal(pos.count, norm.count);
  assert.equal(pos.count, uv.count);

  for (let i = 0; i < pos.count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)), `Non-finite pos.x at ${i}`);
    assert.ok(Number.isFinite(pos.getY(i)), `Non-finite pos.y at ${i}`);
    assert.ok(Number.isFinite(pos.getZ(i)), `Non-finite pos.z at ${i}`);

    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const nLen = Math.hypot(nx, ny, nz);
    assert.ok(nLen > 0.9 && nLen < 1.1, `Unnormalized normal length ${nLen} at ${i}`);

    const u = uv.getX(i);
    const v = uv.getY(i);
    assert.ok(u >= 0 && u <= 1, `UV u out of range: ${u}`);
    assert.ok(v >= 0 && v <= 1, `UV v out of range: ${v}`);
  }
  geo.dispose();
});

test('head facial landmarks align precisely with cropped UV atlas coordinates', () => {
  // Eye pupils on image_8367095f.png are at y_px=366 -> v = 1 - 366/816 = 0.5515
  const eyeV = mapHeadYToV(0.174);
  const expectedEyeV = 1 - 366 / HEAD_CROP_HEIGHT;
  assert.ok(Math.abs(eyeV - expectedEyeV) < 0.005, `Eye V mismatch: ${eyeV} vs ${expectedEyeV}`);

  // Left & right eye horizontal UV alignment (0.405 and 0.587)
  const leftEyeU = mapHeadXThetaToU(-0.0315, 0.174, -0.35);
  const rightEyeU = mapHeadXThetaToU(0.0315, 0.174, 0.35);
  assert.ok(Math.abs(leftEyeU - 0.405) < 0.01, `Left eye U mismatch: ${leftEyeU}`);
  assert.ok(Math.abs(rightEyeU - 0.587) < 0.01, `Right eye U mismatch: ${rightEyeU}`);

  // Nose bridge projects noticeably forward of eye sockets
  const [, , noseZ] = evalHeadVertex(0.140, 0);
  const [, , eyeZ] = evalHeadVertex(0.174, 0.35);
  assert.ok(noseZ - eyeZ > 0.025, `Nose tip (${noseZ}) should protrude >2.5cm ahead of eye socket (${eyeZ})`);

  // Ear UVs fall inside measured ear islands
  const [lu, lv] = mapEarToUV(-1, 0, 0);
  const [ru, rv] = mapEarToUV(1, 0, 0);
  assert.ok(lu > 0.18 && lu < 0.23, `Left ear U ${lu}`);
  assert.ok(ru > 0.77 && ru < 0.82, `Right ear U ${ru}`);
  assert.ok(lv > 0.45 && lv < 0.55 && rv > 0.45 && rv < 0.55);
});

test('all 5 bottom material swatches occupy disjoint non-overlapping atlas columns', () => {
  const keys = Object.keys(MATERIAL_SWATCHES) as Array<keyof typeof MATERIAL_SWATCHES>;
  assert.equal(keys.length, 5);
  for (let i = 0; i < keys.length; i++) {
    const r = MATERIAL_SWATCHES[keys[i]];
    assert.ok(r.y >= 820, `Swatch ${r.name} must lie below face atlas (y>=820)`);
    assert.ok(r.x + r.w <= 1024 && r.y + r.h <= 1024);
    for (let j = i + 1; j < keys.length; j++) {
      const o = MATERIAL_SWATCHES[keys[j]];
      assert.ok(r.x + r.w <= o.x || o.x + o.w <= r.x, `Swatches ${r.name} and ${o.name} overlap`);
    }
  }
});

test('modular parts assemble as 4 separate named child groups inside one bust group', () => {
  const dummyMat = new THREE.MeshLambertMaterial();
  const bustGroup = new THREE.Group();

  const bareHeadMesh = new THREE.Mesh(buildBareHeadGeometry(), dummyMat);
  bareHeadMesh.name = 'bareHead';
  const hatGroup = buildPorkPieHat({ feltMat: dummyMat, ribbonMat: dummyMat, brimUnderMat: dummyMat });
  const glassesGroup = buildWireGlasses({
    wireMat: dummyMat,
    tipMat: dummyMat,
    lensMat: dummyMat,
    padMat: dummyMat,
  });
  const jacketGroup = buildJacketBust({
    suedeMat: dummyMat,
    oliveShirtMat: dummyMat,
    whiteTeeMat: dummyMat,
    zipperMat: dummyMat,
  });

  bustGroup.add(bareHeadMesh, hatGroup, glassesGroup, jacketGroup);

  assert.equal(bustGroup.children.length, 4);
  assert.deepEqual(
    bustGroup.children.map((c) => c.name),
    ['bareHead', 'porkPieHat', 'wireGlasses', 'jacketBust'],
  );

  // Glasses sit cleanly forward of eyes (z > 0.095)
  assert.ok(glassesGroup.position.z >= 0.10, `Glasses Z ${glassesGroup.position.z} should sit forward of eyes`);

  dummyMat.dispose();
  bustGroup.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      (o as THREE.Mesh).geometry.dispose();
    }
  });
});

test('bare head includes all 5 finite lip-sync morph targets with real jaw drop displacement', () => {
  const geo = buildBareHeadGeometry();
  const morphs = geo.morphAttributes.position;
  assert.ok(morphs && morphs.length === HEAD_MORPH_NAMES.length, 'Expected 5 facial morph targets');

  const basePos = geo.getAttribute('position') as THREE.BufferAttribute;
  const jawAttr = morphs[0] as THREE.BufferAttribute;
  assert.equal(jawAttr.name, 'jawOpen');
  assert.equal(jawAttr.count, basePos.count);

  let maxJawDrop = 0;
  for (let i = 0; i < basePos.count; i++) {
    const dy = basePos.getY(i) - jawAttr.getY(i);
    if (dy > maxJawDrop) maxJawDrop = dy;
    assert.ok(Number.isFinite(jawAttr.getX(i)) && Number.isFinite(jawAttr.getY(i)) && Number.isFinite(jawAttr.getZ(i)));
  }
  assert.ok(maxJawDrop >= 0.012 && maxJawDrop <= 0.032, `Expected realistic jaw drop in [1.2cm, 3.2cm], got ${maxJawDrop}`);
  geo.dispose();
});

test('lip-sync viseme track and walk-and-talk pose animate smoothly across syllables and stride', () => {
  const track = textToVisemeTrack('I am the one who knocks.');
  assert.ok(track.duration > 1.2);
  assert.ok(track.keyframes.length > 10);

  let peakJaw = 0;
  let peakRound = 0;
  for (let t = 0; t < track.duration; t += 0.04) {
    const w = sampleVisemeWeights(track, t, false);
    if (w.jawOpen > peakJaw) peakJaw = w.jawOpen;
    if (w.lipRound > peakRound) peakRound = w.lipRound;
    assert.ok(w.jawOpen >= 0 && w.jawOpen <= 1);
    assert.ok(w.lipRound >= 0 && w.lipRound <= 1);
  }
  assert.ok(peakJaw > 0.65, `Expected strong vowel jaw opening, got ${peakJaw}`);
  assert.ok(peakRound > 0.45, `Expected O/OO rounding, got ${peakRound}`);

  const walkPose = evaluateWalkAndTalkPose(0.35, { walking: true, talking: true, track });
  assert.ok(Math.abs(walkPose.bustOffsetY) > 0.0005 || Math.abs(walkPose.bustOffsetX) > 0.001);
  assert.ok(Math.abs(walkPose.torsoYawY) > 0.005);
  assert.ok(Number.isFinite(walkPose.headPitchX) && Number.isFinite(walkPose.headYawY));
});

test('full-body rig constructs all 10 articulated joints with finite geometry grounded on BODY_FLOOR_Y', () => {
  const dummyMat = new THREE.MeshLambertMaterial();
  const rig = buildFullBodyRig({
    suedeMat: dummyMat,
    cuffMat: dummyMat,
    khakiMat: dummyMat,
    beltMat: dummyMat,
    buckleMat: dummyMat,
    handSkinMat: dummyMat,
    bootSuedeMat: dummyMat,
    bootSoleMat: dummyMat,
  });

  const joints = [
    rig.leftShoulder,
    rig.leftElbow,
    rig.rightShoulder,
    rig.rightElbow,
    rig.leftHip,
    rig.leftKnee,
    rig.leftAnkle,
    rig.rightHip,
    rig.rightKnee,
    rig.rightAnkle,
  ];
  assert.equal(joints.length, 10);
  for (const joint of joints) {
    assert.ok(joint instanceof THREE.Group);
  }

  rig.root.updateMatrixWorld(true);
  let meshCount = 0;
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      meshCount++;
      const geo = (obj as THREE.Mesh).geometry;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const norm = geo.getAttribute('normal') as THREE.BufferAttribute;
      assert.ok(pos.count > 0 && pos.count === norm.count);
      for (let i = 0; i < pos.count; i++) {
        assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)));
        assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
      }
    }
  });
  assert.ok(meshCount >= 12, `Expected articulated body meshes, got ${meshCount}`);

  const box = new THREE.Box3().setFromObject(rig.root);
  assert.ok(
    Math.abs(box.min.y - BODY_FLOOR_Y) <= 0.015,
    `Expected boot soles grounded on BODY_FLOOR_Y (${BODY_FLOOR_Y}), got min.y=${box.min.y}`,
  );

  dummyMat.dispose();
  rig.root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      (o as THREE.Mesh).geometry.dispose();
    }
  });
});

test('walking kinematics drive counter-phase hips/arms, anatomical knee/elbow bends, and grounded boots', () => {
  const track = textToVisemeTrack('Say my name.');
  let sawOppositeHips = false;
  let sawOppositeArms = false;

  for (let t = 0; t < 1.2; t += 0.05) {
    const pose = evaluateWalkAndTalkPose(t, { walking: true, talking: true, track });
    assert.ok(pose.leftKneeX >= -1e-4 && pose.rightKneeX >= -1e-4, `Knees must bend backward (>=0), got L=${pose.leftKneeX}, R=${pose.rightKneeX}`);
    assert.ok(pose.leftElbowX <= 1e-4 && pose.rightElbowX <= 1e-4, `Elbows must bend forward (<=0), got L=${pose.leftElbowX}, R=${pose.rightElbowX}`);
    assert.ok(pose.bustOffsetY <= 0.015 && pose.bustOffsetY >= -0.09, `Expected grounded vertical stride bounce, got ${pose.bustOffsetY}`);
    if (pose.leftHipX * pose.rightHipX < -0.01) sawOppositeHips = true;
    if (pose.leftShoulderX * pose.rightShoulderX < -0.01) sawOppositeArms = true;
  }

  assert.ok(sawOppositeHips, 'Expected hips to swing in opposite phase during walk cycle');
  assert.ok(sawOppositeArms, 'Expected arms to swing in counter-phase during walk cycle');
});

