import { clamp, lerp } from './atlasMap';

export type VisemeId = 'sil' | 'AA' | 'EE' | 'OH' | 'OO' | 'FV' | 'MBP';

export interface VisemeWeights {
  jawOpen: number;      // 0..1 lower jaw & chin drop
  lipRound: number;     // 0..1 lip pucker forward/narrow (O / OO / W)
  lipWide: number;      // 0..1 lip corners stretch wide (EE / I / S)
  upperLipLift: number; // 0..1 subtle mustache/upper-lip lift (AA / FV)
  browRaise: number;    // 0..1 expressive brow emphasis on stressed vowels
  mouthDepth: number;   // 0..1 how visibly open the inner mouth cavity is
}

export interface VisemeKeyframe {
  time: number;
  viseme: VisemeId;
  strength: number;
}

export interface VisemeTrack {
  text: string;
  duration: number;
  keyframes: VisemeKeyframe[];
}

export interface WalkAndTalkPose {
  // Torso / whole-body stride translation & sway
  bustOffsetX: number;
  bustOffsetY: number;
  bustOffsetZ: number;
  torsoRollZ: number;
  torsoYawY: number;
  torsoPitchX: number;
  // Independent conversational head gesture riding on top of torso
  headPitchX: number;
  headYawY: number;
  headRollZ: number;
  // Articulated full-body limb angles (Three.js right-hand convention: negative X swings limb forward +Z)
  leftHipX: number;
  rightHipX: number;
  leftKneeX: number;
  rightKneeX: number;
  leftAnkleX: number;
  rightAnkleX: number;
  leftShoulderX: number;
  rightShoulderX: number;
  leftShoulderZ: number;
  rightShoulderZ: number;
  leftElbowX: number;
  rightElbowX: number;
  // Facial lip-sync morph weights
  viseme: VisemeWeights;
}

export const PRESET_DIALOGUE_LINES: ReadonlyArray<{ id: string; label: string; text: string }> = [
  {
    id: 'knock',
    label: 'The Danger',
    text: 'I am not in danger. I am the danger. I am the one who knocks.',
  },
  {
    id: 'sayname',
    label: 'Say My Name',
    text: 'Now, say my name. You are goddamn right.',
  },
  {
    id: 'chemistry',
    label: 'Chemistry',
    text: 'Chemistry is the study of change. Growth, then decay, then transformation.',
  },
];

const VISEME_TARGETS: Record<VisemeId, VisemeWeights> = {
  sil: { jawOpen: 0.0, lipRound: 0.0, lipWide: 0.0, upperLipLift: 0.0, browRaise: 0.0, mouthDepth: 0.0 },
  AA: { jawOpen: 0.88, lipRound: 0.10, lipWide: 0.16, upperLipLift: 0.45, browRaise: 0.35, mouthDepth: 1.0 },
  EE: { jawOpen: 0.38, lipRound: 0.0, lipWide: 0.85, upperLipLift: 0.25, browRaise: 0.22, mouthDepth: 0.55 },
  OH: { jawOpen: 0.68, lipRound: 0.78, lipWide: 0.0, upperLipLift: 0.28, browRaise: 0.28, mouthDepth: 0.85 },
  OO: { jawOpen: 0.36, lipRound: 0.96, lipWide: 0.0, upperLipLift: 0.12, browRaise: 0.18, mouthDepth: 0.50 },
  FV: { jawOpen: 0.24, lipRound: 0.06, lipWide: 0.30, upperLipLift: 0.58, browRaise: 0.14, mouthDepth: 0.32 },
  MBP: { jawOpen: 0.04, lipRound: 0.14, lipWide: 0.0, upperLipLift: 0.0, browRaise: 0.06, mouthDepth: 0.0 },
};

export const NEUTRAL_VISEME: VisemeWeights = { ...VISEME_TARGETS.sil };

