import * as THREE from 'three';
import {
  clampHeadLook,
  getExpressionPose,
  getGrabPose,
  type ArtStyleKey,
  type ExpressionKey,
  type GestureKey,
  type GrabTargetKey,
  type PaletteConfig,
} from './palettes';
import { BENCH_Y } from './props3d';

export interface Walter3DAnimateParams {
  expression: ExpressionKey;
  gestureMode: GestureKey;
  grabTarget: GrabTargetKey;
  hatOn: boolean;
  glovesOn: boolean;
  celTime: number;
  beatTime: number;
  blinkTimer: number;
  glintTimer: number;
  cameraPos: THREE.Vector3;
  dt: number;
}

export interface Walter3DRig {
  group: THREE.Group;
  hatGroup: THREE.Group;
  updatePalette: (pal: PaletteConfig) => void;
  setArtStyle: (style: ArtStyleKey) => void;
  animate: (params: Walter3DAnimateParams) => void;
  dispose: () => void;
}

// Pre-allocated scratch vectors & quaternions for zero-GC 2-bone arm IK & animation loop
const _vShoulder = new THREE.Vector3();
const _vWrist = new THREE.Vector3();
const _vElbow = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _vPole = new THREE.Vector3();
const _vSide = new THREE.Vector3();
const _vBend = new THREE.Vector3();
const _vMid = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();

/**
 * Generates a subtle organic skin micro-pore & wrinkle bump map (linear data map).
 */
function createSkinBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  // Micro skin pores (deterministic LCG noise)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const v = Math.floor(114 + rand() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Forehead wrinkle creases etched into bump map
  const cx = 256;
  ctx.strokeStyle = '#525252';
  ctx.lineWidth = 2.6;
  [168, 184, 200].forEach((wy, idx) => {
    const hw = 48 - idx * 6;
    ctx.beginPath();
    ctx.moveTo(cx - hw, wy);
    ctx.quadraticCurveTo(cx, wy - 4, cx + hw, wy);
    ctx.stroke();
  });

  // Nasolabial creases
  ctx.strokeStyle = '#5c5c5c';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 22, 302); ctx.quadraticCurveTo(cx - 38, 330, cx - 40, 365);
  ctx.moveTo(cx + 22, 302); ctx.quadraticCurveTo(cx + 38, 330, cx + 40, 365);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a fine woven twill / wool felt bump texture for realistic jacket & pork-pie hat fabric.
 */
function createFabricBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(205,205,205,0.28)';
  ctx.lineWidth = 1;
  for (let i = -256; i < 512; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 256, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(65,65,65,0.25)';
  for (let y = 0; y < 256; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a subtle hair-strand bump texture for Walter's goatee & eyebrows.
 */
function createHairBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#787878';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i++) {
    const x = (i * 37) % 256;
    const y = (i * 53) % 256;
    ctx.strokeStyle = i % 3 === 0 ? '#a8a8a8' : '#4a4a4a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + ((i % 5) - 2), y + 12);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Soft vertical-gradient brow shadow texture for dramatic Heisenberg Glare.
 */
function createHeisenbergShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(6, 9, 18, 0.0)');
  grad.addColorStop(0.2, 'rgba(6, 9, 18, 0.90)');
  grad.addColorStop(0.55, 'rgba(8, 12, 24, 0.80)');
  grad.addColorStop(0.84, 'rgba(8, 12, 24, 0.22)');
  grad.addColorStop(1, 'rgba(8, 12, 24, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.globalCompositeOperation = 'destination-in';
  const hGrad = ctx.createLinearGradient(0, 0, 128, 0);
  hGrad.addColorStop(0, 'rgba(0,0,0,0)');
  hGrad.addColorStop(0.18, 'rgba(0,0,0,1)');
  hGrad.addColorStop(0.82, 'rgba(0,0,0,1)');
  hGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds ONE single, continuous, mathematically sculpted Asaro-plane 3D head mesh
 * for Walter White — ZERO glued spheres, ZERO protruding balls or lumpy bumps!
 *
 * Sculpted directly into the vertex field:
 * - Planarized temples & side skull planes (real human cranium, never an egg)
 * - Angular masculine jaw & squared chin with subtle inward sub-malar cheek hollows
 * - Integrated supraorbital brow shelf & deep recessed orbital eye sockets
 * - Crisp angular chiseled nasal bridge & sharp masculine nose (part of the face mesh!)
 * - Clean subtle mouth & chin plane
 *
 * Local Y range: [-0.196, +0.212] (rotated +PI so UV u=0.5 faces dead-center FRONT +Z).
 */
function createSculptedWalterHeadGeometry(): THREE.BufferGeometry {
  const profile: THREE.Vector2[] = [];
  const profileSamples: Array<[number, number]> = [
    [0.001, -0.196], // chin bottom center
    [0.044, -0.192], // squared chin base
    [0.082, -0.168], // lower jawline
    [0.112, -0.128], // angular jaw corner (gonion)
    [0.128, -0.072], // lower cheek
    [0.138, -0.018], // zygomatic arch level
    [0.141, 0.032],  // temples
    [0.144, 0.082],  // upper forehead
    [0.138, 0.132],  // upper cranium
    [0.118, 0.172],  // crown curve
    [0.082, 0.198],  // top dome
    [0.036, 0.210],  // apex approach
    [0.001, 0.212],  // crown apex
  ];
  // Subdivide profile smoothly so vertex sculpting has clean vertical resolution
  for (let i = 0; i < profileSamples.length - 1; i++) {
    const [r0, y0] = profileSamples[i];
    const [r1, y1] = profileSamples[i + 1];
    const steps = i === 0 || i === profileSamples.length - 2 ? 2 : 4;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      profile.push(new THREE.Vector2(r0 + (r1 - r0) * t, y0 + (y1 - y0) * t));
    }
  }
  profile.push(new THREE.Vector2(0.001, 0.212));

  const geo = new THREE.LatheGeometry(profile, 40);
  // Put u=0.5 dead-center front (+Z) and seam u=0/1 at back (-Z)
  geo.rotateY(Math.PI);
  geo.scale(0.95, 1.0, 1.05);

  const pos = geo.attributes.position;
  const gauss = (v: number, c: number, w: number) => {
    const d = (v - c) / w;
    return Math.exp(-0.5 * d * d);
  };

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ax = Math.abs(x);
    const radial = Math.hypot(x, z);
    const front = radial > 0.0001 ? Math.max(0, z / radial) : 0;
    const frontStrong = front * front;

    // 1. Planarized temples & side skull planes (chiseled PS2 / Asaro architecture)
    const templeBand = gauss(y, 0.03, 0.095);
    if (ax > 0.105 && templeBand > 0.05) {
      const excess = ax - 0.105;
      const flatX = 0.105 + excess * (1 - 0.44 * templeBand);
      x = Math.sign(x) * flatX;
    }

    // 2. Angular masculine jaw corners (gonion) + squared strong chin
    const jawCorner = gauss(y, -0.118, 0.034) * gauss(ax, 0.102, 0.030);
    x += Math.sign(x) * jawCorner * 0.011;
    const chinFront = gauss(y, -0.164, 0.028) * gauss(ax, 0, 0.050) * frontStrong;
    z += chinFront * 0.013;

    // 3. Subtle inward sub-malar cheek hollows (carved INWARD under cheekbones, zero balls!)
    const cheekHollow = gauss(y, -0.068, 0.034) * gauss(ax, 0.086, 0.030) * Math.max(0, front + 0.15);
    x -= Math.sign(x) * cheekHollow * 0.0095;
    z -= cheekHollow * 0.0085;

    // 4. Strong masculine cheekbone plane lift (gentle planar ridge, completely continuous)
    const zygoma = gauss(y, -0.018, 0.022) * gauss(ax, 0.084, 0.026) * front;
    x += Math.sign(x) * zygoma * 0.0065;
    z += zygoma * 0.0075;

    // 5. Integrated supraorbital brow shelf (crisp flat masculine stern brow ledge)
    const browShelf = gauss(y, 0.048, 0.017) * gauss(ax, 0.034, 0.058) * frontStrong;
    z += browShelf * 0.015;

    // 6. Deep recessed orbital eye sockets (carved INWARD so eyes sit naturally inside sockets!)
    const eyeSocket = gauss(y, 0.014, 0.020) * gauss(ax, 0.047, 0.023) * frontStrong;
    z -= eyeSocket * 0.025;

    // 7. Chiseled angular masculine nose carved seamlessly out of the single mesh!
    if (z > 0 && y > -0.074 && y < 0.050) {
      let noseProfile = 0;
      let noseWidth = 0.014;
      if (y >= -0.050) {
        const t = (0.044 - y) / 0.094;
        const clampedT = Math.max(0, Math.min(1, t));
        noseProfile = 0.006 + Math.pow(clampedT, 0.90) * 0.034;
        noseWidth = 0.0115 + clampedT * 0.0085;
      } else {
        const t = (-0.050 - y) / 0.024;
        const clampedT = Math.max(0, Math.min(1, t));
        noseProfile = (1 - clampedT) * (1 - clampedT) * 0.040;
        noseWidth = 0.020 * (1 - clampedT * 0.35);
      }
      const ridgeFalloff = Math.exp(-Math.pow(ax / noseWidth, 1.85));
      z += noseProfile * ridgeFalloff * frontStrong;

      // Subtle sculpted nasal wings at base of nose (flat wedge, zero spheres)
      const alar = gauss(y, -0.052, 0.010) * gauss(ax, 0.018, 0.009) * frontStrong;
      z += alar * 0.0085;
    }

    // 8. Subtle upper/lower lip plane & labiomental chin cleft
    const upperLipPlane = gauss(y, -0.094, 0.013) * gauss(ax, 0, 0.040) * frontStrong;
    z += upperLipPlane * 0.008;
    const lowerLipPlane = gauss(y, -0.118, 0.011) * gauss(ax, 0, 0.034) * frontStrong;
    z += lowerLipPlane * 0.006;
    const chinCleft = gauss(y, -0.138, 0.011) * gauss(ax, 0, 0.038) * frontStrong;
    z -= chinCleft * 0.006;

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Rich painterly PS2-era Walter White / Heisenberg 1024x1024 portrait diffuse texture
 * with authentic early-2000s baked AO, stern brow furrow, weathered eye bags, sculpted
 * nose-bridge shading, deep nasolabial folds, and full textured brown goatee & mustache.
 *
 * Mapped onto createSculptedWalterHeadGeometry() (u=0.5 front, Y=0 top +0.212, Y=1024 bottom -0.196).
 */
function paintRealisticHeadTexture(ctx: CanvasRenderingContext2D, pal: PaletteConfig) {
  const W = 1024;
  const H = 1024;
  const cx = W * 0.5;
  // Exact mapping from headMesh local Y [-0.196, +0.212] -> canvas pixel Y [1024, 0]
  const yToPx = (localY: number) => ((0.212 - localY) / 0.408) * H;

  // Base weathered warm skin tone
  ctx.fillStyle = pal.skinBase;
  ctx.fillRect(0, 0, W, H);

  // Baked PS2 side-of-head & temple ambient occlusion
  const sideShadowL = ctx.createLinearGradient(0, 0, cx - 108, 0);
  sideShadowL.addColorStop(0, 'rgba(36, 22, 14, 0.42)');
  sideShadowL.addColorStop(0.65, 'rgba(54, 33, 22, 0.20)');
  sideShadowL.addColorStop(1, 'rgba(54, 33, 22, 0)');
  ctx.fillStyle = sideShadowL;
  ctx.fillRect(0, 0, cx - 105, H);

  const sideShadowR = ctx.createLinearGradient(W, 0, cx + 108, 0);
  sideShadowR.addColorStop(0, 'rgba(36, 22, 14, 0.42)');
  sideShadowR.addColorStop(0.65, 'rgba(54, 33, 22, 0.20)');
  sideShadowR.addColorStop(1, 'rgba(54, 33, 22, 0)');
  ctx.fillStyle = sideShadowR;
  ctx.fillRect(cx + 105, 0, W - (cx + 105), H);

  // Subtle close-shaved buzz-cut shadow around back & sides of skull
  ctx.fillStyle = 'rgba(42, 32, 26, 0.26)';
  ctx.fillRect(0, H * 0.16, cx - 155, H * 0.48);
  ctx.fillRect(cx + 155, H * 0.16, W - (cx + 155), H * 0.48);

  // Subtle baked porkpie hat-brim cast shadow along upper forehead
  const hatShade = ctx.createLinearGradient(0, yToPx(0.14), 0, yToPx(0.068));
  hatShade.addColorStop(0, 'rgba(28, 17, 11, 0.46)');
  hatShade.addColorStop(0.6, 'rgba(38, 22, 14, 0.18)');
  hatShade.addColorStop(1, 'rgba(38, 22, 14, 0)');
  ctx.fillStyle = hatShade;
  ctx.fillRect(cx - 190, yToPx(0.14), 380, yToPx(0.068) - yToPx(0.14));

  // Warm forehead & cheekbone key-lit planes (classic PS2 painted highlight bake)
  const foreHi = ctx.createRadialGradient(cx, yToPx(0.072), 8, cx, yToPx(0.072), 95);
  foreHi.addColorStop(0, 'rgba(242, 206, 174, 0.26)');
  foreHi.addColorStop(1, 'rgba(242, 206, 174, 0)');
  ctx.fillStyle = foreHi;
  ctx.fillRect(cx - 120, yToPx(0.12), 240, 120);

  [-76, 76].forEach((ox) => {
    const chHi = ctx.createRadialGradient(cx + ox, yToPx(-0.022), 6, cx + ox, yToPx(-0.022), 54);
    chHi.addColorStop(0, 'rgba(236, 192, 158, 0.26)');
    chHi.addColorStop(1, 'rgba(236, 192, 158, 0)');
    ctx.fillStyle = chHi;
    ctx.beginPath();
    ctx.ellipse(cx + ox, yToPx(-0.022), 54, 38, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Weathered horizontal forehead creases (distinctive Bryan Cranston brow wrinkles)
  [0.088, 0.072, 0.058].forEach((ly, idx) => {
    const wy = yToPx(ly);
    const hw = 78 - idx * 14;
    ctx.strokeStyle = pal.skinLine;
    ctx.lineWidth = idx === 1 ? 3.2 : 2.4;
    ctx.lineCap = 'round';
    ctx.globalAlpha = idx === 1 ? 0.50 : 0.36;
    ctx.beginPath();
    ctx.moveTo(cx - hw, wy);
    ctx.quadraticCurveTo(cx, wy - 7, cx + hw, wy);
    ctx.stroke();
    // Subtle warm ridge highlight just below crease
    ctx.strokeStyle = pal.skinHi;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.24;
    ctx.beginPath();
    ctx.moveTo(cx - hw * 0.85, wy + 3.5);
    ctx.quadraticCurveTo(cx, wy - 3.5, cx + hw * 0.85, wy + 3.5);
    ctx.stroke();
  });

  // Stern glabella "11" vertical frown lines between brows
  ctx.strokeStyle = pal.skinDeep;
  ctx.lineWidth = 3.2;
  ctx.globalAlpha = 0.62;
  ctx.beginPath();
  ctx.moveTo(cx - 12, yToPx(0.060)); ctx.lineTo(cx - 13, yToPx(0.032));
  ctx.moveTo(cx + 12, yToPx(0.060)); ctx.lineTo(cx + 13, yToPx(0.032));
  ctx.stroke();

  // Deep-set PS2 orbital eye socket AO + brow underside shadow (aligned to y = 0.014)
  const eyeY = yToPx(0.014);
  ctx.globalAlpha = 1;
  [-58, 58].forEach((ox) => {
    const g = ctx.createRadialGradient(cx + ox, eyeY - 4, 8, cx + ox, eyeY, 58);
    g.addColorStop(0, 'rgba(38, 21, 14, 0.66)');
    g.addColorStop(0.55, 'rgba(72, 41, 26, 0.34)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx + ox, eyeY, 58, 40, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Realistic weathered under-eye creases & crow's feet (stern 50-year-old chemist look!)
  ctx.strokeStyle = pal.skinDeep;
  ctx.lineWidth = 2.8;
  ctx.globalAlpha = 0.50;
  ctx.beginPath();
  ctx.moveTo(cx - 94, eyeY + 26); ctx.quadraticCurveTo(cx - 58, eyeY + 46, cx - 24, eyeY + 30);
  ctx.moveTo(cx + 24, eyeY + 30); ctx.quadraticCurveTo(cx + 58, eyeY + 46, cx + 94, eyeY + 26);
  ctx.stroke();
  // Fine crow's feet at outer eye corners
  ctx.lineWidth = 1.9;
  ctx.globalAlpha = 0.36;
  [-1, 1].forEach((sx) => {
    ctx.beginPath();
    ctx.moveTo(cx + sx * 86, eyeY + 2); ctx.lineTo(cx + sx * 108, eyeY - 6);
    ctx.moveTo(cx + sx * 86, eyeY + 10); ctx.lineTo(cx + sx * 108, eyeY + 12);
    ctx.stroke();
  });

  // Sculpted nose bridge highlight + strong shaded nose side-planes (reads crisply head-on!)
  const noseBridgeTopY = yToPx(0.038);
  const noseBaseY = yToPx(-0.058);
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = pal.skinShadow;
  ctx.beginPath();
  ctx.moveTo(cx - 10, noseBridgeTopY);
  ctx.lineTo(cx - 30, noseBaseY - 2);
  ctx.lineTo(cx - 14, noseBaseY + 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx + 10, noseBridgeTopY);
  ctx.lineTo(cx + 30, noseBaseY - 2);
  ctx.lineTo(cx + 14, noseBaseY + 2);
  ctx.closePath();
  ctx.fill();

  // Warm nasal bridge highlight & tip plane
  const noseHi = ctx.createLinearGradient(cx, noseBridgeTopY, cx, noseBaseY - 8);
  noseHi.addColorStop(0, 'rgba(244, 206, 174, 0.28)');
  noseHi.addColorStop(0.75, 'rgba(244, 206, 174, 0.36)');
  noseHi.addColorStop(1, 'rgba(244, 206, 174, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = noseHi;
  ctx.beginPath();
  ctx.moveTo(cx - 8, noseBridgeTopY);
  ctx.lineTo(cx + 8, noseBridgeTopY);
  ctx.lineTo(cx + 13, noseBaseY - 10);
  ctx.lineTo(cx - 13, noseBaseY - 10);
  ctx.closePath();
  ctx.fill();

  // Soft nose underside shadow & subtle nostril openings
  ctx.globalAlpha = 0.38;
  ctx.fillStyle = pal.skinDeep;
  ctx.beginPath();
  ctx.ellipse(cx, noseBaseY + 3, 28, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.72;
  ctx.fillStyle = '#2d160e';
  ctx.beginPath();
  ctx.ellipse(cx - 14, noseBaseY + 1, 8, 4, 0.20, 0, Math.PI * 2);
  ctx.ellipse(cx + 14, noseBaseY + 1, 8, 4, -0.20, 0, Math.PI * 2);
  ctx.fill();

  // Deep weathered nasolabial folds sweeping smoothly down from nostrils past goatee corners
  ctx.globalAlpha = 0.44;
  ctx.strokeStyle = pal.skinDeep;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - 32, noseBaseY + 6); ctx.quadraticCurveTo(cx - 68, noseBaseY + 52, cx - 76, yToPx(-0.125));
  ctx.moveTo(cx + 32, noseBaseY + 6); ctx.quadraticCurveTo(cx + 68, noseBaseY + 52, cx + 76, yToPx(-0.125));
  ctx.stroke();

  // Smooth soft radial cheek contour & jaw shading (ZERO hard oval edges!)
  ctx.globalAlpha = 1;
  [-110, 110].forEach((ox) => {
    const chGrad = ctx.createRadialGradient(cx + ox, yToPx(-0.072), 6, cx + ox, yToPx(-0.072), 68);
    chGrad.addColorStop(0, 'rgba(84, 48, 30, 0.24)');
    chGrad.addColorStop(0.55, 'rgba(84, 48, 30, 0.10)');
    chGrad.addColorStop(1, 'rgba(84, 48, 30, 0)');
    ctx.fillStyle = chGrad;
    ctx.beginPath();
    ctx.arc(cx + ox, yToPx(-0.072), 68, 0, Math.PI * 2);
    ctx.fill();
  });

  // =========================================================================
  // ICONIC PS2 WALTER WHITE / HEISENBERG GOATEE & THICK MUSTACHE!
  // Broad squared-off dark-brown Bryan Cranston goatee framing stern lips
  // =========================================================================
  const stacheTopY = yToPx(-0.074);
  const mouthY = yToPx(-0.104);
  const chinBeardBotY = yToPx(-0.188);

  // Soft 5-o'clock jaw stubble blend fading cleanly into skin
  const stubbleGrad = ctx.createRadialGradient(cx, yToPx(-0.132), 48, cx, yToPx(-0.132), 132);
  stubbleGrad.addColorStop(0, 'rgba(58, 34, 20, 0.24)');
  stubbleGrad.addColorStop(0.7, 'rgba(58, 34, 20, 0.10)');
  stubbleGrad.addColorStop(1, 'rgba(58, 34, 20, 0)');
  ctx.fillStyle = stubbleGrad;
  ctx.beginPath();
  ctx.arc(cx, yToPx(-0.132), 132, 0, Math.PI * 2);
  ctx.fill();

  // Outer broad squared-off Heisenberg goatee & full downward-sloping mustache
  ctx.globalAlpha = 0.96;
  ctx.fillStyle = pal.beardBase;
  ctx.beginPath();
  ctx.moveTo(cx, stacheTopY - 2);
  ctx.bezierCurveTo(cx + 42, stacheTopY - 2, cx + 78, stacheTopY + 14, cx + 82, mouthY + 16);
  ctx.bezierCurveTo(cx + 80, mouthY + 62, cx + 68, chinBeardBotY - 4, cx + 38, chinBeardBotY);
  ctx.lineTo(cx - 38, chinBeardBotY);
  ctx.bezierCurveTo(cx - 68, chinBeardBotY - 4, cx - 80, mouthY + 62, cx - 82, mouthY + 16);
  ctx.bezierCurveTo(cx - 78, stacheTopY + 14, cx - 42, stacheTopY - 2, cx, stacheTopY - 2);
  ctx.closePath();
  ctx.fill();

  // Clean mouth skin opening inside goatee (wide, flat stern closed lips like reference!)
  ctx.fillStyle = pal.skinBase;
  ctx.beginPath();
  ctx.ellipse(cx, mouthY + 11, 52, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Broad soul patch under lower lip connecting cleanly into chin beard
  ctx.fillStyle = pal.beardBase;
  ctx.beginPath();
  ctx.moveTo(cx - 22, mouthY + 20);
  ctx.lineTo(cx + 22, mouthY + 20);
  ctx.lineTo(cx + 18, mouthY + 48);
  ctx.lineTo(cx - 18, mouthY + 48);
  ctx.closePath();
  ctx.fill();

  // Deep beard core shadow under chin & under lower lip
  const beardAO = ctx.createLinearGradient(0, mouthY + 26, 0, chinBeardBotY);
  beardAO.addColorStop(0, 'rgba(20, 10, 5, 0.12)');
  beardAO.addColorStop(0.65, 'rgba(20, 10, 5, 0.34)');
  beardAO.addColorStop(1, 'rgba(14, 7, 3, 0.62)');
  ctx.fillStyle = beardAO;
  ctx.beginPath();
  ctx.ellipse(cx, mouthY + 64, 68, 48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Textured directional PS2 beard & mustache brush strokes (dark + warm chestnut + subtle grey)
  ctx.lineCap = 'round';
  for (let gx = -76; gx <= 76; gx += 4.5) {
    const absG = Math.abs(gx);
    ctx.strokeStyle = absG % 9 < 4 ? pal.beardShadow : pal.beardHi;
    ctx.lineWidth = 2.1;
    ctx.globalAlpha = 0.56;
    ctx.beginPath();
    ctx.moveTo(cx + gx, stacheTopY + 5 + absG * 0.24);
    ctx.lineTo(cx + gx * 1.03, stacheTopY + 28 + absG * 0.36);
    ctx.stroke();
  }
  for (let gx = -68; gx <= 68; gx += 5.5) {
    ctx.strokeStyle = Math.abs(gx) % 11 < 5 ? pal.beardShadow : pal.beardHi;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.52;
    ctx.beginPath();
    ctx.moveTo(cx + gx, mouthY + 24);
    ctx.lineTo(cx + gx * 0.92, chinBeardBotY - 5);
    ctx.stroke();
  }
  // Subtle salt-and-pepper grey hairs in goatee
  ctx.strokeStyle = 'rgba(205, 195, 182, 0.24)';
  ctx.lineWidth = 1.6;
  for (let gx = -56; gx <= 56; gx += 14) {
    ctx.beginPath();
    ctx.moveTo(cx + gx, mouthY + 32);
    ctx.lineTo(cx + gx * 0.90, chinBeardBotY - 10);
    ctx.stroke();
  }

  // Stern weathered lips painted cleanly inside mouth opening (shadowed upper lip, warm lower lip)
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = '#734434';
  ctx.beginPath();
  ctx.moveTo(cx - 44, mouthY + 9);
  ctx.quadraticCurveTo(cx, mouthY + 3, cx + 44, mouthY + 9);
  ctx.quadraticCurveTo(cx, mouthY + 11, cx - 44, mouthY + 9);
  ctx.fill();

  ctx.fillStyle = '#a46c56';
  ctx.beginPath();
  ctx.moveTo(cx - 38, mouthY + 10);
  ctx.quadraticCurveTo(cx, mouthY + 19, cx + 38, mouthY + 10);
  ctx.quadraticCurveTo(cx, mouthY + 12, cx - 38, mouthY + 10);
  ctx.fill();

  // Crisp stern downturned mouth parting shadow
  ctx.strokeStyle = '#2d140c';
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.84;
  ctx.beginPath();
  ctx.moveTo(cx - 45, mouthY + 12);
  ctx.quadraticCurveTo(cx, mouthY + 7, cx + 45, mouthY + 12);
  ctx.stroke();

  // Under-chin shadow fading into neck
  const chinUnder = ctx.createLinearGradient(0, yToPx(-0.165), 0, H);
  chinUnder.addColorStop(0, 'rgba(26, 14, 8, 0)');
  chinUnder.addColorStop(1, 'rgba(26, 14, 8, 0.55)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = chinUnder;
  ctx.fillRect(0, yToPx(-0.165), W, H - yToPx(-0.165));
}

/**
 * Paints the torso fabric texture:
 * - In PS2 Cutscene mode (`ps2Outfit = true`): iconic dark navy-charcoal vertical pinstriped
 *   button-up shirt with twin vertical mustard-yellow piping stripes & off-white crew undershirt!
 * - In Superlab/OVA modes: tailored open Harrington jacket over pinstriped dress shirt.
 */
function paintRealisticTorsoTexture(ctx: CanvasRenderingContext2D, pal: PaletteConfig, ps2Outfit = false) {
  const W = 512;
  const H = 512;
  const cx = W * 0.5;

  if (ps2Outfit) {
    // Base dark charcoal-navy pinstriped PS2 overshirt matching the reference image!
    ctx.fillStyle = '#232836';
    ctx.fillRect(0, 0, W, H);

    // Wide alternating muted slate-blue & dark charcoal vertical shirt bands
    const bandW = 24;
    for (let x = 0; x < W; x += bandW) {
      const idx = Math.floor(x / bandW);
      ctx.fillStyle = idx % 2 === 0 ? '#2f3649' : '#1f2431';
      ctx.fillRect(x, 0, bandW, H);
      // Crisp thin light-slate vertical pinstripe
      ctx.fillStyle = 'rgba(136, 152, 184, 0.28)';
      ctx.fillRect(x + 4, 0, 2, H);
      ctx.fillStyle = 'rgba(16, 19, 26, 0.38)';
      ctx.fillRect(x + bandW - 2, 0, 2, H);
    }

    // Center dark placket strip
    ctx.fillStyle = '#1b1f2b';
    ctx.fillRect(cx - 11, 0, 22, H);
    ctx.strokeStyle = 'rgba(128, 142, 172, 0.24)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx - 11, 0); ctx.lineTo(cx - 11, H);
    ctx.moveTo(cx + 11, 0); ctx.lineTo(cx + 11, H);
    ctx.stroke();

    // Small crisp metallic square buttons down the center placket
    for (let by = 110; by < 460; by += 68) {
      ctx.fillStyle = '#12151d';
      ctx.fillRect(cx - 5, by - 5, 10, 10);
      ctx.fillStyle = '#8b95a6';
      ctx.fillRect(cx - 3, by - 3, 6, 6);
    }

    // ICONIC TWIN VERTICAL MUSTARD-YELLOW FRONT PIPING STRIPES (stop cleanly beneath pointed collar!)
    [-46, 46].forEach((ox) => {
      // Soft darker seam flanking yellow stripe
      ctx.fillStyle = 'rgba(12, 14, 20, 0.55)';
      ctx.fillRect(cx + ox - 5, 102, 10, H - 102);
      // Warm golden-mustard vertical stripe
      const yGrad = ctx.createLinearGradient(cx + ox - 3, 0, cx + ox + 3, 0);
      yGrad.addColorStop(0, '#967c28');
      yGrad.addColorStop(0.5, '#d6b647');
      yGrad.addColorStop(1, '#8c7224');
      ctx.fillStyle = yGrad;
      ctx.fillRect(cx + ox - 3, 102, 6, H - 102);
    });

    // Clean off-white crew-neck undershirt V peeking at top center throat
    ctx.fillStyle = '#c8cbc4';
    ctx.beginPath();
    ctx.moveTo(cx - 30, 0);
    ctx.lineTo(cx + 30, 0);
    ctx.lineTo(cx, 74);
    ctx.closePath();
    ctx.fill();
    // Subtle neck shadow inside undershirt V
    const neckAO = ctx.createLinearGradient(0, 0, 0, 72);
    neckAO.addColorStop(0, 'rgba(30, 28, 26, 0.36)');
    neckAO.addColorStop(1, 'rgba(30, 28, 26, 0)');
    ctx.fillStyle = neckAO;
    ctx.fillRect(cx - 34, 0, 68, 74);

    // Subtle PS2 baked torso fold/underarm shading
    const sideAO = ctx.createLinearGradient(0, 0, W, 0);
    sideAO.addColorStop(0, 'rgba(10, 12, 18, 0.45)');
    sideAO.addColorStop(0.24, 'rgba(10, 12, 18, 0)');
    sideAO.addColorStop(0.76, 'rgba(10, 12, 18, 0)');
    sideAO.addColorStop(1, 'rgba(10, 12, 18, 0.45)');
    ctx.fillStyle = sideAO;
    ctx.fillRect(0, 0, W, H);
    return;
  }

  // Base dark Harrington jacket twill across back & flanks
  ctx.fillStyle = pal.jacketBase;
  ctx.fillRect(0, 0, W, H);

  // Tailored back seam & subtle side-panel shading
  ctx.fillStyle = pal.jacketShadow;
  ctx.fillRect(0, 0, W * 0.21, H);
  ctx.fillRect(W * 0.79, 0, W * 0.21, H);

  // Open front center: tailored pinstriped button-up dress shirt
  const shirtHalfW = 58;
  ctx.fillStyle = pal.shirtBase;
  ctx.fillRect(cx - shirtHalfW, 0, shirtHalfW * 2, H);

  // Fine woven vertical pinstripes
  ctx.strokeStyle = pal.shirtStripe;
  ctx.lineWidth = 1.8;
  for (let x = cx - shirtHalfW + 6; x < cx + shirtHalfW; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Center shirt placket + subtle vertical stitching
  ctx.fillStyle = pal.shirtShadow;
  ctx.fillRect(cx - 10, 0, 20, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 8, 0); ctx.lineTo(cx - 8, H);
  ctx.moveTo(cx + 8, 0); ctx.lineTo(cx + 8, H);
  ctx.stroke();

  // Crew-neck heather undershirt V peeking beneath top unbuttoned collar
  ctx.fillStyle = pal.undershirt;
  ctx.beginPath();
  ctx.moveTo(cx - 38, 0);
  ctx.lineTo(cx + 38, 0);
  ctx.lineTo(cx, 82);
  ctx.closePath();
  ctx.fill();

  // Soft drop shadow cast by the open jacket front edges onto the shirt
  const leftSh = ctx.createLinearGradient(cx - shirtHalfW, 0, cx - shirtHalfW + 18, 0);
  leftSh.addColorStop(0, 'rgba(6, 9, 16, 0.65)');
  leftSh.addColorStop(1, 'rgba(6, 9, 16, 0)');
  ctx.fillStyle = leftSh;
  ctx.fillRect(cx - shirtHalfW, 0, 18, H);

  const rightSh = ctx.createLinearGradient(cx + shirtHalfW, 0, cx + shirtHalfW - 18, 0);
  rightSh.addColorStop(0, 'rgba(6, 9, 16, 0.65)');
  rightSh.addColorStop(1, 'rgba(6, 9, 16, 0)');
  ctx.fillStyle = rightSh;
  ctx.fillRect(cx + shirtHalfW - 18, 0, 18, H);

  // Subtle jacket front placket stitch border
  ctx.fillStyle = pal.jacketHi;
  ctx.fillRect(cx - shirtHalfW - 12, 0, 12, H);
  ctx.fillRect(cx + shirtHalfW, 0, 12, H);
}

/**
 * Creates a matching pinstriped charcoal-navy PS2 sleeve texture (for arms & collar in PS2 mode).
 */
function createPs2SleeveTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#232836';
  ctx.fillRect(0, 0, 256, 256);

  const stripeW = 16;
  for (let x = 0; x < 256; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#2e3548' : '#1f2431';
    ctx.fillRect(x, 0, stripeW, 256);
    ctx.fillStyle = 'rgba(136, 152, 184, 0.30)';
    ctx.fillRect(x + 3, 0, 2, 256);
  }
  // Subtle elbow/cuff crease shadow baked into PS2 sleeve
  const crease = ctx.createLinearGradient(0, 0, 0, 256);
  crease.addColorStop(0, 'rgba(10, 12, 18, 0.28)');
  crease.addColorStop(0.5, 'rgba(10, 12, 18, 0)');
  crease.addColorStop(1, 'rgba(10, 12, 18, 0.34)');
  ctx.fillStyle = crease;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.8, 1.0);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Paints a high-detail lifelike hazel-green iris eye texture with radial fibers & specular glint.
 */
function createRealisticEyeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Natural sclera with faint warm corner shading
  const sclera = ctx.createRadialGradient(128, 128, 36, 128, 128, 130);
  sclera.addColorStop(0, '#eef1f4');
  sclera.addColorStop(0.75, '#dce1e6');
  sclera.addColorStop(1, '#c4b8b8');
  ctx.fillStyle = sclera;
  ctx.fillRect(0, 0, 256, 256);

  // Soft upper-eyelid ambient occlusion across top of eyeball
  const topAO = ctx.createLinearGradient(0, 0, 0, 128);
  topAO.addColorStop(0, 'rgba(26, 30, 40, 0.45)');
  topAO.addColorStop(1, 'rgba(26, 30, 40, 0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, 256, 128);

  const cx = 128;
  const cy = 128;

  // Dark outer limbal ring
  ctx.fillStyle = '#182422';
  ctx.beginPath();
  ctx.arc(cx, cy, 40, 0, Math.PI * 2);
  ctx.fill();

  // Multi-tone steel-hazel-green iris (authentic Walter White eye color!)
  const irisGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 35);
  irisGrad.addColorStop(0, '#6a7048');
  irisGrad.addColorStop(0.55, '#3b5c58');
  irisGrad.addColorStop(1, '#1e3330');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 35, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris stroma fibers
  ctx.strokeStyle = 'rgba(155, 195, 178, 0.38)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI * 2) / 36;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
    ctx.lineTo(cx + Math.cos(a) * 33, cy + Math.sin(a) * 33);
    ctx.stroke();
  }

  // Deep pupil
  ctx.fillStyle = '#080b0e';
  ctx.beginPath();
  ctx.arc(cx, cy, 15.5, 0, Math.PI * 2);
  ctx.fill();

  // Crisp studio catchlight
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - 10, cy - 9, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(180, 238, 255, 0.65)';
  ctx.beginPath();
  ctx.arc(cx + 9, cy + 10, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ArticulatedFinger {
  proximalPivot: THREE.Group;
  distalPivot: THREE.Group;
  restX: number;
  flexScale: number;
}

interface ArticulatedArmRig {
  side: number;
  shoulderOrigin: THREE.Vector3;
  upperSleeve: THREE.Mesh;
  elbowJoint: THREE.Mesh;
  forearmSleeve: THREE.Mesh;
  jacketCuff: THREE.Mesh;
  wristGroup: THREE.Group;
  gloveCuff: THREE.Mesh;
  watchGroup?: THREE.Group;
  handShadow: THREE.Mesh;
  fingers: ArticulatedFinger[];
  thumbProx: THREE.Group;
  thumbDist: THREE.Group;
  currentWristPos: THREE.Vector3;
  currentWristRot: THREE.Euler;
  currentCurl: number;
}

/**
 * Builds the lifelike, ultra-detailed 3D Seated Walter White ("Heisenberg") rig:
 * - Sculpted anatomical head, brow ridge, cheekbones, ears, nose, lifelike hazel eyes, wire-rim glasses, detailed goatee
 * - Iconic toggleable Black Heisenberg Pork Pie Hat (wool felt crown, curled snap brim, satin hatband & brass pin)
 * - Tailored realistic body with open Harrington jacket, folded collar, welt pockets, brass zipper, pinstriped shirt, leather belt & seated legs
 * - Toggleable Black Nitrile Laboratory Gloves with rolled cuffs + multi-jointed 5-finger articulated hands
 * - Real-time 2-bone arm reach & interactive 3D prop grabbing (blue crystal, amber beaker, dropper pipette, hat brim tip!)
 */
export function buildWalter3D(
  pal: PaletteConfig,
  starGlintTex: THREE.CanvasTexture,
  contactShadowTex: THREE.CanvasTexture,
  maxAnisotropy: number,
): Walter3DRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  // Seated comfortably on the 3D ergonomic lab chair behind the epoxy workbench (back edge z = -0.34)
  group.position.set(0, 0, -0.58);

  // Procedural High-Fidelity Surface Maps
  const skinBumpTex = track(createSkinBumpTexture(maxAnisotropy));
  const fabricBumpTex = track(createFabricBumpTexture(maxAnisotropy));
  const hairBumpTex = track(createHairBumpTexture(maxAnisotropy));
  const heisenbergTex = track(createHeisenbergShadowTexture());
  const eyeTex = track(createRealisticEyeTexture());
  const ps2SleeveTex = track(createPs2SleeveTexture(maxAnisotropy));

  const headCanvas = document.createElement('canvas');
  headCanvas.width = 1024;
  headCanvas.height = 1024;
  const headCtx = headCanvas.getContext('2d')!;
  paintRealisticHeadTexture(headCtx, pal);
  const headTex = track(new THREE.CanvasTexture(headCanvas));
  headTex.colorSpace = THREE.SRGBColorSpace;
  headTex.anisotropy = maxAnisotropy;

  const torsoCanvas = document.createElement('canvas');
  torsoCanvas.width = 512;
  torsoCanvas.height = 512;
  const torsoCtx = torsoCanvas.getContext('2d')!;
  paintRealisticTorsoTexture(torsoCtx, pal, pal.key === 'ps2');
  const torsoTex = track(new THREE.CanvasTexture(torsoCanvas));
  torsoTex.colorSpace = THREE.SRGBColorSpace;
  torsoTex.anisotropy = maxAnisotropy;

  // =========================================================================
  // STYLIZED MATTE-NOIR / SCULPTURAL PBR MATERIALS (Fern + C++ 3D Styles + Cel)
  // =========================================================================
  const headMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: headTex,
      bumpMap: skinBumpTex,
      bumpScale: 0.0012,
      roughness: 0.84,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.22,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(pal.skinHi),
      emissive: new THREE.Color(pal.skinDeep),
      emissiveIntensity: 0.06,
    }),
  );

  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.skinBase),
      bumpMap: skinBumpTex,
      bumpScale: 0.0010,
      roughness: 0.85,
      metalness: 0.0,
      clearcoat: 0.0,
      sheen: 0.18,
      sheenRoughness: 0.82,
      sheenColor: new THREE.Color(pal.skinHi),
      emissive: new THREE.Color(pal.skinDeep),
      emissiveIntensity: 0.06,
    }),
  );

  const beardMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.beardBase),
      bumpMap: hairBumpTex,
      bumpScale: 0.004,
      roughness: 0.92,
      metalness: 0.0,
      emissive: new THREE.Color(pal.beardShadow),
      emissiveIntensity: 0.07,
    }),
  );

  // Black Nitrile Chemistry Gloves (Matte-satin elastomer with clearcoat sheen!)
  const gloveMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#131720'),
      bumpMap: skinBumpTex,
      bumpScale: 0.0022,
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.48,
      clearcoatRoughness: 0.28,
      sheen: 0.22,
      sheenColor: new THREE.Color('#4a5b75'),
    }),
  );

  // Dynamic Hand Material (swapped seamlessly between black nitrile gloves and bare realistic skin!)
  const handMeshList: THREE.Mesh[] = [];

  const torsoMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: torsoTex,
      bumpMap: fabricBumpTex,
      bumpScale: 0.007,
      roughness: 0.80,
      metalness: 0.04,
      sheen: 0.38,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color(pal.jacketHi),
      emissive: new THREE.Color(pal.jacketShadow),
      emissiveIntensity: 0.08,
    }),
  );

  const jacketMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.jacketBase),
      bumpMap: fabricBumpTex,
      bumpScale: 0.008,
      roughness: 0.78,
      metalness: 0.05,
      sheen: 0.42,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color(pal.jacketHi),
      emissive: new THREE.Color(pal.jacketShadow),
      emissiveIntensity: 0.08,
    }),
  );

  const jacketCuffMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.jacketShadow),
      bumpMap: fabricBumpTex,
      bumpScale: 0.012,
      roughness: 0.88,
      metalness: 0.03,
    }),
  );

  const jacketLapelMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(pal.jacketHi),
      bumpMap: fabricBumpTex,
      bumpScale: 0.007,
      roughness: 0.74,
      metalness: 0.05,
      sheen: 0.44,
      emissive: new THREE.Color(pal.jacketShadow),
      emissiveIntensity: 0.08,
    }),
  );

  const shirtCollarMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.shirtBase).multiplyScalar(1.18),
      bumpMap: fabricBumpTex,
      bumpScale: 0.005,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );

  const zipperMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.zipperGold),
      roughness: 0.22,
      metalness: 0.92,
    }),
  );

  const frameMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(pal.frameMetal),
      roughness: 0.16,
      metalness: 0.94,
    }),
  );

  const watchMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#a8b6c6',
      roughness: 0.20,
      metalness: 0.92,
    }),
  );

  const watchFaceMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d8e8f2',
      emissive: '#6ad2ff',
      emissiveIntensity: 0.22,
      roughness: 0.12,
    }),
  );

  const buttonMat = track(
    new THREE.MeshStandardMaterial({
      color: '#182130',
      roughness: 0.20,
      metalness: 0.35,
    }),
  );

  // Optional anime cel contour outline (hidden in Noir Matte & Faceted Poly, enabled in 80s Cel OVA!)
  const subtleInkMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(pal.jacketLine),
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.78,
      visible: false,
    }),
  );

  const addSculptMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    outlineScale = 0,
    castShadow = true,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (outlineScale > 1.0) {
      const outline = new THREE.Mesh(geo, subtleInkMat);
      outline.scale.setScalar(outlineScale);
      mesh.add(outline);
    }
    return mesh;
  };

  // =========================================================================
  // 1. PREMIUM ERGONOMIC 3D LAB CHAIR (Quilted Leather, Chrome Trim & Armrests)
  // =========================================================================
  const chairGroup = new THREE.Group();
  const chairLeatherMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#171d28',
      bumpMap: fabricBumpTex,
      bumpScale: 0.005,
      roughness: 0.48,
      metalness: 0.12,
      clearcoat: 0.24,
      clearcoatRoughness: 0.45,
    }),
  );
  const chairSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: '#6b7e96',
      roughness: 0.22,
      metalness: 0.90,
    }),
  );
  const casterMat = track(
    new THREE.MeshStandardMaterial({
      color: '#11151d',
      roughness: 0.65,
      metalness: 0.15,
    }),
  );

  // Sculpted seat cushion + chrome height lever
  const seatCushion = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.085, 0.52)), chairLeatherMat);
  seatCushion.position.set(0, 0.54, 0.02);
  chairGroup.add(seatCushion);

  const heightLever = new THREE.Mesh(track(new THREE.CylinderGeometry(0.009, 0.009, 0.18, 8)), chairSteelMat);
  heightLever.rotation.z = Math.PI / 2;
  heightLever.position.set(0.24, 0.47, 0.06);
  chairGroup.add(heightLever);

  const piston = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.046, 0.48, 16)), chairSteelMat);
  piston.position.set(0, 0.26, 0.0);
  chairGroup.add(piston);

  // 5-star aluminum caster base + dual wheels
  const legGeo = track(new THREE.BoxGeometry(0.044, 0.034, 0.36));
  const wheelGeo = track(new THREE.CylinderGeometry(0.028, 0.028, 0.036, 12));
  wheelGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const leg = new THREE.Mesh(legGeo, chairSteelMat);
    leg.position.set(Math.sin(a) * 0.17, 0.06, Math.cos(a) * 0.17);
    leg.rotation.y = a;
    chairGroup.add(leg);

    const wheel = new THREE.Mesh(wheelGeo, casterMat);
    wheel.position.set(Math.sin(a) * 0.33, 0.03, Math.cos(a) * 0.33);
    wheel.rotation.y = a;
    chairGroup.add(wheel);
  }

  // Curved brushed-steel backrest spine
  const spineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.52, -0.22),
    new THREE.Vector3(0, 0.68, -0.34),
    new THREE.Vector3(0, 1.24, -0.34),
    new THREE.Vector3(0, 1.56, -0.30),
  ]);
  chairGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(spineCurve, 20, 0.022, 12, false)), chairSteelMat));

  // Contoured padded backrest + quilted lumbar bolster cushions
  const backrestShape = new THREE.Shape();
  backrestShape.moveTo(-0.26, -0.30);
  backrestShape.quadraticCurveTo(-0.31, 0.04, -0.24, 0.35);
  backrestShape.quadraticCurveTo(0, 0.44, 0.24, 0.35);
  backrestShape.quadraticCurveTo(0.31, 0.04, 0.26, -0.30);
  backrestShape.quadraticCurveTo(0, -0.34, -0.26, -0.30);
  const backrestGeo = track(
    new THREE.ExtrudeGeometry(backrestShape, {
      depth: 0.058,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 4,
    }),
  );
  backrestGeo.center();
  const backrest = addSculptMesh(chairGroup, backrestGeo, chairLeatherMat, 1.02);
  backrest.position.set(0, 1.25, -0.27);
  backrest.rotation.x = -0.07;

  // Horizontal quilted bolster ridges on backrest
  for (let r = 0; r < 3; r++) {
    const bolster = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.018, 0.42, 6, 12)), chairLeatherMat);
    bolster.rotation.z = Math.PI / 2;
    bolster.position.set(0, 1.08 + r * 0.16, -0.235 - r * 0.01);
    chairGroup.add(bolster);
  }

  // Brushed chrome top push-handle bar tucked neatly behind Walter's shoulders
  const backrestRim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.011, 0.011, 0.34, 14)), chairSteelMat);
  backrestRim.rotation.z = Math.PI / 2;
  backrestRim.position.set(0, 1.48, -0.295);
  chairGroup.add(backrestRim);

  // Padded side armrests
  [-1, 1].forEach((sx) => {
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 0.33, 12)), chairSteelMat);
    post.position.set(sx * 0.345, 0.70, -0.02);
    chairGroup.add(post);
    const pad = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.026, 0.26, 6, 12)), chairLeatherMat);
    pad.rotation.x = Math.PI / 2;
    pad.scale.set(1.25, 0.65, 1.0);
    pad.position.set(sx * 0.345, 0.87, 0.02);
    chairGroup.add(pad);
  });

  group.add(chairGroup);

  // =========================================================================
  // 2. LIFELIKE SEATED LOWER BODY (Hips, Leather Belt, Thighs, Knees, Shins & Shoes)
  // =========================================================================
  const trouserMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1c222d',
      bumpMap: fabricBumpTex,
      bumpScale: 0.006,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );
  const beltLeatherMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1c1512',
      roughness: 0.42,
      metalness: 0.12,
    }),
  );
  const shoeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#221c18',
      roughness: 0.54,
      metalness: 0.08,
    }),
  );

  // Seated pelvis & leather belt + brushed steel buckle
  const pelvis = new THREE.Mesh(track(new THREE.CylinderGeometry(0.21, 0.22, 0.22, 24)), trouserMat);
  pelvis.scale.set(1.16, 1, 0.76);
  pelvis.position.set(0, 0.68, 0.0);
  group.add(pelvis);

  const belt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.218, 0.218, 0.036, 24)), beltLeatherMat);
  belt.scale.set(1.17, 1, 0.78);
  belt.position.set(0, 0.77, 0.0);
  group.add(belt);

  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.052, 0.042, 0.016)), chairSteelMat);
  buckle.position.set(0, 0.77, 0.172);
  group.add(buckle);

  // Thighs, knees, shins, and Wallabee-style shoes grounded at floor (y = 0) inside the bench knee-well!
  const thighGeo = track(new THREE.CapsuleGeometry(0.092, 0.34, 8, 16));
  thighGeo.rotateX(Math.PI / 2);
  const shinGeo = track(new THREE.CapsuleGeometry(0.068, 0.42, 8, 14));
  const shoeGeo = track(new THREE.CapsuleGeometry(0.055, 0.14, 6, 12));
  shoeGeo.rotateX(Math.PI / 2);

  [-0.128, 0.128].forEach((tx) => {
    const thigh = new THREE.Mesh(thighGeo, trouserMat);
    thigh.position.set(tx, 0.65, 0.22);
    group.add(thigh);

    const shin = new THREE.Mesh(shinGeo, trouserMat);
    shin.position.set(tx * 1.06, 0.35, 0.42);
    shin.rotation.x = 0.06;
    group.add(shin);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.scale.set(1.0, 0.68, 1.0);
    shoe.position.set(tx * 1.06, 0.042, 0.49);
    group.add(shoe);
  });

  // =========================================================================
  // 3. LIFELIKE ANATOMICAL UPPER BODY (Tailored Chest, Open Harrington Jacket, Shirt Collar, Pockets)
  // =========================================================================
  const upperBody = new THREE.Group();
  upperBody.position.set(0, 0.78, 0.02);
  group.add(upperBody);

  // Sculpted human torso silhouette (natural waist taper, fuller ribcage/pectorals, sloped trapezius)
  const torsoPts = [
    new THREE.Vector2(0.190, 0.0),
    new THREE.Vector2(0.208, 0.12),
    new THREE.Vector2(0.232, 0.28),
    new THREE.Vector2(0.254, 0.46), // chest breadth
    new THREE.Vector2(0.244, 0.56), // upper chest
    new THREE.Vector2(0.195, 0.635), // trapezius slope
    new THREE.Vector2(0.118, 0.682), // collar base
    new THREE.Vector2(0.082, 0.692),
  ];
  const torsoGeo = track(new THREE.LatheGeometry(torsoPts, 44));
  // Rotate +PI so LatheGeometry UV u=0.5 faces dead-center FRONT (+Z) and seam u=0/1 is at BACK (-Z)
  torsoGeo.rotateY(Math.PI);
  torsoGeo.scale(1.18, 1.0, 0.69);
  const torsoMesh = addSculptMesh(upperBody, torsoGeo, torsoMat, 1.018);
  torsoMesh.position.set(0, 0.015, 0);

  // Tailored masculine Harrington jacket details (shown in 80s OVA / Noir / Poly modes)
  const harringtonDetailsGroup = new THREE.Group();
  upperBody.add(harringtonDetailsGroup);

  [-1, 1].forEach((side) => {
    const jacketFacing = new THREE.Mesh(track(new THREE.BoxGeometry(0.044, 0.50, 0.012)), jacketLapelMat);
    jacketFacing.position.set(side * 0.118, 0.34, 0.162);
    jacketFacing.rotation.y = side * -0.22;
    harringtonDetailsGroup.add(jacketFacing);

    const pocketTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.088, 0.016, 0.014)), jacketLapelMat);
    pocketTrim.position.set(side * 0.185, 0.24, 0.146);
    pocketTrim.rotation.y = side * -0.42;
    pocketTrim.rotation.z = side * 0.35;
    harringtonDetailsGroup.add(pocketTrim);

    const zipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.095, 0.05, 0.142),
      new THREE.Vector3(side * 0.104, 0.24, 0.166),
      new THREE.Vector3(side * 0.108, 0.45, 0.174),
      new THREE.Vector3(side * 0.096, 0.61, 0.148),
    ]);
    harringtonDetailsGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(zipCurve, 16, 0.0052, 8, false)), zipperMat));

    if (side < 0) {
      const slider = new THREE.Mesh(track(new THREE.BoxGeometry(0.018, 0.032, 0.016)), zipperMat);
      slider.position.set(side * 0.096, 0.085, 0.149);
      harringtonDetailsGroup.add(slider);
    }

    const shirtCollarWing = new THREE.Mesh(track(new THREE.BoxGeometry(0.062, 0.048, 0.014)), shirtCollarMat);
    shirtCollarWing.position.set(side * 0.055, 0.648, 0.108);
    shirtCollarWing.rotation.y = side * -0.45;
    shirtCollarWing.rotation.z = side * -0.28;
    shirtCollarWing.rotation.x = 0.22;
    harringtonDetailsGroup.add(shirtCollarWing);

    const lapelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.092, 0.675, 0.038),
      new THREE.Vector3(side * 0.132, 0.645, 0.105),
      new THREE.Vector3(side * 0.112, 0.585, 0.156),
    ]);
    const lapelMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(lapelCurve, 14, 0.022, 10, false)),
      jacketLapelMat,
    );
    lapelMesh.scale.set(1.0, 1.0, 0.65);
    lapelMesh.castShadow = true;
    harringtonDetailsGroup.add(lapelMesh);
  });

  // 5 3D Shirt Buttons along front center placket (Harrington mode)
  const btnGeo = track(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 12));
  btnGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 5; i++) {
    const btn = new THREE.Mesh(btnGeo, buttonMat);
    const ty = 0.55 - i * 0.092;
    const tz = 0.172 - Math.abs(i - 1.2) * 0.007;
    btn.position.set(0, ty, tz);
    harringtonDetailsGroup.add(btn);
  }

  const backCollarGeo = track(
    new THREE.CylinderGeometry(0.128, 0.145, 0.082, 26, 1, false, Math.PI * 0.56, Math.PI * 0.88),
  );
  const backCollar = addSculptMesh(harringtonDetailsGroup, backCollarGeo, jacketLapelMat, 1.02);
  backCollar.position.set(0, 0.688, -0.012);

  const waistHem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.205, 0.198, 0.065, 28)), jacketCuffMat);
  waistHem.scale.set(1.18, 1, 0.70);
  waistHem.position.set(0, 0.032, 0);
  harringtonDetailsGroup.add(waistHem);

  // PS2 Heisenberg Iconic Pinstriped Button-Up Shirt Collar + White Crew Undershirt Neckline
  const ps2CollarGroup = new THREE.Group();
  upperBody.add(ps2CollarGroup);

  const ps2CollarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ps2SleeveTex,
      roughness: 0.90,
      metalness: 0.02,
    }),
  );
  const ps2InnerCollarMat = track(
    new THREE.MeshStandardMaterial({
      color: '#20242c',
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const ps2UndershirtMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cfd2cc',
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  // Off-white crew-neck undershirt peeking cleanly at base of throat
  const undershirtRim = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.083, 0.098, 0.048, 22)),
    ps2UndershirtMat,
  );
  undershirtRim.position.set(0, 0.668, 0.018);
  ps2CollarGroup.add(undershirtRim);

  // Dark collar stand wrapping behind the neck
  const ps2BackCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.112, 0.126, 0.072, 22, 1, false, Math.PI * 0.45, Math.PI * 1.10)),
    ps2InnerCollarMat,
  );
  ps2BackCollar.position.set(0, 0.686, -0.008);
  ps2CollarGroup.add(ps2BackCollar);

  // Wide pointed folded pinstriped shirt collar wings draped cleanly across upper chest!
  const ps2WingShape = new THREE.Shape();
  ps2WingShape.moveTo(0, 0.048);
  ps2WingShape.lineTo(0.108, 0.020);
  ps2WingShape.lineTo(0.116, -0.056);
  ps2WingShape.lineTo(0.018, -0.024);
  ps2WingShape.closePath();
  const ps2WingGeo = track(
    new THREE.ExtrudeGeometry(ps2WingShape, {
      depth: 0.010,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 1,
    }),
  );
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(ps2WingGeo, ps2CollarMat);
    wing.scale.set(side, 1.0, 1.0);
    wing.position.set(side * 0.044, 0.648, 0.106);
    wing.rotation.y = side * -0.26;
    wing.rotation.x = 0.14;
    wing.rotation.z = side * -0.06;
    wing.castShadow = true;
    ps2CollarGroup.add(wing);

    // Inner dark shirt collar lapel tucked between undershirt and outer pinstriped wing
    const innerFold = new THREE.Mesh(track(new THREE.BoxGeometry(0.052, 0.046, 0.012)), ps2InnerCollarMat);
    innerFold.position.set(side * 0.046, 0.654, 0.098);
    innerFold.rotation.y = side * -0.36;
    innerFold.rotation.z = side * -0.26;
    innerFold.rotation.x = 0.16;
    ps2CollarGroup.add(innerFold);
  });

  // Broad tailored masculine shoulder yoke & deltoid caps (natural human silhouette, never boxy!)
  const shoulderYokeGeo = track(new THREE.CapsuleGeometry(0.092, 0.48, 12, 20));
  shoulderYokeGeo.rotateZ(Math.PI / 2);
  const shoulderYoke = addSculptMesh(upperBody, shoulderYokeGeo, jacketMat, 1.018);
  shoulderYoke.scale.set(1.02, 0.78, 0.78);
  shoulderYoke.position.set(0, 0.562, -0.008);

  // =========================================================================
  // 4. CLEAN SCULPTED NECK & CONTINUOUS ASARO-PLANE WALTER WHITE HEAD
  // =========================================================================
  const neckGeo = track(new THREE.CylinderGeometry(0.075, 0.094, 0.145, 24));
  const neckMesh = addSculptMesh(upperBody, neckGeo, skinMat, 0);
  neckMesh.position.set(0, 0.706, 0.014);

  // Head pivot group seated naturally close above collar (authentic adult proportion!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.826, 0.025);
  upperBody.add(headPivot);

  // Single unified mathematically-sculpted Asaro-plane masculine head mesh
  const headGeo = track(createSculptedWalterHeadGeometry());
  const headMesh = addSculptMesh(headPivot, headGeo, headMat, 1.016);
  headMesh.position.set(0, 0.082, 0);

  // Sleek Stylized Beveled Ears (flat sculptural profile tucked neatly behind temples — zero spheres/rings!)
  const earShape = new THREE.Shape();
  earShape.moveTo(0, -0.028);
  earShape.lineTo(0.016, -0.022);
  earShape.quadraticCurveTo(0.024, 0.008, 0.016, 0.032);
  earShape.lineTo(0.002, 0.036);
  earShape.lineTo(-0.004, 0.016);
  earShape.lineTo(-0.004, -0.022);
  earShape.closePath();
  const earGeo = track(
    new THREE.ExtrudeGeometry(earShape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 2,
    }),
  );
  earGeo.center();

  [-1, 1].forEach((sx) => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(sx, 1.0, 1.0);
    ear.position.set(sx * 0.123, 0.082, -0.012);
    ear.rotation.y = sx * -0.42;
    ear.rotation.z = sx * -0.08;
    ear.castShadow = true;
    ear.receiveShadow = true;
    headPivot.add(ear);
  });

  // Recessed Stern Hooded Eyes tucked naturally inside the carved orbital eye sockets!
  const eyeBallGeo = track(new THREE.SphereGeometry(0.0205, 20, 14));
  eyeBallGeo.scale(1.06, 0.76, 0.56);
  const eyeBallMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: eyeTex,
      roughness: 0.36,
      metalness: 0.0,
    }),
  );
  const upperLidGeo = track(new THREE.SphereGeometry(0.0222, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58));
  upperLidGeo.scale(1.08, 0.84, 0.64);

  // Clean Angular Chiseled Eyebrows (beveled wedge geometry, ZERO round capsules!)
  const browShape = new THREE.Shape();
  browShape.moveTo(-0.026, -0.0045);
  browShape.lineTo(0.022, -0.0055);
  browShape.lineTo(0.026, 0.0042);
  browShape.lineTo(-0.018, 0.0062);
  browShape.closePath();
  const browGeo = track(
    new THREE.ExtrudeGeometry(browShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0014,
      bevelSegments: 1,
    }),
  );
  browGeo.center();

  const leftEyeLid = new THREE.Mesh(upperLidGeo, skinMat);
  const rightEyeLid = new THREE.Mesh(upperLidGeo, skinMat);
  const leftBrow = new THREE.Mesh(browGeo, beardMat);
  const rightBrow = new THREE.Mesh(browGeo, beardMat);
  rightBrow.scale.x = -1;
  headPivot.add(leftBrow, rightBrow);

  [-1, 1].forEach((sx) => {
    const ex = sx * 0.048;
    const ey = 0.096;
    const ez = 0.114;

    const eyeball = new THREE.Mesh(eyeBallGeo, eyeBallMat);
    eyeball.position.set(ex, ey, ez);
    eyeball.rotation.y = -Math.PI / 2;
    headPivot.add(eyeball);

    // Subtle crisp upper lash line
    const lash = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.040, 0.0032, 0.005)),
      track(new THREE.MeshBasicMaterial({ color: pal.beardLine })),
    );
    lash.position.set(ex, ey + 0.010, ez + 0.014);
    headPivot.add(lash);

    const lid = sx < 0 ? leftEyeLid : rightEyeLid;
    lid.position.set(ex, ey, ez);
    headPivot.add(lid);

    const brow = sx < 0 ? leftBrow : rightBrow;
    brow.position.set(ex, ey + 0.032, 0.142);
    brow.rotation.y = sx * 0.16;
  });

  // Soft gradient Heisenberg brow shadow veil (activates smoothly in Heisenberg Glare or under hat brim!)
  const heisenbergShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: heisenbergTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const heisenbergShadow = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.148, 0.144, 0.105, 32, 1, true, -Math.PI * 0.34, Math.PI * 0.68)),
    heisenbergShadowMat,
  );
  heisenbergShadow.position.set(0, 0.108, 0.012);
  headPivot.add(heisenbergShadow);

  // =========================================================================
  // 5. CRISP ANIMATED MOUTH (Conforms Flush Inside Painted Sculpted Goatee!)
  // =========================================================================
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.026, 0.135);
  headPivot.add(mouthGroup);

  const mouthCavity = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.040, 0.017)),
    track(new THREE.MeshBasicMaterial({ color: '#2b1312' })),
  );
  mouthCavity.visible = false;
  mouthGroup.add(mouthCavity);

  const upperTeeth = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.034, 0.0055)),
    track(new THREE.MeshBasicMaterial({ color: '#ece6db' })),
  );
  upperTeeth.position.set(0, 0.004, 0.001);
  upperTeeth.visible = false;
  mouthGroup.add(upperTeeth);

  const mouthLine = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.042, 0.0028, 0.003)),
    track(new THREE.MeshBasicMaterial({ color: pal.beardLine })),
  );
  mouthGroup.add(mouthLine);

  // =========================================================================
  // 6. ICONIC BLACK HEISENBERG PORK PIE HAT (6-Part Composite Wool Felt Hat!)
  // =========================================================================
  const hatGroup = new THREE.Group();
  // Level, low-sitting matte charcoal-black PS2 Heisenberg Pork Pie Hat
  hatGroup.position.set(0, 0.160, 0.008);
  hatGroup.rotation.set(0.025, 0, 0);
  hatGroup.scale.setScalar(1.06);
  headPivot.add(hatGroup);

  const hatFeltMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d1e22'),
      bumpMap: fabricBumpTex,
      bumpScale: 0.004,
      roughness: 0.92,
      metalness: 0.02,
      sheen: 0.08,
      sheenRoughness: 0.86,
      sheenColor: new THREE.Color('#3b3e46'),
    }),
  );

  const hatBandMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#121316'),
      roughness: 0.72,
      metalness: 0.05,
      clearcoat: 0.04,
      clearcoatRoughness: 0.65,
    }),
  );

  // Part 1: Flat-top low-poly Pork Pie Crown
  const crownPts = [
    new THREE.Vector2(0.156, 0.0),
    new THREE.Vector2(0.152, 0.048),
    new THREE.Vector2(0.142, 0.112),
    new THREE.Vector2(0.132, 0.136),
    new THREE.Vector2(0.112, 0.140),
    new THREE.Vector2(0.088, 0.128),
    new THREE.Vector2(0.058, 0.134),
    new THREE.Vector2(0.001, 0.136),
  ];
  const crownGeo = track(new THREE.LatheGeometry(crownPts, 28));
  crownGeo.scale(0.98, 1.0, 1.08);
  const crownMesh = addSculptMesh(hatGroup, crownGeo, hatFeltMat, 1.015);
  crownMesh.position.y = 0.004;

  // Part 2: Crisp horizontal snap-brim with subtle upturned outer edge
  const brimPts = [
    new THREE.Vector2(0.152, 0.006),
    new THREE.Vector2(0.194, 0.000),
    new THREE.Vector2(0.228, 0.005),
    new THREE.Vector2(0.244, 0.016),
    new THREE.Vector2(0.240, 0.022),
    new THREE.Vector2(0.214, 0.012),
    new THREE.Vector2(0.152, 0.013),
  ];
  const brimGeo = track(new THREE.LatheGeometry(brimPts, 32));
  brimGeo.scale(1.01, 1.0, 1.10);
  const brimMesh = addSculptMesh(hatGroup, brimGeo, hatFeltMat, 1.012);
  brimMesh.position.y = 0.002;

  // Part 3: Matte grosgrain hatband ribbon wrapping crown base
  const bandGeo = track(new THREE.CylinderGeometry(0.151, 0.157, 0.036, 28, 1, true));
  bandGeo.scale(0.985, 1.0, 1.085);
  const bandMesh = new THREE.Mesh(bandGeo, hatBandMat);
  bandMesh.position.y = 0.026;
  hatGroup.add(bandMesh);

  // Part 4 & 5: Folded left-side grosgrain ribbon bow + metallic brass hat pin accent!
  const bowGroup = new THREE.Group();
  bowGroup.position.set(-0.154, 0.030, 0.032);
  bowGroup.rotation.y = -0.22;
  hatGroup.add(bowGroup);

  const bowKnot = new THREE.Mesh(track(new THREE.BoxGeometry(0.012, 0.036, 0.016)), hatBandMat);
  bowGroup.add(bowKnot);
  const bowLoopF = new THREE.Mesh(track(new THREE.BoxGeometry(0.010, 0.030, 0.032)), hatBandMat);
  bowLoopF.position.z = 0.022;
  const bowLoopB = new THREE.Mesh(track(new THREE.BoxGeometry(0.010, 0.030, 0.032)), hatBandMat);
  bowLoopB.position.z = -0.022;
  const hatPin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0022, 0.0022, 0.038, 8)), zipperMat);
  hatPin.rotation.x = 0.35;
  hatPin.position.set(-0.007, 0.008, 0.008);
  const pinHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.0045, 8, 8)), zipperMat);
  pinHead.position.set(-0.007, 0.026, 0.015);
  bowGroup.add(bowLoopF, bowLoopB, hatPin, pinHead);

  // =========================================================================
  // 7. ICONIC GOLD WIRE-RIM RECTANGULAR GLASSES + LENS GLINT SWEEP
  // =========================================================================
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.094, 0.158);
  headPivot.add(glassesGroup);

  const lensMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#dce4df',
      transparent: true,
      opacity: 0.07,
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 0.45,
      clearcoatRoughness: 0.12,
      depthWrite: false,
    }),
  );

  const glintBarMat = track(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  const glintBars: THREE.Mesh[] = [];

  [-1, 1].forEach((sx) => {
    const lx = sx * 0.049;
    const lw = 0.039;
    const lh = 0.025;
    const framePts = [
      new THREE.Vector3(lx - lw, lh, 0),
      new THREE.Vector3(lx + lw, lh, 0),
      new THREE.Vector3(lx + lw * 0.94, -lh, 0),
      new THREE.Vector3(lx - lw * 0.94, -lh, 0),
      new THREE.Vector3(lx - lw, lh, 0),
    ];
    const frameCurve = new THREE.CatmullRomCurve3(framePts, false, 'catmullrom', 0.18);
    glassesGroup.add(
      new THREE.Mesh(track(new THREE.TubeGeometry(frameCurve, 24, 0.0024, 6, false)), frameMetalMat),
    );

    const lens = new THREE.Mesh(track(new THREE.PlaneGeometry(lw * 1.92, lh * 1.92)), lensMat);
    lens.position.set(lx, 0, -0.001);
    glassesGroup.add(lens);

    const gBar = new THREE.Mesh(track(new THREE.PlaneGeometry(0.014, lh * 1.85)), glintBarMat);
    gBar.position.set(lx, 0, 0.003);
    gBar.rotation.z = -0.42;
    glassesGroup.add(gBar);
    glintBars.push(gBar);

    const nosePad = new THREE.Mesh(track(new THREE.SphereGeometry(0.0038, 6, 6)), lensMat);
    nosePad.position.set(sx * 0.010, 0.002, -0.007);
    glassesGroup.add(nosePad);

    const templeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.088, 0.009, -0.002),
      new THREE.Vector3(sx * 0.120, 0.007, -0.088),
      new THREE.Vector3(sx * 0.124, -0.018, -0.182),
    ]);
    glassesGroup.add(
      new THREE.Mesh(track(new THREE.TubeGeometry(templeCurve, 14, 0.0022, 6, false)), frameMetalMat),
    );
  });

  const bridge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.0020, 0.0020, 0.022, 6)), frameMetalMat);
  bridge.rotation.z = Math.PI / 2;
  bridge.position.set(0, 0.009, 0.002);
  glassesGroup.add(bridge);

  const starGlintMat = track(
    new THREE.SpriteMaterial({
      map: starGlintTex,
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const starGlint = new THREE.Sprite(starGlintMat);
  starGlint.position.set(-0.070, 0.018, 0.014);
  starGlint.scale.set(0.15, 0.15, 1);
  glassesGroup.add(starGlint);

  // =========================================================================
  // 8. ARTICULATED 2-BONE ARMS + BLACK NITRILE GLOVED HANDS + INTERACTIVE GRABBED PROPS!
  // =========================================================================
  const upperArmGeo = track(new THREE.CylinderGeometry(0.082, 0.072, 1.0, 18));
  const forearmGeo = track(new THREE.CylinderGeometry(0.068, 0.055, 1.0, 18));
  const elbowGeo = track(new THREE.SphereGeometry(0.072, 16, 14));
  const cuffGeo = track(new THREE.CylinderGeometry(0.057, 0.061, 0.064, 18));
  const gloveBeadGeo = track(new THREE.TorusGeometry(0.044, 0.006, 8, 20));
  const knuckleGeo = track(new THREE.SphereGeometry(0.012, 10, 8));
  const proxGeo = track(new THREE.CapsuleGeometry(0.0108, 0.036, 6, 10));
  proxGeo.rotateX(Math.PI / 2);
  proxGeo.translate(0, 0, 0.024);
  const distGeo = track(new THREE.CapsuleGeometry(0.0094, 0.030, 6, 10));
  distGeo.rotateX(Math.PI / 2);
  distGeo.translate(0, 0, 0.020);

  const buildArticulatedArm = (side: number): ArticulatedArmRig => {
    const shoulderOrigin = new THREE.Vector3(side * 0.268, 0.545, -0.005);

    const upperSleeve = new THREE.Mesh(upperArmGeo, jacketMat);
    upperSleeve.castShadow = true;
    upperSleeve.receiveShadow = true;
    upperBody.add(upperSleeve);

    const elbowJoint = new THREE.Mesh(elbowGeo, jacketMat);
    elbowJoint.castShadow = true;
    upperBody.add(elbowJoint);

    const forearmSleeve = new THREE.Mesh(forearmGeo, jacketMat);
    forearmSleeve.castShadow = true;
    forearmSleeve.receiveShadow = true;
    upperBody.add(forearmSleeve);

    const jacketCuff = new THREE.Mesh(cuffGeo, jacketCuffMat);
    jacketCuff.castShadow = true;
    upperBody.add(jacketCuff);

    const wristGroup = new THREE.Group();
    upperBody.add(wristGroup);

    // Rolled beaded black nitrile glove wrist cuff (shown when gloves toggled on)
    const gloveCuff = new THREE.Mesh(gloveBeadGeo, gloveMat);
    gloveCuff.position.set(0, 0.004, -0.012);
    gloveCuff.visible = false;
    wristGroup.add(gloveCuff);

    // Stainless steel wristwatch on left wrist (side === -1)
    let watchGroup: THREE.Group | undefined;
    if (side < 0) {
      watchGroup = new THREE.Group();
      watchGroup.position.set(0, 0.004, -0.026);
      wristGroup.add(watchGroup);

      const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.044, 0.008, 10, 20)), watchMetalMat);
      watchGroup.add(band);

      const dial = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.010, 0.034)), watchFaceMat);
      dial.position.set(0, 0.042, 0);
      watchGroup.add(dial);
    }

    // Anatomical Sculpted Palm + Thenar Thumb Muscle + Knuckle Ridge (starts bare skinMat for PS2 default)
    const palmGeo = track(new THREE.BoxGeometry(0.088, 0.028, 0.094));
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.position.set(0, 0.014, 0.044);
    palm.castShadow = true;
    palm.receiveShadow = true;
    wristGroup.add(palm);
    handMeshList.push(palm);

    const wristBridge = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.040, 0.038, 14)), skinMat);
    wristBridge.rotation.x = Math.PI / 2;
    wristBridge.scale.set(1.12, 1.0, 0.68);
    wristBridge.position.set(0, 0.012, -0.002);
    wristGroup.add(wristBridge);
    handMeshList.push(wristBridge);

    // Thenar muscle pad at thumb base
    const thenar = new THREE.Mesh(track(new THREE.SphereGeometry(0.024, 12, 10)), skinMat);
    thenar.scale.set(0.85, 0.72, 1.32);
    thenar.position.set(side * -0.034, 0.008, 0.036);
    wristGroup.add(thenar);
    handMeshList.push(thenar);

    // 4 Articulated 2-Segment Fingers (Index, Middle, Ring, Pinky) with MCP + PIP joints!
    const fingers: ArticulatedFinger[] = [];
    for (let f = 0; f < 4; f++) {
      const fingerIdx = side < 0 ? 3 - f : f;
      const fx = -0.033 + f * 0.022;
      const lenScale = fingerIdx === 1 ? 1.10 : fingerIdx === 3 ? 0.80 : fingerIdx === 0 ? 0.98 : 1.00;

      const proximalPivot = new THREE.Group();
      proximalPivot.position.set(fx, 0.014, 0.090);
      wristGroup.add(proximalPivot);

      const knuckle = new THREE.Mesh(knuckleGeo, skinMat);
      knuckle.scale.set(0.95, 0.82, 0.95);
      proximalPivot.add(knuckle);
      handMeshList.push(knuckle);

      const proxMesh = new THREE.Mesh(proxGeo, skinMat);
      proxMesh.scale.set(1.0, 0.90, lenScale);
      proxMesh.castShadow = true;
      proximalPivot.add(proxMesh);
      handMeshList.push(proxMesh);

      const distalPivot = new THREE.Group();
      distalPivot.position.set(0, 0, 0.044 * lenScale);
      proximalPivot.add(distalPivot);

      const distMesh = new THREE.Mesh(distGeo, skinMat);
      distMesh.scale.set(0.92, 0.84, lenScale * 0.92);
      distMesh.castShadow = true;
      distalPivot.add(distMesh);
      handMeshList.push(distMesh);

      fingers.push({
        proximalPivot,
        distalPivot,
        restX: 0.07,
        flexScale: fingerIdx === 0 ? 0.92 : fingerIdx === 3 ? 1.12 : 1.0,
      });
    }

    // Opposable 2-Segment Thumb (curves inward to pinch/grasp objects securely!)
    const thumbProx = new THREE.Group();
    thumbProx.position.set(side * -0.045, 0.010, 0.044);
    thumbProx.rotation.y = side * -0.58;
    wristGroup.add(thumbProx);

    const thumbProxMesh = new THREE.Mesh(proxGeo, skinMat);
    thumbProxMesh.scale.set(1.12, 0.92, 0.78);
    thumbProxMesh.castShadow = true;
    thumbProx.add(thumbProxMesh);
    handMeshList.push(thumbProxMesh);

    const thumbDist = new THREE.Group();
    thumbDist.position.set(0, 0, 0.036);
    thumbProx.add(thumbDist);

    const thumbDistMesh = new THREE.Mesh(distGeo, skinMat);
    thumbDistMesh.scale.set(1.06, 0.88, 0.78);
    thumbDistMesh.castShadow = true;
    thumbDist.add(thumbDistMesh);
    handMeshList.push(thumbDistMesh);

    // Contact shadow on bench directly beneath resting hand
    const handShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.28, 0.25)),
      track(
        new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          opacity: 0.58,
          depthWrite: false,
        }),
      ),
    );
    handShadow.rotation.x = -Math.PI / 2;
    handShadow.position.set(0, 0.003, 0.068);
    wristGroup.add(handShadow);

    const restWristPos = new THREE.Vector3(side * 0.225, BENCH_Y - upperBody.position.y + 0.002, 0.425);
    const restWristRot = new THREE.Euler(0, side * -0.36, 0);

    return {
      side,
      shoulderOrigin,
      upperSleeve,
      elbowJoint,
      forearmSleeve,
      jacketCuff,
      wristGroup,
      gloveCuff,
      watchGroup,
      handShadow,
      fingers,
      thumbProx,
      thumbDist,
      currentWristPos: restWristPos.clone(),
      currentWristRot: restWristRot.clone(),
      currentCurl: 0.09,
    };
  };

  const leftArm = buildArticulatedArm(-1);
  const rightArm = buildArticulatedArm(1);

  // =========================================================================
  // 9. INTERACTIVE HELD 3D PROPS (Mounted cleanly inside Walter's gloved hands!)
  // =========================================================================

  // A. Held Glowing Faceted Blue Crystal Shard (in Right Gloved Hand!)
  const heldCrystal = new THREE.Group();
  heldCrystal.position.set(-0.012, -0.022, 0.095);
  heldCrystal.visible = false;
  rightArm.wristGroup.add(heldCrystal);

  const heldCrystalMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#12c8ff',
      emissive: '#00b4ff',
      emissiveIntensity: 0.85,
      roughness: 0.08,
      metalness: 0.10,
      clearcoat: 1.0,
      flatShading: true,
    }),
  );
  const crystalMain = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.058, 0)), heldCrystalMat);
  crystalMain.scale.set(1.25, 0.78, 0.92);
  crystalMain.rotation.set(0.35, 0.6, 0.22);
  const crystalSub = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.036, 0)), heldCrystalMat);
  crystalSub.position.set(0.032, 0.012, -0.015);
  crystalSub.rotation.set(-0.2, 1.1, 0.4);
  const heldCrystalGlint = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: starGlintTex,
        color: '#b8f6ff',
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  heldCrystalGlint.position.set(0.01, 0.035, 0.03);
  heldCrystalGlint.scale.set(0.16, 0.16, 1);
  heldCrystal.add(crystalMain, crystalSub, heldCrystalGlint);

  // B. Held Glass Dropper Pipette + Crimson Squeeze Bulb (in Right Gloved Hand!)
  const heldPipette = new THREE.Group();
  heldPipette.position.set(-0.025, -0.012, 0.098);
  heldPipette.rotation.set(0.32, 0.12, -0.45);
  heldPipette.visible = false;
  rightArm.wristGroup.add(heldPipette);

  const pipGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#d8f6ff',
      transparent: true,
      opacity: 0.42,
      roughness: 0.06,
      clearcoat: 1.0,
    }),
  );
  const pipTube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.0035, 0.22, 12)), pipGlassMat);
  pipTube.position.y = -0.03;
  const pipDrop = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.008, 10, 10)),
    track(new THREE.MeshStandardMaterial({ color: '#00dcff', emissive: '#00c4ff', emissiveIntensity: 0.9 })),
  );
  pipDrop.position.y = -0.145;
  const pipBulb = new THREE.Mesh(
    track(new THREE.CapsuleGeometry(0.016, 0.038, 6, 12)),
    track(new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.62 })),
  );
  pipBulb.position.y = 0.098;
  heldPipette.add(pipTube, pipDrop, pipBulb);

  // C. Held Swirling Glowing Amber Beaker + Stir Rod (in Left Gloved Hand!)
  const heldBeaker = new THREE.Group();
  heldBeaker.position.set(0.068, -0.075, 0.118);
  heldBeaker.rotation.set(0.08, 0, -0.12);
  heldBeaker.visible = false;
  leftArm.wristGroup.add(heldBeaker);

  const heldGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#d2f2ff',
      transparent: true,
      opacity: 0.24,
      roughness: 0.05,
      clearcoat: 1.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const heldBeakerPts = [
    new THREE.Vector2(0.0, 0.002),
    new THREE.Vector2(0.105, 0.004),
    new THREE.Vector2(0.115, 0.020),
    new THREE.Vector2(0.115, 0.275),
    new THREE.Vector2(0.125, 0.288),
  ];
  const heldBeakerOuter = new THREE.Mesh(track(new THREE.LatheGeometry(heldBeakerPts, 24)), heldGlassMat);
  heldBeakerOuter.renderOrder = 4;
  const heldBeakerLiq = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.105, 0.103, 0.165, 22)),
    track(
      new THREE.MeshStandardMaterial({
        color: '#ff981a',
        emissive: '#ff981a',
        emissiveIntensity: 0.68,
        roughness: 0.18,
      }),
    ),
  );
  heldBeakerLiq.position.y = 0.095;
  heldBeakerLiq.renderOrder = 2;
  const heldStirRod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.007, 0.007, 0.38, 10)), pipGlassMat);
  heldStirRod.position.set(0.032, 0.19, 0);
  heldStirRod.rotation.z = -0.32;
  heldBeaker.add(heldBeakerOuter, heldBeakerLiq, heldStirRod);

  // =========================================================================
  // 2-BONE ANALYTIC ARM IK SOLVER (Zero-GC, Organic Elbow Bend!)
  // =========================================================================
  const UPPER_LEN = 0.42;
  const FORE_LEN = 0.39;

  const solveArmKinematics = (arm: ArticulatedArmRig, targetWrist: THREE.Vector3, targetRot: THREE.Euler, targetCurl: number, dampAlpha: number) => {
    arm.currentWristPos.lerp(targetWrist, dampAlpha);
    arm.currentWristRot.x += (targetRot.x - arm.currentWristRot.x) * dampAlpha;
    arm.currentWristRot.y += (targetRot.y - arm.currentWristRot.y) * dampAlpha;
    arm.currentWristRot.z += (targetRot.z - arm.currentWristRot.z) * dampAlpha;
    arm.currentCurl += (targetCurl - arm.currentCurl) * dampAlpha;

    _vShoulder.copy(arm.shoulderOrigin);
    _vWrist.copy(arm.currentWristPos);
    _vDir.subVectors(_vWrist, _vShoulder);
    const maxReach = UPPER_LEN + FORE_LEN - 0.025;
    const minReach = 0.14;
    const rawDist = _vDir.length();
    const dist = Math.max(minReach, Math.min(maxReach, rawDist));
    _vDir.normalize();

    if (rawDist > maxReach) {
      _vWrist.copy(_vShoulder).addScaledVector(_vDir, maxReach);
    }

    // Law of cosines for exact elbow bend distance & outward-downward natural pole vector
    const a = (UPPER_LEN * UPPER_LEN - FORE_LEN * FORE_LEN + dist * dist) / (2 * dist);
    const h = Math.sqrt(Math.max(0.0001, UPPER_LEN * UPPER_LEN - a * a));

    // Pole points naturally outward (side * 0.72), downward (-0.75), slightly back (-0.25)
    _vPole.set(arm.side * 0.72, -0.78, -0.22).normalize();
    // Gram-Schmidt orthogonalize pole against _vDir
    const dot = _vPole.dot(_vDir);
    _vBend.copy(_vPole).addScaledVector(_vDir, -dot);
    if (_vBend.lengthSq() < 0.0001) {
      _vBend.set(arm.side, -1, 0).normalize();
    } else {
      _vBend.normalize();
    }

    _vElbow.copy(_vShoulder).addScaledVector(_vDir, a).addScaledVector(_vBend, h);

    // Position & orient Upper Arm Sleeve (Shoulder -> Elbow)
    _vMid.addVectors(_vShoulder, _vElbow).multiplyScalar(0.5);
    arm.upperSleeve.position.copy(_vMid);
    const upperDist = _vShoulder.distanceTo(_vElbow);
    arm.upperSleeve.scale.set(1, upperDist, 1);
    _vSide.subVectors(_vElbow, _vShoulder).normalize();
    _quat.setFromUnitVectors(_vUp, _vSide);
    arm.upperSleeve.quaternion.copy(_quat);

    // Position Elbow Joint Sphere
    arm.elbowJoint.position.copy(_vElbow);

    // Position & orient Forearm Sleeve (Elbow -> Wrist)
    _vMid.addVectors(_vElbow, _vWrist).multiplyScalar(0.5);
    arm.forearmSleeve.position.copy(_vMid);
    const foreDist = _vElbow.distanceTo(_vWrist);
    arm.forearmSleeve.scale.set(1, foreDist, 1);
    _vSide.subVectors(_vWrist, _vElbow).normalize();
    _quat.setFromUnitVectors(_vUp, _vSide);
    arm.forearmSleeve.quaternion.copy(_quat);

    // Position Ribbed Jacket Cuff near wrist end
    arm.jacketCuff.position.copy(_vWrist).addScaledVector(_vSide, -0.028);
    arm.jacketCuff.quaternion.copy(_quat);

    // Position & orient Articulated Wrist & Hand Group
    arm.wristGroup.position.copy(_vWrist);
    arm.wristGroup.rotation.copy(arm.currentWristRot);

    // Fade bench contact shadow out smoothly whenever the hand lifts off the tabletop
    const liftHeight = Math.max(0, _vWrist.y - (BENCH_Y - upperBody.position.y + 0.015));
    (arm.handShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.58 * (1 - liftHeight * 8.5));

    // Apply Multi-Jointed Finger & Opposable Thumb Curl!
    const c = arm.currentCurl;
    for (let i = 0; i < arm.fingers.length; i++) {
      const f = arm.fingers[i];
      const flex = c * f.flexScale;
      f.proximalPivot.rotation.x = f.restX + flex * 0.92;
      f.distalPivot.rotation.x = flex * 0.98;
    }
    arm.thumbProx.rotation.x = 0.08 + c * 0.52;
    arm.thumbProx.rotation.y = arm.side * (-0.56 + c * 0.36);
    arm.thumbDist.rotation.x = c * 0.65;
  };

  // =========================================================================
  // PALETTE SYNC & ANIMATION LOOP
  // =========================================================================
  let smoothedHeadYaw = 0;
  let smoothedHeadPitch = 0;
  let lastGlovesOn = false;
  let currentPal: PaletteConfig = pal;
  let currentStyle: ArtStyleKey = 'ps2';

  const _leftTargetPos = new THREE.Vector3();
  const _rightTargetPos = new THREE.Vector3();
  const _leftTargetRot = new THREE.Euler();
  const _rightTargetRot = new THREE.Euler();

  // Switch seamlessly between 4 curated procedural 3D art styles:
  // 'ps2' (PS2 Cutscene), 'matte' (Fern / Arcane matte clay), 'faceted' (Low-Poly), 'cel' (80s OVA cel)
  const stylizedMats: Array<THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial> = [
    headMat,
    skinMat,
    beardMat,
    torsoMat,
    jacketMat,
    jacketLapelMat,
    jacketCuffMat,
    hatFeltMat,
    chairLeatherMat,
    trouserMat,
    gloveMat,
  ];

  const syncLook = () => {
    const isPs2 = currentStyle === 'ps2' || currentPal.key === 'ps2';
    const isFaceted = currentStyle === 'faceted';
    const isCel = currentStyle === 'cel';

    paintRealisticHeadTexture(headCtx, currentPal);
    headTex.needsUpdate = true;

    paintRealisticTorsoTexture(torsoCtx, currentPal, isPs2);
    torsoTex.needsUpdate = true;

    // Toggle PS2 pinstriped shirt outfit vs Harrington jacket outfit
    ps2CollarGroup.visible = isPs2;
    harringtonDetailsGroup.visible = !isPs2;
    backrestRim.visible = !isPs2;
    hatPin.visible = !isPs2;
    pinHead.visible = !isPs2;
    if (leftArm.watchGroup) {
      leftArm.watchGroup.visible = !isPs2;
    }

    // Tall charcoal leather executive chair silhouette in PS2 cutscene mode
    if (isPs2) {
      backrest.position.set(0, 1.32, -0.26);
      backrest.scale.set(1.06, 1.15, 1.0);
    } else {
      backrest.position.set(0, 1.25, -0.27);
      backrest.scale.set(1.0, 1.0, 1.0);
    }

    for (let i = 0; i < stylizedMats.length; i++) {
      const m = stylizedMats[i];
      m.flatShading = isFaceted;
      m.needsUpdate = true;
    }

    headMat.sheenColor.set(currentPal.skinHi);
    headMat.emissive.set(currentPal.skinDeep);
    skinMat.color.set(currentPal.skinBase);
    skinMat.sheenColor.set(currentPal.skinHi);
    skinMat.emissive.set(currentPal.skinDeep);
    beardMat.color.set(currentPal.beardBase);
    beardMat.emissive.set(currentPal.beardShadow);
    torsoMat.sheenColor.set(currentPal.jacketHi);
    torsoMat.emissive.set(currentPal.jacketShadow);

    // Map matching pinstripes onto sleeves & shoulder yoke in PS2 mode
    jacketMat.map = isPs2 ? ps2SleeveTex : null;
    jacketMat.color.set(isPs2 ? '#ffffff' : currentPal.jacketBase);
    jacketMat.sheenColor.set(currentPal.jacketHi);
    jacketMat.emissive.set(currentPal.jacketShadow);
    jacketMat.needsUpdate = true;

    jacketCuffMat.color.set(isPs2 ? '#1f2431' : currentPal.jacketShadow);
    jacketLapelMat.color.set(currentPal.jacketHi);
    jacketLapelMat.emissive.set(currentPal.jacketShadow);
    shirtCollarMat.color.set(currentPal.shirtBase).multiplyScalar(1.18);
    zipperMat.color.set(currentPal.zipperGold);
    frameMetalMat.color.set(currentPal.frameMetal);
    subtleInkMat.color.set(currentPal.jacketLine);
    starGlintMat.color.set(currentPal.lampCore);

    // Matte PS2 Gouraud-like diffuse response (zero plastic sheen/gloss) vs Noir Matte / Faceted / Cel
    headMat.roughness = isPs2 ? 0.90 : isCel ? 0.96 : isFaceted ? 0.72 : 0.84;
    skinMat.roughness = isPs2 ? 0.90 : isCel ? 0.96 : isFaceted ? 0.74 : 0.85;
    headMat.sheen = isPs2 ? 0.0 : 0.22;
    skinMat.sheen = isPs2 ? 0.0 : 0.18;
    torsoMat.roughness = isPs2 ? 0.92 : 0.80;
    torsoMat.sheen = isPs2 ? 0.0 : 0.38;
    jacketMat.roughness = isPs2 ? 0.92 : 0.78;
    jacketMat.sheen = isPs2 ? 0.0 : 0.42;
    torsoMat.bumpScale = isPs2 ? 0.0015 : 0.007;
    jacketMat.bumpScale = isPs2 ? 0.0015 : 0.008;
    headMat.emissiveIntensity = isPs2 ? 0.03 : isCel ? 0.15 : isFaceted ? 0.04 : 0.06;
    skinMat.emissiveIntensity = isPs2 ? 0.03 : isCel ? 0.15 : isFaceted ? 0.04 : 0.06;
    headMat.bumpScale = isPs2 ? 0.0003 : isFaceted ? 0.0 : isCel ? 0.0 : 0.0012;
    skinMat.bumpScale = isPs2 ? 0.0003 : isFaceted ? 0.0 : isCel ? 0.0 : 0.0010;
    chairLeatherMat.color.set(isPs2 ? '#1e2022' : '#171d28');
    chairLeatherMat.roughness = isPs2 ? 0.56 : 0.48;
    chairLeatherMat.clearcoat = isPs2 ? 0.10 : 0.24;
    hatFeltMat.color.set(isPs2 ? '#1d1e22' : '#12151d');
    hatFeltMat.sheen = isPs2 ? 0.04 : 0.62;
    hatBandMat.clearcoat = isPs2 ? 0.02 : 0.22;

    subtleInkMat.visible = isCel;
  };

  const updatePalette = (nextPal: PaletteConfig) => {
    currentPal = nextPal;
    syncLook();
  };

  const setArtStyle = (style: ArtStyleKey) => {
    currentStyle = style;
    syncLook();
  };
  syncLook();

  const animate = (p: Walter3DAnimateParams) => {
    const pose = getExpressionPose(p.expression);
    const grabPose = getGrabPose(p.grabTarget);
    const breath = Math.sin(p.celTime * 1.65);
    const dampAlpha = 1 - Math.exp(-7.5 * Math.min(0.05, p.dt));
    const isPs2 = currentStyle === 'ps2' || currentPal.key === 'ps2';

    // Toggle Black Heisenberg Pork Pie Hat
    hatGroup.visible = p.hatOn;
    const baseHatPitch = isPs2 ? 0.025 : 0.085;
    const hatTip = p.grabTarget === 'hat' ? 0.055 + Math.sin(p.celTime * 2.4) * 0.015 : 0;
    hatGroup.rotation.x += (baseHatPitch + hatTip - hatGroup.rotation.x) * dampAlpha;

    // Toggle Black Nitrile Lab Gloves vs Bare Realistic Hands
    if (p.glovesOn !== lastGlovesOn) {
      lastGlovesOn = p.glovesOn;
      const matToUse = p.glovesOn ? gloveMat : skinMat;
      for (let i = 0; i < handMeshList.length; i++) {
        handMeshList[i].material = matToUse;
      }
      leftArm.gloveCuff.visible = p.glovesOn;
      rightArm.gloveCuff.visible = p.glovesOn;
    }

    // Toggle Held Interactive 3D Props in Walter's Hands
    heldCrystal.visible = p.grabTarget === 'crystal';
    heldPipette.visible = p.grabTarget === 'pipette';
    heldBeaker.visible = p.grabTarget === 'beaker';

    if (heldCrystal.visible) {
      heldCrystal.rotation.y = Math.sin(p.celTime * 1.8) * 0.35;
      const gScale = 0.13 + Math.sin(p.celTime * 4.2) * 0.04;
      heldCrystalGlint.scale.set(gScale, gScale, 1);
    }

    // Subtle seated breathing & torso lean
    upperBody.position.y = 0.78 + breath * 0.007;
    upperBody.rotation.x = breath * 0.008 + (p.grabTarget === 'crystal' ? 0.035 : 0);

    // Natural head tracking toward orbiting camera + gaze toward grabbed object!
    const look = clampHeadLook(p.cameraPos.x, p.cameraPos.y, p.cameraPos.z, 1.66);
    const speakNod = p.expression === 'speaking' ? Math.sin(p.beatTime * 4.5) * 0.042 : 0;
    const speakTilt = p.expression === 'speaking' ? Math.cos(p.beatTime * 2.2) * 0.028 : 0;
    const glareChin = p.expression === 'heisenberg' ? 0.068 : 0;

    const desiredYaw = look.yaw + grabPose.gazeYawOffset;
    const desiredPitch = look.pitch + grabPose.gazePitchOffset + speakNod + glareChin;
    smoothedHeadYaw += (desiredYaw - smoothedHeadYaw) * dampAlpha;
    smoothedHeadPitch += (desiredPitch - smoothedHeadPitch) * dampAlpha;

    headPivot.rotation.y = smoothedHeadYaw;
    headPivot.rotation.x = smoothedHeadPitch + breath * 0.011;
    headPivot.rotation.z = speakTilt;

    // Articulated 3D Eyebrows & Calm Hooded Upper Eyelids (stern calculating PS2 Heisenberg gaze!)
    const lidClose = p.blinkTimer > 0 ? 1.0 : pose.lidDrop;
    const baseLid = isPs2 ? -0.22 : -0.44;
    leftEyeLid.rotation.x = baseLid + lidClose * 0.72;
    rightEyeLid.rotation.x = baseLid + lidClose * 0.72;

    leftBrow.position.y = 0.096 + (isPs2 ? 0.029 : 0.032) + pose.browDrop;
    rightBrow.position.y = 0.096 + (isPs2 ? 0.029 : 0.032) + pose.browDrop;
    leftBrow.rotation.z = -pose.browTilt - (isPs2 ? 0.04 : 0);
    rightBrow.rotation.z = pose.browTilt + (isPs2 ? 0.04 : 0);

    // Subtle Heisenberg brow shadow (restrained in PS2 mode so baked texture detail stays crisp)
    const targetShadow = p.expression === 'heisenberg' ? (isPs2 ? 0.34 : 0.78) : p.hatOn ? (isPs2 ? 0.06 : 0.22) : 0;
    heisenbergShadowMat.opacity += (targetShadow - heisenbergShadowMat.opacity) * dampAlpha;

    // 8fps Speaking Mouth Cycle or Crisp Brooding Expression
    if (p.expression === 'speaking') {
      const mPhase = Math.floor(p.beatTime * 7.5) % 4;
      const openAmt = mPhase === 1 ? 0.55 : mPhase === 2 ? 1.0 : mPhase === 3 ? 0.42 : 0;
      mouthCavity.visible = openAmt > 0.1;
      upperTeeth.visible = openAmt > 0.35;
      mouthLine.visible = openAmt <= 0.1;
      if (openAmt > 0.1) {
        mouthCavity.scale.set(0.8 + openAmt * 0.25, 0.35 + openAmt * 0.72, 1);
      }
      mouthGroup.rotation.z = 0;
    } else {
      mouthCavity.visible = false;
      upperTeeth.visible = false;
      mouthLine.visible = !isPs2;
      mouthGroup.rotation.z = p.expression === 'smirk' ? 0.10 : 0;
    }

    // Iconic 80s Anime Glasses Glint Sweep + Star Sparkle!
    if (p.glintTimer > 0) {
      const prog = 1 - p.glintTimer / 0.55;
      const alpha = Math.sin(prog * Math.PI);
      glintBarMat.opacity = alpha * 0.92;
      glintBars.forEach((bar, idx) => {
        const baseLx = idx === 0 ? -0.049 : 0.049;
        bar.position.x = baseLx + (prog - 0.5) * 0.068;
      });
      starGlintMat.opacity = alpha * 0.96;
      const sScale = 0.10 + alpha * 0.13;
      starGlint.scale.set(sScale, sScale, 1);
    } else {
      glintBarMat.opacity = 0;
      starGlintMat.opacity = 0;
    }

    // =========================================================================
    // 2-BONE ARM TARGETS (Rest on Bench vs Interactive Prop Grabbing!)
    // =========================================================================
    const restY = BENCH_Y - upperBody.position.y + 0.002;
    _leftTargetPos.set(-0.212, restY, 0.415);
    _leftTargetRot.set(0, 0.32, 0);
    let leftCurl = 0.08;

    _rightTargetPos.set(0.212, restY, 0.415);
    _rightTargetRot.set(0, -0.32, 0);
    let rightCurl = 0.08;

    if (grabPose.activeArm === 'left') {
      const swirlX = p.grabTarget === 'beaker' ? Math.sin(p.celTime * 2.8) * 0.032 : 0;
      const swirlZ = p.grabTarget === 'beaker' ? Math.cos(p.celTime * 2.8) * 0.022 : 0;
      _leftTargetPos.set(
        grabPose.wristTarget[0] + swirlX,
        grabPose.wristTarget[1],
        grabPose.wristTarget[2] + swirlZ,
      );
      _leftTargetRot.set(
        grabPose.wristRot[0] + Math.cos(p.celTime * 2.8) * 0.05,
        grabPose.wristRot[1],
        grabPose.wristRot[2] + Math.sin(p.celTime * 2.8) * 0.07,
      );
      leftCurl = grabPose.fingerCurl;
    } else if (grabPose.activeArm === 'right') {
      const hoverY = Math.sin(p.celTime * 2.1) * 0.012;
      _rightTargetPos.set(
        grabPose.wristTarget[0],
        grabPose.wristTarget[1] + hoverY,
        grabPose.wristTarget[2],
      );
      _rightTargetRot.set(
        grabPose.wristRot[0],
        grabPose.wristRot[1] + Math.sin(p.celTime * 1.6) * 0.06,
        grabPose.wristRot[2],
      );
      rightCurl = grabPose.fingerCurl;
    }

    solveArmKinematics(leftArm, _leftTargetPos, _leftTargetRot, leftCurl, dampAlpha);
    solveArmKinematics(rightArm, _rightTargetPos, _rightTargetRot, rightCurl, dampAlpha);

    // Subtle table finger tap when resting on bench with tap gesture enabled
    if (p.grabTarget === 'none' && p.gestureMode === 'tap') {
      const tapWave = Math.max(0, Math.sin(p.beatTime * 6.0));
      rightArm.fingers[0].proximalPivot.rotation.x = 0.08 - tapWave * 0.36;
      rightArm.fingers[1].proximalPivot.rotation.x = 0.08 - Math.max(0, Math.sin(p.beatTime * 6.0 - 0.5)) * 0.22;
    }
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return { group, hatGroup, updatePalette, setArtStyle, animate, dispose };
}
