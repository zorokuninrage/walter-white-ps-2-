export type PaletteKey = 'ps2' | 'night' | 'fluorescent' | 'dusk' | 'reaction';
export type ExpressionKey = 'calculating' | 'heisenberg' | 'smirk' | 'speaking';
export type GestureKey = 'rest' | 'tap';
export type CameraPresetKey = 'stage' | 'macro' | 'rig' | 'overhead';
export type ArtStyleKey = 'ps2' | 'matte' | 'faceted' | 'cel';

export const ART_STYLES: Array<{ key: ArtStyleKey; label: string; note: string }> = [
  { key: 'ps2', label: 'PS2 Cutscene', note: 'Classic early-2000s low-poly + painted AO texture' },
  { key: 'matte', label: 'Noir Matte', note: 'Velvety Fern-style matte clay planes' },
  { key: 'faceted', label: 'Faceted Poly', note: 'Chiseled low-poly sculptural facets' },
  { key: 'cel', label: '80s Cel OVA', note: 'Stepped anime cel + dark ink rims' },
];

export interface PaletteConfig {
  key: PaletteKey;
  name: string;
  swatch: string;
  bgTop: string;
  bgMid: string;
  bgLow: string;
  fogColor: string;
  tileLine: string;
  lampCore: string;
  lampGlow: string;
  ambientAccent: string;
  hemiSky: string;
  hemiGround: string;
  keyLightColor: string;
  // Skin (independent per lighting set)
  skinBase: string;
  skinShadow: string;
  skinDeep: string;
  skinHi: string;
  skinRim: string;
  skinLine: string;
  // Goatee / brows
  beardBase: string;
  beardShadow: string;
  beardHi: string;
  beardLine: string;
  // Jacket
  jacketBase: string;
  jacketShadow: string;
  jacketHi: string;
  jacketRim: string;
  jacketRimWarm: string;
  jacketLine: string;
  zipperGold: string;
  zipperHi: string;
  // Shirt
  shirtBase: string;
  shirtShadow: string;
  shirtStripe: string;
  undershirt: string;
  // Glasses
  frameMetal: string;
  frameDark: string;
  lensTint: string;
  // Bench table
  tableTop: string;
  tableFront: string;
  tableEdge: string;
  // Glassware
  glassLine: string;
  glassRim: string;
  // Halation
  halation: string;
}

