export const ATLAS_WIDTH = 1024;
export const ATLAS_HEIGHT = 1024;

/** Top face region height in pixels before the 5 bottom swatches start at y=819 */
export const HEAD_CROP_HEIGHT = 816;

export interface SwatchRect {
  name: 'hatFelt' | 'hatRibbon' | 'oliveShirt' | 'whiteTee' | 'brownSuede';
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Exact measured pixel bounds for the 5 bottom material swatches in image_8367095f.png
 * (inset slightly from borders to avoid color bleed between adjacent swatches).
 */
export const MATERIAL_SWATCHES: Record<SwatchRect['name'], SwatchRect> = {
  hatFelt: { name: 'hatFelt', x: 8, y: 828, w: 188, h: 188 },
  hatRibbon: { name: 'hatRibbon', x: 214, y: 828, w: 188, h: 188 },
  oliveShirt: { name: 'oliveShirt', x: 418, y: 828, w: 188, h: 188 },
  whiteTee: { name: 'whiteTee', x: 622, y: 828, w: 188, h: 188 },
  brownSuede: { name: 'brownSuede', x: 826, y: 828, w: 188, h: 188 },
};

export function clamp(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Measured vertical landmarks on image_8367095f.png mapped from 3D bust Y (meters)
 * to cropped head atlas V coordinate (0 = y_px 816 bottom, 1 = y_px 0 top).
 */
export const HEAD_Y_TO_V_KEYS: ReadonlyArray<readonly [number, number]> = [
  [-0.048, 1 - 788 / HEAD_CROP_HEIGHT], // base of neck
  [-0.012, 1 - 766 / HEAD_CROP_HEIGHT], // mid neck
  [0.024, 1 - 738 / HEAD_CROP_HEIGHT],  // upper neck / under jaw
  [0.045, 1 - 708 / HEAD_CROP_HEIGHT],  // chin bottom
  [0.066, 1 - 658 / HEAD_CROP_HEIGHT],  // goatee center
  [0.088, 1 - 596 / HEAD_CROP_HEIGHT],  // lower lip / mentolabial crease
  [0.102, 1 - 562 / HEAD_CROP_HEIGHT],  // mouth slit
  [0.116, 1 - 526 / HEAD_CROP_HEIGHT],  // mustache / upper lip
  [0.128, 1 - 498 / HEAD_CROP_HEIGHT],  // nose underside / subnasale
  [0.140, 1 - 476 / HEAD_CROP_HEIGHT],  // nose tip & alae
  [0.156, 1 - 426 / HEAD_CROP_HEIGHT],  // mid nose bridge / cheekbones
  [0.166, 1 - 392 / HEAD_CROP_HEIGHT],  // lower orbital rim
  [0.174, 1 - 366 / HEAD_CROP_HEIGHT],  // eye pupil centerline
  [0.186, 1 - 328 / HEAD_CROP_HEIGHT],  // eyebrow ridge
  [0.212, 1 - 236 / HEAD_CROP_HEIGHT],  // forehead wrinkles
  [0.246, 1 - 135 / HEAD_CROP_HEIGHT],  // upper forehead / skull curve
  [0.274, 1 - 68 / HEAD_CROP_HEIGHT],   // crown ring
  [0.286, 1 - 38 / HEAD_CROP_HEIGHT],   // skull apex
];

export function mapHeadYToV(y: number): number {
  if (y <= HEAD_Y_TO_V_KEYS[0][0]) return HEAD_Y_TO_V_KEYS[0][1];
  const last = HEAD_Y_TO_V_KEYS.length - 1;
  if (y >= HEAD_Y_TO_V_KEYS[last][0]) return HEAD_Y_TO_V_KEYS[last][1];
  for (let i = 1; i <= last; i++) {
    const [y0, v0] = HEAD_Y_TO_V_KEYS[i - 1];
    const [y1, v1] = HEAD_Y_TO_V_KEYS[i];
    if (y <= y1) {
      return lerp(v0, v1, (y - y0) / (y1 - y0));
    }
  }
  return 0.5;
}

/**
 * Maps 3D head vertex (x, y, theta in [-PI, +PI] where 0 = +Z front nose, +PI/2 = +X viewer right)
 * to cropped head atlas U coordinate in [0, 1].
 *
 * Calibrated specifically to image_8367095f.png:
 * - Eyes at x = ±0.0315 map onto u = 0.405 (left) and u = 0.587 (right)
 * - Face cheeks extend smoothly to u = 0.258 / 0.738
 * - Side behind the 3D ear jumps cleanly past the drawn atlas ear (u=0.155..0.255 / 0.745..0.845)
 *   onto the clean shaved scalp texture (u=0.04..0.145 and 0.855..0.96)
 * - Keeps U inside clean skin bounds on lower neck and top crown to avoid dark background padding.
 */
export function mapHeadXThetaToU(x: number, y: number, theta: number): number {
  const absT = Math.abs(theta);
  const isRight = theta >= 0;

  // Slight atlas optical center offset measured from pupils (0.405 & 0.587 -> midpoint 0.496)
  const uCenter = 0.496;
  const eyeScale = 2.885; // 0.0315 * 2.885 = 0.0909

  // Safe outer U clamp at top of skull, nape notch, and lower neck where atlas skin narrows
  let outerMinU = 0.085;
  let outerMaxU = 0.915;
  if (y > 0.245) {
    const topT = smoothstep(0.245, 0.286, y);
    outerMinU = lerp(0.085, 0.24, topT);
    outerMaxU = lerp(0.915, 0.76, topT);
  } else if (y < 0.13) {
    const neckT = smoothstep(0.13, -0.048, y);
    outerMinU = lerp(0.095, 0.34, neckT);
    outerMaxU = lerp(0.905, 0.66, neckT);
  }

  // Face boundary just inside the painted ears
  const faceHalfU = y < 0.13 ? lerp(0.195, 0.236, clamp((y - 0.03) / 0.10, 0, 1)) : 0.238;
  const faceMinU = uCenter - faceHalfU;
  const faceMaxU = uCenter + faceHalfU;

  // Front face region: linear orthographic projection matching the flat unwrap
  if (absT <= Math.PI * 0.44) {
    const projU = clamp(uCenter + x * eyeScale, faceMinU, faceMaxU);
    return clamp(projU, outerMinU, outerMaxU);
  }

  // Transition zone behind ear attachment: step over the flat-painted ear region on mid-face heights
  const earZone = smoothstep(0.09, 0.12, y) * (1 - smoothstep(0.185, 0.215, y));
  const scalpStartRight = lerp(faceMaxU, 0.858, earZone);
  const scalpStartLeft = lerp(faceMinU, 0.142, earZone);

  if (absT <= Math.PI * 0.54) {
    const transT = smoothstep(Math.PI * 0.44, Math.PI * 0.54, absT);
    const u = isRight ? lerp(faceMaxU, scalpStartRight, transT) : lerp(faceMinU, scalpStartLeft, transT);
    return clamp(u, outerMinU, outerMaxU);
  }

  // Back of skull & nape: maps smoothly from behind ear to back center seam
  const backT = (absT - Math.PI * 0.54) / (Math.PI - Math.PI * 0.54);
  const u = isRight
    ? lerp(scalpStartRight, outerMaxU, backT)
    : lerp(scalpStartLeft, outerMinU, backT);
  return clamp(u, outerMinU, outerMaxU);
}

/**
 * Returns ear UV coordinate on the cropped head atlas for left (side=-1) or right (side=+1) ear.
 * Measured ear regions in image_8367095f.png:
 * - Left ear:  u in [0.160, 0.250], y_px in [325, 495] -> v in [0.393, 0.602]
 * - Right ear: u in [0.750, 0.840], y_px in [325, 495] -> v in [0.393, 0.602]
 * When `isBackRim` is true, nudges U toward the warm outer-helix skin rim so the back of the ear
 * never samples the dark inner concha shadow.
 */
export function mapEarToUV(
  side: 1 | -1,
  localNormZ: number,
  localNormY: number,
  isBackRim = false,
): [number, number] {
  const centerU = side > 0 ? 0.793 : 0.207;
  const centerV = 1 - 408 / HEAD_CROP_HEIGHT;
  if (isBackRim) {
    // Sample clean warm skin tone from the outer helix border & adjacent mastoid scalp
    const rimU = side > 0 ? lerp(0.836, 0.858, clamp((-localNormZ + 1) * 0.5, 0, 1)) : lerp(0.164, 0.142, clamp((-localNormZ + 1) * 0.5, 0, 1));
    const rimV = clamp(centerV + localNormY * 0.068, 0.42, 0.58);
    return [rimU, rimV];
  }
  // Front of ear (+Z) sits closer to the cheek/face; back of ear (-Z) sits further outward on the helix
  const uOffset = -side * localNormZ * 0.030;
  const vOffset = localNormY * 0.076;
  return [clamp(centerU + uOffset, 0.168, 0.832), clamp(centerV + vOffset, 0.412, 0.588)];
}
