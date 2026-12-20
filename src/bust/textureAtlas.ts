import * as THREE from 'three';
import { ATLAS_WIDTH, HEAD_CROP_HEIGHT, MATERIAL_SWATCHES, type SwatchRect } from './atlasMap';
import type { TextureFilterMode } from './types';

export const ATLAS_IMAGE_URL = '/assets/aistudio/image_8367095f.png';

export interface Ps2AtlasTextures {
  headNearest: THREE.CanvasTexture;
  headBilinear: THREE.CanvasTexture;
  swatchesNearest: Record<SwatchRect['name'], THREE.CanvasTexture>;
  swatchesBilinear: Record<SwatchRect['name'], THREE.CanvasTexture>;
  dispose: () => void;
}

/**
 * Crops the top face region (y: 0..816) of image_8367095f.png into a downsampled PS2 canvas
 * and softly fills dark brown outer background corners with neighboring scalp/neck skin tone
 * (classic PS2 texture edge-padding) so crown apex & lower neck UVs never bleed dark corners.
 */
function buildCroppedHeadCanvas(img: HTMLImageElement, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Paint a clean scalp/skin fallback base underneath so transparent/bleed areas stay warm skin
  const bgGrad = ctx.createLinearGradient(0, 0, 0, size);
  bgGrad.addColorStop(0, '#9e826e'); // shaved crown scalp
  bgGrad.addColorStop(0.75, '#b68971'); // mid face/neck
  bgGrad.addColorStop(1, '#a97963'); // lower neck
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, size, size);

  // Draw the top face region (0..1024 x 0..816) stretched cleanly into the square UV space
  ctx.drawImage(img, 0, 0, ATLAS_WIDTH, HEAD_CROP_HEIGHT, 0, 0, size, size);

  // Replace dark brown studio background outside the unwrapped UV island on all 4 edges
  // (classic PS2 texture edge-padding) so back-of-head, crown, and neck never bleed dark corners.
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;

  const isSkinPixel = (idx: number) => data[idx] > 102 && data[idx + 1] > 74;

  // 1. Left & right horizontal edge bleed (fixes dark outer notches along back of head & nape!)
  const sideSearchLimit = Math.floor(size * 0.26);
  for (let y = 0; y < size; y++) {
    let firstLeft = -1;
    for (let x = 0; x < sideSearchLimit; x++) {
      if (isSkinPixel((y * size + x) * 4)) {
        firstLeft = x;
        break;
      }
    }
    if (firstLeft > 0) {
      const srcIdx = (y * size + Math.min(firstLeft + 3, size - 1)) * 4;
      for (let x = 0; x < firstLeft; x++) {
        const dstIdx = (y * size + x) * 4;
        data[dstIdx] = data[srcIdx];
        data[dstIdx + 1] = data[srcIdx + 1];
        data[dstIdx + 2] = data[srcIdx + 2];
        data[dstIdx + 3] = 255;
      }
    }

    let firstRight = -1;
    for (let x = size - 1; x >= size - sideSearchLimit; x--) {
      if (isSkinPixel((y * size + x) * 4)) {
        firstRight = x;
        break;
      }
    }
    if (firstRight >= 0 && firstRight < size - 1) {
      const srcIdx = (y * size + Math.max(firstRight - 3, 0)) * 4;
      for (let x = firstRight + 1; x < size; x++) {
        const dstIdx = (y * size + x) * 4;
        data[dstIdx] = data[srcIdx];
        data[dstIdx + 1] = data[srcIdx + 1];
        data[dstIdx + 2] = data[srcIdx + 2];
        data[dstIdx + 3] = 255;
      }
    }
  }

  // 2. Top edge bleed: replace dark background near top corners by cloning down from nearest skin pixel
  const topLimit = Math.floor(size * 0.26);
  for (let x = 0; x < size; x++) {
    let firstSkinY = -1;
    for (let y = 0; y < topLimit; y++) {
      const idx = (y * size + x) * 4;
      if (isSkinPixel(idx)) {
        firstSkinY = y;
        break;
      }
    }
    if (firstSkinY > 0) {
      const srcIdx = (Math.min(firstSkinY + 3, size - 1) * size + x) * 4;
      for (let y = 0; y < firstSkinY; y++) {
        const dstIdx = (y * size + x) * 4;
        data[dstIdx] = data[srcIdx];
        data[dstIdx + 1] = data[srcIdx + 1];
        data[dstIdx + 2] = data[srcIdx + 2];
        data[dstIdx + 3] = 255;
      }
    }
  }

  // 3. Bottom edge bleed: extend lower neck skin cleanly down to v=0
  const botStart = Math.floor(size * 0.80);
  for (let x = 0; x < size; x++) {
    let lastSkinY = -1;
    for (let y = size - 1; y >= botStart; y--) {
      const idx = (y * size + x) * 4;
      if (isSkinPixel(idx)) {
        lastSkinY = y;
        break;
      }
    }
    if (lastSkinY >= botStart && lastSkinY < size - 1) {
      const srcIdx = (Math.max(lastSkinY - 3, 0) * size + x) * 4;
      for (let y = lastSkinY + 1; y < size; y++) {
        const dstIdx = (y * size + x) * 4;
        data[dstIdx] = data[srcIdx];
        data[dstIdx + 1] = data[srcIdx + 1];
        data[dstIdx + 2] = data[srcIdx + 2];
        data[dstIdx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

function buildCroppedSwatchCanvas(
  img: HTMLImageElement,
  rect: SwatchRect,
  size: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, size, size);

  // Subtly lift dark felt and grosgrain ribbon so faceted crown planes and ribbon bow read
  // cleanly under pure Lambert lighting (matching Turnaround sheet tonal separation).
  if (rect.name === 'hatFelt' || rect.name === 'hatRibbon') {
    const imgData = ctx.getImageData(0, 0, size, size);
    const d = imgData.data;
    const gain = rect.name === 'hatRibbon' ? 1.55 : 1.24;
    const bias = rect.name === 'hatRibbon' ? 18 : 9;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = Math.min(255, Math.round(d[i] * gain + bias));
      d[i + 1] = Math.min(255, Math.round(d[i + 1] * gain + bias));
      d[i + 2] = Math.min(255, Math.round(d[i + 2] * gain + bias));
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

function configureTexture(
  canvas: HTMLCanvasElement,
  mode: TextureFilterMode,
  repeat: boolean,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;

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
  return tex;
}

/**
 * Loads the flat UV Texture Atlas (/assets/aistudio/image_8367095f.png) and builds both:
 * - Authentic PS2 Nearest-Neighbor downsampled maps (256x256 head, 128x128 swatches)
 * - Classic PS2 Bilinear maps (512x512 head, 256x256 swatches)
 */
export function loadPs2AtlasTextures(url: string = ATLAS_IMAGE_URL): Promise<Ps2AtlasTextures> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const headCanvasNearest = buildCroppedHeadCanvas(img, 256);
      const headCanvasBilinear = buildCroppedHeadCanvas(img, 512);

      const headNearest = configureTexture(headCanvasNearest, 'nearest', false);
      const headBilinear = configureTexture(headCanvasBilinear, 'bilinear', false);

      const swatchesNearest = {} as Record<SwatchRect['name'], THREE.CanvasTexture>;
      const swatchesBilinear = {} as Record<SwatchRect['name'], THREE.CanvasTexture>;

      (Object.keys(MATERIAL_SWATCHES) as Array<SwatchRect['name']>).forEach((key) => {
        const rect = MATERIAL_SWATCHES[key];
        const cNear = buildCroppedSwatchCanvas(img, rect, 128);
        const cLin = buildCroppedSwatchCanvas(img, rect, 256);
        swatchesNearest[key] = configureTexture(cNear, 'nearest', true);
        swatchesBilinear[key] = configureTexture(cLin, 'bilinear', true);
      });

      const dispose = () => {
        headNearest.dispose();
        headBilinear.dispose();
        Object.values(swatchesNearest).forEach((t) => t.dispose());
        Object.values(swatchesBilinear).forEach((t) => t.dispose());
      };

      resolve({
        headNearest,
        headBilinear,
        swatchesNearest,
        swatchesBilinear,
        dispose,
      });
    };
    img.onerror = () => reject(new Error(`Failed to load UV texture atlas at ${url}`));
    img.src = url;
  });
}