function classifyCharToViseme(ch: string, next: string): { viseme: VisemeId; dt: number; strength: number } {
  const pair = ch + next;
  if (pair === 'oo' || pair === 'ou' || pair === 'ow') return { viseme: 'OO', dt: 0.11, strength: 0.92 };
  if (pair === 'ee' || pair === 'ea' || pair === 'ie') return { viseme: 'EE', dt: 0.10, strength: 0.88 };
  if (pair === 'th' || pair === 'ch' || pair === 'sh') return { viseme: 'EE', dt: 0.08, strength: 0.60 };

  switch (ch) {
    case 'a':
      return { viseme: 'AA', dt: 0.105, strength: 0.95 };
    case 'e':
    case 'i':
    case 'y':
      return { viseme: 'EE', dt: 0.09, strength: 0.82 };
    case 'o':
      return { viseme: 'OH', dt: 0.105, strength: 0.92 };
    case 'u':
    case 'w':
      return { viseme: 'OO', dt: 0.095, strength: 0.85 };
    case 'f':
    case 'v':
      return { viseme: 'FV', dt: 0.075, strength: 0.84 };
    case 'm':
    case 'b':
    case 'p':
      return { viseme: 'MBP', dt: 0.072, strength: 1.0 };
    case 's':
    case 'z':
    case 'c':
    case 't':
    case 'd':
    case 'n':
    case 'l':
    case 'r':
      return { viseme: 'EE', dt: 0.068, strength: 0.48 };
    case 'k':
    case 'g':
    case 'h':
    case 'j':
    case 'q':
    case 'x':
      return { viseme: 'AA', dt: 0.075, strength: 0.56 };
    case '.':
    case '!':
    case '?':
      return { viseme: 'sil', dt: 0.34, strength: 0.0 };
    case ',':
    case ';':
    case ':':
      return { viseme: 'sil', dt: 0.20, strength: 0.0 };
    case ' ':
      return { viseme: 'sil', dt: 0.065, strength: 0.0 };
    default:
      return { viseme: 'sil', dt: 0.04, strength: 0.0 };
  }
}

/**
 * Converts plain English dialogue into a deterministic, smoothly timed PS2 viseme track
 * with coarticulation pauses and natural syllable rhythm.
 */
export function textToVisemeTrack(rawText: string): VisemeTrack {
  const clean = rawText.trim().toLowerCase() || PRESET_DIALOGUE_LINES[0].text.toLowerCase();
  const keyframes: VisemeKeyframe[] = [{ time: 0, viseme: 'sil', strength: 0 }];
  let t = 0.06;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1] ?? '';
    const { viseme, dt, strength } = classifyCharToViseme(ch, next);

    const prev = keyframes[keyframes.length - 1];
    if (prev && prev.viseme === viseme && viseme !== 'sil') {
      t += dt * 0.55;
      continue;
    }

    keyframes.push({ time: t, viseme, strength });
    t += dt;
  }

  keyframes.push({ time: t + 0.16, viseme: 'sil', strength: 0 });
  return {
    text: rawText.trim() || PRESET_DIALOGUE_LINES[0].text,
    duration: Math.max(0.6, t + 0.32),
    keyframes,
  };
}

/**
 * Samples smooth coarticulated viseme weights at time `timeSec` (wrapping if `loop` is true).
 */
export function sampleVisemeWeights(
  track: VisemeTrack,
  timeSec: number,
  loop = true,
): VisemeWeights {
  if (track.keyframes.length === 0) return { ...NEUTRAL_VISEME };

  const t = loop
    ? ((timeSec % track.duration) + track.duration) % track.duration
    : clamp(timeSec, 0, track.duration);

  const keys = track.keyframes;
  let k0 = keys[0];
  let k1 = keys[keys.length - 1];
  for (let i = 1; i < keys.length; i++) {
    if (keys[i].time >= t) {
      k0 = keys[i - 1];
      k1 = keys[i];
      break;
    }
  }

  const span = Math.max(1e-4, k1.time - k0.time);
  const rawAlpha = clamp((t - k0.time) / span, 0, 1);
  const alpha = rawAlpha * rawAlpha * (3 - 2 * rawAlpha);

  const w0 = VISEME_TARGETS[k0.viseme];
  const w1 = VISEME_TARGETS[k1.viseme];
  const s0 = k0.strength;
  const s1 = k1.strength;

  return {
    jawOpen: clamp(lerp(w0.jawOpen * s0, w1.jawOpen * s1, alpha), 0, 1),
    lipRound: clamp(lerp(w0.lipRound * s0, w1.lipRound * s1, alpha), 0, 1),
    lipWide: clamp(lerp(w0.lipWide * s0, w1.lipWide * s1, alpha), 0, 1),
    upperLipLift: clamp(lerp(w0.upperLipLift * s0, w1.upperLipLift * s1, alpha), 0, 1),
    browRaise: clamp(lerp(w0.browRaise * s0, w1.browRaise * s1, alpha), 0, 1),
    mouthDepth: clamp(lerp(w0.mouthDepth * s0, w1.mouthDepth * s1, alpha), 0, 1),
  };
}

