import * as THREE from 'three';
import { PALETTES } from '../lab/palettes';
import { createProceduralTextures } from '../lab/textures';
import { BODY_FLOOR_Y } from './bodyGeometry';
import type { SceneryMode, TextureFilterMode } from './types';

export interface LabSceneryRig {
  root: THREE.Group;
  characterShadow: THREE.Mesh;
  setMode: (mode: SceneryMode) => void;
  setFilterMode: (mode: TextureFilterMode) => void;
  animate: (timeSec: number) => void;
  dispose: () => void;
}

/**
 * Generates an authentic low-poly PS2 tiled/concrete lab floor texture.
 */
function createLabFloorTexture(isDarkSuperlab: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = isDarkSuperlab ? '#141c28' : '#3d3b33';
  ctx.fillRect(0, 0, 256, 256);

  let seed = isDarkSuperlab ? 6121 : 3881;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Subtle tile checker tonal variation
  const tile = 64;
  for (let ty = 0; ty < 256; ty += tile) {
    for (let tx = 0; tx < 256; tx += tile) {
      const alt = ((tx / tile + ty / tile) % 2) === 0;
      ctx.fillStyle = isDarkSuperlab
        ? alt ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'
        : alt ? 'rgba(220,210,180,0.045)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(tx + 2, ty + 2, tile - 4, tile - 4);
    }
  }
  // Gritty PS2 concrete wear speckles
  for (let i = 0; i < 1600; i++) {
    const x = Math.floor(rand() * 256);
    const y = Math.floor(rand() * 256);
    ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(200,195,175,0.07)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Grout seams
  ctx.strokeStyle = isDarkSuperlab ? 'rgba(65, 110, 150, 0.25)' : 'rgba(22, 21, 18, 0.42)';
  ctx.lineWidth = 2;
  for (let p = 0; p <= 256; p += tile) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(256, p);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Restores the iconic Breaking Bad PS2 Secret Lab / Superlab scenery grounded precisely
 * at `BODY_FLOOR_Y = -1.36` around an open walkable central floor so full-body Heisenberg
 * stands and walks cleanly unobstructed while framed by his signature lab equipment.
 */
export function buildLabScenery(maxAnisotropy: number): LabSceneryRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const textures = track(createProceduralTextures(PALETTES.night, maxAnisotropy));
  const ps2FloorTex = track(createLabFloorTexture(false));
  const superFloorTex = track(createLabFloorTexture(true));

  const filterableTextures: THREE.CanvasTexture[] = [
    textures.ps2PlasterWall,
    textures.ps2Blinds,
    textures.ps2WoodDesk,
    textures.wallAlbedo,
    textures.chalkboard,
    textures.reagentLabel,
    textures.notebookPages,
    ps2FloorTex,
    superFloorTex,
  ];

  const root = new THREE.Group();
  root.name = 'labSceneryRoot';

  const labGroup = new THREE.Group();
  labGroup.name = 'labRoomAndProps';
  labGroup.position.set(0, BODY_FLOOR_Y, 0); // Everything inside uses local y=0 as the exact floor plane!
  root.add(labGroup);

  // Soft radial contact shadow directly beneath Heisenberg's boots (works in all 3 modes!)
  const charShadowGeo = track(new THREE.PlaneGeometry(0.95, 0.85));
  charShadowGeo.rotateX(-Math.PI / 2);
  const charShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  const characterShadow = new THREE.Mesh(charShadowGeo, charShadowMat);
  characterShadow.position.set(0, BODY_FLOOR_Y + 0.008, 0.02);
  characterShadow.renderOrder = 1;
  characterShadow.name = 'characterFloorShadow';
  root.add(characterShadow);

  // ---------------------------------------------------------------------------
  // AUTHENTIC MATTE PS2 LAMBERT MATERIALS (Switchable between PS2 Office Lab & Superlab)
  // ---------------------------------------------------------------------------
  const plasterWallMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: textures.ps2PlasterWall }));
  const ceramicWallMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: textures.wallAlbedo }));
  const ps2FloorMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: ps2FloorTex }));
  const superFloorMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: superFloorTex }));
  const ceilingMat = track(new THREE.MeshLambertMaterial({ color: 0x262520 }));
  const frameDarkMat = track(new THREE.MeshLambertMaterial({ color: 0x1b1c1a, flatShading: true }));
  const steelMat = track(new THREE.MeshLambertMaterial({ color: 0x5c6874, flatShading: true }));
  const copperMat = track(new THREE.MeshLambertMaterial({ color: 0x8e5d3e, flatShading: true }));
  const blindsMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: textures.ps2Blinds }));
  const woodDeskMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: textures.ps2WoodDesk }));
  const woodEdgeMat = track(new THREE.MeshLambertMaterial({ color: 0x4b2f1c, flatShading: true }));
  const epoxyDeskMat = track(new THREE.MeshLambertMaterial({ color: 0x1c2534, flatShading: true }));
  const tarpMat = track(new THREE.MeshLambertMaterial({ color: 0x5e5f56, flatShading: true }));
  const shelfMetalMat = track(new THREE.MeshLambertMaterial({ color: 0x313430, flatShading: true }));
  const glassMat = track(
    new THREE.MeshLambertMaterial({
      color: 0xd0e2ea,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const glassRimMat = track(
    new THREE.MeshLambertMaterial({
      color: 0xe2eef2,
      transparent: true,
      opacity: 0.62,
    }),
  );
  const crystalLightMat = track(
    new THREE.MeshLambertMaterial({
      color: 0x62cceb,
      emissive: 0x134e6e,
      emissiveIntensity: 0.25,
      flatShading: true,
    }),
  );
  const crystalDeepMat = track(
    new THREE.MeshLambertMaterial({
      color: 0x2e98c4,
      emissive: 0x0c344f,
      emissiveIntensity: 0.22,
      flatShading: true,
    }),
  );
  const yellowLiqMat = track(
    new THREE.MeshLambertMaterial({
      color: 0xc9b142,
      transparent: true,
      opacity: 0.86,
    }),
  );
  const blueLiqMat = track(
    new THREE.MeshLambertMaterial({
      color: 0x7da4b8,
      transparent: true,
      opacity: 0.78,
    }),
  );
  const lampTubeMat = track(
    new THREE.MeshLambertMaterial({
      color: 0xf4ecd8,
      emissive: 0xded2b2,
      emissiveIntensity: 0.75,
    }),
  );
  const flameOuterMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x42d4ff,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const flameInnerMat = track(new THREE.MeshBasicMaterial({ color: 0xfff0a8 }));

  const propShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
  );
  const addPropShadow = (parent: THREE.Object3D, rx: number, rz: number, y = 0.008) => {
    const g = track(new THREE.PlaneGeometry(rx * 2, rz * 2));
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, propShadowMat);
    m.position.y = y;
    m.renderOrder = 1;
    parent.add(m);
  };

  // ===========================================================================
  // 1. WALKABLE LAB ARCHITECTURE (Floor, Walls, Venetian Blinds, Duct, Pipes)
  // ===========================================================================
  const roomW = 9.6;
  const roomD = 8.4;
  const roomH = 3.8;
  const backWallZ = -2.75;

  const floorMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(roomW, roomD)), ps2FloorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.set(0, 0, 1.0);
  labGroup.add(floorMesh);

  const ceilingMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(roomW, roomD)), ceilingMat);
  ceilingMesh.rotation.x = Math.PI / 2;
  ceilingMesh.position.set(0, roomH, 1.0);
  labGroup.add(ceilingMesh);

  const backWall = new THREE.Mesh(track(new THREE.PlaneGeometry(roomW, roomH)), plasterWallMat);
  backWall.position.set(0, roomH * 0.5, backWallZ);
  labGroup.add(backWall);

  const sideWallGeo = track(new THREE.PlaneGeometry(roomD, roomH));
  const leftWall = new THREE.Mesh(sideWallGeo, plasterWallMat);
  leftWall.position.set(-roomW * 0.5, roomH * 0.5, 1.0);
  leftWall.rotation.y = Math.PI / 2;
  labGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, plasterWallMat);
  rightWall.position.set(roomW * 0.5, roomH * 0.5, 1.0);
  rightWall.rotation.y = -Math.PI / 2;
  labGroup.add(rightWall);

  // Baseboard kick strip along back wall
  const baseboard = new THREE.Mesh(track(new THREE.BoxGeometry(roomW, 0.14, 0.06)), frameDarkMat);
  baseboard.position.set(0, 0.07, backWallZ + 0.03);
  labGroup.add(baseboard);

  // Iconic PS2 Horizontal Venetian Blind Windows along back wall (visible in PS2 Lab mode)
  const blindsWindowGroup = new THREE.Group();
  const winBottomY = 1.28;
  const winTopY = 2.68;
  const winH = winTopY - winBottomY;
  const winMidY = (winBottomY + winTopY) * 0.5;
  const winZ = backWallZ + 0.04;

  [-1.62, 0.0, 1.62].forEach((cx) => {
    const blindPane = new THREE.Mesh(track(new THREE.PlaneGeometry(1.52, winH)), blindsMat);
    blindPane.position.set(cx, winMidY, winZ);
    blindsWindowGroup.add(blindPane);

    const headrail = new THREE.Mesh(track(new THREE.BoxGeometry(1.56, 0.06, 0.08)), frameDarkMat);
    headrail.position.set(cx, winTopY - 0.03, winZ + 0.03);
    blindsWindowGroup.add(headrail);
  });
  const sillBeam = new THREE.Mesh(track(new THREE.BoxGeometry(5.12, 0.10, 0.12)), frameDarkMat);
  sillBeam.position.set(0, winBottomY - 0.04, winZ + 0.04);
  const topBeam = new THREE.Mesh(track(new THREE.BoxGeometry(5.12, 0.11, 0.12)), frameDarkMat);
  topBeam.position.set(0, winTopY + 0.04, winZ + 0.04);
  blindsWindowGroup.add(sillBeam, topBeam);
  [-2.42, -0.81, 0.81, 2.42].forEach((mx) => {
    const mullion = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, winH + 0.14, 0.11)), frameDarkMat);
    mullion.position.set(mx, winMidY, winZ + 0.045);
    blindsWindowGroup.add(mullion);
  });
  labGroup.add(blindsWindowGroup);

  // Overhead Stainless Ventilation Duct + Twin Industrial Pipes (Steel + Copper)
  const ductMain = new THREE.Mesh(track(new THREE.BoxGeometry(9.4, 0.36, 0.52)), steelMat);
  ductMain.position.set(0, 3.36, backWallZ + 0.30);
  labGroup.add(ductMain);
  for (let dx = -3.6; dx <= 3.6; dx += 1.8) {
    const seam = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.40, 0.56)), frameDarkMat);
    seam.position.set(dx, 3.36, backWallZ + 0.30);
    labGroup.add(seam);
  }
  const pipeGeo = track(new THREE.CylinderGeometry(0.046, 0.046, 9.4, 10));
  pipeGeo.rotateZ(Math.PI / 2);
  const steelPipe = new THREE.Mesh(pipeGeo, steelMat);
  steelPipe.position.set(0, 3.00, backWallZ + 0.14);
  const copperPipe = new THREE.Mesh(pipeGeo, copperMat);
  copperPipe.position.set(0, 2.84, backWallZ + 0.14);
  labGroup.add(steelPipe, copperPipe);

  // Twin Overhead Hanging Industrial Shop Lamps
  [-1.55, 1.55].forEach((lx) => {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 3.02, -0.65);
    const rodGeo = track(new THREE.CylinderGeometry(0.014, 0.014, 0.78, 6));
    const r1 = new THREE.Mesh(rodGeo, frameDarkMat);
    r1.position.set(-0.52, 0.39, 0);
    const r2 = new THREE.Mesh(rodGeo, frameDarkMat);
    r2.position.set(0.52, 0.39, 0);
    const hood = new THREE.Mesh(track(new THREE.BoxGeometry(1.48, 0.08, 0.26)), frameDarkMat);
    const tube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.024, 0.024, 1.36, 8)), lampTubeMat);
    tube.rotation.z = Math.PI / 2;
    tube.position.y = -0.055;
    lamp.add(r1, r2, hood, tube);
    labGroup.add(lamp);
  });

  // ===========================================================================
  // 2. LEFT CHEMISTRY WORKBENCH + ICONIC 5 LAB PROPS + DRAPED TARP
  // ===========================================================================
  const benchStation = new THREE.Group();
  benchStation.position.set(-1.68, 0, -1.32);
  benchStation.rotation.y = 0.26;
  labGroup.add(benchStation);

  const benchH = 0.86;
  const benchW = 1.92;
  const benchD = 0.88;
  addPropShadow(benchStation, 1.08, 0.56, 0.008);

  const benchSlab = new THREE.Mesh(track(new THREE.BoxGeometry(benchW, 0.075, benchD)), woodDeskMat);
  benchSlab.position.set(0, benchH - 0.0375, 0);
  benchStation.add(benchSlab);

  const benchTrim = new THREE.Mesh(track(new THREE.BoxGeometry(benchW + 0.02, 0.034, 0.028)), woodEdgeMat);
  benchTrim.position.set(0, benchH - 0.02, benchD * 0.5 + 0.01);
  benchStation.add(benchTrim);

  // Sturdy industrial legs + lower shelf under workbench
  const legGeo = track(new THREE.BoxGeometry(0.07, benchH - 0.06, 0.07));
  [
    [-benchW * 0.45, -benchD * 0.42],
    [benchW * 0.45, -benchD * 0.42],
    [-benchW * 0.45, benchD * 0.42],
    [benchW * 0.45, benchD * 0.42],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, frameDarkMat);
    leg.position.set(lx, (benchH - 0.06) * 0.5, lz);
    benchStation.add(leg);
  });
  const underShelf = new THREE.Mesh(track(new THREE.BoxGeometry(benchW - 0.14, 0.035, benchD - 0.14)), shelfMetalMat);
  underShelf.position.set(0, 0.22, 0);
  benchStation.add(underShelf);

  // Prop A: Hero Glass Crystallizing Dish Packed with Faceted Blue Crystals (center-right of bench)
  {
    const dishG = new THREE.Group();
    dishG.position.set(0.24, benchH, 0.08);
    addPropShadow(dishG, 0.21, 0.21, 0.004);
    const dishPts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.18, 0.004),
      new THREE.Vector2(0.19, 0.016),
      new THREE.Vector2(0.19, 0.056),
      new THREE.Vector2(0.18, 0.056),
      new THREE.Vector2(0.178, 0.015),
      new THREE.Vector2(0.0, 0.012),
    ];
    dishG.add(new THREE.Mesh(track(new THREE.LatheGeometry(dishPts, 12)), glassMat));
    const rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.185, 0.006, 6, 12)), glassRimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.056;
    dishG.add(rim);

    const shardGeo = track(new THREE.OctahedronGeometry(0.044, 0));
    [
      { x: -0.075, y: 0.038, z: 0.01, s: [1.2, 0.85, 1.0], r: [0.3, 0.5, 0.2], l: true },
      { x: 0.0, y: 0.054, z: -0.015, s: [1.45, 1.05, 1.1], r: [0.2, 1.1, -0.2], l: true },
      { x: 0.074, y: 0.040, z: 0.015, s: [1.2, 0.85, 0.9], r: [0.25, -0.7, 0.3], l: false },
      { x: 0.025, y: 0.034, z: 0.060, s: [1.0, 0.7, 0.85], r: [0.3, 0.2, -0.25], l: true },
      { x: -0.050, y: 0.034, z: 0.055, s: [0.95, 0.65, 0.8], r: [0.2, 1.5, 0.15], l: false },
      { x: -0.045, y: 0.042, z: -0.050, s: [1.05, 0.78, 0.85], r: [0.25, 0.9, -0.2], l: false },
    ].forEach((sd) => {
      const shard = new THREE.Mesh(shardGeo, sd.l ? crystalLightMat : crystalDeepMat);
      shard.position.set(sd.x, sd.y, sd.z);
      shard.scale.set(sd.s[0], sd.s[1], sd.s[2]);
      shard.rotation.set(sd.r[0], sd.r[1], sd.r[2]);
      dishG.add(shard);
    });
    benchStation.add(dishG);
  }

  // Prop B: Yellow Beaker + Stir Rod (left of bench)
  {
    const bG = new THREE.Group();
    bG.position.set(-0.62, benchH, 0.04);
    addPropShadow(bG, 0.15, 0.15, 0.004);
    const pts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.105, 0.004),
      new THREE.Vector2(0.114, 0.02),
      new THREE.Vector2(0.114, 0.275),
      new THREE.Vector2(0.124, 0.288),
    ];
    bG.add(new THREE.Mesh(track(new THREE.LatheGeometry(pts, 12)), glassMat));
    const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.104, 0.103, 0.16, 12)), yellowLiqMat);
    liq.position.y = 0.088;
    bG.add(liq);
    const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.40, 6)), glassRimMat);
    rod.position.set(0.02, 0.19, 0.0);
    rod.rotation.z = -0.22;
    bG.add(rod);
    benchStation.add(bG);
  }

  // Prop C: Open Handwritten Lab Notebook (front-left of bench)
  {
    const nbG = new THREE.Group();
    nbG.position.set(-0.22, benchH, 0.18);
    nbG.rotation.y = 0.10;
    const cover = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.014, 0.26)), frameDarkMat);
    cover.position.y = 0.008;
    const pages = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.36, 0.014, 0.245)),
      track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: textures.notebookPages })),
    );
    pages.position.y = 0.020;
    nbG.add(cover, pages);
    benchStation.add(nbG);
  }

  // Prop D: Matte-Black Digital Pocket Scale + Icy-Blue Beaker (right side of bench)
  {
    const scG = new THREE.Group();
    scG.position.set(0.64, benchH, 0.18);
    scG.rotation.y = -0.18;
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.034, 0.24)), frameDarkMat);
    body.position.y = 0.017;
    const pan = new THREE.Mesh(track(new THREE.BoxGeometry(0.175, 0.008, 0.155)), steelMat);
    pan.position.set(0, 0.038, -0.02);
    scG.add(body, pan);
    benchStation.add(scG);

    const rB = new THREE.Group();
    rB.position.set(0.64, benchH, -0.18);
    const pts = [
      new THREE.Vector2(0.0, 0.002),
      new THREE.Vector2(0.105, 0.004),
      new THREE.Vector2(0.114, 0.02),
      new THREE.Vector2(0.114, 0.285),
      new THREE.Vector2(0.124, 0.298),
    ];
    rB.add(new THREE.Mesh(track(new THREE.LatheGeometry(pts, 12)), glassMat));
    const liq = new THREE.Mesh(track(new THREE.CylinderGeometry(0.104, 0.103, 0.145, 12)), blueLiqMat);
    liq.position.y = 0.080;
    rB.add(liq);
    benchStation.add(rB);
  }

  // Prop E: Retort Stand, Boiling Flask & Flickering Bunsen Burner (back-left of bench)
  let outerFlame: THREE.Mesh;
  let innerFlame: THREE.Mesh;
  {
    const retG = new THREE.Group();
    retG.position.set(-0.24, benchH, -0.22);
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.034, 0.26)), frameDarkMat);
    base.position.y = 0.017;
    const vRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.014, 0.014, 0.78, 8)), steelMat);
    vRod.position.set(-0.12, 0.40, 0);
    const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.020, 0.16, 8)), steelMat);
    barrel.position.set(0.06, 0.11, 0);
    outerFlame = new THREE.Mesh(track(new THREE.ConeGeometry(0.026, 0.11, 8)), flameOuterMat);
    outerFlame.position.set(0.06, 0.24, 0);
    innerFlame = new THREE.Mesh(track(new THREE.ConeGeometry(0.013, 0.06, 6)), flameInnerMat);
    innerFlame.position.set(0.06, 0.22, 0);
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 12, 10)), glassMat);
    bulb.position.set(0.06, 0.42, 0);
    const boilLiq = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.10, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)),
      crystalLightMat,
    );
    boilLiq.position.set(0.06, 0.42, 0);
    retG.add(base, vRod, barrel, outerFlame, innerFlame, bulb, boilLiq);
    benchStation.add(retG);
  }

  // Draped Low-Poly Grey Canvas Tarp over Equipment Stack (far left corner)
  {
    const tarpG = new THREE.Group();
    tarpG.position.set(-2.95, 0, -2.05);
    addPropShadow(tarpG, 0.65, 0.55, 0.008);
    const tarpGeo = track(new THREE.CylinderGeometry(0.22, 0.62, 1.18, 7, 3));
    tarpGeo.scale(0.95, 1.0, 0.78);
    const pos = tarpGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      pos.setXYZ(i, vx + (vy > 0 ? -0.10 : 0.04), vy, vz + Math.sin(vx * 7 + vy * 3) * 0.04);
    }
    pos.needsUpdate = true;
    tarpGeo.computeVertexNormals();
    const tarp = new THREE.Mesh(tarpGeo, tarpMat);
    tarp.position.y = 0.59;
    tarpG.add(tarp);
    labGroup.add(tarpG);
  }

  // ===========================================================================
  // 3. RIGHT SIDE: INDUSTRIAL SHELVING, CHALKBOARD, DISTILLATION TANK & DRUMS
  // ===========================================================================
  // Chemistry Chalkboard mounted on back-right wall (visible in both Lab & Superlab!)
  {
    const boardG = new THREE.Group();
    boardG.position.set(2.35, 1.98, backWallZ + 0.06);
    const slate = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.96, 1.28)),
      track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: textures.chalkboard })),
    );
    slate.position.z = 0.032;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(2.06, 1.38, 0.05)), steelMat);
    const tray = new THREE.Mesh(track(new THREE.BoxGeometry(2.02, 0.045, 0.12)), frameDarkMat);
    tray.position.set(0, -0.71, 0.05);
    boardG.add(frame, slate, tray);
    labGroup.add(boardG);
  }

  // Industrial Metal Reagent Shelving Unit (right flank, framed beside Heisenberg!)
  {
    const shelfG = new THREE.Group();
    shelfG.position.set(1.95, 0, -1.55);
    shelfG.rotation.y = -0.28;
    addPropShadow(shelfG, 0.75, 0.42, 0.008);

    const postH = 2.15;
    const postGeo = track(new THREE.BoxGeometry(0.05, postH, 0.05));
    [
      [-0.56, -0.26],
      [0.56, -0.26],
      [-0.56, 0.26],
      [0.56, 0.26],
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(postGeo, shelfMetalMat);
      p.position.set(px, postH * 0.5, pz);
      shelfG.add(p);
    });
    const tierGeo = track(new THREE.BoxGeometry(1.18, 0.04, 0.56));
    const bottleGeo = track(new THREE.CylinderGeometry(0.058, 0.062, 0.22, 8));
    const bottleMats = [0x8c4b20, 0x265c78, 0x35644a, 0x996a26, 0x5c3652].map((hex) =>
      track(new THREE.MeshLambertMaterial({ color: hex, flatShading: true })),
    );
    [0.42, 0.96, 1.50, 2.02].forEach((sy, sIdx) => {
      const tier = new THREE.Mesh(tierGeo, shelfMetalMat);
      tier.position.set(0, sy, 0);
      shelfG.add(tier);

      if (sIdx < 3) {
        for (let b = 0; b < 4; b++) {
          const bottle = new THREE.Mesh(bottleGeo, bottleMats[(b + sIdx * 2) % bottleMats.length]);
          const hScale = 0.85 + ((b * 3 + sIdx) % 3) * 0.14;
          bottle.scale.set(1, hScale, 1);
          bottle.position.set(-0.36 + b * 0.24, sy + 0.02 + 0.11 * hScale, ((b % 2) - 0.5) * 0.08);
          shelfG.add(bottle);
        }
      }
    });

    // Hero Amber Methylamine Reagent Bottle (CH3NH2 40% AQ) on mid shelf
    const methG = new THREE.Group();
    methG.position.set(-0.34, 0.98, 0.14);
    const methBody = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.072, 0.075, 0.24, 10)),
      track(new THREE.MeshLambertMaterial({ color: 0x7a3a14, flatShading: true })),
    );
    methBody.position.y = 0.12;
    const methLabel = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.076, 0.076, 0.11, 10, 1, true, -0.9, 1.8)),
      track(new THREE.MeshLambertMaterial({ color: 0xffffff, map: textures.reagentLabel })),
    );
    methLabel.position.y = 0.12;
    const methCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8)), frameDarkMat);
    methCap.position.y = 0.26;
    methG.add(methBody, methLabel, methCap);
    shelfG.add(methG);

    labGroup.add(shelfG);
  }

  // Stainless Steel Distillation Tank (back-center-right)
  const tankGaugeMat = track(
    new THREE.MeshLambertMaterial({
      color: 0x52c8e8,
      emissive: 0x166482,
      emissiveIntensity: 0.45,
    }),
  );
  {
    const tankG = new THREE.Group();
    tankG.position.set(0.88, 0, -2.28);
    addPropShadow(tankG, 0.34, 0.34, 0.008);
    const cyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 1.88, 12)), steelMat);
    cyl.position.y = 0.94;
    const dome = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
      steelMat,
    );
    dome.position.y = 1.88;
    const ringGeo = track(new THREE.TorusGeometry(0.248, 0.018, 6, 12));
    ringGeo.rotateX(Math.PI / 2);
    [0.36, 1.15, 1.84].forEach((ry) => {
      const r = new THREE.Mesh(ringGeo, frameDarkMat);
      r.position.y = ry;
      tankG.add(r);
    });
    const gauge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, 0.78, 8)), tankGaugeMat);
    gauge.position.set(0, 1.05, 0.245);
    tankG.add(cyl, dome, gauge);
    labGroup.add(tankG);
  }

  // Iconic Breaking Bad Blue Plastic Methylamine Chemical Drum (right-front floor accent)
  {
    const drumG = new THREE.Group();
    drumG.position.set(2.42, 0, -0.58);
    addPropShadow(drumG, 0.34, 0.34, 0.008);
    const drumMat = track(new THREE.MeshLambertMaterial({ color: 0x26547c, flatShading: true }));
    const drumBody = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.26, 0.84, 12)), drumMat);
    drumBody.position.y = 0.42;
    const ribGeo = track(new THREE.TorusGeometry(0.264, 0.016, 6, 12));
    ribGeo.rotateX(Math.PI / 2);
    [0.14, 0.42, 0.70, 0.83].forEach((ry) => {
      const rib = new THREE.Mesh(ribGeo, drumMat);
      rib.position.y = ry;
      drumG.add(rib);
    });
    drumG.add(drumBody);
    labGroup.add(drumG);
  }

  // ===========================================================================
  // 4. MODE SWITCHING, PS2 FILTERING & SUBTLE FLAME ANIMATION
  // ===========================================================================
  const setMode = (mode: SceneryMode) => {
    const showLab = mode === 'lab' || mode === 'superlab';
    labGroup.visible = showLab;
    characterShadow.visible = true;

    if (!showLab) return;
    const isSuperlab = mode === 'superlab';

    backWall.material = isSuperlab ? ceramicWallMat : plasterWallMat;
    leftWall.material = isSuperlab ? ceramicWallMat : plasterWallMat;
    rightWall.material = isSuperlab ? ceramicWallMat : plasterWallMat;
    floorMesh.material = isSuperlab ? superFloorMat : ps2FloorMat;
    benchSlab.material = isSuperlab ? epoxyDeskMat : woodDeskMat;
    benchTrim.material = isSuperlab ? frameDarkMat : woodEdgeMat;
    blindsWindowGroup.visible = !isSuperlab;

    crystalLightMat.emissiveIntensity = isSuperlab ? 0.75 : 0.22;
    crystalDeepMat.emissiveIntensity = isSuperlab ? 0.65 : 0.18;
    tankGaugeMat.emissiveIntensity = isSuperlab ? 1.15 : 0.32;
    lampTubeMat.emissive.setHex(isSuperlab ? 0x62e2ff : 0xded2b2);
    lampTubeMat.emissiveIntensity = isSuperlab ? 1.1 : 0.65;
  };

  const setFilterMode = (mode: TextureFilterMode) => {
    for (const tex of filterableTextures) {
      if (mode === 'nearest') {
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
      } else {
        tex.magFilter = THREE.LinearFilter;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;
      }
      tex.needsUpdate = true;
    }
  };

  const animate = (timeSec: number) => {
    const flick = Math.sin(timeSec * 20) * 0.12 + Math.cos(timeSec * 33) * 0.05;
    outerFlame.scale.set(1 - flick * 0.2, 1 + flick, 1 - flick * 0.2);
    innerFlame.scale.set(1, 1 + flick * 0.5, 1);
  };

  setMode('lab');

  return {
    root,
    characterShadow,
    setMode,
    setFilterMode,
    animate,
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