export const PALETTES: Record<PaletteKey, PaletteConfig> = {
  ps2: {
    key: 'ps2',
    name: 'PS2 Office Lab',
    swatch: '#d6ba56',
    bgTop: '#4a493f',
    bgMid: '#5c5a4d',
    bgLow: '#3a3931',
    fogColor: '#36352e',
    tileLine: 'rgba(28, 28, 24, 0.24)',
    lampCore: '#f2ead8',
    lampGlow: '#c8c4b0',
    ambientAccent: '#c9a648',
    hemiSky: '#b5b8ae',
    hemiGround: '#4a3a2b',
    keyLightColor: '#fff0d8',
    skinBase: '#ba8c6d',
    skinShadow: '#85583f',
    skinDeep: '#563322',
    skinHi: '#d4ab8c',
    skinRim: '#9fa299',
    skinLine: '#4a2a1b',
    beardBase: '#3c2516',
    beardShadow: '#22130a',
    beardHi: '#5c3c26',
    beardLine: '#1b0f08',
    jacketBase: '#272c38',
    jacketShadow: '#181b24',
    jacketHi: '#3d4558',
    jacketRim: '#8d928c',
    jacketRimWarm: '#b8a07a',
    jacketLine: '#111318',
    zipperGold: '#c2a33a',
    zipperHi: '#e0c663',
    shirtBase: '#262b38',
    shirtShadow: '#181c26',
    shirtStripe: 'rgba(130, 146, 178, 0.34)',
    undershirt: '#c4c7c0',
    frameMetal: '#6e6a5c',
    frameDark: '#38362e',
    lensTint: 'rgba(210, 220, 224, 0.08)',
    tableTop: '#764e32',
    tableFront: '#533520',
    tableEdge: '#472c1a',
    glassLine: '#38464a',
    glassRim: '#cad6d8',
    halation: 'rgba(214, 186, 86, 0.04)',
  },
  night: {
    key: 'night',
    name: 'Superlab Night',
    swatch: '#38e8ff',
    bgTop: '#0b1020',
    bgMid: '#152038',
    bgLow: '#0e1628',
    fogColor: '#0c1324',
    tileLine: 'rgba(108, 148, 198, 0.14)',
    lampCore: '#e8fbff',
    lampGlow: '#38e8ff',
    ambientAccent: '#ffb248',
    hemiSky: '#68b8ff',
    hemiGround: '#101828',
    keyLightColor: '#ffe3bd',
    skinBase: '#d9a482',
    skinShadow: '#9e674d',
    skinDeep: '#6c4034',
    skinHi: '#f3cfa9',
    skinRim: '#4ceeff',
    skinLine: '#4a2722',
    beardBase: '#6f3e25',
    beardShadow: '#422015',
    beardHi: '#9b5c37',
    beardLine: '#2d140e',
    jacketBase: '#1e2431',
    jacketShadow: '#111520',
    jacketHi: '#343e52',
    jacketRim: '#3ce6ff',
    jacketRimWarm: '#ffaa44',
    jacketLine: '#0c0f18',
    zipperGold: '#c9a054',
    zipperHi: '#f6dc9c',
    shirtBase: '#252c3b',
    shirtShadow: '#161b26',
    shirtStripe: 'rgba(130, 155, 195, 0.22)',
    undershirt: '#313847',
    frameMetal: '#bfa472',
    frameDark: '#5b4a2f',
    lensTint: 'rgba(130, 225, 255, 0.12)',
    tableTop: '#181e2c',
    tableFront: '#0f141e',
    tableEdge: '#2c3850',
    glassLine: '#143344',
    glassRim: '#d9fbff',
    halation: 'rgba(255, 105, 55, 0.14)',
  },
  fluorescent: {
    key: 'fluorescent',
    name: 'Fluorescent Haze',
    swatch: '#78ffd6',
    bgTop: '#0c181a',
    bgMid: '#172e30',
    bgLow: '#0f1f22',
    fogColor: '#0e1e21',
    tileLine: 'rgba(120, 210, 195, 0.15)',
    lampCore: '#f0fff8',
    lampGlow: '#78ffd6',
    ambientAccent: '#5ae6ff',
    hemiSky: '#7fffe0',
    hemiGround: '#0e1d20',
    keyLightColor: '#e8fff7',
    skinBase: '#d4a685',
    skinShadow: '#8f6954',
    skinDeep: '#5b4137',
    skinHi: '#efd3b3',
    skinRim: '#84ffdf',
    skinLine: '#442b24',
    beardBase: '#673d26',
    beardShadow: '#3c2115',
    beardHi: '#8f5838',
    beardLine: '#29150d',
    jacketBase: '#1d262b',
    jacketShadow: '#11181c',
    jacketHi: '#33424a',
    jacketRim: '#75ffda',
    jacketRimWarm: '#8eeeff',
    jacketLine: '#0b1114',
    zipperGold: '#bfa162',
    zipperHi: '#f0dfa8',
    shirtBase: '#233036',
    shirtShadow: '#141e22',
    shirtStripe: 'rgba(145, 210, 200, 0.20)',
    undershirt: '#2f3d42',
    frameMetal: '#b7b08e',
    frameDark: '#524f3c',
    lensTint: 'rgba(150, 255, 225, 0.12)',
    tableTop: '#162126',
    tableFront: '#0d1519',
    tableEdge: '#2a4148',
    glassLine: '#153a3d',
    glassRim: '#e0fff6',
    halation: 'rgba(120, 255, 180, 0.10)',
  },
  dusk: {
    key: 'dusk',
    name: 'Desert Dusk',
    swatch: '#ff9b42',
    bgTop: '#1d1226',
    bgMid: '#3a2232',
    bgLow: '#231626',
    fogColor: '#241428',
    tileLine: 'rgba(255, 180, 115, 0.14)',
    lampCore: '#fff3d6',
    lampGlow: '#ff9b42',
    ambientAccent: '#ff6f59',
    hemiSky: '#ffb07c',
    hemiGround: '#1d1122',
    keyLightColor: '#ffcb8c',
    skinBase: '#e3a67c',
    skinShadow: '#a66249',
    skinDeep: '#6a3836',
    skinHi: '#ffdbb2',
    skinRim: '#ffb85c',
    skinLine: '#4e2423',
    beardBase: '#783c20',
    beardShadow: '#492014',
    beardHi: '#ad5e35',
    beardLine: '#31130e',
    jacketBase: '#261f2b',
    jacketShadow: '#15101b',
    jacketHi: '#3f3245',
    jacketRim: '#ffad4c',
    jacketRimWarm: '#ff7b54',
    jacketLine: '#100c14',
    zipperGold: '#dfa84e',
    zipperHi: '#ffe6a8',
    shirtBase: '#2d2433',
    shirtShadow: '#1b1421',
    shirtStripe: 'rgba(220, 165, 145, 0.20)',
    undershirt: '#3c3040',
    frameMetal: '#d9b166',
    frameDark: '#694a28',
    lensTint: 'rgba(255, 195, 120, 0.12)',
    tableTop: '#211926',
    tableFront: '#140f19',
    tableEdge: '#433147',
    glassLine: '#2b243c',
    glassRim: '#ffe9c4',
    halation: 'rgba(255, 95, 50, 0.18)',
  },
  reaction: {
    key: 'reaction',
    name: 'Reaction Peak',
    swatch: '#00e5ff',
    bgTop: '#060c1c',
    bgMid: '#0d2240',
    bgLow: '#07152b',
    fogColor: '#07142a',
    tileLine: 'rgba(56, 232, 255, 0.18)',
    lampCore: '#e8feff',
    lampGlow: '#00e5ff',
    ambientAccent: '#00ffd5',
    hemiSky: '#3eeeff',
    hemiGround: '#071226',
    keyLightColor: '#c9f8ff',
    skinBase: '#cfa082',
    skinShadow: '#85584c',
    skinDeep: '#4c3038',
    skinHi: '#f4d6b8',
    skinRim: '#2bf2ff',
    skinLine: '#3a2026',
    beardBase: '#653823',
    beardShadow: '#371b16',
    beardHi: '#8f5233',
    beardLine: '#24100d',
    jacketBase: '#182133',
    jacketShadow: '#0d1321',
    jacketHi: '#2d405e',
    jacketRim: '#22f0ff',
    jacketRimWarm: '#4dffdf',
    jacketLine: '#080d17',
    zipperGold: '#c8a55a',
    zipperHi: '#fff0b8',
    shirtBase: '#1d273b',
    shirtShadow: '#111826',
    shirtStripe: 'rgba(90, 210, 255, 0.24)',
    undershirt: '#27344a',
    frameMetal: '#b5c2cc',
    frameDark: '#475666',
    lensTint: 'rgba(40, 235, 255, 0.16)',
    tableTop: '#121b2b',
    tableFront: '#0a101b',
    tableEdge: '#234263',
    glassLine: '#0d374d',
    glassRim: '#ccfdff',
    halation: 'rgba(255, 110, 65, 0.16)',
  },
};