/**
 * Computes knee bend (>= 0, anatomical backward bend) and ankle compensation for a single leg
 * at stride angle `phi` (where `sin(phi) < 0` swings thigh forward `+Z`, `sin(phi) > 0` pushes back).
 */
function evalLegCycle(phi: number): { hipX: number; kneeX: number; ankleX: number; footDrop: number } {
  // Negative hipX swings thigh forward (+Z); positive hipX extends thigh backward (-Z)
  const hipX = -Math.sin(phi) * 0.42;
  // Swing-phase knee lift peaks right as the leg sweeps forward through mid-swing (cos(phi) > 0)
  const swingLift = Math.max(0, Math.cos(phi));
  const stanceAbsorb = Math.max(0, -Math.sin(phi)) * 0.08;
  const kneeX = 0.05 + Math.pow(swingLift, 1.35) * 0.62 + stanceAbsorb;
  // Ankle keeps planted sole level and clears toe on forward swing
  const ankleX = -(hipX * 0.45 + kneeX * 0.35);

  // Vertical reach from hip joint down to ankle (resting straight reach = 0.405 + 0.385 = 0.790m)
  const thighLen = 0.405;
  const shinLen = 0.385;
  const footDrop = thighLen * Math.cos(hipX) + shinLen * Math.cos(hipX + kneeX);
  return { hipX, kneeX, ankleX, footDrop };
}

/**
 * Evaluates a coordinated realistic walking + talking full-body pose for the modular PS2 character.
 * - Walking drives counter-phase hips, knees, ankles, shoulders, and elbows with exact lowest-foot
 *   grounding so boots plant solidly on the lab floor without floating or clipping.
 * - Talking drives synchronized jaw/lip viseme weights plus subtle conversational head nods
 *   and expressive forearm gestures timed to speech energy.
 */
