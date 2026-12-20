export type CameraPresetKey =
  | 'fullBody'
  | 'threeQuarter'
  | 'front'
  | 'side'
  | 'back'
  | 'bareFront';

export type TextureFilterMode = 'nearest' | 'bilinear';

export type SceneryMode = 'lab' | 'superlab' | 'studio';

export interface BustViewerState {
  wireframe: boolean;
  showHat: boolean;
  showGlasses: boolean;
  showJacket: boolean;
  sceneryMode: SceneryMode;
  filterMode: TextureFilterMode;
  cameraPreset: CameraPresetKey;
  exploded: boolean;
  turntable: boolean;
  walking: boolean;
  talking: boolean;
  voiceEnabled: boolean;
  dialogueText: string;
  manualMouth: number | null;
}

export interface BustStats {
  headTriangles: number;
  hatTriangles: number;
  glassesTriangles: number;
  jacketTriangles: number;
  bodyTriangles: number;
  totalTriangles: number;
}

export const INITIAL_VIEWER_STATE: BustViewerState = {
  wireframe: false,
  showHat: true,
  showGlasses: true,
  showJacket: true,
  sceneryMode: 'lab',
  filterMode: 'bilinear',
  cameraPreset: 'fullBody',
  exploded: false,
  turntable: false,
  walking: false,
  talking: false,
  voiceEnabled: false,
  dialogueText: 'I am not in danger. I am the danger. I am the one who knocks.',
  manualMouth: null,
};

export interface CameraPresetConfig {
  key: CameraPresetKey;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: Record<CameraPresetKey, CameraPresetConfig> = {
  fullBody: {
    key: 'fullBody',
    label: 'Full Body',
    position: [0.68, -0.34, 3.62],
    target: [0.0, -0.52, -0.05],
  },
  threeQuarter: {
    key: 'threeQuarter',
    label: '3/4 Face',
    position: [0.40, 0.11, 0.96],
    target: [0, 0.068, 0.0],
  },
  front: {
    key: 'front',
    label: 'Front',
    position: [0.0, 0.11, 1.05],
    target: [0, 0.068, 0.0],
  },
  side: {
    key: 'side',
    label: 'Side',
    position: [-1.05, 0.11, 0.0],
    target: [0, 0.068, -0.008],
  },
  back: {
    key: 'back',
    label: 'Back',
    position: [0.0, 0.115, -1.05],
    target: [0, 0.068, 0.0],
  },
  bareFront: {
    key: 'bareFront',
    label: 'Head Close',
    position: [0.0, 0.145, 0.72],
    target: [0, 0.142, 0.0],
  },
};
