import * as THREE from 'three';
import type { PaletteConfig } from './palettes';

export interface ProceduralTextures {
  wallAlbedo: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  benchBump: THREE.CanvasTexture;
  benchRoughness: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  corkBump: THREE.CanvasTexture;
  chalkboard: THREE.CanvasTexture;
  reagentLabel: THREE.CanvasTexture;
  notebookPages: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  vaporWisp: THREE.CanvasTexture;
  starGlint: THREE.CanvasTexture;
  graduations: THREE.CanvasTexture;
  ps2WoodDesk: THREE.CanvasTexture;
  ps2Blinds: THREE.CanvasTexture;
  ps2PlasterWall: THREE.CanvasTexture;
  updateWallPalette: (pal: PaletteConfig) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function paintCeramicWall(ctx: CanvasRenderingContext2D, w: number, h: number, pal: PaletteConfig) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, pal.bgTop);
  grad.addColorStop(0.52, pal.bgMid);
  grad.addColorStop(1, pal.bgLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle airbrushed central lab spotlight aura behind Walter
  const aura = ctx.createRadialGradient(w * 0.5, h * 0.45, 24, w * 0.5, h * 0.48, w * 0.38);
  aura.addColorStop(0, pal.lampGlow + '30');
  aura.addColorStop(0.55, pal.lampGlow + '10');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  // Ceramic tiles with subtle tonal variation
  const tileW = 64;
  const tileH = 44;
  for (let ty = 0; ty < h; ty += tileH) {
    for (let tx = 0; tx < w; tx += tileW) {
      const hash = ((tx * 19 + ty * 37) % 17) / 17;
      ctx.fillStyle = hash > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.03)';
      ctx.fillRect(tx + 1, ty + 1, tileW - 2, tileH - 2);
    }
  }

  ctx.strokeStyle = pal.tileLine;
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= w; x += tileW) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += tileH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

