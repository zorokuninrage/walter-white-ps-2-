import type { ExpressionKey, GestureKey, PaletteConfig } from './palettes';

/**
 * Dimensions of Walter's 2D Cel Anime offscreen canvas.
 * High-resolution transparent cel acetate rendered onto a 3D multiplane card
 * so Walter remains 100% authentic 2D 80s Seinen cel anime inside the 3D lab!
 */
export const WALTER_CANVAS_W = 640;
export const WALTER_CANVAS_H = 680;

// Coordinate offset so the original 1280x720 coordinates (center x=640, top y~110, bottom hands y~570)
// map cleanly and centered onto our 640x680 transparent acetate canvas!
const OX = -320; // 640 + OX = 320 (exact center)
const OY = 60;   // hands at ~562 + 60 = 622 (sits flush near bottom edge of card)

export interface WalterRenderParams {
  pal: PaletteConfig;
  expression: ExpressionKey;
  gestureMode: GestureKey;
  celTime: number;
  beatTime: number;
  blinkTimer: number;
  glintTimer: number;
}

interface CelShapeOpts {
  fill: string;
  shadow?: string;
  highlight?: string;
  rim?: string;
  line?: string;
  lineWidth?: number;
  shadowDx?: number;
  shadowDy?: number;
  hiDx?: number;
  hiDy?: number;
  rimDx?: number;
  rimDy?: number;
}

function drawCelShape(
  ctx: CanvasRenderingContext2D,
  pathFn: (c: CanvasRenderingContext2D) => void,
  opts: CelShapeOpts,
) {
  const {
    fill,
    shadow,
    highlight,
    rim,
    line,
    lineWidth = 2.4,
    shadowDx = -8,
    shadowDy = -5,
    hiDx = 7,
    hiDy = 5,
    rimDx = 3.5,
    rimDy = 1.5,
  } = opts;

  ctx.save();
  ctx.beginPath();
  pathFn(ctx);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.clip();

  if (shadow) {
    ctx.beginPath();
    ctx.rect(-300, -300, 1900, 1400);
    ctx.save();
    ctx.translate(shadowDx, shadowDy);
    pathFn(ctx);
    ctx.restore();
    ctx.fillStyle = shadow;
    ctx.fill('evenodd');
  }

  if (highlight) {
    ctx.beginPath();
    ctx.rect(-300, -300, 1900, 1400);
    ctx.save();
    ctx.translate(hiDx, hiDy);
    pathFn(ctx);
    ctx.restore();
    ctx.fillStyle = highlight;
    ctx.fill('evenodd');
  }

  if (rim) {
    ctx.beginPath();
    ctx.rect(-300, -300, 1900, 1400);
    ctx.save();
    ctx.translate(rimDx, rimDy);
    pathFn(ctx);
    ctx.restore();
    ctx.fillStyle = rim;
    ctx.fill('evenodd');
  }
  ctx.restore();

  if (line && lineWidth > 0) {
    ctx.save();
    ctx.beginPath();
    pathFn(ctx);
    ctx.strokeStyle = line;
    ctx.lineWidth = lineWidth;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }
}

function drawStarGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
) {
  if (radius <= 0.5) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.18;
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Renders the authentic 2D 80s Seinen Cel Anime Walter White onto a transparent 2D canvas.
 * Keeps every exact feature, proportion, color token, and stepped cel motion from the original workbench.
 */
export function renderWalterCel2D(
  ctx: CanvasRenderingContext2D,
  params: WalterRenderParams,
): void {
  const { pal, expression, gestureMode, celTime, beatTime, blinkTimer, glintTimer } = params;

  ctx.clearRect(0, 0, WALTER_CANVAS_W, WALTER_CANVAS_H);

  const breath = Math.sin(celTime * 1.65) * 1.8;
  const headBob = Math.sin(celTime * 1.65 - 0.35) * 1.3;

  ctx.save();
  ctx.translate(OX, OY);

  // Subtle rim aura strictly behind silhouette on the 2D cel for premium 80s anime edge separation
  ctx.save();
  ctx.translate(0, breath);

  // ---------------------------------------------------------------------
  // A. TORSO: SLIM DARK PINSTRIPED BUTTON-UP SHIRT (center panel)
  // ---------------------------------------------------------------------
  const shirtPath = (c: CanvasRenderingContext2D) => {
    c.moveTo(582, 330);
    c.lineTo(698, 330);
    c.lineTo(708, 535);
    c.lineTo(572, 535);
    c.closePath();
  };
  drawCelShape(ctx, shirtPath, {
    fill: pal.shirtBase,
    shadow: pal.shirtShadow,
    line: pal.jacketLine,
    lineWidth: 2,
    shadowDx: -12,
    shadowDy: -6,
  });

  // Fine vertical pinstripes, placket, buttons & collar points clipped to shirt
  ctx.save();
  ctx.beginPath();
  shirtPath(ctx);
  ctx.clip();

  ctx.strokeStyle = pal.shirtStripe;
  ctx.lineWidth = 1.25;
  for (let sx = 574; sx <= 708; sx += 9) {
    ctx.beginPath();
    ctx.moveTo(sx, 330);
    ctx.lineTo(sx + (sx - 640) * 0.035, 536);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(8, 12, 20, 0.35)';
  ctx.beginPath();
  ctx.moveTo(604, 368);
  ctx.lineTo(615, 535);
  ctx.lineTo(598, 535);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(676, 368);
  ctx.lineTo(682, 535);
  ctx.lineTo(667, 535);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 1.3;
  ctx.globalAlpha = 0.6;
  ctx.strokeRect(658, 404, 34, 38);
  ctx.globalAlpha = 1;

  // Dark crew-neck undershirt peeking at throat
  ctx.fillStyle = pal.undershirt;
  ctx.beginPath();
  ctx.moveTo(609, 324);
  ctx.quadraticCurveTo(640, 360, 671, 324);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(613, 332);
  ctx.quadraticCurveTo(640, 355, 667, 332);
  ctx.stroke();

  // Shirt center placket & stitched edge lines
  ctx.fillStyle = pal.shirtShadow;
  ctx.fillRect(632, 352, 16, 182);
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(632, 352);
  ctx.lineTo(632, 534);
  ctx.moveTo(648, 352);
  ctx.lineTo(648, 534);
  ctx.stroke();

  const buttonYs = [370, 406, 442, 478, 514];
  buttonYs.forEach((by) => {
    ctx.fillStyle = '#141822';
    ctx.beginPath();
    ctx.arc(640, by, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#586782';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#c8d6eb';
    ctx.beginPath();
    ctx.arc(638.7, by - 1.2, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillRect(639.3, by - 0.6, 1.4, 1.4);
  });

  // Shirt collar points tucked under jacket collar
  ctx.fillStyle = pal.shirtBase;
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.moveTo(602, 326);
  ctx.lineTo(629, 366);
  ctx.lineTo(596, 362);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(678, 326);
  ctx.lineTo(651, 366);
  ctx.lineTo(684, 362);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // ---------------------------------------------------------------------
  // B. BLACK HARRINGTON ZIP JACKET
  // ---------------------------------------------------------------------
  const leftJacketPath = (c: CanvasRenderingContext2D) => {
    c.moveTo(593, 324);
    c.lineTo(604, 535);
    c.lineTo(526, 535);
    c.lineTo(524, 548);
    c.lineTo(482, 544);
    c.quadraticCurveTo(466, 540, 468, 502);
    c.quadraticCurveTo(472, 436, 494, 382);
    c.quadraticCurveTo(510, 356, 548, 342);
    c.lineTo(576, 330);
    c.closePath();
  };
  drawCelShape(ctx, leftJacketPath, {
    fill: pal.jacketBase,
    shadow: pal.jacketShadow,
    highlight: pal.jacketHi,
    rim: pal.jacketRim,
    line: pal.jacketLine,
    lineWidth: 2.5,
    shadowDx: -14,
    shadowDy: -9,
    hiDx: 10,
    hiDy: 7,
    rimDx: 3.5,
    rimDy: 2.5,
  });

  const rightJacketPath = (c: CanvasRenderingContext2D) => {
    c.moveTo(687, 324);
    c.lineTo(704, 330);
    c.lineTo(732, 342);
    c.quadraticCurveTo(770, 356, 786, 382);
    c.quadraticCurveTo(808, 436, 812, 502);
    c.quadraticCurveTo(814, 540, 798, 544);
    c.lineTo(756, 548);
    c.lineTo(754, 535);
    c.lineTo(676, 535);
    c.closePath();
  };
  drawCelShape(ctx, rightJacketPath, {
    fill: pal.jacketBase,
    shadow: pal.jacketShadow,
    highlight: pal.jacketHi,
    rim: pal.jacketRimWarm,
    line: pal.jacketLine,
    lineWidth: 2.5,
    shadowDx: -16,
    shadowDy: -8,
    hiDx: -9,
    hiDy: 7,
    rimDx: -3.5,
    rimDy: 2.5,
  });

  // Tailoring seams, folds, welt pockets, stitching
  ctx.save();
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(542, 345); ctx.quadraticCurveTo(542, 405, 532, 470);
  ctx.moveTo(738, 345); ctx.quadraticCurveTo(738, 405, 748, 470);
  ctx.moveTo(492, 424); ctx.quadraticCurveTo(516, 434, 532, 422);
  ctx.moveTo(482, 466); ctx.quadraticCurveTo(510, 478, 534, 466);
  ctx.moveTo(480, 496); ctx.quadraticCurveTo(506, 505, 528, 494);
  ctx.moveTo(788, 424); ctx.quadraticCurveTo(764, 434, 748, 422);
  ctx.moveTo(798, 466); ctx.quadraticCurveTo(770, 478, 746, 466);
  ctx.moveTo(800, 496); ctx.quadraticCurveTo(774, 505, 752, 494);
  ctx.moveTo(552, 412); ctx.quadraticCurveTo(574, 426, 598, 420);
  ctx.moveTo(728, 412); ctx.quadraticCurveTo(706, 426, 682, 420);
  ctx.moveTo(548, 468); ctx.lineTo(568, 514);
  ctx.moveTo(732, 468); ctx.lineTo(712, 514);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(180, 200, 230, 0.16)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(551, 467); ctx.lineTo(571, 513);
  ctx.moveTo(729, 467); ctx.lineTo(709, 513);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = pal.jacketShadow;
  ctx.beginPath();
  ctx.moveTo(532, 466); ctx.lineTo(546, 512); ctx.lineTo(520, 516);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(748, 466); ctx.lineTo(734, 512); ctx.lineTo(760, 516);
  ctx.closePath();
  ctx.fill();

  // Collar lapels
  const leftCollar = (c: CanvasRenderingContext2D) => {
    c.moveTo(593, 314);
    c.lineTo(555, 352);
    c.lineTo(584, 378);
    c.lineTo(602, 342);
    c.closePath();
  };
  drawCelShape(ctx, leftCollar, {
    fill: pal.jacketHi,
    shadow: pal.jacketBase,
    rim: pal.jacketRim,
    line: pal.jacketLine,
    lineWidth: 2.2,
    shadowDx: -5,
    shadowDy: -5,
    rimDx: 2.5,
    rimDy: 2,
  });

  const rightCollar = (c: CanvasRenderingContext2D) => {
    c.moveTo(687, 314);
    c.lineTo(725, 352);
    c.lineTo(696, 378);
    c.lineTo(678, 342);
    c.closePath();
  };
  drawCelShape(ctx, rightCollar, {
    fill: pal.jacketHi,
    shadow: pal.jacketBase,
    rim: pal.jacketRimWarm,
    line: pal.jacketLine,
    lineWidth: 2.2,
    shadowDx: 5,
    shadowDy: -5,
    rimDx: -2.5,
    rimDy: 2,
  });

  // Metallic brass zipper tracks + slider pull
  const drawZipperEdge = (x1: number, y1: number, x2: number, y2: number, hasSlider: boolean) => {
    ctx.strokeStyle = pal.jacketLine;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = pal.zipperGold;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = pal.zipperHi;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (hasSlider) {
      ctx.fillStyle = pal.zipperGold;
      ctx.strokeStyle = pal.jacketLine;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(x2 - 4, y2 - 14, 8, 12, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = pal.zipperHi;
      ctx.fillRect(x2 - 1.5, y2 - 11, 3, 5);
    }
  };
  drawZipperEdge(595, 346, 603, 530, true);
  drawZipperEdge(685, 346, 677, 530, false);
  ctx.restore();

  // ---------------------------------------------------------------------
  // C. NECK
  // ---------------------------------------------------------------------
  const neckPath = (c: CanvasRenderingContext2D) => {
    c.moveTo(609, 298);
    c.lineTo(671, 298);
    c.lineTo(677, 342);
    c.quadraticCurveTo(640, 360, 603, 342);
    c.closePath();
  };
  drawCelShape(ctx, neckPath, {
    fill: pal.skinBase,
    shadow: pal.skinShadow,
    line: pal.skinLine,
    lineWidth: 2.1,
    shadowDx: -11,
    shadowDy: -4,
  });

  ctx.save();
  ctx.beginPath();
  neckPath(ctx);
  ctx.clip();
  ctx.fillStyle = pal.skinDeep;
  ctx.beginPath();
  ctx.ellipse(640, 302, 44, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = pal.skinHi;
  ctx.beginPath();
  ctx.ellipse(638, 330, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.skinLine;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.68;
  ctx.beginPath();
  ctx.moveTo(614, 312); ctx.lineTo(628, 348);
  ctx.moveTo(666, 312); ctx.lineTo(652, 348);
  ctx.moveTo(620, 326); ctx.quadraticCurveTo(640, 330, 660, 326);
  ctx.stroke();
  ctx.restore();

  // ---------------------------------------------------------------------
  // D. HEAD, BUZZ STUBBLE & DETAILED SEINEN FACE
  // ---------------------------------------------------------------------
  const lectureTilt = expression === 'speaking' ? Math.sin(celTime * 1.6) * 0.022 : 0;
  const lectureNod = expression === 'speaking' ? Math.sin(beatTime * 3.8) * 1.6 : 0;

  ctx.save();
  ctx.translate(640, 328 + headBob - breath + lectureNod);
  ctx.rotate(lectureTilt);
  ctx.scale(0.85, 0.85);
  ctx.translate(-640, -328);

  const drawEar = (side: number) => {
    const sx = side;
    const ex = 640 + sx * 66;
    const ey = 236;
    const earPath = (c: CanvasRenderingContext2D) => {
      c.moveTo(ex, ey - 22);
      c.quadraticCurveTo(ex + sx * 18, ey - 25, ex + sx * 17, ey - 2);
      c.quadraticCurveTo(ex + sx * 15, ey + 23, ex + sx * 3, ey + 27);
      c.lineTo(ex - sx * 2, ey + 13);
      c.closePath();
    };
    drawCelShape(ctx, earPath, {
      fill: pal.skinBase,
      shadow: pal.skinShadow,
      rim: sx < 0 ? pal.skinRim : pal.jacketRimWarm,
      line: pal.skinLine,
      lineWidth: 2.0,
      shadowDx: sx * -5,
      shadowDy: -4,
      rimDx: sx * -2.2,
      rimDy: 0,
    });
    ctx.strokeStyle = pal.skinLine;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(ex + sx * 4, ey - 13);
    ctx.quadraticCurveTo(ex + sx * 12, ey - 9, ex + sx * 9, ey + 10);
    ctx.quadraticCurveTo(ex + sx * 6, ey + 16, ex + sx * 2, ey + 12);
    ctx.moveTo(ex + sx * 2, ey - 2);
    ctx.quadraticCurveTo(ex + sx * 6, ey + 2, ex + sx * 2, ey + 6);
    ctx.stroke();
  };
  drawEar(-1);
  drawEar(1);

  const headPath = (c: CanvasRenderingContext2D) => {
    c.moveTo(640, 128);
    c.bezierCurveTo(684, 128, 709, 162, 707, 212);
    c.bezierCurveTo(709, 236, 703, 258, 693, 282);
    c.bezierCurveTo(683, 306, 664, 326, 640, 327);
    c.bezierCurveTo(616, 326, 597, 306, 587, 282);
    c.bezierCurveTo(577, 258, 571, 236, 573, 212);
    c.bezierCurveTo(571, 162, 596, 128, 640, 128);
    c.closePath();
  };

  drawCelShape(ctx, headPath, {
    fill: pal.skinBase,
    shadow: pal.skinShadow,
    highlight: pal.skinHi,
    rim: pal.skinRim,
    line: pal.skinLine,
    lineWidth: 2.4,
    shadowDx: -19,
    shadowDy: -10,
    hiDx: 22,
    hiDy: 22,
    rimDx: 3.2,
    rimDy: 2,
  });

  ctx.save();
  ctx.beginPath();
  headPath(ctx);
  ctx.clip();

  // Short closely-cropped buzz-cut hair & sideburn fade
  ctx.fillStyle = 'rgba(72, 52, 42, 0.24)';
  ctx.beginPath();
  ctx.moveTo(570, 224);
  ctx.lineTo(570, 124);
  ctx.lineTo(710, 124);
  ctx.lineTo(710, 224);
  ctx.lineTo(701, 222);
  ctx.quadraticCurveTo(697, 192, 690, 174);
  ctx.quadraticCurveTo(676, 152, 640, 154);
  ctx.quadraticCurveTo(604, 152, 590, 174);
  ctx.quadraticCurveTo(583, 192, 579, 222);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(66, 46, 36, 0.42)';
  ctx.beginPath();
  ctx.moveTo(568, 172);
  ctx.quadraticCurveTo(582, 184, 583, 214);
  ctx.lineTo(585, 240);
  ctx.lineTo(577, 246);
  ctx.lineTo(568, 232);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(712, 172);
  ctx.quadraticCurveTo(698, 184, 697, 214);
  ctx.lineTo(695, 240);
  ctx.lineTo(703, 246);
  ctx.lineTo(712, 232);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(56, 36, 26, 0.45)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 48; i++) {
    const ang = -Math.PI * 0.92 + (i / 47) * Math.PI * 0.84;
    const rOuter = 66 + (i % 3) * 3;
    const hx = 640 + Math.cos(ang) * rOuter;
    const hy = 192 + Math.sin(ang) * 58;
    if (hy < 164 || hx < 587 || hx > 693) {
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + Math.cos(ang) * 3.5, hy + Math.sin(ang) * 3.5);
      ctx.stroke();
    }
  }
  for (let sy = 212; sy <= 242; sy += 4) {
    ctx.beginPath();
    ctx.moveTo(574, sy); ctx.lineTo(581, sy + 2);
    ctx.moveTo(706, sy); ctx.lineTo(699, sy + 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(66, 38, 28, 0.28)';
  for (let j = 0; j < 26; j++) {
    const t = j / 25;
    const jx = 592 + t * 96;
    const jy = 288 + Math.sin(t * Math.PI) * 26 + ((j * 7) % 5) - 2;
    if (jx < 612 || jx > 668) {
      ctx.fillRect(jx, jy, 1.4, 1.4);
    }
  }

  // Scalp sheen
  ctx.fillStyle = pal.skinHi;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.ellipse(618, 152, 22, 10, -0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Sculpted cheekbone shadows
  ctx.fillStyle = pal.skinShadow;
  ctx.beginPath();
  ctx.moveTo(680, 244);
  ctx.quadraticCurveTo(696, 260, 686, 294);
  ctx.lineTo(664, 314);
  ctx.quadraticCurveTo(674, 280, 670, 256);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(574, 244);
  ctx.quadraticCurveTo(588, 262, 594, 290);
  ctx.lineTo(582, 282);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.skinHi;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(602, 244, 12, 5, -0.25, 0, Math.PI * 2);
  ctx.ellipse(678, 244, 10, 4.5, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (expression === 'heisenberg') {
    ctx.fillStyle = 'rgba(12, 16, 28, 0.36)';
    ctx.beginPath();
    ctx.moveTo(566, 194);
    ctx.quadraticCurveTo(640, 206, 714, 194);
    ctx.lineTo(714, 244);
    ctx.quadraticCurveTo(640, 236, 566, 244);
    ctx.closePath();
    ctx.fill();
  }

  // Forehead worry creases & glabella frown
  ctx.strokeStyle = pal.skinLine;
  ctx.lineWidth = 1.35;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(604, 174); ctx.quadraticCurveTo(640, 169, 676, 174);
  ctx.moveTo(598, 184); ctx.quadraticCurveTo(640, 179, 682, 184);
  ctx.moveTo(612, 193); ctx.quadraticCurveTo(640, 190, 668, 193);
  ctx.stroke();

  ctx.globalAlpha = 0.82;
  ctx.beginPath();
  ctx.moveTo(635, 200); ctx.lineTo(634, 215);
  ctx.moveTo(645, 200); ctx.lineTo(646, 215);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();

  // ---------------------------------------------------------------------
  // E. EYES & BROWS
  // ---------------------------------------------------------------------
  const isBlinking = blinkTimer > 0;
  const browTilt = expression === 'heisenberg' ? 6.5 : expression === 'smirk' ? -1.5 : 3.5;
  const lidDrop = expression === 'heisenberg' ? 3.8 : expression === 'smirk' ? 2.0 : 2.2;

  const drawEye = (side: number) => {
    const sx = side;
    const ex = 640 + sx * 26;
    const ey = 225;

    ctx.fillStyle = pal.skinShadow;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.moveTo(ex - sx * 17, ey - 11);
    ctx.quadraticCurveTo(ex, ey - 16, ex + sx * 17, ey - 9);
    ctx.lineTo(ex + sx * 15, ey + 2);
    ctx.quadraticCurveTo(ex, ey - 4, ex - sx * 16, ey + 2);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = pal.skinShadow;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - sx * 13, ey + 7.5);
    ctx.quadraticCurveTo(ex - sx * 1, ey + 12.5, ex + sx * 13, ey + 6.5);
    ctx.stroke();

    ctx.strokeStyle = pal.skinLine;
    ctx.lineWidth = 1.05;
    ctx.globalAlpha = 0.52;
    ctx.beginPath();
    ctx.moveTo(ex + sx * 15, ey + 0.5); ctx.lineTo(ex + sx * 21, ey - 2);
    ctx.moveTo(ex + sx * 15, ey + 3.5); ctx.lineTo(ex + sx * 20, ey + 5.5);
    ctx.stroke();
    ctx.globalAlpha = 1;

    if (isBlinking) {
      ctx.strokeStyle = pal.skinLine;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ex - sx * 13, ey + 1.5);
      ctx.quadraticCurveTo(ex, ey + 4.5, ex + sx * 13, ey + 1);
      ctx.stroke();
    } else {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ex - sx * 13.5, ey + 1.5);
      ctx.quadraticCurveTo(ex - sx * 1, ey - 6.8 + lidDrop, ex + sx * 14, ey + 0.5);
      ctx.quadraticCurveTo(ex, ey + 6.0, ex - sx * 13.5, ey + 1.5);
      ctx.closePath();
      ctx.fillStyle = '#dde4ea';
      ctx.fill();
      ctx.clip();

      ctx.fillStyle = 'rgba(32, 42, 58, 0.36)';
      ctx.fillRect(ex - 20, ey - 10, 40, 8.2 + lidDrop * 0.4);

      const ix = ex - sx * 0.8;
      const iy = ey + 0.6;
      ctx.fillStyle = '#1b262c';
      ctx.beginPath();
      ctx.arc(ix, iy, 5.1, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#385257';
      ctx.beginPath();
      ctx.arc(ix, iy + 0.4, 3.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#608387';
      ctx.beginPath();
      ctx.arc(ix, iy + 1.8, 2.2, 0.15, Math.PI - 0.15);
      ctx.fill();

      ctx.fillStyle = '#0b0f14';
      ctx.beginPath();
      ctx.arc(ix, iy, expression === 'heisenberg' ? 1.9 : 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(ix - 1.5, iy - 1.3, 1.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = pal.beardLine;
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - sx * 13.5, ey + 1.5);
      ctx.quadraticCurveTo(ex - sx * 1, ey - 6.8 + lidDrop, ex + sx * 14.8, ey + 0.2);
      ctx.stroke();

      ctx.strokeStyle = pal.skinLine;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(ex - sx * 12, ey - 4.8 + lidDrop * 0.35);
      ctx.quadraticCurveTo(ex, ey - 10.2 + lidDrop * 0.4, ex + sx * 13.5, ey - 4.5);
      ctx.stroke();

      ctx.strokeStyle = pal.skinLine;
      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(ex - sx * 10, ey + 3.8);
      ctx.quadraticCurveTo(ex, ey + 6.0, ex + sx * 11, ey + 3.2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const browPath = (c: CanvasRenderingContext2D) => {
      const innerY = ey - 11.5 + browTilt;
      const outerY = ey - 14.2 - (expression === 'smirk' && sx > 0 ? 2.5 : 0);
      c.moveTo(ex - sx * 15.5, innerY);
      c.quadraticCurveTo(ex + sx * 1, ey - 17.5 + browTilt * 0.25, ex + sx * 16.5, outerY);
      c.lineTo(ex + sx * 14.5, outerY + 4.2);
      c.quadraticCurveTo(ex + sx * 1, ey - 12.2 + browTilt * 0.25, ex - sx * 14.5, innerY + 4.6);
      c.closePath();
    };
    drawCelShape(ctx, browPath, {
      fill: pal.beardBase,
      shadow: pal.beardShadow,
      line: pal.beardLine,
      lineWidth: 1.35,
      shadowDx: -2,
      shadowDy: -3,
    });
  };
  drawEye(-1);
  drawEye(1);

  // ---------------------------------------------------------------------
  // F. NOSE
  // ---------------------------------------------------------------------
  ctx.fillStyle = pal.skinShadow;
  ctx.beginPath();
  ctx.moveTo(641, 218);
  ctx.lineTo(651, 256);
  ctx.quadraticCurveTo(644, 264, 634, 261);
  ctx.lineTo(641, 251);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = pal.skinHi;
  ctx.beginPath();
  ctx.moveTo(636, 224);
  ctx.lineTo(640, 224);
  ctx.lineTo(639, 254);
  ctx.lineTo(635, 253);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = pal.skinLine;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(643, 226);
  ctx.lineTo(648, 255);
  ctx.quadraticCurveTo(644, 262, 634, 260);
  ctx.stroke();

  ctx.fillStyle = pal.skinDeep;
  ctx.beginPath();
  ctx.ellipse(631, 258, 3.0, 1.7, 0.2, 0, Math.PI * 2);
  ctx.ellipse(649, 258, 3.0, 1.7, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pal.skinLine;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.moveTo(621, 254); ctx.quadraticCurveTo(607, 271, 605, 293);
  ctx.moveTo(659, 254); ctx.quadraticCurveTo(673, 271, 675, 293);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // ---------------------------------------------------------------------
  // G. GOATEE, MUSTACHE & 8 FPS MOUTH
  // ---------------------------------------------------------------------
  const goateePath = (c: CanvasRenderingContext2D) => {
    c.moveTo(614, 278);
    c.quadraticCurveTo(626, 267, 640, 269);
    c.quadraticCurveTo(654, 267, 666, 278);
    c.lineTo(669, 293);
    c.lineTo(664, 314);
    c.lineTo(653, 326);
    c.lineTo(640, 329);
    c.lineTo(627, 326);
    c.lineTo(616, 314);
    c.lineTo(611, 293);
    c.closePath();
  };
  drawCelShape(ctx, goateePath, {
    fill: pal.beardBase,
    shadow: pal.beardShadow,
    highlight: pal.beardHi,
    line: pal.beardLine,
    lineWidth: 2.0,
    shadowDx: -8,
    shadowDy: -6,
    hiDx: 7,
    hiDy: 6,
  });

  ctx.fillStyle = pal.skinBase;
  ctx.beginPath();
  ctx.moveTo(618, 291);
  ctx.quadraticCurveTo(626, 290, 633, 295);
  ctx.quadraticCurveTo(632, 306, 622, 305);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(662, 291);
  ctx.quadraticCurveTo(654, 290, 647, 295);
  ctx.quadraticCurveTo(648, 306, 658, 305);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = pal.beardLine;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = 0.68;
  ctx.beginPath();
  ctx.moveTo(626, 274); ctx.lineTo(623, 281);
  ctx.moveTo(654, 274); ctx.lineTo(657, 281);
  ctx.moveTo(630, 314); ctx.lineTo(628, 324);
  ctx.moveTo(640, 315); ctx.lineTo(640, 326);
  ctx.moveTo(650, 314); ctx.lineTo(652, 324);
  ctx.stroke();
  ctx.globalAlpha = 1;

  const talkPhase = Math.floor(beatTime * 8) % 4;
  ctx.save();
  if (expression === 'speaking' && talkPhase !== 0) {
    const openH = talkPhase === 1 ? 6 : talkPhase === 2 ? 10 : 5;
    ctx.fillStyle = '#3b151a';
    ctx.beginPath();
    ctx.moveTo(622, 286);
    ctx.quadraticCurveTo(640, 283, 658, 286);
    ctx.quadraticCurveTo(640, 287 + openH, 622, 286);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e7dfd4';
    ctx.fillRect(629, 285, 22, Math.min(3.5, openH * 0.45));
    ctx.strokeStyle = pal.beardLine;
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    ctx.strokeStyle = pal.beardLine;
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (expression === 'smirk') {
      ctx.moveTo(622, 288);
      ctx.quadraticCurveTo(642, 290, 660, 282);
    } else {
      ctx.moveTo(621, 288);
      ctx.quadraticCurveTo(640, 285, 659, 288);
    }
    ctx.stroke();
    ctx.strokeStyle = pal.skinDeep;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(632, 293);
    ctx.quadraticCurveTo(640, 295, 648, 293);
    ctx.stroke();
  }
  ctx.restore();

  // ---------------------------------------------------------------------
  // H. WIRE-RIM GLASSES + LENS GLINT
  // ---------------------------------------------------------------------
  const drawLensFrame = (side: number) => {
    const sx = side;
    const gx = 640 + sx * 29;
    const gy = 226;
    const lensPath = (c: CanvasRenderingContext2D) => {
      c.moveTo(gx - 20, gy - 14);
      c.quadraticCurveTo(gx, gy - 17, gx + 20, gy - 14);
      c.quadraticCurveTo(gx + 23, gy - 2, gx + 19, gy + 12);
      c.quadraticCurveTo(gx, gy + 17, gx - 19, gy + 12);
      c.quadraticCurveTo(gx - 23, gy - 2, gx - 20, gy - 14);
      c.closePath();
    };

    ctx.save();
    ctx.beginPath();
    lensPath(ctx);
    ctx.fillStyle = pal.lensTint;
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = 'rgba(220, 250, 255, 0.16)';
    ctx.beginPath();
    ctx.moveTo(gx - 18, gy - 18);
    ctx.lineTo(gx - 6, gy - 18);
    ctx.lineTo(gx - 22, gy + 18);
    ctx.lineTo(gx - 30, gy + 18);
    ctx.closePath();
    ctx.fill();

    if (glintTimer > 0) {
      const p = 1 - glintTimer / 0.55;
      const sweepX = gx - 34 + p * 74;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.moveTo(sweepX, gy - 22);
      ctx.lineTo(sweepX + 14, gy - 22);
      ctx.lineTo(sweepX - 6, gy + 22);
      ctx.lineTo(sweepX - 20, gy + 22);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.beginPath();
    lensPath(ctx);
    ctx.strokeStyle = pal.frameDark;
    ctx.lineWidth = 3.0;
    ctx.stroke();
    ctx.strokeStyle = pal.frameMetal;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = 'rgba(235, 245, 255, 0.52)';
    ctx.beginPath();
    ctx.ellipse(640 + sx * 7.5, gy - 1, 2.2, 4.2, sx * -0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.frameMetal;
    ctx.fillRect(gx + sx * 20 - (sx > 0 ? 0 : 3), gy - 7, 3, 4);
  };

  drawLensFrame(-1);
  drawLensFrame(1);

  ctx.strokeStyle = pal.frameDark;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(631, 222); ctx.quadraticCurveTo(640, 218, 649, 222);
  ctx.moveTo(589, 221); ctx.lineTo(572, 222);
  ctx.moveTo(691, 221); ctx.lineTo(708, 222);
  ctx.stroke();
  ctx.strokeStyle = pal.frameMetal;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (glintTimer > 0.15 && glintTimer < 0.45) {
    const s = Math.sin(((glintTimer - 0.15) / 0.3) * Math.PI);
    drawStarGlint(ctx, 594, 214, 20 * s, '#ffffff');
  }

  ctx.restore(); // end headBob
  ctx.restore(); // end breath

  // ---------------------------------------------------------------------
  // I. WRIST CUFFS, WATCH & GROUNDED HANDS
  // ---------------------------------------------------------------------
  ctx.save();
  ctx.translate(0, breath * 0.45);
  const tapOffset = gestureMode === 'tap' ? Math.max(0, Math.sin(beatTime * 4.2)) * -3.0 : 0;
  const tapOffsetR = gestureMode === 'tap' ? Math.max(0, Math.sin(beatTime * 4.2 + 1.4)) * -2.2 : 0;

  // Left hand
  ctx.save();
  ctx.translate(0, tapOffset);
  const leftHandPath = (c: CanvasRenderingContext2D) => {
    c.moveTo(516, 521);
    c.quadraticCurveTo(548, 517, 574, 526);
    c.lineTo(597, 535);
    c.quadraticCurveTo(603, 539, 596, 544);
    c.lineTo(574, 541);
    c.lineTo(595, 548);
    c.quadraticCurveTo(599, 553, 592, 556);
    c.lineTo(567, 550);
    c.lineTo(580, 558);
    c.quadraticCurveTo(582, 563, 571, 562);
    c.lineTo(543, 552);
    c.quadraticCurveTo(526, 550, 515, 545);
    c.closePath();
  };
  drawCelShape(ctx, leftHandPath, {
    fill: pal.skinBase,
    shadow: pal.skinShadow,
    highlight: pal.skinHi,
    rim: pal.skinRim,
    line: pal.skinLine,
    lineWidth: 2.0,
    shadowDx: -5,
    shadowDy: -7,
    hiDx: 5,
    hiDy: 4,
    rimDx: 2.2,
    rimDy: 1.8,
  });
  ctx.strokeStyle = pal.skinLine;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(544, 529); ctx.lineTo(569, 533);
  ctx.moveTo(542, 536); ctx.lineTo(567, 543);
  ctx.moveTo(570, 540); ctx.lineTo(593, 547);
  ctx.stroke();
  ctx.fillStyle = pal.skinHi;
  ctx.beginPath();
  ctx.ellipse(593, 538, 3.0, 1.6, 0.25, 0, Math.PI * 2);
  ctx.ellipse(591, 551, 2.8, 1.5, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Metallic wristwatch
  ctx.fillStyle = '#8b99ab';
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(521, 520, 11, 26, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8f4ff';
  ctx.fillRect(524, 525, 4.5, 10);

  // Left forearm blend + ribbed cuff
  const leftForearmBand = (c: CanvasRenderingContext2D) => {
    c.moveTo(476, 508);
    c.lineTo(524, 517);
    c.lineTo(521, 548);
    c.lineTo(482, 544);
    c.quadraticCurveTo(470, 538, 476, 508);
    c.closePath();
  };
  drawCelShape(ctx, leftForearmBand, {
    fill: pal.jacketBase,
    shadow: pal.jacketShadow,
    highlight: pal.jacketHi,
    line: pal.jacketLine,
    lineWidth: 0,
    shadowDx: -4,
    shadowDy: -7,
    hiDx: 4,
    hiDy: 5,
  });
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(494, 511); ctx.lineTo(524, 517); ctx.lineTo(521, 548); ctx.lineTo(482, 544);
  ctx.stroke();
  ctx.fillStyle = pal.jacketShadow;
  ctx.beginPath();
  ctx.moveTo(506, 514); ctx.lineTo(524, 517); ctx.lineTo(521, 548); ctx.lineTo(503, 546);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 1;
  for (let rx = 509; rx <= 519; rx += 4.5) {
    ctx.beginPath();
    ctx.moveTo(rx, 517); ctx.lineTo(rx - 2, 545);
    ctx.stroke();
  }

  // Right hand
  ctx.save();
  ctx.translate(0, tapOffsetR);
  const rightHandPath = (c: CanvasRenderingContext2D) => {
    c.moveTo(764, 521);
    c.quadraticCurveTo(732, 517, 706, 526);
    c.lineTo(683, 535);
    c.quadraticCurveTo(677, 539, 684, 544);
    c.lineTo(706, 541);
    c.lineTo(685, 548);
    c.quadraticCurveTo(681, 553, 688, 556);
    c.lineTo(713, 550);
    c.lineTo(700, 558);
    c.quadraticCurveTo(698, 563, 709, 562);
    c.lineTo(737, 552);
    c.quadraticCurveTo(754, 550, 765, 545);
    c.closePath();
  };
  drawCelShape(ctx, rightHandPath, {
    fill: pal.skinBase,
    shadow: pal.skinShadow,
    highlight: pal.skinHi,
    rim: pal.jacketRimWarm,
    line: pal.skinLine,
    lineWidth: 2.0,
    shadowDx: 5,
    shadowDy: -7,
    hiDx: -5,
    hiDy: 4,
    rimDx: -2.2,
    rimDy: 1.8,
  });
  ctx.strokeStyle = pal.skinLine;
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(736, 529); ctx.lineTo(711, 533);
  ctx.moveTo(738, 536); ctx.lineTo(713, 543);
  ctx.moveTo(710, 540); ctx.lineTo(687, 547);
  ctx.stroke();
  ctx.fillStyle = pal.skinHi;
  ctx.beginPath();
  ctx.ellipse(687, 538, 3.0, 1.6, -0.25, 0, Math.PI * 2);
  ctx.ellipse(689, 551, 2.8, 1.5, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Right forearm blend + ribbed cuff
  const rightForearmBand = (c: CanvasRenderingContext2D) => {
    c.moveTo(804, 508);
    c.lineTo(756, 517);
    c.lineTo(759, 548);
    c.lineTo(798, 544);
    c.quadraticCurveTo(810, 538, 804, 508);
    c.closePath();
  };
  drawCelShape(ctx, rightForearmBand, {
    fill: pal.jacketBase,
    shadow: pal.jacketShadow,
    highlight: pal.jacketHi,
    line: pal.jacketLine,
    lineWidth: 0,
    shadowDx: 4,
    shadowDy: -7,
    hiDx: -4,
    hiDy: 5,
  });
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(786, 511); ctx.lineTo(756, 517); ctx.lineTo(759, 548); ctx.lineTo(798, 544);
  ctx.stroke();
  ctx.fillStyle = pal.jacketShadow;
  ctx.beginPath();
  ctx.moveTo(774, 514); ctx.lineTo(756, 517); ctx.lineTo(759, 548); ctx.lineTo(777, 546);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = pal.jacketLine;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 1;
  for (let rx = 761; rx <= 771; rx += 4.5) {
    ctx.beginPath();
    ctx.moveTo(rx, 517); ctx.lineTo(rx + 2, 545);
    ctx.stroke();
  }

  ctx.restore(); // end hands
  ctx.restore(); // end OX, OY
}