export interface CameraPreset {
  key: CameraPresetKey;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export const CAMERA_PRESETS: Record<CameraPresetKey, CameraPreset> = {
  stage: {
    key: 'stage',
    label: 'Desk Cutscene',
    position: [0, 1.40, 2.08],
    target: [0, 1.32, -0.58],
    fov: 36,
  },
  macro: {
    key: 'macro',
    label: 'Portrait Macro',
    position: [-0.42, 1.54, 1.24],
    target: [0.0, 1.52, -0.55],
    fov: 34,
  },
  rig: {
    key: 'rig',
    label: 'Lab Bench Side',
    position: [-1.85, 1.62, 2.45],
    target: [-0.15, 1.24, -0.25],
    fov: 38,
  },
  overhead: {
    key: 'overhead',
    label: 'Room Wide',
    position: [1.65, 2.38, 3.65],
    target: [0, 1.20, -0.45],
    fov: 42,
  },
};

export const QUOTES = [
  'HEISENBERG: We have a lot of work to do.',
  'HEISENBERG: 99.1 percent pure. Not a single impurity.',
  'HEISENBERG: Respect the chemistry, and it obeys.',
  'HEISENBERG: Say my name.',
  'HEISENBERG: Chemistry is the study of change.',
] as const;

export const DIRECTOR_PROMPTS = [
  { label: '99.1% Purity Lecture', prompt: 'Walter delivers a calm, chilling lecture on molecular purity and precision.' },
  { label: 'Heisenberg Ultimatum', prompt: 'Tense late-night ultimatum in the superlab; sharp glare and ominous calm.' },
  { label: 'Desert Sunset Cook', prompt: 'Warm desert dusk glow in the lab as a delicate synthesis reaches equilibrium.' },
  { label: 'Reaction Critical', prompt: 'Blue exothermic reaction peaking across the glassware with high stakes.' },
] as const;

export type GrabTargetKey = 'none' | 'crystal' | 'beaker' | 'pipette' | 'hat';

export const GRAB_TARGETS: Array<{ key: GrabTargetKey; label: string }> = [
  { key: 'none', label: 'Rest on Bench' },
  { key: 'crystal', label: 'Inspect Crystal' },
  { key: 'beaker', label: 'Swirl Beaker' },
  { key: 'pipette', label: 'Hold Pipette' },
  { key: 'hat', label: 'Tip Hat Brim' },
];

export const RESEARCH_PROMPTS = [
  { label: 'Blue Crystal Optics', prompt: 'Why do copper sulfate and similar lab crystals appear electric blue?' },
  { label: 'Fractional Distillation', prompt: 'How does borosilicate fractional distillation separate chemical mixtures?' },
  { label: 'Nitrile Lab Gloves', prompt: 'Why do chemists wear black nitrile gloves when handling reagents?' },
] as const;

export interface LayerState {
  bg: boolean;
  bloom: boolean;
  crt: boolean;
  sub: boolean;
  vapor: boolean;
  step: boolean;
}

export interface LabSceneState {
  paletteKey: PaletteKey;
  artStyle: ArtStyleKey;
  expression: ExpressionKey;
  gestureMode: GestureKey;
  grabTarget: GrabTargetKey;
  hatOn: boolean;
  glovesOn: boolean;
  cameraPreset: CameraPresetKey;
  playing: boolean;
  layers: LayerState;
  crtStrength: number;
  glowStrength: number;
  subtitle: string;
}

export interface DirectorResponse {
  subtitle: string;
  paletteKey: PaletteKey;
  expression: ExpressionKey;
  gestureMode: GestureKey;
  grabTarget: GrabTargetKey;
  hatOn: boolean;
  glovesOn: boolean;
  cameraPreset: CameraPresetKey;
  triggerGlint: boolean;
  triggerGlitch: boolean;
  directorNote: string;
}

export interface SearchSource {
  url: string;
  title: string;
}

export interface ChemistrySearchResponse {
  answer: string;
  sources: SearchSource[];
}

export const INITIAL_LAB_STATE: LabSceneState = {
  paletteKey: 'ps2',
  artStyle: 'ps2',
  expression: 'calculating',
  gestureMode: 'rest',
  grabTarget: 'none',
  hatOn: true,
  glovesOn: false,
  cameraPreset: 'stage',
  playing: true,
  layers: {
    bg: true,
    bloom: false,
    crt: false,
    sub: true,
    vapor: false,
    step: false,
  },
  crtStrength: 0.28,
  glowStrength: 0.55,
  subtitle: QUOTES[0],
};

/**
 * Pure stepped cel animation clock helper (24fps FX, 12fps Cel, 8fps Beats).
 */
export function stepClock(timeSec: number, fps: number, enabled: boolean): number {
  if (!enabled || fps <= 0) return timeSec;
  return Math.floor(timeSec * fps) / fps;
}

/**
 * Clamps a 3D camera orbit yaw so the character tracks subtly toward the viewer.
 */
export function clampCelBillboardYaw(cameraX: number, cameraZ: number, maxRad = 0.34): number {
  const raw = Math.atan2(cameraX, Math.max(0.5, cameraZ + 0.35));
  return Math.max(-maxRad, Math.min(maxRad, raw * 0.55));
}

export interface ExpressionPose {
  browTilt: number;
  browDrop: number;
  lidDrop: number;
  smileCurve: number;
  heisenbergShadow: number;
}

/**
 * Pure facial pose parameters for the 3D seated Walter White rig.
 */
export function getExpressionPose(expression: ExpressionKey): ExpressionPose {
  switch (expression) {
    case 'heisenberg':
      return {
        browTilt: 0.24,
        browDrop: -0.012,
        lidDrop: 0.38,
        smileCurve: -0.05,
        heisenbergShadow: 0.52,
      };
    case 'smirk':
      return {
        browTilt: -0.05,
        browDrop: 0.004,
        lidDrop: 0.16,
        smileCurve: 0.28,
        heisenbergShadow: 0,
      };
    case 'speaking':
      return {
        browTilt: 0.08,
        browDrop: -0.002,
        lidDrop: 0.14,
        smileCurve: 0.04,
        heisenbergShadow: 0,
      };
    case 'calculating':
    default:
      return {
        browTilt: 0.12,
        browDrop: -0.005,
        lidDrop: 0.2,
        smileCurve: 0,
        heisenbergShadow: 0.12,
      };
  }
}

export interface GrabPose {
  activeArm: 'none' | 'left' | 'right';
  /** Target wrist position in Walter's upperBody local space */
  wristTarget: [number, number, number];
  /** Wrist Euler rotation (x, y, z) in radians */
  wristRot: [number, number, number];
  /** Finger grip curl [0 = open/relaxed on bench, 1 = closed grasp] */
  fingerCurl: number;
  /** Subtle head gaze offset toward the held object */
  gazeYawOffset: number;
  gazePitchOffset: number;
}

/**
 * Pure 3D reach & hand-grasp kinematics target for Walter White's articulated gloved hands.
 */
export function getGrabPose(target: GrabTargetKey): GrabPose {
  switch (target) {
    case 'crystal':
      // Right hand lifts a faceted blue crystal shard up near chest/eye-level for precision inspection
      return {
        activeArm: 'right',
        wristTarget: [0.21, 0.56, 0.40],
        wristRot: [-0.42, -0.48, 0.24],
        fingerCurl: 0.82,
        gazeYawOffset: 0.14,
        gazePitchOffset: 0.05,
      };
    case 'beaker':
      // Left hand wraps securely around the glowing amber beaker and swirls it smoothly
      return {
        activeArm: 'left',
        wristTarget: [-0.36, 0.34, 0.46],
        wristRot: [0.08, 0.38, -0.18],
        fingerCurl: 0.72,
        gazeYawOffset: -0.16,
        gazePitchOffset: 0.11,
      };
    case 'pipette':
      // Right hand pinches the glass dropper pipette poised delicately over the dish
      return {
        activeArm: 'right',
        wristTarget: [0.16, 0.38, 0.48],
        wristRot: [-0.28, -0.45, 0.14],
        fingerCurl: 0.90,
        gazeYawOffset: 0.08,
        gazePitchOffset: 0.14,
      };
    case 'hat':
      // Iconic Heisenberg pose: right hand reaches smoothly up to tip the front Pork Pie hat brim!
      return {
        activeArm: 'right',
        wristTarget: [0.17, 0.99, 0.25],
        wristRot: [-0.88, -0.28, 0.22],
        fingerCurl: 0.68,
        gazeYawOffset: -0.04,
        gazePitchOffset: 0.08,
      };
    case 'none':
    default:
      return {
        activeArm: 'none',
        wristTarget: [0.23, 0.125, 0.44],
        wristRot: [0, 0, 0],
        fingerCurl: 0.12,
        gazeYawOffset: 0,
        gazePitchOffset: 0,
      };
  }
}

/**
 * Clamps 3D head look-at yaw and pitch toward the camera so Walter keeps
 * natural seated eye contact without breaking neck anatomy.
 */
export function clampHeadLook(
  cameraX: number,
  cameraY: number,
  cameraZ: number,
  headY = 1.66,
): { yaw: number; pitch: number } {
  const dz = Math.max(0.6, cameraZ + 0.44);
  const rawYaw = Math.atan2(cameraX, dz);
  const rawPitch = Math.atan2(cameraY - headY, Math.hypot(cameraX, dz));
  return {
    yaw: Math.max(-0.42, Math.min(0.42, rawYaw * 0.55)) + 0,
    pitch: Math.max(-0.18, Math.min(0.22, -rawPitch * 0.45)) + 0,
  };
}

/**
 * Extracts and deduplicates grounded web URL citations from @google/genai Interaction steps.
 */
export function extractSearchCitations(steps: unknown): SearchSource[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const sources: SearchSource[] = [];

  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as { type?: string; content?: unknown[] };
    if (s.type !== 'model_output' || !Array.isArray(s.content)) continue;

    for (const block of s.content) {
      if (!block || typeof block !== 'object') continue;
      const b = block as { type?: string; annotations?: unknown[] };
      if (b.type !== 'text' || !Array.isArray(b.annotations)) continue;

      for (const ann of b.annotations) {
        if (!ann || typeof ann !== 'object') continue;
        const a = ann as { type?: string; url?: string; title?: string };
        if (a.type === 'url_citation' && typeof a.url === 'string' && a.url.startsWith('http')) {
          if (seen.has(a.url)) continue;
          seen.add(a.url);
          let fallbackTitle = a.url;
          try {
            fallbackTitle = new URL(a.url).hostname.replace(/^www\./, '');
          } catch {
            // keep raw url
          }
          sources.push({
            url: a.url,
            title: typeof a.title === 'string' && a.title.trim().length > 0 ? a.title.trim() : fallbackTitle,
          });
        }
      }
    }
  }