export function createProceduralTextures(
  pal: PaletteConfig,
  maxAnisotropy: number,
): ProceduralTextures {
  // 1. Ceramic Lab Wall Albedo + Tile Grout Bump
  const [wallCanvas, wallCtx] = makeCanvas(1024, 512);
  paintCeramicWall(wallCtx, 1024, 512, pal);
  const wallAlbedo = new THREE.CanvasTexture(wallCanvas);
  wallAlbedo.colorSpace = THREE.SRGBColorSpace;
  wallAlbedo.anisotropy = maxAnisotropy;

  const [wallBumpCanvas, wbCtx] = makeCanvas(512, 256);
  wbCtx.fillStyle = '#d4d4d4';
  wbCtx.fillRect(0, 0, 512, 256);
  wbCtx.strokeStyle = '#383838';
  wbCtx.lineWidth = 3;
  for (let x = 0; x <= 512; x += 32) {
    wbCtx.beginPath(); wbCtx.moveTo(x, 0); wbCtx.lineTo(x, 256); wbCtx.stroke();
  }
  for (let y = 0; y <= 256; y += 22) {
    wbCtx.beginPath(); wbCtx.moveTo(0, y); wbCtx.lineTo(512, y); wbCtx.stroke();
  }
  const wallBump = new THREE.CanvasTexture(wallBumpCanvas);
  wallBump.anisotropy = maxAnisotropy;

  // 2. Dark Epoxy Lab Bench Micro-Grain Bump & Roughness Map
  const [benchBumpCanvas, bbCtx] = makeCanvas(512, 512);
  bbCtx.fillStyle = '#808080';
  bbCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139 + Math.floor(i / 512) * 29) % 512;
    const v = 112 + ((i * 31) % 34);
    bbCtx.fillStyle = `rgb(${v},${v},${v})`;
    bbCtx.fillRect(x, y, 2, 2);
  }
  // Subtle lab bench panel seam lines
  bbCtx.strokeStyle = '#363636';
  bbCtx.lineWidth = 2;
  bbCtx.beginPath();
  bbCtx.moveTo(140, 0); bbCtx.lineTo(140, 512);
  bbCtx.moveTo(372, 0); bbCtx.lineTo(372, 512);
  bbCtx.stroke();
  const benchBump = new THREE.CanvasTexture(benchBumpCanvas);
  benchBump.wrapS = benchBump.wrapT = THREE.RepeatWrapping;
  benchBump.anisotropy = maxAnisotropy;

  const [benchRoughCanvas, brCtx] = makeCanvas(512, 512);
  brCtx.fillStyle = '#4c4c4c'; // ~0.30 glossy epoxy base
  brCtx.fillRect(0, 0, 512, 512);
  // Subtle chemical wear scuffs on bench center
  for (let i = 0; i < 24; i++) {
    const rx = 80 + ((i * 97) % 352);
    const ry = 80 + ((i * 53) % 352);
    const g = brCtx.createRadialGradient(rx, ry, 2, rx, ry, 28 + (i % 24));
    g.addColorStop(0, i % 2 === 0 ? 'rgba(130,130,130,0.22)' : 'rgba(28,28,28,0.25)');
    g.addColorStop(1, 'rgba(76,76,76,0)');
    brCtx.fillStyle = g;
    brCtx.fillRect(rx - 55, ry - 55, 110, 110);
  }
  const benchRoughness = new THREE.CanvasTexture(benchRoughCanvas);
  benchRoughness.wrapS = benchRoughness.wrapT = THREE.RepeatWrapping;

  // 3. Brushed Stainless Steel Bump
  const [metalCanvas, mCtx] = makeCanvas(256, 256);
  mCtx.fillStyle = '#808080';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 110 + ((y * 23) % 36);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetalBump = new THREE.CanvasTexture(metalCanvas);
  brushedMetalBump.wrapS = brushedMetalBump.wrapT = THREE.RepeatWrapping;
  brushedMetalBump.repeat.set(3, 3);

  // 4. Cork Ring Grain Bump
  const [corkCanvas, ckCtx] = makeCanvas(256, 256);
  ckCtx.fillStyle = '#7c7c7c';
  ckCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const x = (i * 47) % 256;
    const y = (i * 89) % 256;
    const v = 50 + ((i * 41) % 150);
    ckCtx.fillStyle = `rgb(${v},${v},${v})`;
    ckCtx.fillRect(x, y, 3 + (i % 4), 2 + (i % 3));
  }
  const corkBump = new THREE.CanvasTexture(corkCanvas);
  corkBump.wrapS = corkBump.wrapT = THREE.RepeatWrapping;

  // 5. Chemistry Molecular Chalkboard Texture (exact motifs from original HTML!)
  const [chalkCanvas, chCtx] = makeCanvas(768, 512);
  chCtx.fillStyle = '#0f1924';
  chCtx.fillRect(0, 0, 768, 512);
  // Subtle chalk dust clouds
  for (let i = 0; i < 16; i++) {
    const gx = 90 + ((i * 113) % 580);
    const gy = 70 + ((i * 79) % 360);
    const cg = chCtx.createRadialGradient(gx, gy, 5, gx, gy, 80);
    cg.addColorStop(0, 'rgba(200, 230, 245, 0.045)');
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    chCtx.fillStyle = cg;
    chCtx.fillRect(gx - 85, gy - 85, 170, 170);
  }
  chCtx.strokeStyle = 'rgba(218, 240, 252, 0.62)';
  chCtx.fillStyle = 'rgba(218, 240, 252, 0.68)';
  chCtx.lineWidth = 3.2;

  const drawHex = (cx: number, cy: number, r: number) => {
    chCtx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 6;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) chCtx.moveTo(px, py);
      else chCtx.lineTo(px, py);
    }
    chCtx.closePath();
    chCtx.stroke();
    chCtx.beginPath();
    chCtx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
    chCtx.stroke();
  };

  drawHex(145, 175, 62);
  chCtx.beginPath();
  chCtx.moveTo(200, 144);
  chCtx.lineTo(265, 110);
  chCtx.lineTo(318, 152);
  chCtx.lineTo(388, 118);
  chCtx.stroke();

  // Reaction arrow
  chCtx.beginPath();
  chCtx.moveTo(418, 175);
  chCtx.lineTo(540, 175);
  chCtx.lineTo(522, 161);
  chCtx.moveTo(540, 175);
  chCtx.lineTo(522, 189);
  chCtx.stroke();

  drawHex(630, 175, 54);

  // Periodic Element Tiles: Br (35) & Ba (56)
  chCtx.lineWidth = 3;
  chCtx.strokeRect(72, 290, 96, 96);
  chCtx.font = '700 44px "Plus Jakarta Sans", sans-serif';
  chCtx.fillText('Br', 94, 355);
  chCtx.font = '600 16px monospace';
  chCtx.fillText('35', 82, 314);

  chCtx.strokeRect(184, 342, 96, 96);
  chCtx.font = '700 44px "Plus Jakarta Sans", sans-serif';
  chCtx.fillText('Ba', 204, 407);
  chCtx.font = '600 16px monospace';
  chCtx.fillText('56', 194, 366);

  chCtx.font = '600 28px "JetBrains Mono", monospace';
  chCtx.fillText('C10H15N  ·  ΔH < 0', 330, 356);
  chCtx.fillStyle = 'rgba(92, 232, 255, 0.78)';
  chCtx.fillText('pH 7.4  ->  99.1%', 330, 406);

  const chalkboard = new THREE.CanvasTexture(chalkCanvas);
  chalkboard.colorSpace = THREE.SRGBColorSpace;
  chalkboard.anisotropy = maxAnisotropy;

  // 6. Vintage Amber Reagent Bottle Label (CH3NH2 / 40% AQ)
  const [labelCanvas, lbCtx] = makeCanvas(512, 256);
  lbCtx.fillStyle = '#e8dcc0';
  lbCtx.fillRect(0, 0, 512, 256);
  lbCtx.fillStyle = '#992222';
  lbCtx.fillRect(0, 0, 512, 54);
  lbCtx.strokeStyle = '#3b2b1d';
  lbCtx.lineWidth = 8;
  lbCtx.strokeRect(8, 8, 496, 240);
  lbCtx.fillStyle = '#f8f0de';
  lbCtx.font = '700 24px monospace';
  lbCtx.textAlign = 'center';
  lbCtx.fillText('METHYLAMINE · REAGENT GRADE', 256, 36);
  lbCtx.fillStyle = '#1f1812';
  lbCtx.font = '700 66px monospace';
  lbCtx.fillText('CH3NH2', 256, 146);
  lbCtx.font = '600 34px monospace';
  lbCtx.fillText('40% AQ  ·  1000 mL', 256, 206);
  const reagentLabel = new THREE.CanvasTexture(labelCanvas);
  reagentLabel.colorSpace = THREE.SRGBColorSpace;
  reagentLabel.anisotropy = maxAnisotropy;

  // 7. Open Lab Notebook Pages Texture
  const [noteCanvas, nbCtx] = makeCanvas(512, 320);
  nbCtx.fillStyle = '#dcd4be';
  nbCtx.fillRect(0, 0, 512, 320);
  // Ruled lines
  nbCtx.strokeStyle = 'rgba(85, 112, 148, 0.28)';
  nbCtx.lineWidth = 2;
  for (let y = 36; y < 300; y += 26) {
    nbCtx.beginPath(); nbCtx.moveTo(20, y); nbCtx.lineTo(492, y); nbCtx.stroke();
  }
  // Center spine crease shadow
  const spine = nbCtx.createLinearGradient(240, 0, 272, 0);
  spine.addColorStop(0, 'rgba(0,0,0,0)');
  spine.addColorStop(0.5, 'rgba(20,24,32,0.34)');
  spine.addColorStop(1, 'rgba(0,0,0,0)');
  nbCtx.fillStyle = spine;
  nbCtx.fillRect(240, 0, 32, 320);
  // Handwritten chemistry notes & benzene sketch
  nbCtx.fillStyle = '#27303d';
  nbCtx.font = '600 18px monospace';
  nbCtx.fillText('Batch #42 — Reductive Amination', 26, 30);
  nbCtx.fillText('Temp: 62.4 C   Yield: 99.1%', 26, 62);
  nbCtx.fillText('Al/Hg amalgam catalyst', 26, 114);
  nbCtx.fillText('Crystallization: Blue', 284, 62);
  nbCtx.fillText('Zero racemic loss.', 284, 114);
  nbCtx.strokeStyle = '#1f2937';
  nbCtx.lineWidth = 2.5;
  nbCtx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const px = 360 + Math.cos(a) * 42;
    const py = 215 + Math.sin(a) * 42;
    if (i === 0) nbCtx.moveTo(px, py);
    else nbCtx.lineTo(px, py);
  }
  nbCtx.closePath();
  nbCtx.stroke();
  const notebookPages = new THREE.CanvasTexture(noteCanvas);
  notebookPages.colorSpace = THREE.SRGBColorSpace;
  notebookPages.anisotropy = maxAnisotropy;

  // 8. Soft Radial Contact Shadow Texture
  const [shadCanvas, shCtx] = makeCanvas(256, 256);
  const shGrad = shCtx.createRadialGradient(128, 128, 16, 128, 128, 124);
  shGrad.addColorStop(0, 'rgba(2, 5, 12, 0.85)');
  shGrad.addColorStop(0.55, 'rgba(2, 5, 12, 0.42)');
  shGrad.addColorStop(1, 'rgba(2, 5, 12, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadCanvas);

  // 9. Soft Chemical Vapor Wisp Texture
  const [vapCanvas, vCtx] = makeCanvas(128, 128);
  const vGrad = vCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  vGrad.addColorStop(0, 'rgba(180, 248, 255, 0.65)');
  vGrad.addColorStop(0.45, 'rgba(120, 232, 255, 0.25)');
  vGrad.addColorStop(1, 'rgba(120, 232, 255, 0)');
  vCtx.fillStyle = vGrad;
  vCtx.fillRect(0, 0, 128, 128);
  const vaporWisp = new THREE.CanvasTexture(vapCanvas);
  vaporWisp.colorSpace = THREE.SRGBColorSpace;

  // 10. 4-Point Anime Star Glint Sprite Texture
  const [glintCanvas, glCtx] = makeCanvas(128, 128);
  glCtx.translate(64, 64);
  const glow = glCtx.createRadialGradient(0, 0, 2, 0, 0, 42);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.4, 'rgba(120, 245, 255, 0.45)');
  glow.addColorStop(1, 'rgba(120, 245, 255, 0)');
  glCtx.fillStyle = glow;
  glCtx.fillRect(-64, -64, 128, 128);
  glCtx.fillStyle = '#ffffff';
  glCtx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 54 : 8;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) glCtx.moveTo(px, py);
    else glCtx.lineTo(px, py);
  }
  glCtx.closePath();
  glCtx.fill();
  const starGlint = new THREE.CanvasTexture(glintCanvas);
  starGlint.colorSpace = THREE.SRGBColorSpace;

  // 11. Beaker / Flask Measurement Graduations Decal
  const [gradCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.clearRect(0, 0, 256, 256);
  grCtx.strokeStyle = 'rgba(236, 252, 255, 0.85)';
  grCtx.fillStyle = 'rgba(236, 252, 255, 0.85)';
  grCtx.lineWidth = 4;
  grCtx.font = '700 22px monospace';
  const labels = ['500', '400', '300', '200', '100'];
  labels.forEach((lbl, idx) => {
    const y = 40 + idx * 46;
    grCtx.beginPath();
    grCtx.moveTo(86, y);
    grCtx.lineTo(148, y);
    grCtx.stroke();
    grCtx.fillText(lbl, 156, y + 7);
    if (idx < labels.length - 1) {
      grCtx.beginPath();
      grCtx.moveTo(106, y + 23);
      grCtx.lineTo(148, y + 23);
      grCtx.stroke();
    }
  });
  const graduations = new THREE.CanvasTexture(gradCanvas);
  graduations.colorSpace = THREE.SRGBColorSpace;
  graduations.anisotropy = maxAnisotropy;

  // 12. PS2 Weathered Warm Wooden Desk Planks (256x256 authentic PS2 diffuse texture)
  const [woodCanvas, wdCtx] = makeCanvas(512, 512);
  wdCtx.fillStyle = '#734b2e';
  wdCtx.fillRect(0, 0, 512, 512);
  // Subtle horizontal wood grain streaks & warm tonal bands
  let wSeed = 9137;
  const wRand = () => {
    wSeed = (wSeed * 16807) % 2147483647;
    return (wSeed - 1) / 2147483646;
  };
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 10 + Math.cos(y * 0.13) * 6;
    const tone = Math.round(wave + (wRand() - 0.5) * 14);
    const r = Math.max(40, Math.min(155, 114 + tone));
    const g = Math.max(25, Math.min(115, 74 + Math.round(tone * 0.72)));
    const b = Math.max(15, Math.min(82, 46 + Math.round(tone * 0.52)));
    wdCtx.fillStyle = `rgb(${r},${g},${b})`;
    wdCtx.fillRect(0, y, 512, 2);
  }
  // Darker organic fiber streaks running across wood grain
  for (let i = 0; i < 240; i++) {
    const y = wRand() * 512;
    const x = wRand() * 512;
    const len = 45 + wRand() * 140;
    wdCtx.strokeStyle = i % 3 === 0 ? 'rgba(42, 24, 12, 0.28)' : 'rgba(156, 108, 68, 0.20)';
    wdCtx.lineWidth = 1 + wRand() * 2.2;
    wdCtx.beginPath();
    wdCtx.moveTo(x, y);
    wdCtx.bezierCurveTo(x + len * 0.35, y + (wRand() - 0.5) * 5, x + len * 0.7, y + (wRand() - 0.5) * 5, x + len, y);
    wdCtx.stroke();
  }
  // Subtle wood plank seam lines
  wdCtx.strokeStyle = 'rgba(32, 18, 9, 0.42)';
  wdCtx.lineWidth = 2;
  [128, 256, 384].forEach((py) => {
    wdCtx.beginPath();
    wdCtx.moveTo(0, py);
    wdCtx.lineTo(512, py);
    wdCtx.stroke();
  });
  // Slight front-to-back darkening AO
  const woodAO = wdCtx.createLinearGradient(0, 0, 0, 512);
  woodAO.addColorStop(0, 'rgba(18, 10, 5, 0.35)');
  woodAO.addColorStop(0.35, 'rgba(0, 0, 0, 0)');
  woodAO.addColorStop(1, 'rgba(16, 9, 4, 0.22)');
  wdCtx.fillStyle = woodAO;
  wdCtx.fillRect(0, 0, 512, 512);

  const ps2WoodDesk = new THREE.CanvasTexture(woodCanvas);
  ps2WoodDesk.colorSpace = THREE.SRGBColorSpace;
  ps2WoodDesk.wrapS = THREE.RepeatWrapping;
  ps2WoodDesk.wrapT = THREE.ClampToEdgeWrapping;
  ps2WoodDesk.repeat.set(2.4, 1);
  ps2WoodDesk.anisotropy = maxAnisotropy;

  // 13. PS2 Horizontal Venetian Blinds Texture (512x512 muted grey-taupe slats + draw cords)
  const [blindsCanvas, blCtx] = makeCanvas(512, 512);
  blCtx.fillStyle = '#33322c';
  blCtx.fillRect(0, 0, 512, 512);
  const slatCount = 26;
  const slatH = 512 / slatCount;
  for (let i = 0; i < slatCount; i++) {
    const sy = i * slatH;
    // Slight per-slat tonal variation for gritty PS2 realism
    const jitter = ((i * 37) % 11) - 5;
    const g = blCtx.createLinearGradient(0, sy, 0, sy + slatH);
    g.addColorStop(0.0, `rgb(${122 + jitter}, ${121 + jitter}, ${112 + jitter})`);
    g.addColorStop(0.55, `rgb(${98 + jitter}, ${97 + jitter}, ${90 + jitter})`);
    g.addColorStop(0.80, `rgb(${56 + jitter}, ${55 + jitter}, ${50 + jitter})`);
    g.addColorStop(0.84, '#24231f');
    g.addColorStop(1.0, '#1c1b18');
    blCtx.fillStyle = g;
    blCtx.fillRect(0, sy, 512, slatH);
  }
  // Vertical blind ladder cords (two dark braided strings per window panel)
  [88, 256, 424].forEach((cx) => {
    blCtx.fillStyle = 'rgba(28, 27, 23, 0.62)';
    blCtx.fillRect(cx - 2.5, 0, 5, 512);
    blCtx.fillStyle = 'rgba(130, 128, 120, 0.35)';
    blCtx.fillRect(cx - 1, 0, 1.5, 512);
  });
  // Soft corner/top valance shadow baked into PS2 texture
  const blindVignette = blCtx.createLinearGradient(0, 0, 0, 512);
  blindVignette.addColorStop(0, 'rgba(15, 15, 12, 0.45)');
  blindVignette.addColorStop(0.18, 'rgba(0,0,0,0)');
  blindVignette.addColorStop(0.85, 'rgba(0,0,0,0)');
  blindVignette.addColorStop(1, 'rgba(15, 15, 12, 0.35)');
  blCtx.fillStyle = blindVignette;
  blCtx.fillRect(0, 0, 512, 512);

  const ps2Blinds = new THREE.CanvasTexture(blindsCanvas);
  ps2Blinds.colorSpace = THREE.SRGBColorSpace;
  ps2Blinds.anisotropy = maxAnisotropy;

  // 14. PS2 Grimy Olive-Beige Concrete/Plaster Office Wall Texture
  const [plasterCanvas, plCtx] = makeCanvas(512, 512);
  plCtx.fillStyle = '#5a584a';
  plCtx.fillRect(0, 0, 512, 512);
  let pSeed = 5113;
  const pRand = () => {
    pSeed = (pSeed * 16807) % 2147483647;
    return (pSeed - 1) / 2147483646;
  };
  for (let i = 0; i < 42; i++) {
    const px = pRand() * 512;
    const py = pRand() * 512;
    const pr = 28 + pRand() * 88;
    const pg = plCtx.createRadialGradient(px, py, 4, px, py, pr);
    const dark = i % 2 === 0;
    pg.addColorStop(0, dark ? 'rgba(34, 33, 25, 0.24)' : 'rgba(130, 128, 108, 0.14)');
    pg.addColorStop(1, 'rgba(0,0,0,0)');
    plCtx.fillStyle = pg;
    plCtx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  // Subtle plaster speckle grain
  for (let i = 0; i < 3200; i++) {
    const x = pRand() * 512;
    const y = pRand() * 512;
    const v = 54 + Math.floor(pRand() * 44);
    plCtx.fillStyle = `rgba(${v},${v - 2},${v - 10},0.16)`;
    plCtx.fillRect(x, y, 2, 2);
  }
  const ps2PlasterWall = new THREE.CanvasTexture(plasterCanvas);
  ps2PlasterWall.colorSpace = THREE.SRGBColorSpace;
  ps2PlasterWall.wrapS = ps2PlasterWall.wrapT = THREE.RepeatWrapping;
  ps2PlasterWall.repeat.set(2, 1);
  ps2PlasterWall.anisotropy = maxAnisotropy;

  return {
    wallAlbedo,
    wallBump,
    benchBump,
    benchRoughness,
    brushedMetalBump,
    corkBump,
    chalkboard,
    reagentLabel,
    notebookPages,
    contactShadow,
    vaporWisp,
    starGlint,
    graduations,
    ps2WoodDesk,
    ps2Blinds,
    ps2PlasterWall,
    updateWallPalette(nextPal: PaletteConfig) {
      paintCeramicWall(wallCtx, 1024, 512, nextPal);
      wallAlbedo.needsUpdate = true;
    },
    dispose() {
      wallAlbedo.dispose();
      wallBump.dispose();
      benchBump.dispose();
      benchRoughness.dispose();
      brushedMetalBump.dispose();
      corkBump.dispose();
      chalkboard.dispose();
      reagentLabel.dispose();
      notebookPages.dispose();
      contactShadow.dispose();
      vaporWisp.dispose();
      starGlint.dispose();
      graduations.dispose();
      ps2WoodDesk.dispose();
      ps2Blinds.dispose();
      ps2PlasterWall.dispose();
    },
  };
}
