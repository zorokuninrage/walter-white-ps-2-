import * as THREE from 'three';
import type { GrabTargetKey, PaletteConfig } from './palettes';
import type { ProceduralTextures } from './textures';

export const BENCH_Y = 0.88;

interface BubbleInstance {
  originX: number;
  originY: number;
  originZ: number;
  radiusSpread: number;
  riseHeight: number;
  speed: number;
  phase: number;
  scale: number;
}

interface VaporWisp {
  sprite: THREE.Sprite;
  originX: number;
  originY: number;
  originZ: number;
  phase: number;
  speed: number;
  drift: number;
}

export interface LabSceneRig {
  roomGroup: THREE.Group;
  propsGroup: THREE.Group;
  vaporGroup: THREE.Group;
  clickProxies: THREE.Object3D[];
  setGrabbedProp: (target: GrabTargetKey) => void;
  setPs2Mode: (enabled: boolean) => void;
  updatePalette: (pal: PaletteConfig, glowStrength: number) => void;
  updateGlow: (glowStrength: number, bloomEnabled: boolean) => void;
  animate: (fxTime: number, vaporEnabled: boolean) => void;
  dispose: () => void;
}

// Scratch objects pre-allocated outside render loop for zero GC
const _dummy = new THREE.Object3D();

export function buildSuperlab3D(
  pal: PaletteConfig,
  textures: ProceduralTextures,
  isSoftwareGl: boolean,
): LabSceneRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const roomGroup = new THREE.Group();
  const superlabRoomGroup = new THREE.Group();
  const ps2OfficeRoomGroup = new THREE.Group();
  roomGroup.add(superlabRoomGroup, ps2OfficeRoomGroup);

  const propsGroup = new THREE.Group();
  const superlabPropsGroup = new THREE.Group();
  const ps2PropsGroup = new THREE.Group();
  propsGroup.add(superlabPropsGroup, ps2PropsGroup);

  const vaporGroup = new THREE.Group();

  // Shared PBR Materials
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#7cdcf2'),
      roughness: 0.06,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.19 : 0.24,
      ior: 1.52,
      thickness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const glassRimMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9beaff'),
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.62,
    }),
  );

  const steelMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5a6d86'),
      roughness: 0.30,
      metalness: 0.85,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.012,
    }),
  );

  const darkIronMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#171e2b'),
      roughness: 0.64,
      metalness: 0.52,
    }),
  );

  const copperPipeMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9c6848'),
      roughness: 0.32,
      metalness: 0.84,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.01,
    }),
  );

  const woodRackMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#5c4132'),
      roughness: 0.76,
      metalness: 0.05,
    }),
  );

  const rubberStopperMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#273040'),
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  const corkMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color('#805430'),
      roughness: 0.92,
      metalness: 0.02,
      bumpMap: textures.corkBump,
      bumpScale: 0.025,
    }),
  );

  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    }),
  );

  const addContactShadow = (parent: THREE.Object3D, rx: number, rz: number, yOffset = 0.008) => {
    const geo = track(new THREE.PlaneGeometry(rx * 2, rz * 2));
    const mesh = new THREE.Mesh(geo, shadowMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = yOffset;
    mesh.renderOrder = 1;
    parent.add(mesh);
  };

  // Dynamic materials that react to palette & glowStrength
  const emissiveLiquidMats: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number }> = [];
  const registerEmissive = (mat: THREE.MeshStandardMaterial, baseIntensity: number) => {
    emissiveLiquidMats.push({ mat, baseIntensity });
    return track(mat);
  };

  const makeLiquidMat = (hex: string, baseEmissive = 0.62) => {
    const baseColor = new THREE.Color(hex).multiplyScalar(0.75);
    return registerEmissive(
      new THREE.MeshStandardMaterial({
        color: baseColor,
        emissive: new THREE.Color(hex),
        emissiveIntensity: baseEmissive,
        roughness: 0.16,
        metalness: 0.04,
        transparent: true,
        opacity: 0.92,
      }),
      baseEmissive,
    );
  };

  // =========================================================================
  // 1. 3D SUPERLAB ARCHITECTURE (Walls, Duct, Pipes, Shelves, Chalkboard, Lamps)
  // =========================================================================
  const wallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.wallAlbedo,
      bumpMap: textures.wallBump,
      bumpScale: 0.02,
      roughness: 0.56,
      metalness: 0.08,
    }),
  );

  const backWall = new THREE.Mesh(track(new THREE.PlaneGeometry(11, 4.2)), wallMat);
  backWall.position.set(0, 1.9, -2.45);
  backWall.receiveShadow = true;
  superlabRoomGroup.add(backWall);

  const sideWallGeo = track(new THREE.PlaneGeometry(6.4, 4.2));
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-4.65, 1.9, 0.5);
  leftWall.rotation.y = Math.PI / 2;
  superlabRoomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(4.65, 1.9, 0.5);
  rightWall.rotation.y = -Math.PI / 2;
  superlabRoomGroup.add(rightWall);

  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.bgLow),
      roughness: 0.72,
      metalness: 0.12,
    }),
  );
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(11, 8)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 0.6);
  superlabRoomGroup.add(floor);

  const ceiling = new THREE.Mesh(track(new THREE.PlaneGeometry(11, 8)), darkIronMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 3.65, 0.6);
  superlabRoomGroup.add(ceiling);

  // Overhead stainless ventilation duct (composite)
  const ductGroup = new THREE.Group();
  const ductMain = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 0.42, 0.58)), steelMat);
  ductMain.position.set(0, 3.32, -2.08);
  ductGroup.add(ductMain);
  for (let dx = -3.6; dx <= 3.6; dx += 1.8) {
    const seam = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.46, 0.62)), darkIronMat);
    seam.position.set(dx, 3.32, -2.08);
    ductGroup.add(seam);
  }
  superlabRoomGroup.add(ductGroup);

  // Twin horizontal industrial pipes (steel + copper) with bolted flange rings
  const pipeGeo = track(new THREE.CylinderGeometry(0.052, 0.052, 9.6, 16));
  pipeGeo.rotateZ(Math.PI / 2);
  const steelPipe = new THREE.Mesh(pipeGeo, steelMat);
  steelPipe.position.set(0, 2.94, -2.28);
  superlabRoomGroup.add(steelPipe);

  const copperPipe = new THREE.Mesh(pipeGeo, copperPipeMat);
  copperPipe.position.set(0, 2.74, -2.28);
  superlabRoomGroup.add(copperPipe);

  const flangeGeo = track(new THREE.CylinderGeometry(0.082, 0.082, 0.07, 16));
  flangeGeo.rotateZ(Math.PI / 2);
  for (let fx = -3.4; fx <= 3.4; fx += 1.7) {
    const f1 = new THREE.Mesh(flangeGeo, darkIronMat);
    f1.position.set(fx, 2.94, -2.28);
    superlabRoomGroup.add(f1);
    const f2 = new THREE.Mesh(flangeGeo, darkIronMat);
    f2.position.set(fx, 2.74, -2.28);
    superlabRoomGroup.add(f2);
  }

  // Left Stainless Reagent Shelving Cabinet + 18 Reagent Bottles + Green Fume Hood LED
  const shelfUnit = new THREE.Group();
  shelfUnit.position.set(-2.72, 0.88, -2.18);
  const cabinetBack = new THREE.Mesh(track(new THREE.BoxGeometry(2.12, 1.78, 0.08)), darkIronMat);
  cabinetBack.position.set(0, 0.92, -0.18);
  shelfUnit.add(cabinetBack);

  const postGeo = track(new THREE.BoxGeometry(0.07, 1.84, 0.42));
  const leftPost = new THREE.Mesh(postGeo, steelMat);
  leftPost.position.set(-1.05, 0.92, 0);
  const rightPost = new THREE.Mesh(postGeo, steelMat);
  rightPost.position.set(1.05, 0.92, 0);
  shelfUnit.add(leftPost, rightPost);

  const topCap = new THREE.Mesh(track(new THREE.BoxGeometry(2.18, 0.08, 0.44)), steelMat);
  topCap.position.set(0, 1.82, 0);
  shelfUnit.add(topCap);

  // Glowing green fume-hood LED
  const ledMat = registerEmissive(
    new THREE.MeshStandardMaterial({
      color: '#38ff9c',
      emissive: '#38ff9c',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
    2.2,
  );
  const led = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 12, 12)), ledMat);
  led.position.set(0.88, 1.68, 0.2);
  shelfUnit.add(led);

  const shelfBoardGeo = track(new THREE.BoxGeometry(2.04, 0.045, 0.38));
  const bottleColors = ['#8c4b20', '#1d5e7a', '#266b4e', '#6e325c', '#996a26', '#264b80'];
  const bottleBodyGeo = track(new THREE.CylinderGeometry(0.068, 0.072, 0.24, 14));
  const bottleNeckGeo = track(new THREE.CylinderGeometry(0.03, 0.036, 0.07, 12));
  const bottleMats = bottleColors.map((c) =>
    track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(c),
        roughness: 0.24,
        metalness: 0.1,
      }),
    ),
  );
  const paperBandMat = track(
    new THREE.MeshStandardMaterial({ color: '#e6dcc2', roughness: 0.85, metalness: 0 }),
  );
  const paperBandGeo = track(new THREE.CylinderGeometry(0.072, 0.073, 0.09, 14));

  [0.24, 0.78, 1.32].forEach((sy, sIdx) => {
    const board = new THREE.Mesh(shelfBoardGeo, steelMat);
    board.position.set(0, sy, 0);
    shelfUnit.add(board);

    for (let b = 0; b < 6; b++) {
      const bx = -0.8 + b * 0.31 + (sIdx % 2) * 0.04;
      const scaleY = 0.82 + ((b * 17 + sIdx * 11) % 5) * 0.11;
      const bGroup = new THREE.Group();
      bGroup.position.set(bx, sy + 0.022, 0.02 + ((b % 2) - 0.5) * 0.06);
      const body = new THREE.Mesh(bottleBodyGeo, bottleMats[(b + sIdx * 2) % bottleMats.length]);
      body.scale.set(1, scaleY, 1);
      body.position.y = 0.12 * scaleY;
      bGroup.add(body);
      const band = new THREE.Mesh(paperBandGeo, paperBandMat);
      band.position.y = 0.13 * scaleY;
      bGroup.add(band);
      const neck = new THREE.Mesh(bottleNeckGeo, darkIronMat);
      neck.position.y = 0.24 * scaleY + 0.03;
      bGroup.add(neck);
      shelfUnit.add(bGroup);
    }
  });
  superlabRoomGroup.add(shelfUnit);

  // Right 3D Chemistry Chalkboard (anchored to back wall)
  const boardGroup = new THREE.Group();
  boardGroup.position.set(2.48, 1.92, -2.35);
  const boardSlate = new THREE.Mesh(
    track(new THREE.PlaneGeometry(2.26, 1.48)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: textures.chalkboard,
        roughness: 0.84,
        metalness: 0.04,
      }),
    ),
  );
  boardSlate.position.z = 0.035;
  boardGroup.add(boardSlate);
  const boardFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.38, 1.6, 0.055)), steelMat);
  boardGroup.add(boardFrame);
  const chalkTray = new THREE.Mesh(track(new THREE.BoxGeometry(2.34, 0.05, 0.14)), darkIronMat);
  chalkTray.position.set(0, -0.82, 0.06);
  boardGroup.add(chalkTray);
  superlabRoomGroup.add(boardGroup);

  // Mid-Back Stainless Steel Distillation Tank + Glowing Level Sight Gauge
  const tankGroup = new THREE.Group();
  tankGroup.position.set(1.06, 0.88, -2.02);
  const tankCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 1.92, 24)), steelMat);
  tankCyl.position.y = 0.96;
  tankGroup.add(tankCyl);
  const tankDome = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
    steelMat,
  );
  tankDome.position.y = 1.92;
  tankGroup.add(tankDome);
  const tankRingGeo = track(new THREE.TorusGeometry(0.25, 0.02, 10, 24));
  tankRingGeo.rotateX(Math.PI / 2);
  [0.35, 1.25, 1.88].forEach((ry) => {
    const ring = new THREE.Mesh(tankRingGeo, darkIronMat);
    ring.position.y = ry;
    tankGroup.add(ring);
  });
  const tankGaugeMat = registerEmissive(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.lampGlow),
      emissive: new THREE.Color(pal.lampGlow),
      emissiveIntensity: 1.9,
      roughness: 0.15,
    }),
    1.9,
  );
  const tankGauge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.028, 0.028, 0.85, 12)), tankGaugeMat);
  tankGauge.position.set(0, 1.12, 0.245);
  tankGroup.add(tankGauge);
  superlabRoomGroup.add(tankGroup);

  // Twin Overhead Suspended Fluorescent Fixtures + Volumetric Light Cones
  const lampTubeMat = registerEmissive(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.lampCore),
      emissive: new THREE.Color(pal.lampGlow),
      emissiveIntensity: 2.6,
      roughness: 0.15,
    }),
    2.6,
  );
  const lampConeMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.lampGlow),
      transparent: true,
      opacity: 0.055,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  [-1.72, 1.72].forEach((lx) => {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 2.74, -0.58);
    // Suspension rods
    const rodGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.92, 8));
    const r1 = new THREE.Mesh(rodGeo, darkIronMat);
    r1.position.set(-0.62, 0.46, 0);
    const r2 = new THREE.Mesh(rodGeo, darkIronMat);
    r2.position.set(0.62, 0.46, 0);
    lamp.add(r1, r2);
    // Metal hood
    const hood = new THREE.Mesh(track(new THREE.BoxGeometry(1.76, 0.09, 0.28)), darkIronMat);
    lamp.add(hood);
    const hoodTrim = new THREE.Mesh(track(new THREE.BoxGeometry(1.82, 0.03, 0.34)), steelMat);
    hoodTrim.position.y = -0.04;
    lamp.add(hoodTrim);
    // Glowing fluorescent tube
    const tube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.026, 0.026, 1.62, 12)), lampTubeMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.y = -0.065;
    lamp.add(tube);
    // Subtle volumetric cone
    const cone = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 1.15, 2.2, 16, 1, true)), lampConeMat);
    cone.position.y = -1.16;
    lamp.add(cone);
    superlabRoomGroup.add(lamp);
  });

  // Left Warm Amber Safety Sconce
  const sconceMat = registerEmissive(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.ambientAccent),
      emissive: new THREE.Color(pal.ambientAccent),
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
    2.2,
  );
  const sconceGroup = new THREE.Group();
  sconceGroup.position.set(-3.55, 2.38, -2.32);
  const sconceMount = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 0.06, 16)), darkIronMat);
  sconceMount.rotation.x = Math.PI / 2;
  sconceGroup.add(sconceMount);
  const sconceBulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.062, 14, 14)), sconceMat);
  sconceBulb.position.z = 0.06;
  sconceGroup.add(sconceBulb);
  superlabRoomGroup.add(sconceGroup);

  // =========================================================================
  // 1B. PS2 OFFICE / SECRET LAB ROOM (Venetian Blinds, Plaster Wall, Tarp, Metal Shelf)
  // =========================================================================
  const ps2PlasterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ps2PlasterWall,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const ps2FrameMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1b1a16',
      roughness: 0.85,
      metalness: 0.08,
    }),
  );
  const ps2BlindsMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ps2Blinds,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const ps2TarpMat = track(
    new THREE.MeshStandardMaterial({
      color: '#5b5b52',
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
    }),
  );
  const ps2ShelfMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#2d2d27',
      roughness: 0.72,
      metalness: 0.22,
    }),
  );

  // Grimy olive-beige plaster back wall & side enclosure
  const ps2BackWall = new THREE.Mesh(track(new THREE.PlaneGeometry(10.5, 4.4)), ps2PlasterMat);
  ps2BackWall.position.set(0, 1.9, -1.96);
  ps2BackWall.receiveShadow = true;
  ps2OfficeRoomGroup.add(ps2BackWall);

  const ps2LeftWall = new THREE.Mesh(track(new THREE.PlaneGeometry(6.4, 4.4)), ps2PlasterMat);
  ps2LeftWall.position.set(-4.2, 1.9, 0.6);
  ps2LeftWall.rotation.y = Math.PI / 2;
  ps2OfficeRoomGroup.add(ps2LeftWall);

  const ps2RightWall = new THREE.Mesh(track(new THREE.PlaneGeometry(6.4, 4.4)), ps2PlasterMat);
  ps2RightWall.position.set(4.2, 1.9, 0.6);
  ps2RightWall.rotation.y = -Math.PI / 2;
  ps2OfficeRoomGroup.add(ps2RightWall);

  const ps2Floor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(10.5, 8)),
    track(new THREE.MeshStandardMaterial({ color: '#2b2a24', roughness: 0.9, metalness: 0 })),
  );
  ps2Floor.rotation.x = -Math.PI / 2;
  ps2Floor.position.set(0, 0, 0.6);
  ps2OfficeRoomGroup.add(ps2Floor);

  const ps2Ceiling = new THREE.Mesh(
    track(new THREE.PlaneGeometry(10.5, 8)),
    track(new THREE.MeshStandardMaterial({ color: '#262520', roughness: 0.95, metalness: 0 })),
  );
  ps2Ceiling.rotation.x = Math.PI / 2;
  ps2Ceiling.position.set(0, 3.6, 0.6);
  ps2OfficeRoomGroup.add(ps2Ceiling);

  // Twin Wide Industrial Windows with Dark Steel Frames & Horizontal Venetian Blinds
  const windowConfigs = [
    { cx: -1.48, w: 1.56 }, // left window bay
    { cx: 0.14, w: 1.58 },  // center-right main window bay behind Heisenberg
    { cx: 1.78, w: 1.56 },  // right continuation bay
  ];
  const winBottomY = 1.24;
  const winTopY = 2.64;
  const winH = winTopY - winBottomY;
  const winMidY = (winBottomY + winTopY) * 0.5;
  const winZ = -1.91;

  windowConfigs.forEach((wc) => {
    const blindsPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(wc.w, winH)), ps2BlindsMat);
    blindsPlane.position.set(wc.cx, winMidY, winZ);
    ps2OfficeRoomGroup.add(blindsPlane);

    // Subtle top headrail box of each Venetian blind
    const headrail = new THREE.Mesh(track(new THREE.BoxGeometry(wc.w + 0.02, 0.055, 0.075)), ps2FrameMat);
    headrail.position.set(wc.cx, winTopY - 0.03, winZ + 0.035);
    ps2OfficeRoomGroup.add(headrail);
  });

  // Heavy dark window sill, header beam, and vertical mullion columns
  const sillBeam = new THREE.Mesh(track(new THREE.BoxGeometry(6.2, 0.11, 0.12)), ps2FrameMat);
  sillBeam.position.set(0.1, winBottomY - 0.03, winZ + 0.04);
  const topBeam = new THREE.Mesh(track(new THREE.BoxGeometry(6.2, 0.12, 0.12)), ps2FrameMat);
  topBeam.position.set(0.1, winTopY + 0.04, winZ + 0.04);
  ps2OfficeRoomGroup.add(sillBeam, topBeam);

  [-2.28, -0.68, 0.96, 2.58].forEach((mx) => {
    const mullion = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, winH + 0.14, 0.11)), ps2FrameMat);
    mullion.position.set(mx, winMidY, winZ + 0.045);
    ps2OfficeRoomGroup.add(mullion);
  });

  // Left Background: Low-Poly Draped Grey Canvas Tarp over Lab Equipment (iconic left corner silhouette!)
  const tarpGroup = new THREE.Group();
  tarpGroup.position.set(-1.46, 0.88, -1.16);
  const tarpGeo = track(new THREE.CylinderGeometry(0.16, 0.58, 0.84, 6, 3));
  tarpGeo.scale(0.84, 1.0, 0.72);
  const tarpPos = tarpGeo.attributes.position;
  for (let i = 0; i < tarpPos.count; i++) {
    const vx = tarpPos.getX(i);
    const vy = tarpPos.getY(i);
    const vz = tarpPos.getZ(i);
    // Angular PS2 cloth folds sloping inward toward desk edge
    const fold = Math.sin(vx * 7.5 + vy * 3.2) * 0.036;
    tarpPos.setXYZ(i, vx + (vy > 0 ? -0.16 : 0.06), vy, vz + fold);
  }
  tarpPos.needsUpdate = true;
  tarpGeo.computeVertexNormals();
  const tarpMesh = new THREE.Mesh(tarpGeo, ps2TarpMat);
  tarpMesh.position.set(0, 0.28, 0);
  tarpGroup.add(tarpMesh);
  ps2OfficeRoomGroup.add(tarpGroup);

  // Right Background: Dark Matte Industrial Metal Shelving Unit (framing far right edge!)
  const ps2ShelfGroup = new THREE.Group();
  ps2ShelfGroup.position.set(1.42, 0.0, -1.16);
  const postHeight = 2.45;
  const shelfPostGeo = track(new THREE.BoxGeometry(0.055, postHeight, 0.055));
  [
    [-0.30, -0.22],
    [0.30, -0.22],
    [-0.30, 0.22],
    [0.30, 0.22],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(shelfPostGeo, ps2ShelfMetalMat);
    post.position.set(px, postHeight * 0.5, pz);
    ps2ShelfGroup.add(post);
  });
  const shelfTierGeo = track(new THREE.BoxGeometry(0.66, 0.048, 0.50));
  [0.78, 1.32, 1.84, 2.32].forEach((sy) => {
    const tier = new THREE.Mesh(shelfTierGeo, ps2ShelfMetalMat);
    tier.position.set(0, sy, 0);
    ps2ShelfGroup.add(tier);
  });
  ps2OfficeRoomGroup.add(ps2ShelfGroup);

  // =========================================================================
  // 2. 3D DARK EPOXY CHEMISTRY WORKBENCH + GLOSSY COLORED REFLECTION POOLS
  // =========================================================================
  const benchTopMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.tableTop).multiplyScalar(0.75),
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
      bumpMap: textures.benchBump,
      bumpScale: 0.008,
      roughnessMap: textures.benchRoughness,
    }),
  );

  const benchEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.tableEdge),
      roughness: 0.36,
      metalness: 0.45,
    }),
  );

  // Authentic PS2 warm weathered wooden desk material (matte diffuse wood planks!)
  const ps2WoodDeskMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.ps2WoodDesk,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  const ps2WoodEdgeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#4c2f1b',
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const benchGroup = new THREE.Group();
  // Slab spans z = -0.34 (behind forearms) to z = +1.36 (front edge) so seated Walter fits cleanly behind it
  const slab = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 0.08, 1.70)), benchTopMat);
  slab.position.set(0, BENCH_Y - 0.04, 0.51);
  slab.receiveShadow = true;
  benchGroup.add(slab);

  // Beveled front & back edge trim
  const trimFront = new THREE.Mesh(track(new THREE.BoxGeometry(6.82, 0.032, 0.03)), benchEdgeMat);
  trimFront.position.set(0, BENCH_Y - 0.016, 1.365);
  const trimBack = new THREE.Mesh(track(new THREE.BoxGeometry(6.82, 0.035, 0.035)), benchEdgeMat);
  trimBack.position.set(0, BENCH_Y - 0.005, -0.34);
  benchGroup.add(trimFront, trimBack);

  // Left & Right underbench cabinet pedestals + recessed front modesty apron (leaving a seated knee-well at x: [-0.9, 0.9]!)
  const leftCabinet = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.8, 1.54)), darkIronMat);
  leftCabinet.position.set(-2.05, 0.4, 0.52);
  const rightCabinet = new THREE.Mesh(track(new THREE.BoxGeometry(2.3, 0.8, 1.54)), darkIronMat);
  rightCabinet.position.set(2.05, 0.4, 0.52);
  const frontModesty = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.78, 0.08)), darkIronMat);
  frontModesty.position.set(0, 0.39, 1.24);
  benchGroup.add(leftCabinet, rightCabinet, frontModesty);

  // Glossy chemical bounce pools on epoxy surface (hidden in PS2 wood desk mode)
  const poolGroup = new THREE.Group();
  const poolDefs = [
    { x: -1.28, z: 0.34, r: 0.44, col: '#2ae8ff' },
    { x: -0.78, z: 0.54, r: 0.34, col: '#ffb638' },
    { x: 0.0, z: 0.62, r: 0.38, col: '#3de8ff' },
    { x: 0.78, z: 0.56, r: 0.36, col: '#00d8ff' },
    { x: 1.28, z: 0.36, r: 0.40, col: '#8b5cf6' },
  ];
  const poolMats: THREE.MeshBasicMaterial[] = [];
  poolDefs.forEach((pd) => {
    const pm = track(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(pd.col),
        map: textures.vaporWisp,
        transparent: true,
        opacity: 0.26,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    poolMats.push(pm);
    const disc = new THREE.Mesh(track(new THREE.PlaneGeometry(pd.r * 2, pd.r * 2)), pm);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(pd.x, BENCH_Y + 0.005, pd.z);
    poolGroup.add(disc);
  });
  benchGroup.add(poolGroup);

  // Grounding shadow on the bench directly under Walter's 3D forearms & hands
  const walterBenchShadow = new THREE.Mesh(track(new THREE.PlaneGeometry(1.18, 0.46)), shadowMat);
  walterBenchShadow.rotation.x = -Math.PI / 2;
  walterBenchShadow.position.set(0, BENCH_Y + 0.004, -0.06);
  benchGroup.add(walterBenchShadow);

  propsGroup.add(benchGroup);

  // =========================================================================
  // 3. COMPOSITE 3–12 PART PROCEDURAL 3D GLASSWARE & LAB PROPS
  // =========================================================================
  const bubbles: BubbleInstance[] = [];
  const registerBubbles = (
    ox: number,
    oy: number,
    oz: number,
    count: number,
    spread: number,
    riseH: number,
  ) => {
    for (let i = 0; i < count; i++) {
      bubbles.push({
        originX: ox,
        originY: oy,
        originZ: oz,
        radiusSpread: spread,
        riseHeight: riseH,
        speed: 0.42 + ((i * 19) % 7) * 0.07,
        phase: (i * 0.23) % 1,
        scale: 0.009 + (i % 3) * 0.005,
      });
    }
  };

  // --- A. HERO CYAN ERLENMEYER FLASK (x = -1.28, z = 0.34) ---
  {
    const g = new THREE.Group();
    g.position.set(-1.28, BENCH_Y, 0.34);
    addContactShadow(g, 0.28, 0.28);

    const outerPts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.20, 0.004),
      new THREE.Vector2(0.235, 0.032),
      new THREE.Vector2(0.225, 0.068),
      new THREE.Vector2(0.072, 0.38),
      new THREE.Vector2(0.070, 0.56),
      new THREE.Vector2(0.088, 0.58),
    ];
    const outerGlass = new THREE.Mesh(track(new THREE.LatheGeometry(outerPts, 28)), glassMat);
    outerGlass.renderOrder = 4;
    outerGlass.castShadow = true;
    g.add(outerGlass);

    const lip = new THREE.Mesh(track(new THREE.TorusGeometry(0.082, 0.011, 10, 24)), glassRimMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.58;
    g.add(lip);

    const liqPts = [
      new THREE.Vector2(0.0, 0.014),
      new THREE.Vector2(0.19, 0.015),
      new THREE.Vector2(0.218, 0.042),
      new THREE.Vector2(0.208, 0.075),
      new THREE.Vector2(0.145, 0.225),
      new THREE.Vector2(0.0, 0.225),
    ];
    const liqMat = makeLiquidMat('#00c8ff', 0.68);
    const liqMesh = new THREE.Mesh(track(new THREE.LatheGeometry(liqPts, 24)), liqMat);
    liqMesh.renderOrder = 2;
    g.add(liqMesh);

    const meniscus = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.145, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#9cf6ff', transparent: true, opacity: 0.65 })),
    );
    meniscus.rotation.x = -Math.PI / 2;
    meniscus.position.y = 0.226;
    meniscus.renderOrder = 3;
    g.add(meniscus);

    // Graduation ticks cone overlay
    const gradMesh = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.125, 0.205, 0.18, 20, 1, true, -0.7, 1.4)),
      track(
        new THREE.MeshBasicMaterial({
          map: textures.graduations,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
        }),
      ),
    );
    gradMesh.position.y = 0.17;
    gradMesh.renderOrder = 5;
    g.add(gradMesh);

    superlabPropsGroup.add(g);
    registerBubbles(-1.28, BENCH_Y + 0.03, 0.34, 9, 0.11, 0.18);
  }

  // --- B. AMBER BEAKER WITH LEANING GLASS STIR ROD (x = -0.78, z = 0.54) ---
  const clickProxies: THREE.Object3D[] = [];
  const invisibleProxyMat = track(new THREE.MeshBasicMaterial({ visible: false }));
  const amberBeakerGroup = new THREE.Group();
  {
    const g = amberBeakerGroup;
    g.position.set(-0.78, BENCH_Y, 0.54);
    addContactShadow(g, 0.18, 0.18);

    const beakerProxy = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.40, 10)), invisibleProxyMat);
    beakerProxy.position.set(-0.78, BENCH_Y + 0.20, 0.54);
    beakerProxy.userData.grabTarget = 'beaker' as GrabTargetKey;
    propsGroup.add(beakerProxy);
    clickProxies.push(beakerProxy);

    const beakerPts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.135, 0.004),
      new THREE.Vector2(0.148, 0.025),
      new THREE.Vector2(0.148, 0.34),
      new THREE.Vector2(0.160, 0.355),
    ];
    const outer = new THREE.Mesh(track(new THREE.LatheGeometry(beakerPts, 26)), glassMat);
    outer.renderOrder = 4;
    outer.castShadow = true;
    g.add(outer);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.156, 0.008, 8, 24)), glassRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.355;
    g.add(rim);

    const liqMat = makeLiquidMat('#ff981a', 0.62);
    const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.136, 0.134, 0.21, 24)), liqMat);
    liq.position.y = 0.118;
    liq.renderOrder = 2;
    g.add(liq);

    const meniscus = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.136, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.6 })),
    );
    meniscus.rotation.x = -Math.PI / 2;
    meniscus.position.y = 0.224;
    meniscus.renderOrder = 3;
    g.add(meniscus);

    // Leaning borosilicate stir rod
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.009, 0.009, 0.48, 10)), glassRimMat);
    rod.position.set(0.04, 0.24, 0.0);
    rod.rotation.z = -0.34;
    rod.renderOrder = 3;
    g.add(rod);

    const grad = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.151, 0.151, 0.24, 20, 1, true, -0.6, 1.2)),
      track(new THREE.MeshBasicMaterial({ map: textures.graduations, transparent: true, opacity: 0.78, depthWrite: false })),
    );
    grad.position.y = 0.18;
    grad.renderOrder = 5;
    g.add(grad);

    superlabPropsGroup.add(g);
    registerBubbles(-0.78, BENCH_Y + 0.03, 0.54, 6, 0.08, 0.17);
  }

  // --- C. HERO PETRI DISH WITH FACETED BLUE CRYSTALS (x = 0.0, z = 0.62) ---
  let crystalGlintSprite: THREE.Sprite;
  {
    const g = new THREE.Group();
    g.position.set(0.0, BENCH_Y, 0.62);
    addContactShadow(g, 0.25, 0.25);

    const crystalProxy = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12)), invisibleProxyMat);
    crystalProxy.position.set(0.0, BENCH_Y + 0.07, 0.62);
    crystalProxy.userData.grabTarget = 'crystal' as GrabTargetKey;
    propsGroup.add(crystalProxy);
    clickProxies.push(crystalProxy);

    const dishPts = [
      new THREE.Vector2(0.0, 0.003),
      new THREE.Vector2(0.215, 0.005),
      new THREE.Vector2(0.222, 0.018),
      new THREE.Vector2(0.222, 0.056),
      new THREE.Vector2(0.212, 0.056),
      new THREE.Vector2(0.212, 0.016),
      new THREE.Vector2(0.0, 0.014),
    ];
    const dish = new THREE.Mesh(track(new THREE.LatheGeometry(dishPts, 32)), glassMat);
    dish.renderOrder = 4;
    g.add(dish);

    const dishRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.218, 0.006, 8, 32)), glassRimMat);
    dishRim.rotation.x = Math.PI / 2;
    dishRim.position.y = 0.056;
    g.add(dishRim);

    const crystalMat = registerEmissive(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#0ab8f0'),
        emissive: new THREE.Color('#00a8ea'),
        emissiveIntensity: 0.62,
        roughness: 0.12,
        metalness: 0.08,
        clearcoat: 1.0,
        flatShading: true,
      }) as unknown as THREE.MeshStandardMaterial,
      0.62,
    );

    const shardGeo = track(new THREE.OctahedronGeometry(0.048, 0));
    const shardDefs = [
      { x: -0.09, y: 0.036, z: 0.015, sx: 1.15, sy: 0.72, sz: 0.95, ry: 0.4, rz: 0.22 },
      { x: -0.01, y: 0.046, z: -0.025, sx: 1.45, sy: 0.95, sz: 1.1, ry: 1.1, rz: -0.18 },
      { x: 0.085, y: 0.038, z: 0.018, sx: 1.2, sy: 0.78, sz: 0.9, ry: -0.7, rz: 0.32 },
      { x: 0.025, y: 0.034, z: 0.068, sx: 0.95, sy: 0.62, sz: 0.85, ry: 0.25, rz: -0.28 },
      { x: -0.055, y: 0.032, z: 0.064, sx: 0.9, sy: 0.58, sz: 0.75, ry: 1.6, rz: 0.15 },
      { x: 0.045, y: 0.035, z: -0.065, sx: 0.88, sy: 0.64, sz: 0.82, ry: -1.2, rz: 0.24 },
    ];
    shardDefs.forEach((sd) => {
      const shard = new THREE.Mesh(shardGeo, crystalMat);
      shard.position.set(sd.x, sd.y, sd.z);
      shard.scale.set(sd.sx, sd.sy, sd.sz);
      shard.rotation.set(0.25, sd.ry, sd.rz);
      shard.castShadow = true;
      g.add(shard);
    });

    // Periodic 4-point anime star glint on hero blue crystal
    const glintMat = track(
      new THREE.SpriteMaterial({
        map: textures.starGlint,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    crystalGlintSprite = new THREE.Sprite(glintMat);
    crystalGlintSprite.position.set(-0.01, 0.105, -0.01);
    crystalGlintSprite.scale.set(0.001, 0.001, 1);
    g.add(crystalGlintSprite);

    superlabPropsGroup.add(g);
  }

  // --- D. SECOND CYAN BEAKER (x = 0.78, z = 0.56) ---
  {
    const g = new THREE.Group();
    g.position.set(0.78, BENCH_Y, 0.56);
    addContactShadow(g, 0.20, 0.20);

    const pts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.148, 0.004),
      new THREE.Vector2(0.162, 0.025),
      new THREE.Vector2(0.162, 0.37),
      new THREE.Vector2(0.176, 0.388),
    ];
    const outer = new THREE.Mesh(track(new THREE.LatheGeometry(pts, 26)), glassMat);
    outer.renderOrder = 4;
    outer.castShadow = true;
    g.add(outer);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.172, 0.008, 8, 24)), glassRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.388;
    g.add(rim);

    const liqMat = makeLiquidMat('#00b8f0', 0.66);
    const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.148, 0.146, 0.215, 24)), liqMat);
    liq.position.y = 0.122;
    liq.renderOrder = 2;
    g.add(liq);

    const meniscus = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.148, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#9cf2ff', transparent: true, opacity: 0.6 })),
    );
    meniscus.rotation.x = -Math.PI / 2;
    meniscus.position.y = 0.231;
    meniscus.renderOrder = 3;
    g.add(meniscus);

    const grad = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.165, 0.165, 0.26, 20, 1, true, -0.6, 1.2)),
      track(new THREE.MeshBasicMaterial({ map: textures.graduations, transparent: true, opacity: 0.78, depthWrite: false })),
    );
    grad.position.y = 0.19;
    grad.renderOrder = 5;
    g.add(grad);

    superlabPropsGroup.add(g);
    registerBubbles(0.78, BENCH_Y + 0.03, 0.56, 7, 0.09, 0.18);
  }

  // --- E. VIOLET ROUND-BOTTOM FLASK ON CORK RING (x = 1.28, z = 0.36) ---
  {
    const g = new THREE.Group();
    g.position.set(1.28, BENCH_Y, 0.36);
    addContactShadow(g, 0.22, 0.22);

    // Textured cork stand ring
    const cork = new THREE.Mesh(track(new THREE.TorusGeometry(0.125, 0.032, 12, 24)), corkMat);
    cork.rotation.x = Math.PI / 2;
    cork.position.y = 0.032;
    cork.castShadow = true;
    g.add(cork);

    // Spherical glass body + neck
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.188, 24, 20)), glassMat);
    bulb.position.y = 0.205;
    bulb.renderOrder = 4;
    g.add(bulb);

    const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.056, 0.06, 0.20, 18, 1, true)), glassMat);
    neck.position.y = 0.46;
    neck.renderOrder = 4;
    g.add(neck);

    // Glowing violet liquid hemisphere inside
    const liqMat = makeLiquidMat('#7c3aed', 0.68);
    const liq = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.176, 24, 14, 0, Math.PI * 2, Math.PI * 0.46, Math.PI * 0.54)),
      liqMat,
    );
    liq.position.y = 0.205;
    liq.renderOrder = 2;
    g.add(liq);

    const meniscus = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.174, 24)),
      track(new THREE.MeshBasicMaterial({ color: '#ddd6fe', transparent: true, opacity: 0.6 })),
    );
    meniscus.rotation.x = -Math.PI / 2;
    meniscus.position.y = 0.228;
    meniscus.renderOrder = 3;
    g.add(meniscus);

    // Tapered rubber stopper
    const stopper = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.05, 0.095, 16)), rubberStopperMat);
    stopper.position.y = 0.58;
    stopper.castShadow = true;
    g.add(stopper);

    superlabPropsGroup.add(g);
    registerBubbles(1.28, BENCH_Y + 0.06, 0.36, 7, 0.09, 0.14);
  }

  // --- F. AMBER REAGENT BOTTLE (CH3NH2 40% AQ) (x = 1.76, z = 0.22) ---
  {
    const g = new THREE.Group();
    g.position.set(1.76, BENCH_Y, 0.22);
    g.rotation.y = -0.35;
    addContactShadow(g, 0.17, 0.17);

    const amberMat = track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#8c4416'),
        roughness: 0.18,
        metalness: 0.06,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
      }),
    );

    const bottlePts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.125, 0.004),
      new THREE.Vector2(0.138, 0.025),
      new THREE.Vector2(0.138, 0.27),
      new THREE.Vector2(0.125, 0.33),
      new THREE.Vector2(0.056, 0.38),
      new THREE.Vector2(0.054, 0.45),
    ];
    const body = new THREE.Mesh(track(new THREE.LatheGeometry(bottlePts, 24)), amberMat);
    body.castShadow = true;
    g.add(body);

    const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.062, 0.062, 0.065, 18)), darkIronMat);
    cap.position.y = 0.475;
    g.add(cap);

    const label = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.140, 0.140, 0.16, 20, 1, true, -0.95, 1.9)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.reagentLabel,
          roughness: 0.82,
          metalness: 0.02,
        }),
      ),
    );
    label.position.y = 0.155;
    g.add(label);

    superlabPropsGroup.add(g);
  }

  // --- G. OPEN CHEMISTRY NOTEBOOK & DROPPER PIPETTE (x = -0.44, z = 0.72) ---
  const benchPipetteGroup = new THREE.Group();
  {
    const g = new THREE.Group();
    g.position.set(-0.44, BENCH_Y, 0.72);
    g.rotation.y = 0.18;
    addContactShadow(g, 0.28, 0.22);

    const cover = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.016, 0.32)), darkIronMat);
    cover.position.y = 0.01;
    g.add(cover);

    const pages = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.43, 0.012, 0.295)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.notebookPages,
          roughness: 0.88,
          metalness: 0,
        }),
      ),
    );
    pages.position.y = 0.024;
    g.add(pages);

    // Glass dropper pipette + crimson rubber squeeze bulb (clickable & transferable to Walter's hand!)
    benchPipetteGroup.position.set(-0.27, 0.018, 0.06);
    benchPipetteGroup.rotation.y = -0.52;
    const tube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.004, 0.22, 10)), glassRimMat);
    tube.rotation.z = Math.PI / 2;
    benchPipetteGroup.add(tube);
    const bulb = new THREE.Mesh(
      track(new THREE.CapsuleGeometry(0.015, 0.036, 6, 10)),
      track(new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.72 })),
    );
    bulb.rotation.z = Math.PI / 2;
    bulb.position.x = -0.125;
    benchPipetteGroup.add(bulb);
    g.add(benchPipetteGroup);

    const pipetteProxy = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.08, 0.14)), invisibleProxyMat);
    pipetteProxy.position.set(-0.71, BENCH_Y + 0.04, 0.78);
    pipetteProxy.userData.grabTarget = 'pipette' as GrabTargetKey;
    propsGroup.add(pipetteProxy);
    clickProxies.push(pipetteProxy);

    superlabPropsGroup.add(g);
  }

  // --- G2. PREMIUM ELECTRONIC ANALYTICAL DIGITAL SCALE (99.10 g LED Readout!) (x = 0.42, z = 0.70) ---
  {
    const scaleG = new THREE.Group();
    scaleG.position.set(0.42, BENCH_Y, 0.70);
    scaleG.rotation.y = -0.22;
    addContactShadow(scaleG, 0.18, 0.20);

    const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.042, 0.28)), darkIronMat);
    chassis.position.y = 0.022;
    chassis.castShadow = true;
    scaleG.add(chassis);

    // Brushed stainless weighing platter
    const panBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.086, 0.092, 0.012, 24)), steelMat);
    panBase.position.set(0, 0.048, -0.024);
    scaleG.add(panBase);

    // Slanted glowing cyan digital readout screen ("99.10 g")
    const lcdCanvas = document.createElement('canvas');
    lcdCanvas.width = 256;
    lcdCanvas.height = 96;
    const lctx = lcdCanvas.getContext('2d')!;
    lctx.fillStyle = '#06141e';
    lctx.fillRect(0, 0, 256, 96);
    lctx.strokeStyle = '#18546e';
    lctx.lineWidth = 4;
    lctx.strokeRect(4, 4, 248, 88);
    lctx.fillStyle = '#38f0ff';
    lctx.font = 'bold 46px "JetBrains Mono", monospace';
    lctx.textAlign = 'right';
    lctx.textBaseline = 'middle';
    lctx.fillText('99.10 g', 238, 48);
    lctx.fillStyle = '#8ef8ff';
    lctx.font = '600 14px "JetBrains Mono", monospace';
    lctx.textAlign = 'left';
    lctx.fillText('PURITY', 16, 26);
    const lcdTex = track(new THREE.CanvasTexture(lcdCanvas));
    lcdTex.colorSpace = THREE.SRGBColorSpace;

    const lcdScreen = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.165, 0.048)),
      track(
        new THREE.MeshStandardMaterial({
          map: lcdTex,
          emissive: '#22e0ff',
          emissiveMap: lcdTex,
          emissiveIntensity: 0.9,
          roughness: 0.18,
        }),
      ),
    );
    lcdScreen.position.set(0, 0.045, 0.102);
    lcdScreen.rotation.x = -Math.PI * 0.36;
    scaleG.add(lcdScreen);

    // Tactile Tare & Power micro-buttons
    ['#22d3ee', '#f59e0b', '#64748b'].forEach((col, bi) => {
      const btn = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.022, 0.008, 0.016)),
        track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 })),
      );
      btn.position.set(-0.048 + bi * 0.048, 0.044, 0.128);
      scaleG.add(btn);
    });

    superlabPropsGroup.add(scaleG);
  }

  // --- G3. BRUSHED STEEL INSTRUMENT TRAY + CRUCIBLE TONGS & SPATULA (x = -0.40, z = 0.28) ---
  {
    const trayG = new THREE.Group();
    trayG.position.set(-0.40, BENCH_Y, 0.28);
    trayG.rotation.y = 0.24;
    addContactShadow(trayG, 0.17, 0.12);

    const trayBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.012, 0.16)), steelMat);
    trayBase.position.y = 0.008;
    trayG.add(trayBase);

    // Metallic crucible tongs resting across tray
    [-0.014, 0.014].forEach((tz) => {
      const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 8)), steelMat);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = tz > 0 ? 0.08 : -0.08;
      arm.position.set(0, 0.018, tz);
      trayG.add(arm);
    });
    const spatula = new THREE.Mesh(track(new THREE.BoxGeometry(0.20, 0.004, 0.014)), steelMat);
    spatula.position.set(0.01, 0.016, 0.045);
    spatula.rotation.y = -0.14;
    trayG.add(spatula);

    superlabPropsGroup.add(trayG);
  }

  // --- H. RETORT STAND, BUNSEN BURNER, ANIMATED FLAME & DISTILLATION COIL (x = -2.02, z = -0.05) ---
  let outerFlameMesh: THREE.Mesh;
  let innerFlameMesh: THREE.Mesh;
  {
    const g = new THREE.Group();
    g.position.set(-2.02, BENCH_Y, -0.05);
    addContactShadow(g, 0.34, 0.28);

    // Heavy cast-iron base plate
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.045, 0.38)), darkIronMat);
    base.position.y = 0.022;
    base.castShadow = true;
    g.add(base);

    // Vertical stainless rod
    const vRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 1.04, 12)), steelMat);
    vRod.position.set(-0.20, 0.54, 0);
    g.add(vRod);

    // Bosshead & clamp arm
    const boss = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.065, 0.055)), darkIronMat);
    boss.position.set(-0.20, 0.66, 0);
    g.add(boss);
    const clampArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 10)), steelMat);
    clampArm.rotation.z = Math.PI / 2;
    clampArm.position.set(-0.06, 0.66, 0);
    g.add(clampArm);

    // Iron ring support under boiling flask
    const ringSupport = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.01, 8, 20)), darkIronMat);
    ringSupport.rotation.x = Math.PI / 2;
    ringSupport.position.set(0.08, 0.38, 0);
    g.add(ringSupport);
    const ringArm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 8)), darkIronMat);
    ringArm.rotation.z = Math.PI / 2;
    ringArm.position.set(-0.10, 0.38, 0);
    g.add(ringArm);

    // Bunsen burner barrel & collar
    const burnerBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.07, 0.035, 16)), darkIronMat);
    burnerBase.position.set(0.08, 0.06, 0);
    g.add(burnerBase);
    const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.024, 0.18, 14)), steelMat);
    barrel.position.set(0.08, 0.16, 0);
    g.add(barrel);

    // Animated dual-cone Bunsen flame
    const outerFlameMat = registerEmissive(
      new THREE.MeshStandardMaterial({
        color: '#38c8ff',
        emissive: '#38d8ff',
        emissiveIntensity: 2.5,
        transparent: true,
        opacity: 0.82,
        roughness: 0.1,
      }),
      2.5,
    );
    outerFlameMesh = new THREE.Mesh(track(new THREE.ConeGeometry(0.032, 0.14, 14)), outerFlameMat);
    outerFlameMesh.position.set(0.08, 0.315, 0);
    g.add(outerFlameMesh);

    const innerFlameMat = registerEmissive(
      new THREE.MeshStandardMaterial({
        color: '#fff5b8',
        emissive: '#ffe98a',
        emissiveIntensity: 3.0,
        roughness: 0.1,
      }),
      3.0,
    );
    innerFlameMesh = new THREE.Mesh(track(new THREE.ConeGeometry(0.016, 0.075, 12)), innerFlameMat);
    innerFlameMesh.position.set(0.08, 0.29, 0);
    g.add(innerFlameMesh);

    // Suspended boiling round-bottom flask
    const boilBulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.135, 22, 18)), glassMat);
    boilBulb.position.set(0.08, 0.51, 0);
    boilBulb.renderOrder = 4;
    g.add(boilBulb);

    const boilNeck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.042, 0.16, 16, 1, true)), glassMat);
    boilNeck.position.set(0.08, 0.71, 0);
    boilNeck.renderOrder = 4;
    g.add(boilNeck);

    const boilStopper = new THREE.Mesh(track(new THREE.CylinderGeometry(0.046, 0.036, 0.06, 14)), rubberStopperMat);
    boilStopper.position.set(0.08, 0.80, 0);
    g.add(boilStopper);

    const boilLiq = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.125, 20, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)),
      makeLiquidMat('#00c8f5', 0.72),
    );
    boilLiq.position.set(0.08, 0.51, 0);
    boilLiq.renderOrder = 2;
    g.add(boilLiq);

    // Curved 3D glass distillation tube arcing cleanly into the Erlenmeyer flask!
    const tubeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, 0.82, 0.0),
      new THREE.Vector3(0.08, 0.99, 0.03),
      new THREE.Vector3(0.42, 0.96, 0.16),
      new THREE.Vector3(0.68, 0.72, 0.34),
      new THREE.Vector3(0.74, 0.52, 0.39),
    ]);
    const distTube = new THREE.Mesh(track(new THREE.TubeGeometry(tubeCurve, 32, 0.016, 10, false)), glassRimMat);
    distTube.renderOrder = 4;
    g.add(distTube);

    superlabPropsGroup.add(g);
    registerBubbles(-1.94, BENCH_Y + 0.40, -0.05, 6, 0.06, 0.11);
  }

  // --- I. 5-SLOT WOODEN TEST TUBE RACK (x = 2.08, z = -0.18) ---
  {
    const g = new THREE.Group();
    g.position.set(2.08, BENCH_Y, -0.18);
    g.rotation.y = -0.42;
    addContactShadow(g, 0.38, 0.16);

    const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.036, 0.17)), woodRackMat);
    plinth.position.y = 0.018;
    plinth.castShadow = true;
    g.add(plinth);

    const upperRail = new THREE.Mesh(track(new THREE.BoxGeometry(0.66, 0.028, 0.15)), woodRackMat);
    upperRail.position.y = 0.24;
    g.add(upperRail);

    const midRail = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.022, 0.12)), darkIronMat);
    midRail.position.y = 0.13;
    g.add(midRail);

    const sidePostGeo = track(new THREE.BoxGeometry(0.038, 0.26, 0.15));
    const lp = new THREE.Mesh(sidePostGeo, woodRackMat);
    lp.position.set(-0.31, 0.13, 0);
    const rp = new THREE.Mesh(sidePostGeo, woodRackMat);
    rp.position.set(0.31, 0.13, 0);
    g.add(lp, rp);

    const tubeColors = ['#38e8ff', '#ffaa33', '#35e88b', '#e84878', '#7c5cff'];
    const tubeGlassGeo = track(new THREE.CapsuleGeometry(0.028, 0.34, 8, 14));
    tubeColors.forEach((col, i) => {
      const tx = -0.22 + i * 0.11;
      const fillH = 0.12 + (i % 3) * 0.048;

      const tGlass = new THREE.Mesh(tubeGlassGeo, glassMat);
      tGlass.position.set(tx, 0.225, 0);
      tGlass.renderOrder = 4;
      g.add(tGlass);

      const tLiq = new THREE.Mesh(
        track(new THREE.CapsuleGeometry(0.022, fillH, 6, 12)),
        makeLiquidMat(col, 0.65),
      );
      tLiq.position.set(tx, 0.06 + fillH * 0.5, 0);
      tLiq.renderOrder = 2;
      g.add(tLiq);
    });

    superlabPropsGroup.add(g);
  }

  // =========================================================================
  // 4. ANIMATED INSTANCED 3D BUBBLES & FLOATING CHEMICAL VAPOR WISPS
  // =========================================================================
  const bubbleMat = track(
    new THREE.MeshBasicMaterial({
      color: '#e8feff',
      transparent: true,
      opacity: 0.78,
    }),
  );
  const bubbleInstanced = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(1, 8, 8)),
    bubbleMat,
    bubbles.length,
  );
  bubbleInstanced.frustumCulled = false;
  bubbleInstanced.renderOrder = 3;
  superlabPropsGroup.add(bubbleInstanced);

  // =========================================================================
  // 3B. AUTHENTIC PS2 CUTSCENE FOREGROUND DESK PROPS (Exact 5-Prop Reference Layout!)
  // =========================================================================
  const ps2GlassMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cfdade',
      roughness: 0.24,
      metalness: 0.06,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const ps2GlassRimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#dce4e6',
      roughness: 0.30,
      metalness: 0.05,
      transparent: true,
      opacity: 0.56,
    }),
  );

  // 1) Front-Left Tall Clear Beaker with Yellow-Amber Liquid + Glass Stir Rod (x = -0.78, z = 0.44)
  const ps2YellowBeaker = new THREE.Group();
  {
    ps2YellowBeaker.position.set(-0.78, BENCH_Y, 0.44);
    addContactShadow(ps2YellowBeaker, 0.16, 0.16);

    const bPts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.116, 0.004),
      new THREE.Vector2(0.124, 0.022),
      new THREE.Vector2(0.124, 0.295),
      new THREE.Vector2(0.134, 0.308),
    ];
    const outer = new THREE.Mesh(track(new THREE.LatheGeometry(bPts, 14)), ps2GlassMat);
    outer.renderOrder = 4;
    ps2YellowBeaker.add(outer);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.130, 0.006, 6, 14)), ps2GlassRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.308;
    ps2YellowBeaker.add(rim);

    // Translucent matte-yellow reagent liquid (classic PS2 look, not neon!)
    const yellowLiqMat = track(
      new THREE.MeshStandardMaterial({
        color: '#c7b044',
        roughness: 0.42,
        metalness: 0.0,
        transparent: true,
        opacity: 0.84,
      }),
    );
    const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.114, 0.113, 0.175, 14)), yellowLiqMat);
    liq.position.y = 0.095;
    liq.renderOrder = 2;
    ps2YellowBeaker.add(liq);

    const meniscus = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.114, 14)),
      track(new THREE.MeshBasicMaterial({ color: '#ddd078', transparent: true, opacity: 0.72 })),
    );
    meniscus.rotation.x = -Math.PI / 2;
    meniscus.position.y = 0.184;
    meniscus.renderOrder = 3;
    ps2YellowBeaker.add(meniscus);

    // Leaning clear glass stir rod tilting up-right out of the yellow beaker
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0085, 0.0085, 0.44, 8)), ps2GlassRimMat);
    rod.position.set(0.025, 0.21, 0.01);
    rod.rotation.z = -0.22;
    rod.renderOrder = 3;
    ps2YellowBeaker.add(rod);

    const ps2BeakerProxy = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.15, 0.35, 8)), invisibleProxyMat);
    ps2BeakerProxy.position.set(-0.78, BENCH_Y + 0.175, 0.44);
    ps2BeakerProxy.userData.grabTarget = 'beaker' as GrabTargetKey;
    ps2PropsGroup.add(ps2BeakerProxy);
    clickProxies.push(ps2BeakerProxy);

    ps2PropsGroup.add(ps2YellowBeaker);
  }

  // 2) Inner-Left Open Handwritten Lab Notebook + Dark Slate Binder Edge (x = -0.44, z = 0.56)
  {
    const nbG = new THREE.Group();
    nbG.position.set(-0.44, BENCH_Y, 0.56);
    nbG.rotation.y = 0.06;
    addContactShadow(nbG, 0.25, 0.18);

    const cover = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.42, 0.014, 0.29)),
      track(new THREE.MeshStandardMaterial({ color: '#27292a', roughness: 0.88, metalness: 0 })),
    );
    cover.position.y = 0.008;
    nbG.add(cover);

    const pages = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.40, 0.014, 0.275)),
      track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.notebookPages,
          roughness: 0.92,
          metalness: 0,
        }),
      ),
    );
    pages.position.y = 0.020;
    nbG.add(pages);

    // Small dark navy calculator/notebook binder tucked behind top-right of open pages
    const binder = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.16, 0.016, 0.18)),
      track(new THREE.MeshStandardMaterial({ color: '#242e42', roughness: 0.82, metalness: 0.04 })),
    );
    binder.position.set(0.14, 0.010, -0.14);
    binder.rotation.y = -0.12;
    nbG.add(binder);

    ps2PropsGroup.add(nbG);
  }

  // 3) Center-Front Low-Poly Glass Crystallizing / Petri Dish Packed with Faceted Blue Crystals (x = 0.0, z = 0.48)
  {
    const dishG = new THREE.Group();
    dishG.position.set(0.0, BENCH_Y, 0.48);
    addContactShadow(dishG, 0.26, 0.24);

    const dishPts = [
      new THREE.Vector2(0.0, 0.003),
      new THREE.Vector2(0.21, 0.005),
      new THREE.Vector2(0.222, 0.018),
      new THREE.Vector2(0.226, 0.068),
      new THREE.Vector2(0.214, 0.068),
      new THREE.Vector2(0.210, 0.018),
      new THREE.Vector2(0.0, 0.014),
    ];
    const dish = new THREE.Mesh(track(new THREE.LatheGeometry(dishPts, 16)), ps2GlassMat);
    dish.renderOrder = 4;
    dishG.add(dish);

    const dishRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.220, 0.007, 6, 16)), ps2GlassRimMat);
    dishRim.rotation.x = Math.PI / 2;
    dishRim.position.y = 0.068;
    dishG.add(dishRim);

    const ps2CrystalLightMat = track(
      new THREE.MeshStandardMaterial({
        color: '#64cceb',
        emissive: '#1e6e94',
        emissiveIntensity: 0.22,
        roughness: 0.34,
        metalness: 0.05,
        flatShading: true,
      }),
    );
    const ps2CrystalDeepMat = track(
      new THREE.MeshStandardMaterial({
        color: '#349ec9',
        emissive: '#124a6e',
        emissiveIntensity: 0.18,
        roughness: 0.38,
        metalness: 0.04,
        flatShading: true,
      }),
    );

    const ps2ShardGeo = track(new THREE.OctahedronGeometry(0.052, 0));
    const ps2Shards = [
      { x: -0.095, y: 0.044, z: 0.01, sx: 1.25, sy: 0.85, sz: 1.0, ry: 0.4, rz: 0.25, light: true },
      { x: -0.015, y: 0.064, z: -0.02, sx: 1.55, sy: 1.12, sz: 1.2, ry: 1.1, rz: -0.18, light: true },
      { x: 0.088, y: 0.048, z: 0.018, sx: 1.32, sy: 0.92, sz: 0.95, ry: -0.7, rz: 0.32, light: false },
      { x: 0.032, y: 0.042, z: 0.072, sx: 1.15, sy: 0.72, sz: 0.92, ry: 0.25, rz: -0.28, light: true },
      { x: -0.058, y: 0.040, z: 0.068, sx: 1.05, sy: 0.68, sz: 0.88, ry: 1.6, rz: 0.18, light: false },
      { x: 0.048, y: 0.048, z: -0.065, sx: 1.08, sy: 0.78, sz: 0.90, ry: -1.2, rz: 0.24, light: true },
      { x: -0.062, y: 0.050, z: -0.055, sx: 1.18, sy: 0.82, sz: 0.92, ry: 0.85, rz: -0.22, light: false },
      { x: 0.125, y: 0.036, z: -0.022, sx: 0.92, sy: 0.65, sz: 0.84, ry: 0.45, rz: 0.35, light: true },
      { x: -0.128, y: 0.035, z: -0.015, sx: 0.90, sy: 0.62, sz: 0.82, ry: -0.5, rz: -0.32, light: false },
    ];
    ps2Shards.forEach((sd) => {
      const shard = new THREE.Mesh(ps2ShardGeo, sd.light ? ps2CrystalLightMat : ps2CrystalDeepMat);
      shard.position.set(sd.x, sd.y, sd.z);
      shard.scale.set(sd.sx, sd.sy, sd.sz);
      shard.rotation.set(0.28, sd.ry, sd.rz);
      shard.castShadow = true;
      dishG.add(shard);
    });

    const ps2CrystalProxy = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 10)), invisibleProxyMat);
    ps2CrystalProxy.position.set(0.0, BENCH_Y + 0.07, 0.48);
    ps2CrystalProxy.userData.grabTarget = 'crystal' as GrabTargetKey;
    ps2PropsGroup.add(ps2CrystalProxy);
    clickProxies.push(ps2CrystalProxy);

    ps2PropsGroup.add(dishG);
  }

  // 4) Inner-Right Matte-Black Digital Pocket Scale (x = 0.45, z = 0.54)
  {
    const scG = new THREE.Group();
    scG.position.set(0.45, BENCH_Y, 0.54);
    scG.rotation.y = -0.12;
    addContactShadow(scG, 0.17, 0.18);

    const scBodyMat = track(new THREE.MeshStandardMaterial({ color: '#1b1d1f', roughness: 0.72, metalness: 0.14 }));
    const scPanMat = track(new THREE.MeshStandardMaterial({ color: '#2e3136', roughness: 0.48, metalness: 0.42 }));

    const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.036, 0.27)), scBodyMat);
    body.position.y = 0.019;
    body.castShadow = true;
    scG.add(body);

    const pan = new THREE.Mesh(track(new THREE.BoxGeometry(0.195, 0.008, 0.175)), scPanMat);
    pan.position.set(0, 0.041, -0.025);
    scG.add(pan);

    const frontTrim = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.22, 0.012, 0.045)),
      track(new THREE.MeshStandardMaterial({ color: '#101214', roughness: 0.65, metalness: 0.1 })),
    );
    frontTrim.position.set(0, 0.038, 0.102);
    scG.add(frontTrim);

    // Subtle tiny dark-grey scale buttons along front edge
    [-0.065, -0.022, 0.022, 0.065].forEach((bx) => {
      const b = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.024, 0.006, 0.016)),
        track(new THREE.MeshStandardMaterial({ color: '#3b4046', roughness: 0.6 })),
      );
      b.position.set(bx, 0.044, 0.105);
      scG.add(b);
    });

    ps2PropsGroup.add(scG);
  }

  // 5) Front-Right Tall Clear Glass Beaker with Pale Icy-Blue Liquid (x = 0.80, z = 0.44)
  {
    const rBeaker = new THREE.Group();
    rBeaker.position.set(0.80, BENCH_Y, 0.44);
    addContactShadow(rBeaker, 0.16, 0.16);

    const bPts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.118, 0.004),
      new THREE.Vector2(0.126, 0.022),
      new THREE.Vector2(0.126, 0.305),
      new THREE.Vector2(0.136, 0.318),
    ];
    const outer = new THREE.Mesh(track(new THREE.LatheGeometry(bPts, 14)), ps2GlassMat);
    outer.renderOrder = 4;
    rBeaker.add(outer);

    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.132, 0.006, 6, 14)), ps2GlassRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.318;
    rBeaker.add(rim);

    const paleBlueLiqMat = track(
      new THREE.MeshStandardMaterial({
        color: '#8da9b5',
        roughness: 0.38,
        metalness: 0.0,
        transparent: true,
        opacity: 0.72,
      }),
    );
    const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.116, 0.115, 0.155, 14)), paleBlueLiqMat);
    liq.position.y = 0.084;
    liq.renderOrder = 2;
    rBeaker.add(liq);

    const meniscus = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.116, 14)),
      track(new THREE.MeshBasicMaterial({ color: '#bfd4dc', transparent: true, opacity: 0.68 })),
    );
    meniscus.rotation.x = -Math.PI / 2;
    meniscus.position.y = 0.162;
    meniscus.renderOrder = 3;
    rBeaker.add(meniscus);

    ps2PropsGroup.add(rBeaker);
  }

  // =========================================================================
  // 4. FLOATING CHEMICAL VAPOR WISPS
  // =========================================================================

  const vaporWisps: VaporWisp[] = [];
  const vaporEmitters = [
    { x: -1.28, y: BENCH_Y + 0.59, z: 0.34, color: '#9cf6ff' },
    { x: -1.94, y: BENCH_Y + 0.84, z: -0.05, color: '#a8f7ff' },
    { x: 0.78, y: BENCH_Y + 0.40, z: 0.56, color: '#82ebff' },
  ];
  vaporEmitters.forEach((em, eIdx) => {
    for (let i = 0; i < 6; i++) {
      const sm = track(
        new THREE.SpriteMaterial({
          map: textures.vaporWisp,
          color: new THREE.Color(em.color),
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      const sp = new THREE.Sprite(sm);
      vaporGroup.add(sp);
      vaporWisps.push({
        sprite: sp,
        originX: em.x,
        originY: em.y,
        originZ: em.z,
        phase: (i / 6 + eIdx * 0.17) % 1,
        speed: 0.22 + (i % 3) * 0.04,
        drift: 0.06 + (i % 3) * 0.025,
      });
    }
  });

  // =========================================================================
  // 5. PALETTE, GLOW & ANIMATION UPDATE HOOKS
  // =========================================================================
  let currentGlowScale = 0.85;
  let currentBloomOn = true;

  const applyGlowIntensities = () => {
    const mult = currentBloomOn ? Math.max(0.15, currentGlowScale) : 0.25;
    for (const item of emissiveLiquidMats) {
      item.mat.emissiveIntensity = item.baseIntensity * mult;
    }
    lampConeMat.opacity = currentBloomOn ? 0.055 * currentGlowScale : 0.01;
    for (const pm of poolMats) {
      pm.opacity = currentBloomOn ? 0.26 * currentGlowScale : 0.08;
    }
  };

  // Subtle drifting atmospheric dust motes catching overhead fluorescent light cones
  const moteCount = 55;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = ((i * 73) % 100) / 100 * 5.2 - 2.6;
    motePositions[i * 3 + 1] = 1.05 + ((i * 41) % 100) / 100 * 1.95;
    motePositions[i * 3 + 2] = ((i * 29) % 100) / 100 * 2.6 - 1.4;
  }
  const moteGeo = track(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = track(
    new THREE.PointsMaterial({
      color: new THREE.Color(pal.lampCore),
      map: textures.vaporWisp,
      size: 0.048,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  dustMotes.frustumCulled = false;
  vaporGroup.add(dustMotes);

  let isPs2Mode = pal.key === 'ps2';
  const applyPs2Mode = (enabled: boolean) => {
    isPs2Mode = enabled;
    ps2OfficeRoomGroup.visible = enabled;
    superlabRoomGroup.visible = !enabled;
    ps2PropsGroup.visible = enabled;
    superlabPropsGroup.visible = !enabled;
    poolGroup.visible = !enabled;
    (slab as THREE.Mesh).material = enabled ? ps2WoodDeskMat : benchTopMat;
    (trimFront as THREE.Mesh).material = enabled ? ps2WoodEdgeMat : benchEdgeMat;
    (trimBack as THREE.Mesh).material = enabled ? ps2WoodEdgeMat : benchEdgeMat;
  };
  applyPs2Mode(isPs2Mode);

  return {
    roomGroup,
    propsGroup,
    vaporGroup,
    clickProxies,
    setGrabbedProp(target: GrabTargetKey) {
      // Seamlessly transfer bench prop into Walter's hand with zero duplication!
      amberBeakerGroup.visible = target !== 'beaker';
      ps2YellowBeaker.visible = target !== 'beaker';
      benchPipetteGroup.visible = target !== 'pipette';
    },
    setPs2Mode(enabled: boolean) {
      applyPs2Mode(enabled);
    },
    updatePalette(nextPal: PaletteConfig, glowStrength: number) {
      currentGlowScale = glowStrength;
      textures.updateWallPalette(nextPal);
      floorMat.color.set(nextPal.bgLow);
      benchTopMat.color.set(nextPal.tableTop).multiplyScalar(0.75);
      benchEdgeMat.color.set(nextPal.tableEdge);
      lampTubeMat.color.set(nextPal.lampCore);
      lampTubeMat.emissive.set(nextPal.lampGlow);
      lampConeMat.color.set(nextPal.lampGlow);
      tankGaugeMat.color.set(nextPal.lampGlow);
      tankGaugeMat.emissive.set(nextPal.lampGlow);
      sconceMat.color.set(nextPal.ambientAccent);
      sconceMat.emissive.set(nextPal.ambientAccent);
      moteMat.color.set(nextPal.lampCore);
      applyGlowIntensities();
    },
    updateGlow(glowStrength: number, bloomEnabled: boolean) {
      currentGlowScale = glowStrength;
      currentBloomOn = bloomEnabled;
      applyGlowIntensities();
    },
    animate(fxTime: number, vaporEnabled: boolean) {
      // Bunsen burner flame flicker
      const flick = Math.sin(fxTime * 22) * 0.14 + Math.cos(fxTime * 37) * 0.06;
      outerFlameMesh.scale.set(1 - flick * 0.25, 1 + flick, 1 - flick * 0.25);
      innerFlameMesh.scale.set(1, 1 + flick * 0.6, 1);

      // Periodic crystal sparkle glint
      const glint = Math.max(0, Math.sin(fxTime * 2.6) - 0.72) / 0.28;
      const gs = 0.001 + glint * 0.26;
      crystalGlintSprite.scale.set(gs, gs, 1);
      crystalGlintSprite.material.rotation = fxTime * 0.5;

      // Rising 3D bubbles via InstancedMesh
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        const p = (fxTime * b.speed + b.phase) % 1;
        const angle = i * 2.4 + fxTime * 1.6;
        const r = b.radiusSpread * (0.25 + (i % 4) * 0.22);
        _dummy.position.set(
          b.originX + Math.cos(angle) * r,
          b.originY + p * b.riseHeight,
          b.originZ + Math.sin(angle) * r,
        );
        const s = b.scale * Math.sin(p * Math.PI);
        _dummy.scale.set(s, s, s);
        _dummy.updateMatrix();
        bubbleInstanced.setMatrixAt(i, _dummy.matrix);
      }
      bubbleInstanced.instanceMatrix.needsUpdate = true;

      // Chemical vapor wisps
      vaporGroup.visible = vaporEnabled;
      if (vaporEnabled) {
        for (let i = 0; i < vaporWisps.length; i++) {
          const w = vaporWisps[i];
          const p = (fxTime * w.speed + w.phase) % 1;
          w.sprite.position.set(
            w.originX + Math.sin(p * 6 + i * 1.9) * w.drift * (0.5 + p),
            w.originY + p * 0.62,
            w.originZ + Math.cos(p * 4.5 + i) * w.drift * 0.4,
          );
          const sc = 0.14 + p * 0.34;
          w.sprite.scale.set(sc, sc, 1);
          w.sprite.material.opacity = Math.sin(p * Math.PI) * 0.24;
        }
        dustMotes.position.y = Math.sin(fxTime * 0.45) * 0.06;
        dustMotes.position.x = Math.cos(fxTime * 0.32) * 0.05;
      }
    },
    dispose() {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