  return sources.slice(0, 6);
}

const VALID_PALETTES = new Set<PaletteKey>(['ps2', 'night', 'fluorescent', 'dusk', 'reaction']);
const VALID_EXPRESSIONS = new Set<ExpressionKey>(['calculating', 'heisenberg', 'smirk', 'speaking']);
const VALID_GESTURES = new Set<GestureKey>(['rest', 'tap']);
const VALID_GRABS = new Set<GrabTargetKey>(['none', 'crystal', 'beaker', 'pipette', 'hat']);
const VALID_CAMERAS = new Set<CameraPresetKey>(['stage', 'macro', 'rig', 'overhead']);

/**
 * Validates and normalizes structured JSON returned by the Gemini OVA Director API.
 */
export function normalizeDirectorResponse(raw: unknown): DirectorResponse {
  const data = (raw && typeof raw === 'object') ? (raw as Record<string, unknown>) : {};
  const subtitle = typeof data.subtitle === 'string' && data.subtitle.trim().length > 0
    ? data.subtitle.trim().slice(0, 120)
    : QUOTES[0];
  const paletteKey = VALID_PALETTES.has(data.paletteKey as PaletteKey)
    ? (data.paletteKey as PaletteKey)
    : 'night';
  const expression = VALID_EXPRESSIONS.has(data.expression as ExpressionKey)
    ? (data.expression as ExpressionKey)
    : 'speaking';
  const gestureMode = VALID_GESTURES.has(data.gestureMode as GestureKey)
    ? (data.gestureMode as GestureKey)
    : 'rest';
  const grabTarget = VALID_GRABS.has(data.grabTarget as GrabTargetKey)
    ? (data.grabTarget as GrabTargetKey)
    : 'none';
  const cameraPreset = VALID_CAMERAS.has(data.cameraPreset as CameraPresetKey)
    ? (data.cameraPreset as CameraPresetKey)
    : 'stage';
  const directorNote = typeof data.directorNote === 'string' && data.directorNote.trim().length > 0
    ? data.directorNote.trim().slice(0, 180)
    : 'Lighting and camera adjusted for the scene beat.';

  return {
    subtitle,
    paletteKey,
    expression,
    gestureMode,
    grabTarget,
    hatOn: typeof data.hatOn === 'boolean' ? data.hatOn : true,
    glovesOn: typeof data.glovesOn === 'boolean' ? data.glovesOn : true,
    cameraPreset,
    triggerGlint: Boolean(data.triggerGlint),
    triggerGlitch: Boolean(data.triggerGlitch),
    directorNote,
  };
}