export function evaluateWalkAndTalkPose(
  timeSec: number,
  options: {
    walking: boolean;
    talking: boolean;
    track: VisemeTrack;
    manualMouthOverride?: number | null;
  },
): WalkAndTalkPose {
  const { walking, talking, track, manualMouthOverride } = options;

  let bustOffsetX = 0;
  let bustOffsetY = 0;
  let bustOffsetZ = 0;
  let torsoRollZ = 0;
  let torsoYawY = 0;
  let torsoPitchX = 0;
  let headPitchX = 0;
  let headYawY = 0;
  let headRollZ = 0;

  // Natural relaxed standing posture defaults (arms clear of jacket sides, slight relaxed elbow bend)
  let leftHipX = 0;
  let rightHipX = 0;
  let leftKneeX = 0.02;
  let rightKneeX = 0.02;
  let leftAnkleX = -0.02;
  let rightAnkleX = -0.02;
  let leftShoulderX = 0.02;
  let rightShoulderX = 0.02;
  let leftShoulderZ = -0.068; // negative Z rotates left arm (-X) outward away from torso
  let rightShoulderZ = 0.068; // positive Z rotates right arm (+X) outward away from torso
  let leftElbowX = -0.14; // negative X bends forearm forward anatomically
  let rightElbowX = -0.14;

  if (walking) {
    // 1.75 steps/sec purposeful Heisenberg stride
    const strideFreq = 1.75 * Math.PI;
    const stepPhase = timeSec * strideFreq;

    const leftLeg = evalLegCycle(stepPhase);
    const rightLeg = evalLegCycle(stepPhase + Math.PI);

    leftHipX = leftLeg.hipX;
    leftKneeX = leftLeg.kneeX;
    leftAnkleX = leftLeg.ankleX;

    rightHipX = rightLeg.hipX;
    rightKneeX = rightLeg.kneeX;
    rightAnkleX = rightLeg.ankleX;

    // Ground character precisely so the lower (planted) foot sits on BODY_FLOOR_Y (-1.36)
    const restLegReach = 0.405 + 0.385;
    const plantedReach = Math.max(leftLeg.footDrop, rightLeg.footDrop);
    bustOffsetY = plantedReach - restLegReach;

    // Subtle lateral weight shift onto stance leg
    bustOffsetX = Math.sin(stepPhase) * 0.012;
    bustOffsetZ = Math.cos(stepPhase * 2) * 0.005;

    // Counter-phase arm swing (when left leg swings forward, right arm swings forward!)
    leftShoulderX = Math.sin(stepPhase) * 0.34;
    rightShoulderX = -Math.sin(stepPhase) * 0.34;
    leftShoulderZ = -0.075;
    rightShoulderZ = 0.075;
    // Elbows flex more on forward swing, relax straighter on backswing (always <= 0)
    leftElbowX = -0.16 - Math.max(0, -leftShoulderX) * 0.65;
    rightElbowX = -0.16 - Math.max(0, -rightShoulderX) * 0.65;

    // Pelvis/shoulder counter-roll & subtle torso twist from swinging arms
    torsoRollZ = -Math.sin(stepPhase) * 0.028;
    torsoYawY = Math.cos(stepPhase) * 0.056;
    torsoPitchX = 0.025 + Math.sin(stepPhase * 2 - 0.4) * 0.014;

    // Vestibular head stabilization (head counter-rolls slightly to keep gaze steady!)
    headRollZ += Math.sin(stepPhase) * 0.018;
    headYawY -= Math.cos(stepPhase) * 0.032;
    headPitchX -= Math.sin(stepPhase * 2 - 0.2) * 0.012;
  }

  let viseme: VisemeWeights = { ...NEUTRAL_VISEME };

  if (manualMouthOverride !== undefined && manualMouthOverride !== null) {
    const m = clamp(manualMouthOverride, 0, 1);
    viseme = {
      jawOpen: m,
      lipRound: m * 0.22,
      lipWide: m * 0.14,
      upperLipLift: m * 0.38,
      browRaise: m * 0.26,
      mouthDepth: m,
    };
  } else if (talking) {
    viseme = sampleVisemeWeights(track, timeSec, true);

    // Natural conversational head & subtle hand emphasis synced with speech cadence
    const speechEnergy = viseme.jawOpen * 0.75 + viseme.browRaise * 0.25;
    headPitchX += Math.sin(timeSec * 2.9) * 0.024 + speechEnergy * 0.036;
    headYawY += Math.sin(timeSec * 1.15) * 0.058 + Math.cos(timeSec * 2.1) * 0.022;
    headRollZ += Math.sin(timeSec * 1.65 + 0.7) * 0.026;

    if (!walking) {
      // Subtle expressive right-forearm emphasis while standing and speaking
      rightShoulderX -= 0.10 + speechEnergy * 0.14;
      rightElbowX -= 0.26 + speechEnergy * 0.22;
      leftElbowX -= 0.08 + Math.sin(timeSec * 1.8) * 0.04;
    }
  }

  return {
    bustOffsetX,
    bustOffsetY,
    bustOffsetZ,
    torsoRollZ,
    torsoYawY,
    torsoPitchX,
    headPitchX,
    headYawY,
    headRollZ,
    leftHipX,
    rightHipX,
    leftKneeX,
    rightKneeX,
    leftAnkleX,
    rightAnkleX,
    leftShoulderX,
    rightShoulderX,
    leftShoulderZ,
    rightShoulderZ,
    leftElbowX,
    rightElbowX,
    viseme,
  };
}
